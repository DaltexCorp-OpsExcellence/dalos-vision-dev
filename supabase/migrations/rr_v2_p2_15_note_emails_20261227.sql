-- Rejection Review v2, script 15: email the people involved when a note is added.
-- Real lots get NO note emails until fn_rr_note_emails_live() returns true (a separate go-live migration). Until then only
-- Dummy season and Test Packhouse lots send them, and rr-notify mails those to the test user only.
-- Deploy the rr-notify version that knows 'note' BEFORE this script. Undo: the _down file.

CREATE FUNCTION public.fn_rr_note_emails_live() RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public', 'pg_temp' AS $$ SELECT false $$;

-- does a note on this lot send emails?
CREATE FUNCTION public.fn_rr_note_emails(p_case_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT coalesce((SELECT i.season_id = 'e07c8879-dd77-413b-8d11-f6065fafc070' OR c.packhouse_id IS NOT DISTINCT FROM 'Test_Packhouse'
                          OR (c.applies AND public.fn_rr_note_emails_live())
                     FROM public.rr_cases c JOIN public.inspections i ON i.id = c.inspection_id WHERE c.id = p_case_id), false)
$$;

-- who gets a note written at this step. action = the decision is theirs; note = for information.
-- Never the writer, never the inspector who rejected the lot.
CREATE FUNCTION public.fn_rr_note_people(p_case_id uuid, p_author uuid, p_step text)
RETURNS TABLE(user_id uuid, name text, email text, kind text, via text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  WITH c AS (SELECT * FROM public.rr_cases WHERE id = p_case_id), ppl AS (
    SELECT t.user_id, CASE WHEN t.closed_at IS NULL THEN 'action' ELSE 'note' END AS kind, t.via, 1 AS pr
      FROM public.rr_tasks t WHERE t.case_id = p_case_id AND t.step = p_step
    UNION ALL   -- with the board: the Product Manager too
    SELECT t.user_id, 'note', t.via, 2 FROM public.rr_tasks t WHERE t.case_id = p_case_id AND t.step = 'decide' AND p_step = 'board'
    UNION ALL
    SELECT c.board_sent_by, 'note', 'sent to board', 3 FROM c WHERE p_step = 'board'
    UNION ALL   -- the reviewer who escalated it, not the others
    SELECT c.escalated_by, 'note', 'escalated', 3 FROM c WHERE p_step IN ('decide', 'board')
    UNION ALL   -- Commercial, once it is escalated
    SELECT w.user_id, 'note', 'commercial', 4 FROM public.rr_watchers w WHERE w.case_id = p_case_id AND p_step IN ('decide', 'board')
    UNION ALL   -- anyone who wrote a note on this case
    SELECT e.actor_id, 'note', 'took part', 5 FROM public.rr_events e WHERE e.case_id = p_case_id AND e.event = 'note')
  SELECT DISTINCT ON (p.user_id) p.user_id, u.full_name, u.email, p.kind, p.via
    FROM ppl p CROSS JOIN c JOIN public.users u ON u.id = p.user_id AND u.active AND nullif(btrim(u.email), '') IS NOT NULL
   WHERE p.user_id IS DISTINCT FROM p_author AND p.user_id IS DISTINCT FROM c.opened_by
   ORDER BY p.user_id, p.pr
$$;

-- a person's part in this case, for the email. NULL = show their normal role
CREATE FUNCTION public.fn_rr_note_part(p_case_id uuid, p_user uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT coalesce(
    (SELECT CASE t.step WHEN 'decide' THEN 'Product Manager' ELSE 'Board' END FROM public.rr_tasks t
      WHERE t.case_id = p_case_id AND t.user_id = p_user AND t.step IN ('decide', 'board') AND t.via NOT LIKE 'admin%' ORDER BY t.step DESC LIMIT 1),
    (SELECT 'Commercial' FROM public.rr_watchers w WHERE w.case_id = p_case_id AND w.user_id = p_user LIMIT 1))
$$;
REVOKE ALL ON FUNCTION public.fn_rr_note_part(uuid, uuid), public.fn_rr_note_emails_live(), public.fn_rr_note_emails(uuid), public.fn_rr_note_people(uuid, uuid, text) FROM PUBLIC, anon, authenticated, service_role;

-- same as before plus the 'note' event, 'now' and 'thread'
CREATE OR REPLACE FUNCTION public.rr_email_context(p_event_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE e public.rr_events%ROWTYPE; c public.rr_cases%ROWTYPE; i record; v_rej record; v_files int; v_people jsonb; v_esc record; v_brd record;
BEGIN
  SELECT * INTO e FROM public.rr_events WHERE id = p_event_id
     AND event IN ('rr_opened','rr_approved','rr_exception','rr_escalated','rr_decided','rr_sent_to_board','rr_board_decided','rr_reminder','note');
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

  IF e.event = 'note' THEN   -- a plain note: everyone involved at that step, never its writer. Real lots only once note emails are on
    IF NOT public.fn_rr_note_emails(c.id) THEN RETURN NULL; END IF;
    SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', p.user_id, 'name', p.name, 'email', p.email, 'kind', p.kind, 'via', p.via)
                              ORDER BY p.kind, p.name), '[]') INTO v_people FROM public.fn_rr_note_people(c.id, e.actor_id, e.step) p;
  ELSE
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
  END IF;

  RETURN jsonb_build_object(
    'applies', c.applies,
    'is_dummy', coalesce(i.season_id = 'e07c8879-dd77-413b-8d11-f6065fafc070', false) OR c.packhouse_id IS NOT DISTINCT FROM 'Test_Packhouse',
    'already_sent', EXISTS (SELECT 1 FROM public.rr_events x WHERE x.case_id = c.id AND x.event = 'rr_emailed'
                               AND x.meta->>'for_event_id' = e.id::text AND x.meta->'delivered' = 'true'::jsonb),
    'event', jsonb_build_object('id', e.id, 'event', e.event, 'at', e.created_at, 'note', e.note, 'exception_reason', e.exception_reason,
        'to', CASE WHEN e.event = 'rr_escalated' THEN coalesce(e.meta->>'to', 'board') END, 'admin_override', e.admin_override, 'actor', public.fn_rr_name(e.actor_id), 'actor_role', e.actor_role,
        'part', CASE WHEN e.event = 'note' THEN public.fn_rr_note_part(c.id, e.actor_id) END),
    'now', c.current_step,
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
    'thread', CASE WHEN e.event = 'note' THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('event', x.event, 'by', public.fn_rr_name(x.actor_id),
        'role', x.actor_role, 'part', public.fn_rr_note_part(c.id, x.actor_id), 'at', x.created_at, 'note', x.note) ORDER BY x.seq), '[]') FROM public.rr_events x
       WHERE x.case_id = c.id AND x.event IN ('note','rr_escalated','rr_sent_to_board') AND x.note IS NOT NULL AND x.seq < e.seq) END,
    'recipients', v_people);
END $f$;

-- same as before plus 'note_to'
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
    'note_to', CASE WHEN c.current_step <> 'closed' AND public.fn_rr_note_emails(c.id) THEN   -- who a note written now is emailed to; null = no emails
        (SELECT coalesce(jsonb_agg(p.name ORDER BY p.kind, p.name), '[]') FROM public.fn_rr_note_people(c.id, v_uid, c.current_step) p) END,
    'can', jsonb_build_object(
        'review', c.current_step = 'review' AND (v_admin OR v_task IS NOT DISTINCT FROM 'review') AND c.opened_by IS DISTINCT FROM v_uid,
        'decide', c.current_step = 'decide' AND (v_admin OR v_task IS NOT DISTINCT FROM 'decide') AND c.escalated_by IS DISTINCT FROM v_uid,
        'board',  c.current_step = 'board'  AND (v_admin OR v_task IS NOT DISTINCT FROM 'board') AND c.escalated_by IS DISTINCT FROM v_uid
                  AND c.board_sent_by IS DISTINCT FROM v_uid,
        'note',   c.current_step <> 'closed',
        'override', v_admin AND v_task IS NULL AND c.current_step <> 'closed'));
END $f$;

DROP TRIGGER trg_rr_events_notify ON public.rr_events;
CREATE TRIGGER trg_rr_events_notify AFTER INSERT ON public.rr_events
  FOR EACH ROW WHEN (NEW.event IN ('rr_opened', 'rr_approved', 'rr_exception', 'rr_escalated', 'rr_decided', 'rr_sent_to_board', 'rr_board_decided', 'rr_reminder', 'note')) EXECUTE FUNCTION public.fn_rr_events_notify();

NOTIFY pgrst, 'reload schema';
