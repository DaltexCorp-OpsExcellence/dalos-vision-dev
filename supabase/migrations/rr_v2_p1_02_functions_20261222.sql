-- rr_v2_p1_02_functions_20261222 — APPLIED 2026-12-22 (version 20261222192938; shared DB = prod)
-- Rejection review v2, Part 1, script 2 of the build: the step functions. Needs rr_v2_p1_01_tables_20261222.
--
-- For signed-in users:  rr_open_case, rr_review, rr_board_decide, rr_add_note, rr_mark_seen,
--                       rr_queue, rr_case, and for Admins rr_admin_config, rr_preview, rr_config_save, rr_config_delete.
-- Internal, no API use: fn_rr_named, rr_resolve, fn_rr_open_tasks, fn_rr_can_see, fn_rr_name.
-- Changes: one new column on rr_tasks (last_seen_seq, for the "new notes" badge). Live tables are only read.
-- Emails:  none are sent here. The email function and reminders are later steps.
-- Rules:   Dummy season only (trigger from script 1). Each decision locks the case row, checks the step is still open
--          and that the caller holds a task (or is an Admin), then saves and closes the other tasks in one transaction.
-- Undo:    rr_v2_p1_02_functions_20261222_down.sql (run it before the script 1 undo).
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

ALTER TABLE public.rr_tasks ADD COLUMN last_seen_seq bigint NOT NULL DEFAULT 0;
COMMENT ON COLUMN public.rr_tasks.last_seen_seq IS 'Last rr_events.seq this person has seen on the case; newer notes show as new';

-- ---------- 1. internal helpers ----------
CREATE FUNCTION public.fn_rr_name(p_user uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
  SELECT coalesce((SELECT full_name FROM public.users WHERE id = p_user), 'someone else')
$f$;

-- people named in the config for a step. Role rows follow the same packhouse rule as rejection_notify_resolve.
CREATE FUNCTION public.fn_rr_named(p_step text, p_product_id text, p_packhouse_id text)
RETURNS TABLE (user_id uuid, full_name text, email text, via text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
  SELECT DISTINCT ON (u.id) u.id, u.full_name, u.email, a.kind
    FROM public.rr_step_assignments a
    JOIN public.users u ON u.active
     AND ((a.kind = 'user' AND u.id = a.user_id)
       OR (a.kind = 'role' AND u.role = a.role
           AND (u.role IN ('admin','qc_manager','commercial','executive','board','client_qc','power_user')
                OR EXISTS (SELECT 1 FROM public.user_packhouse_access x
                            WHERE x.user_id = u.id AND x.packhouse_id = p_packhouse_id))))
   WHERE a.active AND a.step = p_step
     AND (a.product_ids   IS NULL OR p_product_id   = ANY (a.product_ids))
     AND (a.packhouse_ids IS NULL OR p_packhouse_id = ANY (a.packhouse_ids))
   ORDER BY u.id, a.kind DESC   -- 'user' before 'role'
$f$;

-- the one resolver: named people without p_exclude; if that leaves nobody, the other active Admins
CREATE FUNCTION public.rr_resolve(p_step text, p_product_id text, p_packhouse_id text, p_exclude uuid DEFAULT NULL)
RETURNS TABLE (user_id uuid, full_name text, email text, via text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
  WITH named AS (
    SELECT n.* FROM public.fn_rr_named(p_step, p_product_id, p_packhouse_id) n
     WHERE n.user_id IS DISTINCT FROM p_exclude)
  SELECT * FROM named
  UNION ALL
  SELECT u.id, u.full_name, u.email, 'admin_fallback' FROM public.users u
   WHERE u.role = 'admin' AND u.active AND u.id IS DISTINCT FROM p_exclude
     AND NOT EXISTS (SELECT 1 FROM named)
$f$;

CREATE FUNCTION public.fn_rr_open_tasks(p_case_id uuid, p_step text, p_exclude uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE v_n int; v_fb boolean;
BEGIN
  INSERT INTO public.rr_tasks (case_id, step, user_id, via)
  SELECT c.id, p_step, r.user_id, r.via
    FROM public.rr_cases c, LATERAL public.rr_resolve(p_step, c.product_id, c.packhouse_id, p_exclude) r
   WHERE c.id = p_case_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n = 0 THEN RAISE EXCEPTION 'Nobody can act on this step. Ask an Admin to check the reviewer lists.' USING ERRCODE = 'PT409'; END IF;
  SELECT bool_or(via = 'admin_fallback') INTO v_fb FROM public.rr_tasks
   WHERE case_id = p_case_id AND step = p_step AND closed_at IS NULL;
  RETURN jsonb_build_object('tasks', v_n, 'admin_fallback', v_fb);
END $f$;

-- who may open a case and add notes: Admins, the person who rejected, anyone given a task, anyone with the packhouse
CREATE FUNCTION public.fn_rr_can_see(p_case_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
  SELECT coalesce(public.rf_my_role() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.rr_cases c WHERE c.id = p_case_id
       AND (public.rf_my_role() = 'admin' OR c.opened_by = auth.uid()
         OR EXISTS (SELECT 1 FROM public.rr_tasks t WHERE t.case_id = c.id AND t.user_id = auth.uid())
         OR public.has_packhouse_access(c.packhouse_id))), false)
$f$;

-- ---------- 2. open a case after a rejection ----------
-- Safe to call twice: the same rejection returns its existing case.
CREATE FUNCTION public.rr_open_case(p_inspection_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE
  v_role text := public.rf_my_role();
  i record; v_rej record; c record; v_id uuid; v_round int; v_files jsonb; v_t jsonb;
BEGIN
  IF v_role IS NULL OR v_role NOT IN ('admin','power_user','qc_manager','ph_manager','qc_supervisor','inspector') THEN
    RAISE EXCEPTION 'Not allowed to reject inspections' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('rr_case:' || p_inspection_id, 0));   -- no lock on the live row

  SELECT id, product_id, packhouse_id, status, decision, review_state INTO i
    FROM public.inspections WHERE id = p_inspection_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inspection % not found', p_inspection_id USING ERRCODE = 'P0002'; END IF;
  IF public.has_packhouse_access(i.packhouse_id) IS NOT TRUE THEN
    RAISE EXCEPTION 'No access to this packhouse' USING ERRCODE = '42501';
  END IF;

  SELECT id, seq, actor_id, actor_role, reason_key, note, meta INTO v_rej FROM public.inspection_decision_log
   WHERE inspection_id = p_inspection_id AND event = 'rejected' ORDER BY seq DESC LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Add the reason and photos first: this lot has no submitted rejection' USING ERRCODE = 'PT409';
  END IF;

  SELECT id, round, current_step INTO c FROM public.rr_cases WHERE rejection_log_id = v_rej.id;
  IF FOUND THEN
    RETURN jsonb_build_object('case_id', c.id, 'round', c.round, 'step', c.current_step, 'created', false);
  END IF;
  IF i.decision IS DISTINCT FROM 'R' OR i.status IS DISTINCT FROM 'Rejected' OR i.review_state IS DISTINCT FROM 'awaiting' THEN
    RAISE EXCEPTION 'This rejection was already decided in today''s flow (%)', coalesce(i.review_state, i.status) USING ERRCODE = 'PT409';
  END IF;
  -- during testing today's flow runs too: a lot decided there and rejected again would leave its v2 case open
  IF EXISTS (SELECT 1 FROM public.rr_cases WHERE inspection_id = p_inspection_id AND current_step <> 'closed') THEN
    RAISE EXCEPTION 'Finish the open v2 case from the earlier rejection of % first', p_inspection_id USING ERRCODE = 'PT409';
  END IF;

  SELECT coalesce(max(round), 0) + 1 INTO v_round FROM public.rr_cases WHERE inspection_id = p_inspection_id;
  SELECT files INTO v_files FROM public.inspection_decision_log
   WHERE inspection_id = p_inspection_id AND event = 'evidence_added' AND seq > v_rej.seq ORDER BY seq LIMIT 1;

  INSERT INTO public.rr_cases (inspection_id, round, rejection_log_id, product_id, packhouse_id, opened_by)
  VALUES (p_inspection_id, v_round, v_rej.id, i.product_id, i.packhouse_id, v_rej.actor_id) RETURNING id INTO v_id;
  v_t := public.fn_rr_open_tasks(v_id, 'review');
  INSERT INTO public.rr_events (case_id, event, step, actor_id, actor_role, note, meta)
  VALUES (v_id, 'rr_opened', 'trigger', v_rej.actor_id, v_rej.actor_role, v_rej.note,
          jsonb_build_object('reason_key', v_rej.reason_key, 'reason_en', v_rej.meta->>'reason_en',
                             'reason_ar', v_rej.meta->>'reason_ar',
                             'files', coalesce(jsonb_array_length(v_files), 0)) || v_t);
  RETURN jsonb_build_object('case_id', v_id, 'round', v_round, 'step', 'review', 'created', true) || v_t;
END $f$;

-- ---------- 3. decisions ----------
CREATE FUNCTION public.rr_review(p_case_id uuid, p_action text, p_note text DEFAULT NULL,
                                 p_exception_reason text DEFAULT NULL, p_claim_pct numeric DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE
  v_uid uuid := auth.uid(); v_role text := public.rf_my_role(); v_note text := nullif(btrim(p_note), '');
  c public.rr_cases%ROWTYPE; v_task uuid; v_act text; v_ev text; v_t jsonb := '{}';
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
    IF v_note IS NULL THEN RAISE EXCEPTION 'Write what the board should decide' USING ERRCODE = '22023'; END IF;
  ELSE RAISE EXCEPTION 'Unknown action %', coalesce(p_action, '(none)') USING ERRCODE = '22023';
  END IF;

  UPDATE public.rr_tasks SET closed_at = now(), closed_by = v_uid,
         action = CASE WHEN id = v_task THEN v_act ELSE 'decided_by_other' END
   WHERE case_id = c.id AND closed_at IS NULL;
  IF p_action = 'escalate' THEN
    UPDATE public.rr_cases SET current_step = 'board', expected_claim_pct = p_claim_pct,
           escalated_by = v_uid, escalated_at = now() WHERE id = c.id;
    v_t := public.fn_rr_open_tasks(c.id, 'board', v_uid);   -- the escalator never gets the board task
  ELSE
    UPDATE public.rr_cases SET current_step = 'closed', outcome = v_act, closed_by = v_uid, closed_at = now() WHERE id = c.id;
  END IF;
  INSERT INTO public.rr_events (case_id, event, step, actor_id, actor_role, exception_reason, note, admin_override, meta)
  VALUES (c.id, v_ev, 'review', v_uid, v_role, CASE WHEN p_action = 'exception' THEN p_exception_reason END, v_note,
          v_task IS NULL, CASE WHEN p_action = 'escalate' THEN jsonb_build_object('expected_claim_pct', round(p_claim_pct, 2)) || v_t END);
  RETURN jsonb_build_object('case_id', c.id, 'step', CASE WHEN p_action = 'escalate' THEN 'board' ELSE 'closed' END,
                            'outcome', CASE WHEN p_action <> 'escalate' THEN v_act END) || v_t;
END $f$;

CREATE FUNCTION public.rr_board_decide(p_case_id uuid, p_outcome text, p_note text, p_final_claim_pct numeric DEFAULT NULL) RETURNS jsonb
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
  IF c.escalated_by = v_uid THEN
    RAISE EXCEPTION 'You sent this lot to the board, so someone else must decide it' USING ERRCODE = '42501';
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

-- ---------- 4. notes ----------
CREATE FUNCTION public.rr_add_note(p_case_id uuid, p_note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE v_note text := nullif(btrim(p_note), ''); v_step text; v_id uuid; v_seq bigint;
BEGIN
  IF NOT public.fn_rr_can_see(p_case_id) THEN RAISE EXCEPTION 'You cannot open this lot' USING ERRCODE = '42501'; END IF;
  IF v_note IS NULL THEN RAISE EXCEPTION 'Write a note first' USING ERRCODE = '22023'; END IF;
  IF length(v_note) > 4000 THEN RAISE EXCEPTION 'The note is too long (4,000 characters at most)' USING ERRCODE = '22023'; END IF;
  -- waits for a decision being saved, so no note lands after the case closes
  SELECT current_step INTO v_step FROM public.rr_cases WHERE id = p_case_id FOR SHARE;
  IF v_step = 'closed' THEN RAISE EXCEPTION 'This case is closed, so notes are locked' USING ERRCODE = 'PT409'; END IF;
  INSERT INTO public.rr_events (case_id, event, step, actor_id, actor_role, note)
  VALUES (p_case_id, 'note', v_step, auth.uid(), public.rf_my_role(), v_note) RETURNING id, seq INTO v_id, v_seq;
  RETURN jsonb_build_object('id', v_id, 'seq', v_seq);
END $f$;

-- the page calls this with the last entry it showed; clears the "new notes" badge on the caller's open tasks
CREATE FUNCTION public.rr_mark_seen(p_case_id uuid, p_seq bigint) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
  UPDATE public.rr_tasks t SET last_seen_seq = least(p_seq, (SELECT max(e.seq) FROM public.rr_events e WHERE e.case_id = p_case_id))
   WHERE t.case_id = p_case_id AND t.user_id = auth.uid() AND t.closed_at IS NULL AND public.rf_my_role() IS NOT NULL
     AND t.last_seen_seq < least(p_seq, (SELECT max(e.seq) FROM public.rr_events e WHERE e.case_id = p_case_id))
$f$;

-- ---------- 5. read: queue and case page ----------
-- p_tab: mine (my open tasks) | review | board | closed (newest 200)
CREATE FUNCTION public.rr_queue(p_tab text DEFAULT 'mine') RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
  WITH v AS (
    SELECT c.*, mt.id AS my_task, mt.last_seen_seq,
           CASE WHEN c.current_step = 'board' THEN c.escalated_at ELSE c.opened_at END AS step_since
      FROM public.rr_cases c
      LEFT JOIN public.rr_tasks mt ON mt.case_id = c.id AND mt.step = c.current_step AND mt.user_id = auth.uid() AND mt.closed_at IS NULL
     WHERE CASE p_tab WHEN 'mine' THEN mt.id IS NOT NULL WHEN 'review' THEN c.current_step = 'review'
                      WHEN 'board' THEN c.current_step = 'board' WHEN 'closed' THEN c.current_step = 'closed' ELSE false END
       AND public.fn_rr_can_see(c.id)
     ORDER BY CASE WHEN c.current_step = 'closed' THEN c.closed_at END DESC, c.opened_at
     LIMIT CASE WHEN p_tab = 'closed' THEN 200 END)
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'case_id', v.id, 'inspection_id', v.inspection_id, 'round', v.round, 'step', v.current_step, 'outcome', v.outcome,
      'product_id', v.product_id, 'packhouse_id', v.packhouse_id, 'lot_number', i.lot_number, 'container_number', i.container_number,
      'expected_claim_pct', v.expected_claim_pct, 'final_claim_pct', v.final_claim_pct,
      'opened_at', v.opened_at, 'step_since', v.step_since, 'closed_at', v.closed_at, 'closed_by', CASE WHEN v.closed_by IS NOT NULL THEN public.fn_rr_name(v.closed_by) END,
      'my_task', v.my_task IS NOT NULL,
      'waiting_on', (SELECT coalesce(jsonb_agg(public.fn_rr_name(t.user_id) ORDER BY public.fn_rr_name(t.user_id)), '[]') FROM public.rr_tasks t WHERE t.case_id = v.id AND t.closed_at IS NULL),
      'new_notes', CASE WHEN v.my_task IS NULL THEN 0 ELSE (SELECT count(*) FROM public.rr_events e WHERE e.case_id = v.id AND e.event = 'note'
                      AND e.seq > v.last_seen_seq AND e.actor_id IS DISTINCT FROM auth.uid()) END)
      ORDER BY CASE WHEN v.current_step = 'closed' THEN v.closed_at END DESC, v.opened_at), '[]'::jsonb)
    FROM v LEFT JOIN public.inspections i ON i.id = v.inspection_id
$f$;

-- one case, by its id or by inspection (latest round). Evidence comes as file paths: the signing function opens them.
CREATE FUNCTION public.rr_case(p_case_id uuid DEFAULT NULL, p_inspection_id text DEFAULT NULL) RETURNS jsonb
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
    'events', (SELECT coalesce(jsonb_agg((to_jsonb(e) - 'case_id') || jsonb_build_object(
        'actor', CASE WHEN e.actor_id IS NOT NULL THEN public.fn_rr_name(e.actor_id) END) ORDER BY e.seq), '[]') FROM public.rr_events e WHERE e.case_id = c.id),
    'can', jsonb_build_object(
        'review', c.current_step = 'review' AND (v_admin OR v_task IS NOT DISTINCT FROM 'review'),
        'board',  c.current_step = 'board'  AND (v_admin OR v_task IS NOT DISTINCT FROM 'board') AND c.escalated_by IS DISTINCT FROM v_uid,
        'note',   c.current_step <> 'closed',
        'override', v_admin AND v_task IS NULL AND c.current_step <> 'closed'));
END $f$;

-- ---------- 6. Admin config ----------
CREATE FUNCTION public.rr_admin_config() RETURNS jsonb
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
               CROSS JOIN (VALUES ('review'),('board')) s(step)
              WHERE h.active AND NOT EXISTS (SELECT 1 FROM public.fn_rr_named(s.step, p.id, h.id))));
END $f$;

CREATE FUNCTION public.rr_preview(p_product_id text, p_packhouse_id text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
BEGIN
  IF public.rf_my_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501'; END IF;
  RETURN (SELECT jsonb_object_agg(s.step, (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', r.user_id, 'name', r.full_name, 'via', r.via)
                                                                     ORDER BY r.full_name), '[]')
                                             FROM public.rr_resolve(s.step, p_product_id, p_packhouse_id) r))
            FROM (VALUES ('review'),('board')) s(step));
END $f$;

-- p_id NULL = add. Empty lists = all. Open cases keep the people they already have.
CREATE FUNCTION public.rr_config_save(p_id uuid, p_step text, p_kind text, p_user_id uuid DEFAULT NULL, p_role text DEFAULT NULL,
  p_product_ids text[] DEFAULT NULL, p_packhouse_ids text[] DEFAULT NULL, p_active boolean DEFAULT true) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE v_pr text[]; v_ph text[]; v_bad text; v_id uuid;
BEGIN
  IF public.rf_my_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501'; END IF;
  IF p_kind = 'user' THEN
    p_role := NULL;
    IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user_id AND active) THEN
      RAISE EXCEPTION 'Pick an active user' USING ERRCODE = '22023'; END IF;
  ELSIF p_kind = 'role' THEN
    p_user_id := NULL;
    IF NOT EXISTS (SELECT 1 FROM public.users WHERE role = p_role AND active) THEN
      RAISE EXCEPTION 'No active user has this role' USING ERRCODE = '22023'; END IF;
  END IF;
  SELECT array_agg(DISTINCT x ORDER BY x) INTO v_pr FROM unnest(p_product_ids)   x WHERE nullif(btrim(x), '') IS NOT NULL;
  SELECT array_agg(DISTINCT x ORDER BY x) INTO v_ph FROM unnest(p_packhouse_ids) x WHERE nullif(btrim(x), '') IS NOT NULL;
  SELECT string_agg(x, ', ') INTO v_bad FROM (
    SELECT x FROM unnest(v_pr) x WHERE NOT EXISTS (SELECT 1 FROM public.products   WHERE id = x)
    UNION ALL SELECT x FROM unnest(v_ph) x WHERE NOT EXISTS (SELECT 1 FROM public.packhouses WHERE id = x)) q;
  IF v_bad IS NOT NULL THEN RAISE EXCEPTION 'Unknown product or packhouse: %', v_bad USING ERRCODE = '22023'; END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.rr_step_assignments (step, kind, user_id, role, product_ids, packhouse_ids, active, created_by, updated_by)
    VALUES (p_step, p_kind, p_user_id, p_role, v_pr, v_ph, coalesce(p_active, true), auth.uid(), auth.uid()) RETURNING id INTO v_id;
  ELSE
    UPDATE public.rr_step_assignments SET step = p_step, kind = p_kind, user_id = p_user_id, role = p_role, product_ids = v_pr,
           packhouse_ids = v_ph, active = coalesce(p_active, active), updated_by = auth.uid(), updated_at = now()
     WHERE id = p_id RETURNING id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION 'This row no longer exists' USING ERRCODE = 'P0002'; END IF;
  END IF;
  RETURN v_id;
END $f$;

CREATE FUNCTION public.rr_config_delete(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
BEGIN
  IF public.rf_my_role() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Admins only' USING ERRCODE = '42501'; END IF;
  DELETE FROM public.rr_step_assignments WHERE id = p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'This row no longer exists' USING ERRCODE = 'P0002'; END IF;
END $f$;

-- ---------- 7. access: closed first, then only the user functions, only for signed-in users ----------
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname ~ '^(fn_)?rr_' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f);
  END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION public.rr_open_case(text), public.rr_review(uuid, text, text, text, numeric),
  public.rr_board_decide(uuid, text, text, numeric), public.rr_add_note(uuid, text), public.rr_mark_seen(uuid, bigint),
  public.rr_queue(text), public.rr_case(uuid, text), public.rr_admin_config(), public.rr_preview(text, text),
  public.rr_config_save(uuid, text, text, uuid, text, text[], text[], boolean), public.rr_config_delete(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
