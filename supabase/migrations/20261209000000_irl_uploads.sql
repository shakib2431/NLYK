BEGIN;

CREATE TABLE IF NOT EXISTS public.irl_uploads (
    id text PRIMARY KEY,
    user_id text,
    order_id text NOT NULL,
    storage_path text NOT NULL,
    original_filename text,
    content_type text NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    is_deleted boolean NOT NULL DEFAULT false,
    consent_granted_at timestamptz NOT NULL,
    consent_version text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.irl_uploads
    ADD COLUMN IF NOT EXISTS user_id text,
    ADD COLUMN IF NOT EXISTS order_id text,
    ADD COLUMN IF NOT EXISTS storage_path text,
    ADD COLUMN IF NOT EXISTS original_filename text,
    ADD COLUMN IF NOT EXISTS content_type text,
    ADD COLUMN IF NOT EXISTS status text DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS is_deleted boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS consent_granted_at timestamptz,
    ADD COLUMN IF NOT EXISTS consent_version text,
    ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

UPDATE public.irl_uploads
SET status = 'pending'
WHERE status IS NULL;

UPDATE public.irl_uploads
SET is_deleted = false
WHERE is_deleted IS NULL;

ALTER TABLE public.irl_uploads
    ALTER COLUMN status SET DEFAULT 'pending',
    ALTER COLUMN status SET NOT NULL,
    ALTER COLUMN is_deleted SET DEFAULT false,
    ALTER COLUMN is_deleted SET NOT NULL;

CREATE INDEX IF NOT EXISTS irl_uploads_public_feed_idx
    ON public.irl_uploads (created_at DESC)
    WHERE status = 'approved' AND is_deleted = false;

CREATE INDEX IF NOT EXISTS irl_uploads_order_id_idx
    ON public.irl_uploads (order_id);

ALTER TABLE public.irl_uploads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.irl_uploads FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.irl_uploads TO service_role;

INSERT INTO storage.buckets (
    id,
    name,
    public,
    file_size_limit,
    allowed_mime_types
)
VALUES (
    'irl',
    'irl',
    false,
    8388608,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 8388608,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

COMMIT;
