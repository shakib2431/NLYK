ALTER TABLE public.orders
    ADD COLUMN IF NOT EXISTS discount_code text,
    ADD COLUMN IF NOT EXISTS discount_amount integer NOT NULL DEFAULT 0;
