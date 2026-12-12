import hmac
import os
from typing import Any, Dict

import httpx


API_BASE = "https://apiv2.shiprocket.in/v1/external"


class ShiprocketError(Exception):
    pass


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
    if any(value <= 0 for value in package.values()):
        raise ShiprocketError("Shiprocket package dimensions and weight must be positive")
    return email, password, pickup_location, package


async def _api_request(method: str, path: str, token: str, payload=None, params=None):
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.request(
                method,
                f"{API_BASE}{path}",
                headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
                json=payload,
                params=params,
            )
    except httpx.HTTPError as error:
        raise ShiprocketError("Shiprocket request failed") from error

    if response.status_code >= 400:
        raise ShiprocketError(
            f"Shiprocket rejected the request with status {response.status_code}"
        )
    try:
        return response.json()
    except ValueError as error:
        raise ShiprocketError("Shiprocket returned an invalid response") from error


async def _login() -> str:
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
        raise ShiprocketError("Shiprocket authentication failed")
    try:
        token = response.json().get("token")
    except ValueError as error:
        raise ShiprocketError("Shiprocket returned an invalid authentication response") from error
    if not token:
        raise ShiprocketError("Shiprocket authentication response omitted its token")
    return token


async def create_order(order: Dict[str, Any]) -> Dict[str, Any]:
    _, _, pickup_location, package = shipment_configuration()
    token = await _login()
    quantity = sum(max(1, int(item.get("qty") or 1)) for item in order.get("items", []))
    payload = {
        "order_id": order["order_id"],
        "order_date": str(order["created_at"])[:19].replace("T", " "),
        "pickup_location": pickup_location,
        "billing_customer_name": order["name"],
        "billing_last_name": "",
        "billing_address": order["shipping_address"],
        "billing_city": order["shipping_city"],
        "billing_pincode": order["shipping_pincode"],
        "billing_state": order["shipping_state"],
        "billing_country": "India",
        "billing_email": order["email"],
        "billing_phone": order["phone"],
        "shipping_is_billing": True,
        "order_items": [
            {
                "name": item["name"],
                "sku": "-".join(
                    part for part in (
                        str(item.get("slug") or ""),
                        str(item.get("size") or ""),
                        str(item.get("color") or ""),
                    ) if part
                ) or str(item["name"]),
                "units": max(1, int(item.get("qty") or 1)),
                "selling_price": float(item["price"]),
            }
            for item in order.get("items", [])
        ],
        "payment_method": "Prepaid",
        "sub_total": float(order["total"]),
        "length": package["length"],
        "breadth": package["breadth"],
        "height": package["height"],
        "weight": package["item_weight"] * quantity,
    }
    response = await _api_request("POST", "/orders/create/adhoc", token, payload=payload)
    data = response.get("data") or response
    if not data.get("order_id") or not data.get("shipment_id"):
        raise ShiprocketError("Shiprocket order response omitted order or shipment ID")
    return data


async def list_couriers(pickup_pincode: str, delivery_pincode: str, weight: float):
    token = await _login()
    response = await _api_request(
        "GET",
        "/courier/serviceability/",
        token,
        params={
            "pickup_postcode": pickup_pincode,
            "delivery_postcode": delivery_pincode,
            "weight": weight,
            "cod": 0,
        },
    )
    data = response.get("data") or {}
    return data.get("available_courier_companies") or []


async def assign_awb(shipment_id: int, courier_id: int):
    token = await _login()
    response = await _api_request(
        "POST",
        "/courier/assign/awb",
        token,
        payload={"shipment_id": shipment_id, "courier_id": courier_id},
    )
    data = response.get("response") or response.get("data") or response
    awb = data.get("data") or data
    if not awb.get("awb_code"):
        raise ShiprocketError("Shiprocket did not assign an AWB")
    return awb


async def generate_label(shipment_id: int):
    token = await _login()
    response = await _api_request(
        "POST",
        "/courier/generate/label",
        token,
        payload={"shipment_id": [shipment_id]},
    )
    label = response.get("label_url")
    if not label:
        data = response.get("data") or {}
        label = data.get("label_url")
    if not label:
        raise ShiprocketError("Shiprocket did not return a label URL")
    return label


async def schedule_pickup(shipment_id: int):
    token = await _login()
    return await _api_request(
        "POST",
        "/courier/generate/pickup",
        token,
        payload={"shipment_id": [shipment_id]},
    )


def verify_webhook_key(key: str) -> bool:
    expected = os.getenv("SHIPROCKET_WEBHOOK_SECRET", "").strip()
    return bool(expected and key and hmac.compare_digest(expected, key))
