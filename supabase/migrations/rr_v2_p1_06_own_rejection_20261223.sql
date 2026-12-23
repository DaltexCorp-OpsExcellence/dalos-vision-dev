-- Rejection Review v2, Part 1, script 6: nobody reviews a lot they rejected themselves, Admins included.
-- The task goes to the other named reviewers, or to the other Admins if there is nobody else. The board step is unchanged.
-- Changes: one line each in rr_open_case (who gets the task), rr_review (who may decide) and rr_case (what the page shows).
-- No table and no data changes. Undo: rr_v2_p1_06_own_rejection_20261223_down.sql
CREATE OR REPLACE FUNCTION public.rr_open_case(p_inspection_id text) RETURNS jsonb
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
  v_t := public.fn_rr_open_tasks(v_id, 'review', v_rej.actor_id);   -- never the person who rejected it
  INSERT INTO public.rr_events (case_id, event, step, actor_id, actor_role, note, meta)
  VALUES (v_id, 'rr_opened', 'trigger', v_rej.actor_id, v_rej.actor_role, v_rej.note,
          jsonb_build_object('reason_key', v_rej.reason_key, 'reason_en', v_rej.meta->>'reason_en',
                             'reason_ar', v_rej.meta->>'reason_ar',
                             'files', coalesce(jsonb_array_length(v_files), 0)) || v_t);
  RETURN jsonb_build_object('case_id', v_id, 'round', v_round, 'step', 'review', 'created', true) || v_t;
END $f$;

CREATE OR REPLACE FUNCTION public.rr_review(p_case_id uuid, p_action text, p_note text DEFAULT NULL,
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
        'review', c.current_step = 'review' AND (v_admin OR v_task IS NOT DISTINCT FROM 'review') AND c.opened_by IS DISTINCT FROM v_uid,
        'board',  c.current_step = 'board'  AND (v_admin OR v_task IS NOT DISTINCT FROM 'board') AND c.escalated_by IS DISTINCT FROM v_uid,
        'note',   c.current_step <> 'closed',
        'override', v_admin AND v_task IS NULL AND c.current_step <> 'closed'));
END $f$;

NOTIFY pgrst, 'reload schema';
