# NALAYAK IRL community uploads

## Customer and moderation flow

Customers open the secure order-tracking link from their order confirmation after delivery, choose a JPEG, PNG, WebP, or GIF image (maximum 8 MiB), and explicitly consent to public display if the submission is approved. The backend verifies the tracking token against the delivered order, stores the image in the private Supabase `irl` bucket, and records the submission as `pending`.

An admin reviews pending submissions in **Admin → IRL**. Approval publishes the image in the homepage feed; unpublishing hides it, and deletion hides the row and removes its stored image. Editorial lookbook entries remain supported alongside customer submissions.

## Deployment requirements

1. Apply `supabase/migrations/20261209000000_irl_uploads.sql` to the Supabase project before deploying the backend.
2. Configure `SUPABASE_URL` and either `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_FUNCTION_SECRET` in the backend environment. These are server-only secrets; never add them to frontend environment variables.
3. Keep the Supabase `irl` bucket private. The migration enforces this and blocks direct `anon`/`authenticated` access to the table.
4. Deploy the backend and frontend together. Test with a delivered order’s secure tracking link, approve the pending image in Admin, then confirm it appears on the homepage. Also test unpublish and delete.

If Supabase is unavailable or unconfigured, upload, moderation, and public-feed API requests return errors rather than pretending the workflow succeeded.
