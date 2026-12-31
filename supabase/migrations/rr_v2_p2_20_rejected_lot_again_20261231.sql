-- Rejection Review v2, script 20: a rejected lot number used again. Run after script 19.
-- The form asks "same goods or different goods?" when the typed lot number was rejected before (same product, packhouse and season,
-- and that rejection still stands). The answer is saved first (lot_repeat_answer) and picked up by the inspection save itself.
--   Same goods + Accept    -> stays Rejected / awaiting until the reviewers approve the new result. If the Product Manager or the board
--                             made the final rejection (or have it now), it goes to them instead.
--   Same goods + Reject    -> the normal rejection review. The earlier case closes ("replaced") in both.
--   Different goods        -> nothing is held. Reviewers get one email when the traceability code is the same.
-- No answer (an older page) -> exactly as before. Grapes have no lot numbers, so they are never asked.
-- Safe by design: no answer = no effect on any save. If a review case cannot open, the lot stays Rejected / awaiting and is in the earlier queue.
-- Undo: the _down file.
SET LOCAL lock_timeout = '3s';

CREATE TABLE public.lot_repeats (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  earlier_id         text NOT NULL REFERENCES public.inspections(id) ON UPDATE CASCADE ON DELETE CASCADE,
  inspection_id      text UNIQUE REFERENCES public.inspections(id) ON UPDATE CASCADE ON DELETE CASCADE,   -- empty until the inspection is saved
  for_inspection     text,                 -- answered while editing this saved inspection
  product_id         text NOT NULL,
  packhouse_id       text NOT NULL,
  season_id          uuid NOT NULL,
  lot                text NOT NULL,
  answer             text NOT NULL CHECK (answer IN ('same','different')),
  reason_key         text CHECK (reason_key IN ('sorted_again','not_loaded','client_asked','other')),
  note               text CHECK (length(note) <= 300),
  same_trace         boolean NOT NULL DEFAULT false,
  final_by           text CHECK (final_by IN ('decide','board')),   -- the earlier rejection was theirs, so the new result is too
  inspector_decision text CHECK (inspector_decision IN ('A','R')),
  held               boolean NOT NULL DEFAULT false,
  created_by         uuid NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  emailed            jsonb,
  CHECK (answer = 'different' OR reason_key IS NOT NULL),
  CHECK ((answer = 'same' AND reason_key <> 'other') OR nullif(btrim(note), '') IS NOT NULL));
CREATE UNIQUE INDEX lot_repeats_same_once ON public.lot_repeats (earlier_id) WHERE answer = 'same' AND inspection_id IS NOT NULL;
CREATE INDEX lot_repeats_earlier ON public.lot_repeats (earlier_id);
CREATE INDEX lot_repeats_pending ON public.lot_repeats (created_by, created_at) WHERE inspection_id IS NULL;
ALTER TABLE public.lot_repeats ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lot_repeats FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.lot_repeats TO authenticated;
CREATE POLICY lot_repeats_read ON public.lot_repeats FOR SELECT TO authenticated
  USING (inspection_id IS NOT NULL AND public.has_packhouse_access(packhouse_id));

ALTER TABLE public.rr_cases  DROP CONSTRAINT rr_cases_outcome_check;
ALTER TABLE public.rr_cases  ADD  CONSTRAINT rr_cases_outcome_check CHECK (outcome IN ('approved','exception','pm_exception','pm_rejected','board_exception','board_rejected','replaced'));
ALTER TABLE public.rr_tasks  DROP CONSTRAINT rr_tasks_action_check;
ALTER TABLE public.rr_tasks  ADD  CONSTRAINT rr_tasks_action_check CHECK (action IN ('approved','exception','escalated','pm_exception','pm_rejected','sent_to_board','board_exception','board_rejected','decided_by_other','replaced'));
ALTER TABLE public.rr_events DROP CONSTRAINT rr_events_event_check;
ALTER TABLE public.rr_events ADD  CONSTRAINT rr_events_event_check CHECK (event IN ('rr_opened','rr_approved','rr_exception','rr_escalated','rr_decided','rr_sent_to_board','rr_board_decided','rr_reminder','rr_emailed','note','rr_replaced'));

CREATE FUNCTION public.fn_lot_key(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $function$ SELECT nullif(upper(regexp_replace(coalesce(p, ''), '\s+', '', 'g')), '') $function$;
CREATE FUNCTION public.fn_lot_traces(p_codes jsonb, p_code text) RETURNS text[] LANGUAGE sql IMMUTABLE SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT coalesce(array_agg(DISTINCT x.c), '{}') FROM (
    SELECT public.fn_lot_key(CASE jsonb_typeof(e) WHEN 'object' THEN e->>'code' WHEN 'string' THEN e #>> '{}' END) AS c
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_codes) = 'array' THEN p_codes ELSE '[]'::jsonb END) e
    UNION SELECT public.fn_lot_key(s) FROM unnest(string_to_array(coalesce(p_code, ''), ',')) s) x WHERE x.c IS NOT NULL
$function$;

-- the newest rejection of this lot number that still stands and was not inspected again as the same goods
CREATE FUNCTION public.fn_lot_rejected(p_product_id text, p_packhouse_id text, p_season_id uuid, p_lot text, p_inspection_id text DEFAULT NULL) RETURNS SETOF public.inspections
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT i.* FROM public.inspections i
   WHERE i.product_id = p_product_id AND i.packhouse_id = p_packhouse_id AND i.season_id = p_season_id AND p_product_id <> 'grapes'
     AND public.fn_lot_key(i.lot_number) = public.fn_lot_key(p_lot) AND i.status IN ('Rejected','Special Reject','Escalated')
     AND i.id IS DISTINCT FROM p_inspection_id
     AND (p_inspection_id IS NULL OR i.created_at < (SELECT x.created_at FROM public.inspections x WHERE x.id = p_inspection_id))
     AND NOT EXISTS (SELECT 1 FROM public.lot_repeats r WHERE r.earlier_id = i.id AND r.answer = 'same' AND r.inspection_id IS NOT NULL)
   ORDER BY i.date DESC, i.created_at DESC LIMIT 1
$function$;

-- who has, or made, the last word on a rejection: decide = Product Manager, board, or empty = reviewers.
-- A second rejection approved by a reviewer does not take it away from them: it is carried to the third inspection.
CREATE FUNCTION public.fn_lot_final_by(p_inspection_id text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT coalesce(CASE WHEN c.current_step IN ('decide','board') THEN c.current_step WHEN c.outcome = 'pm_rejected' THEN 'decide' WHEN c.outcome = 'board_rejected' THEN 'board' END,
                  (SELECT l.final_by FROM public.lot_repeats l WHERE l.inspection_id = c.inspection_id AND l.answer = 'same' LIMIT 1))
    FROM public.rr_cases c WHERE c.inspection_id = p_inspection_id AND c.applies ORDER BY c.round DESC LIMIT 1
$function$;

CREATE FUNCTION public.lot_repeat_check(p_product_id text, p_packhouse_id text, p_season_id uuid, p_lot text, p_inspection_id text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE i public.inspections%ROWTYPE;
BEGIN
  IF public.rf_my_role() IS NULL OR public.has_packhouse_access(p_packhouse_id) IS NOT TRUE THEN RETURN NULL; END IF;
  -- already answered for this inspection: do not ask again
  IF EXISTS (SELECT 1 FROM public.lot_repeats r WHERE r.inspection_id = p_inspection_id AND r.lot = public.fn_lot_key(p_lot)) THEN RETURN NULL; END IF;
  -- a decided inspection is asked only when its lot number changes: editing an old one never reopens its decision
  IF EXISTS (SELECT 1 FROM public.inspections x WHERE x.id = p_inspection_id AND x.status <> 'Pending' AND public.fn_lot_key(x.lot_number) = public.fn_lot_key(p_lot)) THEN RETURN NULL; END IF;
  SELECT * INTO i FROM public.fn_lot_rejected(p_product_id, p_packhouse_id, p_season_id, p_lot, p_inspection_id);
  IF i.id IS NULL THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('id', i.id, 'lot', i.lot_number, 'date', i.date, 'total', i.avg_total_defect, 'final_by', public.fn_lot_final_by(i.id),
                            'traces', to_jsonb(public.fn_lot_traces(i.trace_codes, i.trace_code)));
END $function$;

CREATE FUNCTION public.lot_repeat_answer(p_earlier_id text, p_answer text, p_reason text DEFAULT NULL, p_note text DEFAULT NULL, p_inspection_id text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE i public.inspections%ROWTYPE; v_uid uuid := auth.uid(); v_role text := public.rf_my_role(); v_note text := nullif(btrim(p_note), ''); v_id uuid;
BEGIN
  IF v_uid IS NULL OR v_role IS NULL OR v_role NOT IN ('admin','power_user','qc_manager','ph_manager','qc_supervisor','inspector') THEN
    RAISE EXCEPTION 'Not allowed to save inspections' USING ERRCODE = '42501'; END IF;
  SELECT * INTO i FROM public.inspections WHERE id = p_earlier_id;
  IF NOT FOUND THEN RAISE EXCEPTION '% was not found', p_earlier_id USING ERRCODE = 'PT409'; END IF;
  IF public.has_packhouse_access(i.packhouse_id) IS NOT TRUE THEN RAISE EXCEPTION 'No access to this packhouse' USING ERRCODE = '42501'; END IF;
  IF p_answer IS NULL OR p_answer NOT IN ('same','different') THEN RAISE EXCEPTION 'Choose same goods or different goods' USING ERRCODE = '22023'; END IF;
  IF p_answer = 'same' AND (p_reason IS NULL OR p_reason NOT IN ('sorted_again','not_loaded','client_asked','other')) THEN
    RAISE EXCEPTION 'Choose why the goods are inspected again' USING ERRCODE = '22023'; END IF;
  IF (p_answer = 'different' OR p_reason = 'other') AND v_note IS NULL THEN RAISE EXCEPTION 'Write a short reason' USING ERRCODE = '22023'; END IF;
  IF length(v_note) > 300 THEN RAISE EXCEPTION 'The reason is too long (300 letters at most)' USING ERRCODE = '22023'; END IF;
  DELETE FROM public.lot_repeats WHERE inspection_id IS NULL AND created_by = v_uid   -- the last answer counts; old unused ones go too
     AND ((earlier_id = i.id AND for_inspection IS NOT DISTINCT FROM p_inspection_id) OR created_at < now() - interval '1 day');
  INSERT INTO public.lot_repeats (earlier_id, for_inspection, product_id, packhouse_id, season_id, lot, answer, reason_key, note, created_by)
  VALUES (i.id, p_inspection_id, i.product_id, i.packhouse_id, i.season_id, public.fn_lot_key(i.lot_number), p_answer, CASE WHEN p_answer = 'same' THEN p_reason END, v_note, v_uid)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('id', v_id);
END $function$;

-- the answer that belongs to the inspection being saved now: already linked, or given by the same person in the last 15 minutes
CREATE FUNCTION public.fn_lot_repeat_for(i public.inspections, p_new boolean) RETURNS public.lot_repeats
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT r FROM public.lot_repeats r
   WHERE (r.inspection_id = i.id OR (r.inspection_id IS NULL AND r.created_by = auth.uid() AND r.created_at > now() - interval '15 minutes'
            AND r.for_inspection IS NOT DISTINCT FROM CASE WHEN p_new THEN NULL ELSE i.id END))
     AND r.inspector_decision IS NULL AND r.earlier_id <> i.id
     AND r.product_id = i.product_id AND r.packhouse_id = i.packhouse_id AND r.season_id = i.season_id AND r.lot = public.fn_lot_key(i.lot_number)
   ORDER BY (r.inspection_id IS NULL) DESC, r.created_at DESC LIMIT 1
$function$;

CREATE FUNCTION public.fn_lot_repeat_before() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE r public.lot_repeats; e public.inspections%ROWTYPE; v_mode text; v_other text;
BEGIN
  IF coalesce(current_setting('dalos.review_rpc', true), '') = 'on' OR auth.uid() IS NULL THEN RETURN NEW; END IF;
  r := public.fn_lot_repeat_for(NEW, TG_OP = 'INSERT');
  IF r.id IS NULL OR r.answer <> 'same' THEN RETURN NEW; END IF;
  SELECT * INTO e FROM public.inspections WHERE id = r.earlier_id FOR UPDATE;   -- two saves for the same lot wait for each other
  SELECT x.inspection_id INTO v_other FROM public.lot_repeats x WHERE x.earlier_id = r.earlier_id AND x.answer = 'same' AND x.inspection_id IS NOT NULL AND x.inspection_id <> NEW.id;
  IF v_other IS NOT NULL THEN
    RAISE EXCEPTION 'Lot % was already inspected again in %. Nothing was saved: check that inspection first.', e.lot_number, v_other USING ERRCODE = 'PT409'; END IF;
  IF NEW.product_id = 'potatoes' AND NEW.reinspection_of IS NULL AND e.date <= NEW.date AND NOT EXISTS (SELECT 1 FROM public.inspections x WHERE x.reinspection_of = e.id) THEN
    NEW.reinspection_of := e.id; NEW.reinspection_reason := r.reason_key; NEW.reinspection_note := r.note;   -- the potato list and side view read these
  END IF;
  v_mode := public.fn_rr_mode();
  IF NEW.status = 'Accepted' AND NEW.review_state IS NULL AND e.status IN ('Rejected','Special Reject','Escalated')
     AND (v_mode = 'live' OR (v_mode = 'rehearsal' AND NEW.season_id = 'e07c8879-dd77-413b-8d11-f6065fafc070')) THEN
    NEW.decision := 'R';
    IF public.fn_lot_final_by(e.id) = 'board' THEN NEW.status := 'Escalated'; NEW.review_state := 'board';
    ELSE NEW.status := 'Rejected'; NEW.review_state := 'awaiting'; END IF;
    PERFORM set_config('dalos.lot_held', NEW.id, true);
  END IF;
  RETURN NEW;
END $function$;

CREATE FUNCTION public.fn_lot_repeat_after() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE r public.lot_repeats; e public.inspections%ROWTYPE; v_held boolean := coalesce(current_setting('dalos.lot_held', true), '') = NEW.id; v_first boolean;
BEGIN
  IF coalesce(current_setting('dalos.review_rpc', true), '') = 'on' OR auth.uid() IS NULL THEN RETURN NULL; END IF;
  r := public.fn_lot_repeat_for(NEW, TG_OP = 'INSERT');
  IF r.id IS NULL THEN RETURN NULL; END IF;
  PERFORM set_config('dalos.lot_held', '', true); v_first := r.inspection_id IS NULL;
  SELECT * INTO e FROM public.inspections WHERE id = r.earlier_id;
  IF r.inspection_id IS NULL THEN DELETE FROM public.lot_repeats WHERE inspection_id = NEW.id AND id <> r.id; END IF;   -- answered again while editing
  UPDATE public.lot_repeats SET inspection_id = NEW.id, held = v_held, final_by = CASE WHEN r.answer = 'same' THEN public.fn_lot_final_by(e.id) END,
         inspector_decision = CASE WHEN v_held OR NEW.status = 'Accepted' THEN 'A' WHEN NEW.status = 'Rejected' THEN 'R' END,
         same_trace = public.fn_lot_traces(e.trace_codes, e.trace_code) && public.fn_lot_traces(NEW.trace_codes, NEW.trace_code)
   WHERE id = r.id RETURNING * INTO r;
  IF v_held THEN
    BEGIN PERFORM public.fn_lot_repeat_open(r.id);
    EXCEPTION WHEN OTHERS THEN RAISE WARNING 'review of % did not open, the lot stays rejected: %', NEW.id, SQLERRM; END;
  ELSIF v_first AND r.answer = 'different' AND r.same_trace THEN   -- once, when the inspection is first saved
    BEGIN
      PERFORM net.http_post(url := 'https://sfyjvgjwvtwkrnqrvqyc.supabase.co/functions/v1/rr-notify',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-rejection-key', public.rf_notify_key()),
        body := jsonb_build_object('repeat_id', r.id), timeout_milliseconds := 20000);
    EXCEPTION WHEN OTHERS THEN RAISE WARNING 'rr-notify enqueue failed for %: %', r.id, SQLERRM; END;
  END IF;
  RETURN NULL;
END $function$;

-- accepted the second time: a case for the reviewers, or for whoever rejected it for good
CREATE FUNCTION public.fn_lot_repeat_open(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE r public.lot_repeats; o public.rr_cases%ROWTYPE; v_step text; v_log uuid; v_case uuid; v_round int; v_t jsonb; v_role text := public.rf_my_role();
  v_txt text;
BEGIN
  SELECT * INTO r FROM public.lot_repeats WHERE id = p_id;
  PERFORM pg_advisory_xact_lock(hashtextextended('rr_case:' || r.inspection_id, 0));
  v_step := coalesce(r.final_by, 'review');
  -- the newest earlier case that reached this step: usually the inspection just before, sometimes one further back
  WITH RECURSIVE b(id, n) AS (SELECT r.earlier_id, 1 UNION ALL SELECT l.earlier_id, b.n + 1 FROM b JOIN public.lot_repeats l ON l.inspection_id = b.id AND l.answer = 'same' WHERE b.n < 20)
  SELECT c.* INTO o FROM b JOIN public.rr_cases c ON c.inspection_id = b.id AND c.applies
   WHERE v_step = 'review' OR c.current_step = v_step OR (v_step = 'decide' AND c.escalated_by IS NOT NULL) OR (v_step = 'board' AND (c.board_sent_by IS NOT NULL OR c.outcome = 'board_rejected'))
   ORDER BY b.n, c.round DESC LIMIT 1;
  v_txt := 'Accepted on the second inspection. The first one, ' || r.earlier_id || ', was rejected.';
  INSERT INTO public.inspection_decision_log (inspection_id, event, actor_id, actor_role, note, meta)
  VALUES (r.inspection_id, 'note', r.created_by, v_role, v_txt || coalesce(' ' || r.note, ''), jsonb_build_object('repeat_of', r.earlier_id)) RETURNING id INTO v_log;
  SELECT coalesce(max(round), 0) + 1 INTO v_round FROM public.rr_cases WHERE inspection_id = r.inspection_id;
  INSERT INTO public.rr_cases (inspection_id, round, rejection_log_id, product_id, packhouse_id, opened_by, current_step, expected_claim_pct, escalated_by, escalated_at, board_sent_by, board_sent_at)
  VALUES (r.inspection_id, v_round, v_log, r.product_id, r.packhouse_id, r.created_by, v_step,
          CASE WHEN v_step <> 'review' THEN o.expected_claim_pct END, CASE WHEN v_step <> 'review' THEN o.escalated_by END, CASE WHEN v_step <> 'review' THEN now() END,
          CASE WHEN v_step = 'board' THEN o.board_sent_by END, CASE WHEN v_step = 'board' AND o.board_sent_by IS NOT NULL THEN now() END) RETURNING id INTO v_case;
  IF v_step = 'board' THEN
    INSERT INTO public.inspection_escalations (inspection_id, escalated_by, escalation_note, round)
    SELECT r.inspection_id, coalesce(o.board_sent_by, o.escalated_by), v_txt, coalesce(max(x.round), 0) + 1 FROM public.inspection_escalations x WHERE x.inspection_id = r.inspection_id;
  END IF;
  v_t := public.fn_rr_open_tasks(v_case, v_step, CASE WHEN v_step = 'board' THEN coalesce(o.board_sent_by, r.created_by) ELSE r.created_by END);
  IF v_step <> 'review' THEN
    INSERT INTO public.rr_watchers (case_id, user_id, via) SELECT v_case, w.user_id, w.via FROM public.rr_watchers w WHERE w.case_id = o.id ON CONFLICT DO NOTHING;
  END IF;
  INSERT INTO public.rr_events (case_id, event, step, actor_id, actor_role, note, meta)
  VALUES (v_case, 'rr_opened', 'trigger', r.created_by, v_role, r.note, jsonb_build_object('repeat_of', r.earlier_id, 'accepted', true, 'to', v_step, 'files', 0) || v_t);
END $function$;

-- one case at a time for the same goods: when the new one opens, the earlier rejection closes as replaced
CREATE FUNCTION public.fn_lot_repeat_close() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE v_old text; c public.rr_cases%ROWTYPE; v_rpc text := coalesce(current_setting('dalos.review_rpc', true), '');
BEGIN
  IF NOT NEW.applies THEN RETURN NULL; END IF;
  SELECT earlier_id INTO v_old FROM public.lot_repeats WHERE inspection_id = NEW.inspection_id AND answer = 'same';
  IF v_old IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO c FROM public.rr_cases WHERE inspection_id = v_old AND applies AND current_step <> 'closed' FOR UPDATE;
  IF FOUND THEN
    UPDATE public.rr_tasks SET closed_at = now(), closed_by = NEW.opened_by, action = 'replaced' WHERE case_id = c.id AND closed_at IS NULL;
    UPDATE public.rr_cases SET current_step = 'closed', outcome = 'replaced', closed_by = NEW.opened_by, closed_at = now() WHERE id = c.id;
    INSERT INTO public.rr_events (case_id, event, step, actor_id, actor_role, meta)
    VALUES (c.id, 'rr_replaced', c.current_step, NEW.opened_by, public.rf_my_role(), jsonb_build_object('by_inspection', NEW.inspection_id));
  END IF;
  IF EXISTS (SELECT 1 FROM public.inspections WHERE id = v_old AND (status = 'Escalated' OR (status = 'Rejected' AND review_state IS DISTINCT FROM 'confirmed'))) THEN
    PERFORM set_config('dalos.review_rpc', 'on', true);
    UPDATE public.inspections SET status = 'Rejected', review_state = 'confirmed' WHERE id = v_old;   -- still rejected; nothing left to decide on it
    PERFORM set_config('dalos.review_rpc', v_rpc, true);
    UPDATE public.inspection_escalations SET resolved_by = NEW.opened_by, resolved_at = now(), resolution_comment = 'Inspected again: ' || NEW.inspection_id WHERE inspection_id = v_old AND resolved_at IS NULL;
    INSERT INTO public.inspection_decision_log (inspection_id, event, actor_id, actor_role, note, meta)
    VALUES (v_old, 'note', NEW.opened_by, public.rf_my_role(), 'Inspected again in ' || NEW.inspection_id || '. That review replaces this one.', jsonb_build_object('replaced_by', NEW.inspection_id));
  END IF;
  RETURN NULL;
END $function$;

-- reviewers cannot allow goods that the Product Manager or the board rejected for good: they approve the rejection or escalate
CREATE FUNCTION public.fn_lot_repeat_final() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE v text;
BEGIN
  SELECT r.final_by INTO v FROM public.rr_cases c JOIN public.lot_repeats r ON r.inspection_id = c.inspection_id AND r.answer = 'same' WHERE c.id = NEW.case_id;
  IF v IS NOT NULL THEN
    RAISE EXCEPTION 'The first rejection of these goods is with %. Approve the rejection or escalate it.', CASE v WHEN 'board' THEN 'the board' ELSE 'the Product Manager' END USING ERRCODE = 'PT409'; END IF;
  RETURN NEW;
END $function$;

CREATE TRIGGER trg_inspections_zz_repeat_before BEFORE INSERT OR UPDATE ON public.inspections
  FOR EACH ROW WHEN (NEW.review_state IS NULL AND NEW.lot_number IS NOT NULL) EXECUTE FUNCTION public.fn_lot_repeat_before();
CREATE TRIGGER trg_inspections_zz_repeat_after AFTER INSERT OR UPDATE ON public.inspections
  FOR EACH ROW WHEN (NEW.lot_number IS NOT NULL) EXECUTE FUNCTION public.fn_lot_repeat_after();
CREATE TRIGGER trg_rr_cases_repeat_close AFTER INSERT ON public.rr_cases FOR EACH ROW EXECUTE FUNCTION public.fn_lot_repeat_close();
CREATE TRIGGER trg_rr_events_repeat_final BEFORE INSERT ON public.rr_events FOR EACH ROW WHEN (NEW.event = 'rr_exception') EXECUTE FUNCTION public.fn_lot_repeat_final();

-- an earlier inspection with this lot number that was rejected and then allowed (exception, or by the board): the newest one, or NULL
CREATE FUNCTION public.fn_lot_allowed(p_inspection_id text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT jsonb_build_object('id', e.id, 'date', e.date, 'total', e.avg_total_defect, 'same_trace', public.fn_lot_traces(e.trace_codes, e.trace_code) && public.fn_lot_traces(n.trace_codes, n.trace_code),
           'part', CASE WHEN e.status = 'Special Accept' THEN 'board' WHEN o.outcome = 'pm_exception' THEN 'decide' ELSE 'review' END,
           'case_id', o.id, 'by', CASE WHEN l.actor_id IS NOT NULL THEN public.fn_rr_name(l.actor_id) END, 'at', l.created_at, 'note', l.note)
    FROM public.inspections n
    JOIN public.inspections e ON e.product_id = n.product_id AND e.packhouse_id = n.packhouse_id AND e.season_id = n.season_id AND e.id <> n.id AND e.created_at < n.created_at
     AND public.fn_lot_key(e.lot_number) = public.fn_lot_key(n.lot_number) AND (e.review_state = 'exception' OR e.status = 'Special Accept')
    LEFT JOIN LATERAL (SELECT c.id, c.outcome FROM public.rr_cases c WHERE c.inspection_id = e.id AND c.applies ORDER BY c.round DESC LIMIT 1) o ON true
    LEFT JOIN LATERAL (SELECT x.actor_id, x.created_at, x.note FROM public.inspection_decision_log x WHERE x.inspection_id = e.id AND x.event IN ('qc_exception','board_special_accept') ORDER BY x.seq DESC LIMIT 1) l ON true
   WHERE n.id = p_inspection_id AND n.product_id <> 'grapes'
   ORDER BY e.date DESC, e.created_at DESC LIMIT 1
$function$;

-- the review page: both inspections side by side
CREATE FUNCTION public.rr_repeat(p_case_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE c public.rr_cases%ROWTYPE; r public.lot_repeats; e public.inspections%ROWTYPE; n public.inspections%ROWTYPE; o public.rr_cases%ROWTYPE; l record; v_see boolean; v_next text; v_ok jsonb;
BEGIN
  SELECT * INTO c FROM public.rr_cases WHERE id = p_case_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF NOT public.fn_rr_can_see(c.id) THEN RAISE EXCEPTION 'You cannot open this lot' USING ERRCODE = '42501'; END IF;
  SELECT inspection_id INTO v_next FROM public.lot_repeats WHERE earlier_id = c.inspection_id AND answer = 'same' AND inspection_id IS NOT NULL;
  SELECT * INTO r FROM public.lot_repeats WHERE inspection_id = c.inspection_id;
  IF r.id IS NULL THEN   -- nothing was asked: maybe the lot number was allowed by exception before
    v_ok := public.fn_lot_allowed(c.inspection_id);
    IF v_ok->>'case_id' IS NOT NULL AND public.fn_rr_can_see((v_ok->>'case_id')::uuid) IS NOT TRUE THEN v_ok := v_ok - 'note' - 'case_id'; END IF;
    RETURN CASE WHEN v_next IS NOT NULL OR v_ok IS NOT NULL THEN jsonb_strip_nulls(jsonb_build_object('next_id', v_next, 'allowed', v_ok)) END; END IF;
  SELECT * INTO e FROM public.inspections WHERE id = r.earlier_id; SELECT * INTO n FROM public.inspections WHERE id = c.inspection_id;
  SELECT * INTO o FROM public.rr_cases WHERE inspection_id = e.id AND applies ORDER BY round DESC LIMIT 1;
  v_see := r.answer = 'same' OR (o.id IS NOT NULL AND public.fn_rr_can_see(o.id));   -- the same goods: whoever reviews them may read the first rejection
  SELECT x.actor_id, x.created_at, x.note, x.meta, x.reason_key INTO l FROM public.inspection_decision_log x WHERE x.inspection_id = e.id AND x.event = 'rejected' ORDER BY x.seq DESC LIMIT 1;
  RETURN jsonb_build_object('next_id', v_next, 'answer', r.answer, 'reason_key', r.reason_key, 'note', r.note, 'same_trace', r.same_trace, 'held', r.held, 'final_by', r.final_by,
    'inspector_decision', r.inspector_decision, 'by', public.fn_rr_name(r.created_by), 'at', r.created_at,
    'now', jsonb_build_object('id', n.id, 'date', n.date, 'total', n.avg_total_defect, 'traces', to_jsonb(public.fn_lot_traces(n.trace_codes, n.trace_code))),
    'first', jsonb_build_object('id', e.id, 'date', e.date, 'total', e.avg_total_defect, 'traces', to_jsonb(public.fn_lot_traces(e.trace_codes, e.trace_code)),
      'case_id', CASE WHEN o.id IS NOT NULL AND public.fn_rr_can_see(o.id) THEN o.id END, 'outcome', o.outcome, 'closed_by', CASE WHEN o.closed_by IS NOT NULL THEN public.fn_rr_name(o.closed_by) END, 'closed_at', o.closed_at,
      'by', CASE WHEN l.actor_id IS NOT NULL THEN public.fn_rr_name(l.actor_id) END, 'at', l.created_at, 'reason_en', coalesce(l.meta->>'reason_en', l.reason_key), 'reason_ar', l.meta->>'reason_ar', 'note', CASE WHEN v_see THEN l.note END,
      'files', CASE WHEN v_see THEN (SELECT x.files FROM public.inspection_decision_log x WHERE x.inspection_id = e.id AND x.event = 'evidence_added' ORDER BY x.seq DESC LIMIT 1) END));
END $function$;

-- every inspection with this lot number, and how they connect
CREATE FUNCTION public.lot_history(p_inspection_id text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
DECLARE i public.inspections%ROWTYPE;
BEGIN
  SELECT * INTO i FROM public.inspections WHERE id = p_inspection_id;
  IF NOT FOUND OR i.product_id = 'grapes' OR public.fn_lot_key(i.lot_number) IS NULL THEN RETURN NULL; END IF;
  IF public.rf_my_role() IS NULL OR (public.has_packhouse_access(i.packhouse_id) IS NOT TRUE
     AND NOT EXISTS (SELECT 1 FROM public.rr_cases c WHERE c.inspection_id = i.id AND public.fn_rr_can_see(c.id))) THEN RETURN NULL; END IF;
  RETURN (SELECT jsonb_agg(to_jsonb(q) ORDER BY q.date, q.created_at) FROM (
    SELECT x.id, x.date, x.created_at, x.avg_total_defect AS total, x.status, x.review_state, x.container_number AS container, public.fn_lot_traces(x.trace_codes, x.trace_code) AS traces,
           coalesce(r.answer, CASE WHEN x.reinspection_of IS NOT NULL THEN 'same' END) AS answer, coalesce(r.earlier_id, x.reinspection_of) AS earlier_id,
           coalesce(r.reason_key, x.reinspection_reason) AS reason_key, coalesce(r.note, x.reinspection_note) AS note,
           coalesce((SELECT n.inspection_id FROM public.lot_repeats n WHERE n.earlier_id = x.id AND n.answer = 'same' AND n.inspection_id IS NOT NULL),
                    (SELECT n.id FROM public.inspections n WHERE n.reinspection_of = x.id)) AS replaced_by
      FROM public.inspections x LEFT JOIN public.lot_repeats r ON r.inspection_id = x.id
     WHERE x.product_id = i.product_id AND x.packhouse_id = i.packhouse_id AND x.season_id = i.season_id AND public.fn_lot_key(x.lot_number) = public.fn_lot_key(i.lot_number)
     ORDER BY x.date DESC, x.created_at DESC LIMIT 60) q);
END $function$;

-- emails (service role only): the first rejection for a case, and the "different goods, same traceability code" notice
CREATE FUNCTION public.rr_email_repeat(p_event_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT coalesce((SELECT jsonb_build_object('first_id', e.id, 'date', e.date, 'total', e.avg_total_defect, 'new_total', n.avg_total_defect, 'held', r.held, 'final_by', r.final_by, 'reason_key', r.reason_key, 'note', r.note,
           'step', c.current_step, 'reason_en', l.meta->>'reason_en', 'first_note', l.note)
    FROM public.rr_events v JOIN public.rr_cases c ON c.id = v.case_id
    JOIN public.lot_repeats r ON r.inspection_id = c.inspection_id AND r.answer = 'same'
    JOIN public.inspections e ON e.id = r.earlier_id JOIN public.inspections n ON n.id = r.inspection_id
    LEFT JOIN LATERAL (SELECT x.meta, x.note FROM public.inspection_decision_log x WHERE x.inspection_id = e.id AND x.event = 'rejected' ORDER BY x.seq DESC LIMIT 1) l ON true
   WHERE v.id = p_event_id),
   (SELECT jsonb_build_object('allowed', public.fn_lot_allowed(c.inspection_id) - 'case_id') FROM public.rr_events v JOIN public.rr_cases c ON c.id = v.case_id
     WHERE v.id = p_event_id AND NOT EXISTS (SELECT 1 FROM public.lot_repeats r WHERE r.inspection_id = c.inspection_id) AND public.fn_lot_allowed(c.inspection_id) IS NOT NULL))
$function$;
CREATE FUNCTION public.lot_repeat_email_context(p_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT jsonb_build_object('is_dummy', r.season_id = 'e07c8879-dd77-413b-8d11-f6065fafc070' OR r.packhouse_id = 'Test_Packhouse', 'live', public.fn_rr_mode() = 'live', 'already_sent', r.emailed IS NOT NULL,
    'inspection_id', n.id, 'lot_number', n.lot_number, 'container_number', n.container_number, 'date', n.date, 'total', n.avg_total_defect, 'status', n.status,
    'first_id', e.id, 'first_date', e.date, 'first_total', e.avg_total_defect, 'note', r.note, 'by', public.fn_rr_name(r.created_by), 'at', r.created_at,
    'traces', to_jsonb(ARRAY(SELECT unnest(public.fn_lot_traces(n.trace_codes, n.trace_code)) INTERSECT SELECT unnest(public.fn_lot_traces(e.trace_codes, e.trace_code)))),
    'product', (SELECT name FROM public.products WHERE id = r.product_id), 'variety', (SELECT name FROM public.varieties WHERE id = n.variety_id),
    'client', coalesce((SELECT name FROM public.sub_clients WHERE id = n.sub_client_id), (SELECT name FROM public.clients WHERE id = n.client_id), n.field_crop_client),
    'packhouse', coalesce((SELECT name FROM public.packhouses WHERE id = r.packhouse_id), r.packhouse_id),
    'recipients', (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', p.user_id, 'name', p.full_name, 'email', p.email, 'via', p.via) ORDER BY p.full_name), '[]')
                     FROM public.fn_rr_resolve('review', r.product_id, r.packhouse_id, ARRAY[r.created_by]) p WHERE nullif(btrim(p.email), '') IS NOT NULL),
    'copies', (SELECT coalesce(jsonb_agg(jsonb_build_object('user_id', p.user_id, 'name', p.full_name, 'email', p.email) ORDER BY p.full_name), '[]')
                     FROM public.fn_rr_named('copy', r.product_id, r.packhouse_id) p WHERE nullif(btrim(p.email), '') IS NOT NULL))
    FROM public.lot_repeats r JOIN public.inspections n ON n.id = r.inspection_id JOIN public.inspections e ON e.id = r.earlier_id WHERE r.id = p_id AND r.answer = 'different'
$function$;
CREATE FUNCTION public.lot_repeat_email_log(p_id uuid, p_meta jsonb) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$ UPDATE public.lot_repeats SET emailed = p_meta || jsonb_build_object('at', now()) WHERE id = p_id $function$;

-- a case that starts with the Product Manager or the board: the first email goes to them
DO $do$
DECLARE d text := pg_get_functiondef('public.rr_email_context(uuid)'::regprocedure); a text := 'WHEN ''rr_opened'' THEN ''review'''; b text := 'WHEN ''rr_opened'' THEN coalesce(e.meta->>''to'', ''review'')';
BEGIN
  IF (length(d) - length(replace(d, a, ''))) / length(a) <> 1 THEN RAISE EXCEPTION 'rr_email_context is not as expected. Nothing was changed.'; END IF;
  EXECUTE replace(d, a, b);
  -- potatoes: a second inspection may follow a rejected one, but only through the question above
  d := pg_get_functiondef('public.fn_pt_reinspection_guard()'::regprocedure); a := 'IF f.status NOT IN (''Accepted'',''Special Accept'') THEN';
  b := 'IF f.status NOT IN (''Accepted'',''Special Accept'') AND NOT EXISTS (SELECT 1 FROM public.lot_repeats r WHERE r.earlier_id = f.id AND r.answer = ''same'' AND (r.inspection_id = NEW.id OR (r.inspection_id IS NULL AND r.created_by = auth.uid()))) THEN';
  IF (length(d) - length(replace(d, a, ''))) / length(a) <> 1 THEN RAISE EXCEPTION 'fn_pt_reinspection_guard is not as expected. Nothing was changed.'; END IF;
  d := replace(d, a, b);
  IF d !~ 'SECURITY DEFINER' THEN d := replace(d, 'LANGUAGE plpgsql', E'LANGUAGE plpgsql\n SECURITY DEFINER'); END IF;
  EXECUTE d;
END $do$;

DO $do$ DECLARE f regprocedure; BEGIN
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('fn_lot_key','fn_lot_traces','fn_lot_rejected','fn_lot_final_by','fn_lot_allowed','lot_repeat_check','lot_repeat_answer',
      'fn_lot_repeat_for','fn_lot_repeat_before','fn_lot_repeat_after','fn_lot_repeat_open','fn_lot_repeat_close','fn_lot_repeat_final','rr_repeat','lot_history','rr_email_repeat','lot_repeat_email_context','lot_repeat_email_log') LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', f); END LOOP; END $do$;
GRANT EXECUTE ON FUNCTION public.lot_repeat_check(text, text, uuid, text, text), public.lot_repeat_answer(text, text, text, text, text), public.rr_repeat(uuid), public.lot_history(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.rr_email_repeat(uuid), public.lot_repeat_email_context(uuid), public.lot_repeat_email_log(uuid, jsonb) TO service_role;

NOTIFY pgrst, 'reload schema';
