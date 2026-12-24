-- Mango edit: match pallets by id first, so changing a pallet's number keeps the pallet and its samples.
-- APPLIED 2026-12-24 (version 20261224001818, as a patch of the live definition; md5 of the result c21d983c4a1737cb8676e2d77e7418aa). Same signature, same rights. Based on the live definition (md5 babea09ec2b8760cf85dc12279eacb2d).
CREATE OR REPLACE FUNCTION public.edit_mango_inspection_full(payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
  v_header       jsonb := payload->'inspection';
  v_pallets      jsonb := COALESCE(payload->'pallets', '[]'::jsonb);
  v_stickers     jsonb := COALESCE(payload->'sticker_checks', '[]'::jsonb);
  v_clearance    jsonb := COALESCE(payload->'clearance', '[]'::jsonb);
  v_id           text  := v_header->>'id';
  v_loaded_ver   text  := v_header->>'loaded_version';
  v_product_id   text;
  v_pallet       jsonb;
  v_sample       jsonb;
  v_reading      jsonb;
  v_pallet_id    uuid;
  v_sample_id    uuid;
  v_defect_id    uuid;
  v_expected_samples int := 0;
  v_rows_updated int;
  v_sticker      jsonb;
  v_clear        jsonb;
  v_ids          uuid[] := ARRAY[]::uuid[];
  i              int;
  v_sample_numbers int[];
  v_defect_ids   uuid[];
  v_cnt          int;
BEGIN
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'edit_mango_inspection_full requires inspection.id';
  END IF;

  SELECT product_id INTO v_product_id FROM inspections WHERE id = v_id;
  IF v_product_id IS NULL THEN
    RAISE EXCEPTION 'Inspection % not found', v_id;
  END IF;
  IF v_product_id IS DISTINCT FROM 'mango' THEN
    RAISE EXCEPTION 'edit_mango_inspection_full only supports mango (got %)', v_product_id;
  END IF;

  UPDATE inspections SET
    variety_id       = NULLIF(v_header->>'variety_id','')::uuid,
    variety2_id      = NULLIF(v_header->>'variety2_id','')::uuid,
    variety_type     = COALESCE(v_header->>'variety_type','single'),
    class_id         = NULLIF(v_header->>'class_id','')::uuid,
    client_id        = NULLIF(v_header->>'client_id','')::uuid,
    sub_client_id    = NULLIF(v_header->>'sub_client_id','')::uuid,
    country_id       = NULLIF(v_header->>'country_id','')::uuid,
    farm_id          = NULLIF(v_header->>'farm_id','')::uuid,
    plot             = v_header->>'plot',
    farm2_id         = NULLIF(v_header->>'farm2_id','')::uuid,
    plot2            = v_header->>'plot2',
    farm3_id         = NULLIF(v_header->>'farm3_id','')::uuid,
    plot3            = v_header->>'plot3',
    farm4_id         = NULLIF(v_header->>'farm4_id','')::uuid,
    plot4            = v_header->>'plot4',
    additional_farms = COALESCE(v_header->'additional_farms','[]'::jsonb),
    lot_number       = COALESCE(v_header->>'lot_number', lot_number),
    container_number = NULLIF(v_header->>'container_number',''),
    date             = COALESCE(NULLIF(v_header->>'date','')::date, date),
    wax              = v_header->>'wax',
    packing          = v_header->>'packing',
    labelling        = v_header->>'labelling',
    trace_code       = v_header->>'trace_code',
    trace_codes      = COALESCE(v_header->'trace_codes','[]'::jsonb),
    ggn              = v_header->>'ggn',
    ph_code          = v_header->>'ph_code',
    farm_code        = v_header->>'farm_code',
    net_weight       = v_header->>'net_weight',
    importer         = v_header->>'importer',
    importer_address = v_header->>'importer_address',
    carton_type_id   = NULLIF(v_header->>'carton_type_id','')::uuid,
    carton_color     = v_header->>'carton_color',
    carton_company   = v_header->>'carton_company',
    carton_company2  = v_header->>'carton_company2',
    extra_labels     = COALESCE(v_header->'extra_labels','[]'::jsonb),
    decision         = CASE WHEN COALESCE(v_header->>'decision','')<>'' THEN v_header->>'decision' ELSE decision END,
    status           = COALESCE(NULLIF(v_header->>'status',''), status),
    last_edited_by   = NULLIF(v_header->>'last_edited_by','')::uuid,
    last_edited_at   = COALESCE((SELECT q.t FROM (SELECT NULLIF(v_header->>'last_edited_at','')::timestamptz AS t) q WHERE q.t BETWEEN now() - interval '10 minutes' AND now() + interval '10 minutes'), now()),
    updated_at       = now()
  WHERE id = v_id
    AND (v_loaded_ver IS NULL OR v_loaded_ver = '' OR date_trunc('milliseconds', updated_at) = date_trunc('milliseconds', v_loaded_ver::timestamptz));

  GET DIAGNOSTICS v_rows_updated = ROW_COUNT;
  IF v_rows_updated = 0 THEN
    RAISE EXCEPTION 'CONFLICT: inspection % was modified by another device', v_id
      USING ERRCODE = 'P0001';
  END IF;

  -- which saved pallet is each one? by its id first, then by number (never one already matched by id)
  FOR v_pallet IN SELECT * FROM jsonb_array_elements(v_pallets) LOOP
    v_pallet_id := NULL;
    SELECT id INTO v_pallet_id FROM pallets
     WHERE inspection_id = v_id AND id = NULLIF(v_pallet->>'pallet_id','')::uuid;
    v_ids := array_append(v_ids, v_pallet_id);
  END LOOP;
  FOR i IN 1..COALESCE(array_length(v_ids,1),0) LOOP
    IF v_ids[i] IS NULL THEN
      v_pallet_id := NULL;
      SELECT id INTO v_pallet_id FROM pallets
       WHERE inspection_id = v_id AND pallet_number = v_pallets->(i-1)->>'pallet_number'
         AND NOT EXISTS (SELECT 1 FROM unnest(v_ids) u WHERE u = pallets.id);
      v_ids[i] := v_pallet_id;
    END IF;
  END LOOP;

  -- as before: a saved pallet that is not in the form any more is removed
  DELETE FROM pallets
   WHERE inspection_id = v_id
     AND NOT EXISTS (SELECT 1 FROM unnest(v_ids) u WHERE u = pallets.id);

  -- a renumbered pallet lets go of its old number when another one takes it (two numbers swapped)
  FOR i IN 1..COALESCE(array_length(v_ids,1),0) LOOP
    UPDATE pallets SET pallet_number = '~' || id::text
     WHERE id = v_ids[i] AND pallet_number <> v_pallets->(i-1)->>'pallet_number'
       AND EXISTS (SELECT 1 FROM jsonb_array_elements(v_pallets) p WHERE p->>'pallet_number' = pallets.pallet_number);
  END LOOP;

  FOR i IN 1..COALESCE(array_length(v_ids,1),0)
  LOOP
    v_pallet := v_pallets->(i-1);
    SELECT count(*) INTO v_cnt FROM jsonb_array_elements(v_pallets) pp
      WHERE pp->>'pallet_number' = v_pallet->>'pallet_number';
    IF v_cnt > 1 THEN
      RAISE EXCEPTION 'Duplicate pallet_number % in payload — aborting to avoid mis-match', v_pallet->>'pallet_number';
    END IF;

    v_pallet_id := v_ids[i];

    IF v_pallet_id IS NULL THEN
      INSERT INTO pallets (inspection_id, pallet_number, container_number, trace_codes, actual_trace_code, carton_company)
      VALUES (
        v_id, v_pallet->>'pallet_number', NULLIF(v_pallet->>'container_number',''),
        COALESCE(v_pallet->'trace_codes','[]'::jsonb), NULLIF(v_pallet->>'actual_trace_code',''),
        NULLIF(v_pallet->>'carton_company','')
      )
      RETURNING id INTO v_pallet_id;
    ELSE
      UPDATE pallets SET
        pallet_number    = v_pallet->>'pallet_number',
        container_number = NULLIF(v_pallet->>'container_number',''),
        trace_codes      = COALESCE(v_pallet->'trace_codes','[]'::jsonb),
        actual_trace_code= NULLIF(v_pallet->>'actual_trace_code',''),
        carton_company   = NULLIF(v_pallet->>'carton_company','')
      WHERE id = v_pallet_id;
    END IF;

    SELECT COALESCE(array_agg((s->>'sample_number')::int), ARRAY[]::int[]) INTO v_sample_numbers
    FROM jsonb_array_elements(COALESCE(v_pallet->'samples','[]'::jsonb)) s;

    DELETE FROM sample_rows
     WHERE pallet_id = v_pallet_id
       AND sample_number <> ALL(v_sample_numbers);

    FOR v_sample IN SELECT * FROM jsonb_array_elements(COALESCE(v_pallet->'samples','[]'::jsonb))
    LOOP
      v_expected_samples := v_expected_samples + 1;

      SELECT id INTO v_sample_id FROM sample_rows
        WHERE pallet_id = v_pallet_id AND sample_number = (v_sample->>'sample_number')::int;

      IF v_sample_id IS NULL THEN
        INSERT INTO sample_rows (
          pallet_id, inspection_id, sample_number, time, size, carton_weight,
          brix, brix_v2, sample_result, notes, op_date, sample_size,
          extra_fields, sample_variety_id, sample_farm_id, sample_carton_company
        )
        VALUES (
          v_pallet_id, v_id, (v_sample->>'sample_number')::int,
          COALESCE(NULLIF(v_sample->>'time','')::time, '00:00'::time),
          NULLIF(v_sample->>'size','')::int, NULLIF(v_sample->>'carton_weight','')::numeric,
          NULLIF(v_sample->>'brix','')::numeric, NULLIF(v_sample->>'brix_v2','')::numeric,
          CASE WHEN v_sample->>'sample_result'='true' THEN true WHEN v_sample->>'sample_result'='false' THEN false ELSE NULL END,
          NULLIF(v_sample->>'notes',''), NULLIF(v_sample->>'op_date','')::date,
          NULLIF(v_sample->>'sample_size','')::int, COALESCE(v_sample->'extra_fields','{}'::jsonb),
          NULLIF(v_sample->>'sample_variety_id','')::uuid, NULLIF(v_sample->>'sample_farm_id','')::uuid,
          NULLIF(v_sample->>'sample_carton_company','')
        )
        RETURNING id INTO v_sample_id;
      ELSE
        UPDATE sample_rows SET
          time                 = COALESCE(NULLIF(v_sample->>'time','')::time, '00:00'::time),
          size                 = NULLIF(v_sample->>'size','')::int,
          carton_weight        = NULLIF(v_sample->>'carton_weight','')::numeric,
          brix                 = NULLIF(v_sample->>'brix','')::numeric,
          brix_v2              = NULLIF(v_sample->>'brix_v2','')::numeric,
          sample_result        = CASE WHEN v_sample->>'sample_result'='true' THEN true WHEN v_sample->>'sample_result'='false' THEN false ELSE NULL END,
          notes                = NULLIF(v_sample->>'notes',''),
          op_date              = NULLIF(v_sample->>'op_date','')::date,
          sample_size          = NULLIF(v_sample->>'sample_size','')::int,
          extra_fields         = COALESCE(v_sample->'extra_fields','{}'::jsonb),
          sample_variety_id    = NULLIF(v_sample->>'sample_variety_id','')::uuid,
          sample_farm_id       = NULLIF(v_sample->>'sample_farm_id','')::uuid,
          sample_carton_company= NULLIF(v_sample->>'sample_carton_company','')
        WHERE id = v_sample_id;
      END IF;

      SELECT COALESCE(array_agg(rid), ARRAY[]::uuid[]) INTO v_defect_ids
      FROM (
        SELECT COALESCE(
                 NULLIF(r->>'defect_id','')::uuid,
                 (SELECT id FROM defects WHERE key = r->>'defect_key' LIMIT 1)
               ) AS rid
        FROM jsonb_array_elements(COALESCE(v_sample->'defect_readings','[]'::jsonb)) r
        WHERE COALESCE((r->>'value')::numeric,0) > 0
      ) q
      WHERE rid IS NOT NULL;

      DELETE FROM sample_defect_readings
       WHERE sample_row_id = v_sample_id
         AND defect_id <> ALL(v_defect_ids);

      FOR v_reading IN SELECT * FROM jsonb_array_elements(COALESCE(v_sample->'defect_readings','[]'::jsonb))
      LOOP
        v_defect_id := NULLIF(v_reading->>'defect_id','')::uuid;
        IF v_defect_id IS NULL AND (v_reading->>'defect_key') IS NOT NULL THEN
          SELECT id INTO v_defect_id FROM defects WHERE key = v_reading->>'defect_key' LIMIT 1;
        END IF;
        IF v_defect_id IS NOT NULL AND COALESCE((v_reading->>'value')::numeric,0) > 0 THEN
          UPDATE sample_defect_readings SET value = (v_reading->>'value')::numeric
            WHERE sample_row_id = v_sample_id AND defect_id = v_defect_id;
          IF NOT FOUND THEN
            INSERT INTO sample_defect_readings (sample_row_id, defect_id, value)
            VALUES (v_sample_id, v_defect_id, (v_reading->>'value')::numeric);
          END IF;
        END IF;
      END LOOP;
    END LOOP;
  END LOOP;

  SELECT count(*) INTO v_cnt FROM sample_rows WHERE inspection_id = v_id;
  IF v_cnt <> v_expected_samples THEN
    RAISE EXCEPTION 'Sample count mismatch on edit: expected %, found % after reconcile', v_expected_samples, v_cnt;
  END IF;

  DELETE FROM inspection_sticker_checks WHERE inspection_id = v_id;
  FOR v_sticker IN SELECT * FROM jsonb_array_elements(v_stickers)
  LOOP
    INSERT INTO inspection_sticker_checks (inspection_id, field_key, confirmed)
    VALUES (v_id, v_sticker->>'field_key', COALESCE((v_sticker->>'confirmed')::boolean,false));
  END LOOP;

  DELETE FROM inspection_clearance WHERE inspection_id = v_id;
  FOR v_clear IN SELECT * FROM jsonb_array_elements(v_clearance)
  LOOP
    INSERT INTO inspection_clearance (inspection_id, item_index, item_label, status)
    VALUES (v_id, (v_clear->>'item_index')::int, v_clear->>'item_label', COALESCE(v_clear->>'status','Compliant'));
  END LOOP;

  UPDATE inspections SET sticker_image_url = COALESCE(NULLIF(v_header->>'sticker_image_url',''), sticker_image_url) WHERE id = v_id;
  PERFORM refresh_inspection_stored_aggregates(v_id); RETURN jsonb_build_object('id', v_id, 'pallets', jsonb_array_length(v_pallets), 'samples', v_expected_samples);
END;
$function$;

REVOKE ALL ON FUNCTION public.edit_mango_inspection_full(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.edit_mango_inspection_full(jsonb) TO authenticated, service_role;
