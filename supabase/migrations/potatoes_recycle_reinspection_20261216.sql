-- ============================================================================
-- potatoes_recycle_reinspection_20261216  —  NOT APPLIED (waiting for Tarek; shared DB = prod)
-- Potatoes only.
--  A) Recycled bags: the original sample of a bag is kept in public.pt_bag_recycles (append-only)
--     while sample_rows holds the new sample, so every average / report keeps using the latest one.
--     Written by both potato RPCs from payload.recycled_bags in the same transaction as the save.
--     A bag is identified by sample_rows.extra_fields.bag_key: bags renumber on edit and the edit RPC
--     reuses row ids by sample_number, so neither the number nor the row id follows a bag.
--  B) Second full inspection: inspections.reinspection_of = id of the inspection it repeats.
--     One per inspection (unique), so repeats form a chain 1st -> 2nd -> 3rd. Independent of LOT.
-- Older pages: they send neither key, so nothing changes for them. Other products: no change.
-- Rollback: potatoes_recycle_reinspection_20261216_down.sql
-- ============================================================================
SET LOCAL lock_timeout = '3s';

-- ---------------------------------------------------------------- B) link columns
ALTER TABLE public.inspections
  ADD COLUMN IF NOT EXISTS reinspection_of     text,
  ADD COLUMN IF NOT EXISTS reinspection_reason text,
  ADD COLUMN IF NOT EXISTS reinspection_note   text;
ALTER TABLE public.inspections
  ADD CONSTRAINT inspections_reinspection_of_fkey FOREIGN KEY (reinspection_of)
    REFERENCES public.inspections(id) ON UPDATE CASCADE ON DELETE SET NULL,
  ADD CONSTRAINT inspections_reinspection_not_self CHECK (reinspection_of <> id);
CREATE UNIQUE INDEX inspections_reinspection_once ON public.inspections (reinspection_of) WHERE reinspection_of IS NOT NULL;
COMMENT ON COLUMN public.inspections.reinspection_of IS 'Potatoes: id of the earlier inspection this one repeats. The latest in the chain is the one that counts.';

-- runs only when a link is set; every other insert / update skips it
CREATE OR REPLACE FUNCTION public.fn_pt_reinspection_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $f$
DECLARE f record; v_up text := NEW.reinspection_of; n int := 0;
BEGIN
  IF TG_OP = 'UPDATE' AND pg_trigger_depth() > 1 THEN RETURN NEW; END IF; -- id renamed: the FK is only following it
  SELECT id, product_id, season_id, packhouse_id, status, date INTO f FROM inspections WHERE id = NEW.reinspection_of;
  IF NOT FOUND THEN RAISE EXCEPTION 'REINSPECTION: % was not found', NEW.reinspection_of; END IF;
  IF NEW.product_id IS DISTINCT FROM 'potatoes' OR f.product_id IS DISTINCT FROM 'potatoes' THEN
    RAISE EXCEPTION 'REINSPECTION: only potato inspections can be linked'; END IF;
  IF f.packhouse_id IS DISTINCT FROM NEW.packhouse_id OR f.season_id IS DISTINCT FROM NEW.season_id THEN
    RAISE EXCEPTION 'REINSPECTION: % belongs to another packhouse or season', f.id; END IF;
  IF f.status NOT IN ('Accepted','Special Accept') THEN
    RAISE EXCEPTION 'REINSPECTION: % is not an accepted inspection', f.id; END IF;
  IF f.date > NEW.date THEN
    RAISE EXCEPTION 'REINSPECTION: % is dated after this inspection', f.id; END IF;
  WHILE v_up IS NOT NULL LOOP
    n := n + 1;
    IF v_up = NEW.id OR n > 50 THEN RAISE EXCEPTION 'REINSPECTION: these inspections are already linked the other way round'; END IF;
    SELECT reinspection_of INTO v_up FROM inspections WHERE id = v_up;
  END LOOP;
  RETURN NEW;
END $f$;
REVOKE ALL ON FUNCTION public.fn_pt_reinspection_guard() FROM PUBLIC, anon;
CREATE TRIGGER trg_pt_reinspection_guard BEFORE INSERT OR UPDATE OF reinspection_of ON public.inspections
  FOR EACH ROW WHEN (NEW.reinspection_of IS NOT NULL) EXECUTE FUNCTION public.fn_pt_reinspection_guard();

-- ---------------------------------------------------------------- A) history table
CREATE TABLE public.pt_bag_recycles (
  id               uuid PRIMARY KEY,                       -- made by the form, so a repeated save cannot log twice
  inspection_id    text NOT NULL REFERENCES public.inspections(id) ON UPDATE CASCADE ON DELETE CASCADE,
  bag_key          uuid NOT NULL,                          -- = sample_rows.extra_fields.bag_key
  bag_label        text NOT NULL,                          -- number when saved, e.g. 'B3'
  reason           text NOT NULL CHECK (btrim(reason) <> ''),
  note             text,
  snapshot         jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object' AND pg_column_size(snapshot) < 32768),
  recycled_at      timestamptz NOT NULL DEFAULT now(),     -- when the inspector pressed Recycle
  recycled_by      uuid NOT NULL DEFAULT auth.uid(),       -- no FK: a second FK here would make inspections<->users embeds ambiguous
  recycled_by_name text,
  saved_at         timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.pt_bag_recycles IS 'Potatoes: the original sample (weights, all defects in kg and %, PASS/FAIL) of a bag that was recycled and sampled again. Append-only.';
CREATE INDEX pt_bag_recycles_insp_idx ON public.pt_bag_recycles (inspection_id);
ALTER TABLE public.pt_bag_recycles ENABLE ROW LEVEL SECURITY;
CREATE POLICY pt_bag_recycles_read ON public.pt_bag_recycles FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.inspections i WHERE i.id = pt_bag_recycles.inspection_id));
CREATE POLICY pt_bag_recycles_insert ON public.pt_bag_recycles FOR INSERT TO authenticated
  WITH CHECK (recycled_by = auth.uid() AND EXISTS (
    SELECT 1 FROM public.inspections i
     WHERE i.id = pt_bag_recycles.inspection_id AND i.product_id = 'potatoes' AND has_packhouse_access(i.packhouse_id)));
REVOKE ALL ON public.pt_bag_recycles FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.pt_bag_recycles TO authenticated;
GRANT ALL ON public.pt_bag_recycles TO service_role;

CREATE OR REPLACE FUNCTION public.pt_log_recycled_bags(p_id text, p_rows jsonb) RETURNS int
LANGUAGE plpgsql SET search_path = public, pg_temp AS $f$
DECLARE v_name text; n int := 0;
BEGIN
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) = 0 THEN RETURN 0; END IF;
  SELECT full_name INTO v_name FROM users WHERE id = auth.uid();
  INSERT INTO pt_bag_recycles (id, inspection_id, bag_key, bag_label, reason, note, snapshot, recycled_at, recycled_by, recycled_by_name)
  SELECT (r->>'id')::uuid, p_id, (r->>'bag_key')::uuid, COALESCE(NULLIF(r->>'label',''),'?'), r->>'reason', NULLIF(btrim(r->>'note'),''),
         r->'snapshot', LEAST(COALESCE(NULLIF(r->>'at','')::timestamptz, now()), now()), auth.uid(), v_name
    FROM jsonb_array_elements(p_rows) r
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $f$;
REVOKE ALL ON FUNCTION public.pt_log_recycled_bags(text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.pt_log_recycled_bags(text, jsonb) TO authenticated, service_role;

-- ---------------------------------------------------------------- backup (for the _down file)
CREATE SCHEMA _bak_pt_recycle_20261216;
REVOKE ALL ON SCHEMA _bak_pt_recycle_20261216 FROM PUBLIC, anon, authenticated;
CREATE TABLE _bak_pt_recycle_20261216.defs AS
  SELECT pg_get_functiondef('public.save_potatoes_inspection_full(jsonb)'::regprocedure) AS save_def,
         pg_get_functiondef('public.edit_potatoes_inspection_full(jsonb)'::regprocedure) AS edit_def, now() AS taken_at;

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
  d := pg_get_functiondef('public.save_potatoes_inspection_full(jsonb)'::regprocedure);
  IF md5(d) <> 'af771ebffaa7b7c5b0a243cccd934c92' THEN RAISE EXCEPTION 'save_potatoes_inspection_full drifted (md5 %)', md5(d); END IF;
  d := pg_temp.rep1(d, 'packing_location, harvest_type)', 'packing_location, harvest_type, reinspection_of, reinspection_reason, reinspection_note)', 'save cols');
  d := pg_temp.rep1(d, 'NULLIF(v_header->>''harvest_type'','''');',
    'NULLIF(v_header->>''harvest_type'',''''), NULLIF(v_header->>''reinspection_of'',''''), NULLIF(v_header->>''reinspection_reason'',''''), NULLIF(btrim(v_header->>''reinspection_note''),'''');', 'save vals');
  d := pg_temp.rep1(d, '  PERFORM refresh_inspection_stored_aggregates(v_new_id);',
    '  PERFORM pt_log_recycled_bags(v_new_id, payload->''recycled_bags'');' || E'\n' || '  PERFORM refresh_inspection_stored_aggregates(v_new_id);', 'save log');
  EXECUTE d;
  -- edit never touches the link: it is set on the first save or from the side view
  d := pg_get_functiondef('public.edit_potatoes_inspection_full(jsonb)'::regprocedure);
  IF md5(d) <> 'fa1a92f253e13742609a4a933bb1137f' THEN RAISE EXCEPTION 'edit_potatoes_inspection_full drifted (md5 %)', md5(d); END IF;
  d := pg_temp.rep1(d, '  PERFORM refresh_inspection_stored_aggregates(v_id);',
    '  PERFORM pt_log_recycled_bags(v_id, payload->''recycled_bags'');' || E'\n' || '  PERFORM refresh_inspection_stored_aggregates(v_id);', 'edit log');
  EXECUTE d;
END $$;
NOTIFY pgrst, 'reload schema';
