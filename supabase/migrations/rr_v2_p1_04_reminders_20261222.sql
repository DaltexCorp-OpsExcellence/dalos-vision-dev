-- rr_v2_p1_04_reminders_20261222 — APPLIED 2026-12-22 (version 20261222194547; shared DB = prod)
-- Rejection review v2, Part 1, script 4: reminders. Needs scripts 1 to 3.
-- DEPLOY the new rr-notify FIRST, then run this.
--
-- Rule:    a step nobody has decided gets a reminder after 24 hours, then one a day. After 72 hours the other Admins are
--          alerted too, once per step. The clock starts again when a lot goes to the board. Clock hours, no days off.
-- How:     an hourly job (rr-reminders-hourly) calls rr_send_reminders. It writes one 'rr_reminder' line in the case history;
--          the trigger from script 3 then sends the emails. If the job was down, a case gets one reminder, not a pile.
-- Changes: adds one function and one job; replaces rr_email_context and the trigger on rr_events. Only rr_ objects.
-- Emails:  still test users only, Dummy season only.
-- Undo:    rr_v2_p1_04_reminders_20261222_down.sql (run it before the script 3 undo).
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

-- p_now is only for testing. No API access: the job runs it as the database owner.
CREATE FUNCTION public.rr_send_reminders(p_now timestamptz DEFAULT now()) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $f$
DECLARE k record; w record; v_sent int := 0; v_alerts int := 0; v_failed int := 0; v_alert boolean;
BEGIN
  FOR k IN SELECT id FROM public.rr_cases WHERE current_step <> 'closed' ORDER BY opened_at LOOP
    BEGIN
      -- a case being decided right now is skipped; the next hour picks it up if it is still open
      PERFORM 1 FROM public.rr_cases WHERE id = k.id AND current_step <> 'closed' FOR UPDATE SKIP LOCKED;
      CONTINUE WHEN NOT FOUND;
      SELECT t.step, min(t.opened_at) AS since, max(t.last_reminded_at) AS last, bool_or(t.admins_alerted_at IS NOT NULL) AS alerted,
             floor(extract(epoch FROM p_now - min(t.opened_at)) / 3600)::int AS hours
        INTO w FROM public.rr_tasks t JOIN public.rr_cases c ON c.id = t.case_id AND c.current_step = t.step
       WHERE t.case_id = k.id AND t.closed_at IS NULL GROUP BY t.step;
      -- full days waited now, against full days waited at the last reminder: no drift, and never two for the same day
      CONTINUE WHEN w.step IS NULL OR w.hours < 24
                 OR w.hours / 24 <= floor(extract(epoch FROM coalesce(w.last, w.since) - w.since) / 86400);
      v_alert := w.hours >= 72 AND NOT w.alerted;
      UPDATE public.rr_tasks SET last_reminded_at = p_now, reminder_count = reminder_count + 1,
             admins_alerted_at = CASE WHEN v_alert THEN p_now ELSE admins_alerted_at END
       WHERE case_id = k.id AND step = w.step AND closed_at IS NULL;
      INSERT INTO public.rr_events (case_id, event, step, meta)
      VALUES (k.id, 'rr_reminder', w.step, jsonb_build_object('waiting_since', w.since, 'hours', w.hours, 'admin_alert', v_alert));
      v_sent := v_sent + 1; v_alerts := v_alerts + v_alert::int;
    EXCEPTION WHEN OTHERS THEN   -- one bad case never stops the others
      v_failed := v_failed + 1;
      RAISE WARNING 'rr_send_reminders: case % failed: %', k.id, SQLERRM;
    END;
  END LOOP;
  RETURN jsonb_build_object('reminders', v_sent, 'admin_alerts', v_alerts, 'failed', v_failed);
END $f$;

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

DROP TRIGGER trg_rr_events_notify ON public.rr_events;
CREATE TRIGGER trg_rr_events_notify AFTER INSERT ON public.rr_events
  FOR EACH ROW WHEN (NEW.event IN ('rr_opened','rr_approved','rr_exception','rr_escalated','rr_board_decided','rr_reminder'))
  EXECUTE FUNCTION public.fn_rr_events_notify();

REVOKE ALL ON FUNCTION public.rr_send_reminders(timestamptz), public.rr_email_context(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rr_email_context(uuid) TO service_role;

SELECT cron.schedule('rr-reminders-hourly', '20 * * * *', 'select public.rr_send_reminders()');

NOTIFY pgrst, 'reload schema';
