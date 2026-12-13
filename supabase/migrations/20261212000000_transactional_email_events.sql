BEGIN;

CREATE TABLE IF NOT EXISTS public.transactional_email_events (
    event_key text PRIMARY KEY,
    order_id text NOT NULL,
    event_type text NOT NULL,
    audience text NOT NULL CHECK (audience IN ('customer', 'business')),
    status text NOT NULL CHECK (status IN ('sending', 'sent', 'failed')),
    attempts integer NOT NULL DEFAULT 1 CHECK (attempts > 0),
    provider_message_id text,
    last_error_code text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS transactional_email_events_order_id_idx
    ON public.transactional_email_events (order_id, created_at DESC);

ALTER TABLE public.transactional_email_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.transactional_email_events FROM anon, authenticated;
GRANT ALL ON public.transactional_email_events TO service_role;

COMMIT;
