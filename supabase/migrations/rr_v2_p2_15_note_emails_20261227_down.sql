-- undo of script 15: notes send no emails, like before
DROP TRIGGER trg_rr_events_notify ON public.rr_events;
CREATE TRIGGER trg_rr_events_notify AFTER INSERT ON public.rr_events
  FOR EACH ROW WHEN (NEW.event IN ('rr_opened', 'rr_approved', 'rr_exception', 'rr_escalated', 'rr_decided', 'rr_sent_to_board', 'rr_board_decided', 'rr_reminder')) EXECUTE FUNCTION public.fn_rr_events_notify();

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
    'is_dummy', coalesce(i.season_id = 'e07c8879-dd77-413b-8d11-f6065fafc070', false) OR c.packhouse_id IS NOT DISTINCT FROM 'Test_Packhouse',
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

DROP FUNCTION public.fn_rr_note_people(uuid, uuid, text);
DROP FUNCTION public.fn_rr_note_part(uuid, uuid);
DROP FUNCTION public.fn_rr_note_emails(uuid);
DROP FUNCTION public.fn_rr_note_emails_live();
NOTIFY pgrst, 'reload schema';
