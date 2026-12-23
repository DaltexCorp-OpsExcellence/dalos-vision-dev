-- Undo script 7. Refuses once a real lot has used the new review: then switch back with fn_rr_set_mode('test', ...) instead.
SET LOCAL lock_timeout = '3s';
DO $d$ BEGIN
  IF EXISTS (SELECT 1 FROM public.rr_cases c LEFT JOIN public.inspections i ON i.id = c.inspection_id
              WHERE c.applies AND (i.id IS NULL OR i.season_id <> 'e07c8879-dd77-413b-8d11-f6065fafc070' OR c.current_step <> 'closed')) THEN
    RAISE EXCEPTION 'A real or open lot depends on this. Switch the mode back to test instead.';
  END IF;
END $d$;
DROP TRIGGER trg_idl_rr_open ON public.inspection_decision_log;
DROP TRIGGER trg_idl_rr_block ON public.inspection_decision_log;
DROP TRIGGER trg_inspections_rr_board_lock ON public.inspections;
DROP TRIGGER trg_rr_events_apply ON public.rr_events;
CREATE OR REPLACE FUNCTION public.rf_notify_context(p_log_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  l public.inspection_decision_log%ROWTYPE;
  i public.inspections%ROWTYPE;
  v_rej public.inspection_decision_log%ROWTYPE;
  v_files int; v_inspector uuid; v_rcpt jsonb; v_sent boolean;
BEGIN
  SELECT * INTO l FROM public.inspection_decision_log WHERE id = p_log_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'log not found'); END IF;
  SELECT * INTO i FROM public.inspections WHERE id = l.inspection_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('error', 'inspection not found'); END IF;

  SELECT EXISTS (SELECT 1 FROM public.inspection_decision_log
                  WHERE inspection_id = l.inspection_id AND event IN ('notified','outcome_emailed')
                    AND meta->>'for_log_id' = l.id::text) INTO v_sent;

  SELECT * INTO v_rej FROM public.inspection_decision_log
   WHERE inspection_id = l.inspection_id AND event = 'rejected' AND seq <= l.seq
   ORDER BY seq DESC LIMIT 1;
  v_inspector := v_rej.actor_id;
  SELECT coalesce(jsonb_array_length(files), 0) INTO v_files FROM public.inspection_decision_log
   WHERE inspection_id = l.inspection_id AND event = 'evidence_added' AND seq > v_rej.seq
   ORDER BY seq ASC LIMIT 1;

  WITH base AS (
    SELECT rr.user_id, rr.email, rr.full_name, rr.via_kind || ':' || rr.via_label AS via
      FROM public.rejection_notify_resolve(i.product_id, i.packhouse_id) rr
    UNION ALL
    SELECT u.id, u.email, u.full_name, 'inspector'
      FROM public.users u
     WHERE l.event IN ('qc_confirmed','qc_exception','sent_to_board') AND u.id = v_inspector AND u.active
    UNION ALL
    SELECT u.id, u.email, u.full_name, 'role:board'
      FROM public.users u WHERE l.event = 'sent_to_board' AND u.role = 'board' AND u.active
    UNION ALL
    SELECT u.id, u.email, u.full_name, 'board:' || u.full_name
      FROM public.rejection_notify_list n
      JOIN public.users u ON u.active
       AND ((n.kind = 'user' AND u.id = n.user_id) OR (n.kind = 'role' AND u.role = n.role))
     WHERE l.event = 'sent_to_board' AND n.audience = 'board'
       AND (n.product_ids IS NULL OR i.product_id = ANY (n.product_ids))
       AND (n.packhouse_ids IS NULL OR i.packhouse_id = ANY (n.packhouse_ids))
  ), d AS (
    SELECT DISTINCT ON (b.user_id) b.user_id, b.email, b.full_name, b.via FROM base b
     WHERE b.user_id IS DISTINCT FROM l.actor_id AND b.email IS NOT NULL
     ORDER BY b.user_id, b.via
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', d.user_id, 'email', d.email, 'name', d.full_name, 'via', d.via)), '[]'::jsonb)
    INTO v_rcpt FROM d;

  RETURN jsonb_build_object(
    'log', jsonb_build_object('id', l.id, 'event', l.event, 'source', l.source, 'exception_reason', l.exception_reason,
                              'note', l.note,
                              'actor', (SELECT full_name FROM public.users WHERE id = l.actor_id), 'created_at', l.created_at),
    'already_sent', v_sent,
    'inspection', jsonb_build_object(
       'id', i.id, 'season_id', i.season_id, 'status', i.status, 'decision', i.decision,
       'lot_number', nullif(btrim(i.lot_number), ''), 'container_number', nullif(btrim(i.container_number), ''),
       'client', coalesce((SELECT name FROM public.sub_clients WHERE id = i.sub_client_id),
                          (SELECT name FROM public.clients WHERE id = i.client_id)),
       'product_id', i.product_id, 'product', (SELECT name FROM public.products WHERE id = i.product_id),
       'packhouse_id', i.packhouse_id, 'packhouse', (SELECT name FROM public.packhouses WHERE id = i.packhouse_id),
       'variety', (SELECT name FROM public.varieties WHERE id = i.variety_id),
       'avg_total_defect', i.avg_total_defect,
       'is_dummy', i.season_id = 'e07c8879-dd77-413b-8d11-f6065fafc070'),
    'rejection', jsonb_build_object('reason_key', v_rej.reason_key,
       'reason_en', v_rej.meta->>'reason_en', 'reason_ar', v_rej.meta->>'reason_ar',
       'note', v_rej.note,
       'by', (SELECT full_name FROM public.users WHERE id = v_rej.actor_id), 'at', v_rej.created_at,
       'files', coalesce(v_files, 0)),
    'recipients', v_rcpt);
END $function$;

CREATE OR REPLACE FUNCTION public.fn_rr_cases_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $f$
DECLARE v_rename boolean := false;
BEGIN
  -- A renumbered inspection: same switch as inspection_decision_log, and only the ID may change. Works on closed cases too.
  IF TG_OP = 'UPDATE' THEN
    v_rename := coalesce(current_setting('dalos.log_maintenance', true), '') = 'on'
            AND (to_jsonb(NEW) - 'inspection_id') = (to_jsonb(OLD) - 'inspection_id');
  END IF;
  IF TG_OP = 'UPDATE' AND NOT v_rename AND (NEW.inspection_id, NEW.round, NEW.rejection_log_id)
                          IS DISTINCT FROM (OLD.inspection_id, OLD.round, OLD.rejection_log_id) THEN
    RAISE EXCEPTION 'A case cannot be moved to another lot' USING ERRCODE = 'PT409';
  END IF;
  IF TG_OP = 'UPDATE' AND NOT v_rename AND OLD.current_step = 'closed' THEN
    RAISE EXCEPTION 'This case is already closed' USING ERRCODE = 'PT409';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.inspections i
                  WHERE i.id = NEW.inspection_id
                    AND i.season_id = 'e07c8879-dd77-413b-8d11-f6065fafc070') THEN
    RAISE EXCEPTION 'Rejection review v2 is in testing: only Dummy season lots are allowed (%)', NEW.inspection_id
      USING ERRCODE = 'PT409';
  END IF;
  RETURN NEW;
END $f$;

CREATE OR REPLACE FUNCTION public.rr_queue(p_tab text DEFAULT 'mine') RETURNS jsonb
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

CREATE OR REPLACE FUNCTION public.rr_email_context(p_event_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE e public.rr_events%ROWTYPE; c public.rr_cases%ROWTYPE; i record; v_rej record; v_files int; v_people jsonb; v_esc record;
BEGIN
  SELECT * INTO e FROM public.rr_events WHERE id = p_event_id
     AND event IN ('rr_opened','rr_approved','rr_exception','rr_escalated','rr_board_decided','rr_reminder');
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO c FROM public.rr_cases WHERE id = e.case_id;
  IF e.event = 'rr_reminder' AND c.current_step <> e.step THEN RETURN NULL; END IF;   -- decided meanwhile: no reminder
  SELECT actor_id, created_at, note INTO v_esc FROM public.rr_events WHERE case_id = c.id AND event = 'rr_escalated' ORDER BY seq DESC LIMIT 1;
  SELECT x.season_id, x.lot_number, x.container_number, (SELECT name FROM public.varieties WHERE id = x.variety_id) AS variety,
         coalesce((SELECT name FROM public.sub_clients WHERE id = x.sub_client_id),
                  (SELECT name FROM public.clients WHERE id = x.client_id), x.field_crop_client) AS client
    INTO i FROM public.inspections x WHERE x.id = c.inspection_id;
  SELECT * INTO v_rej FROM public.inspection_decision_log WHERE id = c.rejection_log_id;
  SELECT jsonb_array_length(files) INTO v_files FROM public.inspection_decision_log
   WHERE inspection_id = c.inspection_id AND event = 'evidence_added' AND seq > v_rej.seq ORDER BY seq LIMIT 1;

  WITH ppl AS (
    -- a task to do: reviewers when it opens, the board when it is escalated
    SELECT t.user_id, 'action' AS kind, t.via, 1 AS pr FROM public.rr_tasks t
     WHERE t.case_id = c.id AND t.step = CASE e.event WHEN 'rr_opened' THEN 'review' WHEN 'rr_escalated' THEN 'board' END
    UNION ALL   -- reminder: whoever still has the task; after 72 hours the other Admins too, once per step
    SELECT t.user_id, 'action', t.via, 1 FROM public.rr_tasks t
     WHERE e.event = 'rr_reminder' AND t.case_id = c.id AND t.step = e.step AND t.closed_at IS NULL
    UNION ALL
    SELECT u.id, 'alert', 'admin', 2 FROM public.users u
     WHERE e.event = 'rr_reminder' AND e.meta->'admin_alert' = 'true'::jsonb AND u.role = 'admin'
    UNION ALL   -- today's recipients list: view only when it opens, the outcome when it closes
    SELECT n.user_id, CASE e.event WHEN 'rr_opened' THEN 'view' ELSE 'outcome' END, 'notify list', 4
      FROM public.rejection_notify_resolve(c.product_id, c.packhouse_id) n WHERE e.event NOT IN ('rr_escalated','rr_reminder')
    UNION ALL   -- outcome: the inspector, everyone who had a task, everyone who wrote on the case
    SELECT c.opened_by, 'outcome', 'inspector', 1 WHERE e.event NOT IN ('rr_opened','rr_escalated','rr_reminder')
    UNION ALL
    SELECT t.user_id, 'outcome', t.via, 2 FROM public.rr_tasks t WHERE t.case_id = c.id AND e.event NOT IN ('rr_opened','rr_escalated','rr_reminder')
    UNION ALL
    SELECT x.actor_id, 'outcome', 'took part', 3 FROM public.rr_events x
     WHERE x.case_id = c.id AND x.seq < e.seq AND x.actor_id IS NOT NULL AND e.event NOT IN ('rr_opened','rr_escalated','rr_reminder')
  ), one AS (   -- one email per person; whoever acted is left out
    SELECT DISTINCT ON (p.user_id) p.user_id, u.full_name, u.email, p.kind, p.via
      FROM ppl p JOIN public.users u ON u.id = p.user_id AND u.active AND nullif(btrim(u.email), '') IS NOT NULL
     WHERE p.user_id IS DISTINCT FROM e.actor_id ORDER BY p.user_id, p.pr)
  SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', user_id, 'name', full_name, 'email', email, 'kind', kind, 'via', via)
                            ORDER BY kind, full_name), '[]') INTO v_people FROM one;

  RETURN jsonb_build_object(
    'is_dummy', coalesce(i.season_id = 'e07c8879-dd77-413b-8d11-f6065fafc070', false),
    'already_sent', EXISTS (SELECT 1 FROM public.rr_events x WHERE x.case_id = c.id AND x.event = 'rr_emailed'
                               AND x.meta->>'for_event_id' = e.id::text AND x.meta->'delivered' = 'true'::jsonb),
    'event', jsonb_build_object('id', e.id, 'event', e.event, 'at', e.created_at, 'note', e.note, 'exception_reason', e.exception_reason,
        'admin_override', e.admin_override, 'actor', public.fn_rr_name(e.actor_id)),
    'waiting', CASE WHEN e.event = 'rr_reminder' THEN jsonb_build_object('since', e.meta->'waiting_since', 'hours', e.meta->'hours', 'step', e.step,
        'on', (SELECT coalesce(jsonb_agg(public.fn_rr_name(t.user_id) ORDER BY public.fn_rr_name(t.user_id)), '[]') FROM public.rr_tasks t
                WHERE t.case_id = c.id AND t.step = e.step AND t.closed_at IS NULL)) END,
    'escalation', CASE WHEN v_esc.created_at IS NOT NULL THEN jsonb_build_object('by', public.fn_rr_name(v_esc.actor_id), 'at', v_esc.created_at, 'note', v_esc.note) END,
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

DROP FUNCTION public.fn_rr_auto_open(), public.fn_rr_apply(), public.fn_rr_block_old_decision(), public.fn_rr_board_lock(),
  public.rr_state(), public.fn_rr_set_mode(text, text), public.fn_rr_mode();
ALTER TABLE public.rr_cases DROP COLUMN applies;
DROP TABLE public.rr_settings;

NOTIFY pgrst, 'reload schema';
