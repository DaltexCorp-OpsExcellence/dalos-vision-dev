-- Rejection Review v2, script 19: a final decision stays final, and a new round shows the earlier ones.
-- 1. Lock: an edit can no longer change the decision after an exception or a board decision (approved rejections were locked already).
--    Everything else on the inspection can still be edited. The review functions set dalos.review_rpc and are not affected.
-- 2. rr_earlier_rounds: the closed rounds before this one, for the review page. Details only for people who can open that round.
-- 3. rr_email_previous: the last earlier decision, for the emails (service role only).
-- Undo: the _down file.

CREATE OR REPLACE FUNCTION public.fn_inspections_review_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE v_rpc boolean := coalesce(current_setting('dalos.review_rpc', true), '') = 'on';
BEGIN
  IF v_rpc THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.review_state IS NOT NULL THEN
      RAISE EXCEPTION 'review_state can only be set by the rejection flow' USING ERRCODE = 'PT409';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.review_state IS DISTINCT FROM OLD.review_state THEN
    RAISE EXCEPTION 'review_state can only be changed by the rejection flow' USING ERRCODE = 'PT409';
  END IF;
  IF OLD.review_state IN ('awaiting','confirmed')
     AND (NEW.decision IS DISTINCT FROM OLD.decision OR NEW.status IS DISTINCT FROM OLD.status) THEN
    RAISE EXCEPTION 'Inspection % is in QC review (%): decide on the review page first', OLD.id, OLD.review_state
      USING ERRCODE = 'PT409';
  END IF;
  -- final: an exception, or a decision by the board
  IF (OLD.review_state = 'exception' OR OLD.status IN ('Special Accept','Special Reject'))
     AND (NEW.decision IS DISTINCT FROM OLD.decision OR NEW.status IS DISTINCT FROM OLD.status) THEN
    RAISE EXCEPTION 'The decision on % is final (%) and is locked. Nothing was saved: reload the page, then save your other changes again.', OLD.id,
      CASE WHEN OLD.review_state = 'exception' THEN 'exception granted' ELSE 'decided by the board' END USING ERRCODE = 'PT409';
  END IF;
  RETURN NEW;
END $function$;

CREATE FUNCTION public.rr_earlier_rounds(p_case_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE c public.rr_cases%ROWTYPE;
BEGIN
  SELECT * INTO c FROM public.rr_cases WHERE id = p_case_id;
  IF NOT FOUND THEN RETURN '[]'::jsonb; END IF;
  IF NOT public.fn_rr_can_see(c.id) THEN RAISE EXCEPTION 'You cannot open this lot' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT coalesce(jsonb_agg(jsonb_build_object('case_id', x.id, 'round', x.round, 'outcome', x.outcome,
            'opened_at', x.opened_at, 'closed_at', x.closed_at, 'closed_by_name', public.fn_rr_name(x.closed_by),
            'detail', CASE WHEN public.fn_rr_can_see(x.id) THEN public.rr_case(x.id) END) ORDER BY x.round DESC), '[]'::jsonb)
            FROM public.rr_cases x WHERE x.inspection_id = c.inspection_id AND x.applies = c.applies AND x.round < c.round AND x.current_step = 'closed');
END $function$;
REVOKE ALL ON FUNCTION public.rr_earlier_rounds(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rr_earlier_rounds(uuid) TO authenticated;

CREATE FUNCTION public.rr_email_previous(p_event_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT jsonb_build_object('round', x.round, 'outcome', x.outcome, 'by', public.fn_rr_name(x.closed_by), 'at', x.closed_at,
           'expected_claim_pct', x.expected_claim_pct, 'note', f.note, 'admin_override', f.admin_override, 'role', f.actor_role)
    FROM public.rr_events e JOIN public.rr_cases c ON c.id = e.case_id
    JOIN public.rr_cases x ON x.inspection_id = c.inspection_id AND x.applies = c.applies AND x.round < c.round AND x.current_step = 'closed'
    LEFT JOIN LATERAL (SELECT d.note, d.admin_override, d.actor_role FROM public.rr_events d WHERE d.case_id = x.id
                         AND d.event IN ('rr_approved','rr_exception','rr_decided','rr_board_decided') ORDER BY d.seq DESC LIMIT 1) f ON true
   WHERE e.id = p_event_id ORDER BY x.round DESC LIMIT 1
$function$;
REVOKE ALL ON FUNCTION public.rr_email_previous(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rr_email_previous(uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
