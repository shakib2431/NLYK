import copy
import hashlib
import json
from types import SimpleNamespace

import pytest
from pymongo.errors import DuplicateKeyError, ServerSelectionTimeoutError

import catalog_db


class FakeCatalogCollection:
    def __init__(self, document=None):
        self.document = copy.deepcopy(document)

    def find_one(self, query):
        if self.document and self.document.get("_id") == query.get("_id"):
            return copy.deepcopy(self.document)
        return None

    def insert_one(self, document):
        if self.document:
            raise DuplicateKeyError("catalog state already exists")
        self.document = copy.deepcopy(document)

    def replace_one(self, query, replacement):
        if (
            self.document
            and self.document.get("_id") == query.get("_id")
            and self.document.get("revision") == query.get("revision")
        ):
            self.document = copy.deepcopy(replacement)
            return SimpleNamespace(matched_count=1)
        return SimpleNamespace(matched_count=0)


class FakeMongoClient:
    def __init__(self, collections):
        self.collections = (
            collections
            if isinstance(collections, dict)
            else {"catalog_state": collections}
        )

    def close(self):
        return None

    def __getitem__(self, _database_name):
        return FakeMongoDatabase(self.collections)


class FakeMongoDatabase:
    def __init__(self, collections):
        self.collections = collections

    def __getitem__(self, collection_name):
        return self.collections.get(collection_name, FakeCatalogCollection())


def _configure_store(
    monkeypatch,
    tmp_path,
    collection,
    legacy_collection=None,
):
    monkeypatch.setattr(catalog_db, "DATA_DIR", tmp_path)
    monkeypatch.setattr(catalog_db, "CATALOG_FILE", tmp_path / "catalog_store.json")
    monkeypatch.setattr(catalog_db, "SEED_FILE", tmp_path / "seed_data.json")
    monkeypatch.setenv("MONGO_URL", "mongodb://catalog-test.invalid")
    monkeypatch.setenv("DB_NAME", "catalog_test")
    monkeypatch.setenv("CATALOG_MONGO_BOOTSTRAP_FROM_FILE", "true")
    monkeypatch.setattr(
        catalog_db,
        "MongoClient",
        lambda *args, **kwargs: FakeMongoClient({
            "catalog_state": collection,
            "catalog_store": legacy_collection or FakeCatalogCollection(),
        }),
    )


def test_empty_mongo_catalog_bootstraps_from_local_store(monkeypatch, tmp_path):
    collection = FakeCatalogCollection()
    _configure_store(monkeypatch, tmp_path, collection)
    catalog_file = tmp_path / "catalog_store.json"
    catalog_file.write_text(
        json.dumps({
            "products": {"p-1": {"id": "p-1", "name": "Local catalog"}},
            "admin_sessions": {"old": {"token": "old"}},
            "storefront_release_migration": catalog_db.STOREFRONT_RELEASE_MIGRATION,
        }),
        encoding="utf-8",
    )

    store = catalog_db.CatalogStore()

    assert store._store["products"]["p-1"]["name"] == "Local catalog"
    assert collection.document["revision"] == 1
    saved_state = json.loads(collection.document["state_json"])
    assert saved_state["products"]["p-1"]["name"] == "Local catalog"
    assert saved_state["admin_sessions"] == {}


def test_mongo_catalog_is_authoritative_and_rejects_stale_snapshot_writes(
    monkeypatch,
    tmp_path,
):
    collection = FakeCatalogCollection({
        "_id": catalog_db.CATALOG_STATE_ID,
        "revision": 7,
        "state_json": json.dumps({
            "products": {"p-1": {"id": "p-1", "name": "Mongo catalog"}}
        }),
    })
    _configure_store(monkeypatch, tmp_path, collection)
    monkeypatch.setenv("CATALOG_MONGO_BOOTSTRAP_FROM_FILE", "false")
    store_a = catalog_db.CatalogStore()
    store_b = catalog_db.CatalogStore()
    initial_revision = store_a._mongo_revision
    assert initial_revision is not None
    assert store_b._mongo_revision == initial_revision

    store_a._store["products"]["p-1"]["name"] = "Updated by A"
    store_a.save()
    store_b._store["products"]["p-1"]["name"] = "Stale update by B"

    with pytest.raises(RuntimeError, match="Catalog changed in another instance"):
        store_b.save()

    saved_state = json.loads(collection.document["state_json"])
    assert collection.document["revision"] == initial_revision + 1
    assert saved_state["products"]["p-1"]["name"] == "Updated by A"
    assert store_b._store["products"]["p-1"]["name"] == "Updated by A"


def test_storefront_release_migration_updates_products_once(monkeypatch, tmp_path):
    snapshot_products = {
        "p_top_01": {
            "id": "p_top_01",
            "price": 2999,
            "compareAt": None,
            "images": ["/products/hoodie-new.jpg"],
        },
        "p_top_02": {
            "id": "p_top_02",
            "price": 2999,
            "compareAt": None,
            "images": ["/products/warrior-new.jpg"],
            "status": "archived",
        },
        "p_top_03": {
            "id": "p_top_03",
            "price": 2999,
            "compareAt": None,
            "images": ["/products/city-new.jpg"],
        },
        "p20": {
            "id": "p20",
            "slug": "daily-chaos-joggers",
            "status": "archived",
        },
        "p34": {
            "id": "p34",
            "slug": "shadow-scale-wide-leg-sweatpants",
            "name": "SHADOW SCALE WIDE-LEG SWEATPANTS",
            "price": 1999,
            "compareAt": None,
            "images": ["/products/shadow-scale-front.jpg"],
            "status": "active",
            "variants": [{"sku": "SHADOW-XS", "stock": 5}],
        },
    }
    catalog_file = tmp_path / "catalog_store.json"
    catalog_file.write_text(
        json.dumps({"products": snapshot_products}),
        encoding="utf-8",
    )
    monkeypatch.setattr(catalog_db, "CATALOG_FILE", catalog_file)

    store = catalog_db.CatalogStore.__new__(catalog_db.CatalogStore)
    store._store = {
        "products": {
            "p20": {"id": "p20", "slug": "daily-chaos-joggers", "status": "active"},
            "p_top_01": {"id": "p_top_01", "price": 2899},
            "p_top_02": {"id": "p_top_02", "price": 2499},
            "p_top_03": {"id": "p_top_03", "price": 2499},
        },
        "collections": {
            "everyday-nalayak": {
                "slug": "everyday-nalayak",
                "products": ["daily-chaos-joggers"],
            }
        },
        "storefront_release_migration": "launch-products-2026-12-v4",
    }

    store._apply_storefront_release_migration()

    assert store._store["products"]["p20"]["status"] == "archived"
    assert store._store["products"]["p_top_01"]["price"] == 2999
    assert store._store["products"]["p_top_03"]["images"] == [
        "/products/city-new.jpg"
    ]
    assert store._store["products"]["p_top_02"]["status"] == "archived"
    assert store._store["products"]["p34"]["price"] == 1699
    assert store._store["products"]["p34"]["compareAt"] == 1999
    assert store._store["storefront_release_migration"] == (
        catalog_db.STOREFRONT_RELEASE_MIGRATION
    )
    bundle = store._store["products"]["p35"]
    assert bundle["slug"] == "dragon-squad-set"
    assert bundle["price"] == 4699
    assert bundle["compareAt"] == 4899
    assert bundle["images"] == [
        "/products/dragon-squad-set-front.png",
        "/products/dragon-squad-set-back.png",
        "/products/dragon-squad-set-three-quarter.png",
    ]
    assert bundle["stock"] == 25
    assert len(bundle["variants"]) == 25
    assert bundle["variants"][0]["size"] == "HOODIE XS / PANTS XS"
    assert store._store["collections"]["everyday-nalayak"]["products"] == [
        "shadow-scale-wide-leg-sweatpants"
    ]

    store._store["products"]["p34"]["variants"][0]["stock"] = 0
    bundle["variants"][0]["stock"] = 0
    store._apply_storefront_release_migration()
    assert store._store["products"]["p34"]["variants"][0]["stock"] == 0
    assert store._store["products"]["p35"]["variants"][0]["stock"] == 0


def test_live_snapshot_bootstrap_preserves_legacy_data_and_stock(
    monkeypatch,
    tmp_path,
):
    active_ids = catalog_db.VERIFIED_ACTIVE_PRODUCT_IDS
    snapshot_products = {
        product_id: {
            "id": product_id,
            "slug": product_id,
            "name": f"Live {product_id}",
            "status": "active",
            "variants": [{
                "id": f"{product_id}-M",
                "sku": f"{product_id}-M",
                "size": "M",
                "stock": 7,
            }],
        }
        for product_id in active_ids
    }
    stock_snapshot = {
        product_id: sorted(
            (variant["sku"], variant["stock"])
            for variant in product["variants"]
        )
        for product_id, product in snapshot_products.items()
    }
    stock_json = json.dumps(
        stock_snapshot,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
    )
    monkeypatch.setattr(
        catalog_db,
        "VERIFIED_ACTIVE_STOCK_SHA256",
        hashlib.sha256(stock_json.encode("utf-8")).hexdigest(),
    )
    (tmp_path / "catalog_store.json").write_text(
        json.dumps({"products": snapshot_products}),
        encoding="utf-8",
    )
    legacy_store = {
        "storefront_release_migration": catalog_db.STOREFRONT_RELEASE_MIGRATION,
        "products": {
            "legacy-only": {
                "id": "legacy-only",
                "status": "active",
                "variants": [{"id": "legacy-M", "stock": 4}],
            }
        },
        "orders": {"existing-order": {"id": "existing-order"}},
        "collections": {"existing-collection": {"id": "existing-collection"}},
        "admin_sessions": {},
    }
    legacy_document = {
        "_id": catalog_db.LEGACY_CATALOG_STATE_ID,
        "version": 4,
        "store": copy.deepcopy(legacy_store),
    }
    legacy_collection = FakeCatalogCollection(legacy_document)
    state_collection = FakeCatalogCollection()
    _configure_store(
        monkeypatch,
        tmp_path,
        state_collection,
        legacy_collection=legacy_collection,
    )
    monkeypatch.setenv("CATALOG_MONGO_BOOTSTRAP_FROM_FILE", "false")
    monkeypatch.setenv("CATALOG_MONGO_BOOTSTRAP_FROM_LIVE_SNAPSHOT", "true")

    store = catalog_db.CatalogStore()

    assert store._mongo_available is True
    assert {
        product_id
        for product_id, product in store._store["products"].items()
        if product.get("status") == "active"
    } == active_ids
    assert store._store["products"]["legacy-only"]["status"] == "archived"
    assert store._store["orders"] == legacy_store["orders"]
    assert store._store["collections"] == legacy_store["collections"]
    assert state_collection.document["_id"] == catalog_db.CATALOG_STATE_ID
    saved_state = json.loads(state_collection.document["state_json"])
    assert saved_state["products"]["p17"]["variants"][0]["stock"] == 7
    assert legacy_collection.document == legacy_document

    monkeypatch.setenv("CATALOG_MONGO_BOOTSTRAP_FROM_LIVE_SNAPSHOT", "false")
    restarted_store = catalog_db.CatalogStore()

    assert restarted_store._mongo_available is True
    assert restarted_store._store["products"]["p17"]["variants"][0]["stock"] == 7
    assert restarted_store._store["orders"] == legacy_store["orders"]


def test_live_snapshot_bootstrap_refuses_unverified_product_set(
    monkeypatch,
    tmp_path,
):
    (tmp_path / "catalog_store.json").write_text(
        json.dumps({"products": {"unverified": {"id": "unverified"}}}),
        encoding="utf-8",
    )
    legacy_collection = FakeCatalogCollection({
        "_id": catalog_db.LEGACY_CATALOG_STATE_ID,
        "store": {"products": {}},
    })
    state_collection = FakeCatalogCollection()
    _configure_store(
        monkeypatch,
        tmp_path,
        state_collection,
        legacy_collection=legacy_collection,
    )
    monkeypatch.setenv("CATALOG_MONGO_BOOTSTRAP_FROM_FILE", "false")
    monkeypatch.setenv("CATALOG_MONGO_BOOTSTRAP_FROM_LIVE_SNAPSHOT", "true")

    with pytest.raises(RuntimeError, match="do not match the verified"):
        catalog_db.CatalogStore()

    assert state_collection.document is None
    assert legacy_collection.document["_id"] == catalog_db.LEGACY_CATALOG_STATE_ID


def test_mongo_configuration_requires_url_and_database_name(monkeypatch, tmp_path):
    monkeypatch.setattr(catalog_db, "DATA_DIR", tmp_path)
    monkeypatch.setattr(catalog_db, "CATALOG_FILE", tmp_path / "catalog_store.json")
    monkeypatch.setenv("MONGO_URL", "mongodb://catalog-test.invalid")
    monkeypatch.delenv("DB_NAME", raising=False)

    with pytest.raises(RuntimeError, match="MONGO_URL and DB_NAME"):
        catalog_db.CatalogStore()


def test_empty_mongo_catalog_requires_explicit_bootstrap_opt_in(
    monkeypatch,
    tmp_path,
):
    collection = FakeCatalogCollection()
    _configure_store(monkeypatch, tmp_path, collection)
    monkeypatch.setenv("CATALOG_MONGO_BOOTSTRAP_FROM_FILE", "false")
    catalog_file = tmp_path / "catalog_store.json"
    catalog_file.write_text(
        json.dumps({
            "products": {"p-1": {"id": "p-1", "name": "Local fallback"}},
            "storefront_release_migration": catalog_db.STOREFRONT_RELEASE_MIGRATION,
        }),
        encoding="utf-8",
    )

    store = catalog_db.CatalogStore()

    assert collection.document is None
    assert store._mongo_available is False
    assert store._store["products"]["p-1"]["name"] == "Local fallback"


def test_mongo_connection_failure_falls_back_to_local_store(monkeypatch, tmp_path):
    class UnavailableCatalogCollection(FakeCatalogCollection):
        def find_one(self, query):
            raise ServerSelectionTimeoutError("TLS handshake failed")

    collection = UnavailableCatalogCollection()
    _configure_store(monkeypatch, tmp_path, collection)
    catalog_file = tmp_path / "catalog_store.json"
    catalog_file.write_text(
        json.dumps({
            "products": {"p-1": {"id": "p-1", "name": "Local fallback"}},
            "storefront_release_migration": catalog_db.STOREFRONT_RELEASE_MIGRATION,
        }),
        encoding="utf-8",
    )

    store = catalog_db.CatalogStore()

    assert store._mongo_available is False
    assert store._mongo_collection is None
    assert store._store["products"]["p-1"]["name"] == "Local fallback"
