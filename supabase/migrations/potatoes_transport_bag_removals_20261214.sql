-- ============================================================================
-- potatoes_transport_bag_removals_20261214  —  APPLIED 2026-12-14 (Tarek "Apply"); backup _bak_pt_transport_20261214.defs
-- Potatoes only. Two features:
--  A) Header shipment type, as in the potato Shipments form:
--     inspections.transport_mode ('container'|'vessel'), vessel, truck_no.
--     container_number keeps the shipment reference (container no. or
--     'Vessel / Truck No.'), so CQC / shipment matching is unchanged.
--  B) Bag removal log: public.pt_bag_removals, written by
--     edit_potatoes_inspection_full from payload.removed_bags in the SAME
--     transaction as the edit. A delete trigger cannot be used because the
--     potato edit renumbers bags and deletes by sample_number absence, so a
--     trigger would log the wrong (last) bag.
-- Both RPCs are patched by asserted text replacement against md5-pinned live
-- definitions (fails loudly if either drifted). Other products untouched.
-- Rollback: potatoes_transport_bag_removals_20261214_down.sql
-- ============================================================================

-- ---------------------------------------------------------------- A) columns
ALTER TABLE public.inspections
  ADD COLUMN IF NOT EXISTS transport_mode text,
  ADD COLUMN IF NOT EXISTS vessel         text,
  ADD COLUMN IF NOT EXISTS truck_no       text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'inspections_transport_mode_chk') THEN
    ALTER TABLE public.inspections ADD CONSTRAINT inspections_transport_mode_chk
      CHECK (transport_mode IS NULL OR transport_mode IN ('container','vessel'));
  END IF;
END $$;
COMMENT ON COLUMN public.inspections.transport_mode IS 'Potatoes: container | vessel (NULL = container / not set). Vessel lots store container_number = ''Vessel / Truck No.'' like shipments_v2.';

-- ---------------------------------------------------------------- B) table
CREATE TABLE IF NOT EXISTS public.pt_bag_removals (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id   text NOT NULL REFERENCES public.inspections(id) ON UPDATE CASCADE ON DELETE CASCADE,
  bag_label       text NOT NULL,                 -- label when removed, e.g. 'B3' (bags renumber afterwards)
  sample_row_id   uuid,                          -- the saved row the inspector removed (no FK: the row is gone)
  reason          text NOT NULL CHECK (reason IN ('mistake','duplicate','not_this_lot','wrong_bag','other')),
  note            text,
  snapshot        jsonb NOT NULL DEFAULT '{}'::jsonb,  -- variety, farm, pivot, trace, bag type, size, kg, rots, skin, critical
  removed_by      uuid DEFAULT auth.uid(),
  removed_by_name text,
  removed_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pt_bag_removals_other_needs_note CHECK (reason <> 'other' OR nullif(btrim(note),'') IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS pt_bag_removals_insp_idx ON public.pt_bag_removals (inspection_id);

ALTER TABLE public.pt_bag_removals ENABLE ROW LEVEL SECURITY;
-- read = anyone who can see the inspection (inspections RLS applies inside the subquery)
DROP POLICY IF EXISTS pt_bag_removals_read ON public.pt_bag_removals;
CREATE POLICY pt_bag_removals_read ON public.pt_bag_removals
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.inspections i WHERE i.id = pt_bag_removals.inspection_id));
-- insert = only as yourself, only on a potato inspection you can edit (the edit RPC is SECURITY INVOKER)
DROP POLICY IF EXISTS pt_bag_removals_insert ON public.pt_bag_removals;
CREATE POLICY pt_bag_removals_insert ON public.pt_bag_removals
  FOR INSERT TO authenticated
  WITH CHECK (removed_by = auth.uid() AND EXISTS (
    SELECT 1 FROM public.inspections i
     WHERE i.id = pt_bag_removals.inspection_id AND i.product_id = 'potatoes' AND has_packhouse_access(i.packhouse_id)));
-- append-only: no UPDATE / DELETE for users
REVOKE ALL ON public.pt_bag_removals FROM PUBLIC, anon;
REVOKE UPDATE, DELETE, TRUNCATE ON public.pt_bag_removals FROM authenticated;
GRANT SELECT, INSERT ON public.pt_bag_removals TO authenticated;
GRANT ALL ON public.pt_bag_removals TO service_role;

-- ---------------------------------------------------------------- backup (for the _down file)
CREATE SCHEMA IF NOT EXISTS _bak_pt_transport_20261214;
REVOKE ALL ON SCHEMA _bak_pt_transport_20261214 FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS _bak_pt_transport_20261214.defs AS
  SELECT pg_get_functiondef('public.save_potatoes_inspection_full(jsonb)'::regprocedure) AS save_def,
         pg_get_functiondef('public.edit_potatoes_inspection_full(jsonb)'::regprocedure) AS edit_def,
         now() AS taken_at;

-- ---------------------------------------------------------------- RPC patches
CREATE OR REPLACE FUNCTION pg_temp.rep1(src text, a text, b text, what text) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE n int := (length(src) - length(replace(src, a, ''))) / greatest(length(a),1);
BEGIN
  IF n <> 1 THEN RAISE EXCEPTION 'anchor % found % times (expected 1)', what, n; END IF;
  RETURN replace(src, a, b);
END $f$;

DO $$
DECLARE d text;
BEGIN
  -- save: write the three transport columns on insert
  d := pg_get_functiondef('public.save_potatoes_inspection_full(jsonb)'::regprocedure);
  IF md5(d) <> '0ace46a8d958e93e5e955541677f79fe' THEN RAISE EXCEPTION 'save_potatoes_inspection_full drifted (md5 %)', md5(d); END IF;
  d := pg_temp.rep1(d,
    'created_by, outcome, extra_varieties)',
    'created_by, outcome, extra_varieties, transport_mode, vessel, truck_no)', 'save cols');
  d := pg_temp.rep1(d,
    'NULLIF(v_header->>''outcome'',''''), COALESCE(v_header->''extra_varieties'',''[]''::jsonb);',
    'NULLIF(v_header->>''outcome'',''''), COALESCE(v_header->''extra_varieties'',''[]''::jsonb), NULLIF(v_header->>''transport_mode'',''''), NULLIF(btrim(v_header->>''vessel''),''''), NULLIF(btrim(v_header->>''truck_no''),'''');', 'save vals');
  EXECUTE d;

  -- edit: update transport columns ONLY when the payload carries them (an older page leaves them alone),
  --       and log removed_bags in the same transaction
  d := pg_get_functiondef('public.edit_potatoes_inspection_full(jsonb)'::regprocedure);
  IF md5(d) <> '39f7605b7653ed6ad48f13ce3ed8758b' THEN RAISE EXCEPTION 'edit_potatoes_inspection_full drifted (md5 %)', md5(d); END IF;
  d := pg_temp.rep1(d,
    '  v_touched      uuid[] := ARRAY[]::uuid[];',
    '  v_touched      uuid[] := ARRAY[]::uuid[];' || E'\n' || '  v_rb           jsonb;' || E'\n' || '  v_by_name      text;', 'edit declare');
  d := pg_temp.rep1(d,
    'extra_varieties=COALESCE(v_header->''extra_varieties'',''[]''::jsonb), last_edited_by=',
    'extra_varieties=COALESCE(v_header->''extra_varieties'',''[]''::jsonb), '
    || 'transport_mode=CASE WHEN v_header ? ''transport_mode'' THEN NULLIF(v_header->>''transport_mode'','''') ELSE transport_mode END, '
    || 'vessel=CASE WHEN v_header ? ''transport_mode'' THEN NULLIF(btrim(v_header->>''vessel''),'''') ELSE vessel END, '
    || 'truck_no=CASE WHEN v_header ? ''transport_mode'' THEN NULLIF(btrim(v_header->>''truck_no''),'''') ELSE truck_no END, '
    || 'last_edited_by=', 'edit update');
  d := pg_temp.rep1(d,
    '  DELETE FROM inspection_sticker_checks WHERE inspection_id = v_id;',
    '  IF jsonb_typeof(payload->''removed_bags'') = ''array'' AND jsonb_array_length(payload->''removed_bags'') > 0 THEN' || E'\n'
    || '    SELECT full_name INTO v_by_name FROM users WHERE id = auth.uid();' || E'\n'
    || '    FOR v_rb IN SELECT * FROM jsonb_array_elements(payload->''removed_bags'') LOOP' || E'\n'
    || '      INSERT INTO pt_bag_removals (inspection_id, bag_label, sample_row_id, reason, note, snapshot, removed_by, removed_by_name)' || E'\n'
    || '      VALUES (v_id, COALESCE(NULLIF(v_rb->>''label'',''''),''?''), NULLIF(v_rb->>''sample_row_id'','''')::uuid, v_rb->>''reason'',' || E'\n'
    || '              NULLIF(btrim(v_rb->>''note''),''''), COALESCE(v_rb->''snapshot'',''{}''::jsonb), auth.uid(), v_by_name);' || E'\n'
    || '    END LOOP;' || E'\n'
    || '  END IF;' || E'\n'
    || '  DELETE FROM inspection_sticker_checks WHERE inspection_id = v_id;', 'edit log');
  EXECUTE d;
END $$;

NOTIFY pgrst, 'reload schema';
