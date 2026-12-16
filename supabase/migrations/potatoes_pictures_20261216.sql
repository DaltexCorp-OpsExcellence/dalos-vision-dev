-- ============================================================================
-- potatoes_pictures_20261216  —  DRAFT, NOT APPLIED (needs Tarek's go-ahead; shared DB = prod)
-- Optional pictures on a potato inspection (form card "Pictures — صور").
--  * private bucket inspection-pictures (images only, 10 MB each)
--  * inspections.pictures jsonb = [{"path","caption"}], NULL for everything else
--  * upload = into your own folder, roles that can inspect; read = your own upload, or any picture of an
--    inspection you can already see; delete = only your own upload that no inspection uses; no overwrite
--  * both potato RPCs write it; edit touches it ONLY when the payload carries "pictures"
-- Other products: no change. Rollback: potatoes_pictures_20261216_down.sql
-- ============================================================================
ALTER TABLE public.inspections ADD COLUMN IF NOT EXISTS pictures jsonb;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='inspections_pictures_chk') THEN
    ALTER TABLE public.inspections ADD CONSTRAINT inspections_pictures_chk
      CHECK (pictures IS NULL OR (CASE WHEN jsonb_typeof(pictures)='array' THEN jsonb_array_length(pictures) <= 20 ELSE false END));
  END IF;
END $$;
COMMENT ON COLUMN public.inspections.pictures IS 'Potatoes: optional pictures [{path,caption}] in private bucket inspection-pictures.';
CREATE INDEX IF NOT EXISTS inspections_pictures_gin ON public.inspections USING gin (pictures jsonb_path_ops);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('inspection-pictures','inspection-pictures',false,10485760,ARRAY['image/jpeg','image/png','image/webp','image/heic','image/heif'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "insp pictures insert own folder" ON storage.objects;
CREATE POLICY "insp pictures insert own folder" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id='inspection-pictures' AND (storage.foldername(name))[1]=(auth.uid())::text
    AND has_role(ARRAY['admin','power_user','qc_manager','ph_manager','qc_supervisor','inspector']));
DROP POLICY IF EXISTS "insp pictures read" ON storage.objects;
CREATE POLICY "insp pictures read" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='inspection-pictures' AND ((storage.foldername(name))[1]=(auth.uid())::text
    OR EXISTS (SELECT 1 FROM public.inspections i WHERE i.pictures @> jsonb_build_array(jsonb_build_object('path',objects.name)))));
DROP POLICY IF EXISTS "insp pictures delete unused own" ON storage.objects;
CREATE POLICY "insp pictures delete unused own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id='inspection-pictures' AND (storage.foldername(name))[1]=(auth.uid())::text
    AND NOT EXISTS (SELECT 1 FROM public.inspections i WHERE i.pictures @> jsonb_build_array(jsonb_build_object('path',objects.name))));

-- backup of the live RPCs for the _down file
CREATE SCHEMA IF NOT EXISTS _bak_pt_pictures_20261216;
REVOKE ALL ON SCHEMA _bak_pt_pictures_20261216 FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS _bak_pt_pictures_20261216.defs AS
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
  IF md5(d) <> 'a81fe59c894728412d0191151a0621a5' THEN RAISE EXCEPTION 'save_potatoes_inspection_full drifted (md5 %)', md5(d); END IF;
  d := pg_temp.rep1(d, 'transport_mode, vessel, truck_no)', 'transport_mode, vessel, truck_no, pictures)', 'save cols');
  d := pg_temp.rep1(d, 'NULLIF(btrim(v_header->>''truck_no''),'''');',
    'NULLIF(btrim(v_header->>''truck_no''),''''), CASE WHEN jsonb_typeof(v_header->''pictures'')=''array'' THEN v_header->''pictures'' END;', 'save vals');
  EXECUTE d;
  d := pg_get_functiondef('public.edit_potatoes_inspection_full(jsonb)'::regprocedure);
  IF md5(d) <> '10ec5731f7ffccdf1fc1ed190a4d19f9' THEN RAISE EXCEPTION 'edit_potatoes_inspection_full drifted (md5 %)', md5(d); END IF;
  d := pg_temp.rep1(d, 'ELSE truck_no END, last_edited_by=',
    'ELSE truck_no END, pictures=CASE WHEN jsonb_typeof(v_header->''pictures'')=''array'' THEN v_header->''pictures'' ELSE pictures END, last_edited_by=', 'edit update');
  EXECUTE d;
END $$;
NOTIFY pgrst, 'reload schema';
