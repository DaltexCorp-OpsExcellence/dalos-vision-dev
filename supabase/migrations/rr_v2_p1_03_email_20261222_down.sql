-- Undo of rr_v2_p1_03_email_20261222. Stops v2 emails; cases and history stay. Run before the script 2 undo.
SET LOCAL lock_timeout = '3s';
DROP TRIGGER IF EXISTS trg_rr_events_notify ON public.rr_events;
DROP FUNCTION IF EXISTS public.fn_rr_events_notify(), public.rr_email_log(uuid, jsonb), public.rr_email_context(uuid);
NOTIFY pgrst, 'reload schema';
