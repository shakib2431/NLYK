import asyncio
import re
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock

import server


def test_order_placed_email_is_not_a_payment_confirmation():
    subject, html = server._transactional_email_content(
        {
            "order_id": "NLO-1234",
            "name": "<Buyer>",
            "email": "buyer@example.com",
            "payment_status": "PENDING",
            "items": [
                {"name": "<Hoodie>", "size": "L", "qty": 2, "price": 1200},
            ],
            "total": 2499,
            "shipping_address": "12 Main Street",
            "shipping_city": "Kolkata",
            "shipping_state": "West Bengal",
            "shipping_pincode": "700016",
        },
        "order_placed",
        "customer",
    )

    assert subject == "Order NLO-1234 received"
    assert "payment status: pending" in html.lower()
    assert "payment confirmed" not in html.lower()
    assert "&lt;Buyer&gt;" in html
    assert "&lt;Hoodie&gt;" in html
    assert "12 Main Street, Kolkata, West Bengal, 700016" in html
    assert "₹2,499" in html


def test_cod_order_email_explains_cash_payment_on_delivery():
    subject, html = server._transactional_email_content(
        {
            "order_id": "NLO-COD-1234",
            "name": "Test Buyer",
            "email": "buyer@example.com",
            "payment_method": "Cash on Delivery (COD)",
            "payment_status": "PENDING",
            "items": [{"name": "Test Hoodie", "size": "M", "qty": 1, "price": 1200}],
            "total": 1299,
            "shipping_address": "12 Main Street",
            "shipping_city": "Kolkata",
            "shipping_state": "West Bengal",
            "shipping_pincode": "700016",
        },
        "order_placed",
        "customer",
    )

    assert subject == "Order NLO-COD-1234 received"
    assert "order is confirmed" in html.lower()
    assert "₹1,299 in cash when it is delivered" in html
    assert "payment confirmed" not in html.lower()


def test_duplicate_order_email_event_sends_only_once(monkeypatch):
    async def run():
        claimed_keys = set()

        async def claim(**kwargs):
            if kwargs["event_key"] in claimed_keys:
                return False
            claimed_keys.add(kwargs["event_key"])
            return True

        send = AsyncMock(return_value="resend-message-id")
        finish = AsyncMock()
        monkeypatch.setattr(server, "_claim_transactional_email_event", claim)
        monkeypatch.setattr(server, "_finish_transactional_email_event", finish)
        monkeypatch.setattr(server, "send_email", send)

        order = {
            "order_id": "NLO-5678",
            "name": "Test Buyer",
            "email": "test@example.com",
            "payment_status": "PENDING",
            "items": [{"name": "Test Tee", "qty": 1, "price": 500}],
            "total": 599,
        }

        assert await server._send_transactional_order_email(
            order, "order_placed", "customer"
        )
        assert not await server._send_transactional_order_email(
            order, "order_placed", "customer"
        )
        send.assert_awaited_once()
        finish.assert_awaited_once()
        assert send.await_args.kwargs["idempotency_key"].startswith("nly-")

    asyncio.run(run())


def test_failed_email_is_recorded_without_raising(monkeypatch):
    async def run():
        finish = AsyncMock()
        monkeypatch.setattr(
            server,
            "_claim_transactional_email_event",
            AsyncMock(return_value=True),
        )
        monkeypatch.setattr(
            server,
            "_finish_transactional_email_event",
            finish,
        )
        monkeypatch.setattr(
            server,
            "send_email",
            AsyncMock(side_effect=RuntimeError("provider unavailable")),
        )

        result = await server._send_transactional_order_email(
            {
                "order_id": "NLO-9012",
                "email": "test@example.com",
                "name": "Test Buyer",
                "items": [],
                "total": 599,
            },
            "order_placed",
            "customer",
        )

        assert result is False
        finish.assert_awaited_once()
        assert finish.await_args.kwargs["status"] == "failed"
        assert finish.await_args.kwargs["error_code"] == "RuntimeError"

    asyncio.run(run())


def test_business_notice_uses_configured_inbox_and_contains_operational_fields():
    subject, html = server._transactional_email_content(
        {
            "order_id": "NLO-3456",
            "name": "Test Buyer",
            "email": "test@example.com",
            "total": 1599,
            "payment_status": "PAID",
            "shipping_status": "awb_assigned",
            "shiprocket_awb": "AWB123",
            "shiprocket_courier_name": "Test Courier",
            "tracking_url": "https://shiprocket.co/tracking/AWB123",
        },
        "payment_succeeded",
        "business",
    )

    assert server.BUSINESS_NOTIFICATION_EMAIL == "nalayak.store.info@gmail.com"
    assert subject == "Payment verified for NLO-3456"
    assert "test@example.com" in html
    assert "₹1,599" in html
    assert "PAID" in html
    assert "AWB123" in html
    assert "Test Courier" in html
    assert "https://shiprocket.co/tracking/AWB123" in html
    assert not re.search(r"\b(?:password|otp|api key|cvv)\b", html, re.IGNORECASE)


def test_contact_inquiries_route_to_the_correct_inboxes():
    assert server.STORE_SUPPORT_NOTIFICATION_EMAIL == "nalayakstoresupport@gmail.com"
    assert server.FOUNDERS_NOTIFICATION_EMAIL == "nalayakfounders@gmail.com"
    assert server.contact_recipient_for_topic("orders") == "nalayakstoresupport@gmail.com"
    assert server.contact_recipient_for_topic("custom") == "nalayakfounders@gmail.com"
    assert server.contact_recipient_for_topic("general") == "nalayakfounders@gmail.com"


def test_email_otp_still_uses_existing_sender(monkeypatch):
    class Collection:
        def __init__(self):
            self.document = None

        async def create_index(self, *args, **kwargs):
            return None

        async def find_one(self, *args, **kwargs):
            return None

        async def replace_one(self, query, document, **kwargs):
            self.document = document

    collection = Collection()

    class Database:
        def __getitem__(self, _name):
            return collection

    send = AsyncMock()
    monkeypatch.setattr(server, "db", Database())
    monkeypatch.setattr(server, "send_email", send)
    monkeypatch.setattr(server, "RESEND_API_KEY", "configured-test-key")
    monkeypatch.setattr(server, "EMAIL_FROM_ADDRESS", "hello@nalayak.store")
    monkeypatch.setenv("EMAIL_FROM_ADDRESS", "hello@nalayak.store")
    monkeypatch.setattr(server, "email_otp_digest", lambda email, code: f"{email}:{code}")

    result = asyncio.run(
        server.send_email_otp(
            server.SendEmailOTPRequest(email="test@example.com")
        )
    )

    assert result["success"] is True
    send.assert_awaited_once()
    assert send.await_args.kwargs["to"] == "test@example.com"
    assert re.search(r"\b\d{6}\b", send.await_args.kwargs["html"])


def test_stale_event_claim_retries_with_same_provider_idempotency_key(monkeypatch):
    class Response:
        def __init__(self, rows):
            self.status_code = 200
            self._rows = rows

        def json(self):
            return self._rows

    class Client:
        def __init__(self):
            self.patch_request = None

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, *args, **kwargs):
            return Response([])

        async def get(self, *args, **kwargs):
            stale_time = datetime.now(timezone.utc) - timedelta(minutes=10)
            return Response([{
                "status": "sending",
                "attempts": 1,
                "updated_at": stale_time.isoformat(),
            }])

        async def patch(self, *args, **kwargs):
            self.patch_request = kwargs
            return Response([{"status": "sending"}])

    client = Client()
    monkeypatch.setattr(server, "supabase_rest_headers", lambda: {})
    monkeypatch.setattr(
        server,
        "supabase_rest_url",
        lambda: "https://supabase.example.invalid/rest/v1",
    )
    monkeypatch.setattr(server._httpx, "AsyncClient", lambda **kwargs: client)

    claimed = asyncio.run(
        server._claim_transactional_email_event(
            event_key="nly-test-event",
            order_id="NLO-1111",
            event_type="order_placed",
            audience="customer",
        )
    )

    assert claimed is True
    assert client.patch_request["params"]["status"] == "eq.sending"
    assert client.patch_request["json"]["attempts"] == 2
