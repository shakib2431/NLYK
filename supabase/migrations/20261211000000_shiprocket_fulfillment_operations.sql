BEGIN;

ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS shiprocket_courier_rate numeric,
    ADD COLUMN IF NOT EXISTS shiprocket_error text,
    ADD COLUMN IF NOT EXISTS shiprocket_tracking_events jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMIT;
