"""
NALAYAK ADMIN STUDIO & CATALOG INTEGRATION TEST SUITE
Tests:
1. Admin authentication & session security
2. Product & Variant CRUD operations
3. Real-time Inventory adjustments
4. Server-Authoritative Order Pricing (Tamper rejection & coupon validation)
5. Inventory reservation after verified payment
6. Cashfree Club Membership checkout
"""

import asyncio
import os
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch
import pytest
from fastapi import HTTPException

import server
import admin_catalog_routes
from catalog_db import catalog_store


def test_catalog_keeps_seeded_club_release_metadata():
    product = catalog_store.get_product("off-script-denim")

    assert product is not None
    assert product["clubEarlyAccess"] is True
    assert product["clubReleaseAt"] == "2026-10-18T14:17:10.522Z"
    assert product["publicReleaseAt"] == "2026-10-22T14:17:10.522Z"


def test_admin_authentication_and_sessions():
    """Verify passkey login, session-only authorization, and rejection of invalid credentials."""
    async def run():
        from admin_catalog_routes import AdminLoginInput, admin_login, admin_logout, verify_admin

        request = server.Request({
            "type": "http",
            "http_version": "1.1",
            "method": "POST",
            "scheme": "https",
            "path": "/api/admin/login",
            "headers": [],
            "client": ("192.0.2.10", 12345),
            "server": ("api.example.test", 443),
        })
        expected_key = "a-random-test-passkey-that-is-long-enough"
        with patch.dict(os.environ, {"ADMIN_PASSKEY": expected_key}, clear=False):
            with patch(
                "admin_catalog_routes.catalog_store.create_admin_session",
                return_value="nlyk_adm_test_session",
            ), patch(
                "admin_catalog_routes.catalog_store.validate_admin_session",
                side_effect=lambda token: (
                    {"admin_identity": "superadmin"}
                    if token == "nlyk_adm_test_session"
                    else None
                ),
            ):
                res = await admin_login(AdminLoginInput(key=expected_key), request)
                assert res["authenticated"] is True
                assert res["token"] == "nlyk_adm_test_session"

                with pytest.raises(HTTPException) as exc:
                    await admin_login(AdminLoginInput(key="wrong-key"), request)
                assert exc.value.status_code == 401

                admin_info = verify_admin(x_admin_session=res["token"])
                assert admin_info["type"] == "session"

                with pytest.raises(TypeError):
                    verify_admin(x_admin_key=expected_key)

                with pytest.raises(HTTPException) as exc:
                    verify_admin(x_admin_session="fake_token_123")
                assert exc.value.status_code == 401
                with patch(
                    "admin_catalog_routes.catalog_store.revoke_admin_session",
                    return_value=True,
                ) as revoke:
                    assert await admin_logout(admin_info) == {"logged_out": True}
                    revoke.assert_called_once_with(res["token"])

    asyncio.run(run())


def test_admin_authentication_accepts_render_admin_key_name():
    async def run():
        from admin_catalog_routes import AdminLoginInput, admin_login

        request = server.Request({
            "type": "http",
            "http_version": "1.1",
            "method": "POST",
            "scheme": "https",
            "path": "/api/admin/login",
            "headers": [],
            "client": ("192.0.2.11", 12345),
            "server": ("api.example.test", 443),
        })
        expected_key = "a-random-test-passkey-that-is-long-enough"
        with patch.dict(
            os.environ,
            {"ADMIN_PASSKEY": "", "ADMIN_KEY": expected_key},
            clear=False,
        ), patch(
            "admin_catalog_routes.catalog_store.create_admin_session",
            return_value="nlyk_adm_alias_test_session",
        ):
            result = await admin_login(AdminLoginInput(key=expected_key), request)

        assert result["authenticated"] is True
        assert result["token"] == "nlyk_adm_alias_test_session"

    asyncio.run(run())


def test_admin_sessions_enforce_a_twelve_hour_maximum(monkeypatch):
    sessions = {}
    monkeypatch.setitem(catalog_store._store, "admin_sessions", sessions)
    monkeypatch.setattr(catalog_store, "save", lambda: None)

    token = catalog_store.create_admin_session("test-admin")
    session = sessions[token]
    created = datetime.fromisoformat(session["created_at"])
    expires = datetime.fromisoformat(session["expires_at"])
    assert timedelta(0) < expires - created <= timedelta(hours=12)
    assert catalog_store.validate_admin_session(token) is not None

    session["created_at"] = (datetime.now(timezone.utc) - timedelta(hours=12, seconds=1)).isoformat()
    session["expires_at"] = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
    assert catalog_store.validate_admin_session(token) is None


def test_admin_login_failures_apply_temporary_lockout(monkeypatch):
    client_id = "rate-limit-test-client"
    admin_catalog_routes._ADMIN_LOGIN_ATTEMPTS.pop(client_id, None)
    monkeypatch.setattr(admin_catalog_routes.time, "monotonic", lambda: 100.0)

    for _ in range(admin_catalog_routes._ADMIN_LOGIN_MAX_FAILURES):
        admin_catalog_routes._record_admin_login_failure(client_id)

    assert admin_catalog_routes._admin_login_retry_after(client_id) == 900
    admin_catalog_routes._ADMIN_LOGIN_ATTEMPTS.pop(client_id, None)


def test_product_crud_and_duplication():
    """Verify adding, updating, duplicating, and archiving products."""
    admin_identity = "test_admin"

    # 1. Create product
    new_product_data = {
        "slug": "test-streetwear-tee",
        "name": "TEST STREETWEAR TEE",
        "price": 1499,
        "category": "tees",
        "stock": 30,
        "sizes": ["S", "M", "L"],
        "colors": [{"name": "BLACK", "hex": "#000000"}],
    }
    created = catalog_store.create_product(new_product_data, admin_identity=admin_identity)
    assert created["id"] is not None
    assert created["slug"] == "test-streetwear-tee"
    assert created["price"] == 1499
    assert len(created["variants"]) == 3  # S, M, L

    pid = created["id"]

    # 2. Update price and name
    updated = catalog_store.update_product(pid, {"price": 1699, "name": "UPDATED TEE"}, admin_identity=admin_identity)
    assert updated["price"] == 1699
    assert updated["name"] == "UPDATED TEE"

    # 3. Duplicate product
    cloned = catalog_store.duplicate_product(pid, admin_identity=admin_identity)
    assert cloned["status"] == "draft"
    assert "COPY" in cloned["name"]
    assert cloned["id"] != pid

    # 4. Archive product
    archived = catalog_store.delete_product(pid, permanent=False, admin_identity=admin_identity)
    assert archived is True
    assert catalog_store.get_product(pid)["status"] == "archived"

    # Clean up test products
    catalog_store.delete_product(pid, permanent=True, admin_identity=admin_identity)
    catalog_store.delete_product(cloned["id"], permanent=True, admin_identity=admin_identity)


def test_inventory_adjustment_and_atomic_decrement():
    """Verify inventory batch updates and stock decrement during order placement."""
    admin_identity = "test_admin"

    # Create temporary product with known stock
    test_prod = catalog_store.create_product({
        "slug": "test-inventory-hoodie",
        "name": "TEST HOODIE",
        "price": 2999,
        "sizes": ["M"],
        "colors": [{"name": "GREY", "hex": "#888888"}],
        "stock": 20,
    }, admin_identity=admin_identity)

    pid = test_prod["id"]
    sku = test_prod["variants"][0]["sku"]

    # 1. Update stock to 50 via batch inventory
    updated_count = catalog_store.update_inventory_batch([
        {"product_id": pid, "sku": sku, "stock": 50}
    ], admin_identity=admin_identity)
    assert updated_count == 1

    fetched = catalog_store.get_product(pid)
    assert fetched["stock"] == 50
    assert fetched["variants"][0]["stock"] == 50

    # 2. Decrement stock for order of 3 items
    adjusted = catalog_store.decrement_inventory_for_order([
        {"slug": "test-inventory-hoodie", "size": "M", "color": "GREY", "qty": 3}
    ])
    assert len(adjusted) == 1
    assert adjusted[0]["remaining"] == 47
    assert adjusted[0]["inventory_shortage"] is False

    shortage = catalog_store.decrement_inventory_for_order([
        {"slug": "test-inventory-hoodie", "size": "M", "color": "GREY", "qty": 100}
    ])
    assert shortage[0]["remaining"] == 0
    assert shortage[0]["inventory_shortage"] is True

    fetched_after = catalog_store.get_product(pid)
    assert fetched_after["stock"] == 0

    # Clean up
    catalog_store.delete_product(pid, permanent=True, admin_identity=admin_identity)


def test_server_authoritative_price_tamper_rejection():
    """
    Critical security test:
    Verify that if a client sends tampered subtotal: 10, total: 10 for a ₹999 tee,
    the server recalculates the real price (₹999), free shipping over ₹999, total ₹999,
    and saves the authoritative amount, rejecting the client spoof.
    """
    async def run():
        fake_client = AsyncMock()
        # Session check mock
        session_resp = MagicMock()
        session_resp.status_code = 200
        session_resp.json.return_value = [{"member_id": "test-member-uuid", "expires_at": "2030-01-01T00:00:00Z"}]

        # Order uniqueness check mock
        check_resp = MagicMock()
        check_resp.status_code = 200
        check_resp.json.return_value = []

        # Order insert mock
        insert_resp = MagicMock()
        insert_resp.status_code = 200
        insert_resp.json.return_value = [{"order_id": "NLO-9999"}]

        fake_client.get.side_effect = [session_resp, check_resp]
        fake_client.post.return_value = insert_resp

        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(catalog_store, "get_product", return_value={
                "price": 999,
                "name": "NALAYAK STANDARD TEE",
            }),
            patch.object(
                server,
                "cashfree_create_order",
                new=AsyncMock(return_value={"payment_session_id": "test-payment-session"}),
            ),
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client

            # Client attempts malicious tampering:
            # Submitting price: 5, subtotal: 5, total: 5 for p01 (NALAYAK STANDARD TEE - price is 999)
            tampered_input = server.OrderInput(
                email="test@example.com",
                name="Test Customer",
                phone="9876543210",
                shipping_address="123 Street",
                shipping_city="Kolkata",
                shipping_state="West Bengal",
                shipping_pincode="700016",
                items=[{
                    "slug": "nalayak-standard-tee",
                    "name": "NALAYAK STANDARD TEE",
                    "size": "M",
                    "color": "JET BLACK",
                    "qty": 2,
                    "price": 5,  # Tampered client price!
                }],
                subtotal=10,    # Tampered client subtotal!
                shipping=0,
                total=10,       # Tampered client total!
            )

            result = await server.create_order(tampered_input, nalayak_session="valid_test_session")

            # Assert server rejected the ₹10 spoof and recalculated authoritative amounts:
            # 2 * ₹999 = ₹1,998 subtotal
            # Over ₹999 -> Free shipping (₹0)
            # Total = ₹1,998
            assert result["subtotal"] == 1998
            assert result["shipping"] == 0
            assert result["total"] == 1998

            # Verify the payload posted to Supabase database has the authoritative amounts
            order_call = [c for c in fake_client.post.call_args_list if "orders" in c.args[0]][0]
            inserted_doc = order_call.kwargs["json"]
            assert inserted_doc["subtotal"] == 1998
            assert inserted_doc["total"] == 1998
            assert inserted_doc["status"] == "pending_payment"
            assert inserted_doc["payment_status"] == "PENDING"
            assert inserted_doc["items"][0]["price"] == 999
            assert inserted_doc["items"][0]["line_total"] == 1998

    asyncio.run(run())


def test_cod_checkout_persists_order_and_reserves_inventory_without_cashfree():
    async def run():
        fake_client = AsyncMock()
        session_resp = MagicMock()
        session_resp.status_code = 200
        session_resp.json.return_value = [{
            "member_id": "test-member-uuid",
            "expires_at": "2030-01-01T00:00:00Z",
        }]
        existing_resp = MagicMock()
        existing_resp.status_code = 200
        existing_resp.json.return_value = []
        insert_resp = MagicMock()
        insert_resp.status_code = 201
        insert_resp.json.return_value = [{"order_id": "NLO-COD-TEST"}]
        claim_resp = MagicMock()
        claim_resp.status_code = 200
        claim_resp.json.return_value = [{"inventory_status": "reserving"}]
        save_inventory_resp = MagicMock()
        save_inventory_resp.status_code = 200
        save_inventory_resp.json.return_value = [{
            "order_id": "NLO-COD-TEST",
            "payment_method": "Cash on Delivery (COD)",
            "payment_status": "PENDING",
            "status": "placed",
            "inventory_status": "reserved",
            "shipping_status": "ready",
        }]
        fake_client.get.side_effect = [session_resp, existing_resp]
        fake_client.post.return_value = insert_resp
        fake_client.patch.side_effect = [claim_resp, save_inventory_resp]
        notify = AsyncMock(return_value={"customer": True, "business": True})
        checkout_input = server.OrderInput(
            payment_method="Cash on Delivery (COD)",
            email="test@example.com",
            name="Test Customer",
            phone="9876543210",
            shipping_address="123 Street",
            shipping_city="Kolkata",
            shipping_state="West Bengal",
            shipping_pincode="700016",
            items=[{
                "slug": "nalayak-test-product",
                "size": "M",
                "color": "Black",
                "qty": 1,
                "price": 1,
            }],
            checkout_attempt_id="12345678-1234-4234-8234-123456789012",
            tracking_token="a" * 64,
        )

        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(catalog_store, "get_product", return_value={
                "price": 500,
                "name": "NALAYAK TEST PRODUCT",
            }),
            patch.object(catalog_store, "decrement_inventory_for_order", return_value=[
                {"inventory_shortage": False},
            ]) as reserve_inventory,
            patch.object(server, "cashfree_create_order", new=AsyncMock()) as create_payment,
            patch.object(server, "_notify_order_event", new=notify),
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            result = await server.create_order(
                checkout_input,
                nalayak_session="valid_test_session",
            )

        inserted_order = fake_client.post.call_args.kwargs["json"]
        assert inserted_order["payment_method"] == "Cash on Delivery (COD)"
        assert inserted_order["payment_status"] == "PENDING"
        assert inserted_order["status"] == "placed"
        assert result["paymentMethod"] == "Cash on Delivery (COD)"
        assert result["inventoryStatus"] == "reserved"
        assert "paymentSessionId" not in result
        create_payment.assert_not_awaited()
        reserve_inventory.assert_called_once_with(inserted_order["items"])
        notify.assert_awaited_once()

    asyncio.run(run())


def test_checkout_rejects_products_missing_from_authoritative_catalog():
    async def run():
        fake_client = AsyncMock()
        session_resp = MagicMock()
        session_resp.status_code = 200
        session_resp.json.return_value = [{
            "member_id": "test-member-uuid",
            "expires_at": "2030-01-01T00:00:00Z",
        }]
        check_resp = MagicMock()
        check_resp.status_code = 200
        check_resp.json.return_value = []
        fake_client.get.side_effect = [session_resp, check_resp]

        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(catalog_store, "get_product", return_value=None),
            patch.object(server, "cashfree_create_order", new=AsyncMock()) as create_payment,
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            order_input = server.OrderInput(
                email="test@example.com",
                name="Test Customer",
                phone="9876543210",
                shipping_address="123 Street",
                shipping_city="Kolkata",
                shipping_state="West Bengal",
                shipping_pincode="700016",
                items=[{
                    "slug": "unknown-product",
                    "name": "Forged Product",
                    "qty": 1,
                    "price": 1,
                }],
            )
            with pytest.raises(HTTPException) as exc:
                await server.create_order(order_input, nalayak_session="valid_test_session")

        assert exc.value.status_code == 400
        assert exc.value.detail == "product_not_available"
        create_payment.assert_not_awaited()
        fake_client.post.assert_not_awaited()

    asyncio.run(run())


def test_checkout_rejects_incomplete_shipping_address_before_payment():
    async def run():
        fake_client = AsyncMock()
        session_resp = MagicMock()
        session_resp.status_code = 200
        session_resp.json.return_value = [{
            "member_id": "test-member-uuid",
            "expires_at": "2030-01-01T00:00:00Z",
        }]
        fake_client.get.return_value = session_resp

        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(server, "cashfree_create_order", new=AsyncMock()) as create_payment,
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            order_input = server.OrderInput(
                email="test@example.com",
                name="Test Customer",
                phone="9876543210",
                shipping_address="Flat 1",
                shipping_city="Kolkata",
                shipping_state="West Bengal",
                shipping_pincode="700016",
                items=[{"slug": "test-product", "qty": 1, "price": 1000}],
            )
            with pytest.raises(HTTPException) as exc:
                await server.create_order(order_input, nalayak_session="valid_test_session")

        assert exc.value.status_code == 400
        assert exc.value.detail == "invalid_shipping_address"
        create_payment.assert_not_awaited()
        fake_client.post.assert_not_awaited()

    asyncio.run(run())


def test_checkout_uses_storefront_shipping_fee_below_free_shipping_threshold():
    async def run():
        fake_client = AsyncMock()
        session_resp = MagicMock()
        session_resp.status_code = 200
        session_resp.json.return_value = [{
            "member_id": "test-member-uuid",
            "expires_at": "2030-01-01T00:00:00Z",
        }]
        check_resp = MagicMock()
        check_resp.status_code = 200
        check_resp.json.return_value = []
        insert_resp = MagicMock()
        insert_resp.status_code = 201
        insert_resp.json.return_value = [{"order_id": "NLO-5555"}]
        fake_client.get.side_effect = [session_resp, check_resp]
        fake_client.post.return_value = insert_resp
        create_payment = AsyncMock(return_value={
            "payment_session_id": "test-payment-session",
        })

        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(catalog_store, "get_product", return_value={
                "price": 500,
                "name": "NALAYAK TEST PRODUCT",
            }),
            patch.object(server, "cashfree_create_order", new=create_payment),
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            order_input = server.OrderInput(
                email="test@example.com",
                name="Test Customer",
                phone="9876543210",
                shipping_address="123 Street",
                shipping_city="Kolkata",
                shipping_state="West Bengal",
                shipping_pincode="700016",
                items=[{
                    "slug": "nalayak-test-product",
                    "qty": 1,
                    "price": 1,
                }],
            )

            result = await server.create_order(
                order_input,
                nalayak_session="valid_test_session",
            )

        assert result["subtotal"] == 500
        assert result["shipping"] == 99
        assert result["total"] == 599
        assert result["depositAmount"] == 499
        assert result["balanceDue"] == 100
        assert create_payment.await_args.kwargs["amount"] == 499

    asyncio.run(run())


@pytest.mark.parametrize(
    "club_member,should_checkout",
    [
        ({"membership_type": "free", "is_founding_member": False}, False),
        ({"membership_type": "club", "is_founding_member": False}, True),
        ({"membership_type": "free", "is_founding_member": True}, True),
    ],
)
def test_checkout_enforces_club_product_access(club_member, should_checkout):
    async def run():
        fake_client = AsyncMock()
        session_resp = MagicMock()
        session_resp.status_code = 200
        session_resp.json.return_value = [{
            "member_id": "test-member-uuid",
            "expires_at": "2030-01-01T00:00:00Z",
        }]
        check_resp = MagicMock()
        check_resp.status_code = 200
        check_resp.json.return_value = []
        insert_resp = MagicMock()
        insert_resp.status_code = 201
        insert_resp.json.return_value = [{"order_id": "NLO-5556"}]
        fake_client.get.side_effect = [session_resp, check_resp]
        fake_client.post.return_value = insert_resp
        create_payment = AsyncMock(return_value={
            "payment_session_id": "test-payment-session",
        })

        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(catalog_store, "get_product", return_value={
                "price": 500,
                "name": "NALAYAK CLUB TEST PRODUCT",
                "status": "active",
                "stock": 10,
                "clubOnly": True,
            }),
            patch.object(server, "_club_get_member", new=AsyncMock(return_value=club_member)),
            patch.object(server, "cashfree_create_order", new=create_payment),
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client
            order_input = server.OrderInput(
                email="test@example.com",
                name="Test Customer",
                phone="9876543210",
                shipping_address="123 Street",
                shipping_city="Kolkata",
                shipping_state="West Bengal",
                shipping_pincode="700016",
                items=[{
                    "slug": "club-test-product",
                    "size": "M",
                    "color": "Black",
                    "qty": 1,
                    "price": 1,
                }],
            )

            if should_checkout:
                result = await server.create_order(
                    order_input,
                    nalayak_session="valid_test_session",
                )
                assert result["total"] == 599
                create_payment.assert_awaited_once()
            else:
                with pytest.raises(HTTPException) as exc:
                    await server.create_order(
                        order_input,
                        nalayak_session="valid_test_session",
                    )
                assert exc.value.status_code == 403
                assert exc.value.detail == "club_membership_required"
                create_payment.assert_not_awaited()

    asyncio.run(run())


def test_coupon_validation_in_checkout():
    """Verify server applies valid coupons (e.g. WELCOME10) and calculates correct discount."""
    async def run():
        fake_client = AsyncMock()
        session_resp = MagicMock()
        session_resp.status_code = 200
        session_resp.json.return_value = [{"member_id": "test-member-uuid", "expires_at": "2030-01-01T00:00:00Z"}]

        check_resp = MagicMock()
        check_resp.status_code = 200
        check_resp.json.return_value = []

        insert_resp = MagicMock()
        insert_resp.status_code = 200
        insert_resp.json.return_value = [{"order_id": "NLO-8888"}]

        fake_client.get.side_effect = [session_resp, check_resp]
        fake_client.post.return_value = insert_resp

        with (
            patch.object(server, "supabase_rest_headers", return_value={}),
            patch.object(server, "supabase_rest_url", return_value="https://example.invalid"),
            patch.object(catalog_store, "get_product", return_value={
                "price": 999,
                "name": "NALAYAK STANDARD TEE",
            }),
            patch.object(
                server,
                "cashfree_create_order",
                new=AsyncMock(return_value={"payment_session_id": "test-payment-session"}),
            ),
            patch.object(server._httpx, "AsyncClient") as client_class,
        ):
            client_class.return_value.__aenter__.return_value = fake_client

            # 2 * 999 = 1998. WELCOME10 gives 10% off = ₹200.
            order_input = server.OrderInput(
                email="coupon_customer@example.com",
                name="Coupon User",
                phone="9876543210",
                shipping_address="Street 42",
                shipping_city="Kolkata",
                shipping_state="West Bengal",
                shipping_pincode="700016",
                items=[{
                    "slug": "nalayak-standard-tee",
                    "name": "NALAYAK STANDARD TEE",
                    "size": "L",
                    "color": "JET BLACK",
                    "qty": 2,
                    "price": 999,
                }],
                discount_code="WELCOME10",
            )

            result = await server.create_order(order_input, nalayak_session="valid_test_session")
            assert result["subtotal"] == 1998
            assert result["discount"] == 200
            assert result["total"] == 1798

            order_call = [c for c in fake_client.post.call_args_list if "orders" in c.args[0]][0]
            inserted_doc = order_call.kwargs["json"]
            assert inserted_doc["discount_code"] == "WELCOME10"
            assert inserted_doc["discount_amount"] == 200
            assert inserted_doc["total"] == 1798

    asyncio.run(run())


def test_cashfree_club_membership_routes_are_registered_without_razorpay():
    routes = server.app.openapi()["paths"]

    assert "/api/club/cashfree/create-order" in routes
    assert "/api/club/verify-payment" in routes
    assert "/api/razorpay/create-order" not in routes
    assert "/api/razorpay/verify" not in routes
