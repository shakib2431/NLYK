BEGIN;

ALTER TABLE public.orders
    DROP CONSTRAINT IF EXISTS orders_status_check;

ALTER TABLE public.orders
    ADD CONSTRAINT orders_status_check
    CHECK (
        status IS NULL
        OR status IN (
            'placed',
            'confirmed',
            'processing',
            'shipped',
            'delivered',
            'cancelled',
            'pending_payment'
        )
    );

COMMIT;
