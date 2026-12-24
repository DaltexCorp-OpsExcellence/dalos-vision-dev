-- 2026-12-24 (Tarek): the Other Field crops packing stations (ref_options other_crops/packing_station) no longer follow
-- System config > Packhouses: on/off and names are edited in Shipments > Configurations only. Inspections keep using packhouses.
-- The master_tags rows stay (they also hide these stations from Orchards inspectors, _mc_hidden); they are only marked unlinked.
-- Way back: UPDATE master_tags SET unlinked=false WHERE product_id='other_crops' AND list_key='packing_station';
SET LOCAL lock_timeout='5s';
ALTER TABLE public.master_tags ADD COLUMN unlinked boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.master_tags.unlinked IS 'true: the ref_options value no longer follows the master row (name, on/off) and is edited on its own';
UPDATE public.master_tags SET unlinked=true WHERE product_id='other_crops' AND list_key='packing_station';
DO $m$
DECLARE x record; d text; n int;
BEGIN
  FOR x IN SELECT * FROM (VALUES
    ('_mc_ref_options_guard','WHERE t.ref_code = OLD.code','WHERE t.ref_code = OLD.code AND NOT t.unlinked'),
    ('_mc_master_sync','mt.ref_code = r.code AND mt.merged_into IS NULL','mt.ref_code = r.code AND mt.merged_into IS NULL AND NOT mt.unlinked'),
    ('_mc_master_sync','x.merged_into IS NULL AND x.ref_code = r.code','x.merged_into IS NULL AND NOT x.unlinked AND x.ref_code = r.code'),
    ('_mc_packhouse_sync','x.ref_code, x.active FROM','x.ref_code, x.active, x.unlinked FROM'),
    ('_mc_packhouse_sync','IF t.ref_code IS NOT NULL THEN','IF t.ref_code IS NOT NULL AND NOT t.unlinked THEN'),
    ('config_list_change','mt.ref_code = r.code AND mt.merged_into IS NULL','mt.ref_code = r.code AND mt.merged_into IS NULL AND NOT mt.unlinked'),
    ('config_list_change','IF t.ref_code IS NOT NULL THEN','IF t.ref_code IS NOT NULL AND NOT t.unlinked THEN')) v(fn,a,b) LOOP
    SELECT pg_get_functiondef(p.oid) INTO STRICT d FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=x.fn;
    n := (length(d)-length(replace(d,x.a,'')))/length(x.a);
    IF n<>1 THEN RAISE EXCEPTION 'patch % / % found % times',x.fn,x.a,n; END IF;
    EXECUTE replace(d,x.a,x.b);
  END LOOP;
END $m$;
UPDATE public.ref_options SET active=true WHERE code='STN_ELALAMIA';
NOTIFY pgrst, 'reload schema';
