-- fc_countries_list_20261224 (Tarek 2026-12-24): Country list for Field crops shipments, edited by the list editor (Salah).
-- One list, product 'other_crops' / list_key 'country', shared by Potatoes and the 7 other Field crops (like Client).
-- Shipments keep saving the country's ENGLISH NAME as text (receiving_country, raw_data Region / Country 2): no code is stored.
-- Separate from System config > Countries (public.countries), which is not touched.
-- Undo: turn the options off; restore the 2 lines from _bak_pt_england_20261224.
CREATE OR REPLACE FUNCTION public._ref_prefix(p_list text)
 RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path TO ''
AS $function$
  SELECT CASE p_list WHEN 'crop' THEN 'CROP' WHEN 'packing_station' THEN 'STN' WHEN 'client' THEN 'CLT' WHEN 'port' THEN 'PORT'
                     WHEN 'farm' THEN 'FARM' WHEN 'transport' THEN 'TRN' WHEN 'packing_type' THEN 'PACK'
                     -- potato-lists A (2026-11-25): keys shared by every product (Potatoes now; Other crops can reuse them)
                     WHEN 'sector' THEN 'SEC' WHEN 'crop_season' THEN 'SEAS' WHEN 'pivot' THEN 'PIV' WHEN 'grade' THEN 'GRD' WHEN 'size' THEN 'SIZE'
                     WHEN 'crop_type' THEN 'CTYP' WHEN 'brand' THEN 'BRND' WHEN 'bag_colour' THEN 'CLR' WHEN 'operation' THEN 'OPR' WHEN 'condition' THEN 'COND'
                     WHEN 'country' THEN 'CTRY' END
$function$;

ALTER TABLE public.ref_options DROP CONSTRAINT ref_options_list_key_chk;
ALTER TABLE public.ref_options ADD CONSTRAINT ref_options_list_key_chk CHECK (list_key = ANY (ARRAY['crop','packing_station','client','port','farm','transport',
  'packing_type','sector','crop_season','pivot','grade','size','crop_type','brand','bag_colour','operation','condition','country']));
-- the English name is what shipments save, so a country can't be without one
ALTER TABLE public.ref_options ADD CONSTRAINT ref_options_country_en_chk CHECK (list_key <> 'country' OR label_en IS NOT NULL);

INSERT INTO public.ref_options (product_id, list_key, code, label_ar, label_en, sort_order) VALUES
  ('other_crops','country','CTRY_RUSSIA','روسيا','Russia',10),
  ('other_crops','country','CTRY_UAE','الإمارات','UAE',20),
  ('other_crops','country','CTRY_SPAIN','إسبانيا','Spain',30),
  ('other_crops','country','CTRY_NETHERLANDS','هولندا','Netherlands',40),
  ('other_crops','country','CTRY_POLAND','بولندا','Poland',50),
  ('other_crops','country','CTRY_SLOVENIA','سلوفينيا','Slovenia',60),
  ('other_crops','country','CTRY_GERMANY','ألمانيا','Germany',70),
  ('other_crops','country','CTRY_MALTA','مالطا','Malta',80),
  ('other_crops','country','CTRY_BELARUS','بيلاروسيا','Belarus',90),
  ('other_crops','country','CTRY_ITALY','إيطاليا','Italy',100),
  ('other_crops','country','CTRY_UK','المملكة المتحدة','UK',110),
  ('other_crops','country','CTRY_KUWAIT','الكويت','Kuwait',120),
  ('other_crops','country','CTRY_QATAR','قطر','Qatar',130);

-- the 2 Potatoes lines that say "england" -> UK (full-row backup first)
CREATE TABLE public._bak_pt_england_20261224 AS
  SELECT * FROM public.shipments_v2 WHERE product_id = 'potatoes' AND deleted_at IS NULL AND lower(btrim(receiving_country)) = 'england';
ALTER TABLE public._bak_pt_england_20261224 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public._bak_pt_england_20261224 FROM anon, authenticated;
DO $$
DECLARE n int;
BEGIN
  UPDATE public.shipments_v2 s
     SET receiving_country = 'UK', raw_data = s.raw_data || jsonb_build_object('Region','UK','Country 2','UK'), updated_at = now()
    FROM public._bak_pt_england_20261224 b WHERE b.id = s.id
     AND lower(s.raw_data->>'Region') = 'england' AND lower(s.raw_data->>'Country 2') = 'england';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2 THEN RAISE EXCEPTION 'expected 2 england lines, got %', n; END IF;
END $$;
NOTIFY pgrst, 'reload schema';
