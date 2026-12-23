import asyncio
import json
import os
from types import SimpleNamespace
from unittest.mock import AsyncMock

from starlette.requests import Request

import server


def test_sandbox_club_checkout_reuses_shared_cashfree_credentials(monkeypatch):
    monkeypatch.setenv("CASHFREE_ENV", "sandbox")
    monkeypatch.setenv("CASHFREE_CLIENT_ID", "test-id")
    monkeypatch.setenv("CASHFREE_CLIENT_SECRET", "test-secret")
    monkeypatch.delenv("CASHFREE_SANDBOX_CLIENT_ID", raising=False)
    monkeypatch.delenv("CASHFREE_SANDBOX_CLIENT_SECRET", raising=False)

    assert server._cashfree_credentials_configured() is True
    assert os.environ["CASHFREE_SANDBOX_CLIENT_ID"] == "test-id"
    assert os.environ["CASHFREE_SANDBOX_CLIENT_SECRET"] == "test-secret"


class MembershipOrders:
    def __init__(self, order):
        self.order = dict(order)

    async def create_index(self, *args, **kwargs):
        return "membership_orders_one_active_checkout_per_member"

    async def find_one(self, query):
        matches = True
        for key, value in query.items():
            if isinstance(value, dict) and "$in" in value:
                matches = self.order.get(key) in value["$in"]
            else:
                matches = self.order.get(key) == value
            if not matches:
                break
        if matches:
            return dict(self.order)
        return None

    async def insert_one(self, order):
        self.order = dict(order)
        return SimpleNamespace(inserted_id="inserted")

    async def update_one(self, query, update):
        for key, value in query.items():
            if isinstance(value, dict) and "$in" in value:
                if self.order.get(key) not in value["$in"]:
                    return SimpleNamespace(modified_count=0)
            elif self.order.get(key) != value:
                return SimpleNamespace(modified_count=0)
        self.order.update(update.get("$set", {}))
        for key in update.get("$unset", {}):
            self.order.pop(key, None)
        return SimpleNamespace(modified_count=1)


def test_club_cashfree_order_uses_server_member_and_inr_amount(monkeypatch):
    async def run():
        member = {
            "id": "member-7",
            "name": "Test Member",
            "email": "member@example.com",
            "phone": "+919876543210",
            "membership_type": "free",
        }
        orders = MembershipOrders({})
        db = SimpleNamespace(membership_orders=orders)
        create_order = AsyncMock(return_value={"payment_session_id": "test-session"})
        monkeypatch.setenv("CASHFREE_SANDBOX_CLIENT_ID", "test-id")
        monkeypatch.setenv("CASHFREE_SANDBOX_CLIENT_SECRET", "test-secret")
        monkeypatch.setenv("CASHFREE_ENV", "sandbox")
        monkeypatch.setattr(server, "SITE_URL", "https://nalayak.store")
        monkeypatch.setattr(server, "db", db)
        monkeypatch.setattr(
            server,
            "get_authenticated_member_id",
            AsyncMock(return_value="member-7"),
        )
        monkeypatch.setattr(server, "_club_get_member", AsyncMock(return_value=member))
        monkeypatch.setattr(server, "cashfree_create_order", create_order)

        result = await server.create_cashfree_club_order(
            server.CreateOrderInput(plan="club-yearly"),
            nalayak_session="valid-session",
        )

        assert result["paymentSessionId"] == "test-session"
        assert result["paymentEnvironment"] == "sandbox"
        assert result["amount"] == 999
        args = create_order.await_args.args
        assert args[0].startswith(server.CLUB_ORDER_PREFIX)
        assert args[1] == 999
        assert args[2] == {
            "id": "member-7",
            "name": "Test Member",
            "email": "member@example.com",
            "phone": "+919876543210",
        }
        assert args[3] == (
            f"https://nalayak.store/club?cashfree_club_order_id={args[0]}"
            "&plan=club-yearly"
        )
        assert orders.order["member_id"] == "member-7"
        assert orders.order["provider"] == "Cashfree"
        assert orders.order["_active_member_id"] == "member-7"

    asyncio.run(run())


def test_founding_checkout_charges_299_and_uses_founder_plan(monkeypatch):
    async def run():
        orders = MembershipOrders({})
        create_order = AsyncMock(return_value={"payment_session_id": "founder-session"})
        monkeypatch.setenv("CASHFREE_CLIENT_ID", "test-id")
        monkeypatch.setenv("CASHFREE_CLIENT_SECRET", "test-secret")
        monkeypatch.setenv("CASHFREE_ENV", "sandbox")
        monkeypatch.setattr(server, "SITE_URL", "https://nalayak.store")
        monkeypatch.setattr(server, "db", SimpleNamespace(membership_orders=orders))
        monkeypatch.setattr(
            server,
            "get_authenticated_member_id",
            AsyncMock(return_value="member-7"),
        )
        monkeypatch.setattr(
            server,
            "_club_get_member",
            AsyncMock(return_value={
                "id": "member-7",
                "name": "Test Member",
                "email": "member@example.com",
                "phone": "+919876543210",
                "membership_type": "free",
            }),
        )
        monkeypatch.setattr(
            server,
            "_get_founding_membership_status",
            AsyncMock(return_value={"claimed": 0, "limit": 500, "available": True}),
        )
        monkeypatch.setattr(server, "cashfree_create_order", create_order)

        result = await server.create_cashfree_club_order(
            server.CreateOrderInput(plan="founding-500"),
            nalayak_session="valid-session",
        )

        assert result["amount"] == 299
        assert orders.order["plan"] == "founding-500"
        assert orders.order["amount"] == 299
        assert create_order.await_args.args[1] == 299
        assert create_order.await_args.args[3].endswith(
            f"?cashfree_club_order_id={orders.order['order_id']}&plan=founding-500"
        )

    asyncio.run(run())


def test_founding_checkout_is_rejected_when_all_500_claims_are_taken(monkeypatch):
    async def run():
        orders = MembershipOrders({})
        create_order = AsyncMock()
        monkeypatch.setenv("CASHFREE_CLIENT_ID", "test-id")
        monkeypatch.setenv("CASHFREE_CLIENT_SECRET", "test-secret")
        monkeypatch.setattr(server, "db", SimpleNamespace(membership_orders=orders))
        monkeypatch.setattr(
            server,
            "get_authenticated_member_id",
            AsyncMock(return_value="member-7"),
        )
        monkeypatch.setattr(
            server,
            "_club_get_member",
            AsyncMock(return_value={
                "membership_type": "free",
                "email": "member@example.com",
                "phone": "+919876543210",
            }),
        )
        monkeypatch.setattr(
            server,
            "_get_founding_membership_status",
            AsyncMock(return_value={"claimed": 500, "limit": 500, "available": False}),
        )
        monkeypatch.setattr(server, "cashfree_create_order", create_order)

        try:
            await server.create_cashfree_club_order(
                server.CreateOrderInput(plan="founding-500"),
                nalayak_session="valid-session",
            )
        except server.HTTPException as error:
            assert error.status_code == 409
            assert error.detail == "founding_membership_sold_out"
        else:
            raise AssertionError("Sold-out founding checkout unexpectedly succeeded")

        create_order.assert_not_awaited()

    asyncio.run(run())


def test_club_cashfree_order_reuses_pending_session_instead_of_creating_another(monkeypatch):
    async def run():
        orders = MembershipOrders({
            "order_id": "NLC-EXISTING",
            "member_id": "member-7",
            "plan": "club-yearly",
            "amount": 999,
            "currency": "INR",
            "status": "created",
            "payment_session_id": "existing-session",
        })
        create_order = AsyncMock()
        monkeypatch.setenv("CASHFREE_CLIENT_ID", "test-id")
        monkeypatch.setenv("CASHFREE_CLIENT_SECRET", "test-secret")
        monkeypatch.setattr(
            server,
            "db",
            SimpleNamespace(membership_orders=orders),
        )
        monkeypatch.setattr(
            server,
            "get_authenticated_member_id",
            AsyncMock(return_value="member-7"),
        )
        monkeypatch.setattr(
            server,
            "_club_get_member",
            AsyncMock(return_value={
                "membership_type": "free",
                "email": "member@example.com",
                "phone": "+919876543210",
            }),
        )
        monkeypatch.setattr(server, "cashfree_create_order", create_order)

        result = await server.create_cashfree_club_order(
            server.CreateOrderInput(plan="club-yearly"),
            nalayak_session="valid-session",
        )

        assert result["orderId"] == "NLC-EXISTING"
        assert result["paymentSessionId"] == "existing-session"
        create_order.assert_not_awaited()

    asyncio.run(run())


def test_club_cashfree_verification_activates_only_a_paid_matching_order(monkeypatch):
    async def run():
        order_id = "NLC-TEST123"
        orders = MembershipOrders({
            "order_id": order_id,
            "member_id": "member-7",
            "plan": "club-yearly",
            "amount": 999,
            "currency": "INR",
            "status": "created",
        })
        db = SimpleNamespace(membership_orders=orders)
        rpc_call = {}

        class FakeResponse:
            status_code = 200

            @staticmethod
            def json():
                return {"activated": True}

        class FakeClient:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            async def post(self, url, **kwargs):
                rpc_call.update(url=url, **kwargs)
                return FakeResponse()

        monkeypatch.setattr(server, "db", db)
        monkeypatch.setattr(
            server,
            "cashfree_get_order",
            AsyncMock(return_value={
                "order_id": order_id,
                "order_status": "PAID",
                "order_amount": "999.00",
                "order_currency": "INR",
            }),
        )
        monkeypatch.setattr(
            server,
            "cashfree_get_payments",
            AsyncMock(return_value=[{
                "payment_status": "SUCCESS",
                "cf_payment_id": "payment-1",
            }]),
        )
        monkeypatch.setattr(
            server,
            "_club_get_member",
            AsyncMock(return_value={
                "membership_type": "free",
                "joined_at": "2026-01-01T00:00:00+00:00",
            }),
        )
        monkeypatch.setattr(server, "supabase_rest_url", lambda: "https://supabase.test/rest/v1")
        monkeypatch.setattr(server, "supabase_rest_headers", lambda: {})
        monkeypatch.setattr(server._httpx, "AsyncClient", lambda **kwargs: FakeClient())

        result = await server._sync_club_cashfree_order(order_id, "member-7")

        assert result == {"verified": True, "plan": "club-yearly"}
        assert orders.order["status"] == "paid"
        assert orders.order["cashfree_payment_id"] == "payment-1"
        assert rpc_call["json"] == {
            "p_member_id": "member-7",
            "p_order_id": order_id,
        }

    asyncio.run(run())


def test_founding_cashfree_verification_activates_numbered_member(monkeypatch):
    async def run():
        order_id = "NLC-FOUNDING123"
        orders = MembershipOrders({
            "order_id": order_id,
            "member_id": "member-7",
            "plan": "founding-500",
            "amount": 299,
            "currency": "INR",
            "status": "created",
        })
        rpc_call = {}

        class FakeResponse:
            status_code = 200

            @staticmethod
            def json():
                return {"activated": True, "founding_number": 7}

        class FakeClient:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            async def post(self, url, **kwargs):
                rpc_call.update(url=url, **kwargs)
                return FakeResponse()

        monkeypatch.setattr(server, "db", SimpleNamespace(membership_orders=orders))
        monkeypatch.setattr(
            server,
            "cashfree_get_order",
            AsyncMock(return_value={
                "order_id": order_id,
                "order_status": "PAID",
                "order_amount": "299.00",
                "order_currency": "INR",
            }),
        )
        monkeypatch.setattr(
            server,
            "cashfree_get_payments",
            AsyncMock(return_value=[{
                "payment_status": "SUCCESS",
                "cf_payment_id": "founding-payment-7",
            }]),
        )
        monkeypatch.setattr(
            server,
            "_club_get_member",
            AsyncMock(return_value={
                "membership_type": "free",
                "is_founding_member": False,
            }),
        )
        monkeypatch.setattr(server, "supabase_rest_url", lambda: "https://supabase.test/rest/v1")
        monkeypatch.setattr(server, "supabase_rest_headers", lambda: {})
        monkeypatch.setattr(server._httpx, "AsyncClient", lambda **kwargs: FakeClient())

        result = await server._sync_club_cashfree_order(order_id, "member-7")

        assert result == {"verified": True, "plan": "founding-500"}
        assert orders.order["status"] == "paid"
        assert rpc_call["url"].endswith("/rpc/activate_founding_membership")
        assert rpc_call["json"] == {
            "p_member_id": "member-7",
            "p_order_id": order_id,
        }

    asyncio.run(run())


def test_failed_attempt_does_not_release_active_club_checkout(monkeypatch):
    async def run():
        order_id = "NLC-CANCELLED"
        orders = MembershipOrders({
            "order_id": order_id,
            "member_id": "member-7",
            "_active_member_id": "member-7",
            "plan": "club-yearly",
            "amount": 999,
            "currency": "INR",
            "status": "created",
            "payment_session_id": "session-cancelled",
        })
        monkeypatch.setattr(
            server,
            "db",
            SimpleNamespace(membership_orders=orders),
        )
        monkeypatch.setattr(
            server,
            "cashfree_get_order",
            AsyncMock(return_value={
                "order_id": order_id,
                "order_status": "ACTIVE",
                "order_amount": "999.00",
                "order_currency": "INR",
            }),
        )
        monkeypatch.setattr(
            server,
            "cashfree_get_payments",
            AsyncMock(return_value=[{
                "payment_status": "USER_DROPPED",
                "payment_time": "2026-12-13T00:00:00Z",
            }]),
        )

        result = await server._sync_club_cashfree_order(order_id, "member-7")

        assert result == {
            "verified": False,
            "payment_status": "PENDING",
            "payment_attempt_status": "USER_DROPPED",
        }
        assert orders.order["status"] == "created"
        assert orders.order["_active_member_id"] == "member-7"

    asyncio.run(run())


def test_expired_club_order_releases_active_member_checkout(monkeypatch):
    async def run():
        order_id = "NLC-EXPIRED"
        orders = MembershipOrders({
            "order_id": order_id,
            "member_id": "member-7",
            "_active_member_id": "member-7",
            "plan": "club-yearly",
            "amount": 999,
            "currency": "INR",
            "status": "created",
            "payment_session_id": "session-expired",
        })
        monkeypatch.setattr(
            server,
            "db",
            SimpleNamespace(membership_orders=orders),
        )
        monkeypatch.setattr(
            server,
            "cashfree_get_order",
            AsyncMock(return_value={
                "order_id": order_id,
                "order_status": "EXPIRED",
                "order_amount": "999.00",
                "order_currency": "INR",
            }),
        )
        monkeypatch.setattr(
            server,
            "cashfree_get_payments",
            AsyncMock(return_value=[{"payment_status": "USER_DROPPED"}]),
        )

        result = await server._sync_club_cashfree_order(order_id, "member-7")

        assert result["verified"] is False
        assert result["payment_status"] == "CANCELLED"
        assert result["payment_attempt_status"] == "USER_DROPPED"
        assert orders.order["status"] == "cancelled"
        assert "_active_member_id" not in orders.order

    asyncio.run(run())


def test_cashfree_webhook_routes_club_orders_after_signature_check(monkeypatch):
    async def run():
        body = json.dumps({
            "data": {"order": {"order_id": "NLC-TEST123"}}
        }).encode()
        delivered = False

        async def receive():
            nonlocal delivered
            if delivered:
                return {"type": "http.disconnect"}
            delivered = True
            return {"type": "http.request", "body": body, "more_body": False}

        request = Request({
            "type": "http",
            "method": "POST",
            "path": "/api/webhooks/cashfree",
            "headers": [],
            "query_string": b"",
            "server": ("test", 80),
            "client": ("test", 1234),
            "scheme": "http",
        }, receive)
        sync_order = AsyncMock(return_value={
            "verified": True,
            "plan": "club-yearly",
        })
        monkeypatch.setattr(server, "verify_cashfree_webhook_signature", lambda *args: True)
        monkeypatch.setattr(server, "_sync_club_cashfree_order", sync_order)

        result = await server.cashfree_webhook(
            request,
            x_webhook_timestamp="timestamp",
            x_webhook_signature="signature",
        )

        assert result == {
            "received": True,
            "verified": True,
            "plan": "club-yearly",
        }
        sync_order.assert_awaited_once_with("NLC-TEST123")

    asyncio.run(run())
