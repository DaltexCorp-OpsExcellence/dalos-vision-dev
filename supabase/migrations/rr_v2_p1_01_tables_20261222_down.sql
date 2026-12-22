-- Undo of rr_v2_p1_01_tables_20261222. Test stage only: deletes all v2 test cases, tasks, notes and config.
-- Touches rr_ objects only. No CASCADE: if anything else came to depend on them, this stops and changes nothing.
-- Run as one migration (one transaction): any error undoes everything.
SET LOCAL lock_timeout = '3s';
DROP TABLE IF EXISTS public.rr_events, public.rr_tasks, public.rr_cases, public.rr_step_assignments;
DROP FUNCTION IF EXISTS public.fn_rr_cases_guard();
DROP FUNCTION IF EXISTS public.fn_rr_events_append_only();
