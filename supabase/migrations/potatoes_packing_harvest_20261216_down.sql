-- Rollback of potatoes_packing_harvest_20261216. Restores both RPCs; dropping the columns forgets the saved values.
DO $$ DECLARE r record; BEGIN
  SELECT * INTO STRICT r FROM _bak_pt_packing_harvest_20261216.defs;
  EXECUTE r.save_def; EXECUTE r.edit_def;
END $$;
ALTER TABLE public.inspections DROP COLUMN IF EXISTS packing_location;
ALTER TABLE public.inspections DROP COLUMN IF EXISTS harvest_type;
NOTIFY pgrst, 'reload schema';
