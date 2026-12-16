-- Rollback of potatoes_pictures_20261216. Restores both RPCs. The bucket is left in place (files are not
-- deleted); the column is dropped, which forgets which picture belongs to which lot.
DO $$ DECLARE r record; BEGIN
  SELECT * INTO STRICT r FROM _bak_pt_pictures_20261216.defs;
  EXECUTE r.save_def; EXECUTE r.edit_def;
END $$;
DROP POLICY IF EXISTS "insp pictures insert own folder" ON storage.objects;
DROP POLICY IF EXISTS "insp pictures read" ON storage.objects;
DROP POLICY IF EXISTS "insp pictures delete unused own" ON storage.objects;
DROP INDEX IF EXISTS public.inspections_pictures_gin;
ALTER TABLE public.inspections DROP CONSTRAINT IF EXISTS inspections_pictures_chk;
ALTER TABLE public.inspections DROP COLUMN IF EXISTS pictures;
NOTIFY pgrst, 'reload schema';
