-- Undo of script 20. Closed cases and history stay. If answers were already saved, their table is kept (closed to everyone).
DROP TRIGGER IF EXISTS trg_inspections_zz_repeat_before ON public.inspections;
DROP TRIGGER IF EXISTS trg_inspections_zz_repeat_after ON public.inspections;
DROP TRIGGER IF EXISTS trg_rr_cases_repeat_close ON public.rr_cases;
DROP TRIGGER IF EXISTS trg_rr_events_repeat_final ON public.rr_events;
DO $do$
DECLARE d text := pg_get_functiondef('public.rr_email_context(uuid)'::regprocedure); f regprocedure;
BEGIN
  EXECUTE replace(d, 'WHEN ''rr_opened'' THEN coalesce(e.meta->>''to'', ''review'')', 'WHEN ''rr_opened'' THEN ''review''');
  d := pg_get_functiondef('public.fn_pt_reinspection_guard()'::regprocedure);
  d := replace(d, ' AND NOT EXISTS (SELECT 1 FROM public.lot_repeats r WHERE r.earlier_id = f.id AND r.answer = ''same'' AND (r.inspection_id = NEW.id OR (r.inspection_id IS NULL AND r.created_by = auth.uid())))', '');
  EXECUTE replace(d, E'\n SECURITY DEFINER', '');
  FOR f IN SELECT p.oid::regprocedure FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN ('fn_lot_rejected','fn_lot_final_by','fn_lot_allowed','lot_repeat_check','lot_repeat_answer',
      'fn_lot_repeat_for','fn_lot_repeat_before','fn_lot_repeat_after','fn_lot_repeat_open','fn_lot_repeat_close','fn_lot_repeat_final','rr_repeat','lot_history','rr_email_repeat','lot_repeat_email_context','lot_repeat_email_log','fn_lot_traces','fn_lot_key') LOOP
    EXECUTE format('DROP FUNCTION %s', f); END LOOP;
  IF EXISTS (SELECT 1 FROM public.lot_repeats) THEN
    REVOKE ALL ON public.lot_repeats FROM authenticated; DROP POLICY lot_repeats_read ON public.lot_repeats;
  ELSE DROP TABLE public.lot_repeats; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.rr_cases WHERE outcome = 'replaced') THEN
    ALTER TABLE public.rr_cases  DROP CONSTRAINT rr_cases_outcome_check;
    ALTER TABLE public.rr_cases  ADD  CONSTRAINT rr_cases_outcome_check CHECK (outcome IN ('approved','exception','pm_exception','pm_rejected','board_exception','board_rejected'));
    ALTER TABLE public.rr_tasks  DROP CONSTRAINT rr_tasks_action_check;
    ALTER TABLE public.rr_tasks  ADD  CONSTRAINT rr_tasks_action_check CHECK (action IN ('approved','exception','escalated','pm_exception','pm_rejected','sent_to_board','board_exception','board_rejected','decided_by_other'));
    ALTER TABLE public.rr_events DROP CONSTRAINT rr_events_event_check;
    ALTER TABLE public.rr_events ADD  CONSTRAINT rr_events_event_check CHECK (event IN ('rr_opened','rr_approved','rr_exception','rr_escalated','rr_decided','rr_sent_to_board','rr_board_decided','rr_reminder','rr_emailed','note'));
  END IF;
END $do$;
NOTIFY pgrst, 'reload schema';
