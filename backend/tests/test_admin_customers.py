import asyncio
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from starlette.requests import Request
from starlette.responses import Response

import server
from catalog_db import catalog_store
import admin_catalog_routes
from admin_catalog_routes import (
    admin_customer_signup_stats,
    list_admin_accounts,
    list_admin_customers,
)


def _response(payload, status_code=200):
    response = MagicMock()
    response.status_code = status_code
    response.json.return_value = payload
    return response


def test_admin_customer_views_read_live_members_and_orders():
    async def run():
        members = [
            {
                "id": "member-1",
                "name": "New Customer",
                "email": "new@example.com",
                "phone": None,
                "membership_type": "free",
                "is_founding_member": False,
                "joined_at": "2026-12-01T10:00:00Z",
                "created_at": "2026-12-01T10:00:00Z",
                "status": "active",
            },
            {
                "id": "member-2",
                "name": "Returning Customer",
                "email": "returning@example.com",
                "phone": "+919876543210",
                "membership_type": "club",
                "is_founding_member": False,
                "joined_at": "2026-11-01T10:00:00Z",
                "created_at": "2026-11-01T10:00:00Z",
                "status": "active",
            },
        ]
        orders = [
            {
                "order_id": "NLO-1234",
                "user_id": "member-2",
                "email": "returning@example.com",
                "name": "Returning Customer",
                "phone": "+919876543210",
                "address": {"city": "Kolkata", "state": "West Bengal", "pincode": "700039"},
                "total": 1999,
                "created_at": "2026-12-10T10:00:00Z",
                "status": "placed",
                "items": [{"slug": "test-item"}],
            },
            {
                "order_id": "NLO-GUEST",
                "email": "guest@example.com",
                "name": "Guest Customer",
                "total": 799,
                "created_at": "2026-12-11T10:00:00Z",
                "status": "placed",
                "items": [],
            },
        ]
        fake_client = AsyncMock()
        fake_client.get.side_effect = [
            _response(members),
            _response(orders),
            _response(members),
        ]

        with (
            patch.object(server, "supabase_rest_headers", return_value={"Authorization": "Bearer test"}),
            patch.object(server, "supabase_rest_url", return_value="https://supabase.example.test/rest/v1"),
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            customer_result = await list_admin_customers(admin={"admin_identity": "test"})
            account_result = await list_admin_accounts(admin={"admin_identity": "test"})

        customers = {customer["email"]: customer for customer in customer_result["customers"]}
        assert customers["new@example.com"]["total_orders"] == 0
        assert customers["new@example.com"]["name"] == "New Customer"
        assert customers["returning@example.com"]["total_orders"] == 1
        assert customers["returning@example.com"]["total_spent"] == 1999
        assert customers["returning@example.com"]["city"] == "Kolkata"
        assert customers["returning@example.com"]["membership_tier"] == "CLUB MEMBER"
        assert customers["guest@example.com"]["membership_tier"] == "GUEST"

        accounts = {account["email"]: account for account in account_result["accounts"]}
        assert accounts["new@example.com"]["name"] == "New Customer"
        assert accounts["new@example.com"]["auth_provider"] == "Email OTP"
        assert accounts["new@example.com"]["status"] == "active"
        assert accounts["returning@example.com"]["auth_provider"] == "Email OTP"

    asyncio.run(run())


def test_admin_customer_endpoint_reports_supabase_read_failures():
    async def run():
        fake_client = AsyncMock()
        fake_client.get.return_value = _response({"message": "database unavailable"}, status_code=503)

        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://supabase.example.test/rest/v1"),
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            with pytest.raises(HTTPException) as exc:
                await list_admin_customers(admin={"admin_identity": "test"})

        assert exc.value.status_code == 502
        assert exc.value.detail == "customers_lookup_failed"

    asyncio.run(run())


def test_admin_signup_counts_use_ist_calendar_boundaries(monkeypatch):
    class CountResponse:
        status_code = 200

        def __init__(self, total):
            self.headers = {"content-range": f"0-0/{total}"}

    responses = [CountResponse(9), CountResponse(2), CountResponse(4)]
    calls = []

    async def get_count(url, params=None, headers=None):
        calls.append(params)
        return responses[len(calls) - 1]

    fake_client = AsyncMock()
    fake_client.get.side_effect = get_count
    fake_client.__aenter__.return_value = fake_client
    fixed_utc_now = datetime(2026, 12, 30, 0, 30, tzinfo=timezone.utc)
    monkeypatch.setattr(
        admin_catalog_routes,
        "datetime",
        SimpleNamespace(
            now=lambda tz: fixed_utc_now.astimezone(tz),
            combine=datetime.combine,
        ),
    )
    monkeypatch.setattr(
        admin_catalog_routes,
        "ZoneInfo",
        lambda _: timezone(timedelta(hours=5, minutes=30)),
    )

    async def run():
        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://supabase.example.test/rest/v1"),
            patch.object(server._httpx, "AsyncClient", return_value=fake_client),
        ):
            stats = await admin_customer_signup_stats(admin={"admin_identity": "test"})

        assert stats == {
            "total_customers": 9,
            "new_signups_today": 2,
            "new_signups_last_7_days": 4,
        }
        assert calls[0] == [("select", "id")]
        assert ("created_at", "gte.2026-12-29T18:30:00Z") in calls[1]
        assert ("created_at", "lt.2026-12-30T18:30:00Z") in calls[1]
        assert ("created_at", "gte.2026-12-23T18:30:00Z") in calls[2]

    asyncio.run(run())


def test_email_otp_signup_is_visible_in_admin_customer_and_account_views(monkeypatch):
    class OTPCollection:
        async def find_one_and_delete(self, query):
            assert query["_id"] == "new@example.com"
            assert query["code_hash"] == "test-digest"
            return {"_id": "new@example.com"}

    members = []
    signup_audit_entries = []

    async def get_from_supabase(url, params=None, **kwargs):
        if url.endswith("/members"):
            email_filter = (params or {}).get("email")
            if email_filter:
                email = email_filter.removeprefix("eq.")
                return _response([member for member in members if member.get("email") == email])
            return _response(members)
        if url.endswith("/orders"):
            return _response([])
        raise AssertionError(f"Unexpected Supabase GET: {url}")

    async def post_to_supabase(url, json=None, **kwargs):
        if url.endswith("/members"):
            member = {"id": "member-new", **json}
            members.append(member)
            return _response([member], status_code=201)
        if url.endswith("/member_sessions"):
            return _response([], status_code=201)
        raise AssertionError(f"Unexpected Supabase POST: {url}")

    async def patch_supabase(url, params=None, json=None, **kwargs):
        if url.endswith("/members"):
            member_id = (params or {}).get("id", "").removeprefix("eq.")
            member = next(member for member in members if member["id"] == member_id)
            member.update(json or {})
            return _response([member])
        raise AssertionError(f"Unexpected Supabase PATCH: {url}")

    async def run():
        fake_client = AsyncMock()
        fake_client.get.side_effect = get_from_supabase
        fake_client.post.side_effect = post_to_supabase
        fake_client.patch.side_effect = patch_supabase
        fake_client.__aenter__.return_value = fake_client
        monkeypatch.setattr(server, "db", {"email_login_otps": OTPCollection()})
        monkeypatch.setattr(
            catalog_store,
            "record_user_signup",
            lambda user_id: signup_audit_entries.append(user_id),
        )
        monkeypatch.setattr(server, "email_otp_digest", lambda email, code: "test-digest")
        monkeypatch.setattr(server, "supabase_rest_headers", lambda: {})
        monkeypatch.setattr(server, "supabase_rest_url", lambda: "https://supabase.example.test/rest/v1")
        monkeypatch.setattr(server._httpx, "AsyncClient", MagicMock(return_value=fake_client))

        request = Request({
            "type": "http",
            "http_version": "1.1",
            "method": "POST",
            "scheme": "https",
            "path": "/api/auth/verify-email-otp",
            "headers": [],
            "client": ("127.0.0.1", 12345),
            "server": ("api.example.test", 443),
        })
        response = Response()
        login = await server.verify_email_otp(
            server.VerifyEmailOTPRequest(
                email="New@Example.com",
                code="123456",
                name="New Customer",
            ),
            request,
            response,
        )
        returning_login = await server.verify_email_otp(
            server.VerifyEmailOTPRequest(
                email="new@example.com",
                code="123456",
                name="New Customer",
            ),
            request,
            response,
        )

        customer_result = await list_admin_customers(admin={"admin_identity": "test"})
        account_result = await list_admin_accounts(admin={"admin_identity": "test"})

        assert login["success"] is True
        assert login["auth_event"] == "sign_up"
        assert returning_login["auth_event"] == "login"
        assert login["member"]["id"] == "member-new"
        assert returning_login["member"]["last_sign_in"]
        assert response.headers.get("set-cookie", "").startswith("nalayak_session=")
        assert len(members) == 1
        assert signup_audit_entries == ["member-new"]
        assert [customer["email"] for customer in customer_result["customers"]] == ["new@example.com"]
        assert [account["email"] for account in account_result["accounts"]] == ["new@example.com"]

    asyncio.run(run())
