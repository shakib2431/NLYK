import asyncio
import hashlib
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException

import server


class SupabaseResponse:
    status_code = 200

    def __init__(self, rows):
        self.rows = rows

    def json(self):
        return self.rows


class SupabaseClient:
    def __init__(self, order, update_rows):
        self.order = order
        self.update_rows = update_rows
        self.patch_call = None

    async def __aenter__(self):
        return self

    async def __aexit__(self, *args):
        return False

    async def get(self, *args, **kwargs):
        return SupabaseResponse([self.order])

    async def patch(self, *args, **kwargs):
        self.patch_call = kwargs
        return SupabaseResponse(self.update_rows)


def _pending_order():
    return {
        "order_id": "NLO-1234",
        "user_id": "member-7",
        "total": 599,
        "payment_status": "PENDING",
        "status": "pending_payment",
        "payment_method": "Cashfree",
        "email": "member@example.com",
        "name": "Test Member",
        "items": [],
        "shipping": 99,
        "receipt_email_status": "pending",
        "inventory_status": "pending",
        "shipping_status": "not_ready",
    }


def _patch_supabase(monkeypatch, order, update_rows):
    client = SupabaseClient(order, update_rows)
    monkeypatch.setattr(server, "supabase_rest_headers", lambda: {})
    monkeypatch.setattr(
        server,
        "supabase_rest_url",
        lambda: "https://supabase.example.invalid/rest/v1",
    )
    monkeypatch.setattr(server._httpx, "AsyncClient", lambda **kwargs: client)
    monkeypatch.setattr(
        server,
        "_notify_order_event",
        AsyncMock(return_value={"customer": False, "business": False}),
    )
    monkeypatch.setattr(
        server,
        "_send_transactional_order_email",
        AsyncMock(return_value=False),
    )
    return client


def test_failed_attempt_does_not_close_active_cashfree_order(monkeypatch):
    async def run():
        local_order = _pending_order()
        client = _patch_supabase(monkeypatch, local_order, [{
            **local_order,
            "payment_status": "PENDING",
        }])
        monkeypatch.setattr(
            server,
            "cashfree_get_order",
            AsyncMock(return_value={
                "order_id": "NLO-1234",
                "order_status": "ACTIVE",
                "order_amount": "599.00",
                "order_currency": "INR",
            }),
        )
        monkeypatch.setattr(
            server,
            "cashfree_get_payments",
            AsyncMock(return_value=[{"payment_status": "USER_DROPPED"}]),
        )
        finalize = AsyncMock()
        monkeypatch.setattr(server, "_finalize_paid_inventory", finalize)

        result = await server._sync_cashfree_order("NLO-1234")

        assert result["payment_status"] == "PENDING"
        assert result["payment_attempt_status"] == "USER_DROPPED"
        assert client.patch_call["json"]["payment_status"] == "PENDING"
        assert client.patch_call["json"]["payment_status"] != "PAID"
        assert server._notify_order_event.await_args_list[-1].args[1] == "payment_failed"
        finalize.assert_not_awaited()

    asyncio.run(run())


def test_terminal_cashfree_order_status_closes_failed_checkout(monkeypatch):
    async def run():
        local_order = _pending_order()
        client = _patch_supabase(monkeypatch, local_order, [{
            **local_order,
            "payment_status": "CANCELLED",
        }])
        monkeypatch.setattr(
            server,
            "cashfree_get_order",
            AsyncMock(return_value={
                "order_id": "NLO-1234",
                "order_status": "EXPIRED",
                "order_amount": "599.00",
                "order_currency": "INR",
            }),
        )
        monkeypatch.setattr(
            server,
            "cashfree_get_payments",
            AsyncMock(return_value=[{"payment_status": "USER_DROPPED"}]),
        )

        result = await server._sync_cashfree_order("NLO-1234")

        assert result["payment_status"] == "CANCELLED"
        assert result["payment_attempt_status"] == "USER_DROPPED"
        assert client.patch_call["json"]["payment_status"] == "CANCELLED"

    asyncio.run(run())


def test_paid_order_with_inventory_shortage_is_blocked_from_fulfillment(monkeypatch):
    async def run():
        import sys
        from types import SimpleNamespace

        class ShortInventoryCatalog:
            @staticmethod
            def decrement_inventory_for_order(items):
                return [{"inventory_shortage": True}]

        class InventoryClient:
            def __init__(self):
                self.patch_calls = []

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            async def patch(self, *args, **kwargs):
                self.patch_calls.append(kwargs)
                if len(self.patch_calls) == 1:
                    return SupabaseResponse([{"order_id": "NLO-1234"}])
                return SupabaseResponse([{
                    "order_id": "NLO-1234",
                    "payment_status": "PAID",
                    "inventory_status": kwargs["json"]["inventory_status"],
                    "shipping_status": kwargs["json"]["shipping_status"],
                }])

        client = InventoryClient()
        monkeypatch.setattr(server, "supabase_rest_headers", lambda: {})
        monkeypatch.setattr(
            server,
            "supabase_rest_url",
            lambda: "https://supabase.example.invalid/rest/v1",
        )
        monkeypatch.setattr(server._httpx, "AsyncClient", lambda **kwargs: client)
        monkeypatch.setitem(
            sys.modules,
            "catalog_db",
            SimpleNamespace(catalog_store=ShortInventoryCatalog()),
        )

        result = await server._finalize_paid_inventory({
            **_pending_order(),
            "payment_status": "PAID",
            "items": [{"slug": "test-item", "qty": 2}],
        })

        assert result["inventory_status"] == "review_required"
        assert result["shipping_status"] == "inventory_review"
        assert client.patch_calls[1]["json"] == {
            "inventory_status": "review_required",
            "shipping_status": "inventory_review",
        }

    asyncio.run(run())


def test_paid_cashfree_order_requires_provider_status_and_exact_inr_amount(monkeypatch):
    async def run():
        local_order = _pending_order()
        client = _patch_supabase(monkeypatch, local_order, [{
            **local_order,
            "payment_status": "PENDING",
        }])
        monkeypatch.setattr(
            server,
            "cashfree_get_order",
            AsyncMock(return_value={
                "order_id": "NLO-1234",
                "order_status": "PAID",
                "order_amount": "600.00",
                "order_currency": "INR",
            }),
        )
        monkeypatch.setattr(
            server,
            "cashfree_get_payments",
            AsyncMock(return_value=[{"payment_status": "SUCCESS"}]),
        )
        finalize = AsyncMock()
        send_receipt = AsyncMock()
        send_internal = AsyncMock(return_value=True)
        monkeypatch.setattr(server, "_finalize_paid_inventory", finalize)
        monkeypatch.setattr(server, "_send_paid_order_receipt", send_receipt)
        monkeypatch.setattr(server, "_send_transactional_order_email", send_internal)

        result = await server._sync_cashfree_order("NLO-1234")

        assert result["payment_status"] != "PAID"
        assert client.patch_call["json"]["payment_status"] != "PAID"
        finalize.assert_not_awaited()
        send_receipt.assert_not_awaited()
        send_internal.assert_not_awaited()

    asyncio.run(run())


def test_verified_paid_cashfree_order_is_placed_and_inventory_finalized(monkeypatch):
    async def run():
        local_order = _pending_order()
        paid_order = {
            **local_order,
            "payment_status": "PAID",
            "cashfree_payment_id": "cf-payment-1",
            "status": "placed",
            "shipping_status": "inventory_pending",
            "inventory_status": "pending",
        }
        client = _patch_supabase(monkeypatch, local_order, [paid_order])
        monkeypatch.setattr(
            server,
            "cashfree_get_order",
            AsyncMock(return_value={
                "order_id": "NLO-1234",
                "order_status": "PAID",
                "order_amount": "599.00",
                "order_currency": "INR",
            }),
        )
        monkeypatch.setattr(
            server,
            "cashfree_get_payments",
            AsyncMock(return_value=[{
                "payment_status": "SUCCESS",
                "cf_payment_id": "cf-payment-1",
            }]),
        )
        finalized = {**paid_order, "inventory_status": "reserved", "shipping_status": "ready"}
        finalize = AsyncMock(return_value=finalized)
        send_receipt = AsyncMock(return_value=True)
        send_internal = AsyncMock(return_value=True)
        monkeypatch.setattr(server, "_finalize_paid_inventory", finalize)
        monkeypatch.setattr(server, "_send_paid_order_receipt", send_receipt)
        monkeypatch.setattr(server, "_send_transactional_order_email", send_internal)

        result = await server._sync_cashfree_order("NLO-1234")

        assert result["payment_status"] == "PAID"
        assert result["order_status"] == "placed"
        assert client.patch_call["json"]["payment_status"] == "PAID"
        assert client.patch_call["json"]["cashfree_payment_id"] == "cf-payment-1"
        finalize.assert_awaited_once_with(paid_order)
        send_receipt.assert_awaited_once_with(finalized)
        send_internal.assert_awaited_once_with(
            finalized,
            "payment_succeeded",
            "business",
            reference="cf-payment-1",
        )

    asyncio.run(run())


def test_repeated_paid_cashfree_sync_is_idempotent(monkeypatch):
    async def run():
        paid_order = {
            **_pending_order(),
            "payment_status": "PAID",
            "inventory_status": "reserved",
            "status": "placed",
            "shipping_status": "ready",
        }
        client = _patch_supabase(monkeypatch, paid_order, [])
        get_order = AsyncMock()
        get_payments = AsyncMock()
        finalize = AsyncMock(return_value=paid_order)
        send_receipt = AsyncMock(return_value=True)
        monkeypatch.setattr(server, "cashfree_get_order", get_order)
        monkeypatch.setattr(server, "cashfree_get_payments", get_payments)
        monkeypatch.setattr(server, "_finalize_paid_inventory", finalize)
        monkeypatch.setattr(server, "_send_paid_order_receipt", send_receipt)

        result = await server._sync_cashfree_order("NLO-1234")

        assert result["payment_status"] == "PAID"
        assert result["emailed"] is True
        get_order.assert_not_awaited()
        get_payments.assert_not_awaited()
        finalize.assert_awaited_once_with(paid_order)
        send_receipt.assert_awaited_once_with(paid_order)
        assert client.patch_call is None

    asyncio.run(run())


def test_checkout_retry_reuses_matching_unpaid_supabase_order(monkeypatch):
    async def run():
        tracking_token = "a" * 64
        existing_order = {
            "order_id": "NLO-TEST",
            "user_id": "member-7",
            "total": 599,
            "payment_status": "PENDING",
            "status": "pending_payment",
            "payment_method": "Cashfree",
            "email": "member@example.com",
            "name": "Test Member",
            "phone": "+919876543210",
            "shipping_address": "123 Street",
            "shipping_city": "Kolkata",
            "shipping_state": "West Bengal",
            "shipping_pincode": "700016",
            "items": [{
                "slug": "test-item",
                "qty": 1,
                "price": 500,
                "line_total": 500,
            }],
            "subtotal": 500,
            "discount_code": None,
            "discount_amount": 0,
            "shipping": 99,
            "tracking_token_hash": hashlib.sha256(
                tracking_token.encode("utf-8")
            ).hexdigest(),
            "cashfree_payment_session_id": "existing-payment-session",
            "receipt_email_status": "pending",
        }

        class ExistingOrderClient:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            async def get(self, *args, **kwargs):
                return SupabaseResponse([existing_order])

        monkeypatch.setattr(server, "supabase_rest_headers", lambda: {})
        monkeypatch.setattr(
            server,
            "supabase_rest_url",
            lambda: "https://supabase.example.invalid/rest/v1",
        )
        monkeypatch.setattr(
            server._httpx,
            "AsyncClient",
            lambda **kwargs: ExistingOrderClient(),
        )

        result = await server._find_existing_checkout(
            "NLO-TEST",
            "member-7",
            server._checkout_fingerprint(existing_order),
            tracking_token,
            "Cashfree",
        )

        assert result["orderId"] == "NLO-TEST"
        assert result["paymentSessionId"] == "existing-payment-session"
        assert result["trackingToken"] == tracking_token
        with pytest.raises(HTTPException) as exc:
            await server._find_existing_checkout(
                "NLO-TEST",
                "member-7",
                "f" * 64,
                tracking_token,
                "Cashfree",
            )
        assert exc.value.status_code == 409

    asyncio.run(run())


def test_cod_checkout_retry_reuses_the_existing_order(monkeypatch):
    async def run():
        tracking_token = "b" * 64
        existing_order = {
            "order_id": "NLO-COD-TEST",
            "user_id": "member-7",
            "total": 599,
            "payment_status": "PENDING",
            "status": "placed",
            "payment_method": "Cash on Delivery (COD)",
            "email": "member@example.com",
            "name": "Test Member",
            "phone": "+919876543210",
            "shipping_address": "123 Street",
            "shipping_city": "Kolkata",
            "shipping_state": "West Bengal",
            "shipping_pincode": "700016",
            "items": [{"slug": "test-item", "qty": 1, "price": 500, "line_total": 500}],
            "subtotal": 500,
            "discount_code": None,
            "discount_amount": 0,
            "shipping": 99,
            "tracking_token_hash": hashlib.sha256(
                tracking_token.encode("utf-8")
            ).hexdigest(),
            "inventory_status": "reserved",
        }

        class ExistingOrderClient:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            async def get(self, *args, **kwargs):
                return SupabaseResponse([existing_order])

        notify = AsyncMock(return_value={"customer": True, "business": True})
        monkeypatch.setattr(server, "supabase_rest_headers", lambda: {})
        monkeypatch.setattr(
            server,
            "supabase_rest_url",
            lambda: "https://supabase.example.invalid/rest/v1",
        )
        monkeypatch.setattr(
            server._httpx,
            "AsyncClient",
            lambda **kwargs: ExistingOrderClient(),
        )
        monkeypatch.setattr(server, "_notify_order_event", notify)

        result = await server._find_existing_checkout(
            "NLO-COD-TEST",
            "member-7",
            server._checkout_fingerprint(existing_order),
            tracking_token,
            "Cash on Delivery (COD)",
        )

        assert result["orderId"] == "NLO-COD-TEST"
        assert result["inventoryStatus"] == "reserved"
        assert result["paymentMethod"] == "Cash on Delivery (COD)"
        assert "paymentSessionId" not in result
        notify.assert_awaited_once_with(existing_order, "order_placed")

    asyncio.run(run())
