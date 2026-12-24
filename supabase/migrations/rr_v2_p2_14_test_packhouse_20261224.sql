-- Rejection Review v2: "All packhouses" no longer includes Test Packhouse (pick it by name to include it), in the new lists and the notify list.
-- Its lots still go through the review, with the Admins, but every email about them goes to the test user only, marked TEST, in any season.
-- Undo: rr_v2_p2_14_test_packhouse_20261224_down.sql
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '30s';

CREATE OR REPLACE FUNCTION public.fn_rr_named(p_step text, p_product_id text, p_packhouse_id text)
 RETURNS TABLE(user_id uuid, full_name text, email text, via text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
     AND ((a.packhouse_ids IS NULL AND p_packhouse_id IS DISTINCT FROM 'Test_Packhouse') OR p_packhouse_id = ANY (a.packhouse_ids))
   ORDER BY u.id, a.kind DESC   -- 'user' before 'role'
$function$;

CREATE OR REPLACE FUNCTION public.rejection_notify_resolve(p_product_id text, p_packhouse_id text)
 RETURNS TABLE(user_id uuid, email text, full_name text, via_kind text, via_label text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH rows AS (
    SELECT n.* FROM public.rejection_notify_list n
     WHERE (n.product_ids IS NULL OR p_product_id = ANY (n.product_ids))
       AND ((n.packhouse_ids IS NULL AND p_packhouse_id IS DISTINCT FROM 'Test_Packhouse') OR p_packhouse_id = ANY (n.packhouse_ids))
       AND n.audience = 'all'
  ), hits AS (
    SELECT u.id, u.email, u.full_name, 'role'::text AS via_kind, rw.role AS via_label
      FROM rows rw JOIN public.users u ON rw.kind = 'role' AND u.role = rw.role AND u.active
     WHERE u.role IN ('admin','qc_manager','commercial','executive','board','client_qc','power_user')
        OR EXISTS (SELECT 1 FROM public.user_packhouse_access a
                    WHERE a.user_id = u.id AND a.packhouse_id = p_packhouse_id)
    UNION ALL
    SELECT u.id, u.email, u.full_name, 'user', u.full_name
      FROM rows rw JOIN public.users u ON rw.kind = 'user' AND u.id = rw.user_id AND u.active
  )
  SELECT DISTINCT ON (id) id, email, full_name, via_kind, via_label FROM hits ORDER BY id, via_kind
$function$;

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
              WHERE h.active AND h.id <> 'Test_Packhouse' AND NOT EXISTS (SELECT 1 FROM public.fn_rr_named(s.step, p.id, h.id))));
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
