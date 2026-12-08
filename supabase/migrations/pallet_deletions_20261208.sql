-- ============================================================================
-- pallet_deletions_v1  —  APPLIED 2026-12-08 (Tarek "apply"); verified: backfill CT 29/33 GR 229 MN 8/193 PM 9/16, rolled-back Dummy trigger test OK
-- Record every whole-pallet removal so Vision can show "Pallets 7, 9, 11
-- removed (6 samples) · 28 Nov 13:32 · External Packhouse 1".
-- Additive only: new table + trigger. No existing table/function changed.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.pallet_deletions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id   text NOT NULL REFERENCES public.inspections(id) ON UPDATE CASCADE ON DELETE CASCADE,
  pallet_id       uuid,
  pallet_number   text,
  sample_count    int  NOT NULL DEFAULT 0,
  deleted_at      timestamptz NOT NULL DEFAULT now(),
  deleted_by      uuid,
  deleted_by_name text,
  replaced        boolean NOT NULL DEFAULT false,   -- mango edit re-wrote the pallet in the same save → not a real removal
  source          text NOT NULL DEFAULT 'live' CHECK (source IN ('live','backfill'))
);
CREATE INDEX IF NOT EXISTS pallet_deletions_insp_idx ON public.pallet_deletions (inspection_id);

ALTER TABLE public.pallet_deletions ENABLE ROW LEVEL SECURITY;
-- read = anyone who can see the inspection (inspections RLS applies inside the subquery)
DROP POLICY IF EXISTS pallet_deletions_read ON public.pallet_deletions;
CREATE POLICY pallet_deletions_read ON public.pallet_deletions
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.inspections i WHERE i.id = pallet_deletions.inspection_id));
-- no user write policies: rows are written only by the trigger below
REVOKE ALL ON public.pallet_deletions FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.pallet_deletions FROM authenticated;
GRANT SELECT ON public.pallet_deletions TO authenticated;
GRANT ALL ON public.pallet_deletions TO service_role;

-- ------------------------------------------------- BEFORE DELETE on pallets
-- BEFORE so the sample count is taken before the sample_rows cascade runs.
CREATE OR REPLACE FUNCTION public.fn_pallet_record_deletion()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE v_n int; v_name text;
BEGIN
  SELECT count(*) INTO v_n FROM sample_rows WHERE pallet_id = OLD.id;
  SELECT full_name INTO v_name FROM users WHERE id = auth.uid();
  INSERT INTO pallet_deletions (inspection_id, pallet_id, pallet_number, sample_count, deleted_by, deleted_by_name)
  VALUES (OLD.inspection_id, OLD.id, OLD.pallet_number, v_n, auth.uid(), v_name);
  RETURN OLD;
END $$;
REVOKE EXECUTE ON FUNCTION public.fn_pallet_record_deletion() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_pallet_record_deletion ON public.pallets;
CREATE TRIGGER trg_pallet_record_deletion BEFORE DELETE ON public.pallets
  FOR EACH ROW EXECUTE FUNCTION public.fn_pallet_record_deletion();

-- --------------------------- deferred: mango absence-delete = replacement
-- edit_mango_inspection_full deletes pallets missing from the payload and
-- inserts the payload's pallets in the same transaction. At commit, if the
-- same transaction inserted a pallet into that mango inspection, mark it
-- replaced (hidden). Citrus/pom/potatoes/grapes deletes are explicit → shown.
CREATE OR REPLACE FUNCTION public.fn_pallet_deletion_mark_replaced()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM inspections i WHERE i.id = NEW.inspection_id AND i.product_id = 'mango')
     AND EXISTS (SELECT 1 FROM pallets p WHERE p.inspection_id = NEW.inspection_id AND p.created_at = NEW.deleted_at) THEN
    UPDATE pallet_deletions SET replaced = true WHERE id = NEW.id;
  END IF;
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.fn_pallet_deletion_mark_replaced() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_pallet_deletion_mark_replaced ON public.pallet_deletions;
CREATE CONSTRAINT TRIGGER trg_pallet_deletion_mark_replaced
  AFTER INSERT ON public.pallet_deletions DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.source = 'live')
  EXECUTE FUNCTION public.fn_pallet_deletion_mark_replaced();

-- ------------------------------------------------------------- backfill
-- From audit_log live + archive (60-day live window + archive), inspection
-- still exists. Replaced = same-transaction pallet INSERT into the same
-- inspection, for mango (absence-delete) and for CT/PM before the 2026-08-23
-- numbering fix (old absence-delete). Dry run 2026-12-08 (shown/total):
--   CT 29/33 · GR 229/229 · MN 8/193 · PM 9/16
WITH a AS (
  SELECT entity_id, entity_type, action, old_value, new_value, created_at, user_id FROM public.audit_log
   WHERE entity_type IN ('pallets','sample_rows')
  UNION ALL
  SELECT entity_id, entity_type, action, old_value, new_value, created_at, user_id FROM archive.audit_log
   WHERE entity_type IN ('pallets','sample_rows')
), d AS (
  SELECT entity_id, old_value->>'inspection_id' iid, old_value->>'pallet_number' pn, created_at, user_id
    FROM a WHERE entity_type = 'pallets' AND action = 'DELETE'
), sc AS (
  SELECT old_value->>'pallet_id' pid, count(*) n FROM a
   WHERE entity_type = 'sample_rows' AND action = 'DELETE' GROUP BY 1
), ins AS (
  SELECT DISTINCT new_value->>'inspection_id' iid, created_at FROM a
   WHERE entity_type = 'pallets' AND action = 'INSERT'
)
INSERT INTO public.pallet_deletions
  (inspection_id, pallet_id, pallet_number, sample_count, deleted_at, deleted_by, deleted_by_name, replaced, source)
SELECT d.iid, d.entity_id::uuid, d.pn, coalesce(sc.n, 0), d.created_at, d.user_id, u.full_name,
       (EXISTS (SELECT 1 FROM ins WHERE ins.iid = d.iid AND ins.created_at = d.created_at)
        AND (i.product_id = 'mango' OR d.created_at < '2026-08-24')),
       'backfill'
  FROM d
  JOIN public.inspections i ON i.id = d.iid
  LEFT JOIN sc ON sc.pid = d.entity_id
  LEFT JOIN public.users u ON u.id = d.user_id
 WHERE NOT EXISTS (SELECT 1 FROM public.pallet_deletions x WHERE x.pallet_id = d.entity_id::uuid);

NOTIFY pgrst, 'reload schema';

-- VERIFY (separately):
--   SELECT left(inspection_id,2), count(*), count(*) FILTER (WHERE NOT replaced) FROM pallet_deletions GROUP BY 1;
--   SELECT pallet_number, sample_count, deleted_at, deleted_by_name FROM pallet_deletions WHERE inspection_id='CT-2027-0016' ORDER BY 1;  -- expect 7, 9, 11 / 6 samples
-- ROLLBACK:
--   DROP TRIGGER trg_pallet_record_deletion ON pallets; DROP TABLE pallet_deletions;
--   DROP FUNCTION fn_pallet_record_deletion(); DROP FUNCTION fn_pallet_deletion_mark_replaced();
