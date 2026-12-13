import asyncio
import base64
import hashlib
import hmac
import uuid

import cashfree
import pytest
from cashfree import order_is_paid, verify_webhook_signature


def test_cashfree_webhook_signature_uses_exact_raw_body_and_timestamp(monkeypatch):
    secret = "test-cashfree-secret"
    body = b'{"type":"PAYMENT_SUCCESS_WEBHOOK","data":{"order":{"order_id":"NLO-1234"}}}'
    timestamp = "1796910000"
    signature = base64.b64encode(
        hmac.new(
            secret.encode(),
            timestamp.encode() + body,
            hashlib.sha256,
        ).digest()
    ).decode()
    monkeypatch.setenv("CASHFREE_CLIENT_SECRET", secret)
    monkeypatch.setenv("CASHFREE_ENV", "production")

    assert verify_webhook_signature(body, timestamp, signature)
    assert not verify_webhook_signature(body + b" ", timestamp, signature)
    assert not verify_webhook_signature(body, timestamp, "")


def test_cashfree_sandbox_webhook_uses_sandbox_secret(monkeypatch):
    body = b'{"type":"PAYMENT_SUCCESS_WEBHOOK"}'
    timestamp = "1796910000"
    secret = "sandbox-secret"
    signature = base64.b64encode(
        hmac.new(
            secret.encode(),
            timestamp.encode() + body,
            hashlib.sha256,
        ).digest()
    ).decode()
    monkeypatch.setenv("CASHFREE_ENV", "sandbox")
    monkeypatch.setenv("CASHFREE_CLIENT_SECRET", "production-secret")
    monkeypatch.setenv("CASHFREE_SANDBOX_CLIENT_SECRET", secret)

    assert verify_webhook_signature(body, timestamp, signature)


def test_cashfree_order_is_paid_only_for_matching_inr_amount():
    provider_order = {
        "order_status": "PAID",
        "order_amount": 1499,
        "order_currency": "INR",
    }

    assert order_is_paid(provider_order, 1499)
    assert not order_is_paid(provider_order, 1500)
    assert not order_is_paid({**provider_order, "order_currency": "USD"}, 1499)
    assert not order_is_paid({**provider_order, "order_status": "ACTIVE"}, 1499)


def test_cashfree_order_creation_sends_idempotency_key_and_order_tags(monkeypatch):
    async def run():
        key = str(uuid.uuid4())
        request = {}

        class FakeResponse:
            status_code = 200

            @staticmethod
            def json():
                return {"payment_session_id": "test-session"}

        class FakeClient:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            async def request(self, method, url, **kwargs):
                request.update(method=method, url=url, **kwargs)
                return FakeResponse()

        monkeypatch.setenv("CASHFREE_CLIENT_ID", "test-id")
        monkeypatch.setenv("CASHFREE_CLIENT_SECRET", "test-secret")
        monkeypatch.setenv("CASHFREE_ENV", "production")
        monkeypatch.setattr(cashfree.httpx, "AsyncClient", lambda **kwargs: FakeClient())

        result = await cashfree.create_order(
            order_id="NLO-TEST-ORDER",
            amount=599,
            customer={
                "id": "member-7",
                "name": "Test Member",
                "email": "member@example.com",
                "phone": "+919876543210",
            },
            return_url="https://nalayak.store/cart",
            idempotency_key=key,
            order_tags={"checkout_fingerprint": "a" * 64},
        )

        assert result["payment_session_id"] == "test-session"
        assert request["method"] == "POST"
        assert request["url"] == "https://api.cashfree.com/pg/orders"
        assert request["headers"]["x-idempotency-key"] == key
        assert request["json"]["order_tags"] == {
            "checkout_fingerprint": "a" * 64,
        }

    asyncio.run(run())


def test_cashfree_sandbox_order_uses_sandbox_credentials_and_endpoint(monkeypatch):
    async def run():
        request = {}

        class FakeResponse:
            status_code = 200

            @staticmethod
            def json():
                return {"payment_session_id": "sandbox-session"}

        class FakeClient:
            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                return False

            async def request(self, method, url, **kwargs):
                request.update(method=method, url=url, **kwargs)
                return FakeResponse()

        monkeypatch.setenv("CASHFREE_CLIENT_ID", "production-id")
        monkeypatch.setenv("CASHFREE_CLIENT_SECRET", "production-secret")
        monkeypatch.setenv("CASHFREE_SANDBOX_CLIENT_ID", "sandbox-id")
        monkeypatch.setenv("CASHFREE_SANDBOX_CLIENT_SECRET", "sandbox-secret")
        monkeypatch.setenv("CASHFREE_ENV", "sandbox")
        monkeypatch.setattr(cashfree.httpx, "AsyncClient", lambda **kwargs: FakeClient())

        result = await cashfree.create_order(
            order_id="NLO-SANDBOX-TEST",
            amount=599,
            customer={
                "id": "member-7",
                "name": "Test Member",
                "email": "member@example.com",
                "phone": "+919876543210",
            },
            return_url="https://nalayak.store/cart",
        )

        assert result["payment_session_id"] == "sandbox-session"
        assert request["url"] == "https://sandbox.cashfree.com/pg/orders"
        assert request["headers"]["x-client-id"] == "sandbox-id"
        assert request["headers"]["x-client-secret"] == "sandbox-secret"

    asyncio.run(run())


def test_cashfree_sandbox_does_not_fall_back_to_production_credentials(monkeypatch):
    monkeypatch.setenv("CASHFREE_CLIENT_ID", "production-id")
    monkeypatch.setenv("CASHFREE_CLIENT_SECRET", "production-secret")
    monkeypatch.delenv("CASHFREE_SANDBOX_CLIENT_ID", raising=False)
    monkeypatch.delenv("CASHFREE_SANDBOX_CLIENT_SECRET", raising=False)
    monkeypatch.setenv("CASHFREE_ENV", "sandbox")

    with pytest.raises(cashfree.CashfreeError) as error:
        cashfree._credentials()
    assert str(error.value) == "Cashfree sandbox credentials are not configured"
