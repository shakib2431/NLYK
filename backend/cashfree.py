import base64
import hashlib
import hmac
import os
from decimal import Decimal, InvalidOperation
from typing import Any, Dict, Optional

import httpx


class CashfreeError(Exception):
    pass


def _environment_settings():
    environment = os.getenv("CASHFREE_ENV", "production").strip().lower()
    if environment == "production":
        base_url = "https://api.cashfree.com/pg"
    elif environment == "sandbox":
        base_url = "https://sandbox.cashfree.com/pg"
    else:
        raise CashfreeError("CASHFREE_ENV must be production or sandbox")
    return environment, base_url


def _credentials():
    environment, base_url = _environment_settings()
    prefix = "CASHFREE_SANDBOX_" if environment == "sandbox" else "CASHFREE_"
    client_id = os.getenv(f"{prefix}CLIENT_ID", "").strip()
    client_secret = os.getenv(f"{prefix}CLIENT_SECRET", "").strip()
    if not client_id or not client_secret:
        raise CashfreeError(
            f"Cashfree {environment} credentials are not configured"
        )

    return client_id, client_secret, base_url


async def cashfree_request(
    method: str,
    path: str,
    payload=None,
    idempotency_key: Optional[str] = None,
):
    client_id, client_secret, base_url = _credentials()
    headers = {
        "x-client-id": client_id,
        "x-client-secret": client_secret,
        "x-api-version": os.getenv("CASHFREE_API_VERSION", "2026-01-01"),
        "accept": "application/json",
    }
    if idempotency_key:
        headers["x-idempotency-key"] = idempotency_key

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.request(
                method,
                f"{base_url}{path}",
                headers=headers,
                json=payload,
            )
    except httpx.HTTPError as error:
        raise CashfreeError("Cashfree request failed") from error

    if response.status_code >= 400:
        raise CashfreeError(
            f"Cashfree rejected the request with status {response.status_code}"
        )

    try:
        return response.json()
    except ValueError as error:
        raise CashfreeError("Cashfree returned an invalid response") from error


async def create_order(
    order_id: str,
    amount: int,
    customer: Dict[str, Any],
    return_url: str,
    idempotency_key: Optional[str] = None,
    order_tags: Optional[Dict[str, str]] = None,
):
    payload = {
        "order_id": order_id,
        "order_amount": amount,
        "order_currency": "INR",
        "customer_details": {
            "customer_id": str(customer["id"]),
            "customer_name": customer["name"],
            "customer_email": customer["email"],
            "customer_phone": customer["phone"],
        },
        "order_meta": {"return_url": return_url},
    }
    if order_tags:
        payload["order_tags"] = order_tags
    return await cashfree_request(
        "POST",
        "/orders",
        payload,
        idempotency_key=idempotency_key,
    )


async def get_order(order_id: str):
    return await cashfree_request("GET", f"/orders/{order_id}")


async def get_payments(order_id: str):
    return await cashfree_request("GET", f"/orders/{order_id}/payments")


def order_is_paid(provider_order: Dict[str, Any], expected_amount: int) -> bool:
    if provider_order.get("order_status") != "PAID":
        return False
    try:
        amount = Decimal(str(provider_order.get("order_amount")))
    except (InvalidOperation, TypeError):
        return False
    return amount == Decimal(expected_amount) and provider_order.get("order_currency") == "INR"


def verify_webhook_signature(raw_body: bytes, timestamp: str, signature: str) -> bool:
    try:
        environment, _ = _environment_settings()
    except CashfreeError:
        return False
    prefix = "CASHFREE_SANDBOX_" if environment == "sandbox" else "CASHFREE_"
    secret = os.getenv(f"{prefix}CLIENT_SECRET", "").strip()
    if not secret or not timestamp or not signature:
        return False

    signed_payload = timestamp.encode("utf-8") + raw_body
    expected = base64.b64encode(
        hmac.new(
            secret.encode("utf-8"),
            signed_payload,
            hashlib.sha256,
        ).digest()
    ).decode("ascii")
    return hmac.compare_digest(expected, signature)
