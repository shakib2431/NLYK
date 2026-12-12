BEGIN;

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS payment_status text,
    ADD COLUMN IF NOT EXISTS payment_method text,
    ADD COLUMN IF NOT EXISTS cashfree_order_id text,
    ADD COLUMN IF NOT EXISTS cashfree_payment_session_id text,
    ADD COLUMN IF NOT EXISTS cashfree_payment_id text,
    ADD COLUMN IF NOT EXISTS payment_updated_at timestamptz,
    ADD COLUMN IF NOT EXISTS receipt_email_status text,
    ADD COLUMN IF NOT EXISTS inventory_status text,
    ADD COLUMN IF NOT EXISTS shipping_status text,
    ADD COLUMN IF NOT EXISTS shipping_city text,
    ADD COLUMN IF NOT EXISTS shipping_state text,
    ADD COLUMN IF NOT EXISTS shipping_pincode text,
    ADD COLUMN IF NOT EXISTS shipping_provider text,
    ADD COLUMN IF NOT EXISTS shipping_updated_at timestamptz,
    ADD COLUMN IF NOT EXISTS tracking_awb text,
    ADD COLUMN IF NOT EXISTS tracking_partner text,
    ADD COLUMN IF NOT EXISTS tracking_url text,
    ADD COLUMN IF NOT EXISTS shipped_at timestamptz,
    ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
    ADD COLUMN IF NOT EXISTS shiprocket_order_id bigint,
    ADD COLUMN IF NOT EXISTS shiprocket_shipment_id bigint,
    ADD COLUMN IF NOT EXISTS shiprocket_awb text,
    ADD COLUMN IF NOT EXISTS shiprocket_courier_id bigint,
    ADD COLUMN IF NOT EXISTS shiprocket_courier_name text,
    ADD COLUMN IF NOT EXISTS shiprocket_label_url text,
    ADD COLUMN IF NOT EXISTS shiprocket_pickup_status text;

CREATE UNIQUE INDEX IF NOT EXISTS orders_cashfree_order_id_unique
    ON public.orders (cashfree_order_id)
    WHERE cashfree_order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS orders_shiprocket_shipment_id_unique
    ON public.orders (shiprocket_shipment_id)
    WHERE shiprocket_shipment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS orders_shiprocket_order_id_unique
    ON public.orders (shiprocket_order_id)
    WHERE shiprocket_order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS orders_shiprocket_awb_unique
    ON public.orders (shiprocket_awb)
    WHERE shiprocket_awb IS NOT NULL;

COMMIT;
