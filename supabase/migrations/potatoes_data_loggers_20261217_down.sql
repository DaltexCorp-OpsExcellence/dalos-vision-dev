-- Rollback of potatoes_data_loggers_20261217. Dropping the column loses saved IDs.
DO $$ BEGIN
  EXECUTE (SELECT save_def FROM _bak_pt_data_loggers.defs LIMIT 1);
  EXECUTE (SELECT edit_def FROM _bak_pt_data_loggers.defs LIMIT 1);
END $$;
ALTER TABLE public.inspections DROP COLUMN IF EXISTS data_loggers;
NOTIFY pgrst,'reload schema';
