-- Grapes: whole inspection saved in one transaction (2026-12-17). Additive: 3 new functions, nothing existing changes.
-- Based on the live citrus RPCs; grapes pallet numbers are TYPED, so edit matches pallets by id and supports rename / swap.
CREATE OR REPLACE FUNCTION public._grapes_defect_id(p_key text) RETURNS uuid
LANGUAGE sql STABLE SET search_path TO 'public' AS $$
  SELECT d.id FROM defects d JOIN defect_sections s ON s.id = d.section_id
   WHERE s.product_id = 'grapes' AND d.key = p_key
   ORDER BY s.active DESC, d.active DESC, d.created_at LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.save_grapes_inspection_full(payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE
  v_header jsonb := payload->'inspection';
  v_pallets jsonb := COALESCE(payload->'pallets','[]'::jsonb);
  v_season uuid := NULLIF(v_header->>'season_id','')::uuid;
  v_id text; v_num text; v_pallet jsonb; v_sample jsonb;
  v_pallet_id uuid; v_sample_id uuid; v_expected int := 0;
BEGIN
  IF v_header->>'product_id' IS DISTINCT FROM 'grapes' THEN
    RAISE EXCEPTION 'save_grapes_inspection_full only supports grapes (got %)', v_header->>'product_id';
  END IF;
  -- pallet numbers are typed by the inspector: every pallet needs one, no repeats
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_pallets) p WHERE COALESCE(btrim(p->>'pallet_number'),'') = '') THEN
    RAISE EXCEPTION 'PALLET_NUMBER_MISSING';
  END IF;
  SELECT p->>'pallet_number' INTO v_num FROM jsonb_array_elements(v_pallets) p GROUP BY 1 HAVING count(*) > 1 LIMIT 1;
  IF v_num IS NOT NULL THEN RAISE EXCEPTION 'PALLET_NUMBER_REPEATED:%', v_num; END IF;
  -- a defect value the database cannot file is an error, never dropped silently
  SELECT r->>'defect_key' INTO v_num
    FROM jsonb_array_elements(v_pallets) p, jsonb_array_elements(COALESCE(p->'samples','[]'::jsonb)) s,
         jsonb_array_elements(COALESCE(s->'defect_readings','[]'::jsonb)) r
   WHERE (r->>'value')::numeric > 0 AND _grapes_defect_id(r->>'defect_key') IS NULL LIMIT 1;
  IF v_num IS NOT NULL THEN RAISE EXCEPTION 'DEFECT_UNKNOWN:%', v_num; END IF;

  v_id := generate_inspection_id('grapes', v_season);
  INSERT INTO inspections (id, season_id, packhouse_id, product_id, variety_type, lot_number, container_number, date, decision, status, avg_brix, avg_carton_weight, avg_total_defect, has_critical, trace_codes, additional_farms, extra_labels, sticker_image_url, draft_started_at, submitted_at, completion_minutes, created_by, variety_id, variety2_id, class_id, client_id, sub_client_id, country_id, farm_id, farm2_id, farm3_id, farm4_id, carton_type_id, plot, plot2, plot3, plot4, wax, packing, labelling, trace_code, ggn, ph_code, farm_code, net_weight, importer, importer_address, carton_color, carton_company, carton_company2)
  VALUES (v_id, v_season, v_header->>'packhouse_id', 'grapes', COALESCE(v_header->>'variety_type','single'),
    COALESCE(v_header->>'lot_number',''), NULLIF(v_header->>'container_number',''),
    COALESCE(NULLIF(v_header->>'date','')::date, CURRENT_DATE),
    NULLIF(v_header->>'decision',''), COALESCE(NULLIF(v_header->>'status',''),'Pending'),
    NULLIF(v_header->>'avg_brix','')::numeric, NULLIF(v_header->>'avg_carton_weight','')::numeric,
    NULLIF(v_header->>'avg_total_defect','')::numeric, COALESCE((v_header->>'has_critical')::boolean, false),
    COALESCE(v_header->'trace_codes','[]'::jsonb), COALESCE(v_header->'additional_farms','[]'::jsonb),
    COALESCE(v_header->'extra_labels','[]'::jsonb), NULLIF(v_header->>'sticker_image_url',''),
    NULLIF(v_header->>'draft_started_at','')::timestamptz, NULLIF(v_header->>'submitted_at','')::timestamptz,
    NULLIF(v_header->>'completion_minutes','')::int, NULLIF(v_header->>'created_by','')::uuid,
    NULLIF(v_header->>'variety_id','')::uuid,
    NULLIF(v_header->>'variety2_id','')::uuid,
    NULLIF(v_header->>'class_id','')::uuid,
    NULLIF(v_header->>'client_id','')::uuid,
    NULLIF(v_header->>'sub_client_id','')::uuid,
    NULLIF(v_header->>'country_id','')::uuid,
    NULLIF(v_header->>'farm_id','')::uuid,
    NULLIF(v_header->>'farm2_id','')::uuid,
    NULLIF(v_header->>'farm3_id','')::uuid,
    NULLIF(v_header->>'farm4_id','')::uuid,
    NULLIF(v_header->>'carton_type_id','')::uuid,
    v_header->>'plot',
    v_header->>'plot2',
    v_header->>'plot3',
    v_header->>'plot4',
    v_header->>'wax',
    v_header->>'packing',
    v_header->>'labelling',
    v_header->>'trace_code',
    v_header->>'ggn',
    v_header->>'ph_code',
    v_header->>'farm_code',
    v_header->>'net_weight',
    v_header->>'importer',
    v_header->>'importer_address',
    v_header->>'carton_color',
    v_header->>'carton_company',
    v_header->>'carton_company2');

  FOR v_pallet IN SELECT * FROM jsonb_array_elements(v_pallets) LOOP
    INSERT INTO pallets (inspection_id, pallet_number, container_number, trace_codes, actual_trace_code, carton_company)
    VALUES (v_id, v_pallet->>'pallet_number', NULLIF(v_pallet->>'container_number',''), COALESCE(v_pallet->'trace_codes','[]'::jsonb),
            NULLIF(v_pallet->>'actual_trace_code',''), NULLIF(v_pallet->>'carton_company',''))
    RETURNING id INTO v_pallet_id;
    FOR v_sample IN SELECT * FROM jsonb_array_elements(COALESCE(v_pallet->'samples','[]'::jsonb)) LOOP
      v_expected := v_expected + 1;
      INSERT INTO sample_rows (pallet_id, inspection_id, sample_number, time, size, carton_weight, brix, brix_v2, sample_result, notes, op_date, sample_size,
        extra_fields, sample_variety_id, sample_farm_id, sample_carton_company)
      VALUES (v_pallet_id, v_id, (v_sample->>'sample_number')::int,
        COALESCE(NULLIF(v_sample->>'time','')::time, '00:00'::time),
        NULLIF(v_sample->>'size','')::int, NULLIF(v_sample->>'carton_weight','')::numeric,
        NULLIF(v_sample->>'brix','')::numeric, NULLIF(v_sample->>'brix_v2','')::numeric,
        NULLIF(v_sample->>'sample_result','')::boolean,
        NULLIF(v_sample->>'notes',''), NULLIF(v_sample->>'op_date','')::date,
        NULLIF(v_sample->>'sample_size','')::int, COALESCE(v_sample->'extra_fields','{}'::jsonb),
        NULLIF(v_sample->>'sample_variety_id','')::uuid, NULLIF(v_sample->>'sample_farm_id','')::uuid,
        NULLIF(v_sample->>'sample_carton_company',''))
      RETURNING id INTO v_sample_id;
      INSERT INTO sample_defect_readings (sample_row_id, defect_id, value)
      SELECT v_sample_id, _grapes_defect_id(r->>'defect_key'), (r->>'value')::numeric
        FROM jsonb_array_elements(COALESCE(v_sample->'defect_readings','[]'::jsonb)) r
       WHERE (r->>'value')::numeric > 0;
    END LOOP;
  END LOOP;

  DELETE FROM inspection_sticker_checks WHERE inspection_id = v_id;
  INSERT INTO inspection_sticker_checks (inspection_id, field_key, confirmed)
  SELECT v_id, s->>'field_key', COALESCE((s->>'confirmed')::boolean, false)
    FROM jsonb_array_elements(COALESCE(payload->'sticker_checks','[]'::jsonb)) s;

  DELETE FROM inspection_clearance WHERE inspection_id = v_id;
  INSERT INTO inspection_clearance (inspection_id, item_index, item_label, status)
  SELECT v_id, (c->>'item_index')::int, c->>'item_label', c->>'status'
    FROM jsonb_array_elements(COALESCE(payload->'clearance','[]'::jsonb)) c;

  PERFORM refresh_inspection_stored_aggregates(v_id);
  RETURN jsonb_build_object('id', v_id, 'pallets', jsonb_array_length(v_pallets), 'samples', v_expected);
END;
$function$;

CREATE OR REPLACE FUNCTION public.edit_grapes_inspection_full(payload jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE
  v_header jsonb := payload->'inspection';
  v_pallets jsonb := COALESCE(payload->'pallets','[]'::jsonb);
  v_id text := v_header->>'id';
  v_ver text := NULLIF(v_header->>'loaded_version','');
  v_product text; v_num text; v_other text; v_pallet jsonb; v_sample jsonb;
  v_pid uuid; v_pallet_id uuid; v_sample_id uuid;
  v_ids uuid[] := ARRAY[]::uuid[]; v_del uuid[]; v_nums int[]; v_defs uuid[];
  v_expected int := 0; v_cnt int; i int;
BEGIN
  SELECT product_id INTO v_product FROM inspections WHERE id = v_id;
  IF v_product IS NULL THEN RAISE EXCEPTION 'Inspection % not found', v_id; END IF;
  IF v_product <> 'grapes' THEN RAISE EXCEPTION 'edit_grapes_inspection_full only supports grapes (got %)', v_product; END IF;
  -- pallet numbers are typed by the inspector: every pallet needs one, no repeats
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_pallets) p WHERE COALESCE(btrim(p->>'pallet_number'),'') = '') THEN
    RAISE EXCEPTION 'PALLET_NUMBER_MISSING';
  END IF;
  SELECT p->>'pallet_number' INTO v_num FROM jsonb_array_elements(v_pallets) p GROUP BY 1 HAVING count(*) > 1 LIMIT 1;
  IF v_num IS NOT NULL THEN RAISE EXCEPTION 'PALLET_NUMBER_REPEATED:%', v_num; END IF;
  -- a defect value the database cannot file is an error, never dropped silently
  SELECT r->>'defect_key' INTO v_num
    FROM jsonb_array_elements(v_pallets) p, jsonb_array_elements(COALESCE(p->'samples','[]'::jsonb)) s,
         jsonb_array_elements(COALESCE(s->'defect_readings','[]'::jsonb)) r
   WHERE (r->>'value')::numeric > 0 AND _grapes_defect_id(r->>'defect_key') IS NULL LIMIT 1;
  IF v_num IS NOT NULL THEN RAISE EXCEPTION 'DEFECT_UNKNOWN:%', v_num; END IF;

  -- version check first: nothing below runs when another device saved in between
  UPDATE inspections SET
    variety_id = NULLIF(v_header->>'variety_id','')::uuid,
    variety2_id = NULLIF(v_header->>'variety2_id','')::uuid,
    class_id = NULLIF(v_header->>'class_id','')::uuid,
    client_id = NULLIF(v_header->>'client_id','')::uuid,
    sub_client_id = NULLIF(v_header->>'sub_client_id','')::uuid,
    country_id = NULLIF(v_header->>'country_id','')::uuid,
    farm_id = NULLIF(v_header->>'farm_id','')::uuid,
    farm2_id = NULLIF(v_header->>'farm2_id','')::uuid,
    farm3_id = NULLIF(v_header->>'farm3_id','')::uuid,
    farm4_id = NULLIF(v_header->>'farm4_id','')::uuid,
    carton_type_id = NULLIF(v_header->>'carton_type_id','')::uuid,
    plot = v_header->>'plot',
    plot2 = v_header->>'plot2',
    plot3 = v_header->>'plot3',
    plot4 = v_header->>'plot4',
    wax = v_header->>'wax',
    packing = v_header->>'packing',
    labelling = v_header->>'labelling',
    trace_code = v_header->>'trace_code',
    ggn = v_header->>'ggn',
    ph_code = v_header->>'ph_code',
    farm_code = v_header->>'farm_code',
    net_weight = v_header->>'net_weight',
    importer = v_header->>'importer',
    importer_address = v_header->>'importer_address',
    carton_color = v_header->>'carton_color',
    carton_company = v_header->>'carton_company',
    carton_company2 = v_header->>'carton_company2',
    variety_type = COALESCE(v_header->>'variety_type','single'),
    additional_farms = COALESCE(v_header->'additional_farms','[]'::jsonb),
    lot_number = COALESCE(v_header->>'lot_number', lot_number),
    container_number = NULLIF(v_header->>'container_number',''),
    date = COALESCE(NULLIF(v_header->>'date','')::date, date),
    trace_codes = COALESCE(v_header->'trace_codes','[]'::jsonb),
    extra_labels = COALESCE(v_header->'extra_labels','[]'::jsonb),
    sticker_image_url = COALESCE(NULLIF(v_header->>'sticker_image_url',''), sticker_image_url),
    decision = COALESCE(NULLIF(v_header->>'decision',''), decision),
    status = CASE WHEN COALESCE(v_header->>'decision','') = '' AND decision IS NOT NULL THEN status
                  ELSE COALESCE(NULLIF(v_header->>'status',''), status) END,
    last_edited_by = NULLIF(v_header->>'last_edited_by','')::uuid,
    last_edited_at = COALESCE(NULLIF(v_header->>'last_edited_at','')::timestamptz, now()), updated_at = now()
  WHERE id = v_id AND (v_ver IS NULL OR date_trunc('milliseconds', updated_at) = date_trunc('milliseconds', v_ver::timestamptz));
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt = 0 THEN RAISE EXCEPTION 'CONFLICT: inspection % was modified by another device', v_id; END IF;

  -- only pallets the person removed are deleted, never one that is merely missing from the payload
  SELECT COALESCE(array_agg(x::uuid), ARRAY[]::uuid[]) INTO v_del
    FROM jsonb_array_elements_text(COALESCE(payload->'deleted_pallet_ids','[]'::jsonb)) x;
  DELETE FROM pallets WHERE inspection_id = v_id AND id = ANY(v_del);

  -- pass 1: which saved pallet is each one? by id first
  FOR v_pallet IN SELECT * FROM jsonb_array_elements(v_pallets) LOOP
    v_pid := NULLIF(v_pallet->>'pallet_id','')::uuid; v_pallet_id := NULL;
    IF v_pid IS NOT NULL THEN
      SELECT id, inspection_id INTO v_pallet_id, v_other FROM pallets WHERE id = v_pid;
      IF v_pallet_id IS NOT NULL AND v_other <> v_id THEN
        RAISE EXCEPTION 'PALLET_MOVED:%:%', v_pallet->>'pallet_number', v_other;
      END IF;
    END IF;
    v_ids := array_append(v_ids, v_pallet_id);
  END LOOP;
  -- then by number, never one already matched by id
  FOR i IN 1..COALESCE(array_length(v_ids,1),0) LOOP
    IF v_ids[i] IS NULL THEN
      v_pallet_id := NULL;
      SELECT id INTO v_pallet_id FROM pallets
       WHERE inspection_id = v_id AND pallet_number = v_pallets->(i-1)->>'pallet_number'
         AND NOT EXISTS (SELECT 1 FROM unnest(v_ids) u WHERE u = pallets.id);
      v_ids[i] := v_pallet_id;
    END IF;
  END LOOP;
  -- pass 2: a renamed pallet lets go of its old number when another one takes it (two labels swapped)
  FOR i IN 1..COALESCE(array_length(v_ids,1),0) LOOP
    UPDATE pallets SET pallet_number = '~' || id::text
     WHERE id = v_ids[i] AND pallet_number <> v_pallets->(i-1)->>'pallet_number'
       AND EXISTS (SELECT 1 FROM jsonb_array_elements(v_pallets) p WHERE p->>'pallet_number' = pallets.pallet_number);
  END LOOP;

  FOR i IN 1..COALESCE(array_length(v_ids,1),0) LOOP
    v_pallet := v_pallets->(i-1); v_num := v_pallet->>'pallet_number';
    IF EXISTS (SELECT 1 FROM pallets WHERE inspection_id = v_id AND pallet_number = v_num AND id IS DISTINCT FROM v_ids[i]) THEN
      RAISE EXCEPTION 'PALLET_NUMBER_REPEATED:%', v_num;
    END IF;
    IF v_ids[i] IS NULL THEN
      INSERT INTO pallets (inspection_id, pallet_number, container_number, trace_codes, actual_trace_code, carton_company)
      VALUES (v_id, v_num, NULLIF(v_pallet->>'container_number',''), COALESCE(v_pallet->'trace_codes','[]'::jsonb),
              NULLIF(v_pallet->>'actual_trace_code',''), NULLIF(v_pallet->>'carton_company',''))
      RETURNING id INTO v_pallet_id;
      v_ids[i] := v_pallet_id;
    ELSE
      v_pallet_id := v_ids[i];
      UPDATE pallets SET pallet_number = v_num, container_number = NULLIF(v_pallet->>'container_number',''),
             trace_codes = COALESCE(v_pallet->'trace_codes','[]'::jsonb),
             actual_trace_code = NULLIF(v_pallet->>'actual_trace_code',''), carton_company = NULLIF(v_pallet->>'carton_company','')
       WHERE id = v_pallet_id;
    END IF;

    SELECT COALESCE(array_agg((s->>'sample_number')::int), ARRAY[]::int[]) INTO v_nums
      FROM jsonb_array_elements(COALESCE(v_pallet->'samples','[]'::jsonb)) s;
    DELETE FROM sample_rows WHERE pallet_id = v_pallet_id AND sample_number <> ALL(v_nums);

    FOR v_sample IN SELECT * FROM jsonb_array_elements(COALESCE(v_pallet->'samples','[]'::jsonb)) LOOP
      v_expected := v_expected + 1; v_sample_id := NULL;
      SELECT id INTO v_sample_id FROM sample_rows
       WHERE pallet_id = v_pallet_id AND sample_number = (v_sample->>'sample_number')::int;
      IF v_sample_id IS NULL THEN
        INSERT INTO sample_rows (pallet_id, inspection_id, sample_number, time, size, carton_weight, brix, brix_v2, sample_result, notes, op_date, sample_size,
        extra_fields, sample_variety_id, sample_farm_id, sample_carton_company)
        VALUES (v_pallet_id, v_id, (v_sample->>'sample_number')::int,
        COALESCE(NULLIF(v_sample->>'time','')::time, '00:00'::time),
        NULLIF(v_sample->>'size','')::int, NULLIF(v_sample->>'carton_weight','')::numeric,
        NULLIF(v_sample->>'brix','')::numeric, NULLIF(v_sample->>'brix_v2','')::numeric,
        NULLIF(v_sample->>'sample_result','')::boolean,
        NULLIF(v_sample->>'notes',''), NULLIF(v_sample->>'op_date','')::date,
        NULLIF(v_sample->>'sample_size','')::int, COALESCE(v_sample->'extra_fields','{}'::jsonb),
        NULLIF(v_sample->>'sample_variety_id','')::uuid, NULLIF(v_sample->>'sample_farm_id','')::uuid,
        NULLIF(v_sample->>'sample_carton_company',''))
        RETURNING id INTO v_sample_id;
      ELSE
        UPDATE sample_rows SET (time, size, carton_weight, brix, brix_v2, sample_result, notes, op_date, sample_size,
        extra_fields, sample_variety_id, sample_farm_id, sample_carton_company) = (
        COALESCE(NULLIF(v_sample->>'time','')::time, '00:00'::time),
        NULLIF(v_sample->>'size','')::int, NULLIF(v_sample->>'carton_weight','')::numeric,
        NULLIF(v_sample->>'brix','')::numeric, NULLIF(v_sample->>'brix_v2','')::numeric,
        NULLIF(v_sample->>'sample_result','')::boolean,
        NULLIF(v_sample->>'notes',''), NULLIF(v_sample->>'op_date','')::date,
        NULLIF(v_sample->>'sample_size','')::int, COALESCE(v_sample->'extra_fields','{}'::jsonb),
        NULLIF(v_sample->>'sample_variety_id','')::uuid, NULLIF(v_sample->>'sample_farm_id','')::uuid,
        NULLIF(v_sample->>'sample_carton_company',''))
        WHERE id = v_sample_id;
      END IF;

      SELECT COALESCE(array_agg(_grapes_defect_id(r->>'defect_key')), ARRAY[]::uuid[]) INTO v_defs
        FROM jsonb_array_elements(COALESCE(v_sample->'defect_readings','[]'::jsonb)) r WHERE (r->>'value')::numeric > 0;
      DELETE FROM sample_defect_readings WHERE sample_row_id = v_sample_id AND defect_id <> ALL(v_defs);
      INSERT INTO sample_defect_readings (sample_row_id, defect_id, value)
      SELECT v_sample_id, _grapes_defect_id(r->>'defect_key'), (r->>'value')::numeric
        FROM jsonb_array_elements(COALESCE(v_sample->'defect_readings','[]'::jsonb)) r WHERE (r->>'value')::numeric > 0
      ON CONFLICT (sample_row_id, defect_id) DO UPDATE SET value = EXCLUDED.value
        WHERE sample_defect_readings.value IS DISTINCT FROM EXCLUDED.value;
    END LOOP;
  END LOOP;

  SELECT count(*) INTO v_cnt FROM sample_rows WHERE pallet_id = ANY(v_ids);
  IF v_cnt <> v_expected THEN RAISE EXCEPTION 'Sample count mismatch on edit: expected %, found %', v_expected, v_cnt; END IF;

  DELETE FROM inspection_sticker_checks WHERE inspection_id = v_id;
  INSERT INTO inspection_sticker_checks (inspection_id, field_key, confirmed)
  SELECT v_id, s->>'field_key', COALESCE((s->>'confirmed')::boolean, false)
    FROM jsonb_array_elements(COALESCE(payload->'sticker_checks','[]'::jsonb)) s;

  DELETE FROM inspection_clearance WHERE inspection_id = v_id;
  INSERT INTO inspection_clearance (inspection_id, item_index, item_label, status)
  SELECT v_id, (c->>'item_index')::int, c->>'item_label', c->>'status'
    FROM jsonb_array_elements(COALESCE(payload->'clearance','[]'::jsonb)) c;

  PERFORM refresh_inspection_stored_aggregates(v_id);
  RETURN jsonb_build_object('id', v_id, 'pallets', jsonb_array_length(v_pallets), 'samples', v_expected);
END;
$function$;

REVOKE ALL ON FUNCTION public._grapes_defect_id(text), public.save_grapes_inspection_full(jsonb), public.edit_grapes_inspection_full(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._grapes_defect_id(text), public.save_grapes_inspection_full(jsonb), public.edit_grapes_inspection_full(jsonb) TO authenticated, service_role;
NOTIFY pgrst, 'reload schema';
