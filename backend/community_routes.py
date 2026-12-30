import asyncio
import logging
import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Literal, Optional

from fastapi import APIRouter, Cookie, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError


COMMUNITY_PHOTO_MAX_BYTES = 8 * 1024 * 1024
logger = logging.getLogger(__name__)
COMMUNITY_TAGS = {
    "self-expression",
    "school",
    "work",
    "family",
    "identity",
    "mental-health",
    "creativity",
    "community",
    "other",
}


class CommunityJoinInput(BaseModel):
    display_name: str = Field(..., min_length=2, max_length=80)
    city: str = Field("", max_length=80)


class CommunityStoryInput(BaseModel):
    display_name: str = Field(..., min_length=2, max_length=80)
    city: str = Field("", max_length=80)
    when_called: str = Field(..., min_length=5, max_length=500)
    what_next: str = Field(..., min_length=5, max_length=1200)
    building_now: str = Field(..., min_length=5, max_length=1200)
    tags: List[str] = Field(..., min_length=1, max_length=5)
    photo_id: Optional[str] = Field(None, max_length=64)
    consent_publication: bool


class CommunityDiscussionInput(BaseModel):
    kind: Literal["idea", "question", "advice", "collab"]
    title: str = Field(..., min_length=5, max_length=120)
    body: str = Field(..., min_length=10, max_length=2000)
    tags: List[str] = Field(default_factory=list, max_length=5)


class CommunityCommentInput(BaseModel):
    target_type: Literal["story", "prompt", "discussion"]
    target_id: str = Field(..., min_length=1, max_length=64)
    parent_id: Optional[str] = Field(None, max_length=64)
    body: str = Field(..., min_length=2, max_length=1000)


class CommunityReportInput(BaseModel):
    target_type: Literal["story", "comment", "discussion"]
    target_id: str = Field(..., min_length=1, max_length=64)
    reason: Literal["harassment", "spam", "privacy", "hate", "other"]
    details: str = Field("", max_length=500)


class CommunityPromptInput(BaseModel):
    title: str = Field(..., min_length=5, max_length=120)
    body: str = Field(..., min_length=10, max_length=1000)
    starts_at: Optional[str] = Field(None, max_length=40)
    ends_at: Optional[str] = Field(None, max_length=40)
    design_choices: List[Dict[str, str]] = Field(default_factory=list, max_length=8)
    status: Literal["active", "archived"] = "active"


class CommunityModerationInput(BaseModel):
    status: Literal["pending", "approved", "rejected", "hidden"]
    pinned: Optional[bool] = None


class CommunityReportModerationInput(BaseModel):
    status: Literal["resolved", "dismissed"]


class CommunityDesignVoteInput(BaseModel):
    choice_id: str = Field(..., min_length=1, max_length=32)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _iso(value: Optional[datetime] = None) -> str:
    return (value or _utcnow()).isoformat()


def _plain_text(value: str, max_length: int) -> str:
    text = re.sub(r"<[^>]*>", " ", str(value or ""))
    text = re.sub(r"\s+", " ", text).strip()
    return text[:max_length]


def _slug_piece(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
    return slug[:48].strip("-")


def _validate_image(data: bytes, content_type: str) -> tuple[str, str]:
    mime = (content_type or "").split(";", 1)[0].strip().lower()
    signatures = {
        "image/jpeg": (b"\xff\xd8\xff", "jpg"),
        "image/png": (b"\x89PNG\r\n\x1a\n", "png"),
    }
    if mime == "image/webp" and len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp", mime
    if mime in signatures:
        signature, extension = signatures[mime]
        if data.startswith(signature):
            return extension, mime
    raise HTTPException(status_code=400, detail="invalid_image")


def _is_flagged(text: str) -> bool:
    links = re.findall(r"https?://|www\.", text.lower())
    if len(links) > 1:
        return True
    banned_words = {
        word.strip().lower()
        for word in os.environ.get("COMMUNITY_BANNED_WORDS", "").split(",")
        if word.strip()
    }
    banned_words.update({"buy now", "click here", "free bitcoin"})
    normalized = f" {text.lower()} "
    return any(f" {word} " in normalized for word in banned_words)


def _public_profile(profile: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "member_id": profile["member_id"],
        "username": profile.get("username", ""),
        "display_name": profile.get("display_name", "Wrong Crowd member"),
        "city": profile.get("city", ""),
        "avatar_url": profile.get("avatar_url"),
        "bio": profile.get("bio", ""),
        "badges": profile.get("badges", []),
        "joined_at": profile.get("joined_at"),
    }


def _public_story(story: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": story["id"],
        "slug": story["slug"],
        "author_id": story["member_id"],
        "display_name": story["display_name"],
        "city": story["city"],
        "tags": story["tags"],
        "when_called": story["when_called"],
        "what_next": story["what_next"],
        "building_now": story["building_now"],
        "excerpt": story["excerpt"],
        "photo_url": f"/api/community/stories/{story['slug']}/photo" if story.get("photo_path") else None,
        "support_count": story.get("support_count", 0),
        "created_at": story["created_at"],
        "approved_at": story.get("approved_at"),
    }


def create_community_router(
    database: Any,
    resolve_member_id: Callable,
    admin_guard: Callable,
    upload_private_photo: Callable,
    fetch_private_photo: Callable,
    delete_private_photo: Callable,
    send_email_digest: Callable,
) -> APIRouter:
    router = APIRouter(prefix="/community", tags=["Community"])
    indexes_ready = False
    indexes_lock = asyncio.Lock()

    async def ensure_indexes() -> None:
        nonlocal indexes_ready
        if indexes_ready:
            return
        async with indexes_lock:
            if indexes_ready:
                return
            try:
                await database.community_profiles.create_index("member_id", unique=True)
                await database.community_profiles.create_index("username", unique=True)
                await database.community_profiles.create_index("joined_at")
                await database.community_stories.create_index("slug", unique=True)
                await database.community_stories.create_index([("status", 1), ("created_at", -1)])
                await database.community_stories.create_index([("member_id", 1), ("created_at", -1)])
                await database.community_supports.create_index(
                    [("member_id", 1), ("story_id", 1)], unique=True
                )
                await database.community_discussion_supports.create_index(
                    [("member_id", 1), ("discussion_id", 1)], unique=True
                )
                await database.community_comments.create_index(
                    [("target_type", 1), ("target_id", 1), ("status", 1), ("created_at", 1)]
                )
                await database.community_discussions.create_index(
                    [("status", 1), ("pinned", -1), ("created_at", -1)]
                )
                await database.community_prompts.create_index([("status", 1), ("created_at", -1)])
                await database.community_reports.create_index(
                    [("member_id", 1), ("target_type", 1), ("target_id", 1)], unique=True
                )
                await database.community_design_votes.create_index(
                    [("member_id", 1), ("prompt_id", 1)], unique=True
                )
                await database.community_notifications.create_index(
                    [("recipient_id", 1), ("read", 1), ("created_at", -1)]
                )
                await database.community_uploads.create_index(
                    "expires_at", expireAfterSeconds=0
                )
                await database.community_rate_limits.create_index(
                    "expires_at", expireAfterSeconds=0
                )
                indexes_ready = True
            except RuntimeError as error:
                logger.error("Community persistence is unavailable (%s)", type(error).__name__)
                raise HTTPException(
                    status_code=503,
                    detail="community_storage_unavailable",
                ) from error

    async def require_member(nalayak_session: Optional[str] = Cookie(None)) -> str:
        return str(await resolve_member_id(nalayak_session))

    async def consume_rate_limit(
        member_id: str,
        action: str,
        maximum: int,
        window_seconds: int,
    ) -> None:
        bucket = int(_utcnow().timestamp()) // window_seconds
        now = _utcnow()
        result = await database.community_rate_limits.find_one_and_update(
            {"_id": f"{member_id}:{action}:{bucket}"},
            {
                "$inc": {"count": 1},
                "$setOnInsert": {
                    "expires_at": now + timedelta(seconds=window_seconds * 2),
                },
            },
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        if result["count"] > maximum:
            raise HTTPException(status_code=429, detail="community_rate_limited")

    async def get_profile(member_id: str) -> Optional[Dict[str, Any]]:
        return await database.community_profiles.find_one({"member_id": member_id})

    async def require_profile(member_id: str) -> Dict[str, Any]:
        profile = await get_profile(member_id)
        if not profile:
            raise HTTPException(status_code=409, detail="join_community_first")
        return profile

    async def create_notification(
        recipient_id: Optional[str],
        actor_id: str,
        actor_name: str,
        kind: str,
        thread_id: str,
        message: str,
    ) -> None:
        if not recipient_id or recipient_id == actor_id:
            return
        recipient = await get_profile(recipient_id)
        if not recipient:
            return
        if actor_id in recipient.get("blocked_member_ids", []):
            return
        if thread_id in recipient.get("muted_thread_ids", []):
            return
        await database.community_notifications.insert_one(
            {
                "id": str(uuid.uuid4()),
                "recipient_id": recipient_id,
                "actor_id": actor_id,
                "actor_name": actor_name,
                "kind": kind,
                "thread_id": thread_id,
                "message": message,
                "read": False,
                "created_at": _iso(),
            }
        )

    async def resolve_comment_target(
        target_type: str,
        target_id: str,
    ) -> Dict[str, Any]:
        if target_type == "story":
            target = await database.community_stories.find_one(
                {"id": target_id, "status": "approved"}
            )
        elif target_type == "discussion":
            target = await database.community_discussions.find_one(
                {"id": target_id, "status": "approved"}
            )
        else:
            target = await database.community_prompts.find_one({"id": target_id})
        if not target:
            raise HTTPException(status_code=404, detail="community_target_not_found")
        return target

    @router.get("/stats")
    async def community_stats():
        await ensure_indexes()
        now = _utcnow()
        return {
            "members": await database.community_profiles.count_documents({}),
            "stories": await database.community_stories.count_documents({"status": "approved"}),
            "discussions": await database.community_discussions.count_documents({"status": "approved"}),
            "updated_at": _iso(now),
        }

    @router.post("/join")
    async def join_community(
        input: CommunityJoinInput,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        display_name = _plain_text(input.display_name, 80)
        if len(display_name) < 2:
            raise HTTPException(status_code=422, detail="display_name_too_short")
        profile = await get_profile(member_id)
        if profile:
            await database.community_profiles.update_one(
                {"member_id": member_id},
                {
                    "$set": {
                        "display_name": display_name,
                        "city": _plain_text(input.city, 80),
                    }
                },
            )
            profile = await get_profile(member_id)
            return {"profile": _public_profile(profile), "created": False}

        counter = await database.community_counters.find_one_and_update(
            {"_id": "members"},
            {"$inc": {"count": 1}},
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        member_suffix = re.sub(r"[^a-z0-9]", "", member_id.lower())[-6:] or uuid.uuid4().hex[:6]
        username = f"{_slug_piece(display_name).replace('-', '_')[:20]}_{member_suffix}"
        now = _iso()
        profile = {
            "member_id": member_id,
            "username": username,
            "display_name": display_name,
            "city": _plain_text(input.city, 80),
            "avatar_url": None,
            "bio": "",
            "badges": ["founding_500"] if counter["count"] <= 500 else [],
            "joined_at": now,
            "blocked_member_ids": [],
            "muted_thread_ids": [],
            "email_digest": False,
        }
        try:
            await database.community_profiles.insert_one(profile)
        except DuplicateKeyError:
            profile = await get_profile(member_id)
            if not profile:
                raise
            return {"profile": _public_profile(profile), "created": False}
        return {"profile": _public_profile(profile), "created": True}

    @router.get("/me")
    async def community_me(member_id: str = Depends(require_member)):
        await ensure_indexes()
        profile = await require_profile(member_id)
        return {
            "profile": _public_profile(profile),
            "muted_thread_ids": profile.get("muted_thread_ids", []),
            "unread_notifications": await database.community_notifications.count_documents(
                {"recipient_id": member_id, "read": False}
            ),
        }

    @router.get("/me/stories")
    async def own_stories(member_id: str = Depends(require_member)):
        await ensure_indexes()
        await require_profile(member_id)
        cursor = (
            database.community_stories.find(
                {"member_id": member_id, "status": {"$ne": "hidden"}}, {"_id": 0}
            )
            .sort("created_at", -1)
            .limit(50)
        )
        return {
            "stories": [
                {
                    "id": story["id"],
                    "slug": story["slug"],
                    "status": story["status"],
                    "created_at": story["created_at"],
                    "excerpt": story["excerpt"],
                }
                async for story in cursor
            ]
        }

    @router.get("/stories")
    async def list_stories(
        page: int = Query(1, ge=1),
        limit: int = Query(12, ge=1, le=30),
        tag: Optional[str] = Query(None, max_length=40),
        city: Optional[str] = Query(None, max_length=80),
        search: Optional[str] = Query(None, max_length=100),
        nalayak_session: Optional[str] = Cookie(None),
    ):
        await ensure_indexes()
        criteria: Dict[str, Any] = {"status": "approved"}
        if nalayak_session:
            try:
                member_id = str(await resolve_member_id(nalayak_session))
                profile = await get_profile(member_id)
                if profile and profile.get("blocked_member_ids"):
                    criteria["member_id"] = {"$nin": profile["blocked_member_ids"]}
            except HTTPException as error:
                if error.status_code != 401:
                    raise
        if tag:
            criteria["tags"] = tag.strip().lower()
        if city:
            criteria["city"] = {"$regex": re.escape(city.strip()), "$options": "i"}
        if search:
            expression = re.escape(search.strip())
            criteria["$or"] = [
                {"display_name": {"$regex": expression, "$options": "i"}},
                {"city": {"$regex": expression, "$options": "i"}},
                {"when_called": {"$regex": expression, "$options": "i"}},
                {"what_next": {"$regex": expression, "$options": "i"}},
                {"building_now": {"$regex": expression, "$options": "i"}},
            ]
        total = await database.community_stories.count_documents(criteria)
        cursor = (
            database.community_stories.find(criteria, {"_id": 0})
            .sort("approved_at", -1)
            .skip((page - 1) * limit)
            .limit(limit)
        )
        stories = [_public_story(story) async for story in cursor]
        return {"stories": stories, "page": page, "limit": limit, "total": total, "has_more": page * limit < total}

    @router.get("/stories/{slug}")
    async def get_story(slug: str):
        await ensure_indexes()
        story = await database.community_stories.find_one(
            {"slug": slug, "status": "approved"}, {"_id": 0}
        )
        if not story:
            raise HTTPException(status_code=404, detail="story_not_found")
        return {"story": _public_story(story)}

    @router.get("/stories/{slug}/photo")
    async def get_story_photo(slug: str):
        await ensure_indexes()
        story = await database.community_stories.find_one(
            {"slug": slug, "status": "approved"},
            {"photo_path": 1, "photo_content_type": 1},
        )
        if not story or not story.get("photo_path"):
            raise HTTPException(status_code=404, detail="photo_not_found")
        data, content_type = await fetch_private_photo(story["photo_path"])
        return Response(
            content=data,
            media_type=content_type or story.get("photo_content_type", "application/octet-stream"),
            headers={"Cache-Control": "public, max-age=86400"},
        )

    @router.post("/upload")
    async def upload_story_photo(
        file: UploadFile = File(...),
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        await require_profile(member_id)
        data = await file.read(COMMUNITY_PHOTO_MAX_BYTES + 1)
        if len(data) > COMMUNITY_PHOTO_MAX_BYTES:
            raise HTTPException(status_code=413, detail="file_too_large")
        extension, content_type = _validate_image(data, file.content_type or "")
        photo_id = str(uuid.uuid4())
        path = f"community/{photo_id}.{extension}"
        await upload_private_photo(path, data, content_type)
        await database.community_uploads.insert_one(
            {
                "id": photo_id,
                "member_id": member_id,
                "storage_path": path,
                "content_type": content_type,
                "created_at": _utcnow(),
                "expires_at": _utcnow() + timedelta(hours=24),
                "used": False,
            }
        )
        return {"photo_id": photo_id}

    @router.post("/stories", status_code=201)
    async def submit_story(
        input: CommunityStoryInput,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        profile = await require_profile(member_id)
        await consume_rate_limit(member_id, "story", 2, 86400)
        if not input.consent_publication:
            raise HTTPException(status_code=422, detail="publication_consent_required")

        answers = {
            "when_called": _plain_text(input.when_called, 500),
            "what_next": _plain_text(input.what_next, 1200),
            "building_now": _plain_text(input.building_now, 1200),
        }
        if any(len(answer) < 5 for answer in answers.values()):
            raise HTTPException(status_code=422, detail="story_answer_too_short")
        tags = list(dict.fromkeys(tag.strip().lower() for tag in input.tags))
        if any(tag not in COMMUNITY_TAGS for tag in tags):
            raise HTTPException(status_code=422, detail="invalid_story_tag")

        photo = None
        if input.photo_id:
            photo = await database.community_uploads.find_one_and_update(
                {
                    "id": input.photo_id,
                    "member_id": member_id,
                    "used": False,
                    "expires_at": {"$gt": _utcnow()},
                },
                {"$set": {"used": True}},
                return_document=ReturnDocument.BEFORE,
            )
            if not photo:
                raise HTTPException(status_code=400, detail="invalid_story_photo")

        story_id = str(uuid.uuid4())
        name = _plain_text(input.display_name, 80) or profile["display_name"]
        body = " ".join(answers.values())
        slug_base = _slug_piece(name) or "wrong-crowd"
        story = {
            "id": story_id,
            "slug": f"{slug_base}-{story_id[:8]}",
            "member_id": member_id,
            "display_name": name,
            "city": _plain_text(input.city, 80),
            "tags": tags,
            **answers,
            "excerpt": _plain_text(body, 220),
            "photo_path": photo.get("storage_path") if photo else None,
            "photo_content_type": photo.get("content_type") if photo else None,
            "image_moderation_status": "review_required" if photo else "no_photo",
            "consent_publication": True,
            "status": "pending",
            "support_count": 0,
            "created_at": _iso(),
            "approved_at": None,
        }
        await database.community_stories.insert_one(story)
        return {
            "success": True,
            "status": "pending",
            "message": "Your story is in the moderation queue. We usually review submissions within 2 business days.",
            "story_id": story_id,
        }

    @router.delete("/stories/{story_id}")
    async def delete_own_story(
        story_id: str,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        story = await database.community_stories.find_one(
            {"id": story_id, "member_id": member_id}
        )
        if not story:
            raise HTTPException(status_code=404, detail="story_not_found")
        await database.community_stories.update_one(
            {"id": story_id, "member_id": member_id},
            {"$set": {"status": "hidden", "deleted_at": _iso(), "photo_path": None}},
        )
        if story.get("photo_path"):
            await delete_private_photo(story["photo_path"])
        return {"success": True}

    @router.post("/stories/{story_id}/support")
    async def support_story(
        story_id: str,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        profile = await require_profile(member_id)
        story = await database.community_stories.find_one(
            {"id": story_id, "status": "approved"}
        )
        if not story:
            raise HTTPException(status_code=404, detail="story_not_found")
        try:
            await database.community_supports.insert_one(
                {
                    "member_id": member_id,
                    "story_id": story_id,
                    "story_member_id": story["member_id"],
                    "created_at": _iso(),
                }
            )
        except DuplicateKeyError:
            return {"supported": True, "already_supported": True}
        await database.community_stories.update_one(
            {"id": story_id}, {"$inc": {"support_count": 1}}
        )
        await create_notification(
            story["member_id"],
            member_id,
            profile["display_name"],
            "support",
            f"story:{story_id}",
            f"{profile['display_name']} feels this story.",
        )
        return {"supported": True, "already_supported": False}

    @router.get("/prompts")
    async def list_prompts():
        await ensure_indexes()
        active = await database.community_prompts.find_one(
            {"status": "active"}, {"_id": 0}, sort=[("created_at", -1)]
        )
        if active:
            active["vote_counts"] = {
                choice["id"]: await database.community_design_votes.count_documents(
                    {"prompt_id": active["id"], "choice_id": choice["id"]}
                )
                for choice in active.get("design_choices", [])
            }
        cursor = (
            database.community_prompts.find({"status": "archived"}, {"_id": 0})
            .sort("created_at", -1)
            .limit(12)
        )
        archive = [prompt async for prompt in cursor]
        return {"current": active, "archive": archive}

    @router.post("/prompts/{prompt_id}/vote")
    async def vote_design(
        prompt_id: str,
        input: CommunityDesignVoteInput,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        await require_profile(member_id)
        await consume_rate_limit(member_id, "design_vote", 20, 3600)
        prompt = await database.community_prompts.find_one(
            {"id": prompt_id, "status": "active"}
        )
        choice_id = input.choice_id.strip()
        if not prompt or choice_id not in {
            str(choice.get("id", "")) for choice in prompt.get("design_choices", [])
        }:
            raise HTTPException(status_code=404, detail="design_choice_not_found")
        await database.community_design_votes.update_one(
            {"member_id": member_id, "prompt_id": prompt_id},
            {
                "$set": {
                    "choice_id": choice_id,
                    "updated_at": _iso(),
                },
                "$setOnInsert": {"created_at": _iso()},
            },
            upsert=True,
        )
        return {"success": True}

    @router.get("/discussions")
    async def list_discussions(
        page: int = Query(1, ge=1),
        limit: int = Query(12, ge=1, le=30),
        kind: Optional[str] = Query(None, max_length=20),
        tag: Optional[str] = Query(None, max_length=40),
        nalayak_session: Optional[str] = Cookie(None),
    ):
        await ensure_indexes()
        criteria: Dict[str, Any] = {"status": "approved"}
        if nalayak_session:
            try:
                member_id = str(await resolve_member_id(nalayak_session))
                profile = await get_profile(member_id)
                if profile and profile.get("blocked_member_ids"):
                    criteria["member_id"] = {"$nin": profile["blocked_member_ids"]}
            except HTTPException as error:
                if error.status_code != 401:
                    raise
        if kind in ("idea", "question", "advice", "collab"):
            criteria["kind"] = kind
        if tag:
            criteria["tags"] = tag.strip().lower()
        total = await database.community_discussions.count_documents(criteria)
        cursor = (
            database.community_discussions.find(criteria, {"_id": 0})
            .sort([("pinned", -1), ("created_at", -1)])
            .skip((page - 1) * limit)
            .limit(limit)
        )
        items = [item async for item in cursor]
        return {"discussions": items, "page": page, "limit": limit, "total": total, "has_more": page * limit < total}

    @router.post("/discussions", status_code=201)
    async def create_discussion(
        input: CommunityDiscussionInput,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        profile = await require_profile(member_id)
        await consume_rate_limit(member_id, "discussion", 3, 86400)
        title = _plain_text(input.title, 120)
        body = _plain_text(input.body, 2000)
        if len(title) < 5 or len(body) < 10:
            raise HTTPException(status_code=422, detail="discussion_too_short")
        tags = list(dict.fromkeys(_slug_piece(tag) for tag in input.tags if _slug_piece(tag)))[:5]
        count = await database.community_discussions.count_documents({"member_id": member_id})
        status = "pending" if count == 0 or _is_flagged(f"{title} {body}") else "approved"
        item_id = str(uuid.uuid4())
        discussion = {
            "id": item_id,
            "slug": f"{_slug_piece(title) or 'discussion'}-{item_id[:8]}",
            "member_id": member_id,
            "display_name": profile["display_name"],
            "kind": input.kind,
            "title": title,
            "body": body,
            "tags": tags,
            "status": status,
            "pinned": False,
            "support_count": 0,
            "created_at": _iso(),
        }
        await database.community_discussions.insert_one(discussion)
        return {"success": True, "status": status, "discussion": discussion}

    @router.get("/discussions/{slug}")
    async def get_discussion(slug: str):
        await ensure_indexes()
        item = await database.community_discussions.find_one(
            {"slug": slug, "status": "approved"}, {"_id": 0}
        )
        if not item:
            raise HTTPException(status_code=404, detail="discussion_not_found")
        return {"discussion": item}

    @router.post("/discussions/{discussion_id}/support")
    async def support_discussion(
        discussion_id: str,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        profile = await require_profile(member_id)
        discussion = await database.community_discussions.find_one(
            {"id": discussion_id, "status": "approved"}
        )
        if not discussion:
            raise HTTPException(status_code=404, detail="discussion_not_found")
        try:
            await database.community_discussion_supports.insert_one(
                {
                    "member_id": member_id,
                    "discussion_id": discussion_id,
                    "discussion_member_id": discussion["member_id"],
                    "created_at": _iso(),
                }
            )
        except DuplicateKeyError:
            return {"supported": True, "already_supported": True}
        await database.community_discussions.update_one(
            {"id": discussion_id}, {"$inc": {"support_count": 1}}
        )
        await create_notification(
            discussion["member_id"],
            member_id,
            profile["display_name"],
            "support",
            f"discussion:{discussion_id}",
            f"{profile['display_name']} supports your discussion.",
        )
        return {"supported": True, "already_supported": False}

    @router.post("/comments", status_code=201)
    async def create_comment(
        input: CommunityCommentInput,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        profile = await require_profile(member_id)
        await consume_rate_limit(member_id, "comment", 5, 600)
        if _utcnow() - datetime.fromisoformat(profile["joined_at"]) < timedelta(hours=24):
            await consume_rate_limit(member_id, "new_account_comment", 3, 86400)
        target = await resolve_comment_target(input.target_type, input.target_id)
        body = _plain_text(input.body, 1000)
        if len(body) < 2:
            raise HTTPException(status_code=422, detail="comment_too_short")
        parent = None
        if input.parent_id:
            parent = await database.community_comments.find_one(
                {
                    "id": input.parent_id,
                    "target_type": input.target_type,
                    "target_id": input.target_id,
                    "status": "approved",
                }
            )
            if not parent:
                raise HTTPException(status_code=404, detail="parent_comment_not_found")
        existing_count = await database.community_comments.count_documents(
            {"member_id": member_id, "status": "approved"}
        )
        status = "pending" if existing_count == 0 or _is_flagged(body) else "approved"
        comment_id = str(uuid.uuid4())
        thread_id = f"{input.target_type}:{input.target_id}"
        comment = {
            "id": comment_id,
            "target_type": input.target_type,
            "target_id": input.target_id,
            "parent_id": input.parent_id,
            "thread_id": thread_id,
            "member_id": member_id,
            "display_name": profile["display_name"],
            "body": body,
            "status": status,
            "flagged": _is_flagged(body),
            "created_at": _iso(),
            "updated_at": None,
        }
        await database.community_comments.insert_one(comment)

        mentions = []
        for username in set(re.findall(r"@([a-z0-9_]{3,30})", body.lower())):
            mentioned = await database.community_profiles.find_one({"username": username})
            if mentioned:
                mentions.append({"username": username, "member_id": mentioned["member_id"]})
        if mentions:
            await database.community_comments.update_one(
                {"id": comment_id}, {"$set": {"mentions": mentions}}
            )
            comment["mentions"] = mentions
        if status == "approved":
            recipients = {target.get("member_id")}
            if parent:
                recipients.add(parent.get("member_id"))
            recipients.update(mention["member_id"] for mention in mentions)
            for recipient_id in recipients:
                is_mention = any(
                    mention["member_id"] == recipient_id for mention in mentions
                )
                await create_notification(
                    recipient_id,
                    member_id,
                    profile["display_name"],
                    "mention" if is_mention else "reply",
                    thread_id,
                    f"{profile['display_name']} mentioned you in a community thread."
                    if is_mention
                    else f"{profile['display_name']} replied in a community thread.",
                )
        return {
            "success": True,
            "status": status,
            "message": "Your comment is awaiting review." if status == "pending" else "Comment posted.",
            "comment": {key: value for key, value in comment.items() if key != "_id"},
        }

    @router.get("/comments")
    async def list_comments(
        target_type: Literal["story", "prompt", "discussion"],
        target_id: str = Query(..., min_length=1, max_length=64),
        nalayak_session: Optional[str] = Cookie(None),
    ):
        await ensure_indexes()
        await resolve_comment_target(target_type, target_id)
        blocked_ids: List[str] = []
        if nalayak_session:
            try:
                member_id = str(await resolve_member_id(nalayak_session))
                profile = await get_profile(member_id)
                blocked_ids = profile.get("blocked_member_ids", []) if profile else []
            except HTTPException as error:
                if error.status_code != 401:
                    raise
        cursor = (
            database.community_comments.find(
                {
                    "target_type": target_type,
                    "target_id": target_id,
                    "status": "approved",
                    "member_id": {"$nin": blocked_ids},
                },
                {"_id": 0},
            )
            .sort("created_at", 1)
            .limit(200)
        )
        return {"comments": [comment async for comment in cursor]}

    @router.patch("/comments/{comment_id}")
    async def edit_comment(
        comment_id: str,
        input: Dict[str, str],
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        comment = await database.community_comments.find_one(
            {"id": comment_id, "member_id": member_id, "status": {"$in": ["approved", "pending"]}}
        )
        if not comment:
            raise HTTPException(status_code=404, detail="comment_not_found")
        body = _plain_text(str(input.get("body", "")), 1000)
        if len(body) < 2:
            raise HTTPException(status_code=422, detail="comment_too_short")
        status = "pending" if _is_flagged(body) else comment["status"]
        await database.community_comments.update_one(
            {"id": comment_id, "member_id": member_id},
            {"$set": {"body": body, "status": status, "flagged": _is_flagged(body), "updated_at": _iso()}},
        )
        return {"success": True, "status": status}

    @router.delete("/comments/{comment_id}")
    async def delete_comment(
        comment_id: str,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        result = await database.community_comments.update_one(
            {"id": comment_id, "member_id": member_id, "status": {"$ne": "deleted"}},
            {"$set": {"status": "deleted", "body": "", "deleted_at": _iso()}},
        )
        if not result.modified_count:
            raise HTTPException(status_code=404, detail="comment_not_found")
        return {"success": True}

    @router.post("/reports", status_code=201)
    async def create_report(
        input: CommunityReportInput,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        await require_profile(member_id)
        await consume_rate_limit(member_id, "report", 5, 3600)
        target_collection = {
            "story": database.community_stories,
            "comment": database.community_comments,
            "discussion": database.community_discussions,
        }[input.target_type]
        target = await target_collection.find_one({"id": input.target_id})
        if not target:
            raise HTTPException(status_code=404, detail="report_target_not_found")
        report = {
            "id": str(uuid.uuid4()),
            "member_id": member_id,
            "reporter_name": (await require_profile(member_id))["display_name"],
            "target_type": input.target_type,
            "target_id": input.target_id,
            "target_author_id": target.get("member_id"),
            "reason": input.reason,
            "details": _plain_text(input.details, 500),
            "status": "open",
            "created_at": _iso(),
        }
        try:
            await database.community_reports.insert_one(report)
        except DuplicateKeyError:
            raise HTTPException(status_code=409, detail="already_reported")
        return {"success": True}

    @router.get("/notifications")
    async def list_notifications(member_id: str = Depends(require_member)):
        await ensure_indexes()
        await require_profile(member_id)
        cursor = (
            database.community_notifications.find(
                {"recipient_id": member_id}, {"_id": 0, "recipient_id": 0}
            )
            .sort("created_at", -1)
            .limit(50)
        )
        return {"notifications": [item async for item in cursor]}

    @router.post("/notifications/{notification_id}/read")
    async def mark_notification_read(
        notification_id: str,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        await database.community_notifications.update_one(
            {"id": notification_id, "recipient_id": member_id},
            {"$set": {"read": True}},
        )
        return {"success": True}

    @router.post("/notifications/digest")
    async def email_notification_digest(member_id: str = Depends(require_member)):
        await ensure_indexes()
        profile = await require_profile(member_id)
        last_sent = profile.get("last_digest_sent_at")
        if last_sent and _utcnow() - datetime.fromisoformat(last_sent) < timedelta(hours=24):
            raise HTTPException(status_code=429, detail="digest_rate_limited")
        notifications = [
            item async for item in database.community_notifications.find(
                {"recipient_id": member_id, "read": False}, {"_id": 0}
            ).sort("created_at", -1).limit(20)
        ]
        if not notifications:
            return {"sent": False, "message": "no_unread_activity"}
        await send_email_digest(member_id, notifications)
        await database.community_profiles.update_one(
            {"member_id": member_id},
            {"$set": {"last_digest_sent_at": _iso()}},
        )
        return {"sent": True, "count": len(notifications)}

    @router.put("/blocks/{blocked_member_id}")
    async def block_member(
        blocked_member_id: str,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        await require_profile(member_id)
        if blocked_member_id == member_id or not await get_profile(blocked_member_id):
            raise HTTPException(status_code=404, detail="member_not_found")
        await database.community_profiles.update_one(
            {"member_id": member_id},
            {"$addToSet": {"blocked_member_ids": blocked_member_id}},
        )
        return {"success": True}

    @router.delete("/blocks/{blocked_member_id}")
    async def unblock_member(
        blocked_member_id: str,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        await database.community_profiles.update_one(
            {"member_id": member_id},
            {"$pull": {"blocked_member_ids": blocked_member_id}},
        )
        return {"success": True}

    @router.put("/threads/{thread_id:path}/mute")
    async def mute_thread(
        thread_id: str,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        await require_profile(member_id)
        await database.community_profiles.update_one(
            {"member_id": member_id},
            {"$addToSet": {"muted_thread_ids": thread_id}},
        )
        return {"success": True}

    @router.delete("/threads/{thread_id:path}/mute")
    async def unmute_thread(
        thread_id: str,
        member_id: str = Depends(require_member),
    ):
        await ensure_indexes()
        await database.community_profiles.update_one(
            {"member_id": member_id},
            {"$pull": {"muted_thread_ids": thread_id}},
        )
        return {"success": True}

    @router.get("/profiles/{member_id}")
    async def public_profile(member_id: str):
        await ensure_indexes()
        profile = await get_profile(member_id)
        if not profile:
            raise HTTPException(status_code=404, detail="member_not_found")
        stories_cursor = (
            database.community_stories.find(
                {"member_id": member_id, "status": "approved"}, {"_id": 0}
            )
            .sort("approved_at", -1)
            .limit(12)
        )
        discussions_cursor = (
            database.community_discussions.find(
                {"member_id": member_id, "status": "approved"}, {"_id": 0}
            )
            .sort("created_at", -1)
            .limit(12)
        )
        stories = [story async for story in stories_cursor]
        discussion_items = [item async for item in discussions_cursor]
        support_count = await database.community_supports.count_documents(
            {"story_member_id": member_id}
        ) + await database.community_discussion_supports.count_documents(
            {"discussion_member_id": member_id}
        )
        avatar_story = next((story for story in stories if story.get("photo_path")), None)
        public = _public_profile(profile)
        if avatar_story:
            public["avatar_url"] = f"/api/community/stories/{avatar_story['slug']}/photo"
        return {
            "profile": public,
            "stories": [_public_story(story) for story in stories],
            "discussions": discussion_items,
            "supports_received": support_count,
            "story_count": await database.community_stories.count_documents(
                {"member_id": member_id, "status": "approved"}
            ),
            "discussion_count": await database.community_discussions.count_documents(
                {"member_id": member_id, "status": "approved"}
            ),
        }

    @router.get("/admin/queue")
    async def admin_community_queue(admin: Dict[str, Any] = Depends(admin_guard)):
        await ensure_indexes()
        stories = [
            item async for item in database.community_stories.find(
                {"status": {"$in": ["pending", "approved", "rejected", "hidden"]}},
                {"_id": 0},
            ).sort("created_at", -1).limit(200)
        ]
        comments = [
            item async for item in database.community_comments.find(
                {"status": {"$in": ["pending", "approved", "rejected", "hidden"]}},
                {"_id": 0},
            ).sort("created_at", -1).limit(200)
        ]
        discussions = [
            item async for item in database.community_discussions.find(
                {"status": {"$in": ["pending", "approved", "rejected", "hidden"]}},
                {"_id": 0},
            ).sort("created_at", -1).limit(200)
        ]
        reports = [
            item async for item in database.community_reports.find(
                {"status": "open"}, {"_id": 0}
            ).sort("created_at", -1).limit(200)
        ]
        target_collections = {
            "story": database.community_stories,
            "comment": database.community_comments,
            "discussion": database.community_discussions,
        }
        for report in reports:
            target = await target_collections[report["target_type"]].find_one(
                {"id": report["target_id"]},
                {"title": 1, "body": 1, "excerpt": 1, "when_called": 1, "what_next": 1, "building_now": 1},
            )
            if target:
                report["target_excerpt"] = _plain_text(
                    " ".join(
                        str(target.get(field, ""))
                        for field in ("title", "excerpt", "body", "when_called", "what_next", "building_now")
                    ),
                    400,
                )
        prompts = [
            item async for item in database.community_prompts.find(
                {}, {"_id": 0}
            ).sort("created_at", -1).limit(50)
        ]
        now = _utcnow()
        members = database.community_profiles
        return {
            "stories": stories,
            "comments": comments,
            "discussions": discussions,
            "reports": reports,
            "prompts": prompts,
            "counts": {
                "joins_today": await members.count_documents(
                    {"joined_at": {"$gte": _iso(now - timedelta(days=1))}}
                ),
                "joins_7d": await members.count_documents(
                    {"joined_at": {"$gte": _iso(now - timedelta(days=7))}}
                ),
                "joins_30d": await members.count_documents(
                    {"joined_at": {"$gte": _iso(now - timedelta(days=30))}}
                ),
                "stories_pending": await database.community_stories.count_documents(
                    {"status": "pending"}
                ),
                "stories_approved": await database.community_stories.count_documents(
                    {"status": "approved"}
                ),
            },
        }

    @router.get("/admin/stories/{story_id}/photo")
    async def admin_story_photo(
        story_id: str,
        admin: Dict[str, Any] = Depends(admin_guard),
    ):
        await ensure_indexes()
        story = await database.community_stories.find_one(
            {"id": story_id}, {"photo_path": 1, "photo_content_type": 1}
        )
        if not story or not story.get("photo_path"):
            raise HTTPException(status_code=404, detail="photo_not_found")
        data, content_type = await fetch_private_photo(story["photo_path"])
        return Response(
            content=data,
            media_type=content_type or story.get("photo_content_type", "application/octet-stream"),
            headers={"Cache-Control": "private, no-store"},
        )

    @router.patch("/admin/stories/{story_id}")
    async def moderate_story(
        story_id: str,
        input: CommunityModerationInput,
        admin: Dict[str, Any] = Depends(admin_guard),
    ):
        await ensure_indexes()
        story = await database.community_stories.find_one({"id": story_id})
        if not story:
            raise HTTPException(status_code=404, detail="story_not_found")
        fields: Dict[str, Any] = {"status": input.status, "moderated_at": _iso()}
        if input.status == "approved":
            fields["approved_at"] = _iso()
            if story.get("photo_path"):
                fields["image_moderation_status"] = "approved"
        if input.status in ("rejected", "hidden") and story.get("photo_path"):
            fields["photo_path"] = None
            fields["image_moderation_status"] = "removed"
        result = await database.community_stories.update_one(
            {"id": story_id}, {"$set": fields}
        )
        if not result.matched_count:
            raise HTTPException(status_code=404, detail="story_not_found")
        if input.status == "approved":
            await create_notification(
                story["member_id"],
                "admin",
                "NALAYAK",
                "story_approved",
                f"story:{story_id}",
                "Your story is now live in The Wrong Crowd.",
            )
        elif input.status in ("rejected", "hidden") and story.get("photo_path"):
            await delete_private_photo(story["photo_path"])
        return {"success": True, "status": input.status}

    @router.patch("/admin/comments/{comment_id}")
    async def moderate_comment(
        comment_id: str,
        input: CommunityModerationInput,
        admin: Dict[str, Any] = Depends(admin_guard),
    ):
        await ensure_indexes()
        comment = await database.community_comments.find_one({"id": comment_id})
        if not comment:
            raise HTTPException(status_code=404, detail="comment_not_found")
        result = await database.community_comments.update_one(
            {"id": comment_id},
            {"$set": {"status": input.status, "moderated_at": _iso()}},
        )
        if not result.matched_count:
            raise HTTPException(status_code=404, detail="comment_not_found")
        if input.status == "approved" and comment.get("status") != "approved":
            target = await resolve_comment_target(
                comment["target_type"], comment["target_id"]
            )
            recipients = {target.get("member_id")}
            if comment.get("parent_id"):
                parent = await database.community_comments.find_one(
                    {"id": comment["parent_id"]}
                )
                if parent:
                    recipients.add(parent.get("member_id"))
            recipients.update(
                mention.get("member_id") for mention in comment.get("mentions", [])
            )
            for recipient_id in recipients:
                await create_notification(
                    recipient_id,
                    comment["member_id"],
                    comment["display_name"],
                    "reply",
                    comment["thread_id"],
                    f"{comment['display_name']} replied in a community thread.",
                )
        return {"success": True, "status": input.status}

    @router.patch("/admin/discussions/{discussion_id}")
    async def moderate_discussion(
        discussion_id: str,
        input: CommunityModerationInput,
        admin: Dict[str, Any] = Depends(admin_guard),
    ):
        await ensure_indexes()
        updates: Dict[str, Any] = {"status": input.status, "moderated_at": _iso()}
        if input.pinned is not None:
            updates["pinned"] = input.pinned
        result = await database.community_discussions.update_one(
            {"id": discussion_id}, {"$set": updates}
        )
        if not result.matched_count:
            raise HTTPException(status_code=404, detail="discussion_not_found")
        return {"success": True, "status": input.status}

    @router.patch("/admin/reports/{report_id}")
    async def moderate_report(
        report_id: str,
        input: CommunityReportModerationInput,
        admin: Dict[str, Any] = Depends(admin_guard),
    ):
        await ensure_indexes()
        result = await database.community_reports.update_one(
            {"id": report_id, "status": "open"},
            {"$set": {"status": input.status, "resolved_at": _iso()}},
        )
        if not result.matched_count:
            raise HTTPException(status_code=404, detail="report_not_found")
        return {"success": True, "status": input.status}

    @router.post("/admin/prompts", status_code=201)
    async def create_prompt(
        input: CommunityPromptInput,
        admin: Dict[str, Any] = Depends(admin_guard),
    ):
        await ensure_indexes()
        title = _plain_text(input.title, 120)
        body = _plain_text(input.body, 1000)
        choices = []
        for choice in input.design_choices:
            choice_id = _slug_piece(str(choice.get("id", "")))[:32]
            label = _plain_text(str(choice.get("label", "")), 80)
            if choice_id and label:
                choices.append({"id": choice_id, "label": label})
        if input.status == "active":
            await database.community_prompts.update_many(
                {"status": "active"}, {"$set": {"status": "archived"}}
            )
        prompt = {
            "id": str(uuid.uuid4()),
            "title": title,
            "body": body,
            "starts_at": input.starts_at,
            "ends_at": input.ends_at,
            "design_choices": choices,
            "status": input.status,
            "created_at": _iso(),
            "created_by": admin.get("admin_identity", "admin"),
        }
        await database.community_prompts.insert_one(prompt)
        return {"success": True, "prompt": {key: value for key, value in prompt.items() if key != "_id"}}

    @router.patch("/admin/prompts/{prompt_id}")
    async def update_prompt(
        prompt_id: str,
        input: CommunityPromptInput,
        admin: Dict[str, Any] = Depends(admin_guard),
    ):
        await ensure_indexes()
        if input.status == "active":
            await database.community_prompts.update_many(
                {"status": "active", "id": {"$ne": prompt_id}},
                {"$set": {"status": "archived"}},
            )
        choices = []
        for choice in input.design_choices:
            choice_id = _slug_piece(str(choice.get("id", "")))[:32]
            label = _plain_text(str(choice.get("label", "")), 80)
            if choice_id and label:
                choices.append({"id": choice_id, "label": label})
        result = await database.community_prompts.update_one(
            {"id": prompt_id},
            {
                "$set": {
                    "title": _plain_text(input.title, 120),
                    "body": _plain_text(input.body, 1000),
                    "starts_at": input.starts_at,
                    "ends_at": input.ends_at,
                    "design_choices": choices,
                    "status": input.status,
                    "updated_at": _iso(),
                }
            },
        )
        if not result.matched_count:
            raise HTTPException(status_code=404, detail="prompt_not_found")
        return {"success": True}

    @router.delete("/admin/prompts/{prompt_id}")
    async def delete_prompt(
        prompt_id: str,
        admin: Dict[str, Any] = Depends(admin_guard),
    ):
        await ensure_indexes()
        result = await database.community_prompts.delete_one({"id": prompt_id})
        if not result.deleted_count:
            raise HTTPException(status_code=404, detail="prompt_not_found")
        return {"success": True}

    return router
