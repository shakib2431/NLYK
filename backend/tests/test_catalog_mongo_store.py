import copy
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
    def __init__(self, collection):
        self.collection = collection

    def close(self):
        return None

    def __getitem__(self, _database_name):
        return FakeMongoDatabase(self.collection)


class FakeMongoDatabase:
    def __init__(self, collection):
        self.collection = collection

    def __getitem__(self, _collection_name):
        return self.collection


def _configure_store(monkeypatch, tmp_path, collection):
    monkeypatch.setattr(catalog_db, "DATA_DIR", tmp_path)
    monkeypatch.setattr(catalog_db, "CATALOG_FILE", tmp_path / "catalog_store.json")
    monkeypatch.setattr(catalog_db, "SEED_FILE", tmp_path / "seed_data.json")
    monkeypatch.setenv("MONGO_URL", "mongodb://catalog-test.invalid")
    monkeypatch.setenv("DB_NAME", "catalog_test")
    monkeypatch.setenv("CATALOG_MONGO_BOOTSTRAP_FROM_FILE", "true")
    monkeypatch.setattr(
        catalog_db,
        "MongoClient",
        lambda *args, **kwargs: FakeMongoClient(collection),
    )


def test_empty_mongo_catalog_bootstraps_from_local_store(monkeypatch, tmp_path):
    collection = FakeCatalogCollection()
    _configure_store(monkeypatch, tmp_path, collection)
    catalog_file = tmp_path / "catalog_store.json"
    catalog_file.write_text(
        json.dumps({
            "products": {"p-1": {"id": "p-1", "name": "Local catalog"}},
            "admin_sessions": {"old": {"token": "old"}},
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
        }),
        encoding="utf-8",
    )

    store = catalog_db.CatalogStore()

    assert store._mongo_available is False
    assert store._mongo_collection is None
    assert store._store["products"]["p-1"]["name"] == "Local fallback"
