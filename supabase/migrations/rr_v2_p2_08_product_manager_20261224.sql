-- Rejection Review v2, script 8: the Product Manager decides escalated lots, and Commercial is told.
-- Before: a reviewer's Escalate went straight to the board.  Now: review -> Product Manager -> board only if the Product Manager sends it.
-- DEPLOY the new rr-notify FIRST (it understands both versions), then run this, then push the matching rejection_v2.js.
--
-- Adds:     rr_watchers (who was told about a case), 2 columns on rr_cases, rr_decide, fn_rr_resolve,
--           and two config lists: 'decide' (Product Manager, falls back to Admins) and 'notify' (Commercial, no fallback).
-- Replaces: only new-review functions, checks and triggers (rr_ and fn_rr_).
-- Not touched: inspections, its guard, submit_rejection, qc_review_decide, board_decide, the save functions, today's emails.
-- The lot:  stays Rejected and awaiting while the Product Manager has it, so it is locked as today. Their decision writes the same
--           values as a reviewer's (confirmed, or exception = Accepted). The board writes Special Accept or Special Reject, as before.
-- Cases already with the board stay there and finish there.
-- Undo:     rr_v2_p2_08_product_manager_20261224_down.sql, until the new step has been used.
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

-- ---------- 1. tables ----------
ALTER TABLE public.rr_cases ADD COLUMN board_sent_by uuid, ADD COLUMN board_sent_at timestamptz;
COMMENT ON COLUMN public.rr_cases.board_sent_by IS 'The Product Manager who sent it to the board. NULL when a reviewer sent it there directly (before script 8)';

CREATE TABLE public.rr_watchers (
  case_id  uuid NOT NULL REFERENCES public.rr_cases(id),
  user_id  uuid NOT NULL,
  via      text NOT NULL CHECK (via IN ('user','role')),
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (case_id, user_id)
);
CREATE INDEX rr_watchers_user_idx ON public.rr_watchers (user_id);
COMMENT ON TABLE public.rr_watchers IS 'Rejection review v2: people told about an escalated case. They can open it and add notes, never decide';
ALTER TABLE public.rr_watchers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rr_watchers FROM PUBLIC, anon, authenticated, service_role, dalos_readonly;

ALTER TABLE public.rr_step_assignments DROP CONSTRAINT rr_step_assignments_step_check, ADD CONSTRAINT rr_step_assignments_step_check CHECK (step IN ('review', 'decide', 'notify', 'board'));
ALTER TABLE public.rr_cases DROP CONSTRAINT rr_cases_current_step_check, ADD CONSTRAINT rr_cases_current_step_check CHECK (current_step IN ('review', 'decide', 'board', 'closed'));
ALTER TABLE public.rr_cases DROP CONSTRAINT rr_cases_outcome_check, ADD CONSTRAINT rr_cases_outcome_check CHECK (outcome IN ('approved', 'exception', 'pm_exception', 'pm_rejected', 'board_exception', 'board_rejected'));
ALTER TABLE public.rr_cases DROP CONSTRAINT rr_cases_board_chk, ADD CONSTRAINT rr_cases_board_chk CHECK ((current_step NOT IN ('decide','board') AND coalesce(outcome, '') NOT IN ('pm_exception','pm_rejected','board_exception','board_rejected'))
    OR (expected_claim_pct IS NOT NULL AND escalated_by IS NOT NULL AND escalated_at IS NOT NULL));
ALTER TABLE public.rr_cases DROP CONSTRAINT rr_cases_self_decide_chk, ADD CONSTRAINT rr_cases_self_decide_chk CHECK (coalesce(outcome, '') NOT IN ('pm_exception','pm_rejected','board_exception','board_rejected')
    OR (closed_by <> escalated_by AND closed_by <> coalesce(board_sent_by, escalated_by)));
ALTER TABLE public.rr_tasks DROP CONSTRAINT rr_tasks_step_check, ADD CONSTRAINT rr_tasks_step_check CHECK (step IN ('review', 'decide', 'board'));
ALTER TABLE public.rr_tasks DROP CONSTRAINT rr_tasks_action_check, ADD CONSTRAINT rr_tasks_action_check CHECK (action IN ('approved', 'exception', 'escalated', 'pm_exception', 'pm_rejected', 'sent_to_board', 'board_exception', 'board_rejected', 'decided_by_other'));
ALTER TABLE public.rr_events DROP CONSTRAINT rr_events_event_check, ADD CONSTRAINT rr_events_event_check CHECK (event IN ('rr_opened', 'rr_approved', 'rr_exception', 'rr_escalated', 'rr_decided', 'rr_sent_to_board', 'rr_board_decided', 'rr_reminder', 'rr_emailed', 'note'));
ALTER TABLE public.rr_events DROP CONSTRAINT rr_events_step_check, ADD CONSTRAINT rr_events_step_check CHECK (step IN ('trigger', 'review', 'decide', 'board'));
ALTER TABLE public.rr_events DROP CONSTRAINT rr_events_note_chk, ADD CONSTRAINT rr_events_note_chk CHECK (event NOT IN ('rr_exception','rr_escalated','rr_decided','rr_sent_to_board','rr_board_decided','note') OR coalesce(btrim(note), '') <> '');

-- ---------- 2. functions ----------
-- the resolver, able to leave out more than one person (both people who escalated, at the board)
CREATE FUNCTION public.fn_rr_resolve(p_step text, p_product_id text, p_packhouse_id text, p_exclude uuid[])
RETURNS TABLE (user_id uuid, full_name text, email text, via text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
  WITH named AS (
    SELECT n.* FROM public.fn_rr_named(p_step, p_product_id, p_packhouse_id) n
     WHERE n.user_id <> ALL (array_remove(p_exclude, NULL)))
  SELECT * FROM named
  UNION ALL
  SELECT u.id, u.full_name, u.email, 'admin_fallback' FROM public.users u
   WHERE u.role = 'admin' AND u.active AND u.id <> ALL (array_remove(p_exclude, NULL))
     AND NOT EXISTS (SELECT 1 FROM named)
$f$;

CREATE OR REPLACE FUNCTION public.rr_resolve(p_step text, p_product_id text, p_packhouse_id text, p_exclude uuid DEFAULT NULL)
RETURNS TABLE (user_id uuid, full_name text, email text, via text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
  SELECT * FROM public.fn_rr_resolve(p_step, p_product_id, p_packhouse_id, ARRAY[p_exclude])
$f$;

CREATE OR REPLACE FUNCTION public.fn_rr_open_tasks(p_case_id uuid, p_step text, p_exclude uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE v_n int; v_fb boolean;
BEGIN
  INSERT INTO public.rr_tasks (case_id, step, user_id, via)
  SELECT c.id, p_step, r.user_id, r.via
    FROM public.rr_cases c, LATERAL public.fn_rr_resolve(p_step, c.product_id, c.packhouse_id, ARRAY[p_exclude, c.escalated_by]) r
   WHERE c.id = p_case_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n = 0 THEN RAISE EXCEPTION 'Nobody can act on this step. Ask an Admin to check the reviewer lists.' USING ERRCODE = 'PT409'; END IF;
  SELECT bool_or(via = 'admin_fallback') INTO v_fb FROM public.rr_tasks
   WHERE case_id = p_case_id AND step = p_step AND closed_at IS NULL;
  RETURN jsonb_build_object('tasks', v_n, 'admin_fallback', v_fb);
END $f$;

CREATE OR REPLACE FUNCTION public.fn_rr_can_see(p_case_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
  SELECT coalesce(public.rf_my_role() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.rr_cases c WHERE c.id = p_case_id
       AND (public.rf_my_role() = 'admin' OR c.opened_by = auth.uid()
         OR EXISTS (SELECT 1 FROM public.rr_tasks t WHERE t.case_id = c.id AND t.user_id = auth.uid())
         OR EXISTS (SELECT 1 FROM public.rr_watchers w WHERE w.case_id = c.id AND w.user_id = auth.uid())
         -- Commercial (the role, or anyone on the Commercial list) sees nothing before a lot is escalated
         OR (public.has_packhouse_access(c.packhouse_id) AND (c.escalated_at IS NOT NULL
             OR NOT (public.rf_my_role() = 'commercial' OR EXISTS (SELECT 1 FROM public.rr_step_assignments a WHERE a.step = 'notify' AND a.active
                       AND (a.user_id = auth.uid() OR a.role = public.rf_my_role()))))))), false)
$f$;

CREATE OR REPLACE FUNCTION public.rr_is_named() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
  SELECT public.rf_my_role() IS NOT NULL AND (
       EXISTS (SELECT 1 FROM public.rr_tasks t WHERE t.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.rr_watchers w WHERE w.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.rr_step_assignments a WHERE a.active
                  AND ((a.kind = 'user' AND a.user_id = auth.uid()) OR (a.kind = 'role' AND a.role = public.rf_my_role()))))
$f$;

CREATE OR REPLACE FUNCTION public.rr_review(p_case_id uuid, p_action text, p_note text DEFAULT NULL,
                                 p_exception_reason text DEFAULT NULL, p_claim_pct numeric DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE
  v_uid uuid := auth.uid(); v_role text := public.rf_my_role(); v_note text := nullif(btrim(p_note), '');
  c public.rr_cases%ROWTYPE; v_task uuid; v_act text; v_ev text; v_t jsonb := '{}'; v_told int;
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  SELECT * INTO c FROM public.rr_cases WHERE id = p_case_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Case not found' USING ERRCODE = 'P0002'; END IF;
  IF v_role <> 'admin' AND NOT EXISTS (SELECT 1 FROM public.rr_tasks
                                        WHERE case_id = c.id AND step = 'review' AND user_id = v_uid) THEN
    RAISE EXCEPTION 'You are not a reviewer on this lot' USING ERRCODE = '42501';
  END IF;
  IF c.current_step <> 'review' THEN
    RAISE EXCEPTION 'Already decided by %', public.fn_rr_name(coalesce(c.escalated_by, c.closed_by)) USING ERRCODE = 'PT409';
  END IF;
  IF c.opened_by = v_uid THEN
    RAISE EXCEPTION 'You rejected this lot, so someone else must review it' USING ERRCODE = '42501';
  END IF;
  SELECT id INTO v_task FROM public.rr_tasks
   WHERE case_id = c.id AND step = 'review' AND user_id = v_uid AND closed_at IS NULL;

  IF p_action = 'approve' THEN v_act := 'approved'; v_ev := 'rr_approved';
  ELSIF p_action = 'exception' THEN
    v_act := 'exception'; v_ev := 'rr_exception';
    IF p_exception_reason IS NULL OR p_exception_reason NOT IN ('client','resorted','minor','other') THEN
      RAISE EXCEPTION 'Pick an exception reason' USING ERRCODE = '22023'; END IF;
    IF v_note IS NULL THEN RAISE EXCEPTION 'Write why this lot is allowed' USING ERRCODE = '22023'; END IF;
  ELSIF p_action = 'escalate' THEN
    v_act := 'escalated'; v_ev := 'rr_escalated';
    IF p_claim_pct IS NULL OR NOT (p_claim_pct BETWEEN 0 AND 100) THEN
      RAISE EXCEPTION 'Enter the expected claim value, 0 to 100%%' USING ERRCODE = '22023'; END IF;
    IF v_note IS NULL THEN RAISE EXCEPTION 'Write what the Product Manager should decide' USING ERRCODE = '22023'; END IF;
  ELSE RAISE EXCEPTION 'Unknown action %', coalesce(p_action, '(none)') USING ERRCODE = '22023';
  END IF;

  UPDATE public.rr_tasks SET closed_at = now(), closed_by = v_uid,
         action = CASE WHEN id = v_task THEN v_act ELSE 'decided_by_other' END
   WHERE case_id = c.id AND closed_at IS NULL;
  IF p_action = 'escalate' THEN
    UPDATE public.rr_cases SET current_step = 'decide', expected_claim_pct = p_claim_pct,
           escalated_by = v_uid, escalated_at = now() WHERE id = c.id;
    v_t := public.fn_rr_open_tasks(c.id, 'decide', v_uid);   -- never the person who escalated
    INSERT INTO public.rr_watchers (case_id, user_id, via)    -- told at the same moment; no task, and no fallback if nobody is listed
    SELECT c.id, n.user_id, n.via FROM public.fn_rr_named('notify', c.product_id, c.packhouse_id) n ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_told = ROW_COUNT;
    v_t := v_t || jsonb_build_object('to', 'decide', 'told', v_told);
  ELSE
    UPDATE public.rr_cases SET current_step = 'closed', outcome = v_act, closed_by = v_uid, closed_at = now() WHERE id = c.id;
  END IF;
  INSERT INTO public.rr_events (case_id, event, step, actor_id, actor_role, exception_reason, note, admin_override, meta)
  VALUES (c.id, v_ev, 'review', v_uid, v_role, CASE WHEN p_action = 'exception' THEN p_exception_reason END, v_note,
          v_task IS NULL, CASE WHEN p_action = 'escalate' THEN jsonb_build_object('expected_claim_pct', round(p_claim_pct, 2)) || v_t END);
  RETURN jsonb_build_object('case_id', c.id, 'step', CASE WHEN p_action = 'escalate' THEN 'decide' ELSE 'closed' END,
                            'outcome', CASE WHEN p_action <> 'escalate' THEN v_act END) || v_t;
END $f$;

-- the Product Manager's decision. Same shape as the board's, plus "send it to the board"
CREATE FUNCTION public.rr_decide(p_case_id uuid, p_action text, p_note text, p_final_claim_pct numeric DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE
  v_uid uuid := auth.uid(); v_role text := public.rf_my_role(); v_note text := nullif(btrim(p_note), '');
  c public.rr_cases%ROWTYPE; v_task uuid; v_act text; v_t jsonb := '{}';
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  SELECT * INTO c FROM public.rr_cases WHERE id = p_case_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Case not found' USING ERRCODE = 'P0002'; END IF;
  IF v_role <> 'admin' AND NOT EXISTS (SELECT 1 FROM public.rr_tasks
                                        WHERE case_id = c.id AND step = 'decide' AND user_id = v_uid) THEN
    RAISE EXCEPTION 'You are not the Product Manager for this lot' USING ERRCODE = '42501';
  END IF;
  IF c.current_step = 'review' THEN
    RAISE EXCEPTION 'This lot is still with the reviewers' USING ERRCODE = 'PT409';
  ELSIF c.current_step <> 'decide' THEN
    RAISE EXCEPTION 'Already decided by %', public.fn_rr_name(coalesce(c.board_sent_by, c.closed_by)) USING ERRCODE = 'PT409';
  END IF;
  IF c.escalated_by = v_uid THEN
    RAISE EXCEPTION 'You escalated this lot, so someone else must decide it' USING ERRCODE = '42501';
  END IF;
  v_act := CASE p_action WHEN 'exception' THEN 'pm_exception' WHEN 'rejected' THEN 'pm_rejected' WHEN 'escalate' THEN 'sent_to_board' END;
  IF v_act IS NULL THEN RAISE EXCEPTION 'Unknown action %', coalesce(p_action, '(none)') USING ERRCODE = '22023'; END IF;
  IF v_note IS NULL THEN
    RAISE EXCEPTION '%', CASE WHEN p_action = 'escalate' THEN 'Write why the board needs to decide' ELSE 'Write the reason for the decision' END USING ERRCODE = '22023'; END IF;
  IF p_action <> 'escalate' AND p_final_claim_pct IS NOT NULL AND NOT (p_final_claim_pct BETWEEN 0 AND 100) THEN
    RAISE EXCEPTION 'The final claim value must be 0 to 100%%' USING ERRCODE = '22023'; END IF;

  SELECT id INTO v_task FROM public.rr_tasks
   WHERE case_id = c.id AND step = 'decide' AND user_id = v_uid AND closed_at IS NULL;
  UPDATE public.rr_tasks SET closed_at = now(), closed_by = v_uid,
         action = CASE WHEN id = v_task THEN v_act ELSE 'decided_by_other' END
   WHERE case_id = c.id AND closed_at IS NULL;
  IF p_action = 'escalate' THEN
    UPDATE public.rr_cases SET current_step = 'board', board_sent_by = v_uid, board_sent_at = now() WHERE id = c.id;
    v_t := public.fn_rr_open_tasks(c.id, 'board', v_uid);   -- neither person who escalated gets the board task
    INSERT INTO public.rr_events (case_id, event, step, actor_id, actor_role, note, admin_override, meta)
    VALUES (c.id, 'rr_sent_to_board', 'decide', v_uid, v_role, v_note, v_task IS NULL, v_t);
  ELSE
    UPDATE public.rr_cases SET current_step = 'closed', outcome = v_act, final_claim_pct = p_final_claim_pct,
           closed_by = v_uid, closed_at = now() WHERE id = c.id;
    INSERT INTO public.rr_events (case_id, event, step, actor_id, actor_role, note, admin_override, meta)
    VALUES (c.id, 'rr_decided', 'decide', v_uid, v_role, v_note, v_task IS NULL,
            jsonb_build_object('outcome', v_act, 'final_claim_pct', round(p_final_claim_pct, 2)));
  END IF;
  RETURN jsonb_build_object('case_id', c.id, 'step', CASE WHEN p_action = 'escalate' THEN 'board' ELSE 'closed' END,
                            'outcome', CASE WHEN p_action <> 'escalate' THEN v_act END) || v_t;
END $f$;

CREATE OR REPLACE FUNCTION public.rr_board_decide(p_case_id uuid, p_outcome text, p_note text, p_final_claim_pct numeric DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE
  v_uid uuid := auth.uid(); v_role text := public.rf_my_role(); v_note text := nullif(btrim(p_note), '');
  c public.rr_cases%ROWTYPE; v_task uuid; v_out text;
BEGIN
  IF v_uid IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'Sign in first' USING ERRCODE = '42501'; END IF;
  SELECT * INTO c FROM public.rr_cases WHERE id = p_case_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Case not found' USING ERRCODE = 'P0002'; END IF;
  IF v_role <> 'admin' AND NOT EXISTS (SELECT 1 FROM public.rr_tasks
                                        WHERE case_id = c.id AND step = 'board' AND user_id = v_uid) THEN
    RAISE EXCEPTION 'You are not on the board list for this lot' USING ERRCODE = '42501';
  END IF;
  IF c.current_step = 'closed' THEN
    RAISE EXCEPTION 'Already decided by %', public.fn_rr_name(c.closed_by) USING ERRCODE = 'PT409';
  ELSIF c.current_step <> 'board' THEN
    RAISE EXCEPTION 'This lot is not with the board' USING ERRCODE = 'PT409';
  END IF;
  IF v_uid IN (c.escalated_by, c.board_sent_by) THEN
    RAISE EXCEPTION 'You escalated this lot, so someone else must decide it' USING ERRCODE = '42501';
  END IF;
  v_out := CASE p_outcome WHEN 'exception' THEN 'board_exception' WHEN 'rejected' THEN 'board_rejected' END;
  IF v_out IS NULL THEN RAISE EXCEPTION 'Unknown outcome %', coalesce(p_outcome, '(none)') USING ERRCODE = '22023'; END IF;
  IF v_note IS NULL THEN RAISE EXCEPTION 'Write the reason for the decision' USING ERRCODE = '22023'; END IF;
  IF p_final_claim_pct IS NOT NULL AND NOT (p_final_claim_pct BETWEEN 0 AND 100) THEN
    RAISE EXCEPTION 'The final claim value must be 0 to 100%%' USING ERRCODE = '22023'; END IF;

  SELECT id INTO v_task FROM public.rr_tasks
   WHERE case_id = c.id AND step = 'board' AND user_id = v_uid AND closed_at IS NULL;
  UPDATE public.rr_tasks SET closed_at = now(), closed_by = v_uid,
         action = CASE WHEN id = v_task THEN v_out ELSE 'decided_by_other' END
   WHERE case_id = c.id AND closed_at IS NULL;
  UPDATE public.rr_cases SET current_step = 'closed', outcome = v_out, final_claim_pct = p_final_claim_pct,
         closed_by = v_uid, closed_at = now() WHERE id = c.id;
  INSERT INTO public.rr_events (case_id, event, step, actor_id, actor_role, note, admin_override, meta)
  VALUES (c.id, 'rr_board_decided', 'board', v_uid, v_role, v_note, v_task IS NULL,
          jsonb_build_object('outcome', v_out, 'final_claim_pct', round(p_final_claim_pct, 2)));
  RETURN jsonb_build_object('case_id', c.id, 'step', 'closed', 'outcome', v_out);
END $f$;

CREATE OR REPLACE FUNCTION public.rr_queue(p_tab text DEFAULT 'mine') RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
  WITH v AS (
    SELECT c.*, mt.id AS my_task, mt.last_seen_seq,
           CASE c.current_step WHEN 'decide' THEN c.escalated_at WHEN 'board' THEN coalesce(c.board_sent_at, c.escalated_at) ELSE c.opened_at END AS step_since
      FROM public.rr_cases c
      LEFT JOIN public.rr_tasks mt ON mt.case_id = c.id AND mt.step = c.current_step AND mt.user_id = auth.uid() AND mt.closed_at IS NULL
     WHERE CASE p_tab WHEN 'mine' THEN mt.id IS NOT NULL WHEN 'review' THEN c.current_step = 'review'
                      WHEN 'decide' THEN c.current_step = 'decide'
                      WHEN 'board' THEN c.current_step = 'board' WHEN 'closed' THEN c.current_step = 'closed' ELSE false END
       AND public.fn_rr_can_see(c.id)
     ORDER BY CASE WHEN c.current_step = 'closed' THEN c.closed_at END DESC, c.opened_at
     LIMIT CASE WHEN p_tab = 'closed' THEN 200 END)
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'case_id', v.id, 'applies', v.applies, 'inspection_id', v.inspection_id, 'round', v.round, 'step', v.current_step, 'outcome', v.outcome,
      'product_id', v.product_id, 'packhouse_id', v.packhouse_id, 'lot_number', i.lot_number, 'container_number', i.container_number,
      'expected_claim_pct', v.expected_claim_pct, 'final_claim_pct', v.final_claim_pct,
      'opened_at', v.opened_at, 'step_since', v.step_since, 'closed_at', v.closed_at, 'closed_by', CASE WHEN v.closed_by IS NOT NULL THEN public.fn_rr_name(v.closed_by) END,
      'my_task', v.my_task IS NOT NULL,
      'watching', EXISTS (SELECT 1 FROM public.rr_watchers w WHERE w.case_id = v.id AND w.user_id = auth.uid()),
      'waiting_on', (SELECT coalesce(jsonb_agg(public.fn_rr_name(t.user_id) ORDER BY public.fn_rr_name(t.user_id)), '[]') FROM public.rr_tasks t WHERE t.case_id = v.id AND t.closed_at IS NULL),
      'new_notes', CASE WHEN v.my_task IS NULL THEN 0 ELSE (SELECT count(*) FROM public.rr_events e WHERE e.case_id = v.id AND e.event = 'note'
                      AND e.seq > v.last_seen_seq AND e.actor_id IS DISTINCT FROM auth.uid()) END)
      ORDER BY CASE WHEN v.current_step = 'closed' THEN v.closed_at END DESC, v.opened_at), '[]'::jsonb)
    FROM v LEFT JOIN public.inspections i ON i.id = v.inspection_id
$f$;

CREATE OR REPLACE FUNCTION public.rr_case(p_case_id uuid DEFAULT NULL, p_inspection_id text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE c public.rr_cases%ROWTYPE; i record; v_rej record; v_files jsonb; v_uid uuid := auth.uid(); v_admin boolean; v_task text;
BEGIN
  SELECT * INTO c FROM public.rr_cases x WHERE x.id = p_case_id OR (p_case_id IS NULL AND x.inspection_id = p_inspection_id)
   ORDER BY x.round DESC LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF NOT public.fn_rr_can_see(c.id) THEN RAISE EXCEPTION 'You cannot open this lot' USING ERRCODE = '42501'; END IF;
  v_admin := public.rf_my_role() = 'admin';
  SELECT step INTO v_task FROM public.rr_tasks WHERE case_id = c.id AND user_id = v_uid AND closed_at IS NULL;
  SELECT x.date, x.lot_number, x.container_number, x.avg_total_defect, x.has_critical,
         (SELECT name FROM public.varieties  WHERE id = x.variety_id) AS variety,
         coalesce((SELECT name FROM public.sub_clients WHERE id = x.sub_client_id),
                  (SELECT name FROM public.clients WHERE id = x.client_id), x.field_crop_client) AS client
    INTO i FROM public.inspections x WHERE x.id = c.inspection_id;
  SELECT * INTO v_rej FROM public.inspection_decision_log WHERE id = c.rejection_log_id;
  SELECT files INTO v_files FROM public.inspection_decision_log
   WHERE inspection_id = c.inspection_id AND event = 'evidence_added' AND seq > v_rej.seq ORDER BY seq LIMIT 1;
  RETURN jsonb_build_object(
    'case', to_jsonb(c) || jsonb_build_object(
        'escalated_by_name', CASE WHEN c.escalated_by IS NOT NULL THEN public.fn_rr_name(c.escalated_by) END,
        'board_sent_by_name', CASE WHEN c.board_sent_by IS NOT NULL THEN public.fn_rr_name(c.board_sent_by) END,
        'closed_by_name',    CASE WHEN c.closed_by    IS NOT NULL THEN public.fn_rr_name(c.closed_by) END),
    'lot', jsonb_build_object('product', (SELECT name FROM public.products WHERE id = c.product_id),
        'packhouse', (SELECT name FROM public.packhouses WHERE id = c.packhouse_id), 'variety', i.variety, 'client', i.client,
        'date', i.date, 'lot_number', i.lot_number, 'container_number', i.container_number,
        'avg_total_defect', i.avg_total_defect, 'has_critical', i.has_critical),
    'rejection', jsonb_build_object('by', public.fn_rr_name(v_rej.actor_id), 'at', v_rej.created_at, 'note', v_rej.note,
        'reason_key', v_rej.reason_key, 'reason_en', v_rej.meta->>'reason_en', 'reason_ar', v_rej.meta->>'reason_ar',
        'files', coalesce(v_files, '[]'::jsonb)),
    'tasks', (SELECT coalesce(jsonb_agg(jsonb_build_object('step', t.step, 'user_id', t.user_id, 'name', public.fn_rr_name(t.user_id),
        'via', t.via, 'opened_at', t.opened_at, 'closed_at', t.closed_at, 'action', t.action,
        'closed_by', CASE WHEN t.closed_by IS NOT NULL THEN public.fn_rr_name(t.closed_by) END) ORDER BY t.opened_at, public.fn_rr_name(t.user_id)), '[]') FROM public.rr_tasks t WHERE t.case_id = c.id),
    'watchers', (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', w.user_id, 'name', public.fn_rr_name(w.user_id), 'at', w.added_at)
        ORDER BY public.fn_rr_name(w.user_id)), '[]') FROM public.rr_watchers w WHERE w.case_id = c.id),
    'events', (SELECT coalesce(jsonb_agg((to_jsonb(e) - 'case_id') || jsonb_build_object(
        'actor', CASE WHEN e.actor_id IS NOT NULL THEN public.fn_rr_name(e.actor_id) END) ORDER BY e.seq), '[]') FROM public.rr_events e WHERE e.case_id = c.id),
    'can', jsonb_build_object(
        'review', c.current_step = 'review' AND (v_admin OR v_task IS NOT DISTINCT FROM 'review') AND c.opened_by IS DISTINCT FROM v_uid,
        'decide', c.current_step = 'decide' AND (v_admin OR v_task IS NOT DISTINCT FROM 'decide') AND c.escalated_by IS DISTINCT FROM v_uid,
        'board',  c.current_step = 'board'  AND (v_admin OR v_task IS NOT DISTINCT FROM 'board') AND c.escalated_by IS DISTINCT FROM v_uid
                  AND c.board_sent_by IS DISTINCT FROM v_uid,
        'note',   c.current_step <> 'closed',
        'override', v_admin AND v_task IS NULL AND c.current_step <> 'closed'));
END $f$;

CREATE OR REPLACE FUNCTION public.rr_admin_config() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
BEGIN
  IF public.rf_my_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'rows', (SELECT coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('name', u.full_name, 'user_active', u.active)
                             ORDER BY a.step DESC, a.created_at, u.full_name), '[]')
               FROM public.rr_step_assignments a LEFT JOIN public.users u ON u.id = a.user_id),
    -- active packhouse + product pairs where only the Admin fallback would act
    'gaps', (SELECT coalesce(jsonb_agg(jsonb_build_object('step', s.step, 'packhouse_id', h.id, 'packhouse', h.name,
                                                          'product_id', p.id, 'product', p.name) ORDER BY s.step DESC, h.name, p.name), '[]')
               FROM public.packhouses h
               CROSS JOIN LATERAL jsonb_array_elements_text(
                 CASE WHEN jsonb_typeof(h.product_ids) = 'array' THEN h.product_ids ELSE '[]' END) x(pid)   -- jsonb on live
               JOIN public.products p ON p.id = x.pid AND p.active
               CROSS JOIN (VALUES ('review'),('decide'),('notify'),('board')) s(step)
              WHERE h.active AND NOT EXISTS (SELECT 1 FROM public.fn_rr_named(s.step, p.id, h.id))));
END $f$;

CREATE OR REPLACE FUNCTION public.rr_preview(p_product_id text, p_packhouse_id text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
BEGIN
  IF public.rf_my_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT jsonb_object_agg(s.step, (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', r.user_id, 'name', r.full_name, 'via', r.via)
                                                                     ORDER BY r.full_name), '[]')
                                             FROM public.rr_resolve(s.step, p_product_id, p_packhouse_id) r))
            FROM (VALUES ('review'),('decide'),('board')) s(step))
    || jsonb_build_object('notify', (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', n.user_id, 'name', n.full_name, 'via', n.via)
                                                              ORDER BY n.full_name), '[]')
                                       FROM public.fn_rr_named('notify', p_product_id, p_packhouse_id) n));
END $f$;

CREATE OR REPLACE FUNCTION public.fn_rr_set_mode(p_mode text, p_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
BEGIN
  IF p_mode = 'live' AND (SELECT count(DISTINCT a.step) FROM public.rr_step_assignments a WHERE a.active AND a.step IN ('review','decide','board')) < 3 THEN
    RAISE EXCEPTION 'Turn on the reviewer, Product Manager and board lists first' USING ERRCODE = 'PT409';
  END IF;
  INSERT INTO public.rr_settings (mode, set_at, note) VALUES (p_mode, clock_timestamp(), p_note);
  RETURN jsonb_build_object('mode', public.fn_rr_mode(),
    'open_in_new_review', (SELECT count(*) FROM public.rr_cases WHERE applies AND current_step <> 'closed'),
    'open_in_earlier_flow', (SELECT count(*) FROM public.inspections i WHERE i.season_id <> 'e07c8879-dd77-413b-8d11-f6065fafc070'
        AND (i.review_state = 'awaiting' OR (i.review_state = 'board' AND i.status = 'Escalated'))
        AND NOT EXISTS (SELECT 1 FROM public.rr_cases c WHERE c.inspection_id = i.id AND c.applies AND c.current_step <> 'closed')));
END $f$;

CREATE OR REPLACE FUNCTION public.fn_rr_apply() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE c public.rr_cases%ROWTYPE; i record; v_ev text; v_status text; v_out text := NEW.meta->>'outcome';
BEGIN
  SELECT * INTO c FROM public.rr_cases WHERE id = NEW.case_id;
  IF NOT c.applies THEN RETURN NULL; END IF;
  SELECT id, decision, status, review_state INTO i FROM public.inspections WHERE id = c.inspection_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inspection % no longer exists', c.inspection_id USING ERRCODE = 'PT409'; END IF;
  IF (CASE WHEN NEW.event = 'rr_board_decided' THEN i.review_state IS DISTINCT FROM 'board' OR i.status IS DISTINCT FROM 'Escalated'
          ELSE i.review_state IS DISTINCT FROM 'awaiting' OR i.status IS DISTINCT FROM 'Rejected' END) THEN
    RAISE EXCEPTION '% was changed outside this review (now %). Nothing was saved: ask an Admin.', i.id, coalesce(i.status, '-') USING ERRCODE = 'PT409';
  END IF;

  -- with the Product Manager the lot itself stays Rejected and awaiting, so today's lock and every report keep working
  IF NEW.event = 'rr_escalated' THEN
    INSERT INTO public.inspection_decision_log (inspection_id, event, actor_id, actor_role, note, meta)
    VALUES (i.id, 'note', NEW.actor_id, NEW.actor_role, 'Escalated to the Product Manager: ' || NEW.note,
            jsonb_build_object('rr_case_id', c.id, 'rr_event_id', NEW.id, 'expected_claim_pct', c.expected_claim_pct));
    RETURN NULL;
  END IF;

  PERFORM set_config('dalos.review_rpc', 'on', true);
  IF NEW.event = 'rr_approved' OR (NEW.event = 'rr_decided' AND v_out = 'pm_rejected') THEN
    v_ev := 'qc_confirmed';
    UPDATE public.inspections SET review_state = 'confirmed', decision_by = NEW.actor_id, decision_at = now() WHERE id = i.id;
  ELSIF NEW.event = 'rr_exception' OR (NEW.event = 'rr_decided' AND v_out = 'pm_exception') THEN
    v_ev := 'qc_exception';
    UPDATE public.inspections SET review_state = 'exception', decision = 'A', status = 'Accepted',
           decision_by = NEW.actor_id, decision_at = now() WHERE id = i.id;
  ELSIF NEW.event = 'rr_sent_to_board' THEN
    v_ev := 'sent_to_board';
    UPDATE public.inspections SET review_state = 'board', status = 'Escalated' WHERE id = i.id;
    INSERT INTO public.inspection_escalations (inspection_id, escalated_by, escalation_note, round)
    SELECT i.id, NEW.actor_id, NEW.note, coalesce(max(e.round), 0) + 1 FROM public.inspection_escalations e WHERE e.inspection_id = i.id;
  ELSE
    IF NEW.event <> 'rr_board_decided' OR v_out IS NULL OR v_out NOT IN ('board_exception','board_rejected') THEN RAISE EXCEPTION 'Unknown outcome' USING ERRCODE = '22023'; END IF;
    v_ev := CASE v_out WHEN 'board_exception' THEN 'board_special_accept' ELSE 'board_special_reject' END;
    v_status := CASE v_out WHEN 'board_exception' THEN 'Special Accept' ELSE 'Special Reject' END;
    UPDATE public.inspections SET decision = CASE v_out WHEN 'board_exception' THEN 'SA' ELSE 'SR' END, status = v_status,
           decision_by = NEW.actor_id, decision_at = now() WHERE id = i.id;
    UPDATE public.inspection_escalations SET resolved_by = NEW.actor_id, resolved_at = now(), resolution = v_status, resolution_comment = NEW.note
     WHERE inspection_id = i.id AND resolved_at IS NULL;
  END IF;
  PERFORM set_config('dalos.review_rpc', '', true);

  -- the lot's own history keeps today's event names, so every page and report that reads it still works
  INSERT INTO public.inspection_decision_log (inspection_id, event, actor_id, actor_role, exception_reason, note, meta)
  VALUES (i.id, v_ev, NEW.actor_id, NEW.actor_role, NEW.exception_reason, NEW.note,
          jsonb_strip_nulls(jsonb_build_object('prev_status', i.status, 'prev_decision', i.decision, 'rr_case_id', c.id, 'rr_event_id', NEW.id,
            'expected_claim_pct', c.expected_claim_pct, 'final_claim_pct', c.final_claim_pct, 'admin_override', nullif(NEW.admin_override, false))));
  RETURN NULL;
END $f$;

CREATE OR REPLACE FUNCTION public.rr_email_context(p_event_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE e public.rr_events%ROWTYPE; c public.rr_cases%ROWTYPE; i record; v_rej record; v_files int; v_people jsonb; v_esc record; v_brd record;
BEGIN
  SELECT * INTO e FROM public.rr_events WHERE id = p_event_id
     AND event IN ('rr_opened','rr_approved','rr_exception','rr_escalated','rr_decided','rr_sent_to_board','rr_board_decided','rr_reminder');
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO c FROM public.rr_cases WHERE id = e.case_id;
  IF e.event = 'rr_reminder' AND c.current_step <> e.step THEN RETURN NULL; END IF;   -- decided meanwhile: no reminder
  SELECT actor_id, created_at, note INTO v_esc FROM public.rr_events WHERE case_id = c.id AND event = 'rr_escalated' ORDER BY seq DESC LIMIT 1;
  SELECT actor_id, created_at, note INTO v_brd FROM public.rr_events WHERE case_id = c.id AND event = 'rr_sent_to_board' ORDER BY seq DESC LIMIT 1;
  SELECT x.season_id, x.lot_number, x.container_number, (SELECT name FROM public.varieties WHERE id = x.variety_id) AS variety,
         coalesce((SELECT name FROM public.sub_clients WHERE id = x.sub_client_id),
                  (SELECT name FROM public.clients WHERE id = x.client_id), x.field_crop_client) AS client
    INTO i FROM public.inspections x WHERE x.id = c.inspection_id;
  IF NOT FOUND THEN RETURN NULL; END IF;   -- inspection deleted: no emails about it
  SELECT * INTO v_rej FROM public.inspection_decision_log WHERE id = c.rejection_log_id;
  SELECT jsonb_array_length(files) INTO v_files FROM public.inspection_decision_log
   WHERE inspection_id = c.inspection_id AND event = 'evidence_added' AND seq > v_rej.seq ORDER BY seq LIMIT 1;

  WITH ppl AS (
    -- a task to do: reviewers when it opens, the Product Manager when it is escalated, then the board
    SELECT t.user_id, 'action' AS kind, t.via, 1 AS pr FROM public.rr_tasks t
     WHERE t.case_id = c.id AND t.step = CASE e.event WHEN 'rr_opened' THEN 'review' WHEN 'rr_sent_to_board' THEN 'board'
                                       WHEN 'rr_escalated' THEN coalesce(e.meta->>'to', 'board') END   -- no 'to': escalated before this step existed
    UNION ALL   -- reminder: whoever still has the task; after 72 hours the other Admins too, once per step
    SELECT t.user_id, 'action', t.via, 1 FROM public.rr_tasks t
     WHERE e.event = 'rr_reminder' AND t.case_id = c.id AND t.step = e.step AND t.closed_at IS NULL
    UNION ALL
    SELECT u.id, 'alert', 'admin', 2 FROM public.users u
     WHERE e.event = 'rr_reminder' AND e.meta->'admin_alert' = 'true'::jsonb AND u.role = 'admin'
    UNION ALL   -- today's recipients list: view only when it opens, the outcome when it closes
    SELECT n.user_id, CASE e.event WHEN 'rr_opened' THEN 'view' ELSE 'outcome' END, 'notify list', 4
      FROM public.rejection_notify_resolve(c.product_id, c.packhouse_id) n WHERE e.event NOT IN ('rr_escalated','rr_sent_to_board','rr_reminder')
    UNION ALL   -- Commercial: told when it is escalated and when it goes to the board, then the outcome
    SELECT w.user_id, CASE WHEN e.event IN ('rr_escalated','rr_sent_to_board') THEN 'told' ELSE 'outcome' END, 'commercial', 3
      FROM public.rr_watchers w WHERE w.case_id = c.id AND e.event NOT IN ('rr_opened','rr_reminder')
    UNION ALL   -- outcome: the inspector, everyone who had a task, everyone who wrote on the case
    SELECT c.opened_by, 'outcome', 'inspector', 1 WHERE e.event NOT IN ('rr_opened','rr_escalated','rr_sent_to_board','rr_reminder')
    UNION ALL
    SELECT t.user_id, 'outcome', t.via, 2 FROM public.rr_tasks t WHERE t.case_id = c.id AND e.event NOT IN ('rr_opened','rr_escalated','rr_sent_to_board','rr_reminder')
    UNION ALL
    SELECT x.actor_id, 'outcome', 'took part', 3 FROM public.rr_events x
     WHERE x.case_id = c.id AND x.seq < e.seq AND x.actor_id IS NOT NULL AND e.event NOT IN ('rr_opened','rr_escalated','rr_sent_to_board','rr_reminder')
  ), one AS (   -- one email per person; whoever acted is left out
    SELECT DISTINCT ON (p.user_id) p.user_id, u.full_name, u.email, p.kind, p.via
      FROM ppl p JOIN public.users u ON u.id = p.user_id AND u.active AND nullif(btrim(u.email), '') IS NOT NULL
     WHERE p.user_id IS DISTINCT FROM e.actor_id ORDER BY p.user_id, p.pr)
  SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', user_id, 'name', full_name, 'email', email, 'kind', kind, 'via', via)
                            ORDER BY kind, full_name), '[]') INTO v_people FROM one;

  RETURN jsonb_build_object(
    'applies', c.applies,
    'is_dummy', coalesce(i.season_id = 'e07c8879-dd77-413b-8d11-f6065fafc070', false),
    'already_sent', EXISTS (SELECT 1 FROM public.rr_events x WHERE x.case_id = c.id AND x.event = 'rr_emailed'
                               AND x.meta->>'for_event_id' = e.id::text AND x.meta->'delivered' = 'true'::jsonb),
    'event', jsonb_build_object('id', e.id, 'event', e.event, 'at', e.created_at, 'note', e.note, 'exception_reason', e.exception_reason,
        'to', CASE WHEN e.event = 'rr_escalated' THEN coalesce(e.meta->>'to', 'board') END, 'admin_override', e.admin_override, 'actor', public.fn_rr_name(e.actor_id)),
    'waiting', CASE WHEN e.event = 'rr_reminder' THEN jsonb_build_object('since', e.meta->'waiting_since', 'hours', e.meta->'hours', 'step', e.step,
        'on', (SELECT coalesce(jsonb_agg(public.fn_rr_name(t.user_id) ORDER BY public.fn_rr_name(t.user_id)), '[]') FROM public.rr_tasks t
                WHERE t.case_id = c.id AND t.step = e.step AND t.closed_at IS NULL)) END,
    'escalation', CASE WHEN v_esc.created_at IS NOT NULL THEN jsonb_build_object('by', public.fn_rr_name(v_esc.actor_id), 'at', v_esc.created_at, 'note', v_esc.note) END,
    'to_board', CASE WHEN v_brd.created_at IS NOT NULL THEN jsonb_build_object('by', public.fn_rr_name(v_brd.actor_id), 'at', v_brd.created_at, 'note', v_brd.note) END,
    'case', jsonb_build_object('id', c.id, 'inspection_id', c.inspection_id, 'round', c.round, 'outcome', c.outcome,
        'expected_claim_pct', c.expected_claim_pct, 'final_claim_pct', c.final_claim_pct),
    'lot', jsonb_build_object('product', (SELECT name FROM public.products WHERE id = c.product_id), 'variety', i.variety, 'client', i.client,
        'packhouse', coalesce((SELECT name FROM public.packhouses WHERE id = c.packhouse_id), c.packhouse_id),
        'lot_number', i.lot_number, 'container_number', i.container_number),
    'rejection', jsonb_build_object('by', public.fn_rr_name(v_rej.actor_id), 'at', v_rej.created_at, 'note', v_rej.note,
        'reason_key', v_rej.reason_key, 'reason_en', v_rej.meta->>'reason_en', 'files', coalesce(v_files, 0)),
    'notes', (SELECT coalesce(jsonb_agg(jsonb_build_object('by', public.fn_rr_name(x.actor_id), 'at', x.created_at, 'note', x.note) ORDER BY x.seq), '[]')
                FROM public.rr_events x WHERE x.case_id = c.id AND x.event = 'note' AND x.seq < e.seq),
    'recipients', v_people);
END $f$;

-- ---------- 3. triggers and access ----------
DROP TRIGGER trg_rr_events_apply ON public.rr_events;
CREATE TRIGGER trg_rr_events_apply AFTER INSERT ON public.rr_events
  FOR EACH ROW WHEN (NEW.event IN ('rr_approved', 'rr_exception', 'rr_escalated', 'rr_decided', 'rr_sent_to_board', 'rr_board_decided')) EXECUTE FUNCTION public.fn_rr_apply();
DROP TRIGGER trg_rr_events_notify ON public.rr_events;
CREATE TRIGGER trg_rr_events_notify AFTER INSERT ON public.rr_events
  FOR EACH ROW WHEN (NEW.event IN ('rr_opened', 'rr_approved', 'rr_exception', 'rr_escalated', 'rr_decided', 'rr_sent_to_board', 'rr_board_decided', 'rr_reminder')) EXECUTE FUNCTION public.fn_rr_events_notify();

REVOKE ALL ON FUNCTION public.fn_rr_resolve(text, text, text, uuid[]), public.rr_decide(uuid, text, text, numeric) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rr_decide(uuid, text, text, numeric) TO authenticated;

NOTIFY pgrst, 'reload schema';
