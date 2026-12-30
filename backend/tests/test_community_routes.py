import asyncio
import copy
import sys
from pathlib import Path
from types import SimpleNamespace

backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

import pytest
from fastapi import HTTPException
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from community_routes import (
    CommunityJoinInput,
    CommunityStoryInput,
    _validate_image,
    create_community_router,
)


def _matches(document, query):
    for key, expected in query.items():
        if key == "$or":
            if not any(_matches(document, option) for option in expected):
                return False
            continue
        actual = document.get(key)
        if isinstance(expected, dict):
            for operator, value in expected.items():
                if operator == "$ne" and actual == value:
                    return False
                if operator == "$in" and actual not in value:
                    return False
                if operator == "$nin" and actual in value:
                    return False
                if operator == "$gte" and (actual is None or actual < value):
                    return False
                if operator == "$gt" and (actual is None or actual <= value):
                    return False
                if operator == "$regex":
                    import re

                    flags = re.IGNORECASE if expected.get("$options") == "i" else 0
                    if actual is None or not re.search(value, str(actual), flags):
                        return False
            continue
        if actual != expected:
            return False
    return True


class FakeCursor:
    def __init__(self, documents):
        self.documents = documents

    def sort(self, field, direction=None):
        sort_fields = field if isinstance(field, list) else [(field, direction or 1)]
        for name, order in reversed(sort_fields):
            self.documents.sort(
                key=lambda item: item.get(name) or "",
                reverse=order < 0,
            )
        return self

    def skip(self, count):
        self.documents = self.documents[count:]
        return self

    def limit(self, count):
        self.documents = self.documents[:count]
        return self

    def __aiter__(self):
        self._index = 0
        return self

    async def __anext__(self):
        if self._index >= len(self.documents):
            raise StopAsyncIteration
        item = self.documents[self._index]
        self._index += 1
        return copy.deepcopy(item)


class FakeCollection:
    def __init__(self):
        self.documents = []
        self.unique_indexes = []

    async def create_index(self, keys, **options):
        if options.get("unique"):
            fields = [key for key, _ in keys] if isinstance(keys, list) else [keys]
            self.unique_indexes.append(fields)

    async def find_one(self, query, projection=None, sort=None):
        matches = [item for item in self.documents if _matches(item, query)]
        if sort and matches:
            for name, order in reversed(sort if isinstance(sort, list) else [sort]):
                matches.sort(key=lambda item: item.get(name) or "", reverse=order < 0)
        return self._project(matches[0], projection) if matches else None

    async def insert_one(self, document):
        for fields in self.unique_indexes:
            for existing in self.documents:
                if all(existing.get(field) == document.get(field) for field in fields):
                    raise DuplicateKeyError("duplicate")
        stored = copy.deepcopy(document)
        stored.setdefault("_id", len(self.documents) + 1)
        self.documents.append(stored)
        return SimpleNamespace(inserted_id=stored["_id"])

    async def find_one_and_update(self, query, update, upsert=False, return_document=None):
        existing = next((item for item in self.documents if _matches(item, query)), None)
        before = copy.deepcopy(existing) if existing else None
        if existing is None:
            if not upsert:
                return None
            existing = {
                key: value
                for key, value in query.items()
                if not isinstance(value, dict)
            }
            existing.setdefault("_id", len(self.documents) + 1)
            self.documents.append(existing)
        self._apply_update(existing, update, inserting=before is None)
        return copy.deepcopy(before if return_document == ReturnDocument.BEFORE else existing)

    async def update_one(self, query, update, upsert=False):
        existing = next((item for item in self.documents if _matches(item, query)), None)
        if existing is None:
            if not upsert:
                return SimpleNamespace(matched_count=0, modified_count=0)
            existing = {
                key: value
                for key, value in query.items()
                if not isinstance(value, dict)
            }
            existing.setdefault("_id", len(self.documents) + 1)
            self.documents.append(existing)
            self._apply_update(existing, update, inserting=True)
            return SimpleNamespace(matched_count=0, modified_count=1)
        self._apply_update(existing, update)
        return SimpleNamespace(matched_count=1, modified_count=1)

    async def update_many(self, query, update):
        matched = [item for item in self.documents if _matches(item, query)]
        for item in matched:
            self._apply_update(item, update)
        return SimpleNamespace(matched_count=len(matched), modified_count=len(matched))

    async def count_documents(self, query):
        return sum(1 for item in self.documents if _matches(item, query))

    def find(self, query, projection=None):
        documents = [
            self._project(item, projection)
            for item in self.documents
            if _matches(item, query)
        ]
        return FakeCursor(documents)

    @staticmethod
    def _project(document, projection):
        if document is None:
            return None
        result = copy.deepcopy(document)
        if projection and projection.get("_id") == 0:
            result.pop("_id", None)
        return result

    @staticmethod
    def _apply_update(document, update, inserting=False):
        for field, value in update.get("$setOnInsert", {}).items():
            if inserting:
                document[field] = copy.deepcopy(value)
        for field, value in update.get("$set", {}).items():
            document[field] = copy.deepcopy(value)
        for field, value in update.get("$inc", {}).items():
            document[field] = document.get(field, 0) + value
        for field, value in update.get("$addToSet", {}).items():
            values = document.setdefault(field, [])
            if value not in values:
                values.append(value)
        for field, value in update.get("$pull", {}).items():
            document[field] = [item for item in document.get(field, []) if item != value]


class FakeDatabase:
    def __init__(self):
        self.collections = {}

    def __getattr__(self, name):
        if name.startswith("_"):
            raise AttributeError(name)
        return self.collections.setdefault(name, FakeCollection())


def _route(router, path, method):
    return next(
        route.endpoint
        for route in router.routes
        if route.path == path and method in route.methods
    )


def _router(database):
    async def resolve_member_id(token):
        if not token:
            raise HTTPException(status_code=401, detail="not_authenticated")
        return token

    async def store_photo(path, data, content_type):
        return None

    async def fetch_photo(path):
        return b"", "image/jpeg"

    async def delete_photo(path):
        return None

    async def send_digest(member_id, notifications):
        return None

    return create_community_router(
        database,
        resolve_member_id,
        lambda: {},
        store_photo,
        fetch_photo,
        delete_photo,
        send_digest,
    )


def test_community_join_creates_public_profile_without_contact_details():
    async def run():
        database = FakeDatabase()
        join = _route(_router(database), "/community/join", "POST")
        result = await join(
            CommunityJoinInput(display_name="A. Member", city="Kolkata"),
            member_id="member-1",
        )

        assert result["created"] is True
        assert result["profile"]["badges"] == ["founding_500"]
        assert result["profile"]["city"] == "Kolkata"
        assert "email" not in result["profile"]
        assert "phone" not in result["profile"]

    asyncio.run(run())


def test_pending_story_is_not_public_until_approved():
    async def run():
        database = FakeDatabase()
        router = _router(database)
        join = _route(router, "/community/join", "POST")
        submit = _route(router, "/community/stories", "POST")
        list_stories = _route(router, "/community/stories", "GET")
        story_input = CommunityStoryInput(
            display_name="A. Member",
            city="Kolkata",
            when_called="They said I was not serious enough.",
            what_next="I kept making things after work.",
            building_now="I am building my own clothing label.",
            tags=["creativity"],
            consent_publication=True,
        )

        await join(
            CommunityJoinInput(display_name="A. Member", city="Kolkata"),
            member_id="member-1",
        )
        submitted = await submit(story_input, member_id="member-1")
        public_result = await list_stories(
            page=1,
            limit=12,
            tag=None,
            city=None,
            search=None,
            nalayak_session=None,
        )
        assert submitted["status"] == "pending"
        assert public_result["stories"] == []

        await database.community_stories.update_one(
            {"id": submitted["story_id"]},
            {"$set": {"status": "approved", "approved_at": "2026-12-28T00:00:00+00:00"}},
        )
        public_result = await list_stories(
            page=1,
            limit=12,
            tag=None,
            city=None,
            search=None,
            nalayak_session=None,
        )
        assert len(public_result["stories"]) == 1
        assert public_result["stories"][0]["display_name"] == "A. Member"
        assert "member_id" not in public_result["stories"][0]

    asyncio.run(run())


def test_story_submission_rate_limit_blocks_a_third_daily_submission():
    async def run():
        database = FakeDatabase()
        router = _router(database)
        join = _route(router, "/community/join", "POST")
        submit = _route(router, "/community/stories", "POST")
        await join(
            CommunityJoinInput(display_name="A. Member", city="Kolkata"),
            member_id="member-1",
        )
        story_input = CommunityStoryInput(
            display_name="A. Member",
            city="Kolkata",
            when_called="They said I was not serious enough.",
            what_next="I kept making things after work.",
            building_now="I am building my own clothing label.",
            tags=["creativity"],
            consent_publication=True,
        )

        await submit(story_input, member_id="member-1")
        await submit(story_input, member_id="member-1")
        with pytest.raises(HTTPException) as error:
            await submit(story_input, member_id="member-1")

        assert error.value.status_code == 429
        assert await database.community_stories.count_documents({}) == 2

    asyncio.run(run())


def test_image_upload_validation_checks_declared_type_and_file_signature():
    assert _validate_image(b"\x89PNG\r\n\x1a\nbody", "image/png") == ("png", "image/png")
    with pytest.raises(HTTPException) as error:
        _validate_image(b"not an image", "image/png")
    assert error.value.status_code == 400


def test_missing_community_database_configuration_returns_service_unavailable():
    class UnconfiguredCollection(FakeCollection):
        async def create_index(self, keys, **options):
            raise RuntimeError("database configuration missing")

    class UnconfiguredDatabase(FakeDatabase):
        def __getattr__(self, name):
            if name.startswith("_"):
                raise AttributeError(name)
            if name == "community_profiles":
                return self.collections.setdefault(name, UnconfiguredCollection())
            return self.collections.setdefault(name, FakeCollection())

    async def run():
        endpoint = _route(_router(UnconfiguredDatabase()), "/community/stories", "GET")
        with pytest.raises(HTTPException) as error:
            await endpoint(
                page=1,
                limit=12,
                tag=None,
                city=None,
                search=None,
                nalayak_session=None,
            )
        assert error.value.status_code == 503
        assert error.value.detail == "community_storage_unavailable"

    asyncio.run(run())
