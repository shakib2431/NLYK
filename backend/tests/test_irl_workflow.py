import asyncio
import hashlib
from io import BytesIO
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from starlette.datastructures import Headers

import server


def _response(status_code=200, payload=None):
    response = MagicMock()
    response.status_code = status_code
    response.json.return_value = payload
    response.text = ""
    response.headers = {}
    response.content = b""
    return response


def _upload(filename="fit.jpg", content_type="image/jpeg", data=b"\xff\xd8\xfftest"):
    return server.UploadFile(
        filename=filename,
        file=BytesIO(data),
        headers=Headers({"content-type": content_type}),
    )


def test_irl_public_and_admin_routes_are_not_shadowed():
    paths = [
        route.path
        for route in server.api_router.routes
        if hasattr(route, "path")
    ]
    assert paths.count("/api/irl/approved") == 1
    assert paths.count("/api/admin/irl") == 1
    assert paths.count("/api/admin/irl/{file_id}/status") == 1


def test_irl_upload_requires_consent_before_any_external_request():
    async def run():
        with pytest.raises(HTTPException) as exc:
            await server.irl_upload(
                file=_upload(),
                order_id="NLO-1234",
                token="secure-tracking-token",
                consent=False,
            )
        assert exc.value.status_code == 400
        assert exc.value.detail == "consent_required"

    asyncio.run(run())


def test_irl_upload_rejects_orders_that_are_not_delivered():
    async def run():
        fake_client = AsyncMock()
        fake_client.get.return_value = _response(
            payload=[{"order_id": "NLO-1234", "status": "shipped"}]
        )
        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            with pytest.raises(HTTPException) as exc:
                await server.irl_upload(
                    file=_upload(),
                    order_id="NLO-1234",
                    token="secure-tracking-token",
                    consent=True,
                )

        assert exc.value.status_code == 409
        assert exc.value.detail == "order_not_delivered"
        fake_client.post.assert_not_awaited()

    asyncio.run(run())


def test_irl_upload_persists_consent_and_pending_status_after_order_verification():
    async def run():
        token = "secure-tracking-token"
        fake_client = AsyncMock()
        fake_client.get.return_value = _response(
            payload=[{"order_id": "NLO-1234", "status": "delivered"}]
        )
        fake_client.post.side_effect = [
            _response(status_code=200),
            _response(status_code=201, payload=[{"id": "uploaded"}]),
        ]

        with (
            patch.object(server, "supabase_rest_headers", return_value={"apikey": "test"}),
            patch.object(server, "supabase_storage_headers", return_value={"apikey": "test"}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            result = await server.irl_upload(
                file=_upload(),
                order_id="NLO-1234",
                token=token,
                consent=True,
            )

        assert result["status"] == "pending"
        verified_order_params = fake_client.get.call_args.kwargs["params"]
        assert verified_order_params["tracking_token_hash"] == (
            f"eq.{hashlib.sha256(token.encode()).hexdigest()}"
        )
        inserted = fake_client.post.call_args_list[1].kwargs["json"]
        assert inserted["status"] == "pending"
        assert inserted["consent_version"] == server.IRL_CONSENT_VERSION
        assert inserted["consent_granted_at"]
        assert inserted["order_id"] == "NLO-1234"

    asyncio.run(run())


def test_irl_upload_http_form_accepts_secure_multipart_request_and_cors():
    fake_client = AsyncMock()
    fake_client.get.return_value = _response(
        payload=[{"order_id": "NLO-1234", "status": "delivered"}]
    )
    fake_client.post.side_effect = [
        _response(status_code=200),
        _response(status_code=201, payload=[{"id": "uploaded"}]),
    ]

    with (
        patch.object(server, "supabase_rest_headers", return_value={"apikey": "test"}),
        patch.object(server, "supabase_storage_headers", return_value={"apikey": "test"}),
        patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
        patch.object(server._httpx, "AsyncClient") as client_class,
    ):
        client_class.return_value.__aenter__.return_value = fake_client
        test_client = TestClient(server.app)
        try:
            response = test_client.post(
                "/api/irl/upload",
                data={
                    "order_id": "NLO-1234",
                    "token": "secure-tracking-token",
                    "consent": "true",
                },
                files={"file": ("fit.jpg", b"\xff\xd8\xfftest", "image/jpeg")},
                headers={"Origin": "http://localhost:3000"},
            )
        finally:
            test_client.close()

    assert response.status_code == 200
    assert response.json()["status"] == "pending"
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_irl_upload_rejects_fake_image_content():
    async def run():
        fake_client = AsyncMock()
        fake_client.get.return_value = _response(
            payload=[{"order_id": "NLO-1234", "status": "delivered"}]
        )

        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            with pytest.raises(HTTPException) as exc:
                await server.irl_upload(
                    file=_upload(content_type="image/png", data=b"not a png"),
                    order_id="NLO-1234",
                    token="secure-tracking-token",
                    consent=True,
                )

        assert exc.value.status_code == 400
        assert exc.value.detail == "invalid_image"
        fake_client.post.assert_not_awaited()

    asyncio.run(run())


def test_irl_feed_combines_approved_customer_and_editorial_entries():
    async def run():
        fake_client = AsyncMock()
        fake_client.get.return_value = _response(
            payload=[{"id": "customer-id", "created_at": "2026-12-01T00:00:00Z"}]
        )
        editorial = {
            "id": "irl-editorial",
            "image_url": "photo-123",
            "created_at": "2026-11-01T00:00:00Z",
            "status": "approved",
        }

        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(server._httpx, "AsyncClient") as client_class,
            patch("catalog_db.catalog_store.list_irl", return_value=[editorial]),
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            result = await server.irl_approved()

        assert [item["id"] for item in result["items"]] == [
            "customer-id",
            "catalog:irl-editorial",
        ]
        assert result["items"][0]["source"] == "customer"
        assert "order_id" not in fake_client.get.call_args.kwargs["params"]["select"]

    asyncio.run(run())


def test_admin_irl_list_combines_customer_and_editorial_submissions():
    async def run():
        fake_client = AsyncMock()
        fake_client.get.return_value = _response(
            payload=[{
                "id": "customer-id",
                "order_id": "NLO-1234",
                "original_filename": "fit.jpg",
                "status": "pending",
                "created_at": "2026-12-01T00:00:00Z",
                "consent_granted_at": "2026-12-01T00:00:00Z",
            }]
        )
        editorial = {
            "id": "irl-editorial",
            "image_url": "photo-123",
            "created_at": "2026-11-01T00:00:00Z",
            "status": "approved",
        }

        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(server._httpx, "AsyncClient") as client_class,
            patch("catalog_db.catalog_store.list_irl", return_value=[editorial]),
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            result = await server.admin_irl(admin={"admin_identity": "test-admin"})

        assert [item["id"] for item in result["items"]] == [
            "customer-id",
            "catalog:irl-editorial",
        ]
        assert result["items"][0]["status"] == "pending"
        assert result["items"][0]["order_id"] == "NLO-1234"

    asyncio.run(run())


def test_admin_can_publish_customer_upload():
    async def run():
        file_id = "5dcf2a13-d8fd-4f4a-9fd8-4fe5395da5ef"
        fake_client = AsyncMock()
        fake_client.patch.return_value = _response(
            payload=[{"id": file_id, "status": "approved"}]
        )

        with (
            patch.object(server, "supabase_rest_headers", return_value={"apikey": "test"}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            result = await server.admin_irl_status(
                file_id,
                server.OrderStatusInput(status="approved"),
                admin={"admin_identity": "test-admin"},
            )

        assert result == {"id": file_id, "status": "approved"}
        params = fake_client.patch.call_args.kwargs["params"]
        assert params["id"] == f"eq.{file_id}"
        assert params["is_deleted"] == "eq.false"
        assert fake_client.patch.call_args.kwargs["json"] == {"status": "approved"}

    asyncio.run(run())


def test_catalog_irl_can_be_unpublished_without_marking_it_rejected():
    from catalog_db import catalog_store

    item = catalog_store.create_irl_entry({
        "name": "Temporary IRL test",
        "image_url": "https://example.invalid/fit.jpg",
        "status": "approved",
    })
    try:
        updated = catalog_store.update_irl_status(
            item["id"],
            "pending",
            admin_identity="test-admin",
        )
        assert updated["status"] == "pending"
    finally:
        catalog_store.delete_irl_entry(item["id"], admin_identity="test-admin")


def test_storage_helpers_accept_the_configured_service_role_key():
    with patch.dict(
        "os.environ",
        {"SUPABASE_SERVICE_ROLE_KEY": "test-service-role-key"},
        clear=False,
    ):
        headers = server.supabase_storage_headers("image/jpeg")

    assert headers["apikey"] == "test-service-role-key"
    assert headers["Authorization"] == "Bearer test-service-role-key"
    assert headers["Content-Type"] == "image/jpeg"


def test_admin_delete_removes_storage_and_soft_deletes_customer_upload():
    async def run():
        file_id = "5dcf2a13-d8fd-4f4a-9fd8-4fe5395da5ef"
        fake_client = AsyncMock()
        fake_client.get.return_value = _response(
            payload=[{"id": file_id, "storage_path": "nalayak/photo.jpg"}]
        )
        fake_client.delete.return_value = _response(status_code=200)
        fake_client.patch.return_value = _response(payload=[{"id": file_id}])

        with (
            patch.object(server, "supabase_rest_headers", return_value={"apikey": "test"}),
            patch.object(server, "supabase_storage_headers", return_value={"apikey": "test"}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(server, "supabase_storage_url", side_effect=lambda path: f"https://storage.invalid/{path}"),
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            result = await server.delete_admin_irl(
                file_id,
                admin={"admin_identity": "test-admin"},
            )

        assert result == {"status": "success", "file_id": file_id}
        fake_client.delete.assert_awaited_once()
        assert fake_client.delete.call_args.args[0] == (
            "https://storage.invalid/object/irl/nalayak/photo.jpg"
        )
        assert fake_client.patch.call_args.kwargs["json"] == {"is_deleted": True}

    asyncio.run(run())
