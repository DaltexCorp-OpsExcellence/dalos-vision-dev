-- Rejection Review v2, script 17: people copied on every Rejection Review email (list 'copy' in rr_step_assignments).
-- They get their own separate copy, have nothing to decide, and are shown in the case history only (not under "Will be emailed").
-- Applies at once, open cases included. Nobody is on the list until a row is added. Undo: the _down file.
-- Works in any order with rr-notify: the older function ignores the list, the newer one runs without it.

ALTER TABLE public.rr_step_assignments DROP CONSTRAINT rr_step_assignments_step_check;
ALTER TABLE public.rr_step_assignments ADD CONSTRAINT rr_step_assignments_step_check CHECK (step IN ('review','decide','notify','board','copy'));

CREATE FUNCTION public.rr_email_copy(p_event_id uuid) RETURNS TABLE(user_id uuid, name text, email text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT n.user_id, n.full_name, n.email FROM public.rr_events e JOIN public.rr_cases c ON c.id = e.case_id
   CROSS JOIN LATERAL public.fn_rr_named('copy', c.product_id, c.packhouse_id) n
   WHERE e.id = p_event_id AND nullif(btrim(n.email), '') IS NOT NULL
$$;
REVOKE ALL ON FUNCTION public.rr_email_copy(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rr_email_copy(uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
