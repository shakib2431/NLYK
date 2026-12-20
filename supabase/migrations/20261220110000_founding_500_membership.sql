BEGIN;

ALTER TABLE public.members
    ADD COLUMN IF NOT EXISTS is_founding_member boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS founding_number integer,
    ADD COLUMN IF NOT EXISTS club_payment_order_id text;

DO $$
BEGIN
    IF (
        SELECT count(*)
        FROM public.members
        WHERE is_founding_member IS TRUE
    ) > 500 THEN
        RAISE EXCEPTION 'Existing founding members exceed the 500-member limit';
    END IF;
END;
$$;

WITH numbered_founders AS (
    SELECT
        id,
        row_number() OVER (
            ORDER BY joined_at NULLS FIRST, id
        )::integer AS founding_number
    FROM public.members
    WHERE is_founding_member IS TRUE
      AND founding_number IS NULL
)
UPDATE public.members AS member
SET founding_number = numbered_founders.founding_number
FROM numbered_founders
WHERE member.id = numbered_founders.id;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.members'::regclass
          AND conname = 'members_founding_number_range'
    ) THEN
        ALTER TABLE public.members
            ADD CONSTRAINT members_founding_number_range
            CHECK (founding_number IS NULL OR founding_number BETWEEN 1 AND 500);
    END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS members_founding_number_unique_idx
    ON public.members (founding_number)
    WHERE founding_number IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.founding_membership_counter (
    id boolean PRIMARY KEY DEFAULT true CHECK (id IS TRUE),
    claimed_count integer NOT NULL CHECK (claimed_count BETWEEN 0 AND 500)
);

INSERT INTO public.founding_membership_counter (id, claimed_count)
SELECT
    true,
    count(*)::integer
FROM public.members
WHERE is_founding_member IS TRUE
ON CONFLICT (id) DO UPDATE
SET claimed_count = GREATEST(
    public.founding_membership_counter.claimed_count,
    EXCLUDED.claimed_count
);

CREATE OR REPLACE FUNCTION public.get_founding_membership_status()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT jsonb_build_object(
        'claimed',
        (SELECT count(*)::integer
         FROM public.members
         WHERE is_founding_member IS TRUE),
        'limit',
        500
    );
$$;

CREATE OR REPLACE FUNCTION public.activate_founding_membership(
    p_member_id uuid,
    p_order_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    member_row public.members%ROWTYPE;
    claimed integer;
    actual_claimed integer;
    assigned_number integer;
BEGIN
    SELECT *
    INTO member_row
    FROM public.members
    WHERE id = p_member_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('activated', false, 'reason', 'member_not_found');
    END IF;

    IF member_row.is_founding_member IS TRUE
       AND member_row.founding_number IS NOT NULL
       AND member_row.club_payment_order_id = p_order_id THEN
        RETURN jsonb_build_object(
            'activated', true,
            'founding_number', member_row.founding_number
        );
    END IF;

    IF member_row.membership_type IS NOT NULL
       AND member_row.membership_type NOT IN ('', 'free') THEN
        RETURN jsonb_build_object('activated', false, 'reason', 'membership_already_active');
    END IF;

    INSERT INTO public.founding_membership_counter (id, claimed_count)
    VALUES (true, 0)
    ON CONFLICT (id) DO NOTHING;

    SELECT claimed_count
    INTO claimed
    FROM public.founding_membership_counter
    WHERE id IS TRUE
    FOR UPDATE;

    SELECT count(*)::integer
    INTO actual_claimed
    FROM public.members
    WHERE is_founding_member IS TRUE;

    claimed := GREATEST(claimed, actual_claimed);
    IF claimed >= 500 THEN
        UPDATE public.founding_membership_counter
        SET claimed_count = 500
        WHERE id IS TRUE;
        RETURN jsonb_build_object('activated', false, 'reason', 'sold_out');
    END IF;

    assigned_number := claimed + 1;

    UPDATE public.members
    SET membership_type = 'club',
        is_founding_member = true,
        founding_number = assigned_number,
        club_payment_order_id = p_order_id
    WHERE id = p_member_id;

    UPDATE public.founding_membership_counter
    SET claimed_count = assigned_number
    WHERE id IS TRUE;

    RETURN jsonb_build_object(
        'activated', true,
        'founding_number', assigned_number
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_founding_membership_status() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.activate_founding_membership(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_founding_membership_status() TO service_role;
GRANT EXECUTE ON FUNCTION public.activate_founding_membership(uuid, text) TO service_role;

COMMIT;
