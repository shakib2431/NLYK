BEGIN;

ALTER TABLE public.members
    ADD COLUMN IF NOT EXISTS created_at timestamptz;

ALTER TABLE public.members
    ALTER COLUMN created_at SET DEFAULT now();

ALTER TABLE public.members
    ADD COLUMN IF NOT EXISTS last_sign_in timestamptz;

CREATE INDEX IF NOT EXISTS members_created_at_idx
    ON public.members (created_at DESC)
    WHERE created_at IS NOT NULL;

COMMIT;
