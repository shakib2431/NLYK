"""
NALAYAK STUDIOS — ADMIN STUDIO & CATALOGUE ROUTER
Complete Shopify-style e-commerce administration and public storefront endpoints.
"""

import asyncio
import hmac
import logging
import math
import os
import re
import shutil
import threading
import time
import uuid
from datetime import datetime, time as datetime_time, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, Request, UploadFile
from pydantic import BaseModel, Field

from catalog_db import catalog_store

router = APIRouter(tags=["Admin Studio & Catalog"])
logger = logging.getLogger(__name__)

ROOT_DIR = Path(__file__).parent.parent
UPLOADS_DIR = ROOT_DIR / "frontend" / "public" / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
_ADMIN_LOGIN_ATTEMPTS: Dict[str, Dict[str, float]] = {}
_ADMIN_LOGIN_ATTEMPTS_LOCK = threading.Lock()
_ADMIN_LOGIN_WINDOW_SECONDS = 15 * 60
_ADMIN_LOGIN_LOCK_SECONDS = 15 * 60
_ADMIN_LOGIN_MAX_FAILURES = 5


def _admin_login_retry_after(client_id: str) -> int:
    now = time.monotonic()
    with _ADMIN_LOGIN_ATTEMPTS_LOCK:
        attempt = _ADMIN_LOGIN_ATTEMPTS.get(client_id)
        if not attempt:
            return 0
        if now - attempt["last_failure"] >= _ADMIN_LOGIN_WINDOW_SECONDS:
            _ADMIN_LOGIN_ATTEMPTS.pop(client_id, None)
            return 0
        retry_at = max(attempt["next_allowed_at"], attempt["locked_until"])
        return max(0, math.ceil(retry_at - now))


def _record_admin_login_failure(client_id: str) -> int:
    now = time.monotonic()
    with _ADMIN_LOGIN_ATTEMPTS_LOCK:
        attempt = _ADMIN_LOGIN_ATTEMPTS.get(client_id)
        if not attempt or now - attempt["last_failure"] >= _ADMIN_LOGIN_WINDOW_SECONDS:
            attempt = {
                "failures": 0,
                "last_failure": now,
                "next_allowed_at": 0,
                "locked_until": 0,
            }
        attempt["failures"] += 1
        attempt["last_failure"] = now
        if attempt["failures"] >= _ADMIN_LOGIN_MAX_FAILURES:
            attempt["locked_until"] = now + _ADMIN_LOGIN_LOCK_SECONDS
            attempt["next_allowed_at"] = attempt["locked_until"]
        else:
            attempt["next_allowed_at"] = now + min(
                2 ** (attempt["failures"] - 1),
                8,
            )
        _ADMIN_LOGIN_ATTEMPTS[client_id] = attempt
        return max(0, math.ceil(attempt["next_allowed_at"] - now))


def _clear_admin_login_failures(client_id: str) -> None:
    with _ADMIN_LOGIN_ATTEMPTS_LOCK:
        _ADMIN_LOGIN_ATTEMPTS.pop(client_id, None)


# ── ADMIN AUTHENTICATION DEPENDENCY ──────────────────────────────────────────

def verify_admin(
    x_admin_session: Optional[str] = Header(None, alias="X-Admin-Session"),
    authorization: Optional[str] = Header(None, alias="Authorization"),
) -> Dict[str, Any]:
    """Validates an expiring admin session."""
    token = None
    if isinstance(x_admin_session, str) and x_admin_session.strip():
        token = x_admin_session.strip()
    elif isinstance(authorization, str) and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()

    if token:
        sess = catalog_store.validate_admin_session(token)
        if sess:
            return {"admin_identity": sess["admin_identity"], "token": token, "type": "session"}

    raise HTTPException(status_code=401, detail="unauthorized")


# ── INPUT MODELS ─────────────────────────────────────────────────────────────

class AdminLoginInput(BaseModel):
    key: str = Field(..., min_length=1, max_length=256)


class ProductVariantInput(BaseModel):
    id: Optional[str] = None
    sku: Optional[str] = None
    size: str
    color_name: str
    color_hex: str = "#0a0a0a"
    stock: int = Field(default=0, ge=0)
    price_override: Optional[int] = None


class ProductInput(BaseModel):
    slug: Optional[str] = None
    name: str
    kicker: Optional[str] = "NALAYAK HEAVYWEIGHT"
    price: int = Field(..., ge=0)
    compareAt: Optional[int] = None
    cost_price: Optional[int] = None
    category: str = "tees"
    gender: str = "unisex"
    badge: Optional[str] = None
    desc: Optional[str] = ""
    fit: Optional[str] = "Oversized boxy drop-shoulder cut."
    composition: Optional[str] = "100% Combed Heavyweight Cotton."
    care: Optional[str] = "Cold machine wash inside out. Dry in shade."
    story: Optional[str] = ""
    images: List[str] = Field(default_factory=list)
    modelUrl: Optional[str] = None
    spinImages: List[str] = Field(default_factory=list)
    colorImages: Optional[Dict[str, str]] = Field(default_factory=dict)
    colors: List[Dict[str, Any]] = Field(default_factory=list)
    sizes: List[str] = Field(default_factory=lambda: ["XS", "S", "M", "L", "XL"])
    variants: Optional[List[ProductVariantInput]] = None
    stock: Optional[int] = 0
    status: str = "active"
    newArrival: bool = False
    bestSeller: bool = False
    featured: bool = False
    tags: List[str] = Field(default_factory=list)


class InventoryBatchUpdateInput(BaseModel):
    updates: List[Dict[str, Any]]


class CollectionInput(BaseModel):
    slug: str
    title: str
    kicker: Optional[str] = "COLLECTION"
    desc: Optional[str] = ""
    image: Optional[str] = ""
    products: List[str] = Field(default_factory=list)
    isActive: bool = True


class DiscountInput(BaseModel):
    code: str
    discount_type: str = "percentage"
    value: float = Field(..., gt=0)
    min_order_amount: float = Field(default=0, ge=0)
    max_discount: Optional[float] = None
    usage_limit: Optional[int] = None
    is_active: bool = True
    valid_from: Optional[str] = None
    valid_to: Optional[str] = None
    description: Optional[str] = ""


class StorefrontContentInput(BaseModel):
    content: Dict[str, Any]


class CouponValidationInput(BaseModel):
    code: str
    subtotal: int


class OrderFulfillmentInput(BaseModel):
    status: str
    courier_name: Optional[str] = None
    tracking_number: Optional[str] = None
    notes: Optional[str] = None


# ── PUBLIC STOREFRONT CATALOG ENDPOINTS ───────────────────────────────────────

@router.get("/catalog/products")
async def get_public_products(
    category: Optional[str] = None,
    gender: Optional[str] = None,
    search: Optional[str] = None,
    new_arrival: Optional[bool] = Query(None, alias="newArrival"),
    best_seller: Optional[bool] = Query(None, alias="bestSeller"),
    featured: Optional[bool] = Query(None, alias="featured"),
    sort: Optional[str] = None,
):
    """
    Public API returning active products with filtering and sorting.
    """
    prods = catalog_store.list_products(
        category=category,
        gender=gender,
        status="active",
        search=search,
        is_new_arrival=new_arrival,
        is_best_seller=best_seller,
        is_featured=featured,
        include_drafts=False,
    )

    if sort == "price-asc":
        prods.sort(key=lambda x: x.get("price", 0))
    elif sort == "price-desc":
        prods.sort(key=lambda x: x.get("price", 0), reverse=True)
    elif sort == "newest":
        prods.sort(key=lambda x: 1 if x.get("newArrival") else 0, reverse=True)
    elif sort == "popular":
        prods.sort(key=lambda x: 1 if x.get("bestSeller") else 0, reverse=True)

    return {"products": prods, "total": len(prods)}


@router.get("/catalog/products/{slug_or_id}")
async def get_public_product_detail(slug_or_id: str):
    """
    Get full detail for a single product by slug or id.
    """
    prod = catalog_store.get_product(slug_or_id)
    if not prod or prod.get("status") == "archived":
        raise HTTPException(status_code=404, detail="product_not_found")
    return {"product": prod}


@router.get("/catalog/collections")
async def get_public_collections():
    """
    Get all active collections.
    """
    cols = [c for c in catalog_store.list_collections() if c.get("isActive", True)]
    return {"collections": cols}


@router.get("/catalog/categories")
async def get_public_categories():
    """
    Get all active categories for storefront navigation and mega-menu.
    """
    cats = catalog_store.list_categories(include_inactive=False)
    return {"categories": cats}


@router.get("/catalog/collections/{slug}")
async def get_public_collection_detail(slug: str):
    """
    Get collection metadata and its associated products.
    """
    col = catalog_store.get_collection(slug)
    if not col:
        raise HTTPException(status_code=404, detail="collection_not_found")

    product_slugs = col.get("products", [])
    collection_products = []
    for s in product_slugs:
        p = catalog_store.get_product(s)
        if p and p.get("status") == "active":
            collection_products.append(p)

    return {"collection": col, "products": collection_products}


@router.get("/catalog/content")
async def get_public_storefront_content():
    """
    Returns public homepage content, announcements, and banners.
    """
    return {"content": catalog_store.get_storefront_content()}


@router.post("/discounts/validate")
async def validate_discount_code(input: CouponValidationInput):
    """
    Public coupon validation for the cart and checkout.
    """
    valid, discount_amount, message = catalog_store.validate_discount(input.code, input.subtotal)
    return {
        "valid": valid,
        "code": input.code.strip().upper(),
        "discount": discount_amount,
        "message": message,
    }


# ── ADMIN AUTHENTICATION ENDPOINTS ───────────────────────────────────────────

@router.post("/admin/login")
async def admin_login(input: AdminLoginInput, request: Request):
    """
    Exchanges the server-side passkey for a short-lived admin session.
    """
    key = (input.key or "").strip()
    expected_key = (os.environ.get("ADMIN_PASSKEY") or "").strip()
    if not expected_key:
        expected_key = (os.environ.get("ADMIN_KEY") or "").strip()
    if len(expected_key) < 24:
        logger.error("ADMIN_PASSKEY or ADMIN_KEY is not configured with the required length")
        raise HTTPException(status_code=503, detail="admin_not_configured")

    client_id = request.client.host if request.client else "unknown"
    retry_after = _admin_login_retry_after(client_id)
    if retry_after:
        raise HTTPException(
            status_code=429,
            detail="admin_login_temporarily_locked",
            headers={"Retry-After": str(retry_after)},
        )

    if not key or not hmac.compare_digest(key, expected_key):
        delay = _record_admin_login_failure(client_id)
        raise HTTPException(
            status_code=401,
            detail="invalid_credentials",
            headers={"Retry-After": str(delay)},
        )

    _clear_admin_login_failures(client_id)
    token = catalog_store.create_admin_session(admin_identity="superadmin")
    return {
        "authenticated": True,
        "token": token,
        "admin": {"identity": "superadmin", "role": "admin"},
        "message": "Welcome to NALAYAK Admin Studio.",
    }


@router.post("/admin/logout")
async def admin_logout(admin: Dict[str, Any] = Depends(verify_admin)):
    """
    Revokes the current admin session.
    """
    token = admin.get("token")
    if token:
        catalog_store.revoke_admin_session(token)
    return {"logged_out": True}


@router.get("/admin/me")
async def admin_me(admin: Dict[str, Any] = Depends(verify_admin)):
    """
    Returns authenticated administrator identity and session details.
    """
    return {"authenticated": True, "admin": admin}


def _member_count_from_response(response) -> int:
    content_range = response.headers.get("content-range", "")
    match = re.fullmatch(r"(?:\d+-\d+|\*)/(\d+)", content_range)
    if not match:
        raise HTTPException(status_code=502, detail="signup_stats_unavailable")
    return int(match.group(1))


def _utc_timestamp(value: datetime) -> str:
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


@router.get("/admin/customer-signup-stats")
async def admin_customer_signup_stats(
    admin: Dict[str, Any] = Depends(verify_admin),
):
    import httpx

    from server import supabase_rest_headers, supabase_rest_url

    now_ist = datetime.now(ZoneInfo("Asia/Kolkata"))
    today_start = datetime.combine(
        now_ist.date(),
        datetime_time.min,
        tzinfo=ZoneInfo("Asia/Kolkata"),
    )
    last_7_days_start = today_start - timedelta(days=6)
    tomorrow_start = today_start + timedelta(days=1)
    headers = {
        **supabase_rest_headers(),
        "Prefer": "count=exact",
        "Range": "0-0",
    }

    async with httpx.AsyncClient(timeout=30) as client:
        counts = {}
        for name, filters in (
            ("total_customers", []),
            (
                "new_signups_today",
                [
                    ("created_at", f"gte.{_utc_timestamp(today_start)}"),
                    ("created_at", f"lt.{_utc_timestamp(tomorrow_start)}"),
                ],
            ),
            (
                "new_signups_last_7_days",
                [
                    ("created_at", f"gte.{_utc_timestamp(last_7_days_start)}"),
                    ("created_at", f"lt.{_utc_timestamp(tomorrow_start)}"),
                ],
            ),
        ):
            response = await client.get(
                f"{supabase_rest_url()}/members",
                params=[("select", "id"), *filters],
                headers=headers,
            )
            if response.status_code >= 400:
                logger.error(
                    "Admin signup count failed metric=%s status=%s",
                    name,
                    response.status_code,
                )
                raise HTTPException(
                    status_code=502,
                    detail="signup_stats_unavailable",
                )
            counts[name] = _member_count_from_response(response)

    return counts


# ── ADMIN CATALOGUE: PRODUCTS ────────────────────────────────────────────────

@router.get("/admin/catalog/products")
async def admin_list_products(
    category: Optional[str] = None,
    status: Optional[str] = None,
    search: Optional[str] = None,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    """
    List all products in Admin Studio (active, draft, archived).
    """
    prods = catalog_store.list_products(
        category=category,
        status=status,
        search=search,
        include_drafts=True,
    )
    return {"products": prods, "total": len(prods)}


@router.post("/admin/catalog/products")
async def admin_create_product(
    input: ProductInput,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    """
    Create a new product with variant matrix and initial inventory.
    """
    doc = input.model_dump()
    if input.variants:
        doc["variants"] = [v.model_dump() for v in input.variants]
    created = catalog_store.create_product(doc, admin_identity=admin["admin_identity"])
    return {"product": created, "message": "Product created successfully."}


@router.get("/admin/catalog/products/{pid}")
async def admin_get_product(
    pid: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    prod = catalog_store.get_product(pid)
    if not prod:
        raise HTTPException(status_code=404, detail="product_not_found")
    return {"product": prod}


@router.put("/admin/catalog/products/{pid}")
async def admin_update_product(
    pid: str,
    input: ProductInput,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    doc = input.model_dump()
    if input.variants:
        doc["variants"] = [v.model_dump() for v in input.variants]
    updated = catalog_store.update_product(pid, doc, admin_identity=admin["admin_identity"])
    if not updated:
        raise HTTPException(status_code=404, detail="product_not_found")
    return {"product": updated, "message": "Product updated successfully."}


@router.delete("/admin/catalog/products/{pid}")
async def admin_delete_product(
    pid: str,
    permanent: bool = Query(False),
    admin: Dict[str, Any] = Depends(verify_admin),
):
    ok = catalog_store.delete_product(pid, permanent=permanent, admin_identity=admin["admin_identity"])
    if not ok:
        raise HTTPException(status_code=404, detail="product_not_found")
    action_type = "deleted" if permanent else "archived"
    return {"status": "success", "message": f"Product {action_type} successfully."}


@router.post("/admin/catalog/products/{pid}/unarchive")
async def admin_unarchive_product(
    pid: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    prod = catalog_store.unarchive_product(pid, admin_identity=admin["admin_identity"])
    if not prod:
        raise HTTPException(status_code=404, detail="product_not_found")
    return {"status": "success", "product": prod, "message": "Product restored to live store."}


@router.post("/admin/catalog/products/{pid}/duplicate")
async def admin_duplicate_product(
    pid: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    cloned = catalog_store.duplicate_product(pid, admin_identity=admin["admin_identity"])
    if not cloned:
        raise HTTPException(status_code=404, detail="product_not_found")
    return {"product": cloned, "message": "Product duplicated as draft."}


# ── ADMIN INVENTORY ──────────────────────────────────────────────────────────

@router.patch("/admin/catalog/inventory")
async def admin_batch_inventory(
    input: InventoryBatchUpdateInput,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    """
    Batch update variant stock levels across products.
    """
    count = catalog_store.update_inventory_batch(input.updates, admin_identity=admin["admin_identity"])
    return {"updated": count, "message": f"Updated stock for {count} items."}


# ── ADMIN COLLECTIONS ────────────────────────────────────────────────────────

@router.get("/admin/catalog/collections")
async def admin_list_collections(admin: Dict[str, Any] = Depends(verify_admin)):
    return {"collections": catalog_store.list_collections()}


@router.post("/admin/catalog/collections")
async def admin_save_collection(
    input: CollectionInput,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    saved = catalog_store.save_collection(input.model_dump(), admin_identity=admin["admin_identity"])
    return {"collection": saved, "message": "Collection saved successfully."}


@router.delete("/admin/catalog/collections/{slug}")
async def admin_delete_collection(
    slug: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    ok = catalog_store.delete_collection(slug, admin_identity=admin["admin_identity"])
    if not ok:
        raise HTTPException(status_code=404, detail="collection_not_found")
    return {"status": "success", "message": "Collection deleted."}


# ── ADMIN CATEGORIES ─────────────────────────────────────────────────────────

@router.get("/admin/catalog/categories")
async def admin_list_categories(admin: Dict[str, Any] = Depends(verify_admin)):
    return {"categories": catalog_store.list_categories(include_inactive=True)}


@router.post("/admin/catalog/categories")
async def admin_save_category(
    data: Dict[str, Any],
    admin: Dict[str, Any] = Depends(verify_admin),
):
    saved = catalog_store.save_category(data, admin_identity=admin["admin_identity"])
    return {"category": saved, "message": "Category saved successfully."}


@router.delete("/admin/catalog/categories/{slug_or_id}")
async def admin_delete_category(
    slug_or_id: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    ok = catalog_store.delete_category(slug_or_id, admin_identity=admin["admin_identity"])
    if not ok:
        raise HTTPException(status_code=404, detail="category_not_found")
    return {"status": "success", "message": "Category deleted successfully."}


# ── ADMIN DISCOUNTS & COUPONS ────────────────────────────────────────────────

@router.get("/admin/catalog/discounts")
async def admin_list_discounts(admin: Dict[str, Any] = Depends(verify_admin)):
    return {"discounts": catalog_store.list_discounts()}


@router.post("/admin/catalog/discounts")
async def admin_save_discount(
    input: DiscountInput,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    saved = catalog_store.save_discount(input.model_dump(), admin_identity=admin["admin_identity"])
    return {"discount": saved, "message": f"Coupon {saved['code']} saved."}


@router.delete("/admin/catalog/discounts/{code}")
async def admin_delete_discount(
    code: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    ok = catalog_store.delete_discount(code, admin_identity=admin["admin_identity"])
    if not ok:
        raise HTTPException(status_code=404, detail="coupon_not_found")
    return {"status": "success", "message": f"Coupon {code.upper()} deleted."}


# ── ADMIN STOREFRONT CMS ─────────────────────────────────────────────────────

@router.get("/admin/catalog/storefront")
async def admin_get_storefront(admin: Dict[str, Any] = Depends(verify_admin)):
    return {"content": catalog_store.get_storefront_content()}


@router.put("/admin/catalog/storefront")
async def admin_update_storefront(
    input: StorefrontContentInput,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    updated = catalog_store.update_storefront_content(input.content, admin_identity=admin["admin_identity"])
    return {"content": updated, "message": "Storefront content published."}


# ── ADMIN MEDIA UPLOAD ───────────────────────────────────────────────────────

@router.post("/admin/catalog/media/upload")
async def admin_upload_media(
    file: UploadFile = File(...),
    admin: Dict[str, Any] = Depends(verify_admin),
):
    """
    Uploads a product or campaign media asset.
    Saves to frontend/public/uploads and returns the web-accessible URL.
    """
    ext = Path(file.filename).suffix.lower() or ".jpg"
    if ext not in [".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"]:
        raise HTTPException(status_code=400, detail="unsupported_media_type")

    filename = f"media_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}{ext}"
    dest_path = UPLOADS_DIR / filename

    try:
        with open(dest_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {e}")

    url = f"/uploads/{filename}"
    return {
        "url": url,
        "filename": filename,
        "size": dest_path.stat().st_size,
        "message": "Media uploaded successfully.",
    }


# ── ADMIN ANALYTICS & AUDIT LOGS ─────────────────────────────────────────────

@router.get("/admin/analytics")
async def admin_analytics(admin: Dict[str, Any] = Depends(verify_admin)):
    summary = catalog_store.get_analytics_summary()
    return {"analytics": summary}


@router.get("/admin/audit-logs")
async def admin_audit_logs(
    limit: int = Query(50, ge=1, le=200),
    admin: Dict[str, Any] = Depends(verify_admin),
):
    return {"audit_logs": catalog_store.get_audit_logs(limit=limit)}


# ── ADMIN ORDER FULFILLMENT ──────────────────────────────────────────────────

@router.post("/admin/orders/{order_id}/fulfill")
async def admin_fulfill_order(
    order_id: str,
    input: OrderFulfillmentInput,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    order = await _live_order(order_id)
    if order.get("payment_method") == "Cashfree":
        raise HTTPException(
            status_code=409,
            detail="cashfree_orders_must_use_shiprocket_workflow",
        )

    import httpx
    from server import supabase_rest_headers, supabase_rest_url

    headers = supabase_rest_headers()
    base_url = supabase_rest_url()

    now = datetime.now(timezone.utc).isoformat()
    update_doc = {
        "status": input.status,
    }
    if input.courier_name:
        update_doc["courier_name"] = input.courier_name
    if input.tracking_number:
        update_doc["tracking_number"] = input.tracking_number
    if input.notes:
        update_doc["notes"] = input.notes
    if input.status == "shipped":
        update_doc["shipped_at"] = now
    elif input.status == "delivered":
        update_doc["delivered_at"] = now

    try:
        async with httpx.AsyncClient(timeout=30) as client_http:
            resp = await client_http.patch(
                f"{base_url}/orders",
                params={"order_id": f"eq.{order_id}"},
                headers=headers,
                json=update_doc,
            )
        if resp.status_code >= 400:
            pass
    except Exception as e:
        # Fallback for local order recording
        pass

    # Authoritative update in catalog store
    catalog_store.update_order_tracking(
        order_id=order_id,
        tracking_partner=input.courier_name,
        tracking_awb=input.tracking_number,
        status=input.status,
        notes=input.notes,
        admin_identity=admin.get("user", "admin"),
    )

    return {"status": "success", "order_id": order_id, "fulfillment": update_doc}


# ── ORDER TRACKING & PAYMENT ENDPOINTS ───────────────────────────────────────

class TrackingUpdateInput(BaseModel):
    tracking_partner: Optional[str] = None
    tracking_awb: Optional[str] = None
    tracking_url: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None


class PaymentUpdateInput(BaseModel):
    payment_status: Optional[str] = None
    payment_method: Optional[str] = None
    razorpay_payment_id: Optional[str] = None


@router.get("/admin/catalog/orders")
@router.get("/admin/orders")
async def list_admin_orders(
    status: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = Query(100, ge=1, le=500),
    admin: Dict[str, Any] = Depends(verify_admin),
):
    import httpx
    from server import supabase_rest_headers, supabase_rest_url

    params = {"select": "*", "order": "created_at.desc", "limit": str(limit)}
    if status and status.lower() != "all":
        params["status"] = f"eq.{status}"
    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.get(
            f"{supabase_rest_url()}/orders",
            params=params,
            headers=supabase_rest_headers(),
        )
    if response.status_code >= 400:
        logger.error("Admin order lookup failed with status %s", response.status_code)
        raise HTTPException(status_code=502, detail="orders_lookup_failed")

    orders = response.json() or []
    query = (search or "").strip().lower()
    if query:
        orders = [
            order for order in orders
            if any(
                query in str(order.get(field) or "").lower()
                for field in ("order_id", "name", "email", "phone", "tracking_awb")
            )
        ]
    return {"orders": orders}


async def _live_order(order_id: str):
    import httpx
    from server import supabase_rest_headers, supabase_rest_url

    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.get(
            f"{supabase_rest_url()}/orders",
            params={
                "select": "*",
                "order_id": f"eq.{order_id}",
                "limit": "1",
            },
            headers=supabase_rest_headers(),
        )
    if response.status_code >= 400:
        logger.error("Order lookup failed with status %s", response.status_code)
        raise HTTPException(status_code=502, detail="order_lookup_failed")
    orders = response.json() or []
    if not orders:
        raise HTTPException(status_code=404, detail="order_not_found")
    return orders[0]


async def _patch_live_order(order_id: str, values: Dict[str, Any], filters=None):
    import httpx
    from server import supabase_rest_headers, supabase_rest_url

    params = {"order_id": f"eq.{order_id}"}
    params.update(filters or {})
    headers = {
        **supabase_rest_headers(),
        "Prefer": "return=representation",
    }
    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.patch(
            f"{supabase_rest_url()}/orders",
            params=params,
            headers=headers,
            json=values,
        )
    if response.status_code >= 400:
        logger.error("Order update failed with status %s", response.status_code)
        raise HTTPException(status_code=502, detail="order_update_failed")
    rows = response.json() or []
    if not rows:
        return None
    return rows[0]


def _shiprocket_payment_eligible(order: Dict[str, Any]) -> bool:
    payment_method = order.get("payment_method")
    payment_status = order.get("payment_status")
    if payment_method == "Cashfree":
        return payment_status == "PAID"
    if payment_method == "Cash on Delivery (COD)":
        return (
            payment_status in {"PENDING", "PAID"}
            and order.get("inventory_status") == "reserved"
        )
    return False


def _shiprocket_payment_filters(order: Dict[str, Any]) -> Dict[str, str]:
    if order.get("payment_method") == "Cash on Delivery (COD)":
        return {
            "payment_method": "eq.Cash on Delivery (COD)",
            "payment_status": "in.(PENDING,PAID)",
            "inventory_status": "eq.reserved",
        }
    return {
        "payment_method": "eq.Cashfree",
        "payment_status": "eq.PAID",
    }


@router.post("/admin/orders/{order_id}/shiprocket/create")
async def create_shiprocket_shipment(
    order_id: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    from cashfree import CashfreeError, get_order, order_is_paid
    from shiprocket import ShiprocketError, create_order

    order = await _live_order(order_id)
    if not _shiprocket_payment_eligible(order):
        raise HTTPException(status_code=409, detail="fulfillment_payment_requirements_not_met")
    if not all(
        str(order.get(field) or "").strip()
        for field in (
            "shipping_address",
            "shipping_city",
            "shipping_state",
            "shipping_pincode",
            "phone",
            "email",
        )
    ):
        raise HTTPException(status_code=409, detail="complete_shipping_address_required")
    if order.get("payment_method") == "Cashfree":
        try:
            provider_order = await get_order(str(order.get("cashfree_order_id") or order_id))
        except CashfreeError as error:
            logger.error("Cashfree re-verification failed for %s: %s", order_id, error)
            raise HTTPException(status_code=502, detail="payment_reverification_failed")
        if (
            provider_order.get("order_id") != str(order.get("cashfree_order_id") or order_id)
            or not order_is_paid(provider_order, int(order.get("total") or 0))
        ):
            raise HTTPException(status_code=409, detail="cashfree_payment_not_confirmed")

    claimed = await _patch_live_order(
        order_id,
        {
            "shipping_status": "creating",
            "shipping_provider": "Shiprocket",
            "shiprocket_error": None,
        },
        {
            "shipping_status": "in.(ready,shipment_failed)",
            "shiprocket_order_id": "is.null",
            "shiprocket_shipment_id": "is.null",
            **_shiprocket_payment_filters(order),
        },
    )
    if not claimed:
        raise HTTPException(status_code=409, detail="shipment_already_created_or_in_progress")
    try:
        shipment = await create_order(claimed)
    except ShiprocketError as error:
        logger.error("Shiprocket order creation failed for %s: %s", order_id, error)
        status = "creation_uncertain" if error.outcome_uncertain else "shipment_failed"
        await _patch_live_order(order_id, {
            "shipping_status": status,
            "shiprocket_error": str(error),
        })
        raise HTTPException(
            status_code=502,
            detail=(
                "shiprocket_order_creation_uncertain"
                if error.outcome_uncertain
                else "shiprocket_order_creation_failed"
            ),
        )

    saved = await _patch_live_order(order_id, {
        "shipping_status": "shipment_created",
        "shiprocket_order_id": shipment["order_id"],
        "shiprocket_shipment_id": shipment["shipment_id"],
        "shiprocket_error": None,
    })
    if not saved:
        logger.error("Shiprocket order created but database update missed for %s", order_id)
        raise HTTPException(status_code=502, detail="shipment_created_reconciliation_required")
    return {"order": saved}


@router.post("/admin/orders/{order_id}/shiprocket/reconcile")
async def reconcile_shiprocket_order(
    order_id: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    from shiprocket import ShiprocketError, find_order_by_channel_id

    order = await _live_order(order_id)
    if (
        not _shiprocket_payment_eligible(order)
        or order.get("shipping_status") not in {"creation_uncertain", "creating"}
        or order.get("shiprocket_order_id")
        or order.get("shiprocket_shipment_id")
    ):
        raise HTTPException(status_code=409, detail="uncertain_shiprocket_order_required")
    try:
        matches = await find_order_by_channel_id(order_id)
    except ShiprocketError as error:
        logger.error("Shiprocket order reconciliation lookup failed for %s: %s", order_id, error)
        raise HTTPException(status_code=502, detail="shiprocket_reconciliation_lookup_failed")
    if not matches:
        return {"found": False}
    if len(matches) != 1:
        raise HTTPException(
            status_code=409,
            detail="multiple_shiprocket_orders_match_channel_order_id",
        )

    shipment_data = matches[0].get("shipments") or []
    if isinstance(shipment_data, list):
        shipment_data = shipment_data[0] if shipment_data else {}
    if not isinstance(shipment_data, dict):
        shipment_data = {}
    shiprocket_order_id = matches[0].get("id")
    shipment_id = shipment_data.get("id")
    if not shiprocket_order_id or not shipment_id:
        raise HTTPException(
            status_code=502,
            detail="shiprocket_reconciliation_incomplete",
        )

    awb = str(shipment_data.get("awb") or "").strip() or None
    courier_name = str(shipment_data.get("courier") or "").strip() or None
    raw_status = shipment_data.get("status") or matches[0].get("status")
    shipping_status = _shipping_status_from_provider(raw_status)
    if awb and shipping_status in {None, "shipment_created"}:
        shipping_status = "awb_assigned"
    if not shipping_status:
        shipping_status = "shipment_created"
    update = {
        "shipping_status": shipping_status,
        "shiprocket_order_id": shiprocket_order_id,
        "shiprocket_shipment_id": shipment_id,
        "shiprocket_awb": awb,
        "shiprocket_courier_name": courier_name,
        "shiprocket_error": None,
    }
    if awb:
        update.update({
            "tracking_awb": awb,
            "tracking_partner": courier_name or "Shiprocket",
            "tracking_url": f"https://shiprocket.co/tracking/{awb}",
        })
    saved = await _patch_live_order(
        order_id,
        update,
        {
            "shipping_status": f"eq.{order['shipping_status']}",
            "shiprocket_order_id": "is.null",
            "shiprocket_shipment_id": "is.null",
            **_shiprocket_payment_filters(order),
        },
    )
    if not saved:
        raise HTTPException(status_code=409, detail="shiprocket_reconciliation_raced")
    return {"found": True, "order": saved}


@router.get("/admin/shiprocket/connection")
async def test_shiprocket_connection(
    admin: Dict[str, Any] = Depends(verify_admin),
):
    from shiprocket import ShiprocketError, test_connection

    try:
        token_valid_for_seconds = await test_connection()
    except ShiprocketError as error:
        logger.error("Shiprocket connection test failed: %s", error)
        if error.status_code is not None:
            raise HTTPException(
                status_code=502,
                detail=(
                    "shiprocket_authentication_failed_check_api_user_credentials_"
                    "account_status_and_api_permissions"
                ),
            )
        raise HTTPException(status_code=502, detail=str(error))
    return {
        "authenticated": True,
        "token_valid_for_seconds": token_valid_for_seconds,
    }


@router.get("/admin/orders/{order_id}/shiprocket/couriers")
async def get_shiprocket_couriers(
    order_id: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    import os
    from shiprocket import ShiprocketError, list_couriers, shipment_configuration

    order = await _live_order(order_id)
    if (
        not _shiprocket_payment_eligible(order)
        or not order.get("shiprocket_shipment_id")
        or not order.get("shiprocket_order_id")
    ):
        raise HTTPException(status_code=409, detail="eligible_shipment_required")
    try:
        _, _, _, package = shipment_configuration()
        weight = package["item_weight"] * sum(
            int(item.get("qty") or 0) for item in order.get("items", [])
        )
        if weight <= 0:
            raise ShiprocketError("Order has no shippable item weight")
        pickup_pincode = os.getenv("SHIPROCKET_PICKUP_PINCODE", "").strip()
        if not re.fullmatch(r"\d{6}", pickup_pincode):
            raise ShiprocketError("Shiprocket pickup PIN code is not configured")
        couriers = await list_couriers(
            pickup_pincode,
            order.get("shipping_pincode", ""),
            weight,
            shiprocket_order_id=int(order["shiprocket_order_id"]),
            package=package,
            declared_value=int(order.get("total") or 0),
        )
    except ShiprocketError as error:
        logger.error("Shiprocket courier lookup failed for %s: %s", order_id, error)
        raise HTTPException(status_code=502, detail=str(error))
    return {"couriers": couriers}


class ShiprocketCourierInput(BaseModel):
    courier_id: int = Field(..., gt=0)


@router.post("/admin/orders/{order_id}/shiprocket/awb")
async def assign_shiprocket_awb(
    order_id: str,
    input: ShiprocketCourierInput,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    from shiprocket import ShiprocketError, assign_awb

    order = await _live_order(order_id)
    if (
        not _shiprocket_payment_eligible(order)
        or not order.get("shiprocket_shipment_id")
        or not order.get("shiprocket_order_id")
    ):
        raise HTTPException(status_code=409, detail="eligible_shipment_required")
    if order.get("shiprocket_awb"):
        raise HTTPException(status_code=409, detail="awb_already_assigned")
    import os
    from shiprocket import list_couriers, shipment_configuration

    try:
        _, _, _, package = shipment_configuration()
        weight = package["item_weight"] * sum(
            int(item.get("qty") or 0) for item in order.get("items", [])
        )
        if weight <= 0:
            raise ShiprocketError("Order has no shippable item weight")
        pickup_pincode = os.getenv("SHIPROCKET_PICKUP_PINCODE", "").strip()
        if not re.fullmatch(r"\d{6}", pickup_pincode):
            raise ShiprocketError("Shiprocket pickup PIN code is not configured")
        couriers = await list_couriers(
            pickup_pincode,
            order.get("shipping_pincode", ""),
            weight,
            shiprocket_order_id=int(order["shiprocket_order_id"]),
            package=package,
            declared_value=int(order.get("total") or 0),
        )
    except ShiprocketError as error:
        logger.error("Shiprocket courier validation failed for %s: %s", order_id, error)
        raise HTTPException(status_code=502, detail=str(error))
    selected_courier = next(
        (
            courier for courier in couriers
            if str(courier.get("courier_company_id")) == str(input.courier_id)
        ),
        None,
    )
    if selected_courier is None:
        raise HTTPException(status_code=409, detail="courier_not_currently_serviceable")
    try:
        courier_rate = float(selected_courier["rate"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(status_code=502, detail="courier_rate_unavailable")
    if not math.isfinite(courier_rate):
        raise HTTPException(status_code=502, detail="courier_rate_unavailable")

    claimed = await _patch_live_order(
        order_id,
        {
            "shipping_status": "awb_assigning",
            "shiprocket_error": None,
        },
        {
            "shipping_status": "in.(shipment_created,awb_failed)",
            "shiprocket_awb": "is.null",
            "shiprocket_shipment_id": f"eq.{order['shiprocket_shipment_id']}",
        },
    )
    if not claimed:
        raise HTTPException(status_code=409, detail="awb_already_assigned_or_in_progress")
    try:
        awb = await assign_awb(int(order["shiprocket_shipment_id"]), input.courier_id)
    except ShiprocketError as error:
        logger.error("Shiprocket AWB assignment failed for %s: %s", order_id, error)
        status = "awb_assignment_uncertain" if error.outcome_uncertain else "awb_failed"
        await _patch_live_order(order_id, {
            "shipping_status": status,
            "shiprocket_error": str(error),
        })
        raise HTTPException(
            status_code=502,
            detail=(
                "awb_assignment_uncertain"
                if error.outcome_uncertain
                else "awb_assignment_failed"
            ),
        )
    saved = await _patch_live_order(order_id, {
        "shipping_status": "awb_assigned",
        "shiprocket_awb": awb["awb_code"],
        "shiprocket_courier_id": input.courier_id,
        "shiprocket_courier_name": awb.get("courier_name"),
        "shiprocket_courier_rate": courier_rate,
        "tracking_awb": awb["awb_code"],
        "tracking_partner": awb.get("courier_name") or "Shiprocket",
        "tracking_url": f"https://shiprocket.co/tracking/{awb['awb_code']}",
        "shiprocket_error": None,
    })
    if not saved:
        raise HTTPException(status_code=502, detail="awb_reconciliation_required")
    from server import _notify_order_event

    await _notify_order_event(
        saved,
        "shipment_created",
        reference=str(saved.get("shiprocket_awb") or ""),
    )
    return {"order": saved}


@router.post("/admin/orders/{order_id}/shiprocket/label")
async def create_shiprocket_label(
    order_id: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    from shiprocket import ShiprocketError, generate_label

    order = await _live_order(order_id)
    if not _shiprocket_payment_eligible(order) or not order.get("shiprocket_awb"):
        raise HTTPException(status_code=409, detail="assigned_awb_required")
    if order.get("shiprocket_label_url"):
        return {"label_url": order["shiprocket_label_url"]}
    claimed = await _patch_live_order(
        order_id,
        {"shipping_status": "label_generating", "shiprocket_error": None},
        {
            "shipping_status": "in.(awb_assigned,label_failed)",
            "shiprocket_label_url": "is.null",
            "shiprocket_awb": f"eq.{order['shiprocket_awb']}",
        },
    )
    if not claimed:
        raise HTTPException(status_code=409, detail="label_already_generated_or_in_progress")
    try:
        label_url = await generate_label(int(order["shiprocket_shipment_id"]))
    except ShiprocketError as error:
        logger.error("Shiprocket label generation failed for %s: %s", order_id, error)
        status = "label_uncertain" if error.outcome_uncertain else "label_failed"
        await _patch_live_order(order_id, {
            "shipping_status": status,
            "shiprocket_error": str(error),
        })
        raise HTTPException(
            status_code=502,
            detail="label_generation_uncertain" if error.outcome_uncertain else "label_generation_failed",
        )
    saved = await _patch_live_order(order_id, {
        "shipping_status": "label_ready",
        "shiprocket_label_url": label_url,
        "shiprocket_error": None,
    })
    if not saved:
        raise HTTPException(status_code=502, detail="label_reconciliation_required")
    return {"order": saved, "label_url": label_url}


@router.post("/admin/orders/{order_id}/shiprocket/pickup")
async def schedule_shiprocket_pickup(
    order_id: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    from shiprocket import ShiprocketError, schedule_pickup

    order = await _live_order(order_id)
    if not _shiprocket_payment_eligible(order) or not order.get("shiprocket_awb"):
        raise HTTPException(status_code=409, detail="assigned_awb_required")
    claimed = await _patch_live_order(
        order_id,
        {"shipping_status": "pickup_scheduling", "shiprocket_error": None},
        {
            "shipping_status": "in.(label_ready,pickup_failed)",
            "shiprocket_pickup_status": "is.null",
        },
    )
    if not claimed:
        raise HTTPException(status_code=409, detail="pickup_already_scheduled_or_in_progress")
    try:
        pickup = await schedule_pickup(
            int(order["shiprocket_shipment_id"]),
            retry=order.get("shipping_status") == "pickup_failed",
        )
    except ShiprocketError as error:
        logger.error("Shiprocket pickup request failed for %s: %s", order_id, error)
        status = "pickup_uncertain" if error.outcome_uncertain else "pickup_failed"
        await _patch_live_order(order_id, {
            "shipping_status": status,
            "shiprocket_error": str(error),
        })
        raise HTTPException(
            status_code=502,
            detail="pickup_request_uncertain" if error.outcome_uncertain else "pickup_request_failed",
        )
    saved = await _patch_live_order(order_id, {
        "shipping_status": "pickup_scheduled",
        "shiprocket_pickup_status": "scheduled",
        "shiprocket_error": None,
    })
    if not saved:
        raise HTTPException(status_code=502, detail="pickup_reconciliation_required")
    return {"order": saved, "pickup": pickup}


@router.post("/admin/orders/{order_id}/shiprocket/cancel")
async def cancel_shiprocket_shipment(
    order_id: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    from shiprocket import ShiprocketError, cancel_order

    order = await _live_order(order_id)
    if (
        not _shiprocket_payment_eligible(order)
        or not order.get("shiprocket_order_id")
        or order.get("shiprocket_awb")
    ):
        raise HTTPException(status_code=409, detail="uncarried_shiprocket_order_required")
    claimed = await _patch_live_order(
        order_id,
        {"shipping_status": "cancelling", "shiprocket_error": None},
        {
            "shipping_status": "in.(shipment_created,cancel_failed)",
            "shiprocket_awb": "is.null",
            "shiprocket_order_id": f"eq.{order['shiprocket_order_id']}",
        },
    )
    if not claimed:
        raise HTTPException(status_code=409, detail="shipment_cancellation_not_available")
    try:
        await cancel_order(int(order["shiprocket_order_id"]))
    except ShiprocketError as error:
        logger.error("Shiprocket cancellation failed for %s: %s", order_id, error)
        status = "cancellation_uncertain" if error.outcome_uncertain else "cancel_failed"
        await _patch_live_order(order_id, {
            "shipping_status": status,
            "shiprocket_error": str(error),
        })
        raise HTTPException(
            status_code=502,
            detail="shipment_cancellation_uncertain" if error.outcome_uncertain else "shipment_cancellation_failed",
        )
    saved = await _patch_live_order(order_id, {
        "shipping_status": "cancelled",
        "shiprocket_error": None,
    })
    if not saved:
        raise HTTPException(status_code=502, detail="shipment_cancellation_reconciliation_required")
    return {"order": saved}


def _shipping_status_from_provider(value: Any):
    status_key = str(value or "").strip().lower().replace("_", " ").replace("-", " ")
    status_map = {
        "new": "shipment_created",
        "ready to ship": "awb_assigned",
        "pickup scheduled": "pickup_scheduled",
        "pickup generated": "pickup_scheduled",
        "picked up": "picked_up",
        "in transit": "in_transit",
        "out for delivery": "out_for_delivery",
        "delivered": "delivered",
        "rto": "return_to_origin",
        "rto initiated": "return_to_origin",
        "rto delivered": "return_to_origin",
        "cancelled": "cancelled",
        "canceled": "cancelled",
    }
    return status_map.get(status_key)


def _safe_tracking_events(events: Any):
    if not isinstance(events, list):
        return []
    safe_events = []
    for event in events[:50]:
        if not isinstance(event, dict):
            continue
        safe = {
            key: str(event.get(source) or "").strip()[:300]
            for key, source in (
                ("activity", "activity"),
                ("date", "date"),
                ("location", "location"),
            )
            if event.get(source)
        }
        if safe:
            safe_events.append(safe)
    return safe_events


def _status_is_regression(current: str, incoming: str) -> bool:
    ranks = {
        "shipment_created": 0,
        "awb_assigned": 1,
        "label_ready": 1,
        "pickup_scheduled": 2,
        "picked_up": 3,
        "in_transit": 4,
        "out_for_delivery": 5,
        "delivered": 6,
    }
    if current in {"delivered", "cancelled", "return_to_origin"}:
        return current != incoming
    return (
        current in ranks
        and incoming in ranks
        and ranks[incoming] < ranks[current]
    )


@router.post("/admin/orders/{order_id}/shiprocket/tracking")
async def refresh_shiprocket_tracking(
    order_id: str,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    from shiprocket import ShiprocketError, track_awb

    order = await _live_order(order_id)
    if not _shiprocket_payment_eligible(order) or not order.get("shiprocket_awb"):
        raise HTTPException(status_code=409, detail="assigned_awb_required")
    try:
        response = await track_awb(str(order["shiprocket_awb"]))
    except ShiprocketError as error:
        logger.error("Shiprocket tracking refresh failed for %s: %s", order_id, error)
        raise HTTPException(status_code=502, detail=str(error))
    tracking_data = response.get("tracking_data") or response.get("data") or {}
    if isinstance(tracking_data, list):
        tracking_data = tracking_data[0] if tracking_data else {}
    if not isinstance(tracking_data, dict):
        raise HTTPException(status_code=502, detail="invalid_shiprocket_tracking_response")
    shipment_track = tracking_data.get("shipment_track") or []
    current = shipment_track[0] if shipment_track and isinstance(shipment_track[0], dict) else {}
    raw_status = (
        current.get("current_status")
        or tracking_data.get("current_status")
        or tracking_data.get("track_status")
    )
    shipping_status = _shipping_status_from_provider(raw_status)
    if not shipping_status:
        normalized_raw_status = (
            str(raw_status or "").strip().lower().replace("_", " ").replace("-", " ")
        )
        if normalized_raw_status in {
            "delivery failed",
            "failed delivery",
            "undelivered",
            "exception",
            "shipment exception",
            "cancelled",
            "canceled",
        }:
            from server import _send_transactional_order_email

            await _send_transactional_order_email(
                order,
                "shipment_exception",
                "business",
                reference=f"{order.get('shiprocket_awb')}:{normalized_raw_status}",
            )
            return {"order": order, "exception_status": normalized_raw_status}
        raise HTTPException(status_code=502, detail="shiprocket_tracking_status_unavailable")

    events = _safe_tracking_events(tracking_data.get("shipment_track_activities"))
    update = {
        "shiprocket_tracking_events": events,
        "shipping_updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if not _status_is_regression(str(order.get("shipping_status") or ""), shipping_status):
        update["shipping_status"] = shipping_status
        if shipping_status in {"picked_up", "in_transit", "out_for_delivery", "delivered"}:
            update["status"] = "delivered" if shipping_status == "delivered" else "shipped"
            if not order.get("shipped_at"):
                update["shipped_at"] = update["shipping_updated_at"]
        if shipping_status == "delivered" and not order.get("delivered_at"):
            update["delivered_at"] = update["shipping_updated_at"]
    saved = await _patch_live_order(order_id, update)
    if not saved:
        raise HTTPException(status_code=502, detail="tracking_update_failed")
    from server import _notify_order_event

    await _notify_order_event(
        saved,
        "shipment_created",
        reference=str(saved.get("shiprocket_awb") or ""),
    )
    notification_event = {
        "out_for_delivery": "out_for_delivery",
        "delivered": "delivered",
        "return_to_origin": "return_to_origin",
    }.get(shipping_status)
    if notification_event:
        await _notify_order_event(
            saved,
            notification_event,
            reference=str(saved.get("shiprocket_awb") or ""),
        )
    return {"order": saved}


@router.post("/webhooks/delivery-status")
async def shiprocket_tracking_webhook(
    request: Request,
    x_api_key: Optional[str] = Header(None, alias="x-api-key"),
):
    from shiprocket import verify_webhook_key
    import httpx
    from server import supabase_rest_headers, supabase_rest_url

    if not verify_webhook_key(x_api_key or ""):
        raise HTTPException(status_code=401, detail="invalid_shiprocket_webhook_key")
    try:
        payload = await request.json()
    except ValueError:
        raise HTTPException(status_code=400, detail="invalid_webhook_payload")
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="invalid_webhook_payload")

    event = payload.get("data") if isinstance(payload.get("data"), dict) else payload
    awb = str(event.get("awb") or event.get("awb_code") or "").strip()
    shipment_id = event.get("shipment_id")
    shiprocket_order_id = event.get("sr_order_id") or event.get("shiprocket_order_id")
    own_order_id = str(event.get("channel_order_id") or event.get("order_id") or "").strip()

    params = {"select": "order_id", "limit": "1"}
    if awb:
        params["shiprocket_awb"] = f"eq.{awb}"
    elif str(shipment_id or "").isdigit():
        params["shiprocket_shipment_id"] = f"eq.{shipment_id}"
    elif str(shiprocket_order_id or "").isdigit():
        params["shiprocket_order_id"] = f"eq.{shiprocket_order_id}"
    elif re.fullmatch(r"NLO-[A-Za-z0-9-]{1,32}", own_order_id):
        params["order_id"] = f"eq.{own_order_id}"
    elif own_order_id.isdigit():
        params["shiprocket_order_id"] = f"eq.{own_order_id}"
    else:
        raise HTTPException(status_code=400, detail="webhook_shipment_reference_required")

    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.get(
            f"{supabase_rest_url()}/orders",
            params=params,
            headers=supabase_rest_headers(),
        )
    if response.status_code >= 400:
        logger.error("Shiprocket webhook lookup failed with status %s", response.status_code)
        raise HTTPException(status_code=502, detail="webhook_order_lookup_failed")
    matches = response.json() or []
    if not matches:
        raise HTTPException(status_code=404, detail="webhook_order_not_found")
    matched_order = await _live_order(matches[0]["order_id"])
    if (
        not _shiprocket_payment_eligible(matched_order)
        or not matched_order.get("shiprocket_shipment_id")
    ):
        raise HTTPException(status_code=409, detail="eligible_shiprocket_shipment_required")
    if (
        awb
        and matched_order.get("shiprocket_awb")
        and matched_order["shiprocket_awb"] != awb
    ):
        raise HTTPException(status_code=409, detail="webhook_awb_does_not_match_order")

    raw_status = str(
        event.get("current_status")
        or event.get("status")
        or event.get("shipment_status")
        or ""
    ).strip()[:100]
    shipping_status = _shipping_status_from_provider(raw_status)
    normalized_raw_status = (
        str(raw_status or "").strip().lower().replace("_", " ").replace("-", " ")
    )
    if normalized_raw_status in {
        "delivery failed",
        "failed delivery",
        "undelivered",
        "exception",
        "shipment exception",
        "cancelled",
        "canceled",
    } and not shipping_status:
        from server import _send_transactional_order_email

        await _send_transactional_order_email(
            matched_order,
            "shipment_exception",
            "business",
            reference=f"{awb}:{normalized_raw_status}",
        )
        return {
            "received": True,
            "order_id": matched_order["order_id"],
            "exception_status": normalized_raw_status,
        }
    if not shipping_status:
        logger.warning("Ignoring unknown Shiprocket tracking status %s", raw_status)
        return {"received": True, "ignored": True}

    order_id = matches[0]["order_id"]
    if _status_is_regression(str(matched_order.get("shipping_status") or ""), shipping_status):
        return {"received": True, "ignored": True}
    update = {
        "shipping_status": shipping_status,
        "shipping_provider": "Shiprocket",
        "shipping_updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if awb:
        update["shiprocket_awb"] = awb
        update["tracking_awb"] = awb
    if shipping_status in {"picked_up", "in_transit", "out_for_delivery", "delivered"}:
        update["status"] = "delivered" if shipping_status == "delivered" else "shipped"
        if not matched_order.get("shipped_at"):
            update["shipped_at"] = update["shipping_updated_at"]
    if shipping_status == "delivered" and not matched_order.get("delivered_at"):
        update["delivered_at"] = update["shipping_updated_at"]
    if event.get("courier_name"):
        update["tracking_partner"] = str(event["courier_name"]).strip()[:100]
    activities = _safe_tracking_events(
        event.get("shipment_track_activities")
        or event.get("activities")
        or []
    )
    if activities:
        update["shiprocket_tracking_events"] = activities
    saved = await _patch_live_order(order_id, update)
    if not saved:
        raise HTTPException(status_code=502, detail="tracking_update_failed")
    from server import _notify_order_event

    await _notify_order_event(
        saved,
        "shipment_created",
        reference=str(awb or saved.get("shiprocket_awb") or ""),
    )
    notification_event = {
        "out_for_delivery": "out_for_delivery",
        "delivered": "delivered",
        "return_to_origin": "return_to_origin",
        "cancelled": "shipment_exception",
    }.get(shipping_status)
    if notification_event:
        await _notify_order_event(
            saved,
            notification_event,
            reference=str(awb or shipping_status),
        )
    return {"received": True, "order_id": order_id, "shipping_status": shipping_status}


@router.post("/admin/orders/{order_id}/tracking")
async def update_order_tracking_endpoint(
    order_id: str,
    input: TrackingUpdateInput,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    updated = catalog_store.update_order_tracking(
        order_id=order_id,
        tracking_partner=input.tracking_partner,
        tracking_awb=input.tracking_awb,
        tracking_url=input.tracking_url,
        status=input.status,
        notes=input.notes,
        admin_identity=admin.get("user", "admin"),
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"status": "success", "order": updated}


@router.post("/admin/orders/{order_id}/payment")
async def update_order_payment_endpoint(
    order_id: str,
    input: PaymentUpdateInput,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    order = await _live_order(order_id)
    if order.get("payment_method") == "Cashfree":
        raise HTTPException(
            status_code=409,
            detail="cashfree_payment_status_is_provider_verified",
        )
    updated = catalog_store.update_order_payment(
        order_id=order_id,
        payment_status=input.payment_status,
        payment_method=input.payment_method,
        razorpay_payment_id=input.razorpay_payment_id,
        admin_identity=admin.get("user", "admin"),
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"status": "success", "order": updated}


# ── CUSTOMER & ACCOUNT PROFILES ─────────────────────────────────────────────

@router.get("/admin/customers")
async def list_admin_customers(
    search: Optional[str] = None,
    admin: Dict[str, Any] = Depends(verify_admin),
):
    import httpx
    from server import supabase_rest_headers, supabase_rest_url

    base_url = supabase_rest_url()
    headers = supabase_rest_headers()
    async with httpx.AsyncClient(timeout=30) as client:
        members_response = await client.get(
            f"{base_url}/members",
            params={"select": "*", "order": "created_at.desc", "limit": "1000"},
            headers=headers,
        )
        orders_response = await client.get(
            f"{base_url}/orders",
            params={"select": "*", "order": "created_at.desc", "limit": "1000"},
            headers=headers,
        )

    if members_response.status_code >= 400:
        logger.error(
            "Admin customer lookup failed status=%s",
            members_response.status_code,
        )
        raise HTTPException(status_code=502, detail="customers_lookup_failed")
    if orders_response.status_code >= 400:
        logger.error(
            "Admin customer order lookup failed status=%s",
            orders_response.status_code,
        )
        raise HTTPException(status_code=502, detail="customer_orders_lookup_failed")

    customer_map: Dict[str, Dict[str, Any]] = {}
    member_keys: Dict[str, str] = {}
    email_keys: Dict[str, str] = {}

    for member in members_response.json() or []:
        email = str(member.get("email") or "").strip().lower()
        member_id = str(member.get("id") or "")
        key = f"email:{email}" if email else f"member:{member_id}"
        tier = (
            "FOUNDING MEMBER"
            if member.get("is_founding_member")
            else "CLUB MEMBER"
            if str(member.get("membership_type") or "").lower() == "club"
            else "MEMBER"
        )
        customer_map[key] = {
            "id": member_id or key,
            "name": member.get("name") or (email.split("@", 1)[0] if email else "CUSTOMER"),
            "email": email or "—",
            "phone": member.get("phone") or "—",
            "city": "—",
            "state": "—",
            "pincode": "—",
            "membership_tier": tier,
            "auth_provider": "Email OTP" if email else "Phone OTP",
            "total_orders": 0,
            "total_spent": 0,
            "orders": [],
            "created_at": member.get("created_at"),
            "first_order_at": member.get("joined_at") or member.get("created_at"),
            "last_order_at": None,
            "email_verified": bool(email),
        }
        if member_id:
            member_keys[member_id] = key
        if email:
            email_keys[email] = key

    for order in orders_response.json() or []:
        email = str(order.get("email") or "").strip().lower()
        member_id = str(order.get("user_id") or "")
        key = member_keys.get(member_id) or email_keys.get(email)
        if not key:
            key = f"email:{email}" if email else f"order:{order.get('order_id', 'unknown')}"
            customer_map.setdefault(key, {
                "id": key,
                "name": order.get("name") or "GUEST CUSTOMER",
                "email": email or "—",
                "phone": order.get("phone") or "—",
                "city": "—",
                "state": "—",
                "pincode": "—",
                "membership_tier": "GUEST",
                "auth_provider": "Checkout Guest",
                "total_orders": 0,
                "total_spent": 0,
                "orders": [],
                "created_at": None,
                "first_order_at": order.get("created_at"),
                "last_order_at": order.get("created_at"),
                "email_verified": False,
            })

        customer = customer_map[key]
        address = order.get("address")
        if not isinstance(address, dict):
            address = {}
        customer["total_orders"] += 1
        customer["total_spent"] += int(order.get("total") or 0)
        customer["orders"].append({
            "order_id": order.get("order_id"),
            "date": order.get("created_at"),
            "total": order.get("total"),
            "status": order.get("status"),
            "items_count": len(order.get("items") or []),
        })
        if customer["phone"] == "—" and order.get("phone"):
            customer["phone"] = order["phone"]
        if customer["city"] == "—" and address.get("city"):
            customer["city"] = address["city"]
            customer["state"] = address.get("state") or "—"
            customer["pincode"] = address.get("pincode") or "—"
        created_at = order.get("created_at")
        if created_at:
            if not customer.get("first_order_at") or created_at < customer["first_order_at"]:
                customer["first_order_at"] = created_at
            if not customer.get("last_order_at") or created_at > customer["last_order_at"]:
                customer["last_order_at"] = created_at

    customers = list(customer_map.values())
    customers.sort(key=lambda customer: customer["total_spent"], reverse=True)
    if search:
        query = search.strip().lower()
        customers = [
            customer for customer in customers
            if any(
                query in str(customer.get(field) or "").lower()
                for field in ("name", "email", "phone", "city")
            )
        ]
    return {"customers": customers}


@router.get("/admin/accounts")
async def list_admin_accounts(
    admin: Dict[str, Any] = Depends(verify_admin),
):
    import httpx
    from server import supabase_rest_headers, supabase_rest_url

    async with httpx.AsyncClient(timeout=30) as client:
        response = await client.get(
            f"{supabase_rest_url()}/members",
            params={"select": "*", "order": "created_at.desc", "limit": "1000"},
            headers=supabase_rest_headers(),
        )
    if response.status_code >= 400:
        logger.error("Admin account lookup failed status=%s", response.status_code)
        raise HTTPException(status_code=502, detail="accounts_lookup_failed")

    accounts = []
    for member in response.json() or []:
        email = str(member.get("email") or "").strip().lower()
        phone = str(member.get("phone") or "").strip()
        accounts.append({
            "id": member.get("id"),
            "email": email or phone or "—",
            "name": member.get("name"),
            "auth_provider": "Email OTP" if email else "Phone OTP",
            "role": "Customer",
            "last_sign_in": member.get("last_sign_in"),
            "created_at": member.get("created_at") or member.get("joined_at"),
            "status": member.get("status") or "active",
        })
    return {"accounts": accounts}
