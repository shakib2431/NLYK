import asyncio
import json
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException
from starlette.requests import Request

import admin_catalog_routes
import server
import shiprocket


def test_cod_shiprocket_fulfillment_requires_reserved_inventory():
    pending_cod_order = {
        "payment_method": "Cash on Delivery (COD)",
        "payment_status": "PENDING",
        "inventory_status": "reserved",
    }

    assert admin_catalog_routes._shiprocket_payment_eligible(pending_cod_order)
    assert admin_catalog_routes._shiprocket_payment_filters(pending_cod_order) == {
        "payment_method": "eq.Cash on Delivery (COD)",
        "payment_status": "in.(PENDING,PAID)",
        "inventory_status": "eq.reserved",
    }
    assert not admin_catalog_routes._shiprocket_payment_eligible({
        **pending_cod_order,
        "inventory_status": "review_required",
    })


def test_shiprocket_configuration_requires_real_parcel_values(monkeypatch):
    monkeypatch.setenv("SHIPROCKET_EMAIL", "api@example.com")
    monkeypatch.setenv("SHIPROCKET_PASSWORD", "configured-only-in-test")
    monkeypatch.setenv("SHIPROCKET_PICKUP_LOCATION", "Main Warehouse")
    monkeypatch.delenv("SHIPROCKET_ITEM_WEIGHT_KG", raising=False)

    with pytest.raises(shiprocket.ShiprocketError):
        shiprocket.shipment_configuration()


@pytest.mark.parametrize(
    "payment_method,shiprocket_payment_method",
    [(None, "Prepaid"), ("Cash on Delivery (COD)", "COD")],
)
def test_shiprocket_order_payload_uses_order_payment_method(
    monkeypatch,
    payment_method,
    shiprocket_payment_method,
):
    async def run():
        monkeypatch.setenv("SHIPROCKET_EMAIL", "api@example.com")
        monkeypatch.setenv("SHIPROCKET_PASSWORD", "configured-only-in-test")
        monkeypatch.setenv("SHIPROCKET_PICKUP_LOCATION", "Main Warehouse")
        monkeypatch.setenv("SHIPROCKET_ITEM_WEIGHT_KG", "0.4")
        monkeypatch.setenv("SHIPROCKET_PACKAGE_LENGTH_CM", "30")
        monkeypatch.setenv("SHIPROCKET_PACKAGE_BREADTH_CM", "20")
        monkeypatch.setenv("SHIPROCKET_PACKAGE_HEIGHT_CM", "5")
        captured = {}

        async def api_request(method, path, payload=None, params=None):
            captured.update(method=method, path=path, payload=payload)
            return {"order_id": 81, "shipment_id": 41}

        with patch.object(shiprocket, "_api_request", new=api_request):
            result = await shiprocket.create_order({
                "order_id": "NLO-5555",
                "created_at": "2026-12-10T11:12:13Z",
                "name": "Nal A Yak",
                "shipping_address": "10 Park Street",
                "shipping_city": "Kolkata",
                "shipping_state": "West Bengal",
                "shipping_pincode": "700016",
                "email": "buyer@example.com",
                "phone": "+919876543210",
                "payment_method": payment_method,
                "items": [
                    {"name": "Tee", "slug": "tee", "size": "M", "color": "Black", "qty": 2, "price": 999},
                ],
                "subtotal": 1998,
                "discount_amount": 200,
                "shipping": 199,
                "total": 1997,
            })

        assert result["shipment_id"] == 41
        assert captured["method"] == "POST"
        assert captured["path"] == "/orders/create/adhoc"
        payload = captured["payload"]
        assert payload["payment_method"] == shiprocket_payment_method
        assert payload["sub_total"] == 1798
        assert payload["total_discount"] == 200
        assert payload["shipping_charges"] == 199
        assert payload["order_items"][0]["units"] == 2
        assert payload["weight"] == pytest.approx(0.8)
        assert payload["billing_phone"] == "9876543210"

    asyncio.run(run())


def test_shiprocket_api_renews_a_rejected_token_once(monkeypatch):
    async def run():
        tokens = iter(["expired-token", "renewed-token"])
        login = AsyncMock(side_effect=lambda *args, **kwargs: next(tokens))
        responses = [
            type("Response", (), {"status_code": 401, "content": b"{}", "json": lambda self: {}})(),
            type("Response", (), {
                "status_code": 200,
                "content": b'{"ok":true}',
                "json": lambda self: {"ok": True},
            })(),
        ]
        auth_headers = []

        class FakeClient:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            async def request(self, method, url, headers, json=None, params=None):
                auth_headers.append(headers["Authorization"])
                return responses.pop(0)

        monkeypatch.setattr(shiprocket, "_cached_token", "expired-token")
        monkeypatch.setattr(shiprocket, "_token_expires_at", 10**12)
        with (
            patch.object(shiprocket, "_login", new=login),
            patch.object(shiprocket.httpx, "AsyncClient", return_value=FakeClient()),
        ):
            result = await shiprocket._api_request("GET", "/courier/serviceability/")

        assert result == {"ok": True}
        assert auth_headers == ["Bearer expired-token", "Bearer renewed-token"]
        assert login.await_count == 2

    asyncio.run(run())


def test_shiprocket_courier_lookup_returns_rate_options_with_parcel_details():
    async def run():
        captured = {}

        async def api_request(method, path, payload=None, params=None):
            captured.update(method=method, path=path, params=params)
            return {"data": {"available_courier_companies": [{"courier_company_id": 7, "rate": 88.5}]}}

        with patch.object(shiprocket, "_api_request", new=api_request):
            couriers = await shiprocket.list_couriers(
                "700016",
                "110001",
                0.8,
                shiprocket_order_id=81,
                package={"length": 30, "breadth": 20, "height": 5},
                declared_value=1997,
            )

        assert couriers == [{"courier_company_id": 7, "rate": 88.5}]
        assert captured["method"] == "GET"
        assert captured["path"] == "/courier/serviceability/"
        assert captured["params"] == {
            "pickup_postcode": "700016",
            "delivery_postcode": "110001",
            "weight": 0.8,
            "cod": 0,
            "order_id": 81,
            "length": 30,
            "breadth": 20,
            "height": 5,
            "declared_value": 1997,
        }

    asyncio.run(run())


def test_shiprocket_awb_label_pickup_cancel_and_tracking_use_documented_requests():
    async def run():
        calls = []

        async def api_request(method, path, payload=None, params=None):
            calls.append((method, path, payload))
            if path == "/courier/assign/awb":
                return {"response": {"data": {"awb_code": "AWB123", "courier_name": "Courier"}}}
            if path == "/courier/generate/label":
                return {"label_url": "https://labels.example.test/label.pdf"}
            if path == "/courier/track/awb/AWB123":
                return {"tracking_data": {"track_status": 1}}
            return {}

        with patch.object(shiprocket, "_api_request", new=api_request):
            awb = await shiprocket.assign_awb(41, 7)
            label = await shiprocket.generate_label(41)
            pickup = await shiprocket.schedule_pickup(41)
            retry_pickup = await shiprocket.schedule_pickup(41, retry=True)
            cancelled = await shiprocket.cancel_order(81)
            tracking = await shiprocket.track_awb("AWB123")

        assert awb["awb_code"] == "AWB123"
        assert label == "https://labels.example.test/label.pdf"
        assert pickup == {}
        assert retry_pickup == {}
        assert cancelled == {}
        assert tracking["tracking_data"]["track_status"] == 1
        assert calls == [
            ("POST", "/courier/assign/awb", {"shipment_id": 41, "courier_id": 7}),
            ("POST", "/courier/generate/label", {"shipment_id": [41]}),
            ("POST", "/courier/generate/pickup", {"shipment_id": [41]}),
            ("POST", "/courier/generate/pickup", {"shipment_id": [41], "status": "retry"}),
            ("POST", "/orders/cancel", {"ids": [81]}),
            ("GET", "/courier/track/awb/AWB123", None),
        ]

    asyncio.run(run())


def test_shiprocket_order_search_reconciliation_matches_exact_channel_order_id():
    async def run():
        captured = {}

        async def api_request(method, path, payload=None, params=None):
            captured.update(method=method, path=path, params=params)
            return {"data": [
                {"id": 80, "channel_order_id": "NLO-55550"},
                {"id": 81, "channel_order_id": "NLO-5555", "shipments": [{"id": 41}]},
            ]}

        with patch.object(shiprocket, "_api_request", new=api_request):
            matches = await shiprocket.find_order_by_channel_id("NLO-5555")

        assert len(matches) == 1
        assert matches[0]["id"] == 81
        assert captured == {
            "method": "GET",
            "path": "/orders",
            "params": {"search": "NLO-5555", "page": 1, "per_page": 100},
        }

    asyncio.run(run())


def test_shiprocket_tracking_refresh_saves_public_progress_and_sanitized_activities():
    async def run():
        order = {
            "order_id": "NLO-5555",
            "payment_method": "Cashfree",
            "payment_status": "PAID",
            "shiprocket_awb": "AWB123",
            "shipping_status": "pickup_scheduled",
            "shipped_at": None,
            "delivered_at": None,
        }
        saved = {**order, "shipping_status": "in_transit"}
        response = {
            "tracking_data": {
                "shipment_track": [{"current_status": "IN TRANSIT"}],
                "shipment_track_activities": [{
                    "activity": "Shipment picked up",
                    "date": "2026-12-10 10:00",
                    "location": "Kolkata",
                    "customer_phone": "should-not-be-saved",
                }],
            }
        }
        with (
            patch.object(admin_catalog_routes, "_live_order", new=AsyncMock(return_value=order)),
            patch("shiprocket.track_awb", new=AsyncMock(return_value=response)),
            patch.object(
                admin_catalog_routes,
                "_patch_live_order",
                new=AsyncMock(return_value=saved),
            ) as update_order,
        ):
            result = await admin_catalog_routes.refresh_shiprocket_tracking("NLO-5555", {})

        assert result["order"]["shipping_status"] == "in_transit"
        update = update_order.await_args.args[1]
        assert update["status"] == "shipped"
        assert update["shiprocket_tracking_events"] == [{
            "activity": "Shipment picked up",
            "date": "2026-12-10 10:00",
            "location": "Kolkata",
        }]
        assert "customer_phone" not in str(update)

    asyncio.run(run())


def test_creation_uncertain_reconciliation_adopts_only_matching_shiprocket_order():
    async def run():
        order = {
            "order_id": "NLO-5555",
            "payment_method": "Cashfree",
            "payment_status": "PAID",
            "shipping_status": "creation_uncertain",
            "shiprocket_order_id": None,
            "shiprocket_shipment_id": None,
        }
        saved = {
            **order,
            "shipping_status": "awb_assigned",
            "shiprocket_order_id": 81,
            "shiprocket_shipment_id": 41,
            "shiprocket_awb": "AWB123",
        }
        with (
            patch.object(admin_catalog_routes, "_live_order", new=AsyncMock(return_value=order)),
            patch("shiprocket.find_order_by_channel_id", new=AsyncMock(return_value=[{
                "id": 81,
                "channel_order_id": "NLO-5555",
                "status": "NEW",
                "shipments": [{"id": 41, "awb": "AWB123", "courier": "Courier"}],
            }])),
            patch.object(
                admin_catalog_routes,
                "_patch_live_order",
                new=AsyncMock(return_value=saved),
            ) as update_order,
        ):
            result = await admin_catalog_routes.reconcile_shiprocket_order("NLO-5555", {})

        assert result["found"] is True
        update = update_order.await_args.args[1]
        assert update["shipping_status"] == "awb_assigned"
        assert update["shiprocket_order_id"] == 81
        assert update["shiprocket_shipment_id"] == 41
        assert update["shiprocket_awb"] == "AWB123"

    asyncio.run(run())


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


@pytest.mark.parametrize(
    ("outcome_uncertain", "expected_status", "expected_detail"),
    [
        (False, "shipment_failed", "shiprocket_order_creation_failed"),
        (True, "creation_uncertain", "shiprocket_order_creation_uncertain"),
    ],
)
def test_shiprocket_creation_failure_records_retry_safety(
    outcome_uncertain,
    expected_status,
    expected_detail,
):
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
        saved = {**claim, "shipping_status": expected_status}
        error = shiprocket.ShiprocketError(
            "Shiprocket rejected the request",
            status_code=422,
            outcome_uncertain=outcome_uncertain,
        )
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
            patch("shiprocket.create_order", new=AsyncMock(side_effect=error)),
        ):
            with pytest.raises(HTTPException) as exc:
                await admin_catalog_routes.create_shiprocket_shipment("NLO-5555", {})

        assert exc.value.status_code == 502
        assert exc.value.detail == expected_detail
        assert patch_order.await_args_list[0].args[2]["shipping_status"] == "in.(ready,shipment_failed)"
        assert patch_order.await_args_list[1].args[1]["shipping_status"] == expected_status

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
        claim_filter = patch_order.await_args_list[0].args[2]
        assert claim_filter["shipping_status"] == "in.(ready,shipment_failed)"
        assert claim_filter["payment_status"] == "eq.PAID"
        assert claim_filter["shiprocket_order_id"] == "is.null"
        assert claim_filter["shiprocket_shipment_id"] == "is.null"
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
                "payment_method": "Cashfree",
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
