-- potatoes_data_loggers_20261217 — APPLIED 2026-12-17 (Tarek "Yes, potatoes"; shared DB = prod)
-- the payload carries an array, so an edit from an older page keeps the saved IDs.
SET LOCAL lock_timeout = '3s';
ALTER TABLE public.inspections ADD COLUMN IF NOT EXISTS data_loggers jsonb
  CONSTRAINT inspections_data_loggers_chk CHECK (data_loggers IS NULL OR (jsonb_typeof(data_loggers)='array' AND jsonb_array_length(data_loggers)<=10));
COMMENT ON COLUMN public.inspections.data_loggers IS 'Potatoes: data logger IDs travelling with the lot';
CREATE SCHEMA IF NOT EXISTS _bak_pt_data_loggers;
REVOKE ALL ON SCHEMA _bak_pt_data_loggers FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS _bak_pt_data_loggers.defs AS
  SELECT pg_get_functiondef('public.save_potatoes_inspection_full(jsonb)'::regprocedure) save_def,
         pg_get_functiondef('public.edit_potatoes_inspection_full(jsonb)'::regprocedure) edit_def, now() taken_at;
CREATE OR REPLACE FUNCTION pg_temp.rep1(src text,a text,b text,what text) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE n int := (length(src)-length(replace(src,a,'')))/greatest(length(a),1);
BEGIN IF n<>1 THEN RAISE EXCEPTION 'anchor % found % times',what,n; END IF; RETURN replace(src,a,b); END $f$;
DO $$
DECLARE d text;
BEGIN
  d := pg_get_functiondef('public.save_potatoes_inspection_full(jsonb)'::regprocedure);
  IF md5(d)<>'22ea0fea083508b96603dd9f09b8b872' THEN RAISE EXCEPTION 'save drifted %',md5(d); END IF;
  d := pg_temp.rep1(d,'reinspection_reason, reinspection_note)','reinspection_reason, reinspection_note, data_loggers)','save cols');
  d := pg_temp.rep1(d,'NULLIF(btrim(v_header->>''reinspection_note''),'''');','NULLIF(btrim(v_header->>''reinspection_note''),''''), CASE WHEN jsonb_typeof(v_header->''data_loggers'')=''array'' THEN v_header->''data_loggers'' END;','save vals');
  EXECUTE d;
  d := pg_get_functiondef('public.edit_potatoes_inspection_full(jsonb)'::regprocedure);
  IF md5(d)<>'211f577a9cdb95ac05c4edb95cbc051a' THEN RAISE EXCEPTION 'edit drifted %',md5(d); END IF;
  d := pg_temp.rep1(d,'ELSE harvest_type END, last_edited_by=','ELSE harvest_type END, data_loggers=CASE WHEN jsonb_typeof(v_header->''data_loggers'')=''array'' THEN v_header->''data_loggers'' ELSE data_loggers END, last_edited_by=','edit');
  EXECUTE d;
END $$;
NOTIFY pgrst,'reload schema';
