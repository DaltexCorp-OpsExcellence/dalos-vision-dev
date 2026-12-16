-- ============================================================================
-- potatoes_packing_harvest_20261216  —  APPLIED 2026-12-16 (Tarek "Yes, apply it"; shared DB = prod)
-- Two optional header fields on a potato inspection:
--   packing_location = 'field' (صادر حقلي) | 'packhouse' (صادر محطة)
--   harvest_type     = 'harvester' (هارفستر) | 'labor' (عمالة)
-- NULL for everything else. Both potato RPCs write them; edit touches each one ONLY when the payload
-- carries its key, so an edit from an older page keeps the saved value. Other products: no change.
-- Rollback: potatoes_packing_harvest_20261216_down.sql
-- ============================================================================
SET LOCAL lock_timeout = '3s';
ALTER TABLE public.inspections ADD COLUMN IF NOT EXISTS packing_location text
  CONSTRAINT inspections_packing_location_chk CHECK (packing_location IN ('field','packhouse'));
ALTER TABLE public.inspections ADD COLUMN IF NOT EXISTS harvest_type text
  CONSTRAINT inspections_harvest_type_chk CHECK (harvest_type IN ('harvester','labor'));
COMMENT ON COLUMN public.inspections.packing_location IS 'Potatoes: field (صادر حقلي) | packhouse (صادر محطة)';
COMMENT ON COLUMN public.inspections.harvest_type IS 'Potatoes: harvester (هارفستر) | labor (عمالة)';

CREATE SCHEMA IF NOT EXISTS _bak_pt_packing_harvest_20261216;
REVOKE ALL ON SCHEMA _bak_pt_packing_harvest_20261216 FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS _bak_pt_packing_harvest_20261216.defs AS
  SELECT pg_get_functiondef('public.save_potatoes_inspection_full(jsonb)'::regprocedure) AS save_def,
         pg_get_functiondef('public.edit_potatoes_inspection_full(jsonb)'::regprocedure) AS edit_def, now() AS taken_at;

CREATE OR REPLACE FUNCTION pg_temp.rep1(src text, a text, b text, what text) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE n int := (length(src) - length(replace(src, a, ''))) / greatest(length(a),1);
BEGIN
  IF n <> 1 THEN RAISE EXCEPTION 'anchor % found % times (expected 1)', what, n; END IF;
  RETURN replace(src, a, b);
END $f$;
DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.save_potatoes_inspection_full(jsonb)'::regprocedure);
  IF md5(d) <> '9c3fd30da0baedcc7b9d2d0d10797494' THEN RAISE EXCEPTION 'save_potatoes_inspection_full drifted (md5 %)', md5(d); END IF;
  d := pg_temp.rep1(d, 'vessel, truck_no, pictures)', 'vessel, truck_no, pictures, packing_location, harvest_type)', 'save cols');
  d := pg_temp.rep1(d, 'THEN v_header->''pictures'' END;',
    'THEN v_header->''pictures'' END, NULLIF(v_header->>''packing_location'',''''), NULLIF(v_header->>''harvest_type'','''');', 'save vals');
  EXECUTE d;
  d := pg_get_functiondef('public.edit_potatoes_inspection_full(jsonb)'::regprocedure);
  IF md5(d) <> '75b2d755ab0d8369951af648398f431b' THEN RAISE EXCEPTION 'edit_potatoes_inspection_full drifted (md5 %)', md5(d); END IF;
  d := pg_temp.rep1(d, 'ELSE pictures END, last_edited_by=',
    'ELSE pictures END, packing_location=CASE WHEN v_header ? ''packing_location'' THEN NULLIF(v_header->>''packing_location'','''') ELSE packing_location END, harvest_type=CASE WHEN v_header ? ''harvest_type'' THEN NULLIF(v_header->>''harvest_type'','''') ELSE harvest_type END, last_edited_by=', 'edit update');
  EXECUTE d;
END $$;
NOTIFY pgrst, 'reload schema';
