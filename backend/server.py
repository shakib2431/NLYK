from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form, Header, Response, Query, Cookie, Depends, Request
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware

import os
import logging
import hashlib
import hmac
import json
import secrets
import re
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List, Dict, Any, Literal

import uuid
from datetime import datetime, timezone, timedelta
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import DuplicateKeyError, PyMongoError
from cashfree import (
    CashfreeError,
    create_order as cashfree_create_order,
    get_order as cashfree_get_order,
    get_payments as cashfree_get_payments,
    order_is_paid as cashfree_order_is_paid,
    verify_webhook_signature as verify_cashfree_webhook_signature,
)


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# Environment
# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# MongoDB connection
# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

mongo_url = os.environ.get("MONGO_URL", "").strip()
db_name = os.environ.get("DB_NAME", "").strip()

class _LazyDatabase:
    def __init__(self, url: str, name: str):
        self._url = url
        self._name = name
        self._client = None
        self._db = None

    def _get_db(self):
        if self._db is None:
            if not self._url or not self._name:
                raise RuntimeError("MONGO_URL or DB_NAME is missing from backend/.env")
            try:
                self._client = AsyncIOMotorClient(self._url, serverSelectionTimeoutMS=2000)
                self._db = self._client[self._name]
            except Exception as error:
                logger.error(
                    "MongoDB connection could not be established (%s)",
                    type(error).__name__,
                )
                raise
        return self._db

    def __getattr__(self, name):
        return getattr(self._get_db(), name)

    def __getitem__(self, name):
        return self._get_db()[name]

db = _LazyDatabase(mongo_url, db_name)
client = getattr(db, "_client", None)



# Create the main app without a prefix
app = FastAPI()


@app.get("/health", include_in_schema=False)
def health_check():
    return {"status": "ok"}


# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# NALAYAK Admin Studio & Storefront Catalog Router
from admin_catalog_routes import router as catalog_router, verify_admin as admin_guard
api_router.include_router(catalog_router)

# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# Twilio Verify OTP
# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

TWILIO_ACCOUNT_SID = os.environ.get("TWILIO_ACCOUNT_SID", "").strip()
TWILIO_AUTH_TOKEN = os.environ.get("TWILIO_AUTH_TOKEN", "").strip()
TWILIO_VERIFY_SERVICE_SID = os.environ.get(
    "TWILIO_VERIFY_SERVICE_SID", ""
).strip()

if not TWILIO_ACCOUNT_SID:
    logging.warning("TWILIO_ACCOUNT_SID is not configured")

if not TWILIO_AUTH_TOKEN:
    logging.warning("TWILIO_AUTH_TOKEN is not configured")

if not TWILIO_VERIFY_SERVICE_SID:
    logging.warning("TWILIO_VERIFY_SERVICE_SID is not configured")


class SendOTPRequest(BaseModel):
    phone: str = Field(..., min_length=1, max_length=64)


class VerifyOTPRequest(BaseModel):
    phone: str = Field(..., min_length=1, max_length=64)
    code: str = Field(..., min_length=1, max_length=10)
    name: str = Field(default="NALAYAK", max_length=100)


class SendEmailOTPRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    name: str = Field(default="", max_length=100)


class VerifyEmailOTPRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    code: str = Field(..., min_length=1, max_length=10)
    name: str = Field(default="", max_length=100)


def normalize_phone(phone: str) -> str:
    value = str(phone or "").strip()
    if not value or not _re.fullmatch(r"[+0-9().\s-]+", value):
        raise ValueError("invalid_phone")
    if value.count("+") > 1 or ("+" in value and not value.startswith("+")):
        raise ValueError("invalid_phone")

    digits = _re.sub(r"\D", "", value)
    if value.startswith("+"):
        if len(digits) != 12 or not digits.startswith("91"):
            raise ValueError("invalid_phone")
        national_number = digits[2:]
    elif len(digits) == 10:
        national_number = digits
    elif len(digits) == 12 and digits.startswith("91"):
        national_number = digits[2:]
    else:
        raise ValueError("invalid_phone")

    if not national_number.startswith(tuple("6789")):
        raise ValueError("invalid_phone")

    return f"+91{national_number}"


def otp_error_response(status_code: int, code: str, message: str):
    return JSONResponse(
        status_code=status_code,
        content={
            "success": False,
            "error": {"code": code, "message": message},
            "detail": message,
        },
    )


def twilio_error_code(response) -> int | None:
    try:
        value = response.json().get("code")
    except (ValueError, AttributeError):
        return None

    if isinstance(value, int):
        return value
    if isinstance(value, str) and value.isdigit() and len(value) <= 6:
        return int(value)
    return None


def twilio_otp_error(response, operation: str):
    provider_code = twilio_error_code(response)
    logging.getLogger(__name__).warning(
        "Twilio Verify %s rejected status=%s code=%s",
        operation,
        response.status_code,
        provider_code if provider_code is not None else "unknown",
    )

    if provider_code == 21608:
        return otp_error_response(
            403,
            "recipient_not_verified",
            "This number is not approved to receive verification messages. Contact support or try an approved number.",
        )

    if response.status_code == 429 or provider_code in {
        20429,
        60202,
        60203,
        60212,
    }:
        return otp_error_response(
            429,
            "rate_limited",
            "Too many OTP attempts. Wait a few minutes before trying again.",
        )

    if provider_code == 60200:
        if operation == "send":
            return otp_error_response(
                400,
                "invalid_phone",
                "Enter a valid 10-digit Indian mobile number.",
            )
        return otp_error_response(
            400,
            "invalid_code",
            "Enter the verification code you received.",
        )

    if operation == "verify" and response.status_code == 404:
        return otp_error_response(
            401,
            "invalid_code",
            "That OTP is invalid or has expired. Request a new code and try again.",
        )

    if (
        provider_code in {20003, 20404}
        or response.status_code in {401, 403, 404}
    ):
        return otp_error_response(
            503,
            "service_configuration",
            "OTP login is temporarily unavailable. Please contact support.",
        )

    return otp_error_response(
        502,
        "provider_error",
        "We could not complete OTP login. Please try again later.",
    )


async def twilio_verify_request(
    endpoint: str,
    data: dict,
):
    url = (
        f"https://verify.twilio.com/v2/"
        f"Services/{TWILIO_VERIFY_SERVICE_SID}/{endpoint}"
    )

    async with _httpx.AsyncClient(timeout=15.0) as http:
        response = await http.post(
            url,
            data=data,
            auth=(
                TWILIO_ACCOUNT_SID,
                TWILIO_AUTH_TOKEN,
            ),
        )

    return response


async def call_twilio_verify(endpoint: str, data: dict, operation: str):
    try:
        return await twilio_verify_request(endpoint, data)
    except _httpx.TimeoutException as error:
        logging.getLogger(__name__).warning(
            "Twilio Verify %s timed out (%s)",
            operation,
            type(error).__name__,
        )
    except _httpx.RequestError as error:
        logging.getLogger(__name__).error(
            "Twilio Verify %s transport failure (%s)",
            operation,
            type(error).__name__,
        )
    except Exception as error:
        logging.getLogger(__name__).error(
            "Twilio Verify %s unexpected failure (%s)",
            operation,
            type(error).__name__,
        )

    return otp_error_response(
        503,
        "provider_unavailable",
        "OTP login is temporarily unavailable. Please wait a moment and try again.",
    )


@api_router.post("/auth/send-otp")
async def send_otp(payload: SendOTPRequest):
    if not TWILIO_ACCOUNT_SID or not TWILIO_AUTH_TOKEN:
        logging.getLogger(__name__).error(
            "OTP configuration missing variable names=%s",
            ",".join(
                name
                for name, value in (
                    ("TWILIO_ACCOUNT_SID", TWILIO_ACCOUNT_SID),
                    ("TWILIO_AUTH_TOKEN", TWILIO_AUTH_TOKEN),
                )
                if not value
            ),
        )
        return otp_error_response(
            503,
            "service_configuration",
            "OTP login is temporarily unavailable. Please contact support.",
        )

    if not TWILIO_VERIFY_SERVICE_SID:
        logging.getLogger(__name__).error(
            "OTP configuration missing variable name=TWILIO_VERIFY_SERVICE_SID"
        )
        return otp_error_response(
            503,
            "service_configuration",
            "OTP login is temporarily unavailable. Please contact support.",
        )

    try:
        phone = normalize_phone(payload.phone)
    except ValueError:
        return otp_error_response(
            400,
            "invalid_phone",
            "Enter a valid 10-digit Indian mobile number.",
        )

    response = await call_twilio_verify(
        "Verifications",
        {
            "To": phone,
            "Channel": "sms",
        },
        "send",
    )

    if isinstance(response, JSONResponse):
        return response

    if response.status_code >= 400:
        return twilio_otp_error(response, "send")

    return {
        "success": True,
        "message": "OTP sent successfully.",
        "phone": phone,
    }


def _member_session_cookie_settings(request: Request) -> Dict[str, Any]:
    secure = (
        request.url.scheme.lower() == "https"
        or bool(os.environ.get("RENDER_EXTERNAL_URL"))
    )
    return {
        "secure": secure,
        "samesite": "none" if secure else "lax",
    }


@api_router.post("/auth/verify-otp")
async def verify_otp(
    payload: VerifyOTPRequest,
    request: Request,
    response: Response,
):
    if not TWILIO_ACCOUNT_SID or not TWILIO_AUTH_TOKEN:
        logging.getLogger(__name__).error(
            "OTP configuration missing variable names=%s",
            ",".join(
                name
                for name, value in (
                    ("TWILIO_ACCOUNT_SID", TWILIO_ACCOUNT_SID),
                    ("TWILIO_AUTH_TOKEN", TWILIO_AUTH_TOKEN),
                )
                if not value
            ),
        )
        return otp_error_response(
            503,
            "service_configuration",
            "OTP login is temporarily unavailable. Please contact support.",
        )

    if not TWILIO_VERIFY_SERVICE_SID:
        logging.getLogger(__name__).error(
            "OTP configuration missing variable name=TWILIO_VERIFY_SERVICE_SID"
        )
        return otp_error_response(
            503,
            "service_configuration",
            "OTP login is temporarily unavailable. Please contact support.",
        )

    try:
        phone = normalize_phone(payload.phone)
    except ValueError:
        return otp_error_response(
            400,
            "invalid_phone",
            "Enter a valid 10-digit Indian mobile number.",
        )

    code = payload.code.strip()
    if not code.isdigit() or not 4 <= len(code) <= 10:
        return otp_error_response(
            400,
            "invalid_code",
            "Enter a valid verification code.",
        )

    twilio_response = await call_twilio_verify(
        "VerificationCheck",
        {
            "To": phone,
            "Code": code,
        },
        "verify",
    )

    if isinstance(twilio_response, JSONResponse):
        return twilio_response

    if twilio_response.status_code >= 400:
        return twilio_otp_error(twilio_response, "verify")

    try:
        result = twilio_response.json()
    except ValueError:
        logging.getLogger(__name__).warning(
            "Twilio Verify check returned non-JSON response status=%s",
            twilio_response.status_code,
        )
        return otp_error_response(
            502,
            "provider_error",
            "We could not complete OTP login. Please try again later.",
        )

    if not isinstance(result, dict):
        return otp_error_response(
            502,
            "provider_error",
            "We could not complete OTP login. Please try again later.",
        )

    if result.get("status") != "approved":
        return otp_error_response(
            401,
            "invalid_code",
            "That OTP is invalid or has expired. Request a new code and try again.",
        )

    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    # Find or create Nalayak member
    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    async with _httpx.AsyncClient(timeout=30) as client_http:
        member_resp = await client_http.get(
            f"{base_url}/members",
            params={
                "select": "*",
                "phone": f"eq.{phone}",
                "limit": "1",
            },
            headers=headers,
        )

    if member_resp.status_code >= 400:
        logging.error(
            "Member lookup failed: %s %s",
            member_resp.status_code,
            member_resp.text,
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to load member."
        )

    members = member_resp.json() or []

    if members:
        member = members[0]

        # Keep the latest supplied name if one exists.
        # Name is added below by Account.jsx.
    else:
        now = datetime.now(timezone.utc).isoformat()

        member_doc = {
            "phone": phone,
            "name": payload.name.strip() or "NALAYAK",
            "status": "active",
            "membership_type": "free",
            "is_founding_member": False,
            "joined_at": now,
            "created_at": now,
            "updated_at": now,
        }

        async with _httpx.AsyncClient(timeout=30) as client_http:
            create_resp = await client_http.post(
                f"{base_url}/members",
                headers={
                    **headers,
                    "Prefer": "return=representation",
                },
                json=member_doc,
            )

        if create_resp.status_code >= 400:
            logging.error(
                "Member creation failed: %s %s",
                create_resp.status_code,
                create_resp.text,
            )
            raise HTTPException(
                status_code=502,
                detail="Failed to create member."
            )

        created = create_resp.json() or []

        if not created:
            raise HTTPException(
                status_code=500,
                detail="Member creation returned no member."
            )

        member = created[0]
        from catalog_db import catalog_store

        catalog_store.record_user_signup(str(member["id"]))

    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    # Create persistent session
    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    session_token = str(uuid.uuid4())

    from datetime import timedelta

    expires_at = (
        datetime.now(timezone.utc) + timedelta(days=30)
    ).isoformat()

    session_doc = {
        "member_id": member["id"],
        "token": session_token,
        "expires_at": expires_at,
    }

    async with _httpx.AsyncClient(timeout=30) as client_http:
        session_resp = await client_http.post(
            f"{base_url}/member_sessions",
            headers={
                **headers,
                "Prefer": "return=minimal",
            },
            json=session_doc,
        )

    if session_resp.status_code >= 400:
        logging.error(
            "Member session creation failed: %s %s",
            session_resp.status_code,
            session_resp.text,
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to create member session."
        )

    response.set_cookie(
        key="nalayak_session",
        value=session_token,
        max_age=60 * 60 * 24 * 30,
        httponly=True,
        **_member_session_cookie_settings(request),
        path="/",
    )

    return {
        "success": True,
        "verified": True,
        "phone": phone,
        "expires_at": expires_at,
        "member": member,
    }


def normalize_login_email(value: str) -> str:
    email = str(value or "").strip().lower()
    if len(email) > 254 or not _re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
        raise ValueError("invalid_email")
    return email


def email_otp_digest(email: str, code: str) -> str:
    pepper = os.environ.get("SUPABASE_FUNCTION_SECRET", "").strip()
    if not pepper:
        raise RuntimeError("OTP signing secret is not configured")
    message = f"nalayak-email-otp-v1:{email}:{code}".encode("utf-8")
    return hmac.new(pepper.encode("utf-8"), message, hashlib.sha256).hexdigest()


def postgrest_error_code(response) -> str | None:
    try:
        value = response.json().get("code")
    except (ValueError, AttributeError):
        return None
    return value if isinstance(value, str) else None


@api_router.post("/auth/send-email-otp")
async def send_email_otp(payload: SendEmailOTPRequest):
    try:
        email = normalize_login_email(payload.email)
    except ValueError:
        return otp_error_response(400, "invalid_email", "Enter a valid email address.")

    sender = os.environ.get("EMAIL_FROM_ADDRESS", "").strip()
    missing_settings = []
    if not RESEND_API_KEY:
        missing_settings.append("RESEND_API_KEY")
    if not sender:
        missing_settings.append("EMAIL_FROM_ADDRESS")
    elif sender.lower().endswith("@resend.dev"):
        missing_settings.append("verified EMAIL_FROM_ADDRESS")

    if missing_settings:
        logging.getLogger(__name__).error(
            "Email OTP configuration is incomplete settings=%s",
            ",".join(missing_settings),
        )
        return otp_error_response(
            503,
            "email_sender_not_configured",
            "Email sign-in is temporarily unavailable. Please contact support.",
        )

    try:
        digest = email_otp_digest(email, "configuration-check")
        collection = db["email_login_otps"]
        await collection.create_index("expires_at", expireAfterSeconds=0)
        now = datetime.now(timezone.utc)
        existing = await collection.find_one(
            {"_id": email},
            {"created_at": 1},
        )
        created_at = existing.get("created_at") if existing else None
        if created_at:
            if created_at.tzinfo is None:
                created_at = created_at.replace(tzinfo=timezone.utc)
            if now - created_at < timedelta(seconds=30):
                return otp_error_response(
                    429,
                    "rate_limited",
                    "Wait a few seconds before requesting another code.",
                )

        code = f"{secrets.randbelow(1_000_000):06d}"
        digest = email_otp_digest(email, code)
        await collection.replace_one(
            {"_id": email},
            {
                "_id": email,
                "code_hash": digest,
                "attempts": 0,
                "created_at": now,
                "expires_at": now + timedelta(minutes=10),
            },
            upsert=True,
        )
    except Exception as error:
        logging.getLogger(__name__).error(
            "Email OTP storage unavailable (%s)",
            type(error).__name__,
        )
        return otp_error_response(
            503,
            "otp_unavailable",
            "Email sign-in is temporarily unavailable. Please try again later.",
        )

    email_html = (
        '<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;'
        'padding:32px;color:#171717">'
        '<p style="font-size:12px;letter-spacing:3px">NALAYAK SIGN-IN</p>'
        '<p>Your one-time sign-in code is:</p>'
        f'<p style="font-size:32px;font-weight:700;letter-spacing:8px">{code}</p>'
        '<p>This code expires in 10 minutes. Do not share it with anyone.</p>'
        "</div>"
    )

    try:
        await send_email(
            to=email,
            subject="Your NALAYAK sign-in code",
            html=email_html,
            safe_error_logging=True,
        )
    except HTTPException as error:
        try:
            await collection.delete_one({"_id": email, "code_hash": digest})
        except Exception:
            logging.getLogger(__name__).error("Unable to remove unsent email OTP")
        logging.getLogger(__name__).error(
            "Email OTP delivery failed status=%s",
            error.status_code,
        )
        return otp_error_response(
            502,
            "email_delivery_failed",
            "We could not send your sign-in code. Please try again later.",
        )
    except Exception as error:
        try:
            await collection.delete_one({"_id": email, "code_hash": digest})
        except Exception:
            logging.getLogger(__name__).error("Unable to remove unsent email OTP")
        logging.getLogger(__name__).error(
            "Email OTP delivery failed (%s)",
            type(error).__name__,
        )
        return otp_error_response(
            502,
            "email_delivery_failed",
            "We could not send your sign-in code. Please try again later.",
        )

    return {
        "success": True,
        "message": "If this address can receive sign-in mail, a code is on its way.",
        "email": email,
        "expires_in_seconds": 600,
    }


@api_router.post("/auth/verify-email-otp")
async def verify_email_otp(
    payload: VerifyEmailOTPRequest,
    request: Request,
    response: Response,
):
    try:
        email = normalize_login_email(payload.email)
    except ValueError:
        return otp_error_response(400, "invalid_email", "Enter a valid email address.")

    code = payload.code.strip()
    if not _re.fullmatch(r"\d{6}", code):
        return otp_error_response(400, "invalid_code", "Enter the 6-digit code from your email.")


    try:
        digest = email_otp_digest(email, code)
        collection = db["email_login_otps"]
        now = datetime.now(timezone.utc)
        consumed = await collection.find_one_and_delete(
            {
                "_id": email,
                "code_hash": digest,
                "expires_at": {"$gt": now},
                "attempts": {"$lt": 5},
            }
        )
        if not consumed:
            pending = await collection.find_one(
                {"_id": email, "expires_at": {"$gt": now}},
                {"attempts": 1},
            )
            if pending and pending.get("attempts", 0) >= 5:
                await collection.delete_one({"_id": email})
                return otp_error_response(
                    429,
                    "rate_limited",
                    "Too many incorrect codes. Request a new code to continue.",
                )
            if pending:
                await collection.update_one(
                    {
                        "_id": email,
                        "expires_at": {"$gt": now},
                        "attempts": {"$lt": 5},
                    },
                    {"$inc": {"attempts": 1}},
                )
            return otp_error_response(
                401,
                "invalid_code",
                "That code is invalid or expired. Request a new code and try again.",
            )
    except RuntimeError:
        logging.getLogger(__name__).error("Email OTP signing secret is not configured")
        return otp_error_response(
            503,
            "otp_unavailable",
            "Email sign-in is temporarily unavailable. Please contact support.",
        )
    except Exception as error:
        logging.getLogger(__name__).error(
            "Email OTP verification storage failed (%s)",
            type(error).__name__,
        )
        return otp_error_response(
            503,
            "otp_unavailable",
            "Email sign-in is temporarily unavailable. Please try again later.",
        )

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()
    async with _httpx.AsyncClient(timeout=30) as client_http:
        member_resp = await client_http.get(
            f"{base_url}/members",
            params={"select": "*", "email": f"eq.{email}", "limit": "1"},
            headers=headers,
        )

    if member_resp.status_code >= 400:
        error_code = postgrest_error_code(member_resp)
        if error_code in {"42703", "PGRST204"}:
            logging.getLogger(__name__).error(
                "Email login schema migration is not applied code=%s",
                error_code,
            )
            return otp_error_response(
                503,
                "member_schema_not_ready",
                "Email sign-in is being set up. Please try again later.",
            )
        logging.getLogger(__name__).error(
            "Email member lookup failed status=%s code=%s",
            member_resp.status_code,
            error_code or "unknown",
        )
        return otp_error_response(
            502,
            "account_lookup_failed",
            "We could not load your account. Please try again later.",
        )

    members = member_resp.json() or []
    created_new_member = False
    member = members[0] if members else None

    if not member:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            orders_resp = await client_http.get(
                f"{base_url}/orders",
                params={
                    "select": "user_id",
                    "email": f"eq.{email}",
                    "user_id": "not.is.null",
                    "limit": "1000",
                },
                headers=headers,
            )

        if orders_resp.status_code >= 400:
            logging.getLogger(__name__).error(
                "Email order-link lookup failed status=%s code=%s",
                orders_resp.status_code,
                postgrest_error_code(orders_resp) or "unknown",
            )
            return otp_error_response(
                502,
                "account_lookup_failed",
                "We could not load your account. Please try again later.",
            )

        linked_member_ids = {
            str(order["user_id"])
            for order in (orders_resp.json() or [])
            if order.get("user_id")
        }
        if len(linked_member_ids) > 1:
            return otp_error_response(
                409,
                "email_account_conflict",
                "This email is linked to multiple accounts. Contact support to protect your order history.",
            )

        if linked_member_ids:
            linked_member_id = next(iter(linked_member_ids))
            async with _httpx.AsyncClient(timeout=30) as client_http:
                linked_resp = await client_http.get(
                    f"{base_url}/members",
                    params={"select": "*", "id": f"eq.{linked_member_id}", "limit": "1"},
                    headers=headers,
                )

            if linked_resp.status_code >= 400 or not linked_resp.json():
                logging.getLogger(__name__).error(
                    "Email order link points to unavailable member status=%s",
                    linked_resp.status_code,
                )
                return otp_error_response(
                    409,
                    "email_account_conflict",
                    "We could not safely match this email to an account. Contact support.",
                )

            member = linked_resp.json()[0]
            async with _httpx.AsyncClient(timeout=30) as client_http:
                update_resp = await client_http.patch(
                    f"{base_url}/members",
                    params={"id": f"eq.{linked_member_id}"},
                    headers={**headers, "Prefer": "return=representation"},
                    json={"email": email},
                )

            if update_resp.status_code >= 400:
                logging.getLogger(__name__).error(
                    "Email member-link update failed status=%s code=%s",
                    update_resp.status_code,
                    postgrest_error_code(update_resp) or "unknown",
                )
                return otp_error_response(
                    409,
                    "email_account_conflict",
                    "We could not safely link this email to your account. Contact support.",
                )
            updated_members = update_resp.json() or []
            if updated_members:
                member = updated_members[0]

        else:
            now_iso = datetime.now(timezone.utc).isoformat()
            member_doc = {
                "email": email,
                "phone": None,
                "name": payload.name.strip() or email.split("@", 1)[0],
                "status": "active",
                "membership_type": "free",
                "is_founding_member": False,
                "joined_at": now_iso,
                "created_at": now_iso,
                "updated_at": now_iso,
            }
            async with _httpx.AsyncClient(timeout=30) as client_http:
                create_resp = await client_http.post(
                    f"{base_url}/members",
                    headers={**headers, "Prefer": "return=representation"},
                    json=member_doc,
                )

            if create_resp.status_code >= 400:
                logging.getLogger(__name__).error(
                    "Email member creation failed status=%s code=%s",
                    create_resp.status_code,
                    postgrest_error_code(create_resp) or "unknown",
                )
                return otp_error_response(
                    502,
                    "account_create_failed",
                    "We could not create your account. Please try again later.",
                )
            created_members = create_resp.json() or []
            if not created_members:
                return otp_error_response(
                    502,
                    "account_create_failed",
                    "We could not create your account. Please try again later.",
                )
            member = created_members[0]
            created_new_member = True
            from catalog_db import catalog_store

            catalog_store.record_user_signup(str(member["id"]))

    last_sign_in = datetime.now(timezone.utc).isoformat()
    async with _httpx.AsyncClient(timeout=30) as client_http:
        sign_in_resp = await client_http.patch(
            f"{base_url}/members",
            params={"id": f"eq.{member['id']}"},
            headers={**headers, "Prefer": "return=representation"},
            json={"last_sign_in": last_sign_in},
        )

    if sign_in_resp.status_code >= 400:
        logging.getLogger(__name__).error(
            "Email member last-sign-in update failed status=%s code=%s",
            sign_in_resp.status_code,
            postgrest_error_code(sign_in_resp) or "unknown",
        )
        return otp_error_response(
            502,
            "account_update_failed",
            "We could not complete sign-in. Please try again later.",
        )
    updated_members = sign_in_resp.json() or []
    if updated_members:
        member = updated_members[0]
    else:
        member["last_sign_in"] = last_sign_in

    session_token = str(uuid.uuid4())
    expires_at = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
    session_doc = {
        "member_id": member["id"],
        "token": session_token,
        "expires_at": expires_at,
    }

    async with _httpx.AsyncClient(timeout=30) as client_http:
        session_resp = await client_http.post(
            f"{base_url}/member_sessions",
            headers={**headers, "Prefer": "return=minimal"},
            json=session_doc,
        )

    if session_resp.status_code >= 400:
        logging.getLogger(__name__).error(
            "Email member session creation failed status=%s code=%s",
            session_resp.status_code,
            postgrest_error_code(session_resp) or "unknown",
        )
        return otp_error_response(
            502,
            "session_create_failed",
            "We could not complete sign-in. Please try again later.",
        )

    response.set_cookie(
        key="nalayak_session",
        value=session_token,
        max_age=60 * 60 * 24 * 30,
        httponly=True,
        **_member_session_cookie_settings(request),
        path="/",
    )

    return {
        "success": True,
        "verified": True,
        "email": email,
        "expires_at": expires_at,
        "auth_event": "sign_up" if created_new_member else "login",
        "member": member,
    }


@api_router.get("/auth/me")
async def get_current_member(
    nalayak_session: str = Cookie(None),
):
    if not nalayak_session:
        raise HTTPException(
            status_code=401,
            detail="not_authenticated",
        )

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    # Find session
    async with _httpx.AsyncClient(timeout=30) as client_http:
        session_resp = await client_http.get(
            f"{base_url}/member_sessions",
            params={
                "select": "member_id,expires_at",
                "token": f"eq.{nalayak_session}",
                "limit": "1",
            },
            headers=headers,
        )

    if session_resp.status_code >= 400:
        logger.error(
            "Member session lookup failed: "
            f"{session_resp.status_code} {session_resp.text}"
        )

        raise HTTPException(
            status_code=502,
            detail="Failed to validate session.",
        )

    sessions = session_resp.json() or []

    if not sessions:
        raise HTTPException(
            status_code=401,
            detail="session_expired",
        )

    session = sessions[0]

    # Check expiry
    expires_at = datetime.fromisoformat(
        session["expires_at"].replace("Z", "+00:00")
    )

    if expires_at <= datetime.now(timezone.utc):
        raise HTTPException(
            status_code=401,
            detail="session_expired",
        )

    # Load member
    async with _httpx.AsyncClient(timeout=30) as client_http:
        member_resp = await client_http.get(
            f"{base_url}/members",
            params={
                "select": "*",
                "id": f"eq.{session['member_id']}",
                "limit": "1",
            },
            headers=headers,
        )

    if member_resp.status_code >= 400:
        logger.error(
            "Member lookup failed: "
            f"{member_resp.status_code} {member_resp.text}"
        )

        raise HTTPException(
            status_code=502,
            detail="Failed to load member.",
        )

    members = member_resp.json() or []

    if not members:
        raise HTTPException(
            status_code=401,
            detail="member_not_found",
        )

    return {
        "authenticated": True,
        "member": members[0],
    }


@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    response.delete_cookie(
        key="nalayak_session",
        path="/",
        **_member_session_cookie_settings(request),
    )

    return {
        "success": True,
    }


# Define Models


# â”€â”€ Transactional email via Resend â”€â”€
import re as _re
import ipaddress as _ipaddress
import httpx as _httpx
from html import escape as _escape
from html.parser import HTMLParser as _HTMLParser
from urllib.parse import urlparse as _urlparse

RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "").strip()
EMAIL_FROM_NAME = os.environ.get("EMAIL_FROM_NAME", "NALAYAK").strip()
EMAIL_FROM_ADDRESS = os.environ.get("EMAIL_FROM_ADDRESS", "").strip()
SITE_URL = os.environ.get("SITE_URL", "").strip()

_SHORTENERS = ("bit.ly", "tinyurl.com", "t.co", "is.gd", "cutt.ly", "goo.gl", "rebrand.ly")
_CRED_ASK = ("reply with your password", "reply with the code", "send your password", "cvv",
             "send us your password", "enter your password below", "confirm your card number",
             "your full card number", "seed phrase", "recovery phrase", "verify your card",
             "social security number", "confirm your bank details")
_HOSTISH = _re.compile(r"\b(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})", _re.I)

def _host_ok(host: str) -> bool:
    if not host or "xn--" in host:
        return False
    try:
        _ipaddress.ip_address(host)
        return False
    except ValueError:
        pass
    return not any(host == s or host.endswith("." + s) for s in _SHORTENERS)

def _same_site(shown: str, real: str) -> bool:
    return shown == real or real.endswith("." + shown) or shown.endswith("." + real)

class _EmailScan(_HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags, self.urls, self.anchors = set(), [], []
        self._href, self._text = None, []
    def handle_starttag(self, tag, attrs):
        self.tags.add(tag.lower())
        self.urls += [v for k, v in attrs if k.lower() in ("href", "src") and v]
        if tag.lower() == "a":
            self._href = dict((k.lower(), v) for k, v in attrs).get("href")
            self._text = []
    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)
    def handle_endtag(self, tag):
        if tag.lower() == "a" and self._href is not None:
            self.anchors.append((self._href, "".join(self._text)))
            self._href, self._text = None, []

def _assert_safe_email(subject: str, html: str) -> None:
    scan = _EmailScan(); scan.feed(html)
    if scan.tags & {"form", "input", "textarea", "select"}:
        raise ValueError("No forms or input fields in email (G2)")
    body = f"{subject}\n{html}".lower()
    for p in _CRED_ASK:
        if p in body:
            raise ValueError(f"Email asks the recipient for credentials: {p!r} (G2)")
    for url in scan.urls:
        low = url.strip().lower()
        if low.startswith(("mailto:", "tel:", "cid:", "#")):
            continue
        if not low.startswith("https://"):
            raise ValueError(f"Email links/assets must be absolute https: {url!r} (G3)")
        host = _urlparse(low).hostname or ""
        if not _host_ok(host) or _urlparse(low).username is not None:
            raise ValueError(f"Shortened, numeric-host or credential-bearing URL: {url!r} (G3)")
    for href, text in scan.anchors:
        real = _urlparse(href.strip().lower()).hostname or ""
        if not real:
            continue
        for m in _HOSTISH.finditer(text):
            if not _same_site(m.group(1).lower(), real):
                raise ValueError(f"Anchor text {m.group(1)!r} != real link host {real!r} (G3)")

RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "").strip()
EMAIL_FROM_NAME = os.environ.get("EMAIL_FROM_NAME", "NALAYAK").strip()
EMAIL_FROM_ADDRESS = os.environ.get("EMAIL_FROM_ADDRESS", "").strip()
BUSINESS_NOTIFICATION_EMAIL = os.environ.get(
    "BUSINESS_NOTIFICATION_EMAIL",
    "nalayak.store.info@gmail.com",
).strip()
CONTACT_NOTIFICATION_EMAIL = os.environ.get(
    "CONTACT_NOTIFICATION_EMAIL",
    "nalayak.store.info@gmail.com",
).strip()
STORE_SUPPORT_NOTIFICATION_EMAIL = os.environ.get(
    "STORE_SUPPORT_NOTIFICATION_EMAIL",
    "nalayakstoresupport@gmail.com",
).strip()
FOUNDERS_NOTIFICATION_EMAIL = os.environ.get(
    "FOUNDERS_NOTIFICATION_EMAIL",
    "nalayakfounders@gmail.com",
).strip()
GOOGLE_PLACES_API_KEY = os.environ.get("GOOGLE_PLACES_API_KEY", "").strip()
GOOGLE_PLACE_ID = os.environ.get("GOOGLE_PLACE_ID", "").strip()
REVIEWS_CACHE_TTL_SECONDS = int(os.environ.get("REVIEWS_CACHE_TTL_SECONDS", "86400") or "86400")
REVIEWS_DEFAULT_SOURCE = os.environ.get("REVIEWS_DEFAULT_SOURCE", "auto").strip().lower()



async def send_email(
    *,
    to: str,
    subject: str,
    html: str,
    safe_error_logging: bool = False,
    reply_to: str | None = None,
    idempotency_key: str | None = None,
) -> str | None:

    _assert_safe_email(subject, html)

    if not RESEND_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="email_not_configured",
        )

    if not EMAIL_FROM_ADDRESS or EMAIL_FROM_ADDRESS.lower().endswith("@resend.dev"):
        raise HTTPException(
            status_code=503,
            detail="email_sender_not_configured",
        )

    payload = {
        "from": f"{EMAIL_FROM_NAME} <{EMAIL_FROM_ADDRESS}>",
        "to": [to],
        "subject": subject,
        "html": html,
    }
    if reply_to:
        payload["reply_to"] = reply_to

    headers = {
        "Authorization": f"Bearer {RESEND_API_KEY}",
        "Content-Type": "application/json",
    }
    if idempotency_key:
        headers["Idempotency-Key"] = idempotency_key

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.post(
                "https://api.resend.com/emails",
                headers=headers,
                json=payload,
            )

        if resp.status_code >= 400:
            logger.error("Resend email send failed status=%s", resp.status_code)
            raise HTTPException(
                status_code=502,
                detail="Failed to send email",
            )

        result = resp.json()

        logger.info(
            "Email sent successfully via Resend: %s",
            result.get("id"),
        )

        return result.get("id")

    except HTTPException:
        raise

    except Exception as e:
        logger.error("Resend email send failed (%s)", type(e).__name__)
        raise HTTPException(
            status_code=502,
            detail="Failed to send email",
        )


def _transactional_email_event_key(
    order_id: str,
    event_type: str,
    audience: str,
    reference: str = "",
) -> str:
    event = "\x1f".join((order_id, event_type, audience, reference))
    return f"nly-{hashlib.sha256(event.encode('utf-8')).hexdigest()}"


async def _claim_transactional_email_event(
    *,
    event_key: str,
    order_id: str,
    event_type: str,
    audience: str,
) -> bool:
    base_url = supabase_rest_url()
    headers = {
        **supabase_rest_headers(),
        "Prefer": "resolution=ignore-duplicates,return=representation",
    }
    async with _httpx.AsyncClient(timeout=30) as client_http:
        created = await client_http.post(
            f"{base_url}/transactional_email_events",
            params={"on_conflict": "event_key"},
            headers=headers,
            json={
                "event_key": event_key,
                "order_id": order_id,
                "event_type": event_type,
                "audience": audience,
                "status": "sending",
                "attempts": 1,
            },
        )
        if created.status_code >= 400:
            raise RuntimeError("email_event_claim_failed")
        if created.json():
            return True

        existing = await client_http.get(
            f"{base_url}/transactional_email_events",
            params={
                "select": "status,attempts,updated_at",
                "event_key": f"eq.{event_key}",
                "limit": "1",
            },
            headers=supabase_rest_headers(),
        )
        if existing.status_code >= 400:
            raise RuntimeError("email_event_lookup_failed")
        rows = existing.json() or []
        if not rows:
            return False

        prior = rows[0]
        previous_attempts = int(prior.get("attempts") or 1)
        retry_filters = {
            "event_key": f"eq.{event_key}",
        }
        if prior.get("status") == "failed":
            retry_filters["status"] = "eq.failed"
        elif prior.get("status") == "sending":
            try:
                updated_at = datetime.fromisoformat(
                    str(prior.get("updated_at") or "").replace("Z", "+00:00")
                )
            except ValueError as error:
                raise RuntimeError("email_event_timestamp_invalid") from error
            if updated_at.tzinfo is None:
                updated_at = updated_at.replace(tzinfo=timezone.utc)
            age = datetime.now(timezone.utc) - updated_at
            if not timedelta(minutes=5) <= age < timedelta(hours=24):
                return False
            retry_filters["status"] = "eq.sending"
            retry_filters["updated_at"] = f"lt.{(updated_at + timedelta(seconds=1)).isoformat()}"
        else:
            return False

        retry = await client_http.patch(
            f"{base_url}/transactional_email_events",
            params=retry_filters,
            headers={
                **supabase_rest_headers(),
                "Prefer": "return=representation",
            },
            json={
                "status": "sending",
                "attempts": previous_attempts + 1,
                "last_error_code": None,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
        )
        if retry.status_code >= 400:
            raise RuntimeError("email_event_retry_claim_failed")
        return bool(retry.json())


async def _finish_transactional_email_event(
    *,
    event_key: str,
    status: str,
    provider_message_id: str | None = None,
    error_code: str | None = None,
) -> None:
    async with _httpx.AsyncClient(timeout=30) as client_http:
        response = await client_http.patch(
            f"{supabase_rest_url()}/transactional_email_events",
            params={
                "event_key": f"eq.{event_key}",
                "status": "eq.sending",
            },
            headers={
                **supabase_rest_headers(),
                "Prefer": "return=representation",
            },
            json={
                "status": status,
                "provider_message_id": provider_message_id,
                "last_error_code": error_code,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
        )
    if response.status_code >= 400 or not response.json():
        raise RuntimeError("email_event_status_update_failed")


def _transactional_email_content(
    order: Dict[str, Any],
    event_type: str,
    audience: str,
) -> tuple[str, str]:
    order_id = _escape(str(order.get("order_id") or ""))
    name = _escape(str(order.get("name") or "there"))
    email = _escape(str(order.get("email") or ""))
    items = order.get("items") or []
    item_rows = "".join(
        "<tr>"
        f"<td>{_escape(str(item.get('name') or 'Item'))} "
        f"{_escape(str(item.get('size') or ''))} × "
        f"{int(item.get('qty') or 1)}</td>"
        f"<td>₹{int(item.get('price') or 0) * int(item.get('qty') or 1):,}</td>"
        "</tr>"
        for item in items
        if isinstance(item, dict)
    )
    total = int(order.get("total") or 0)
    awb = _escape(str(order.get("shiprocket_awb") or order.get("tracking_awb") or ""))
    courier = _escape(
        str(order.get("shiprocket_courier_name") or order.get("tracking_partner") or "Shiprocket")
    )
    tracking_url = str(order.get("tracking_url") or "").strip()
    if not tracking_url.startswith("https://"):
        tracking_url = ""
    tracking_link = (
        f'<p><a href="{_escape(tracking_url)}">Track your shipment</a></p>'
        if tracking_url
        else ""
    )
    address = ", ".join(
        str(order.get(field) or "").strip()
        for field in ("shipping_address", "shipping_city", "shipping_state", "shipping_pincode")
        if str(order.get(field) or "").strip()
    )
    payment_reference = _escape(
        str(order.get("cashfree_payment_id") or order.get("order_id") or "")
    )
    shipping_status = _escape(str(order.get("shipping_status") or "not yet shipped"))

    if audience == "business":
        subject_by_event = {
            "order_placed": f"New order {order_id}",
            "payment_succeeded": f"Payment verified for {order_id}",
            "payment_failed": f"Payment failed for {order_id}",
            "order_cancelled": f"Order cancelled: {order_id}",
            "shipment_created": f"Shipment assigned for {order_id}",
            "out_for_delivery": f"Out for delivery: {order_id}",
            "delivered": f"Delivered: {order_id}",
            "shipment_exception": f"Shipping exception: {order_id}",
            "return_to_origin": f"Return to origin: {order_id}",
            "club_activated": f"NALAYAK CLUB activated: {order_id}",
        }
        subject = subject_by_event.get(event_type, f"Order update {order_id}")
        details = (
            f"<p>Order: {order_id}<br>Customer: {name} ({email})<br>"
            f"Value: ₹{total:,}<br>Payment method: "
            f"{_escape(str(order.get('payment_method') or 'Unknown'))}<br>Payment: "
            f"{_escape(str(order.get('payment_status') or 'PENDING'))}<br>"
            f"{'Attempt: ' + _escape(str(order.get('payment_attempt_status') or 'unknown')) + '<br>' if event_type == 'payment_failed' else ''}"
            f"{'Payment reference: ' + payment_reference + '<br>' if event_type == 'payment_succeeded' else ''}"
            f"Shipping: {shipping_status}<br>AWB: {awb or 'Not assigned'}<br>"
            f"Courier: {courier}</p>{tracking_link}"
        )
        return subject, f"<h1>{_escape(subject)}</h1>{details}"

    customer_subjects = {
        "order_placed": f"Order {order_id} received",
        "payment_succeeded": f"Payment confirmed — order {order_id}",
        "payment_failed": f"Payment issue — order {order_id}",
        "order_cancelled": f"Order {order_id} cancelled",
        "shipment_created": f"Your order {order_id} is on its way",
        "out_for_delivery": f"Your order {order_id} is out for delivery",
        "delivered": f"Your order {order_id} has been delivered",
        "return_to_origin": f"Shipping update for order {order_id}",
        "club_activated": "Your NALAYAK CLUB membership is active",
    }
    subject = customer_subjects.get(event_type, f"Order update {order_id}")
    if event_type == "order_placed":
        if order.get("payment_method") == "Cash on Delivery (COD)":
            if order.get("inventory_status") == "review_required":
                message = (
                    "We received your Cash on Delivery order and are confirming "
                    "stock availability. We will contact you if anything needs attention."
                )
            else:
                message = (
                    "Your order is confirmed. Please pay "
                    f"₹{total:,} in cash when it is delivered."
                )
        else:
            message = "We received your order. Payment status: " + _escape(
                str(order.get("payment_status") or "PENDING")
            ) + "."
    elif event_type == "payment_succeeded":
        message = f"Your Cashfree payment was verified. Reference: {payment_reference}."
    elif event_type == "payment_failed":
        message = (
            "Cashfree did not confirm this payment. Your order has not been marked paid. "
            f'<a href="{_escape(SITE_URL.rstrip("/") + "/cart")}">Return to checkout to retry</a>.'
        )
    elif event_type == "order_cancelled":
        message = "Your order has been cancelled. Contact NALAYAK support if you need help."
    elif event_type == "shipment_created":
        message = f"Your package is with {courier}. AWB: {awb}."
    elif event_type == "out_for_delivery":
        message = f"Your package (AWB {awb}) is out for delivery with {courier}."
    elif event_type == "delivered":
        message = f"Your package (AWB {awb}) has been delivered."
    elif event_type == "return_to_origin":
        message = "The carrier has reported that your package is being returned to origin. Please contact support."
    elif event_type == "club_activated":
        membership_description = _escape(
            str(order.get("membership_description") or "NALAYAK CLUB membership")
        )
        message = f"Your {membership_description} is active. It does not expire."
    else:
        message = "There is an update to your NALAYAK order."

    item_section = (
        f"<table>{item_rows}</table><p>Total: ₹{total:,}</p>"
        if item_rows
        else (
            f"<p>Membership value: ₹{total:,}</p>"
            if event_type == "club_activated"
            else f"<p>Total: ₹{total:,}</p>"
        )
    )
    address_section = (
        f"<p>Delivery address: {_escape(address)}</p>"
        if event_type == "order_placed" and address
        else ""
    )
    return subject, f"<h1>{_escape(subject)}</h1><p>Hi {name},</p><p>{message}</p>{item_section}{address_section}{tracking_link}"


async def _send_transactional_order_email(
    order: Dict[str, Any],
    event_type: str,
    audience: str,
    *,
    reference: str = "",
) -> bool:
    order_id = str(order.get("order_id") or "")
    recipient = (
        str(order.get("email") or "").strip()
        if audience == "customer"
        else BUSINESS_NOTIFICATION_EMAIL
    )
    if not recipient or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", recipient):
        logger.warning(
            "Transactional email skipped for order=%s event=%s audience=%s reason=invalid_recipient",
            order_id,
            event_type,
            audience,
        )
        return False
    if event_type in {"shipment_created", "out_for_delivery", "delivered"} and not (
        order.get("shiprocket_awb") or order.get("tracking_awb")
    ):
        logger.warning(
            "Transactional email skipped for order=%s event=%s reason=awb_missing",
            order_id,
            event_type,
        )
        return False

    event_key = _transactional_email_event_key(
        order_id,
        event_type,
        audience,
        reference,
    )
    try:
        claimed = await _claim_transactional_email_event(
            event_key=event_key,
            order_id=order_id,
            event_type=event_type,
            audience=audience,
        )
    except Exception as error:
        logger.error(
            "Transactional email claim failed for order=%s event=%s error=%s",
            order_id,
            event_type,
            type(error).__name__,
        )
        return False
    if not claimed:
        return False

    try:
        subject, html = _transactional_email_content(order, event_type, audience)
        provider_message_id = await send_email(
            to=recipient,
            subject=subject,
            html=html,
            safe_error_logging=True,
            idempotency_key=event_key,
        )
    except Exception as error:
        try:
            await _finish_transactional_email_event(
                event_key=event_key,
                status="failed",
                error_code=type(error).__name__,
            )
        except Exception as status_error:
            logger.error(
                "Transactional email failure status update failed for order=%s event=%s error=%s",
                order_id,
                event_type,
                type(status_error).__name__,
            )
        logger.error(
            "Transactional email delivery failed for order=%s event=%s audience=%s error=%s",
            order_id,
            event_type,
            audience,
            type(error).__name__,
        )
        return False

    try:
        await _finish_transactional_email_event(
            event_key=event_key,
            status="sent",
            provider_message_id=provider_message_id,
        )
    except Exception as error:
        logger.error(
            "Transactional email sent but status update failed for order=%s event=%s error=%s",
            order_id,
            event_type,
            type(error).__name__,
        )
        return False
    return True


async def _notify_order_event(
    order: Dict[str, Any],
    event_type: str,
    *,
    reference: str = "",
) -> Dict[str, bool]:
    results: Dict[str, bool] = {}
    for audience in ("customer", "business"):
        try:
            results[audience] = await _send_transactional_order_email(
                order,
                event_type,
                audience,
                reference=reference,
            )
        except Exception as error:
            logger.error(
                "Transactional email notification failed for order=%s event=%s audience=%s error=%s",
                str(order.get("order_id") or ""),
                event_type,
                audience,
                type(error).__name__,
            )
            results[audience] = False
    return results


class WelcomeEmailInput(BaseModel):
    email: str
    name: str = ""
    kind: str = "member"

@api_router.post("/email/welcome")
async def send_welcome_email(input: WelcomeEmailInput):
    if not _re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", input.email or ""):
        raise HTTPException(status_code=400, detail="invalid_email")
    kind = input.kind if input.kind in ("member", "club") else "member"
    existing = await db.welcome_emails.find_one({"email": input.email, "kind": kind}, {"_id": 0})
    if existing:
        return {"status": "already_sent"}
    name = _escape(((input.name or "").strip().split() or ["there"])[0])
    base = SITE_URL.rstrip("/")
    if kind == "club":
        subject = "Welcome to Nalayak Club."
        headline = "ACCESS IS THE REWARD."
        body = ("Early drops, private pieces, member-only releases. You now get there "
                "before everyone else.")
        cta_href = f"{base}/club/drops"
        cta_text = "VIEW CLUB DROPS"
    else:
        subject = "You're in the wrong crowd."
        headline = "START WITH BELONGING."
        body = ("Membership is free. The good stuff comes with it â€” first looks, "
                "restock access and a status you earn, not buy.")
        cta_href = f"{base}/new-arrivals"
        cta_text = "SHOP NEW ARRIVALS"
    html = (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
        '<tr><td style="padding:32px 24px;font-family:Arial,sans-serif;background:#0A0A0A">'
        '<p style="color:#F7F7F5;font-size:28px;font-weight:800;letter-spacing:-1px;margin:0">NALAYAK</p>'
        f'</td></tr><tr><td style="padding:40px 24px;font-family:Arial,sans-serif">'
        f'<p style="font-size:11px;letter-spacing:3px;color:#8C8C8C;margin:0 0 12px">NALAYAK {"CLUB" if kind == "club" else "MEMBERS"}</p>'
        f'<h1 style="font-size:32px;font-weight:800;letter-spacing:-1px;margin:0 0 16px">{headline}</h1>'
        f'<p style="font-size:14px;color:#444;line-height:1.6;margin:0 0 28px">Hi {name}. {body}</p>'
        f'<a href="{cta_href}" style="display:inline-block;background:#0A0A0A;color:#F7F7F5;'
        f'font-size:11px;letter-spacing:3px;text-decoration:none;padding:14px 28px">{cta_text}</a>'
        f'<p style="font-size:11px;color:#8C8C8C;margin:32px 0 0">Sent by {EMAIL_FROM_NAME}. '
        'We never ask for your password or card details by email.</p>'
        '</td></tr></table>'
    )
    email_id = await send_email(to=input.email, subject=subject, html=html)
    await db.welcome_emails.insert_one({
        "email": input.email, "kind": kind, "email_id": email_id,
        "sent_at": datetime.now(timezone.utc).isoformat(),
    })
    return {"status": "sent", "email_id": email_id}

# â”€â”€ Drop alerts + custom design requests â”€â”€

class AlertRegisterInput(BaseModel):
    email: str
    slug: str


@api_router.post("/alerts/register")
async def register_alert(input: AlertRegisterInput):
    if not _re.match(
        r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
        input.email or "",
    ):
        raise HTTPException(
            status_code=400,
            detail="invalid_email",
        )

    headers = {
        **supabase_rest_headers(),
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }

    base_url = supabase_rest_url()

    doc = {
        "email": input.email,
        "product_slug": input.slug,
        "notified": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.post(
                f"{base_url}/drop_alerts",
                headers=headers,
                json=doc,
            )

        if resp.status_code >= 400:
            logger.error(
                "Supabase drop alert registration failed: "
                f"{resp.status_code} {resp.text}"
            )
            raise HTTPException(
                status_code=502,
                detail="Failed to register drop alert",
            )

        return {
            "status": "registered",
        }

    except HTTPException:
        raise

    except Exception as e:
        logger.error(
            f"Supabase drop alert registration failed: {e}"
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to register drop alert",
        )


class DropGoLiveInput(BaseModel):
    slug: str
    name: str
    image: str = ""


def resolve_drop_image(image: str) -> str:
    image = (image or "").strip()

    if not image:
        return ""

    # Already a full URL.
    if image.startswith("https://"):
        return image

    # Local/public image from the NALAYAK frontend.
    if image.startswith("/"):
        return f"{SITE_URL.rstrip('/')}{image}"

    # Product image IDs used in storeData.js.
    # Example:
    # photo-1507003211169-0a1dd7228f2d
    return (
        f"https://images.unsplash.com/{image}"
        "?auto=format&fit=crop&w=1200&q=85"
    )


@api_router.post("/drops/go-live")
async def drop_go_live(
    input: DropGoLiveInput,
    admin: Dict[str, Any] = Depends(admin_guard),
):
    if not RESEND_API_KEY:
        return {
            "status": "skipped",
            "reason": "email_not_configured",
        }

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.get(
                f"{base_url}/drop_alerts",
                params={
                    "select": "*",
                    "product_slug": f"eq.{input.slug}",
                    "notified": "neq.true",
                    "limit": "500",
                },
                headers=headers,
            )

        if resp.status_code >= 400:
            logger.error(
                "Supabase drop alert lookup failed: "
                f"{resp.status_code} {resp.text}"
            )
            raise HTTPException(
                status_code=502,
                detail="Failed to fetch drop alerts",
            )

        regs = resp.json() or []

    except HTTPException:
        raise

    except Exception as e:
        logger.error(
            f"Supabase drop alert lookup failed: {e}"
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to fetch drop alerts",
        )

    name = _escape(input.name)
    href = f"{SITE_URL.rstrip('/')}/product/{input.slug}"
    subject = f"{name} is live."

    image_url = resolve_drop_image(input.image)
    safe_image_url = _escape(image_url)

    product_image_html = ""

    if safe_image_url:
        product_image_html = (
            f'<a href="{href}" style="display:block;text-decoration:none;margin:0 0 28px">'
            f'<img src="{safe_image_url}" '
            f'alt="{name}" '
            'width="600" '
            'style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;">'
            '</a>'
        )

    html = (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        'style="width:100%;background:#F7F7F5;">'

        '<tr>'
        '<td style="padding:32px 24px;font-family:Arial,sans-serif;background:#0A0A0A;">'
        '<p style="color:#F7F7F5;font-size:28px;font-weight:800;letter-spacing:-1px;margin:0;">'
        'NALAYAK'
        '</p>'
        '</td>'
        '</tr>'

        '<tr>'
        '<td style="padding:40px 24px;font-family:Arial,sans-serif;">'

        '<p style="font-size:11px;letter-spacing:3px;color:#8C8C8C;margin:0 0 12px;">'
        'DROP ALERT'
        '</p>'

        f'<h1 style="font-size:32px;font-weight:800;letter-spacing:-1px;'
        f'margin:0 0 16px;">{name} IS LIVE.</h1>'

        '<p style="font-size:14px;color:#444;line-height:1.6;margin:0 0 28px;">'
        'You asked. It landed. Get there before the crowd does.'
        '</p>'

        f'{product_image_html}'

        f'<a href="{href}" '
        'style="display:inline-block;background:#0A0A0A;color:#F7F7F5;'
        'font-size:11px;letter-spacing:3px;text-decoration:none;padding:14px 28px;">'
        'SHOP THE PIECE'
        '</a>'

        f'<p style="font-size:11px;color:#8C8C8C;margin:32px 0 0;">'
        f'Sent by {EMAIL_FROM_NAME}. '
        'We never ask for your password or card details by email.'
        '</p>'

        '</td>'
        '</tr>'

        '</table>'
    )

    sent = 0

    for r in regs:
        email = r.get("email")

        if not email:
            continue

        try:
            await send_email(
                to=email,
                subject=subject,
                html=html,
            )

            async with _httpx.AsyncClient(timeout=30) as client_http:
                update_resp = await client_http.patch(
                    f"{base_url}/drop_alerts",
                    params={
                        "id": f"eq.{r['id']}",
                    },
                    headers={
                        **headers,
                        "Prefer": "return=minimal",
                    },
                    json={
                        "notified": True,
                    },
                )

            if update_resp.status_code >= 400:
                logger.error(
                    "Supabase drop alert notification update failed: "
                    f"{update_resp.status_code} {update_resp.text}"
                )
                continue

            sent += 1

        except Exception as e:
            logger.error(
                f"Failed to notify drop alert {r.get('id')}: {e}"
            )

    return {
        "status": "done",
        "sent": sent,
    }

class RequestStatusInput(BaseModel):
    status: str

class CustomRequestInput(BaseModel):
    name: str
    email: str
    phone: str = ""
    garment: str = ""
    size: str = ""
    vibes: list = []
    colours: list = []
    budget: str = ""
    description: str = ""
    images: list = []


def supabase_rest_headers():
    secret = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip() or os.environ.get("SUPABASE_FUNCTION_SECRET", "").strip()
    if not secret:
        raise HTTPException(
            status_code=503,
            detail="supabase_function_not_configured",
        )

    return {
        "apikey": secret,
        "Authorization": f"Bearer {secret}",
        "Content-Type": "application/json",
    }


def supabase_rest_url():
    url = os.environ.get(
        "SUPABASE_URL",
        "https://yeosgnfvopvufroihyhs.supabase.co",
    ).rstrip("/")

    return url + "/rest/v1"


@api_router.post("/custom-requests")
async def create_custom_request(input: CustomRequestInput):
    if not _re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", input.email or ""):
        raise HTTPException(
            status_code=400,
            detail="invalid_email",
        )

    import random

    ref = f"NL-{random.randint(1000, 9999)}"

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    # Make sure the generated reference is unique.
    for _ in range(20):
        async with _httpx.AsyncClient(timeout=30) as client_http:
            check = await client_http.get(
                f"{base_url}/custom_requests",
                params={
                    "select": "ref",
                    "ref": f"eq.{ref}",
                    "limit": "1",
                },
                headers=headers,
            )

        if check.status_code >= 400:
            logger.error(
                "Supabase custom request lookup failed: "
                f"{check.status_code} {check.text}"
            )
            raise HTTPException(
                status_code=502,
                detail="Failed to create custom request",
            )

        existing = check.json()

        if not existing:
            break

        ref = f"NL-{random.randint(1000, 9999)}"
    else:
        raise HTTPException(
            status_code=500,
            detail="Could not generate unique reference",
        )

    now = datetime.now(timezone.utc).isoformat()

    doc = {
        "ref": ref,
        "user_id": None,
        "email": input.email,
        "name": input.name,
        "phone": input.phone,
        "garment": input.garment,
        "size": input.size,
        "vibes": input.vibes,
        "colours": input.colours,
        "budget": input.budget,
        "description": input.description,
        "images": input.images,
        "status": "received",
        "created_at": now,
        "updated_at": now,
    }

    async with _httpx.AsyncClient(timeout=30) as client_http:
        resp = await client_http.post(
            f"{base_url}/custom_requests",
            headers={
                **headers,
                "Prefer": "return=representation",
            },
            json=doc,
        )

    if resp.status_code >= 400:
        logger.error(
            "Supabase custom request insert failed: "
            f"{resp.status_code} {resp.text}"
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to create custom request",
        )

    emailed = False

    if RESEND_API_KEY:
        garment = _escape(input.garment or "â€”")
        size = _escape(input.size or "â€”")
        subject = f"Request {ref} â€” received."

        html = (
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
            '<tr><td style="padding:32px 24px;font-family:Arial,sans-serif;background:#0A0A0A">'
            '<p style="color:#F7F7F5;font-size:28px;font-weight:800;letter-spacing:-1px;margin:0">NALAYAK</p>'
            '</td></tr><tr><td style="padding:40px 24px;font-family:Arial,sans-serif">'
            '<p style="font-size:11px;letter-spacing:3px;color:#8C8C8C;margin:0 0 12px">CUSTOM DESIGN</p>'
            '<h1 style="font-size:32px;font-weight:800;letter-spacing:-1px;margin:0 0 16px">REQUEST RECEIVED.</h1>'
            f'<p style="font-size:14px;color:#444;line-height:1.6;margin:0 0 8px">Hi {_escape((input.name or "").split()[0] or "there")}. '
            'Your idea is now with the Nalayak team. We&#39;ll review it and get back to you with the next step.</p>'
            f'<p style="font-size:14px;color:#444;line-height:1.6;margin:0 0 28px">Reference <strong>{ref}</strong> Â· '
            f'{garment} Â· Size {size}</p>'
            f'<p style="font-size:11px;color:#8C8C8C;margin:32px 0 0">Sent by {EMAIL_FROM_NAME}. '
            'We never ask for your password or card details by email.</p>'
            '</td></tr></table>'
        )
        await send_email(
            to=input.email,
            subject=subject,
            html=html,
        )

        emailed = True

    return {
        "ref": ref,
        "emailed": emailed,
    }


@api_router.get("/admin/custom-requests")
async def admin_custom_requests(
    admin: Dict[str, Any] = Depends(admin_guard),
):
    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    async with _httpx.AsyncClient(timeout=30) as client_http:
        resp = await client_http.get(
            f"{base_url}/custom_requests",
            params={
                "select": "*",
                "order": "created_at.desc",
                "limit": "100",
            },
            headers=headers,
        )

    if resp.status_code >= 400:
        logger.error(
            "Supabase custom request list failed: "
            f"{resp.status_code} {resp.text}"
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to fetch custom requests",
        )

    return {
        "requests": resp.json() or []
    }


@api_router.post("/custom-requests/{ref}/status")
async def update_custom_request_status(
    ref: str,
    input: RequestStatusInput,
    admin: Dict[str, Any] = Depends(admin_guard),
):
    allowed = [
        "received",
        "in-progress",
        "completed",
    ]

    if input.status not in allowed:
        raise HTTPException(
            status_code=400,
            detail="invalid_status",
        )

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    async with _httpx.AsyncClient(timeout=30) as client_http:
        existing_resp = await client_http.get(
            f"{base_url}/custom_requests",
            params={
                "select": "*",
                "ref": f"eq.{ref}",
                "limit": "1",
            },
            headers=headers,
        )

    if existing_resp.status_code >= 400:
        logger.error(
            "Supabase custom request lookup failed: "
            f"{existing_resp.status_code} {existing_resp.text}"
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to fetch custom request",
        )

    existing = existing_resp.json()

    if not existing:
        raise HTTPException(
            status_code=404,
            detail="not_found",
        )

    req = existing[0]

    async with _httpx.AsyncClient(timeout=30) as client_http:
        update_resp = await client_http.patch(
            f"{base_url}/custom_requests",
            params={
                "ref": f"eq.{ref}",
            },
            headers={
                **headers,
                "Prefer": "return=representation",
            },
            json={
                "status": input.status,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            },
        )

    if update_resp.status_code >= 400:
        logger.error(
            "Supabase custom request update failed: "
            f"{update_resp.status_code} {update_resp.text}"
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to update custom request",
        )

    emailed = False

    if RESEND_API_KEY and req.get("email"):
        label = input.status.replace("-", " ").upper()
        name = _escape(
            (req.get("name") or "").split()[0] or "there"
        )

        subject = (
            f"Request {ref} â€” "
            f"{input.status.replace('-', ' ')}."
        )

        html = (
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
            '<tr><td style="padding:32px 24px;font-family:Arial,sans-serif;background:#0A0A0A">'
            '<p style="color:#F7F7F5;font-size:28px;font-weight:800;letter-spacing:-1px;margin:0">NALAYAK</p>'
            '</td></tr><tr><td style="padding:40px 24px;font-family:Arial,sans-serif">'
            '<p style="font-size:11px;letter-spacing:3px;color:#8C8C8C;margin:0 0 12px">CUSTOM DESIGN</p>'
            f'<h1 style="font-size:32px;font-weight:800;letter-spacing:-1px;margin:0 0 16px">YOUR PIECE IS {label}.</h1>'
            f'<p style="font-size:14px;color:#444;line-height:1.6;margin:0 0 28px">Hi {name}. Request '
            f'<strong>{ref}</strong> just moved to {label.lower()}. We&#39;ll keep you posted.</p>'
            f'<a href="{SITE_URL.rstrip("/")}/account" style="display:inline-block;background:#0A0A0A;color:#F7F7F5;'
            'font-size:11px;letter-spacing:3px;text-decoration:none;padding:14px 28px">VIEW YOUR ACCOUNT</a>'
            f'<p style="font-size:11px;color:#8C8C8C;margin:32px 0 0">Sent by {EMAIL_FROM_NAME}. '
            'We never ask for your password or card details by email.</p>'
            '</td></tr></table>'
        )

        await send_email(
            to=req["email"],
            subject=subject,
            html=html,
        )

        emailed = True

    return {
        "ref": ref,
        "status": input.status,
        "emailed": emailed,
    }

# â”€â”€ Orders (Cashfree checkout and payment receipts) â”€â”€
class OrderInput(BaseModel):
    payment_method: Literal["Cashfree", "Cash on Delivery (COD)"] = "Cashfree"
    email: str
    name: str = Field("", max_length=100)
    phone: str = Field("", max_length=32)
    shipping_address: str = Field("", max_length=250)
    shipping_city: str = Field("", max_length=80)
    shipping_state: str = Field("", max_length=80)
    shipping_pincode: str = Field("", max_length=6)
    items: list = []
    subtotal: int = 0
    shipping: int = 0
    total: int = 0
    discount_code: Optional[str] = None
    checkout_attempt_id: Optional[str] = Field(None, min_length=36, max_length=36)
    tracking_token: Optional[str] = Field(None, min_length=64, max_length=64)


_CHECKOUT_FINGERPRINT_FIELDS = (
    "user_id",
    "email",
    "name",
    "phone",
    "shipping_address",
    "shipping_city",
    "shipping_state",
    "shipping_pincode",
    "items",
    "subtotal",
    "discount_code",
    "discount_amount",
    "shipping",
    "total",
    "payment_method",
)


def _checkout_fingerprint(order: Dict[str, Any]) -> str:
    payload = {
        field: order.get(field)
        for field in _CHECKOUT_FINGERPRINT_FIELDS
    }
    return hashlib.sha256(
        json.dumps(
            payload,
            sort_keys=True,
            separators=(",", ":"),
            default=str,
        ).encode("utf-8")
    ).hexdigest()


async def _find_existing_checkout(
    order_id: str,
    member_id: str,
    expected_fingerprint: str,
    tracking_token: str,
    payment_method: str,
):
    async with _httpx.AsyncClient(timeout=30) as client_http:
        response = await client_http.get(
            f"{supabase_rest_url()}/orders",
            params={
                "select": (
                    "order_id,user_id,total,payment_status,status,email,name,phone,"
                    "shipping_address,shipping_city,shipping_state,shipping_pincode,"
                    "items,subtotal,discount_code,discount_amount,shipping,"
                    "tracking_token_hash,cashfree_payment_session_id,"
                    "receipt_email_status,payment_method,inventory_status,"
                    "deposit_amount,balance_due"
                ),
                "order_id": f"eq.{order_id}",
                "limit": "1",
            },
            headers=supabase_rest_headers(),
        )
    if response.status_code >= 400:
        logger.error(
            "Checkout idempotency lookup failed with status %s",
            response.status_code,
        )
        raise HTTPException(status_code=502, detail="payment_order_lookup_failed")

    orders = response.json() or []
    if not orders:
        return None

    existing_order = orders[0]
    token_hash = hashlib.sha256(tracking_token.encode("utf-8")).hexdigest()
    if (
        str(existing_order.get("user_id") or "") != member_id
        or _checkout_fingerprint(existing_order) != expected_fingerprint
        or not hmac.compare_digest(
            str(existing_order.get("tracking_token_hash") or ""),
            token_hash,
        )
    ):
        raise HTTPException(status_code=409, detail="checkout_attempt_mismatch")

    if existing_order.get("payment_status") == "PAID":
        raise HTTPException(status_code=409, detail="checkout_already_paid")
    if existing_order.get("payment_method") != payment_method:
        raise HTTPException(status_code=409, detail="checkout_attempt_mismatch")
    if payment_method == "Cash on Delivery (COD)":
        if (
            existing_order.get("payment_status") != "PENDING"
            or existing_order.get("status") != "placed"
        ):
            raise HTTPException(status_code=409, detail="checkout_attempt_not_reusable")
        if existing_order.get("inventory_status") == "pending":
            existing_order = await _finalize_cod_inventory(existing_order)
        email_results = await _notify_order_event(existing_order, "order_placed")
        return {
            "orderId": order_id,
            "trackingToken": tracking_token,
            "emailed": email_results["customer"],
            "paymentMethod": payment_method,
            "paymentStatus": existing_order.get("payment_status"),
            "inventoryStatus": existing_order.get("inventory_status"),
            "subtotal": existing_order.get("subtotal"),
            "discount": existing_order.get("discount_amount"),
            "shipping": existing_order.get("shipping"),
            "total": existing_order.get("total"),
            "depositAmount": existing_order.get("deposit_amount"),
            "balanceDue": existing_order.get("balance_due"),
        }
    if (
        existing_order.get("payment_status") != "PENDING"
        or existing_order.get("status") != "pending_payment"
    ):
        raise HTTPException(status_code=409, detail="checkout_attempt_not_reusable")
    payment_session_id = existing_order.get("cashfree_payment_session_id")
    if not payment_session_id:
        raise HTTPException(
            status_code=409,
            detail="payment_order_reconciliation_required",
        )

    return {
        "orderId": order_id,
        "trackingToken": tracking_token,
        "emailed": existing_order.get("receipt_email_status") == "sent",
        "paymentMethod": payment_method,
        "paymentSessionId": payment_session_id,
        "paymentEnvironment": os.getenv(
            "CASHFREE_ENV", "production"
        ).strip().lower(),
        "subtotal": existing_order.get("subtotal"),
        "discount": existing_order.get("discount_amount"),
        "shipping": existing_order.get("shipping"),
        "total": existing_order.get("total"),
    }


def _parse_product_release_at(value: Any) -> Optional[datetime]:
    if not value:
        return None
    try:
        release_at = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError as error:
        raise HTTPException(
            status_code=503,
            detail="product_release_configuration_invalid",
        ) from error
    if release_at.tzinfo is None:
        release_at = release_at.replace(tzinfo=timezone.utc)
    return release_at.astimezone(timezone.utc)


@api_router.post("/orders")
async def create_order(
    input: OrderInput,
    nalayak_session: str = Cookie(None),
):
    if not nalayak_session:
        raise HTTPException(
            status_code=401,
            detail="not_authenticated",
        )

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    # Resolve the logged-in member from the session.
    async with _httpx.AsyncClient(timeout=30) as client_http:
        session_resp = await client_http.get(
            f"{base_url}/member_sessions",
            params={
                "select": "member_id,expires_at",
                "token": f"eq.{nalayak_session}",
                "limit": "1",
            },
            headers=headers,
        )

    if session_resp.status_code >= 400:
        logger.error(
            "Member session lookup failed: "
            f"{session_resp.status_code} {session_resp.text}"
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to validate session.",
        )

    sessions = session_resp.json() or []

    if not sessions:
        raise HTTPException(
            status_code=401,
            detail="session_expired",
        )

    session = sessions[0]

    expires_at = datetime.fromisoformat(
        session["expires_at"].replace("Z", "+00:00")
    )

    if expires_at <= datetime.now(timezone.utc):
        raise HTTPException(
            status_code=401,
            detail="session_expired",
        )

    member_id = session["member_id"]

    if not _re.match(
        r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
        input.email or "",
    ):
        raise HTTPException(
            status_code=400,
            detail="invalid_email",
        )

    if not input.items:
        raise HTTPException(
            status_code=400,
            detail="empty_order",
        )
    if not 2 <= len(input.name.strip()) <= 100:
        raise HTTPException(status_code=400, detail="invalid_name")
    if not input.phone.strip():
        raise HTTPException(status_code=400, detail="invalid_phone")
    if not 8 <= len(input.shipping_address.strip()) <= 250:
        raise HTTPException(status_code=400, detail="invalid_shipping_address")
    if not 2 <= len(input.shipping_city.strip()) <= 80:
        raise HTTPException(status_code=400, detail="invalid_shipping_city")
    if not 2 <= len(input.shipping_state.strip()) <= 80:
        raise HTTPException(status_code=400, detail="invalid_shipping_state")
    if not _re.fullmatch(r"[1-9]\d{5}", input.shipping_pincode.strip()):
        raise HTTPException(status_code=400, detail="invalid_shipping_pincode")
    try:
        customer_phone = normalize_phone(input.phone)
    except ValueError:
        raise HTTPException(status_code=400, detail="invalid_phone")

    headers = {
        **headers,
        "Prefer": "return=representation",
    }

    if bool(input.checkout_attempt_id) != bool(input.tracking_token):
        raise HTTPException(status_code=400, detail="invalid_checkout_attempt")

    checkout_attempt_uuid = None
    tracking_token = secrets.token_urlsafe(32)
    if input.checkout_attempt_id:
        try:
            checkout_attempt_uuid = uuid.UUID(input.checkout_attempt_id)
        except ValueError as error:
            raise HTTPException(
                status_code=400,
                detail="invalid_checkout_attempt",
            ) from error
        if not _re.fullmatch(r"[a-fA-F0-9]{64}", input.tracking_token or ""):
            raise HTTPException(
                status_code=400,
                detail="invalid_checkout_attempt",
            )
        tracking_token = input.tracking_token.lower()
        provider_idempotency_uuid = uuid.uuid5(
            uuid.NAMESPACE_URL,
            f"NALAYAK order:{member_id}:{checkout_attempt_uuid}",
        )
        idempotency_key = str(provider_idempotency_uuid)
        order_id = f"NLO-{provider_idempotency_uuid.hex.upper()}"
    else:
        idempotency_key = str(uuid.uuid4())
        import random

        order_id = None
        for _ in range(20):
            candidate = f"NLO-{random.randint(1000, 9999)}"

            async with _httpx.AsyncClient(timeout=30) as client_http:
                check = await client_http.get(
                    f"{base_url}/orders",
                    params={
                        "select": "order_id",
                        "order_id": f"eq.{candidate}",
                        "limit": "1",
                    },
                    headers=headers,
                )

            if check.status_code >= 400:
                logger.error(
                    "Supabase order lookup failed with status %s",
                    check.status_code,
                )
                raise HTTPException(
                    status_code=502,
                    detail="Failed to create order",
                )

            if not check.json():
                order_id = candidate
                break

        if not order_id:
            raise HTTPException(
                status_code=500,
                detail="Could not generate unique order ID",
            )

    now = datetime.now(timezone.utc).isoformat()

    # ── Authoritative Server-Side Price & Inventory Recalculation ──
    from catalog_db import catalog_store

    auth_subtotal = 0
    verified_items = []
    club_member = None
    checkout_time = datetime.now(timezone.utc)
    for raw_item in input.items:
        if not isinstance(raw_item, dict):
            raise HTTPException(status_code=400, detail="invalid_order_item")
        slug = raw_item.get("slug")
        item_qty = raw_item.get("qty", 1)
        if isinstance(item_qty, bool) or not isinstance(item_qty, int):
            raise HTTPException(status_code=400, detail="invalid_item_quantity")
        if item_qty < 1:
            raise HTTPException(status_code=400, detail="invalid_item_quantity")
        prod = catalog_store.get_product(slug) if slug else None

        if not prod:
            raise HTTPException(status_code=400, detail="product_not_available")
        if prod.get("status", "active") != "active":
            raise HTTPException(status_code=400, detail="product_not_available")

        club_release_at = _parse_product_release_at(prod.get("clubReleaseAt"))
        if club_release_at and checkout_time < club_release_at:
            raise HTTPException(status_code=409, detail="product_not_released")

        public_release_at = _parse_product_release_at(prod.get("publicReleaseAt"))
        requires_club_access = bool(prod.get("clubOnly")) or (
            bool(prod.get("clubEarlyAccess"))
            and public_release_at is not None
            and checkout_time < public_release_at
        )
        if requires_club_access:
            if club_member is None:
                club_member = await _club_get_member(str(member_id))
            if not (
                club_member.get("is_founding_member") is True
                or club_member.get("membership_type") == "club"
            ):
                raise HTTPException(
                    status_code=403,
                    detail="club_membership_required",
                )

        variants = prod.get("variants")
        selected_variant = None
        if isinstance(variants, list) and variants:
            requested_size = str(raw_item.get("size") or "").strip().casefold()
            requested_color = str(raw_item.get("color") or "").strip().casefold()
            selected_variant = next(
                (
                    variant for variant in variants
                    if isinstance(variant, dict)
                    if str(variant.get("size") or "").strip().casefold() == requested_size
                    and str(variant.get("color_name") or "").strip().casefold() == requested_color
                ),
                None,
            )
            if not selected_variant:
                raise HTTPException(status_code=400, detail="product_variant_not_available")
            try:
                available_stock = int(selected_variant.get("stock") or 0)
            except (TypeError, ValueError):
                raise HTTPException(status_code=400, detail="product_variant_not_available")
            if available_stock < item_qty:
                raise HTTPException(status_code=409, detail="insufficient_stock")
        elif prod.get("stock") is not None:
            try:
                available_stock = int(prod["stock"])
            except (TypeError, ValueError):
                raise HTTPException(status_code=400, detail="product_not_available")
            if available_stock < item_qty:
                raise HTTPException(status_code=409, detail="insufficient_stock")

        try:
            unit_price = int(
                selected_variant.get("price_override")
                if selected_variant
                and selected_variant.get("price_override") is not None
                else prod.get("price") or 0
            )
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail="product_not_available")
        if unit_price <= 0:
            raise HTTPException(status_code=400, detail="product_not_available")
        item_name = prod.get("name", raw_item.get("name", "Piece"))

        line_total = unit_price * item_qty
        auth_subtotal += line_total

        verified_item = dict(raw_item)
        verified_item["price"] = unit_price
        verified_item["name"] = item_name
        verified_item["line_total"] = line_total
        verified_items.append(verified_item)

    auth_discount = 0
    applied_coupon = None
    if input.discount_code and input.discount_code.strip():
        is_val, d_amt, _ = catalog_store.validate_discount(input.discount_code.strip(), auth_subtotal)
        if is_val:
            auth_discount = d_amt
            applied_coupon = input.discount_code.strip().upper()

    qualifying_subtotal = max(0, auth_subtotal - auth_discount)
    auth_shipping = 0 if qualifying_subtotal >= 999 else 99
    auth_total = qualifying_subtotal + auth_shipping
    pre_order_deposit = 499 * sum(
        int(raw_item.get("qty", 1))
        for raw_item in input.items
        if isinstance(raw_item, dict)
    )
    pre_order_balance = max(0, auth_total - pre_order_deposit)

    tracking_token_hash = hashlib.sha256(
        tracking_token.encode("utf-8")
    ).hexdigest()

    doc = {
        "order_id": order_id,
        "tracking_token_hash": tracking_token_hash,
        "user_id": member_id,

        "email": input.email.strip(),
        "name": input.name.strip(),
        "phone": customer_phone,
        "shipping_address": input.shipping_address.strip(),
        "shipping_city": input.shipping_city.strip(),
        "shipping_state": input.shipping_state.strip(),
        "shipping_pincode": input.shipping_pincode.strip(),
        "items": verified_items,
        "subtotal": auth_subtotal,
        "discount_code": applied_coupon,
        "discount_amount": auth_discount,
        "shipping": auth_shipping,
        "total": auth_total,
        "depositAmount": pre_order_deposit,
        "balanceDue": pre_order_balance,
        "deposit_amount": pre_order_deposit,
        "balance_due": pre_order_balance,
        "payment_type": "pre_order_part_payment",
        "status": (
            "placed"
            if input.payment_method == "Cash on Delivery (COD)"
            else "pending_payment"
        ),
        "payment_status": "PENDING",
        "payment_method": input.payment_method,
        "shipping_status": (
            "inventory_pending"
            if input.payment_method == "Cash on Delivery (COD)"
            else "not_ready"
        ),
        "inventory_status": (
            "pending"
            if input.payment_method == "Cash on Delivery (COD)"
            else "pending_payment"
        ),
        "receipt_email_status": "pending",
        "created_at": now,
    }
    checkout_fingerprint = _checkout_fingerprint(doc)

    if checkout_attempt_uuid:
        existing_result = await _find_existing_checkout(
            order_id,
            str(member_id),
            checkout_fingerprint,
            tracking_token,
            input.payment_method,
        )
        if existing_result:
            return existing_result

    return_url_base = SITE_URL.rstrip("/") or "https://www.nalayak.store"
    if input.payment_method == "Cashfree":
        try:
            cashfree_order = await cashfree_create_order(
                order_id=order_id,
                amount=pre_order_deposit,
                customer={
                    "id": member_id,
                    "name": input.name.strip(),
                    "email": input.email.strip(),
                    "phone": customer_phone,
                },
                return_url=(
                    f"{return_url_base}/cart"
                    f"?cashfree_order_id={order_id}"
                ),
                idempotency_key=idempotency_key,
                order_tags={"checkout_fingerprint": checkout_fingerprint},
            )
        except CashfreeError as error:
            logger.error("Cashfree order creation failed for %s: %s", order_id, error)
            raise HTTPException(status_code=502, detail="payment_initialization_failed")

        payment_session_id = cashfree_order.get("payment_session_id")
        if not payment_session_id:
            logger.error("Cashfree response omitted payment session for %s", order_id)
            raise HTTPException(status_code=502, detail="payment_initialization_failed")
        if checkout_attempt_uuid:
            order_tags = cashfree_order.get("order_tags")
            if (
                not isinstance(order_tags, dict)
                or order_tags.get("checkout_fingerprint") != checkout_fingerprint
            ):
                logger.error("Cashfree order fingerprint mismatch for %s", order_id)
                raise HTTPException(
                    status_code=502,
                    detail="payment_initialization_failed",
                )
        doc["cashfree_order_id"] = order_id
        doc["cashfree_payment_session_id"] = payment_session_id

    async with _httpx.AsyncClient(timeout=30) as client_http:
        resp = await client_http.post(
            f"{base_url}/orders",
            headers=headers,
            json=doc,
        )

    if resp.status_code == 409 and checkout_attempt_uuid:
        existing_result = await _find_existing_checkout(
            order_id,
            str(member_id),
            checkout_fingerprint,
            tracking_token,
            input.payment_method,
        )
        if existing_result:
            return existing_result
    if resp.status_code >= 400:
        try:
            response_body = resp.json()
        except ValueError:
            response_body = {}
        error_code = (
            response_body.get("code")
            if isinstance(response_body, dict)
            else None
        )
        logger.error(
            "Supabase order insert failed (status=%s, code=%s)",
            resp.status_code,
            error_code or "unknown",
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to create order",
        )

    if input.payment_method == "Cash on Delivery (COD)":
        doc = await _finalize_cod_inventory(doc)
        if doc.get("inventory_status") == "review_required":
            logger.error("COD order inventory requires review: %s", order_id)

    email_results = await _notify_order_event(doc, "order_placed")
    emailed = email_results["customer"]

    result = {
        "orderId": order_id,
        "trackingToken": tracking_token,
        "emailed": emailed,
        "paymentMethod": input.payment_method,
        "paymentStatus": doc.get("payment_status"),
        "inventoryStatus": doc.get("inventory_status"),
        "subtotal": auth_subtotal,
        "discount": auth_discount,
        "shipping": auth_shipping,
        "total": auth_total,
        "depositAmount": pre_order_deposit,
        "balanceDue": pre_order_balance,
    }
    if input.payment_method == "Cashfree":
        result.update({
            "paymentSessionId": payment_session_id,
            "paymentEnvironment": os.getenv("CASHFREE_ENV", "production").strip().lower(),
        })
    return result


async def _sync_cashfree_order(order_id: str, user_id: Optional[str] = None):
    headers = {
        **supabase_rest_headers(),
        "Prefer": "return=representation",
    }
    params = {
        "select": (
            "order_id,user_id,total,payment_status,status,email,name,items,"
            "shipping,receipt_email_status,inventory_status,shipping_status,"
            "cashfree_payment_id,deposit_amount,balance_due"
        ),
        "order_id": f"eq.{order_id}",
        "limit": "1",
    }
    if user_id:
        params["user_id"] = f"eq.{user_id}"

    async with _httpx.AsyncClient(timeout=30) as client_http:
        order_resp = await client_http.get(
            f"{supabase_rest_url()}/orders",
            params=params,
            headers=headers,
        )
    if order_resp.status_code >= 400:
        logger.error("Cashfree local order lookup failed: %s", order_resp.status_code)
        raise HTTPException(status_code=502, detail="payment_verification_failed")

    local_orders = order_resp.json() or []
    if not local_orders:
        raise HTTPException(status_code=404, detail="order_not_found")
    local_order = local_orders[0]
    await _notify_order_event(local_order, "order_placed")
    if local_order.get("payment_status") == "PAID":
        local_order = await _finalize_paid_inventory(local_order)
        emailed = await _send_paid_order_receipt(local_order)
        await _send_transactional_order_email(
            local_order,
            "payment_succeeded",
            "business",
            reference=str(local_order.get("cashfree_payment_id") or ""),
        )
        return {
            "payment_status": "PAID",
            "order_status": local_order.get("status"),
            "shipping_status": local_order.get("shipping_status"),
            "emailed": emailed,
        }

    try:
        provider_order = await cashfree_get_order(order_id)
    except CashfreeError as error:
        logger.error("Cashfree verification failed for %s: %s", order_id, error)
        raise HTTPException(status_code=502, detail="payment_verification_failed")
    if provider_order.get("order_id") != order_id:
        logger.error("Cashfree order ID mismatch for %s", order_id)
        raise HTTPException(status_code=502, detail="payment_verification_failed")

    try:
        payments = await cashfree_get_payments(order_id)
    except CashfreeError as error:
        logger.error("Cashfree payment attempts lookup failed for %s: %s", order_id, error)
        raise HTTPException(status_code=502, detail="payment_verification_failed")
    payment_records = payments if isinstance(payments, list) else []
    latest_payment = max(
        payment_records,
        key=lambda payment: (
            payment.get("payment_completion_time")
            or payment.get("payment_time")
            or payment.get("payment_initiated_time")
            or ""
        ),
        default={},
    )

    expected_deposit = int(
        local_order.get("deposit_amount")
        or int(local_order.get("total") or 0)
    )
    if cashfree_order_is_paid(provider_order, expected_deposit):
        payment_status = "PAID"
        update_doc = {
            "payment_status": payment_status,
            "status": "placed",
            "shipping_status": "inventory_pending",
            "inventory_status": "pending",
            "payment_updated_at": datetime.now(timezone.utc).isoformat(),
        }
        successful_payment = max(
            (
                payment for payment in payment_records
                if str(payment.get("payment_status") or "").upper() == "SUCCESS"
            ),
            key=lambda payment: (
                payment.get("payment_completion_time")
                or payment.get("payment_time")
                or ""
            ),
            default={},
        )
        if successful_payment.get("cf_payment_id"):
            update_doc["cashfree_payment_id"] = str(successful_payment["cf_payment_id"])
        order_status = "placed"
    else:
        attempt_status = str(latest_payment.get("payment_status") or "").upper()
        provider_status = str(provider_order.get("order_status") or "").upper()
        payment_status = {
            "FAILED": "FAILED",
            "CANCELLED": "CANCELLED",
            "EXPIRED": "CANCELLED",
            "TERMINATED": "CANCELLED",
        }.get(provider_status, "PENDING")
        update_doc = {
            "payment_status": payment_status,
            "payment_updated_at": datetime.now(timezone.utc).isoformat(),
        }
        if latest_payment.get("cf_payment_id"):
            update_doc["cashfree_payment_id"] = str(latest_payment["cf_payment_id"])
        order_status = local_order.get("status")

    async with _httpx.AsyncClient(timeout=30) as client_http:
        update_resp = await client_http.patch(
            f"{supabase_rest_url()}/orders",
            params={
                "order_id": f"eq.{order_id}",
                "payment_status": "neq.PAID",
            },
            headers=headers,
            json=update_doc,
        )
    if update_resp.status_code >= 400:
        logger.error("Cashfree order status update failed: %s", update_resp.status_code)
        raise HTTPException(status_code=502, detail="payment_status_update_failed")

    updated_orders = update_resp.json() or []
    emailed = False
    if payment_status == "PAID" and updated_orders:
        paid_order = await _finalize_paid_inventory(updated_orders[0])
        emailed = await _send_paid_order_receipt(paid_order)
        await _send_transactional_order_email(
            paid_order,
            "payment_succeeded",
            "business",
            reference=str(paid_order.get("cashfree_payment_id") or ""),
        )
    elif (
        payment_status == "FAILED"
        or attempt_status in {"FAILED", "USER_DROPPED", "CANCELLED"}
    ) and updated_orders:
        failed_order = updated_orders[0]
        failed_order["payment_attempt_status"] = attempt_status
        await _notify_order_event(
            failed_order,
            "payment_failed",
            reference=str(
                latest_payment.get("cf_payment_id")
                or attempt_status
                or payment_status
            ),
        )

    return {
        "payment_status": payment_status,
        "payment_attempt_status": (
            attempt_status if payment_status != "PAID" else None
        ),
        "order_status": order_status,
        "shipping_status": (
            paid_order.get("shipping_status")
            if payment_status == "PAID" and updated_orders
            else None
        ),
        "emailed": emailed,
    }


async def _finalize_paid_inventory(order: Dict[str, Any]):
    if order.get("inventory_status") == "reserved":
        return order
    order_id = str(order.get("order_id") or "")
    headers = {
        **supabase_rest_headers(),
        "Prefer": "return=representation",
    }
    async with _httpx.AsyncClient(timeout=30) as client_http:
        claim = await client_http.patch(
            f"{supabase_rest_url()}/orders",
            params={
                "order_id": f"eq.{order_id}",
                "payment_status": "eq.PAID",
                "inventory_status": "eq.pending",
            },
            headers=headers,
            json={"inventory_status": "reserving", "shipping_status": "inventory_pending"},
        )
    if claim.status_code >= 400:
        logger.error("Inventory reservation claim failed for %s", order_id)
        raise HTTPException(status_code=502, detail="inventory_reservation_failed")
    if not (claim.json() or []):
        return order

    try:
        from catalog_db import catalog_store
        adjusted = catalog_store.decrement_inventory_for_order(order.get("items") or [])
        if len(adjusted) != len(order.get("items") or []):
            raise RuntimeError("One or more order products were not found in the catalog.")
        if any(item.get("inventory_shortage") for item in adjusted):
            logger.error("Paid order inventory shortage requires review: %s", order_id)
            inventory_status = "review_required"
            shipping_status = "inventory_review"
        else:
            inventory_status = "reserved"
            shipping_status = "ready"
    except Exception:
        logger.exception("Paid order inventory reservation needs reconciliation: %s", order_id)
        inventory_status = "review_required"
        shipping_status = "inventory_review"

    async with _httpx.AsyncClient(timeout=30) as client_http:
        saved = await client_http.patch(
            f"{supabase_rest_url()}/orders",
            params={
                "order_id": f"eq.{order_id}",
                "inventory_status": "eq.reserving",
                "shipping_status": "eq.inventory_pending",
            },
            headers=headers,
            json={
                "inventory_status": inventory_status,
                "shipping_status": shipping_status,
            },
        )
    if saved.status_code >= 400:
        logger.error("Inventory reservation status update failed for %s", order_id)
        raise HTTPException(status_code=502, detail="inventory_reservation_failed")
    rows = saved.json() or []
    return rows[0] if rows else order


async def _finalize_cod_inventory(order: Dict[str, Any]):
    if order.get("inventory_status") == "reserved":
        return order
    order_id = str(order.get("order_id") or "")
    headers = {
        **supabase_rest_headers(),
        "Prefer": "return=representation",
    }
    async with _httpx.AsyncClient(timeout=30) as client_http:
        claim = await client_http.patch(
            f"{supabase_rest_url()}/orders",
            params={
                "order_id": f"eq.{order_id}",
                "payment_status": "eq.PENDING",
                "payment_method": "eq.Cash on Delivery (COD)",
                "inventory_status": "eq.pending",
            },
            headers=headers,
            json={"inventory_status": "reserving", "shipping_status": "inventory_pending"},
        )
    if claim.status_code >= 400:
        logger.error("COD inventory reservation claim failed for %s", order_id)
        raise HTTPException(status_code=502, detail="inventory_reservation_failed")
    if not (claim.json() or []):
        return order

    try:
        from catalog_db import catalog_store
        adjusted = catalog_store.decrement_inventory_for_order(order.get("items") or [])
        if len(adjusted) != len(order.get("items") or []):
            raise RuntimeError("One or more order products were not found in the catalog.")
        if any(item.get("inventory_shortage") for item in adjusted):
            logger.error("COD order inventory shortage requires review: %s", order_id)
            inventory_status = "review_required"
            shipping_status = "inventory_review"
        else:
            inventory_status = "reserved"
            shipping_status = "ready"
    except Exception:
        logger.exception("COD order inventory reservation needs reconciliation: %s", order_id)
        inventory_status = "review_required"
        shipping_status = "inventory_review"

    async with _httpx.AsyncClient(timeout=30) as client_http:
        saved = await client_http.patch(
            f"{supabase_rest_url()}/orders",
            params={
                "order_id": f"eq.{order_id}",
                "payment_status": "eq.PENDING",
                "payment_method": "eq.Cash on Delivery (COD)",
                "inventory_status": "eq.reserving",
                "shipping_status": "eq.inventory_pending",
            },
            headers=headers,
            json={
                "inventory_status": inventory_status,
                "shipping_status": shipping_status,
            },
        )
    if saved.status_code >= 400:
        logger.error("COD inventory reservation status update failed for %s", order_id)
        raise HTTPException(status_code=502, detail="inventory_reservation_failed")
    rows = saved.json() or []
    return rows[0] if rows else order


async def _send_paid_order_receipt(order: Dict[str, Any]):
    if (
        not RESEND_API_KEY
        or not order.get("email")
        or order.get("receipt_email_status") == "sent"
    ):
        return order.get("receipt_email_status") == "sent"

    order_id = str(order.get("order_id") or "")
    headers = {
        **supabase_rest_headers(),
        "Prefer": "return=representation",
    }
    async with _httpx.AsyncClient(timeout=30) as client_http:
        claim = await client_http.patch(
            f"{supabase_rest_url()}/orders",
            params={
                "order_id": f"eq.{order_id}",
                "payment_status": "eq.PAID",
                "receipt_email_status": "in.(pending,failed)",
            },
            headers=headers,
            json={"receipt_email_status": "sending"},
        )
    if claim.status_code >= 400:
        logger.error("Receipt email claim failed for %s", order_id)
        return False
    if not (claim.json() or []):
        return False

    item_rows = "".join(
        f"<li>{_escape(str(item.get('name') or 'Item'))} "
        f"× {int(item.get('qty') or 1)} — ₹"
        f"{int(item.get('price') or 0) * int(item.get('qty') or 1):,}</li>"
        for item in order.get("items") or []
    )
    html = (
        f"<h1>Payment confirmed — order {_escape(order_id)}</h1>"
        f"<p>Hi {_escape(str(order.get('name') or 'there'))}, your Cashfree payment "
        "has been verified.</p>"
        f"<p>Payment reference: {_escape(str(order.get('cashfree_payment_id') or order_id))}</p>"
        f"<ul>{item_rows}</ul>"
        f"<p>Total paid: ₹{int(order.get('total') or 0):,}</p>"
        "<p>We will send shipping updates as your order moves.</p>"
    )
    try:
        await send_email(
            to=order["email"],
            subject=f"Order {order_id} — payment confirmed",
            html=html,
            safe_error_logging=True,
            idempotency_key=_transactional_email_event_key(
                order_id,
                "payment_succeeded",
                "customer",
                str(order.get("cashfree_payment_id") or ""),
            ),
        )
        receipt_status = "sent"
    except Exception:
        logger.exception("Paid order receipt email failed for %s", order_id)
        receipt_status = "failed"

    async with _httpx.AsyncClient(timeout=30) as client_http:
        saved = await client_http.patch(
            f"{supabase_rest_url()}/orders",
            params={"order_id": f"eq.{order_id}", "receipt_email_status": "eq.sending"},
            headers=headers,
            json={"receipt_email_status": receipt_status},
        )
    if saved.status_code >= 400:
        logger.error("Receipt email status update failed for %s", order_id)
        return False
    return receipt_status == "sent"


@api_router.post("/orders/{order_id}/verify-payment")
async def verify_order_payment(
    order_id: str,
    nalayak_session: str = Cookie(None),
):
    if not nalayak_session:
        raise HTTPException(status_code=401, detail="not_authenticated")

    headers = supabase_rest_headers()
    async with _httpx.AsyncClient(timeout=30) as client_http:
        session_resp = await client_http.get(
            f"{supabase_rest_url()}/member_sessions",
            params={
                "select": "member_id,expires_at",
                "token": f"eq.{nalayak_session}",
                "limit": "1",
            },
            headers=headers,
        )
    if session_resp.status_code >= 400:
        raise HTTPException(status_code=502, detail="session_validation_failed")
    sessions = session_resp.json() or []
    if not sessions:
        raise HTTPException(status_code=401, detail="session_expired")
    session = sessions[0]
    expires_at = datetime.fromisoformat(session["expires_at"].replace("Z", "+00:00"))
    if expires_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="session_expired")

    return await _sync_cashfree_order(order_id, str(session["member_id"]))


@api_router.post("/webhooks/cashfree")
async def cashfree_webhook(
    request: Request,
    x_webhook_timestamp: str = Header(""),
    x_webhook_signature: str = Header(""),
):
    raw_body = await request.body()
    if not verify_cashfree_webhook_signature(
        raw_body,
        x_webhook_timestamp,
        x_webhook_signature,
    ):
        raise HTTPException(status_code=401, detail="invalid_webhook_signature")
    try:
        event = await request.json()
    except ValueError:
        raise HTTPException(status_code=400, detail="invalid_webhook_payload")
    if not isinstance(event, dict):
        raise HTTPException(status_code=400, detail="invalid_webhook_payload")

    data = event.get("data") or {}
    if not isinstance(data, dict):
        raise HTTPException(status_code=400, detail="invalid_webhook_payload")
    provider_order = data.get("order") or {}
    if not isinstance(provider_order, dict):
        raise HTTPException(status_code=400, detail="invalid_webhook_payload")
    order_id = provider_order.get("order_id") or data.get("order_id")
    if not order_id:
        raise HTTPException(status_code=400, detail="webhook_order_id_required")
    order_id = str(order_id)
    if order_id.startswith("NLC-"):
        result = await _sync_club_cashfree_order(order_id)
    else:
        result = await _sync_cashfree_order(order_id)
    return {"received": True, **result}


@api_router.get("/orders")
async def list_orders(
    nalayak_session: str = Cookie(None),
):
    if not nalayak_session:
        raise HTTPException(
            status_code=401,
            detail="not_authenticated",
        )

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    try:
        # Resolve the logged-in member from the session.
        async with _httpx.AsyncClient(timeout=30) as client_http:
            session_resp = await client_http.get(
                f"{base_url}/member_sessions",
                params={
                    "select": "member_id,expires_at",
                    "token": f"eq.{nalayak_session}",
                    "limit": "1",
                },
                headers=headers,
            )

        if session_resp.status_code >= 400:
            logger.error(
                "Member session lookup failed: "
                f"{session_resp.status_code} {session_resp.text}"
            )
            raise HTTPException(
                status_code=502,
                detail="Failed to validate session.",
            )

        sessions = session_resp.json() or []

        if not sessions:
            raise HTTPException(
                status_code=401,
                detail="session_expired",
            )

        session = sessions[0]

        expires_at = datetime.fromisoformat(
            session["expires_at"].replace("Z", "+00:00")
        )

        if expires_at <= datetime.now(timezone.utc):
            raise HTTPException(
                status_code=401,
                detail="session_expired",
            )

        member_id = session["member_id"]

        # Fetch ONLY this member's orders.
        async with _httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.get(
                f"{base_url}/orders",
                params={
                    "select": (
                        "order_id,name,items,shipping,subtotal,discount_amount,total,"
                        "status,shipping_status,shipping_provider,tracking_partner,"
                        "tracking_awb,tracking_url,payment_method,payment_status,"
                        "created_at,shipped_at,delivered_at,shipping_updated_at"
                    ),
                    "user_id": f"eq.{member_id}",
                    "order": "created_at.desc",
                    "limit": "50",
                },
                headers=headers,
            )

        if resp.status_code >= 400:
            logger.error(
                "Supabase customer orders lookup failed: "
                f"{resp.status_code} {resp.text}"
            )

            raise HTTPException(
                status_code=502,
                detail="Failed to fetch orders",
            )

        return {
            "orders": resp.json() or []
        }

    except HTTPException:
        raise

    except Exception as e:
        logger.exception(
            "Supabase customer orders request failed: %s",
            e,
        )

        raise HTTPException(
            status_code=502,
            detail="Failed to fetch orders",
        )


# â”€â”€ Order tracking + shipping status â”€â”€
@api_router.get("/orders/{order_id}")
async def get_order(order_id: str, token: str = None):
    if not token or len(token) > 256:
        raise HTTPException(status_code=404, detail="not_found")
    token_hash = hashlib.sha256(
        token.encode("utf-8")
    ).hexdigest()

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.get(
                f"{base_url}/orders",
                params={
                    "select": (
                        "order_id,name,items,shipping,total,status,shipping_status,"
                        "shipping_provider,tracking_partner,tracking_awb,tracking_url,"
                        "payment_method,payment_status,created_at,shipped_at,delivered_at,"
                        "shipping_updated_at"
                    ),
                    "order_id": f"eq.{order_id}",
                    "tracking_token_hash": f"eq.{token_hash}",
                    "limit": "1",
                },
                headers=headers,
            )

        if resp.status_code >= 400:
            logger.error(
                "Supabase secure tracking lookup failed: %s",
                resp.status_code,
            )
            raise HTTPException(
                status_code=502,
                detail="Failed to fetch order",
            )

        orders = resp.json() or []
        if not orders:
            raise HTTPException(
                status_code=404,
                detail="not_found",
            )

        return orders[0]

    except HTTPException:
        raise

    except Exception:
        logger.exception("Secure order tracking lookup failed")
        raise HTTPException(
            status_code=502,
            detail="Failed to fetch order",
        )

class OrderStatusInput(BaseModel):
    status: str

@api_router.post("/orders/{order_id}/status")
async def update_order_status(
    order_id: str,
    input: OrderStatusInput,
    admin: Dict[str, Any] = Depends(admin_guard),
):
    allowed = [
        "placed",
        "confirmed",
        "processing",
        "shipped",
        "delivered",
        "cancelled",
    ]

    status = (input.status or "").strip().lower()

    if status not in allowed:
        raise HTTPException(
            status_code=400,
            detail="invalid_status",
        )

    supabase_url = os.environ.get(
        "SUPABASE_URL",
        "",
    ).rstrip("/")

    supabase_secret = os.environ.get(
        "SUPABASE_FUNCTION_SECRET",
        "",
    )

    if not supabase_url:
        raise HTTPException(
            status_code=500,
            detail="SUPABASE_URL is not configured",
        )

    if not supabase_secret:
        raise HTTPException(
            status_code=500,
            detail="SUPABASE_FUNCTION_SECRET is not configured",
        )

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.post(
                f"{supabase_url}/functions/v1/update-order-status",
                headers={
                    "Content-Type": "application/json",
                    "apikey": supabase_secret,
                    "Authorization": f"Bearer {supabase_secret}",
                },
                json={
                    "order_id": order_id,
                    "status": status,
                },
            )

        try:
            result = resp.json()
        except Exception:
            result = {
                "detail": resp.text,
            }

        if resp.status_code >= 400:
            logger.error(
                "Supabase order status update failed: "
                f"{resp.status_code} {result}"
            )

            raise HTTPException(
                status_code=502,
                detail=result.get(
                    "detail",
                    "Failed to update order",
                ),
            )

        updated_order = result.get("order") or {}
        if status == "cancelled":
            await _notify_order_event(updated_order, "order_cancelled")

        return {
            "order_id": order_id,
            "status": updated_order.get(
                "status",
                status,
            ),
            "emailed": result.get(
                "emailed",
                False,
            ),
            "order": updated_order,
        }

    except HTTPException:
        raise

    except Exception as e:
        logger.exception(
            "Supabase order status request failed: %s",
            e,
        )

        raise HTTPException(
            status_code=502,
            detail="Failed to update order",
        )

# â”€â”€ Admin orders list â€” Supabase â”€â”€
@api_router.get("/admin/orders")
async def admin_orders(
    admin: Dict[str, Any] = Depends(admin_guard),
):
    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.get(
                f"{base_url}/orders",
                headers=headers,
                params={
                    "select": "*",
                    "order": "created_at.desc",
                    "limit": "100",
                },
            )

        try:
            result = resp.json()
        except Exception:
            result = {
                "detail": resp.text,
            }

        if resp.status_code >= 400:
            logger.warning(
                "Supabase admin orders lookup returned status %s, using catalog_store",
                resp.status_code,
            )
            return {"orders": catalog_store.list_orders()}

        orders_list = result if isinstance(result, list) else []
        if not orders_list:
            orders_list = catalog_store.list_orders()
        return {
            "orders": orders_list,
        }

    except HTTPException:
        return {"orders": catalog_store.list_orders()}

    except Exception as e:
        logger.exception(
            "Supabase admin orders request failed, falling back to catalog_store: %s",
            e,
        )
        return {"orders": catalog_store.list_orders()}

        raise HTTPException(
            status_code=502,
            detail="Failed to fetch orders",
        )

# â”€â”€ Object storage (Emergent) + IRL uploads + admin â”€â”€
import uuid as _uuid
import asyncio as _asyncio
import requests as _requests

# â”€â”€ Supabase Storage â”€â”€
# IRL images are stored in the private Supabase "irl" bucket.
# The backend uses the server-side secret key, so the browser never
# gets direct unrestricted access to the bucket.

SUPABASE_URL = (
    os.environ.get(
        "SUPABASE_URL",
        "https://yeosgnfvopvufroihyhs.supabase.co",
    )
    .strip()
    .rstrip("/")
)

SUPABASE_STORAGE_BUCKET = "irl"

# Server-side secret key. NEVER expose this to the frontend.
SUPABASE_STORAGE_KEY = (
    os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    or os.environ.get("SUPABASE_FUNCTION_SECRET")
    or ""
).strip()

APP_NAME = "nalayak"


def init_storage(force: bool = False):
    """
    Kept as a compatibility helper because the existing application
    startup code may call init_storage().

    Supabase Storage does not require a separate storage initialization
    request like the old Emergent object storage did.
    """
    if not SUPABASE_STORAGE_KEY:
        raise RuntimeError("SUPABASE_FUNCTION_SECRET is not configured")

    return SUPABASE_STORAGE_KEY


def put_object(path: str, data: bytes, content_type: str) -> dict:
    """
    Upload an object to the private Supabase Storage bucket.
    """
    key = init_storage()

    url = (
        f"{SUPABASE_URL}/storage/v1/object/"
        f"{SUPABASE_STORAGE_BUCKET}/{path}"
    )

    resp = _requests.post(
        url,
        headers={
            "Authorization": f"Bearer {key}",
            "apikey": key,
            "Content-Type": content_type,
            "x-upsert": "false",
        },
        data=data,
        timeout=120,
    )

    resp.raise_for_status()

    return {
        "path": path,
        "response": resp.json() if resp.content else {},
    }


def get_object(path: str):
    """
    Download an object from the private Supabase Storage bucket.
    """
    key = init_storage()

    url = (
        f"{SUPABASE_URL}/storage/v1/object/"
        f"{SUPABASE_STORAGE_BUCKET}/{path}"
    )

    resp = _requests.get(
        url,
        headers={
            "Authorization": f"Bearer {key}",
            "apikey": key,
        },
        timeout=60,
    )

    resp.raise_for_status()

    return (
        resp.content,
        resp.headers.get(
            "Content-Type",
            "application/octet-stream",
        ),
    )


# â”€â”€ IRL / Real Life uploads â€” Supabase Storage + Supabase Postgres â”€â”€

def supabase_storage_headers(content_type: str | None = None):
    secret = (
        os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
        or os.environ.get("SUPABASE_FUNCTION_SECRET", "").strip()
    )
    if not secret:
        raise HTTPException(
            status_code=503,
            detail="supabase_function_not_configured",
        )

    headers = {
        "apikey": secret,
        "Authorization": f"Bearer {secret}",
    }

    if content_type:
        headers["Content-Type"] = content_type

    return headers


def supabase_storage_url(path: str = ""):
    base = os.environ.get(
        "SUPABASE_URL",
        "https://yeosgnfvopvufroihyhs.supabase.co",
    ).rstrip("/")

    url = f"{base}/storage/v1"

    if path:
        url += "/" + path.lstrip("/")

    return url

# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# Support Tickets
# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

class SupportTicketInput(BaseModel):
    order_id: str
    issue_type: str
    product_name: str = ""
    description: str
    images: list = []


class SupportTicketStatusInput(BaseModel):
    status: str
    admin_note: str = ""


SUPPORT_ISSUE_TYPES = [
    "wrong_item",
    "damaged",
    "missing_item",
    "size_issue",
    "delivery_issue",
    "return_refund",
    "other",
]


SUPPORT_STATUSES = [
    "open",
    "in-review",
    "waiting-customer",
    "resolved",
    "closed",
]


async def get_authenticated_member_id(nalayak_session: str | None):
    """
    Resolve the logged-in NALAYAK member from the session cookie.
    """

    if not nalayak_session:
        raise HTTPException(
            status_code=401,
            detail="not_authenticated",
        )

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    async with _httpx.AsyncClient(timeout=30) as client_http:
        session_resp = await client_http.get(
            f"{base_url}/member_sessions",
            params={
                "select": "member_id,expires_at",
                "token": f"eq.{nalayak_session}",
                "limit": "1",
            },
            headers=headers,
        )

    if session_resp.status_code >= 400:
        logger.error(
            "Support session lookup failed: "
            f"{session_resp.status_code} {session_resp.text}"
        )

        raise HTTPException(
            status_code=502,
            detail="Failed to validate session.",
        )

    sessions = session_resp.json() or []

    if not sessions:
        raise HTTPException(
            status_code=401,
            detail="session_expired",
        )

    session = sessions[0]

    expires_at = datetime.fromisoformat(
        session["expires_at"].replace("Z", "+00:00")
    )

    if expires_at <= datetime.now(timezone.utc):
        raise HTTPException(
            status_code=401,
            detail="session_expired",
        )

    return session["member_id"]


def generate_support_ticket_number():
    import random

    return f"NL-T-{random.randint(1000, 9999)}"


@api_router.post("/support/tickets")
async def create_support_ticket(
    input: SupportTicketInput,
    nalayak_session: str = Cookie(None),
):
    """
    Customer creates a support ticket for their own delivered order.
    """

    member_id = await get_authenticated_member_id(
        nalayak_session
    )

    issue_type = (input.issue_type or "").strip()

    if issue_type not in SUPPORT_ISSUE_TYPES:
        raise HTTPException(
            status_code=400,
            detail="invalid_issue_type",
        )

    description = (input.description or "").strip()

    if len(description) < 10:
        raise HTTPException(
            status_code=400,
            detail="description_too_short",
        )

    order_id = (input.order_id or "").strip()

    if not order_id:
        raise HTTPException(
            status_code=400,
            detail="order_id_required",
        )

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    # Verify that this order belongs to member
    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    async with _httpx.AsyncClient(timeout=30) as client_http:
        order_resp = await client_http.get(
            f"{base_url}/orders",
            params={
                "select": "*",
                "order_id": f"eq.{order_id}",
                "user_id": f"eq.{member_id}",
                "limit": "1",
            },
            headers=headers,
        )

    if order_resp.status_code >= 400:
        logger.error(
            "Support order lookup failed: "
            f"{order_resp.status_code} {order_resp.text}"
        )

        raise HTTPException(
            status_code=502,
            detail="Failed to verify order.",
        )

    orders = order_resp.json() or []

    if not orders:
        raise HTTPException(
            status_code=404,
            detail="order_not_found",
        )

    order = orders[0]

    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    # Only delivered orders can raise a ticket
    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    if (order.get("status") or "").lower() != "delivered":
        raise HTTPException(
            status_code=400,
            detail="support_available_after_delivery",
        )

    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    # Prevent accidental duplicate open tickets
    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    async with _httpx.AsyncClient(timeout=30) as client_http:
        existing_resp = await client_http.get(
            f"{base_url}/support_tickets",
            params={
                "select": "ticket_number,status",
                "user_id": f"eq.{member_id}",
                "order_id": f"eq.{order_id}",
                "status": "not.in.(resolved,closed)",
                "limit": "1",
            },
            headers=headers,
        )

    if existing_resp.status_code >= 400:
        logger.error(
            "Support ticket duplicate check failed: "
            f"{existing_resp.status_code} {existing_resp.text}"
        )

        raise HTTPException(
            status_code=502,
            detail="Failed to check existing tickets.",
        )

    existing = existing_resp.json() or []

    if existing:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "ticket_already_exists",
                "ticket_number": existing[0].get("ticket_number"),
            },
        )

    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    # Generate ticket number
    # â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

    ticket_number = None

    for _ in range(20):
        candidate = generate_support_ticket_number()

        async with _httpx.AsyncClient(timeout=30) as client_http:
            check_resp = await client_http.get(
                f"{base_url}/support_tickets",
                params={
                    "select": "id",
                    "ticket_number": f"eq.{candidate}",
                    "limit": "1",
                },
                headers=headers,
            )

        if check_resp.status_code >= 400:
            raise HTTPException(
                status_code=502,
                detail="Failed to generate support ticket.",
            )

        if not check_resp.json():
            ticket_number = candidate
            break

    if not ticket_number:
        raise HTTPException(
            status_code=500,
            detail="Could not generate ticket number.",
        )

    now = datetime.now(timezone.utc).isoformat()

    doc = {
        "ticket_number": ticket_number,
        "user_id": member_id,
        "order_id": order_id,
        "issue_type": issue_type,
        "product_name": input.product_name.strip(),
        "description": description,
        "images": input.images or [],
        "status": "open",
        "admin_note": "",
        "created_at": now,
        "updated_at": now,
    }

    async with _httpx.AsyncClient(timeout=30) as client_http:
        insert_resp = await client_http.post(
            f"{base_url}/support_tickets",
            headers={
                **headers,
                "Prefer": "return=representation",
            },
            json=doc,
        )

    if insert_resp.status_code >= 400:
        logger.error(
            "Support ticket insert failed: "
            f"{insert_resp.status_code} {insert_resp.text}"
        )

        raise HTTPException(
            status_code=502,
            detail="Failed to create support ticket.",
        )

    created = insert_resp.json() or []

    ticket = created[0] if created else doc

    return {
        "success": True,
        "ticket": ticket,
    }


@api_router.get("/support/tickets")
async def list_my_support_tickets(
    nalayak_session: str = Cookie(None),
):
    """
    Return only the logged-in member's tickets.
    """

    member_id = await get_authenticated_member_id(
        nalayak_session
    )

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    async with _httpx.AsyncClient(timeout=30) as client_http:
        resp = await client_http.get(
            f"{base_url}/support_tickets",
            params={
                "select": "*",
                "user_id": f"eq.{member_id}",
                "order": "created_at.desc",
                "limit": "50",
            },
            headers=headers,
        )

    if resp.status_code >= 400:
        logger.error(
            "Customer support tickets lookup failed: "
            f"{resp.status_code} {resp.text}"
        )

        raise HTTPException(
            status_code=502,
            detail="Failed to fetch support tickets.",
        )

    return {
        "tickets": resp.json() or []
    }


@api_router.get("/support/tickets/{ticket_number}")
async def get_my_support_ticket(
    ticket_number: str,
    nalayak_session: str = Cookie(None),
):
    """
    Customer can only view their own ticket.
    """

    member_id = await get_authenticated_member_id(
        nalayak_session
    )

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    async with _httpx.AsyncClient(timeout=30) as client_http:
        resp = await client_http.get(
            f"{base_url}/support_tickets",
            params={
                "select": "*",
                "ticket_number": f"eq.{ticket_number}",
                "user_id": f"eq.{member_id}",
                "limit": "1",
            },
            headers=headers,
        )

    if resp.status_code >= 400:
        raise HTTPException(
            status_code=502,
            detail="Failed to fetch support ticket.",
        )

    tickets = resp.json() or []

    if not tickets:
        raise HTTPException(
            status_code=404,
            detail="ticket_not_found",
        )

    return {
        "ticket": tickets[0]
    }


# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
# Admin Support Tickets
# â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

@api_router.get("/admin/support/tickets")
async def admin_support_tickets(
    admin: Dict[str, Any] = Depends(admin_guard),
):
    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    async with _httpx.AsyncClient(timeout=30) as client_http:
        resp = await client_http.get(
            f"{base_url}/support_tickets",
            params={
                "select": "*",
                "order": "created_at.desc",
                "limit": "200",
            },
            headers=headers,
        )

    if resp.status_code >= 400:
        logger.error(
            "Admin support tickets lookup failed: "
            f"{resp.status_code} {resp.text}"
        )

        raise HTTPException(
            status_code=502,
            detail="Failed to fetch support tickets.",
        )

    return {
        "tickets": resp.json() or []
    }


@api_router.post("/admin/support/tickets/{ticket_number}/status")
async def admin_update_support_ticket(
    ticket_number: str,
    input: SupportTicketStatusInput,
    admin: Dict[str, Any] = Depends(admin_guard),
):
    status = (input.status or "").strip().lower()

    if status not in SUPPORT_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="invalid_status",
        )

    headers = {
        **supabase_rest_headers(),
        "Prefer": "return=representation",
    }

    base_url = supabase_rest_url()

    async with _httpx.AsyncClient(timeout=30) as client_http:
        existing_resp = await client_http.get(
            f"{base_url}/support_tickets",
            params={
                "select": "*",
                "ticket_number": f"eq.{ticket_number}",
                "limit": "1",
            },
            headers=headers,
        )

    if existing_resp.status_code >= 400:
        raise HTTPException(
            status_code=502,
            detail="Failed to fetch support ticket.",
        )

    existing = existing_resp.json() or []

    if not existing:
        raise HTTPException(
            status_code=404,
            detail="ticket_not_found",
        )

    now = datetime.now(timezone.utc).isoformat()

    update_doc = {
        "status": status,
        "admin_note": input.admin_note or "",
        "updated_at": now,
    }

    async with _httpx.AsyncClient(timeout=30) as client_http:
        update_resp = await client_http.patch(
            f"{base_url}/support_tickets",
            params={
                "ticket_number": f"eq.{ticket_number}",
            },
            headers=headers,
            json=update_doc,
        )

    if update_resp.status_code >= 400:
        logger.error(
            "Support ticket update failed: "
            f"{update_resp.status_code} {update_resp.text}"
        )

        raise HTTPException(
            status_code=502,
            detail="Failed to update support ticket.",
        )

    updated = update_resp.json() or []

    return {
        "success": True,
        "ticket": updated[0] if updated else {
            **existing[0],
            **update_doc,
        },
    }


# ---------------------------------------------------------
# Contact Dispatch Messages
# ---------------------------------------------------------

class ContactMessageInput(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    email: str = Field(..., min_length=3, max_length=254)
    topic: str = Field(..., min_length=1, max_length=50)
    message: str = Field(..., min_length=5, max_length=3000)

    # Topic: orders
    order_number: str = Field(default="", max_length=50)

    # Topic: custom
    custom_garment: str = Field(default="", max_length=200)
    quantity: str = Field(default="", max_length=50)
    budget: str = Field(default="", max_length=50)

    # Topic: general
    sub_inquiry_type: str = Field(default="", max_length=50)
    instagram_url: str = Field(default="", max_length=200)


def build_contact_notification_email(doc: dict) -> tuple[str, str, str | None]:
    """
    Construct a branded, sanitized HTML email notification for the studio desk.
    Treats all submitted form content as untrusted text using _escape to prevent HTML injection.
    """
    topic = (doc.get("topic") or "general").strip().lower()
    topic_titles = {
        "orders": "Orders & Shipping",
        "custom": "Custom / Bespoke",
        "general": "General / Editorial",
    }
    topic_title = topic_titles.get(topic, "General / Editorial")
    ref = doc.get("ref", "NLC-0000")

    # Clear subject line, e.g.: [NALAYAK Contact] Custom / Bespoke Inquiry — NLC-1234
    subject = f"[NALAYAK Contact] {topic_title} Inquiry — {ref}"
    subject = re.sub(r"[\r\n]+", " ", subject).strip()

    name = _escape(str(doc.get("name", "")).strip())
    email = _escape(str(doc.get("email", "")).strip())
    message = _escape(str(doc.get("message", "")).strip())

    # Build topic-specific rows
    rows = []
    if topic == "orders" and doc.get("order_number"):
        rows.append(
            f'<tr><td style="padding:10px 0;font-size:13px;color:#8C8C8C;width:160px;vertical-align:top;">Order Number</td>'
            f'<td style="padding:10px 0;font-size:13px;font-weight:700;color:#111111;">{_escape(str(doc["order_number"]))}</td></tr>'
        )
    elif topic == "custom":
        if doc.get("custom_garment"):
            rows.append(
                f'<tr><td style="padding:10px 0;font-size:13px;color:#8C8C8C;width:160px;vertical-align:top;">Garment Idea</td>'
                f'<td style="padding:10px 0;font-size:13px;font-weight:700;color:#111111;">{_escape(str(doc["custom_garment"]))}</td></tr>'
            )
        if doc.get("quantity"):
            rows.append(
                f'<tr><td style="padding:10px 0;font-size:13px;color:#8C8C8C;width:160px;vertical-align:top;">Quantity</td>'
                f'<td style="padding:10px 0;font-size:13px;color:#111111;">{_escape(str(doc["quantity"]))}</td></tr>'
            )
        if doc.get("budget"):
            rows.append(
                f'<tr><td style="padding:10px 0;font-size:13px;color:#8C8C8C;width:160px;vertical-align:top;">Budget Range</td>'
                f'<td style="padding:10px 0;font-size:13px;color:#111111;">{_escape(str(doc["budget"]))}</td></tr>'
            )
    elif topic == "general":
        if doc.get("sub_inquiry_type"):
            rows.append(
                f'<tr><td style="padding:10px 0;font-size:13px;color:#8C8C8C;width:160px;vertical-align:top;">Inquiry Type</td>'
                f'<td style="padding:10px 0;font-size:13px;font-weight:700;color:#111111;">{_escape(str(doc["sub_inquiry_type"]))}</td></tr>'
            )
        if doc.get("instagram_url"):
            rows.append(
                f'<tr><td style="padding:10px 0;font-size:13px;color:#8C8C8C;width:160px;vertical-align:top;">Social / Portfolio</td>'
                f'<td style="padding:10px 0;font-size:13px;color:#111111;">{_escape(str(doc["instagram_url"]))}</td></tr>'
            )

    extra_rows_html = "".join(rows)

    html = (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F7F5;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,Helvetica,Arial,sans-serif;padding:32px 16px;">'
        '<tr><td align="center">'
        '<table role="presentation" width="100%" style="max-width:620px;background:#FFFFFF;border:1px solid #111111;">'
        '<tr><td style="padding:28px 24px;background:#0A0A0A;">'
        '<p style="color:#F7F7F5;font-size:24px;font-weight:900;letter-spacing:-0.5px;margin:0;text-transform:uppercase;">NALAYAK</p>'
        '<p style="color:#8C8C8C;font-size:10px;letter-spacing:3px;margin:6px 0 0;text-transform:uppercase;">DIRECT DESK DISPATCH // INCOMING INQUIRY</p>'
        '</td></tr>'
        '<tr><td style="padding:32px 24px;">'
        f'<p style="font-size:11px;letter-spacing:3px;color:#8C8C8C;margin:0 0 10px;text-transform:uppercase;">REFERENCE: {ref}</p>'
        f'<h1 style="font-size:24px;font-weight:900;letter-spacing:-0.5px;color:#0A0A0A;margin:0 0 24px;text-transform:uppercase;">{topic_title} INQUIRY</h1>'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #E5E5E5;border-bottom:1px solid #E5E5E5;margin-bottom:24px;">'
        '<tr><td style="padding:10px 0;font-size:13px;color:#8C8C8C;width:160px;vertical-align:top;">From</td>'
        f'<td style="padding:10px 0;font-size:13px;font-weight:700;color:#111111;">{name}</td></tr>'
        '<tr><td style="padding:10px 0;font-size:13px;color:#8C8C8C;width:160px;vertical-align:top;">Sender Email</td>'
        f'<td style="padding:10px 0;font-size:13px;color:#111111;"><a href="mailto:{email}" style="color:#0A0A0A;text-decoration:underline;">{email}</a></td></tr>'
        '<tr><td style="padding:10px 0;font-size:13px;color:#8C8C8C;width:160px;vertical-align:top;">Topic</td>'
        f'<td style="padding:10px 0;font-size:13px;font-weight:700;color:#111111;text-transform:uppercase;">{topic_title}</td></tr>'
        f'{extra_rows_html}'
        '</table>'
        '<p style="font-size:11px;letter-spacing:2px;color:#8C8C8C;margin:0 0 8px;text-transform:uppercase;">MESSAGE CONTENT</p>'
        f'<div style="background:#F9F9F8;border:1px solid #E5E5E5;padding:16px 20px;font-size:14px;color:#111111;line-height:1.6;white-space:pre-wrap;word-break:break-word;">{message}</div>'
        '<p style="font-size:11px;color:#8C8C8C;margin:28px 0 0;line-height:1.6;">'
        f'Logged at the NALAYAK studio desk in Kolkata. Reply directly to this email to respond to {email}.'
        '</p>'
        '</td></tr></table>'
        '</td></tr></table>'
    )

    raw_email = str(doc.get("email", "")).strip()
    reply_to = raw_email if re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", raw_email.lower()) else None
    return subject, html, reply_to


def contact_recipient_for_topic(topic: str) -> str:
    if topic == "orders":
        return STORE_SUPPORT_NOTIFICATION_EMAIL or CONTACT_NOTIFICATION_EMAIL or BUSINESS_NOTIFICATION_EMAIL
    if topic in {"custom", "general"}:
        return FOUNDERS_NOTIFICATION_EMAIL or CONTACT_NOTIFICATION_EMAIL or BUSINESS_NOTIFICATION_EMAIL
    return CONTACT_NOTIFICATION_EMAIL or BUSINESS_NOTIFICATION_EMAIL


async def dispatch_contact_email_notification(doc_id, doc: dict) -> bool:
    """
    Dispatch email notification for a saved contact message to the studio desk.
    Updates the MongoDB document with delivery results.
    Never raises an exception, ensuring customer submission remains successful.
    """
    recipient = contact_recipient_for_topic(str(doc.get("topic") or ""))
    if not recipient:
        logger.warning("No notification recipient configured for contact %s", doc.get("ref"))
        return False

    # Avoid duplicate notification if already sent
    if doc.get("notification_status") == "sent":
        logger.info("Notification for %s already sent; skipping duplicate", doc.get("ref"))
        return True

    try:
        subject, html, reply_to = build_contact_notification_email(doc)
        email_id = await send_email(
            to=recipient,
            subject=subject,
            html=html,
            reply_to=reply_to,
            safe_error_logging=True,
        )

        now_str = datetime.now(timezone.utc).isoformat()
        await db.contact_messages.update_one(
            {"_id": doc_id},
            {
                "$set": {
                    "notification_status": "sent",
                    "notification_recipient": recipient,
                    "notification_email_id": email_id,
                    "notification_sent_at": now_str,
                    "notification_error": None,
                    "updated_at": now_str,
                }
            },
        )
        logger.info(
            "Contact dispatch email sent to %s for ref %s (id: %s)",
            recipient,
            doc.get("ref"),
            email_id,
        )
        return True

    except Exception as exc:
        err_text = f"{type(exc).__name__}: {str(exc)}"[:300]
        logger.error("Failed to send contact notification for %s: %s", doc.get("ref"), err_text)
        try:
            now_str = datetime.now(timezone.utc).isoformat()
            await db.contact_messages.update_one(
                {"_id": doc_id},
                {
                    "$set": {
                        "notification_status": "failed",
                        "notification_recipient": recipient,
                        "notification_error": err_text,
                        "notification_failed_at": now_str,
                        "updated_at": now_str,
                    }
                },
            )
        except Exception as db_exc:
            logger.error("Failed to update notification status in DB: %s", db_exc)
        return False


@api_router.post("/contact")
async def create_contact_message(input: ContactMessageInput):
    email = input.email.strip().lower()
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        raise HTTPException(
            status_code=400,
            detail="invalid_email",
        )

    name = input.name.strip()
    if not name:
        raise HTTPException(
            status_code=400,
            detail="invalid_name",
        )

    message = input.message.strip()
    if len(message) < 5:
        raise HTTPException(
            status_code=400,
            detail="message_too_short",
        )
    if len(message) > 3000:
        raise HTTPException(
            status_code=400,
            detail="message_too_long",
        )

    topic = input.topic.strip().lower()
    if topic not in ("orders", "custom", "general"):
        raise HTTPException(
            status_code=400,
            detail="invalid_topic",
        )

    # Topic-specific validation
    order_number = input.order_number.strip().upper()[:50]
    custom_garment = input.custom_garment.strip()[:200]
    quantity = input.quantity.strip()[:50]
    budget = input.budget.strip()[:50]
    sub_inquiry_type = input.sub_inquiry_type.strip()[:50]
    instagram_url = input.instagram_url.strip()[:200]

    if topic == "custom":
        if not custom_garment:
            raise HTTPException(
                status_code=400,
                detail="custom_garment_required",
            )
        if len(custom_garment) < 2:
            raise HTTPException(
                status_code=400,
                detail="custom_garment_too_short",
            )

    if topic == "general" and instagram_url:
        if not re.match(
            r"^(https?://[^\s]+|(?:www\.)?instagram\.com/[a-zA-Z0-9._]+/?|@[a-zA-Z0-9._]+|[a-zA-Z0-9._]+)$",
            instagram_url,
            re.IGNORECASE,
        ):
            raise HTTPException(
                status_code=400,
                detail="invalid_social_url",
            )

    # Anti-spam rate limiting: max 5 messages per 10 minutes per email
    ten_mins_ago = (datetime.now(timezone.utc) - timedelta(minutes=10)).isoformat()
    recent_submissions = await db.contact_messages.count_documents({
        "email": email,
        "created_at": {"$gte": ten_mins_ago}
    })
    if recent_submissions >= 5:
        raise HTTPException(
            status_code=429,
            detail="too_many_requests",
        )

    # Generate unique reference identifier
    import random
    ref = f"NLC-{random.randint(1000, 9999)}"
    for _ in range(10):
        existing = await db.contact_messages.find_one({"ref": ref}, {"_id": 1})
        if not existing:
            break
        ref = f"NLC-{random.randint(1000, 9999)}"

    now = datetime.now(timezone.utc).isoformat()
    recipient_email = contact_recipient_for_topic(topic)
    doc = {
        "ref": ref,
        "name": name,
        "email": email,
        "topic": topic,
        "message": message,
        "status": "unread",
        "notification_status": "pending",
        "notification_recipient": recipient_email,
        "notification_email_id": None,
        "notification_error": None,
        "created_at": now,
        "updated_at": now,
    }

    if topic == "orders":
        doc["order_number"] = order_number or None
    elif topic == "custom":
        doc["custom_garment"] = custom_garment
        doc["quantity"] = quantity or None
        doc["budget"] = budget or None
    elif topic == "general":
        doc["sub_inquiry_type"] = sub_inquiry_type or None
        doc["instagram_url"] = instagram_url or None

    try:
        insert_result = await db.contact_messages.insert_one(doc)
    except Exception as exc:
        logging.getLogger(__name__).error(f"Failed to insert contact message: {exc}")
        raise HTTPException(
            status_code=500,
            detail="database_error",
        )

    if not insert_result.inserted_id:
        raise HTTPException(
            status_code=500,
            detail="failed_to_save_message",
        )

    # Dispatch email notification to studio desk
    # If notification fails, the customer submission is NOT failed and ref is preserved
    await dispatch_contact_email_notification(insert_result.inserted_id, doc)

    return {
        "success": True,
        "ref": ref,
        "topic": topic,
        "message": "Message received by the studio.",
        "created_at": now,
    }


@api_router.post("/contact/retry-notifications")
async def retry_contact_notifications(
    admin: Dict[str, Any] = Depends(admin_guard),
):
    """
    Retry any pending or failed contact email notifications.
    Deduplicates automatically so sent notifications are never duplicated.
    """
    cursor = db.contact_messages.find({"notification_status": {"$in": ["pending", "failed"]}})
    retried = 0
    succeeded = 0
    async for item in cursor:
        retried += 1
        ok = await dispatch_contact_email_notification(item["_id"], item)
        if ok:
            succeeded += 1

    return {"retried": retried, "succeeded": succeeded}


# =========================================================
# =========================================================
# CUSTOMER REVIEWS & MODERATION SYSTEM
# Complete customer fit submission, moderation, purchase verification,
# and Google Business Profile / Google Places API integration.
# =========================================================

import time as _time
import re as _re
import html as _html
from typing import Optional, List, Dict, Any

_reviews_cache = {
    "data": None,
    "timestamp": 0.0,
}

_review_submission_timestamps: Dict[str, List[float]] = {}


class ReviewSubmitInput(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    email: Optional[str] = Field(None, max_length=120)
    piece: Optional[str] = Field("General Atelier Experience", max_length=120)
    rating: int = Field(..., ge=1, le=5)
    highlight: Optional[str] = Field(None, max_length=150)
    quote: str = Field(..., min_length=10, max_length=2000)
    variant: Optional[str] = Field(None, max_length=80)
    order_ref: Optional[str] = Field(None, max_length=60)
    category: Optional[str] = Field(None, max_length=40)


class NewsletterSubscribeInput(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    consent: bool


class NewsletterUnsubscribeInput(BaseModel):
    email: str = Field(..., min_length=3, max_length=254)
    token: str = Field(..., min_length=32, max_length=128)


class ReviewModerateInput(BaseModel):
    status: Optional[str] = Field(None, pattern="^(pending|approved|rejected)$")
    is_verified_buyer: Optional[bool] = None
    notes: Optional[str] = Field(None, max_length=500)
    highlight: Optional[str] = Field(None, max_length=150)
    quote: Optional[str] = Field(None, max_length=2000)
    piece: Optional[str] = Field(None, max_length=120)
    variant: Optional[str] = Field(None, max_length=80)
    category: Optional[str] = Field(None, max_length=40)


async def fetch_google_places_reviews(place_id: str, api_key: str) -> dict | None:
    """
    Fetch Place Details using the official Google Places API (New).
    Endpoint: https://places.googleapis.com/v1/places/{placeId}
    FieldMask: id,displayName,rating,userRatingCount,reviews,googleMapsUri
    Guarantees API keys are never exposed in logs or exceptions.
    """
    if not place_id or not api_key:
        return None

    url = f"https://places.googleapis.com/v1/places/{place_id}"
    headers = {
        "X-Goog-Api-Key": api_key,
        "X-Goog-FieldMask": "id,displayName,rating,userRatingCount,reviews,googleMapsUri",
        "Accept": "application/json",
    }

    try:
        async with _httpx.AsyncClient(timeout=10.0) as client_http:
            resp = await client_http.get(url, headers=headers)

        if resp.status_code != 200:
            logger.warning(
                "Google Places API request failed status=%s for place_id=%s",
                resp.status_code,
                place_id[:8] + "..." if len(place_id) > 8 else place_id,
            )
            return None

        return resp.json()
    except Exception as e:
        logger.warning("Google Places API error: %s", type(e).__name__)
        return None


def normalize_google_places_response(data: dict) -> list[dict]:
    """
    Safely transform raw Google Places API (New) review objects into
    the normalized NALAYAK review schema.
    """
    raw_reviews = data.get("reviews") or []
    normalized = []

    for idx, r in enumerate(raw_reviews):
        author_attr = r.get("authorAttribution") or {}
        author_name = (author_attr.get("displayName") or "Google Verified Reviewer").strip()
        photo_uri = author_attr.get("photoUri") or None

        name_parts = author_name.split()
        if len(name_parts) >= 2:
            initials = f"{name_parts[0][0]}{name_parts[-1][0]}".upper()
        elif name_parts:
            initials = author_name[:2].upper()
        else:
            initials = "GV"

        rating = r.get("rating", 5)
        text_obj = r.get("text")
        if isinstance(text_obj, dict):
            quote_text = (text_obj.get("text") or "").strip()
        elif isinstance(text_obj, str):
            quote_text = text_obj.strip()
        else:
            quote_text = ""

        if not quote_text:
            continue

        first_line = quote_text.split("\n")[0]
        first_sentence = first_line.split(". ")[0].strip()
        if len(first_sentence) > 65:
            highlight = first_sentence[:62].rstrip() + "…"
        else:
            highlight = first_sentence

        date_str = r.get("relativePublishTimeDescription") or "Recently"
        publish_time = r.get("publishTime")
        attribution_url = r.get("googleMapsUri") or data.get("googleMapsUri")

        normalized.append({
            "id": r.get("name") or f"google-{idx + 1}",
            "google_review_id": r.get("name") or f"google-{idx + 1}",
            "source": "google",
            "author": author_name,
            "initials": initials,
            "avatar_url": photo_uri,
            "rating": rating,
            "highlight": highlight.upper(),
            "quote": quote_text,
            "date": date_str.upper(),
            "publish_time": publish_time,
            "attribution_url": attribution_url,
            "category": "google",
            "category_label": "GOOGLE VERIFIED",
            "categoryLabel": "GOOGLE VERIFIED",
            "is_verified_buyer": False,
            "verified_badge": "GOOGLE VERIFIED",
            "verifiedBadge": "GOOGLE VERIFIED",
            "specs": [
                {"label": "SOURCE", "value": "Google Reviews"},
                {"label": "RATING", "value": f"{rating}.0 / 5.0"},
                {"label": "VERIFICATION", "value": "Google Maps"},
            ],
        })

    return normalized


# ── Customer Review Submission ──
@api_router.post("/reviews/submit")
async def submit_customer_review(
    input: ReviewSubmitInput,
    request: Request,
):
    """
    Submit a customer fit experience review.
    All submissions are validated, sanitized, and stored with status='pending'.
    Reviews require admin approval before appearing on the storefront.
    Verified Buyer status is only granted if a completed purchase is confirmed.
    """
    client_ip = request.client.host if request.client else "unknown"
    now_ts = _time.time()
    ts_list = _review_submission_timestamps.setdefault(client_ip, [])
    # Rate limit: max 5 submissions per minute per IP
    ts_list = [t for t in ts_list if now_ts - t < 60]
    _review_submission_timestamps[client_ip] = ts_list
    if len(ts_list) >= 5:
        raise HTTPException(
            status_code=429,
            detail="Too many submissions. Please wait 60 seconds before submitting another review."
        )
    _review_submission_timestamps[client_ip].append(now_ts)

    clean_name = _html.escape(input.name.strip())
    clean_piece = _html.escape((input.piece or "").strip()) or "General Atelier Experience"
    clean_quote = _html.escape(input.quote.strip())
    if input.highlight and input.highlight.strip():
        clean_highlight = _html.escape(input.highlight.strip())
    else:
        first_sentence = clean_quote.split(". ")[0].split("\n")[0].strip()
        clean_highlight = (first_sentence[:57] + "...") if len(first_sentence) > 60 else first_sentence
        if not clean_highlight:
            clean_highlight = "VERBATIM FIT FEEDBACK"
    clean_variant = _html.escape(input.variant.strip()) if input.variant else None
    clean_email = input.email.strip().lower() if input.email else None
    clean_order_ref = input.order_ref.strip().upper() if input.order_ref else None
    clean_category = input.category.strip().lower() if input.category else "fabric"

    if clean_email:
        email_pattern = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
        if not _re.match(email_pattern, clean_email):
            raise HTTPException(status_code=400, detail="Invalid email format")

    from catalog_db import catalog_store

    created_review = catalog_store.create_customer_review({
        "name": clean_name,
        "email": clean_email,
        "piece": clean_piece,
        "variant": clean_variant,
        "rating": input.rating,
        "highlight": clean_highlight,
        "quote": clean_quote,
        "order_ref": clean_order_ref,
        "category": clean_category,
    })

    # Invalidate public reviews cache so review appears immediately
    global _reviews_cache
    _reviews_cache["data"] = None
    _reviews_cache["timestamp"] = 0.0

    # Sync to MongoDB db.reviews if available
    try:
        if getattr(db, "_db", None) is not None:
            await db.reviews.update_one(
                {"id": created_review["id"]},
                {"$set": created_review},
                upsert=True
            )
    except Exception as e:
        logger.warning("MongoDB review insertion skipped: %s", e)

    return {
        "success": True,
        "message": "Review submitted for atelier approval.",
        "review_id": created_review["id"],
        "status": created_review["status"],
        "is_verified_buyer": created_review["is_verified_buyer"],
    }


def normalize_newsletter_email(email: str) -> str:
    normalized = (email or "").strip().lower()
    if not _re.fullmatch(r"[^@\s]{1,64}@[^@\s.]+(?:\.[^@\s.]+)+", normalized):
        raise HTTPException(status_code=422, detail="Enter a valid email address.")
    return normalized


@api_router.post("/newsletter/subscribe")
async def subscribe_newsletter(input: NewsletterSubscribeInput):
    if not input.consent:
        raise HTTPException(status_code=422, detail="Consent is required to join the mailing list.")

    email = normalize_newsletter_email(input.email)
    from catalog_db import catalog_store

    result = catalog_store.subscribe_newsletter(email)
    response = {"status": result["status"]}
    if result.get("unsubscribe_token"):
        response["unsubscribe_token"] = result["unsubscribe_token"]
    return response


@api_router.post("/newsletter/unsubscribe")
async def unsubscribe_newsletter(input: NewsletterUnsubscribeInput):
    email = normalize_newsletter_email(input.email)
    from catalog_db import catalog_store

    if not catalog_store.unsubscribe_newsletter(email, input.token):
        raise HTTPException(status_code=404, detail="No active subscription was found.")
    return {"status": "unsubscribed"}


# ── Public Reviews Endpoint (Storefront) ──
@api_router.get("/reviews")
async def get_reviews(
    source: str = Query("auto", description="Provider mode: auto, google, customer, or community"),
    refresh: bool = Query(False, description="Bypass cache"),
):
    """
    Returns verified reviews for NALAYAK STUDIOS storefront.
    Returns ONLY approved customer reviews, verified Google reviews, and community dispatches.
    Pending and rejected submissions are strictly excluded.
    Cached with configurable TTL.
    """
    global _reviews_cache
    now = _time.time()
    effective_source = source.strip().lower() if source else "auto"
    if effective_source not in ("auto", "google", "customer", "community"):
        effective_source = "auto"

    ttl = max(60, REVIEWS_CACHE_TTL_SECONDS)

    if (
        not refresh
        and effective_source in ("auto", "google")
        and _reviews_cache["data"] is not None
        and (now - _reviews_cache["timestamp"]) < ttl
    ):
        cached_payload = dict(_reviews_cache["data"])
        cached_payload["cached"] = True
        return cached_payload

    from catalog_db import catalog_store

    # 1. Fetch all approved reviews from catalog_store
    approved_reviews = catalog_store.list_reviews(status="approved")

    # 2. Check Google Places configuration
    is_google_configured = bool(GOOGLE_PLACES_API_KEY and GOOGLE_PLACE_ID)
    google_reviews = []
    google_meta = {}

    if is_google_configured and effective_source in ("auto", "google"):
        places_data = await fetch_google_places_reviews(GOOGLE_PLACE_ID, GOOGLE_PLACES_API_KEY)
        if places_data:
            google_reviews = normalize_google_places_response(places_data)
            if google_reviews:
                # Upsert into store without duplicates
                catalog_store.upsert_google_reviews(google_reviews)
                google_meta = {
                    "place_name": (places_data.get("displayName") or {}).get("text") or "NALAYAK STUDIOS",
                    "rating": float(places_data.get("rating")) if places_data.get("rating") is not None else None,
                    "user_ratings_total": int(places_data.get("userRatingCount")) if places_data.get("userRatingCount") is not None else None,
                    "google_maps_url": places_data.get("googleMapsUri") or f"https://www.google.com/maps/place/?q=place_id:{GOOGLE_PLACE_ID}",
                }

    # If Google mode specifically requested
    if effective_source == "google":
        google_items = google_reviews
        payload = {
            "source_mode": "google",
            "is_live_google": is_google_configured and bool(google_items),
            "google_configured": is_google_configured,
            "attribution": "Powered by Google",
            "disclaimer": "GOOGLE VERIFIED CUSTOMER REVIEWS",
            "rating": google_meta.get("rating"),
            "user_ratings_total": google_meta.get("user_ratings_total"),
            "google_maps_url": google_meta.get("google_maps_url"),
            "reviews": google_items,
            "cached": False,
        }
        return payload

    # Auto or Community mode: include only live Google results and approved customer dispatches.
    combined_reviews = [
        review for review in approved_reviews
        if review.get("source") != "google"
        and (effective_source != "customer" or review.get("source") == "customer")
    ]
    if effective_source == "auto" and google_reviews:
        combined_reviews.extend(google_reviews)

    # Safe sanitization: do not leak customer emails or internal IP info
    sanitized_reviews = []
    for r in combined_reviews:
        doc = dict(r)
        doc.pop("email", None)
        doc.pop("ip_hash", None)
        doc.pop("moderated_by", None)
        doc.pop("moderation_notes", None)
        sanitized_reviews.append(doc)

    is_live_google = is_google_configured and bool(google_meta.get("rating"))

    payload = {
        "source_mode": "google" if is_live_google else "community",
        "is_live_google": is_live_google,
        "google_configured": is_google_configured,
        "attribution": "Powered by Google" if is_live_google else "NALAYAK Community Dispatch Archive",
        "disclaimer": "GOOGLE VERIFIED CUSTOMER REVIEWS" if is_live_google else "VERIFIED CUSTOMER & ATELIER DISPATCHES",
        "place_name": google_meta.get("place_name") or "NALAYAK STUDIOS",
        "google_maps_url": google_meta.get("google_maps_url"),
        "rating": google_meta.get("rating"),
        "user_ratings_total": google_meta.get("user_ratings_total"),
        "reviews": sanitized_reviews,
        "cached": False,
    }

    _reviews_cache["data"] = payload
    _reviews_cache["timestamp"] = now
    return payload


# ── Admin Review Moderation Endpoints ──
@api_router.get("/admin/reviews")
async def get_admin_reviews(
    status: Optional[str] = Query("all", description="Filter by status: all, pending, approved, rejected"),
    source: Optional[str] = Query("all", description="Filter by source: all, customer, google, community"),
    admin_auth: dict = Depends(admin_guard),
):
    """
    Admin-only review inspection.
    Returns all reviews with full moderation details and status counts.
    """
    from catalog_db import catalog_store
    all_reviews = catalog_store.list_reviews(status="all", source="all", include_demo=True)
    filtered = catalog_store.list_reviews(status=status, source=source, include_demo=True)

    pending_count = sum(1 for r in all_reviews if r.get("status") == "pending")
    approved_count = sum(1 for r in all_reviews if r.get("status") == "approved")
    rejected_count = sum(1 for r in all_reviews if r.get("status") == "rejected")
    customer_count = sum(1 for r in all_reviews if r.get("source") == "customer")
    google_count = sum(1 for r in all_reviews if r.get("source") == "google")

    return {
        "reviews": filtered,
        "counts": {
            "total": len(all_reviews),
            "pending": pending_count,
            "approved": approved_count,
            "rejected": rejected_count,
            "customer": customer_count,
            "google": google_count,
        },
        "google_configured": bool(GOOGLE_PLACES_API_KEY and GOOGLE_PLACE_ID),
        "place_id": GOOGLE_PLACE_ID or None,
    }


@api_router.get("/admin/newsletter/subscribers")
async def get_newsletter_subscribers(admin_auth: dict = Depends(admin_guard)):
    from catalog_db import catalog_store

    subscribers = catalog_store.list_newsletter_subscribers()
    return {"subscribers": subscribers, "total": len(subscribers)}


@api_router.post("/admin/reviews/{review_id}/approve")
async def approve_review(
    review_id: str,
    verified: Optional[bool] = Query(None, description="Override verified buyer status"),
    admin_auth: dict = Depends(admin_guard),
):
    """
    Approve a pending review, making it live on the public storefront.
    """
    global _reviews_cache
    from catalog_db import catalog_store

    admin_identity = admin_auth.get("admin_identity", "admin")
    updated = catalog_store.moderate_review(
        review_id=review_id,
        status="approved",
        admin_identity=admin_identity,
        verified=verified,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Review not found")

    # Invalidate public cache
    _reviews_cache["data"] = None
    _reviews_cache["timestamp"] = 0.0

    # Sync to MongoDB db.reviews if available
    try:
        if getattr(db, "_db", None) is not None:
            await db.reviews.update_one(
                {"id": review_id},
                {"$set": updated},
                upsert=True
            )
    except Exception as e:
        logger.warning("MongoDB review approve sync: %s", e)

    return {"success": True, "review": updated}


@api_router.post("/admin/reviews/{review_id}/reject")
async def reject_review(
    review_id: str,
    notes: Optional[str] = Query(None),
    admin_auth: dict = Depends(admin_guard),
):
    """
    Reject a review, preventing it from appearing on the public storefront.
    """
    global _reviews_cache
    from catalog_db import catalog_store

    admin_identity = admin_auth.get("admin_identity", "admin")
    updated = catalog_store.moderate_review(
        review_id=review_id,
        status="rejected",
        admin_identity=admin_identity,
        notes=notes,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Review not found")

    _reviews_cache["data"] = None
    _reviews_cache["timestamp"] = 0.0

    try:
        if getattr(db, "_db", None) is not None:
            await db.reviews.update_one(
                {"id": review_id},
                {"$set": updated},
                upsert=True
            )
    except Exception as e:
        logger.warning("MongoDB review reject sync: %s", e)

    return {"success": True, "review": updated}


@api_router.patch("/admin/reviews/{review_id}")
async def patch_review(
    review_id: str,
    input: ReviewModerateInput,
    admin_auth: dict = Depends(admin_guard),
):
    """
    Update review properties, moderation notes, or verified buyer status.
    """
    global _reviews_cache
    from catalog_db import catalog_store

    admin_identity = admin_auth.get("admin_identity", "admin")
    review = catalog_store.get_review(review_id)
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")

    status = input.status or review.get("status", "pending")
    updated = catalog_store.moderate_review(
        review_id=review_id,
        status=status,
        admin_identity=admin_identity,
        verified=input.is_verified_buyer,
        notes=input.notes,
    )

    if input.highlight:
        updated["highlight"] = input.highlight.strip().upper()
    if input.quote:
        updated["quote"] = input.quote.strip()
    if input.piece:
        updated["piece"] = input.piece.strip()
    if input.variant:
        updated["variant"] = input.variant.strip()
    if input.category:
        updated["category"] = input.category.strip().lower()

    catalog_store.save()
    _reviews_cache["data"] = None
    _reviews_cache["timestamp"] = 0.0

    try:
        if getattr(db, "_db", None) is not None:
            await db.reviews.update_one(
                {"id": review_id},
                {"$set": updated},
                upsert=True
            )
    except Exception as e:
        logger.warning("MongoDB review patch sync: %s", e)

    return {"success": True, "review": updated}


@api_router.delete("/admin/reviews/{review_id}")
async def delete_review(
    review_id: str,
    admin_auth: dict = Depends(admin_guard),
):
    """
    Permanently delete a review (spam removal).
    """
    global _reviews_cache
    from catalog_db import catalog_store

    admin_identity = admin_auth.get("admin_identity", "admin")
    deleted = catalog_store.delete_review(review_id, admin_identity=admin_identity)
    if not deleted:
        raise HTTPException(status_code=404, detail="Review not found")

    _reviews_cache["data"] = None
    _reviews_cache["timestamp"] = 0.0

    try:
        if getattr(db, "_db", None) is not None:
            await db.reviews.delete_one({"id": review_id})
    except Exception as e:
        logger.warning("MongoDB review delete sync: %s", e)

    return {"success": True, "deleted": True, "id": review_id}


@api_router.post("/admin/reviews/google-sync")
async def sync_google_reviews(
    admin_auth: dict = Depends(admin_guard),
):
    """
    Trigger manual or automated synchronization of Google Business Profile / Google Places reviews.
    If Google credentials are not configured, returns clear setup status without errors or fake data.
    """
    global _reviews_cache
    if not GOOGLE_PLACES_API_KEY or not GOOGLE_PLACE_ID:
        return {
            "status": "not_configured",
            "configured": False,
            "message": "Google Places API credentials (GOOGLE_PLACES_API_KEY, GOOGLE_PLACE_ID) are not configured in backend/.env. The review pipeline is ready to automatically import reviews as soon as credentials are provided.",
            "setup_guide": {
                "step_1": "Create or claim your NALAYAK STUDIOS Google Business Profile at https://business.google.com",
                "step_2": "Look up your Place ID using the Google Place ID Finder (https://developers.google.com/maps/documentation/places/web-service/place-id)",
                "step_3": "In Google Cloud Console, enable 'Places API (New)'",
                "step_4": "Generate an API Key restricted to Places API (New)",
                "step_5": "Set GOOGLE_PLACES_API_KEY and GOOGLE_PLACE_ID in backend/.env and restart server"
            },
            "imported_count": 0,
        }

    from catalog_db import catalog_store

    places_data = await fetch_google_places_reviews(GOOGLE_PLACE_ID, GOOGLE_PLACES_API_KEY)
    if not places_data:
        raise HTTPException(status_code=502, detail="Failed to retrieve reviews from Google Places API (New).")

    normalized = normalize_google_places_response(places_data)
    count = catalog_store.upsert_google_reviews(normalized)

    # Invalidate cache
    _reviews_cache["data"] = None
    _reviews_cache["timestamp"] = 0.0

    return {
        "status": "synced",
        "configured": True,
        "imported_count": count,
        "total_fetched": len(normalized),
        "rating": places_data.get("rating"),
        "user_ratings_total": places_data.get("userRatingCount"),
    }


@api_router.post("/reviews/purge-cache")
async def purge_reviews_cache(
    admin_auth: dict = Depends(admin_guard),
):
    """
    Purge cached reviews for immediate storefront refresh.
    Protected by admin authorization.
    """
    global _reviews_cache
    _reviews_cache["data"] = None
    _reviews_cache["timestamp"] = 0.0
    return {"purged": True}



IRL_MAX_IMAGE_BYTES = 8 * 1024 * 1024
IRL_CONSENT_VERSION = "irl-consent-v1"


async def _get_delivered_order_for_irl(order_id: str, token: str):
    if not order_id or len(order_id) > 100 or not token or len(token) > 256:
        raise HTTPException(status_code=404, detail="order_not_found")

    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            response = await client_http.get(
                f"{base_url}/orders",
                params={
                    "select": "order_id,status",
                    "order_id": f"eq.{order_id}",
                    "tracking_token_hash": f"eq.{token_hash}",
                    "limit": "1",
                },
                headers=headers,
            )

        if response.status_code >= 400:
            logger.error(
                "IRL order verification failed: %s %s",
                response.status_code,
                response.text,
            )
            raise HTTPException(status_code=502, detail="order_verification_failed")

        orders = response.json()
        if not isinstance(orders, list) or not orders:
            raise HTTPException(status_code=404, detail="order_not_found")

        order = orders[0]
        if (order.get("status") or "").lower() != "delivered":
            raise HTTPException(status_code=409, detail="order_not_delivered")
        return order

    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("IRL order verification request failed: %s", exc)
        raise HTTPException(status_code=502, detail="order_verification_failed")


def _validate_irl_image(data: bytes, content_type: str):
    mime = (content_type or "").split(";", 1)[0].strip().lower()
    signatures = {
        "image/jpeg": (b"\xff\xd8\xff", "jpg"),
        "image/png": (b"\x89PNG\r\n\x1a\n", "png"),
        "image/gif": (b"GIF87a", "gif"),
    }

    if mime == "image/webp":
        if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
            return "webp", mime
    elif mime in signatures:
        signature, extension = signatures[mime]
        if data.startswith(signature):
            return extension, mime

    raise HTTPException(status_code=400, detail="invalid_image")


@api_router.post("/irl/upload")
async def irl_upload(
    file: UploadFile = File(...),
    order_id: str = Form(...),
    token: str = Form(...),
    consent: bool = Form(False),
):
    if not consent:
        raise HTTPException(status_code=400, detail="consent_required")

    await _get_delivered_order_for_irl(order_id, token)

    data = await file.read(IRL_MAX_IMAGE_BYTES + 1)
    if len(data) > IRL_MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="file_too_large")

    ext, content_type = _validate_irl_image(data, file.content_type or "")
    storage_path = f"nalayak/{_uuid.uuid4()}.{ext}"
    storage_url = supabase_storage_url(f"object/irl/{storage_path}")

    try:
        async with _httpx.AsyncClient(timeout=120) as client_http:
            upload_resp = await client_http.post(
                storage_url,
                headers=supabase_storage_headers(content_type),
                content=data,
            )

        if upload_resp.status_code >= 400:
            logger.error(
                "Supabase IRL storage upload failed: %s %s",
                upload_resp.status_code,
                upload_resp.text,
            )
            raise HTTPException(status_code=502, detail="Failed to upload IRL image")

    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Supabase IRL storage upload failed: %s", exc)
        raise HTTPException(status_code=502, detail="Failed to upload IRL image")

    file_id = str(_uuid.uuid4())
    doc = {
        "id": file_id,
        "user_id": None,
        "order_id": order_id,
        "storage_path": storage_path,
        "original_filename": file.filename,
        "content_type": content_type,
        "status": "pending",
        "is_deleted": False,
        "consent_granted_at": datetime.now(timezone.utc).isoformat(),
        "consent_version": IRL_CONSENT_VERSION,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    headers = {
        **supabase_rest_headers(),
        "Prefer": "return=representation",
    }
    base_url = supabase_rest_url()

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            response = await client_http.post(
                f"{base_url}/irl_uploads",
                headers=headers,
                json=doc,
            )

        if response.status_code >= 400:
            logger.error(
                "Supabase IRL database insert failed: %s %s",
                response.status_code,
                response.text,
            )
            try:
                async with _httpx.AsyncClient(timeout=30) as client_http:
                    cleanup_resp = await client_http.delete(
                        storage_url,
                        headers=supabase_storage_headers(),
                    )
                if cleanup_resp.status_code >= 400:
                    logger.error(
                        "Could not clean up unrecorded IRL image: %s %s",
                        cleanup_resp.status_code,
                        cleanup_resp.text,
                    )
            except Exception as cleanup_error:
                logger.exception(
                    "Could not clean up unrecorded IRL image: %s",
                    cleanup_error,
                )
            raise HTTPException(status_code=502, detail="Failed to save IRL upload")

    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Supabase IRL database insert failed: %s", exc)
        raise HTTPException(status_code=502, detail="Failed to save IRL upload")

    return {"id": file_id, "status": "pending"}


def _catalog_irl_response(item: dict):
    return {
        **item,
        "id": f"catalog:{item.get('id', '')}",
        "source": "editorial",
    }


@api_router.get("/irl/approved")
async def irl_approved():
    from catalog_db import catalog_store

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            response = await client_http.get(
                f"{base_url}/irl_uploads",
                params={
                    "select": "id,created_at",
                    "status": "eq.approved",
                    "is_deleted": "eq.false",
                    "order": "created_at.desc",
                    "limit": "12",
                },
                headers=headers,
            )

        if response.status_code >= 400:
            logger.error(
                "Supabase approved IRL lookup failed: %s %s",
                response.status_code,
                response.text,
            )
            raise HTTPException(
                status_code=502,
                detail="Failed to fetch approved IRL uploads",
            )

        uploaded_items = [
            {
                "id": str(item["id"]),
                "created_at": item.get("created_at"),
                "status": "approved",
                "source": "customer",
            }
            for item in response.json()
        ]
        editorial_items = [
            {
                "id": item["id"],
                "image_url": item.get("image_url"),
                "created_at": item.get("created_at"),
            }
            for item in (
                _catalog_irl_response(item)
                for item in catalog_store.list_irl(status="approved")
            )
        ]
        items = sorted(
            [*uploaded_items, *editorial_items],
            key=lambda item: item.get("created_at") or "",
            reverse=True,
        )
        return {"items": items[:12]}

    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Supabase approved IRL request failed: %s", exc)
        raise HTTPException(
            status_code=502,
            detail="Failed to fetch approved IRL uploads",
        )


@api_router.get("/irl/mine")
async def irl_mine(email: str = ""):
    if not _re.match(
        r"^[^@\s]+@[^@\s]+\.[^@\s]+$",
        email or "",
    ):
        return {"items": []}

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            orders_resp = await client_http.get(
                f"{base_url}/orders",
                params={
                    "select": "order_id",
                    "email": f"eq.{email}",
                    "limit": "100",
                },
                headers=headers,
            )

        if orders_resp.status_code >= 400:
            logger.error(
                "Supabase customer orders lookup failed: "
                f"{orders_resp.status_code} {orders_resp.text}"
            )
            raise HTTPException(
                status_code=502,
                detail="Failed to fetch customer orders",
            )

        orders = orders_resp.json()
        ids = [
            o.get("order_id")
            for o in orders
            if o.get("order_id")
        ]

        if not ids:
            return {"items": []}

        # PostgREST `in` filter.
        order_filter = "(" + ",".join(
            str(i).replace(",", "") for i in ids
        ) + ")"

        async with _httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.get(
                f"{base_url}/irl_uploads",
                params={
                    "select": "id,order_id,created_at",
                    "order_id": f"in.{order_filter}",
                    "status": "eq.approved",
                    "is_deleted": "eq.false",
                    "order": "created_at.desc",
                    "limit": "50",
                },
                headers=headers,
            )

        if resp.status_code >= 400:
            logger.error(
                "Supabase customer IRL lookup failed: "
                f"{resp.status_code} {resp.text}"
            )
            raise HTTPException(
                status_code=502,
                detail="Failed to fetch customer IRL uploads",
            )

        return {
            "items": resp.json()
        }

    except HTTPException:
        raise

    except Exception as e:
        logger.error(
            f"Supabase customer IRL request failed: {e}"
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to fetch customer IRL uploads",
        )


@api_router.get("/irl/file/{file_id}")
async def irl_file(file_id: str):
    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.get(
                f"{base_url}/irl_uploads",
                params={
                    "select": "id,storage_path,content_type",
                    "id": f"eq.{file_id}",
                    "status": "eq.approved",
                    "is_deleted": "eq.false",
                    "limit": "1",
                },
                headers=headers,
            )

        if resp.status_code >= 400:
            raise HTTPException(
                status_code=502,
                detail="Failed to fetch IRL upload",
            )

        records = resp.json()

        if not records:
            raise HTTPException(
                status_code=404,
                detail="not_found",
            )

        record = records[0]

        storage_path = record.get("storage_path")

        if not storage_path:
            raise HTTPException(
                status_code=404,
                detail="not_found",
            )

        async with _httpx.AsyncClient(timeout=60) as client_http:
            image_resp = await client_http.get(
                supabase_storage_url(
                    f"object/irl/{storage_path}"
                ),
                headers=supabase_storage_headers(),
            )

        if image_resp.status_code >= 400:
            logger.error(
                "Supabase IRL image fetch failed: "
                f"{image_resp.status_code} {image_resp.text}"
            )
            raise HTTPException(
                status_code=404,
                detail="not_found",
            )

        return Response(
            content=image_resp.content,
            media_type=record.get(
                "content_type",
                image_resp.headers.get(
                    "Content-Type",
                    "application/octet-stream",
                ),
            ),
        )

    except HTTPException:
        raise

    except Exception as e:
        logger.error(
            f"Supabase IRL file request failed: {e}"
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to fetch IRL file",
        )


@api_router.get("/admin/irl")
async def admin_irl(
    admin: Dict[str, Any] = Depends(admin_guard),
):
    from catalog_db import catalog_store

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.get(
                f"{base_url}/irl_uploads",
                params={
                    "select": (
                        "id,order_id,original_filename,status,created_at,"
                        "consent_granted_at"
                    ),
                    "is_deleted": "eq.false",
                    "order": "created_at.desc",
                    "limit": "100",
                },
                headers=headers,
            )

        if resp.status_code >= 400:
            logger.error(
                "Supabase admin IRL lookup failed: "
                f"{resp.status_code} {resp.text}"
            )
            raise HTTPException(
                status_code=502,
                detail="Failed to fetch IRL uploads",
            )

        uploaded_items = [
            {
                "id": str(item["id"]),
                "order_id": item.get("order_id"),
                "name": "COMMUNITY SUBMISSION",
                "handle": "",
                "city": "",
                "caption": "Customer-submitted fit photo",
                "status": item.get("status", "pending"),
                "created_at": item.get("created_at"),
                "source": "customer",
                "original_filename": item.get("original_filename"),
            }
            for item in resp.json()
        ]
        editorial_items = [
            _catalog_irl_response(item)
            for item in catalog_store.list_irl()
        ]
        items = sorted(
            [*uploaded_items, *editorial_items],
            key=lambda item: item.get("created_at") or "",
            reverse=True,
        )
        return {"items": items[:100]}

    except HTTPException:
        raise

    except Exception as e:
        logger.error(
            f"Supabase admin IRL request failed: {e}"
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to fetch IRL uploads",
        )


@api_router.post("/admin/irl/{file_id}/status")
async def admin_irl_status(
    file_id: str,
    input: OrderStatusInput,
    admin: Dict[str, Any] = Depends(admin_guard),
):
    if input.status not in (
        "approved",
        "rejected",
        "pending",
    ):
        raise HTTPException(
            status_code=400,
            detail="invalid_status",
        )

    from catalog_db import catalog_store

    if file_id.startswith("catalog:"):
        item = catalog_store.update_irl_status(
            file_id=file_id.removeprefix("catalog:"),
            status=input.status,
            admin_identity=admin.get("admin_identity", "admin"),
        )
        if not item:
            raise HTTPException(status_code=404, detail="not_found")
        return {"id": file_id, "status": item["status"]}

    headers = {
        **supabase_rest_headers(),
        "Prefer": "return=representation",
    }

    base_url = supabase_rest_url()

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.patch(
                f"{base_url}/irl_uploads",
                params={
                    "id": f"eq.{file_id}",
                    "is_deleted": "eq.false",
                },
                headers=headers,
                json={
                    "status": input.status,
                },
            )

        if resp.status_code >= 400:
            logger.error(
                "Supabase IRL status update failed: "
                f"{resp.status_code} {resp.text}"
            )
            raise HTTPException(
                status_code=502,
                detail="Failed to update IRL status",
            )

        updated = resp.json()

        if not updated:
            raise HTTPException(
                status_code=404,
                detail="not_found",
            )

        return {
            "id": file_id,
            "status": input.status,
        }

    except HTTPException:
        raise

    except Exception as e:
        logger.error(
            f"Supabase IRL status request failed: {e}"
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to update IRL status",
        )


class IrlEntryInput(BaseModel):
    name: str = "NALAYAK COMMUNITY"
    handle: Optional[str] = "@nalayakstudios"
    city: Optional[str] = "Kolkata"
    image_url: str = Field(..., min_length=1, max_length=2048)
    caption: Optional[str] = "Nalayak AW26 Studio Fit."
    order_id: Optional[str] = None
    status: str = "approved"


@api_router.post("/admin/irl/create")
async def create_admin_irl(
    input: IrlEntryInput,
    admin: Dict[str, Any] = Depends(admin_guard),
):
    from catalog_db import catalog_store

    if input.status not in ("approved", "pending"):
        raise HTTPException(status_code=400, detail="invalid_status")
    if not input.image_url.strip():
        raise HTTPException(status_code=400, detail="image_url_required")

    item = catalog_store.create_irl_entry(
        data=input.model_dump(),
        admin_identity=admin.get("admin_identity", "admin"),
    )
    return {"status": "success", "item": _catalog_irl_response(item)}


@api_router.delete("/admin/irl/{file_id}")
async def delete_admin_irl(
    file_id: str,
    admin: Dict[str, Any] = Depends(admin_guard),
):
    from catalog_db import catalog_store

    if file_id.startswith("catalog:"):
        deleted = catalog_store.delete_irl_entry(
            file_id=file_id.removeprefix("catalog:"),
            admin_identity=admin.get("admin_identity", "admin"),
        )
        if not deleted:
            raise HTTPException(status_code=404, detail="not_found")
        return {"status": "success", "file_id": file_id}

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()
    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            record_resp = await client_http.get(
                f"{base_url}/irl_uploads",
                params={
                    "select": "id,storage_path",
                    "id": f"eq.{file_id}",
                    "is_deleted": "eq.false",
                    "limit": "1",
                },
                headers=headers,
            )
            if record_resp.status_code >= 400:
                logger.error(
                    "Supabase IRL delete lookup failed: %s %s",
                    record_resp.status_code,
                    record_resp.text,
                )
                raise HTTPException(status_code=502, detail="Failed to delete IRL upload")

            records = record_resp.json()
            if not records:
                raise HTTPException(status_code=404, detail="not_found")

            storage_path = records[0].get("storage_path")
            if storage_path:
                storage_resp = await client_http.delete(
                    supabase_storage_url(f"object/irl/{storage_path}"),
                    headers=supabase_storage_headers(),
                )
                if storage_resp.status_code >= 400 and storage_resp.status_code != 404:
                    logger.error(
                        "Supabase IRL image deletion failed: %s %s",
                        storage_resp.status_code,
                        storage_resp.text,
                    )
                    raise HTTPException(
                        status_code=502,
                        detail="Failed to delete IRL image",
                    )

            update_resp = await client_http.patch(
                f"{base_url}/irl_uploads",
                params={
                    "id": f"eq.{file_id}",
                    "is_deleted": "eq.false",
                },
                headers={
                    **headers,
                    "Prefer": "return=representation",
                },
                json={"is_deleted": True},
            )

        if update_resp.status_code >= 400:
            logger.error(
                "Supabase IRL deletion status update failed: %s %s",
                update_resp.status_code,
                update_resp.text,
            )
            raise HTTPException(status_code=502, detail="Failed to delete IRL upload")
        if not update_resp.json():
            raise HTTPException(status_code=404, detail="not_found")
        return {"status": "success", "file_id": file_id}

    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Supabase IRL delete request failed: %s", exc)
        raise HTTPException(status_code=502, detail="Failed to delete IRL upload")


@api_router.get("/admin/irl-file/{file_id}")
async def admin_irl_file(
    file_id: str,
    admin: Dict[str, Any] = Depends(admin_guard),
):
    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.get(
                f"{base_url}/irl_uploads",
                params={
                    "select": "id,storage_path,content_type",
                    "id": f"eq.{file_id}",
                    "is_deleted": "eq.false",
                    "limit": "1",
                },
                headers=headers,
            )

        if resp.status_code >= 400:
            raise HTTPException(
                status_code=502,
                detail="Failed to fetch IRL upload",
            )

        records = resp.json()

        if not records:
            raise HTTPException(
                status_code=404,
                detail="not_found",
            )

        record = records[0]

        storage_path = record.get("storage_path")

        if not storage_path:
            raise HTTPException(
                status_code=404,
                detail="not_found",
            )

        async with _httpx.AsyncClient(timeout=60) as client_http:
            image_resp = await client_http.get(
                supabase_storage_url(
                    f"object/irl/{storage_path}"
                ),
                headers=supabase_storage_headers(),
            )

        if image_resp.status_code >= 400:
            raise HTTPException(
                status_code=404,
                detail="not_found",
            )

        return Response(
            content=image_resp.content,
            media_type=record.get(
                "content_type",
                image_resp.headers.get(
                    "Content-Type",
                    "application/octet-stream",
                ),
            ),
        )

    except HTTPException:
        raise

    except Exception as e:
        logger.error(
            f"Supabase admin IRL file request failed: {e}"
        )
        raise HTTPException(
            status_code=502,
            detail="Failed to fetch IRL file",
        )

# Cashfree membership checkout.

CLUB_PLANS = {
    "club-yearly": {
        "amount": 999,
        "description": "NALAYAK CLUB — Lifetime Membership",
    },
    "founding-500": {
        "amount": 299,
        "description": "NALAYAK CLUB — Founding 500 Membership",
    },
}


CLUB_ORDER_PREFIX = "NLC-"


def _prepare_cashfree_credentials_for_environment():
    environment = os.getenv("CASHFREE_ENV", "production").strip().lower()
    if environment != "sandbox":
        return

    sandbox_id = os.getenv("CASHFREE_SANDBOX_CLIENT_ID", "").strip()
    sandbox_secret = os.getenv("CASHFREE_SANDBOX_CLIENT_SECRET", "").strip()
    production_id = os.getenv("CASHFREE_CLIENT_ID", "").strip()
    production_secret = os.getenv("CASHFREE_CLIENT_SECRET", "").strip()

    if not sandbox_id and production_id:
        os.environ["CASHFREE_SANDBOX_CLIENT_ID"] = production_id
    if not sandbox_secret and production_secret:
        os.environ["CASHFREE_SANDBOX_CLIENT_SECRET"] = production_secret


def _cashfree_credentials_configured():
    _prepare_cashfree_credentials_for_environment()
    environment = os.getenv("CASHFREE_ENV", "production").strip().lower()
    prefix = "CASHFREE_SANDBOX_" if environment == "sandbox" else "CASHFREE_"
    return bool(
        os.environ.get(f"{prefix}CLIENT_ID", "").strip()
        and os.environ.get(f"{prefix}CLIENT_SECRET", "").strip()
    )


async def _get_founding_membership_status():
    async with _httpx.AsyncClient(timeout=30) as client_http:
        response = await client_http.post(
            f"{supabase_rest_url()}/rpc/get_founding_membership_status",
            headers=supabase_rest_headers(),
            json={},
        )

    if response.status_code >= 400:
        logger.error(
            "Founding membership status lookup failed: %s %s",
            response.status_code,
            response.text,
        )
        raise HTTPException(
            status_code=503,
            detail="founding_membership_status_unavailable",
        )

    try:
        status = response.json()
    except Exception as error:
        logger.error("Founding membership status RPC returned invalid JSON")
        raise HTTPException(
            status_code=502,
            detail="founding_membership_status_invalid",
        ) from error

    if not isinstance(status, dict):
        raise HTTPException(
            status_code=502,
            detail="founding_membership_status_invalid",
        )

    claimed = status.get("claimed")
    limit = status.get("limit")
    if (
        not isinstance(claimed, int)
        or isinstance(claimed, bool)
        or not isinstance(limit, int)
        or isinstance(limit, bool)
        or limit != 500
        or claimed < 0
        or claimed > limit
    ):
        raise HTTPException(
            status_code=502,
            detail="founding_membership_status_invalid",
        )

    return {
        "claimed": claimed,
        "limit": limit,
        "available": claimed < limit,
    }


@api_router.get("/club/founding-status")
async def get_founding_membership_status():
    return await _get_founding_membership_status()


async def _ensure_active_club_checkout_index():
    try:
        await db.membership_orders.create_index(
            "_active_member_id",
            unique=True,
            partialFilterExpression={"_active_member_id": {"$exists": True}},
            name="membership_orders_one_active_checkout_per_member",
        )
    except PyMongoError as error:
        logger.error(
            "Could not ensure Club checkout uniqueness (%s)",
            type(error).__name__,
        )
        raise HTTPException(
            status_code=503,
            detail="membership_checkout_unavailable",
        ) from error


def _club_checkout_response(order, plan):
    return {
        "orderId": order["order_id"],
        "paymentSessionId": order["payment_session_id"],
        "paymentEnvironment": os.getenv(
            "CASHFREE_ENV", "production"
        ).strip().lower(),
        "amount": plan["amount"],
        "currency": "INR",
        "description": plan["description"],
    }


async def _club_get_member(member_id: str):
    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    async with _httpx.AsyncClient(timeout=30) as client_http:
        response = await client_http.get(
            f"{base_url}/members",
            params={
                "select": (
                    "id,name,email,phone,membership_type,is_founding_member,"
                    "joined_at,club_payment_order_id"
                ),
                "id": f"eq.{member_id}",
                "limit": "1",
            },
            headers=headers,
        )

    if response.status_code >= 400:
        logger.error(
            "Club member lookup failed: %s %s",
            response.status_code,
            response.text,
        )
        raise HTTPException(status_code=502, detail="member_lookup_failed")

    members = response.json() or []
    if not members:
        raise HTTPException(status_code=401, detail="member_not_found")

    return members[0]


async def _notify_club_activation(
    order_id: str,
    member_id: str,
    plan: Dict[str, Any],
    payment_id: str,
) -> None:
    try:
        member = await _club_get_member(member_id)
        await _notify_order_event(
            {
                "order_id": order_id,
                "name": member.get("name"),
                "email": member.get("email"),
                "total": plan.get("amount"),
                "membership_description": plan.get("description"),
                "payment_status": "PAID",
                "cashfree_payment_id": payment_id,
                "shipping_status": "not_applicable",
            },
            "club_activated",
            reference=payment_id,
        )
    except Exception as error:
        logger.error(
            "Club activation email notification failed for order=%s error=%s",
            order_id,
            type(error).__name__,
        )


class CreateOrderInput(BaseModel):
    plan: str


@api_router.post("/club/cashfree/create-order")
async def create_cashfree_club_order(
    input: CreateOrderInput,
    nalayak_session: str = Cookie(None),
):
    member_id = str(await get_authenticated_member_id(nalayak_session))

    plan = CLUB_PLANS.get(input.plan)
    if not plan:
        raise HTTPException(status_code=409, detail="plan_unavailable")

    member = await _club_get_member(member_id)
    if member.get("membership_type") not in (None, "", "free"):
        raise HTTPException(status_code=409, detail="membership_already_active")

    if not _cashfree_credentials_configured():
        raise HTTPException(status_code=503, detail="cashfree_not_configured")

    await _ensure_active_club_checkout_index()
    active_order = await db.membership_orders.find_one({
        "_active_member_id": member_id,
    })
    if active_order:
        if (
            active_order.get("status") == "created"
            and active_order.get("plan") == input.plan
            and active_order.get("payment_session_id")
        ):
            return _club_checkout_response(active_order, plan)
        raise HTTPException(
            status_code=409,
            detail="membership_payment_pending_reconciliation",
        )

    pending_order = await db.membership_orders.find_one({
        "member_id": member_id,
        "plan": input.plan,
        "status": {"$in": ["created", "processing", "activation_failed"]},
    })
    if pending_order:
        if (
            pending_order.get("status") == "created"
            and pending_order.get("payment_session_id")
        ):
            return _club_checkout_response(pending_order, plan)
        raise HTTPException(
            status_code=409,
            detail="membership_payment_pending_reconciliation",
        )

    if input.plan == "founding-500":
        founding_status = await _get_founding_membership_status()
        if not founding_status["available"]:
            raise HTTPException(status_code=409, detail="founding_membership_sold_out")

    email = str(member.get("email") or "").strip()
    phone = str(member.get("phone") or "").strip()
    if not email or not phone:
        raise HTTPException(status_code=409, detail="member_contact_details_required")

    order_id = f"{CLUB_ORDER_PREFIX}{uuid.uuid4().hex[:24].upper()}"
    return_url_base = SITE_URL.rstrip("/") or "https://nalayak.store"
    try:
        order = await cashfree_create_order(
            order_id,
            plan["amount"],
            {
                "id": member_id,
                "name": str(member.get("name") or "NALAYAK").strip(),
                "email": email,
                "phone": phone,
            },
            (
                f"{return_url_base}/club?cashfree_club_order_id={order_id}"
                f"&plan={input.plan}"
            ),
        )
    except CashfreeError as error:
        logger.error("Cashfree Club order creation failed: %s", error)
        raise HTTPException(status_code=502, detail="payment_order_creation_failed")

    payment_session_id = order.get("payment_session_id")
    if not isinstance(payment_session_id, str) or not payment_session_id:
        logger.error("Cashfree Club order response omitted payment session")
        raise HTTPException(status_code=502, detail="payment_session_missing")

    try:
        await db.membership_orders.insert_one({
            "order_id": order_id,
            "member_id": member_id,
            "_active_member_id": member_id,
            "plan": input.plan,
            "amount": plan["amount"],
            "currency": "INR",
            "status": "created",
            "provider": "Cashfree",
            "payment_session_id": payment_session_id,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
    except DuplicateKeyError:
        existing_order = await db.membership_orders.find_one({
            "_active_member_id": member_id,
        })
        if (
            existing_order
            and existing_order.get("status") == "created"
            and existing_order.get("plan") == input.plan
            and existing_order.get("payment_session_id")
        ):
            return _club_checkout_response(existing_order, plan)
        raise HTTPException(
            status_code=409,
            detail="membership_payment_pending_reconciliation",
        )
    except PyMongoError as error:
        logger.error(
            "Could not persist Cashfree Club payment order (%s)",
            type(error).__name__,
        )
        raise HTTPException(status_code=502, detail="payment_order_record_creation_failed")

    return _club_checkout_response({
        "order_id": order_id,
        "payment_session_id": payment_session_id,
    }, plan)


class VerifyClubPaymentInput(BaseModel):
    order_id: str = Field(..., min_length=1, max_length=64)


async def _sync_club_cashfree_order(
    order_id: str,
    member_id: Optional[str] = None,
):
    order_filter = {"order_id": order_id}
    if member_id is not None:
        order_filter["member_id"] = member_id
    order_record = await db.membership_orders.find_one(order_filter)
    if not order_record:
        raise HTTPException(status_code=404, detail="order_not_found")

    member_id = str(order_record.get("member_id") or "")
    plan_key = str(order_record.get("plan") or "")
    plan = CLUB_PLANS.get(plan_key)
    if not member_id or not plan:
        raise HTTPException(status_code=409, detail="invalid_membership_order")
    if (
        order_record.get("amount") != plan["amount"]
        or order_record.get("currency") != "INR"
    ):
        raise HTTPException(status_code=409, detail="order_amount_mismatch")
    if order_record.get("status") == "paid":
        await _notify_club_activation(
            order_id,
            member_id,
            plan,
            str(order_record.get("cashfree_payment_id") or ""),
        )
        return {"verified": True, "plan": plan_key}
    if order_record.get("status") not in (
        "created", "activation_failed", "processing",
    ):
        raise HTTPException(status_code=409, detail="order_not_payable")

    try:
        provider_order = await cashfree_get_order(order_id)
    except CashfreeError as error:
        logger.error("Cashfree Club payment verification failed: %s", error)
        raise HTTPException(status_code=502, detail="payment_verification_failed")

    if provider_order.get("order_id") != order_id:
        raise HTTPException(status_code=502, detail="payment_verification_failed")

    try:
        payments = await cashfree_get_payments(order_id)
    except CashfreeError as error:
        logger.error("Cashfree Club payment attempt lookup failed: %s", error)
        raise HTTPException(status_code=502, detail="payment_verification_failed")

    payment_records = (
        [payment for payment in payments if isinstance(payment, dict)]
        if isinstance(payments, list)
        else []
    )
    latest_payment = max(
        payment_records,
        key=lambda payment: (
            payment.get("payment_completion_time")
            or payment.get("payment_time")
            or payment.get("payment_initiated_time")
            or ""
        ),
        default={},
    )
    provider_status = str(provider_order.get("order_status") or "").upper()
    attempt_status = str(latest_payment.get("payment_status") or "").upper()

    if provider_status != "PAID":
        terminal_order_status = {
            "FAILED": ("failed", "FAILED"),
            "CANCELLED": ("cancelled", "CANCELLED"),
            "EXPIRED": ("cancelled", "CANCELLED"),
            "TERMINATED": ("cancelled", "CANCELLED"),
        }.get(provider_status)
        if terminal_order_status:
            status, payment_status = terminal_order_status
            await db.membership_orders.update_one(
                {
                    "order_id": order_id,
                    "member_id": member_id,
                    "status": "created",
                },
                {
                    "$set": {
                        "status": status,
                        "payment_status": payment_status,
                        "updated_at": datetime.now(timezone.utc).isoformat(),
                    },
                    "$unset": {"_active_member_id": ""},
                },
            )
        return {
            "verified": False,
            "payment_status": (
                terminal_order_status[1] if terminal_order_status else "PENDING"
            ),
            "payment_attempt_status": attempt_status or None,
        }

    if not cashfree_order_is_paid(provider_order, plan["amount"]):
        logger.error("Cashfree Club order amount mismatch for %s", order_id)
        await db.membership_orders.update_one(
            {
                "order_id": order_id,
                "member_id": member_id,
                "status": {"$in": ["created", "activation_failed"]},
            },
            {
                "$set": {
                    "status": "payment_review",
                    "payment_review_reason": "cashfree_order_amount_mismatch",
                    "payment_review_at": datetime.now(timezone.utc).isoformat(),
                }
            },
        )
        return {"verified": False, "payment_status": "REVIEW_REQUIRED"}

    successful_payment = max(
        (
            payment for payment in payment_records
            if str(payment.get("payment_status") or "").upper() == "SUCCESS"
        ),
        key=lambda payment: (
            payment.get("payment_completion_time")
            or payment.get("payment_time")
            or ""
        ),
        default={},
    )
    payment_id = str(successful_payment.get("cf_payment_id") or "")
    if not payment_id:
        logger.error("Cashfree Club order has no successful payment record: %s", order_id)
        await db.membership_orders.update_one(
            {
                "order_id": order_id,
                "member_id": member_id,
                "status": {"$in": ["created", "activation_failed"]},
            },
            {
                "$set": {
                    "status": "payment_review",
                    "payment_review_reason": "cashfree_success_payment_missing",
                    "payment_review_at": datetime.now(timezone.utc).isoformat(),
                }
            },
        )
        return {"verified": False, "payment_status": "REVIEW_REQUIRED"}

    now = datetime.now(timezone.utc).isoformat()

    # Claim the order so concurrent requests cannot activate it twice.
    # A processing order is not claimed again automatically: a crashed
    # request must be reconciled safely rather than raced by another one.
    claim = await db.membership_orders.update_one(
        {
            "order_id": order_id,
            "member_id": member_id,
            "status": {"$in": ["created", "activation_failed"]},
        },
        {
            "$set": {
                "status": "processing",
                "cashfree_payment_id": payment_id,
                "verified_at": now,
            }
        },
    )

    if claim.modified_count != 1:
        latest_order = await db.membership_orders.find_one({
            "order_id": order_id,
            "member_id": member_id,
        })

        if (
            latest_order
            and latest_order.get("status") == "paid"
        ):
            await _notify_club_activation(
                order_id,
                member_id,
                plan,
                payment_id,
            )
            return {"verified": True, "plan": plan_key}

        raise HTTPException(
            status_code=409,
            detail="order_processing_or_reconciliation_required",
        )

    try:
        member = await _club_get_member(member_id)
        current_type = member.get("membership_type")

        # Recover only when Supabase links membership to this exact order.
        if current_type == "club":
            is_founding_plan = plan_key == "founding-500"
            if (
                member.get("club_payment_order_id") == order_id
                and bool(member.get("is_founding_member")) is is_founding_plan
            ):
                final_update = await db.membership_orders.update_one(
                    {
                        "order_id": order_id,
                        "member_id": member_id,
                        "status": "processing",
                        "cashfree_payment_id": payment_id,
                    },
                    {
                        "$set": {
                            "status": "paid",
                            "activated_at": datetime.now(timezone.utc).isoformat(),
                        },
                        "$unset": {"_active_member_id": ""},
                    },
                )
                latest_order = await db.membership_orders.find_one({
                    "order_id": order_id,
                    "member_id": member_id,
                })
                if (
                    final_update.modified_count == 1
                    or (
                        latest_order
                        and latest_order.get("status") == "paid"
                    )
                ):
                    return {"verified": True, "plan": plan_key}
                raise RuntimeError("payment_record_reconciliation_failed")

            raise HTTPException(
                status_code=409,
                detail="membership_already_active_order_not_linked",
            )

        if current_type not in (None, "", "free"):
            raise HTTPException(
                status_code=409,
                detail="membership_already_active",
            )

        activation_rpc = (
            "activate_founding_membership"
            if plan_key == "founding-500"
            else "activate_lifetime_club_membership"
        )
        async with _httpx.AsyncClient(timeout=30) as client_http:
            activation_response = await client_http.post(
                f"{supabase_rest_url()}/rpc/{activation_rpc}",
                headers=supabase_rest_headers(),
                json={
                    "p_member_id": member_id,
                    "p_order_id": order_id,
                },
            )

        if activation_response.status_code >= 400:
            logger.error(
                "Club activation RPC failed: %s",
                activation_response.status_code,
            )
            raise RuntimeError("membership_activation_failed")

        try:
            activation_result = activation_response.json()
        except Exception as exc:
            raise RuntimeError("invalid_activation_rpc_response") from exc

        if not isinstance(activation_result, dict) or activation_result.get("activated") is not True:
            if (
                plan_key == "founding-500"
                and isinstance(activation_result, dict)
                and activation_result.get("reason") == "sold_out"
            ):
                await db.membership_orders.update_one(
                    {
                        "order_id": order_id,
                        "member_id": member_id,
                        "status": "processing",
                        "cashfree_payment_id": payment_id,
                    },
                    {
                        "$set": {
                            "status": "payment_review",
                            "payment_review_reason": "founding_500_sold_out",
                            "payment_review_at": datetime.now(timezone.utc).isoformat(),
                        },
                        "$unset": {"_active_member_id": ""},
                    },
                )
                raise HTTPException(
                    status_code=409,
                    detail="founding_membership_capacity_review",
                )
            logger.warning("Club activation RPC returned a non-activated result")
            raise HTTPException(
                status_code=409,
                detail="membership_activation_conflict",
            )

        final_update = await db.membership_orders.update_one(
            {
                "order_id": order_id,
                "member_id": member_id,
                "status": "processing",
                "cashfree_payment_id": payment_id,
            },
            {
                "$set": {
                    "status": "paid",
                    "activated_at": datetime.now(timezone.utc).isoformat(),
                },
                "$unset": {"_active_member_id": ""},
            },
        )

        if final_update.modified_count != 1:
            raise RuntimeError("payment_record_finalization_failed")

    except HTTPException:
        await db.membership_orders.update_one(
            {
                "order_id": order_id,
                "member_id": member_id,
                "status": "processing",
                "cashfree_payment_id": payment_id,
            },
            {
                "$set": {
                    "status": "activation_failed",
                    "last_activation_error_at": datetime.now(timezone.utc).isoformat(),
                }
            },
        )
        raise

    except Exception:
        logger.exception("Club activation failed after payment")
        await db.membership_orders.update_one(
            {
                "order_id": order_id,
                "member_id": member_id,
                "status": "processing",
                "cashfree_payment_id": payment_id,
            },
            {
                "$set": {
                    "status": "activation_failed",
                    "last_activation_error_at": datetime.now(timezone.utc).isoformat(),
                }
            },
        )
        raise HTTPException(
            status_code=502,
            detail="payment_verified_activation_pending",
        )

    return {"verified": True, "plan": plan_key}


@api_router.post("/club/verify-payment")
async def verify_cashfree_club_payment(
    input: VerifyClubPaymentInput,
    nalayak_session: str = Cookie(None),
):
    member_id = str(await get_authenticated_member_id(nalayak_session))
    return await _sync_club_cashfree_order(input.order_id, member_id)


async def _community_upload_private_photo(path: str, data: bytes, content_type: str):
    try:
        async with _httpx.AsyncClient(timeout=120) as client_http:
            response = await client_http.post(
                supabase_storage_url(f"object/irl/{path}"),
                headers=supabase_storage_headers(content_type),
                content=data,
            )
        if response.status_code >= 400:
            logger.error("Community photo upload failed status=%s", response.status_code)
            raise HTTPException(status_code=502, detail="community_photo_upload_failed")
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Community photo upload failed: %s", type(exc).__name__)
        raise HTTPException(status_code=502, detail="community_photo_upload_failed")


async def _community_fetch_private_photo(path: str):
    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            response = await client_http.get(
                supabase_storage_url(f"object/irl/{path}"),
                headers=supabase_storage_headers(),
            )
        if response.status_code == 404:
            raise HTTPException(status_code=404, detail="photo_not_found")
        if response.status_code >= 400:
            logger.error("Community photo fetch failed status=%s", response.status_code)
            raise HTTPException(status_code=502, detail="community_photo_unavailable")
        return response.content, response.headers.get("content-type")
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Community photo fetch failed: %s", type(exc).__name__)
        raise HTTPException(status_code=502, detail="community_photo_unavailable")


async def _community_delete_private_photo(path: str):
    try:
        async with _httpx.AsyncClient(timeout=30) as client_http:
            response = await client_http.delete(
                supabase_storage_url(f"object/irl/{path}"),
                headers=supabase_storage_headers(),
            )
        if response.status_code >= 400 and response.status_code != 404:
            logger.error("Community photo delete failed status=%s", response.status_code)
            raise HTTPException(status_code=502, detail="community_photo_cleanup_failed")
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Community photo delete failed: %s", type(exc).__name__)
        raise HTTPException(status_code=502, detail="community_photo_cleanup_failed")


async def _community_send_email_digest(member_id: str, notifications: list[dict]):
    headers = supabase_rest_headers()
    base_url = supabase_rest_url()
    async with _httpx.AsyncClient(timeout=30) as client_http:
        member_response = await client_http.get(
            f"{base_url}/members",
            params={
                "select": "email",
                "id": f"eq.{member_id}",
                "limit": "1",
            },
            headers=headers,
        )
    if member_response.status_code >= 400:
        logger.error("Community digest member lookup failed status=%s", member_response.status_code)
        raise HTTPException(status_code=502, detail="community_digest_unavailable")
    members = member_response.json() or []
    recipient = members[0].get("email") if members else None
    if not recipient:
        raise HTTPException(status_code=404, detail="community_email_not_found")

    entries = "".join(
        "<li style=\"margin:0 0 16px\">"
        f"<strong>{_escape(str(item.get('actor_name', 'The Wrong Crowd')))}</strong>: "
        f"{_escape(str(item.get('message', 'New community activity')))}"
        "</li>"
        for item in notifications
    )
    today = datetime.now(timezone.utc).date().isoformat()
    await send_email(
        to=recipient,
        subject="Your Wrong Crowd activity",
        html=(
            "<div style=\"font-family:Arial,sans-serif;color:#121212\">"
            "<h1>The Wrong Crowd</h1>"
            "<p>Here is your unread community activity.</p>"
            f"<ul>{entries}</ul>"
            "<p><a href=\"https://nalayak.store/community\">Open the community</a></p>"
            "</div>"
        ),
        safe_error_logging=True,
        idempotency_key=f"community-digest-{member_id}-{today}",
    )


from community_routes import create_community_router

api_router.include_router(
    create_community_router(
        db,
        get_authenticated_member_id,
        admin_guard,
        _community_upload_private_photo,
        _community_fetch_private_photo,
        _community_delete_private_photo,
        _community_send_email_digest,
    )
)

# Include the router in the main app

# Include the router in the main app
app.include_router(api_router)


# =========================================================
# CORS
# =========================================================

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:3008",
        "https://nlyk.vercel.app",
        "https://nalayak.store",
        "https://www.nalayak.store",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("startup")
async def startup_storage():
    try:
        await _asyncio.to_thread(init_storage)
        logger.info("Object storage initialized")
    except Exception as e:
        logger.error(f"Storage init failed: {e}")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
