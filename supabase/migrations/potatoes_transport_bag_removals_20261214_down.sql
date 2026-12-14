-- Rollback for potatoes_transport_bag_removals_20261214.
-- 1) Restore the two RPCs from the backup schema created at apply time
--    (_bak_pt_transport_20261214.save_def / edit_def hold the old definitions).
DO $$
DECLARE s text; e text;
BEGIN
  SELECT save_def, edit_def INTO s, e FROM _bak_pt_transport_20261214.defs LIMIT 1;
  EXECUTE s; EXECUTE e;
END $$;
-- 2) Drop the log table (removal history is lost — export first if any real rows).
DROP TABLE IF EXISTS public.pt_bag_removals;
-- 3) Columns are left in place (harmless, nullable). To remove:
-- ALTER TABLE public.inspections DROP CONSTRAINT IF EXISTS inspections_transport_mode_chk,
--   DROP COLUMN IF EXISTS transport_mode, DROP COLUMN IF EXISTS vessel, DROP COLUMN IF EXISTS truck_no;
NOTIFY pgrst, 'reload schema';
