-- ============================================================================
-- pallet_moved_from_20261208  —  DRAFT, NOT APPLIED
-- "Moved from" trail on pallets + plain numbering for moved citrus/pom pallets.
-- Shared Supabase project: applying this is a PROD change (needs Tarek's go).
-- Apply as two named migrations:  A) pallet_moved_from_v1   B) pallet_moved_renumber_v1
-- ============================================================================

-- ---------------------------------------------------------------- A.1 columns
-- Nullable, no FK on moved_from_inspection_id (source may later be renumbered
-- or deleted; the text is a historical record). Old clients ignore them.
ALTER TABLE public.pallets
  ADD COLUMN IF NOT EXISTS moved_from_inspection_id text,
  ADD COLUMN IF NOT EXISTS moved_from_pallet_number text,
  ADD COLUMN IF NOT EXISTS moved_at                 timestamptz,
  ADD COLUMN IF NOT EXISTS moved_by                 uuid,
  ADD COLUMN IF NOT EXISTS moved_by_name            text;

CREATE INDEX IF NOT EXISTS pallets_moved_from_idx
  ON public.pallets (moved_from_inspection_id)
  WHERE moved_from_inspection_id IS NOT NULL;

-- ------------------------------------------------------- A.2 move function
-- Same signature + return type (CREATE OR REPLACE is safe). Still SECURITY
-- INVOKER, so pallets RLS applies exactly as before. Changes:
--   * citrus/pom: moved pallet gets the target's max plain number + 1
--     (was '{target}-{n}', the pre-August scheme)
--   * records where it came from, when, and by whom
--   * moving a pallet into the session it is already in is a no-op
CREATE OR REPLACE FUNCTION public.move_pallet_to_inspection(p_pallet_id uuid, p_target_inspection_id text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path = public
AS $function$
DECLARE
  v_pallet_no      text;
  v_src            text;
  v_target_product text;
  v_new_no         text;
  v_seq            int;
  v_name           text;
BEGIN
  SELECT pallet_number, inspection_id INTO v_pallet_no, v_src FROM pallets WHERE id = p_pallet_id;
  IF v_pallet_no IS NULL THEN
    RAISE EXCEPTION 'Pallet % not found', p_pallet_id;
  END IF;

  IF v_src = p_target_inspection_id THEN
    RETURN;
  END IF;

  SELECT product_id INTO v_target_product FROM inspections WHERE id = p_target_inspection_id;
  IF v_target_product IS NULL THEN
    RAISE EXCEPTION 'Target inspection % not found', p_target_inspection_id;
  END IF;

  v_new_no := v_pallet_no;
  IF v_target_product IN ('citrus','pomegranate') THEN
    SELECT COALESCE(MAX(pallet_number::int), 0) + 1
      INTO v_seq
      FROM pallets
     WHERE inspection_id = p_target_inspection_id
       AND pallet_number ~ '^[0-9]{1,9}$';
    v_new_no := v_seq::text;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pallets
    WHERE inspection_id = p_target_inspection_id
      AND pallet_number = v_new_no
      AND id <> p_pallet_id
  ) THEN
    RAISE EXCEPTION 'Pallet number "%" already exists in target session %', v_new_no, p_target_inspection_id
      USING ERRCODE = '23505';
  END IF;

  SELECT full_name INTO v_name FROM users WHERE id = auth.uid();

  UPDATE pallets
     SET inspection_id            = p_target_inspection_id,
         pallet_number            = v_new_no,
         moved_from_inspection_id = v_src,
         moved_from_pallet_number = v_pallet_no,
         moved_at                 = now(),
         moved_by                 = auth.uid(),
         moved_by_name            = v_name
   WHERE id = p_pallet_id;
  UPDATE sample_rows SET inspection_id = p_target_inspection_id WHERE pallet_id = p_pallet_id;
END;
$function$;

-- grants unchanged (authenticated/service_role); make sure anon never gets it
REVOKE EXECUTE ON FUNCTION public.move_pallet_to_inspection(uuid, text) FROM PUBLIC, anon;
GRANT  EXECUTE ON FUNCTION public.move_pallet_to_inspection(uuid, text) TO authenticated, service_role;

-- ---------------------------------------------------------- A.3 backfill
-- From audit_log (live + archive): the LATEST inspection change per pallet,
-- only if a real user did it (user_id not null — excludes admin/SQL season
-- moves and the 2026-05-06 migration), the source inspection still exists,
-- and the pallet is still in the target. Dry run 2026-12-08: CT 5, PM 5,
-- MN 32, GR 624 pallets.
WITH ev AS (
  SELECT DISTINCT ON (entity_id)
         entity_id, old_value->>'inspection_id' AS src, old_value->>'pallet_number' AS src_no,
         new_value->>'inspection_id' AS tgt, created_at, user_id
    FROM (SELECT entity_id, entity_type, action, old_value, new_value, created_at, user_id FROM public.audit_log
          UNION ALL
          SELECT entity_id, entity_type, action, old_value, new_value, created_at, user_id FROM archive.audit_log) a
   WHERE entity_type = 'pallets' AND action = 'UPDATE'
     AND old_value->>'inspection_id' IS DISTINCT FROM new_value->>'inspection_id'
   ORDER BY entity_id, created_at DESC
)
UPDATE public.pallets p
   SET moved_from_inspection_id = ev.src,
       moved_from_pallet_number = ev.src_no,
       moved_at                 = ev.created_at,
       moved_by                 = ev.user_id,
       moved_by_name            = u.full_name
  FROM ev LEFT JOIN public.users u ON u.id = ev.user_id
 WHERE p.id::text = ev.entity_id
   AND p.inspection_id = ev.tgt
   AND ev.user_id IS NOT NULL
   AND p.moved_from_inspection_id IS NULL
   AND EXISTS (SELECT 1 FROM public.inspections i WHERE i.id = ev.src);

NOTIFY pgrst, 'reload schema';

-- ============================================================================
-- B) pallet_moved_renumber_v1 — rename the 10 old-style '{id}-{n}' pallets to
-- the next free plain numbers in their inspection (creation order). Name only:
-- ids, samples, readings untouched. Dry run 2026-12-08:
--   CT-2026-0005 -1→2, -2→3 · CT-2026-0007 -1→5 · CT-2027-0035 -1→20, -2→21
--   PM-2026-0003 -1→21 · PM-2026-0007 -1..-4→14..17
-- ============================================================================
WITH m AS (
  SELECT p.id,
         ((SELECT COALESCE(MAX(q.pallet_number::int), 0) FROM public.pallets q
            WHERE q.inspection_id = p.inspection_id AND q.pallet_number ~ '^[0-9]{1,9}$')
          + row_number() OVER (PARTITION BY p.inspection_id ORDER BY p.created_at, p.pallet_number))::text AS new_no
    FROM public.pallets p
   WHERE p.pallet_number LIKE p.inspection_id || '-%'
)
UPDATE public.pallets p SET pallet_number = m.new_no FROM m WHERE p.id = m.id;

-- VERIFY (run separately after apply):
--   SELECT count(*) FROM pallets WHERE pallet_number LIKE inspection_id||'-%';            -- expect 0
--   SELECT left(inspection_id,2), count(*) FROM pallets WHERE moved_from_inspection_id IS NOT NULL GROUP BY 1;
--   SELECT pallet_number, moved_from_inspection_id, moved_from_pallet_number FROM pallets WHERE inspection_id='CT-2027-0035' AND moved_from_inspection_id IS NOT NULL;

-- ============================================================================
-- C) pallet_move_refresh_aggregates_v1 — APPLIED 2026-12-08 (Tarek "apply 1 and 2")
-- move_pallet_to_inspection now ends with:
--     PERFORM refresh_inspection_stored_aggregates(v_src);
--     PERFORM refresh_inspection_stored_aggregates(p_target_inspection_id);
-- so stored header aggregates (CRM voyages, citrus export, breeder extract,
-- rejection emails) follow a move. One-off: refresh_inspection_stored_aggregates('CT-2026-0004')
-- (stored 4.12% → 1.68%, now = live). Verified via rolled-back Dummy move (CT-DUMMY-0011 → 0010).
-- Note: the refresh leaves an inspection's stored values unchanged when it has no samples left.
-- ============================================================================
