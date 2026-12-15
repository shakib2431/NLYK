import asyncio
import hmac
import math
import os
import re
import time
from typing import Any, Dict, Optional
from urllib.parse import quote

import httpx


API_BASE = "https://apiv2.shiprocket.in/v1/external"
TOKEN_TTL_SECONDS = 9 * 24 * 60 * 60
_cached_token: Optional[str] = None
_token_expires_at = 0.0
_token_lock = asyncio.Lock()


class ShiprocketError(Exception):
    def __init__(
        self,
        message: str,
        status_code: Optional[int] = None,
        outcome_uncertain: bool = False,
    ):
        super().__init__(message)
        self.status_code = status_code
        self.outcome_uncertain = outcome_uncertain


def shipment_configuration():
    email = os.getenv("SHIPROCKET_EMAIL", "").strip()
    password = os.getenv("SHIPROCKET_PASSWORD", "").strip()
    pickup_location = os.getenv("SHIPROCKET_PICKUP_LOCATION", "").strip()
    required_package_values = {
        "SHIPROCKET_ITEM_WEIGHT_KG": os.getenv("SHIPROCKET_ITEM_WEIGHT_KG", "").strip(),
        "SHIPROCKET_PACKAGE_LENGTH_CM": os.getenv("SHIPROCKET_PACKAGE_LENGTH_CM", "").strip(),
        "SHIPROCKET_PACKAGE_BREADTH_CM": os.getenv("SHIPROCKET_PACKAGE_BREADTH_CM", "").strip(),
        "SHIPROCKET_PACKAGE_HEIGHT_CM": os.getenv("SHIPROCKET_PACKAGE_HEIGHT_CM", "").strip(),
    }
    if not email or not password or not pickup_location:
        raise ShiprocketError("Shiprocket credentials or pickup location are not configured")
    if not all(required_package_values.values()):
        raise ShiprocketError("Shiprocket package dimensions and item weight are not configured")
    try:
        package = {
            "item_weight": float(required_package_values["SHIPROCKET_ITEM_WEIGHT_KG"]),
            "length": float(required_package_values["SHIPROCKET_PACKAGE_LENGTH_CM"]),
            "breadth": float(required_package_values["SHIPROCKET_PACKAGE_BREADTH_CM"]),
            "height": float(required_package_values["SHIPROCKET_PACKAGE_HEIGHT_CM"]),
        }
    except ValueError as error:
        raise ShiprocketError("Shiprocket package configuration must be numeric") from error
    if any(not math.isfinite(value) or value <= 0 for value in package.values()):
        raise ShiprocketError("Shiprocket package dimensions and weight must be positive")
    return email, password, pickup_location, package


async def _login(force: bool = False, rejected_token: Optional[str] = None) -> str:
    global _cached_token, _token_expires_at

    if (
        not force
        and _cached_token
        and _token_expires_at > time.monotonic()
    ):
        return _cached_token

    async with _token_lock:
        if (
            _cached_token
            and _token_expires_at > time.monotonic()
            and (not force or _cached_token != rejected_token)
        ):
            return _cached_token

        email, password, _, _ = shipment_configuration()
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.post(
                    f"{API_BASE}/auth/login",
                    json={"email": email, "password": password},
                )
        except httpx.HTTPError as error:
            raise ShiprocketError("Shiprocket authentication request failed") from error

        if response.status_code >= 400:
            raise ShiprocketError(
                f"Shiprocket authentication failed (HTTP {response.status_code})",
                status_code=response.status_code,
            )
        try:
            token = response.json().get("token")
        except (ValueError, AttributeError) as error:
            raise ShiprocketError(
                "Shiprocket returned an invalid authentication response"
            ) from error
        if not isinstance(token, str) or not token:
            raise ShiprocketError("Shiprocket authentication response omitted its token")

        _cached_token = token
        _token_expires_at = time.monotonic() + TOKEN_TTL_SECONDS
        return token


async def test_connection() -> int:
    await _login()
    return max(0, int(_token_expires_at - time.monotonic()))


async def _api_request(
    method: str,
    path: str,
    payload=None,
    params=None,
):
    global _cached_token, _token_expires_at
    mutating = method.upper() not in {"GET", "HEAD"}

    for attempt in range(2):
        token = await _login(
            force=attempt > 0,
            rejected_token=_cached_token if attempt > 0 else None,
        )
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                response = await client.request(
                    method,
                    f"{API_BASE}{path}",
                    headers={
                        "Authorization": f"Bearer {token}",
                        "Accept": "application/json",
                    },
                    json=payload,
                    params=params,
                )
        except httpx.HTTPError as error:
            raise ShiprocketError(
                "Shiprocket request failed",
                outcome_uncertain=mutating,
            ) from error

        if response.status_code == 401 and attempt == 0:
            async with _token_lock:
                if _cached_token == token:
                    _cached_token = None
                    _token_expires_at = 0.0
            continue
        if response.status_code >= 400:
            if response.status_code == 403:
                message = (
                    "Shiprocket API permission denied (HTTP 403); check API user module permissions"
                )
            else:
                message = (
                    f"Shiprocket rejected the request with status {response.status_code}"
                )
            raise ShiprocketError(
                message,
                status_code=response.status_code,
                outcome_uncertain=mutating
                and (response.status_code == 408 or response.status_code >= 500),
            )
        if response.status_code == 204 or not response.content:
            return {}
        try:
            data = response.json()
        except ValueError as error:
            raise ShiprocketError(
                "Shiprocket returned an invalid response",
                status_code=response.status_code,
                outcome_uncertain=mutating,
            ) from error
        if not isinstance(data, dict):
            raise ShiprocketError(
                "Shiprocket returned an invalid response",
                status_code=response.status_code,
                outcome_uncertain=mutating,
            )
        return data

    raise ShiprocketError(
        "Shiprocket authentication was rejected after token renewal",
        status_code=401,
    )


def _customer_name(name: str):
    parts = str(name or "").strip().split(maxsplit=1)
    if not parts:
        raise ShiprocketError("Order customer name is missing")
    return parts[0], parts[1] if len(parts) > 1 else ""


def _phone_number(value: str) -> str:
    digits = re.sub(r"\D", "", str(value or ""))
    if len(digits) > 10:
        digits = digits[-10:]
    if len(digits) != 10:
        raise ShiprocketError("Order customer phone must contain a valid 10-digit number")
    return digits


def _order_items(order: Dict[str, Any]):
    items = order.get("items")
    if not isinstance(items, list) or not items:
        raise ShiprocketError("Order has no shippable items")
    result = []
    quantity = 0
    for item in items:
        try:
            units = int(item.get("qty"))
            price = int(item.get("price"))
        except (AttributeError, TypeError, ValueError) as error:
            raise ShiprocketError("Order item quantity or price is invalid") from error
        if units <= 0 or price < 0:
            raise ShiprocketError("Order item quantity or price is invalid")
        quantity += units
        name = str(item.get("name") or "").strip()
        if not name:
            raise ShiprocketError("Order item name is missing")
        sku = "-".join(
            part for part in (
                str(item.get("slug") or ""),
                str(item.get("size") or ""),
                str(item.get("color") or ""),
            ) if part
        ) or name
        result.append({
            "name": name,
            "sku": sku,
            "units": units,
            "selling_price": price,
        })
    return result, quantity


async def create_order(order: Dict[str, Any]) -> Dict[str, Any]:
    _, _, pickup_location, package = shipment_configuration()
    items, quantity = _order_items(order)
    first_name, last_name = _customer_name(order.get("name"))
    pincode = str(order.get("shipping_pincode") or "").strip()
    if not re.fullmatch(r"\d{6}", pincode):
        raise ShiprocketError("Order shipping PIN code must contain six digits")
    try:
        gross_subtotal = int(order.get("subtotal"))
        discount = int(order.get("discount_amount") or 0)
        shipping = int(order.get("shipping") or 0)
    except (TypeError, ValueError) as error:
        raise ShiprocketError("Order totals are invalid") from error
    subtotal = gross_subtotal - discount
    if subtotal < 0 or shipping < 0:
        raise ShiprocketError("Order totals are invalid")

    payload = {
        "order_id": str(order["order_id"]),
        "order_date": str(order.get("created_at") or "")[:19].replace("T", " "),
        "pickup_location": pickup_location,
        "billing_customer_name": first_name,
        "billing_last_name": last_name,
        "billing_address": order["shipping_address"],
        "billing_city": order["shipping_city"],
        "billing_pincode": int(pincode),
        "billing_state": order["shipping_state"],
        "billing_country": "India",
        "billing_email": order["email"],
        "billing_phone": _phone_number(order["phone"]),
        "shipping_is_billing": True,
        "order_items": items,
        "payment_method": (
            "COD"
            if order.get("payment_method") == "Cash on Delivery (COD)"
            else "Prepaid"
        ),
        "shipping_charges": shipping,
        "total_discount": discount,
        "sub_total": subtotal,
        "length": package["length"],
        "breadth": package["breadth"],
        "height": package["height"],
        "weight": package["item_weight"] * quantity,
    }
    response = await _api_request("POST", "/orders/create/adhoc", payload=payload)
    data = response.get("data") or response
    if not isinstance(data, dict) or not data.get("order_id") or not data.get("shipment_id"):
        raise ShiprocketError(
            "Shiprocket order response omitted order or shipment ID",
            outcome_uncertain=True,
        )
    return data


async def list_couriers(
    pickup_pincode: str,
    delivery_pincode: str,
    weight: float,
    shiprocket_order_id: Optional[int] = None,
    package: Optional[Dict[str, float]] = None,
    declared_value: Optional[int] = None,
):
    params = {
        "pickup_postcode": pickup_pincode,
        "delivery_postcode": delivery_pincode,
        "weight": weight,
        "cod": 0,
    }
    if shiprocket_order_id:
        params["order_id"] = shiprocket_order_id
    if package:
        params.update({
            "length": package["length"],
            "breadth": package["breadth"],
            "height": package["height"],
        })
    if declared_value is not None:
        params["declared_value"] = declared_value
    response = await _api_request("GET", "/courier/serviceability/", params=params)
    data = response.get("data") or {}
    return data.get("available_courier_companies") or []


async def assign_awb(shipment_id: int, courier_id: int):
    response = await _api_request(
        "POST",
        "/courier/assign/awb",
        payload={"shipment_id": shipment_id, "courier_id": courier_id},
    )
    data = response.get("response") or response.get("data") or response
    awb = data.get("data") or data
    if not awb.get("awb_code"):
        raise ShiprocketError("Shiprocket did not assign an AWB", outcome_uncertain=True)
    return awb


async def generate_label(shipment_id: int):
    response = await _api_request(
        "POST",
        "/courier/generate/label",
        payload={"shipment_id": [shipment_id]},
    )
    label = response.get("label_url")
    if not label:
        data = response.get("data") or {}
        label = data.get("label_url")
    if not label:
        raise ShiprocketError(
            "Shiprocket did not return a label URL",
            outcome_uncertain=True,
        )
    return label


async def schedule_pickup(shipment_id: int, retry: bool = False):
    payload = {"shipment_id": [shipment_id]}
    if retry:
        payload["status"] = "retry"
    response = await _api_request(
        "POST",
        "/courier/generate/pickup",
        payload=payload,
    )
    if (
        isinstance(response, dict)
        and "pickup_status" in response
        and response["pickup_status"] not in (1, "1", True)
    ):
        raise ShiprocketError(
            "Shiprocket rejected the pickup request",
            outcome_uncertain=False,
        )
    return response


async def cancel_order(shiprocket_order_id: int):
    response = await _api_request(
        "POST",
        "/orders/cancel",
        payload={"ids": [shiprocket_order_id]},
    )
    if (
        isinstance(response, dict)
        and (
            response.get("success") is False
            or (
                isinstance(response.get("status_code"), int)
                and response["status_code"] >= 400
            )
        )
    ):
        raise ShiprocketError(
            "Shiprocket rejected the cancellation request",
            outcome_uncertain=False,
        )
    return response


async def find_order_by_channel_id(channel_order_id: str):
    response = await _api_request(
        "GET",
        "/orders",
        params={"search": channel_order_id, "page": 1, "per_page": 100},
    )
    orders = response.get("data") or []
    if not isinstance(orders, list):
        return []
    return [
        order for order in orders
        if isinstance(order, dict)
        and str(order.get("channel_order_id") or "") == channel_order_id
    ]


async def track_awb(awb: str):
    if not awb or not re.fullmatch(r"[A-Za-z0-9-]{1,64}", awb):
        raise ShiprocketError("A valid AWB is required for tracking")
    return await _api_request("GET", f"/courier/track/awb/{quote(awb, safe='')}")


def verify_webhook_key(key: str) -> bool:
    expected = os.getenv("SHIPROCKET_WEBHOOK_SECRET", "").strip()
    return bool(expected and key and hmac.compare_digest(expected, key))
