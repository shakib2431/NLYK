import asyncio
import inspect
import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

import catalog_db
import server


@pytest.fixture
def isolated_catalog(tmp_path, monkeypatch):
    monkeypatch.setattr(catalog_db, "DATA_DIR", tmp_path)
    monkeypatch.setattr(catalog_db, "CATALOG_FILE", tmp_path / "catalog_store.json")
    monkeypatch.setattr(catalog_db, "SEED_FILE", tmp_path / "missing_seed_data.json")
    store = catalog_db.CatalogStore()
    monkeypatch.setattr(catalog_db, "catalog_store", store)
    return store


def test_newsletter_requires_consent_and_token_for_unsubscribe(isolated_catalog):
    async def run():
        with pytest.raises(HTTPException) as exc:
            await server.subscribe_newsletter(
                server.NewsletterSubscribeInput(email="reader@example.com", consent=False)
            )
        assert exc.value.status_code == 422
        assert isolated_catalog.list_newsletter_subscribers() == []

        first = await server.subscribe_newsletter(
            server.NewsletterSubscribeInput(email=" Reader@Example.com ", consent=True)
        )
        repeated = await server.subscribe_newsletter(
            server.NewsletterSubscribeInput(email="reader@example.com", consent=True)
        )
        assert first["status"] == "subscribed"
        assert repeated["status"] == "already_subscribed"
        assert first["unsubscribe_token"]
        assert "unsubscribe_token" not in repeated

        subscriber = isolated_catalog.list_newsletter_subscribers()[0]
        assert subscriber["email"] == "reader@example.com"
        assert subscriber["marketing_consent"] is True
        assert subscriber["consented_at"]

        with pytest.raises(HTTPException) as exc:
            await server.unsubscribe_newsletter(
                server.NewsletterUnsubscribeInput(
                    email="reader@example.com",
                    token="x" * 43,
                )
            )
        assert exc.value.status_code == 404
        assert len(isolated_catalog.list_newsletter_subscribers()) == 1

        result = await server.unsubscribe_newsletter(
            server.NewsletterUnsubscribeInput(
                email="reader@example.com",
                token=first["unsubscribe_token"],
            )
        )
        assert result["status"] == "unsubscribed"
        assert isolated_catalog.list_newsletter_subscribers() == []

    asyncio.run(run())


def test_newsletter_admin_listing_requires_admin_guard():
    route = next(
        route for route in server.api_router.routes
        if getattr(route, "path", None) == "/api/admin/newsletter/subscribers"
    )
    assert any(
        dependency.call is server.admin_guard
        for dependency in route.dependant.dependencies
    )


def test_review_submission_is_pending_and_public_api_excludes_demo_data(
    isolated_catalog, monkeypatch
):
    async def run():
        monkeypatch.setattr(server, "GOOGLE_PLACES_API_KEY", "")
        monkeypatch.setattr(server, "GOOGLE_PLACE_ID", "")
        server._reviews_cache = {"timestamp": 0.0, "data": None}

        response = await server.submit_customer_review(
            server.ReviewSubmitInput(
                name="Example Customer",
                rating=5,
                quote="A carefully written review for the atelier.",
            ),
            request=SimpleNamespace(client=SimpleNamespace(host="homepage-integrity-test")),
        )
        assert response["status"] == "pending"
        assert "approval" in response["message"].lower()

        isolated_catalog._store["reviews"]["demo-customer"] = {
            "id": "demo-customer",
            "source": "customer",
            "status": "approved",
            "is_demo": True,
            "quote": "A fixture that must remain private.",
        }
        isolated_catalog.save()

        public = await server.get_reviews(source="community", refresh=True)
        assert all(review["id"] != response["review_id"] for review in public["reviews"])
        assert all(not review.get("is_demo") for review in public["reviews"])
        assert "include_demo" not in inspect.signature(server.get_reviews).parameters

    asyncio.run(run())


def test_legacy_google_fixture_is_hidden_after_catalog_migration(tmp_path, monkeypatch):
    catalog_file = tmp_path / "catalog_store.json"
    catalog_file.write_text(
        json.dumps({
            "products": {},
            "collections": {},
            "reviews": {
                "legacy-demo": {
                    "id": "legacy-demo",
                    "source": "google",
                    "status": "approved",
                    "attribution_url": "https://maps.google.com/?cid=12345",
                },
                "legacy-test-customer": {
                    "id": "legacy-test-customer",
                    "source": "customer",
                    "status": "approved",
                    "email": "reviewer@example.com",
                },
                "live-review": {
                    "id": "live-review",
                    "source": "google",
                    "status": "approved",
                    "attribution_url": "https://maps.google.com/?cid=98765",
                },
            },
            "orders": {"existing": {}},
            "categories": {"existing": {}},
        }),
        encoding="utf-8",
    )
    monkeypatch.setattr(catalog_db, "DATA_DIR", tmp_path)
    monkeypatch.setattr(catalog_db, "CATALOG_FILE", catalog_file)
    monkeypatch.setattr(catalog_db, "SEED_FILE", tmp_path / "missing_seed_data.json")

    store = catalog_db.CatalogStore()

    assert [review["id"] for review in store.list_reviews()] == ["live-review"]
    assert {review["id"] for review in store.list_reviews(include_demo=True)} == {
        "legacy-demo",
        "legacy-test-customer",
        "live-review",
    }
