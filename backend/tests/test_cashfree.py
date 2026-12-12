import base64
import hashlib
import hmac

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

    assert verify_webhook_signature(body, timestamp, signature)
    assert not verify_webhook_signature(body + b" ", timestamp, signature)
    assert not verify_webhook_signature(body, timestamp, "")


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
