-- Rollback of potatoes_recycle_reinspection_20261216.
-- The originals of recycled bags and the links are copied to the backup schema first, then removed.
SET LOCAL lock_timeout = '3s';
CREATE TABLE _bak_pt_recycle_20261216.recycles AS SELECT * FROM public.pt_bag_recycles;
CREATE TABLE _bak_pt_recycle_20261216.links AS
  SELECT id, reinspection_of, reinspection_reason, reinspection_note FROM public.inspections WHERE reinspection_of IS NOT NULL;
DO $$
DECLARE r record;
BEGIN
  SELECT * INTO STRICT r FROM _bak_pt_recycle_20261216.defs;
  EXECUTE r.save_def; EXECUTE r.edit_def;
END $$;
DROP TRIGGER IF EXISTS trg_pt_reinspection_guard ON public.inspections;
DROP FUNCTION IF EXISTS public.fn_pt_reinspection_guard();
DROP FUNCTION IF EXISTS public.pt_log_recycled_bags(text, jsonb);
DROP TABLE public.pt_bag_recycles;
ALTER TABLE public.inspections DROP COLUMN reinspection_of, DROP COLUMN reinspection_reason, DROP COLUMN reinspection_note;
NOTIFY pgrst, 'reload schema';
