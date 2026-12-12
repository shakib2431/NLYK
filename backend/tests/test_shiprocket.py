import asyncio
import json
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException
from starlette.requests import Request

import admin_catalog_routes
import server
import shiprocket


def test_shiprocket_configuration_requires_real_parcel_values(monkeypatch):
    monkeypatch.setenv("SHIPROCKET_EMAIL", "api@example.com")
    monkeypatch.setenv("SHIPROCKET_PASSWORD", "configured-only-in-test")
    monkeypatch.setenv("SHIPROCKET_PICKUP_LOCATION", "Main Warehouse")
    monkeypatch.delenv("SHIPROCKET_ITEM_WEIGHT_KG", raising=False)

    with pytest.raises(shiprocket.ShiprocketError):
        shiprocket.shipment_configuration()


def test_shipment_cannot_be_created_without_paid_cashfree_order():
    async def run():
        with (
            patch.object(admin_catalog_routes, "_live_order", new=AsyncMock(return_value={
                "order_id": "NLO-5555",
                "payment_status": "PENDING",
                "payment_method": "Cashfree",
                "shipping_status": "not_ready",
            })),
            patch("cashfree.get_order", new=AsyncMock()) as cashfree_get,
            patch("shiprocket.create_order", new=AsyncMock()) as shiprocket_create,
        ):
            with pytest.raises(HTTPException) as exc:
                await admin_catalog_routes.create_shiprocket_shipment("NLO-5555", {})

        assert exc.value.status_code == 409
        cashfree_get.assert_not_awaited()
        shiprocket_create.assert_not_awaited()

    asyncio.run(run())


def test_shiprocket_order_creation_claims_once_after_cashfree_verification():
    async def run():
        order = {
            "order_id": "NLO-5555",
            "cashfree_order_id": "NLO-5555",
            "payment_status": "PAID",
            "payment_method": "Cashfree",
            "total": 1999,
            "shipping_status": "ready",
            "shipping_address": "10 Park Street",
            "shipping_city": "Kolkata",
            "shipping_state": "West Bengal",
            "shipping_pincode": "700016",
            "phone": "+919876543210",
            "email": "buyer@example.com",
        }
        claim = {**order, "shipping_status": "creating"}
        saved = {**claim, "shipping_status": "shipment_created", "shiprocket_shipment_id": 41}
        with (
            patch.object(admin_catalog_routes, "_live_order", new=AsyncMock(return_value=order)),
            patch.object(
                admin_catalog_routes,
                "_patch_live_order",
                new=AsyncMock(side_effect=[claim, saved]),
            ) as patch_order,
            patch("cashfree.get_order", new=AsyncMock(return_value={
                "order_id": "NLO-5555", "order_status": "PAID"
            })),
            patch("cashfree.order_is_paid", return_value=True),
            patch("shiprocket.create_order", new=AsyncMock(return_value={
                "order_id": 81, "shipment_id": 41
            })) as shiprocket_create,
        ):
            result = await admin_catalog_routes.create_shiprocket_shipment("NLO-5555", {})

        assert result["order"]["shiprocket_shipment_id"] == 41
        assert patch_order.await_count == 2
        assert patch_order.await_args_list[0].args[2] == {
            "shipping_status": "eq.ready",
            "payment_status": "eq.PAID",
        }
        shiprocket_create.assert_awaited_once_with(claim)

    asyncio.run(run())


def test_duplicate_shiprocket_create_is_rejected_by_database_claim():
    async def run():
        order = {
            "order_id": "NLO-5555",
            "cashfree_order_id": "NLO-5555",
            "payment_status": "PAID",
            "payment_method": "Cashfree",
            "total": 1999,
            "shipping_status": "shipment_created",
            "shipping_address": "10 Park Street",
            "shipping_city": "Kolkata",
            "shipping_state": "West Bengal",
            "shipping_pincode": "700016",
            "phone": "+919876543210",
            "email": "buyer@example.com",
        }
        with (
            patch.object(admin_catalog_routes, "_live_order", new=AsyncMock(return_value=order)),
            patch("cashfree.get_order", new=AsyncMock(return_value={
                "order_id": "NLO-5555", "order_status": "PAID"
            })),
            patch("cashfree.order_is_paid", return_value=True),
            patch.object(admin_catalog_routes, "_patch_live_order", new=AsyncMock(return_value=None)),
            patch("shiprocket.create_order", new=AsyncMock()) as shiprocket_create,
        ):
            with pytest.raises(HTTPException) as exc:
                await admin_catalog_routes.create_shiprocket_shipment("NLO-5555", {})

        assert exc.value.status_code == 409
        shiprocket_create.assert_not_awaited()

    asyncio.run(run())


def test_shiprocket_tracking_webhook_updates_shipping_only():
    async def run():
        body = json.dumps({
            "data": {
                "channel_order_id": "NLO-5555",
                "awb": "SR123456",
                "current_status": "DELIVERED",
            }
        }).encode()
        sent = False

        async def receive():
            nonlocal sent
            if sent:
                return {"type": "http.disconnect"}
            sent = True
            return {"type": "http.request", "body": body, "more_body": False}

        request = Request({
            "type": "http",
            "method": "POST",
            "path": "/api/webhooks/shiprocket",
            "headers": [(b"x-api-key", b"test-secret")],
            "query_string": b"",
            "server": ("test", 80),
            "client": ("test", 1234),
            "scheme": "http",
        }, receive)

        response = type("Response", (), {
            "status_code": 200,
            "json": lambda self: [{"order_id": "NLO-5555"}],
        })()
        paid_order_response = type("Response", (), {
            "status_code": 200,
            "json": lambda self: [{
                "order_id": "NLO-5555",
                "payment_status": "PAID",
                "shiprocket_shipment_id": 41,
            }],
        })()
        client = AsyncMock()
        client.get.side_effect = [response, paid_order_response]
        client_context = AsyncMock()
        client_context.__aenter__.return_value = client
        client_context.__aexit__.return_value = False
        with (
            patch("shiprocket.verify_webhook_key", return_value=True),
            patch("httpx.AsyncClient", return_value=client_context),
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://example.test/rest/v1"),
            patch.object(
                admin_catalog_routes,
                "_patch_live_order",
                new=AsyncMock(return_value={"order_id": "NLO-5555"}),
            ) as update_order,
        ):
            result = await admin_catalog_routes.shiprocket_tracking_webhook(
                request,
                "test-secret",
            )

        assert result["shipping_status"] == "delivered"
        changed_fields = update_order.await_args.args[1]
        assert changed_fields["shipping_status"] == "delivered"
        assert "payment_status" not in changed_fields

    asyncio.run(run())
