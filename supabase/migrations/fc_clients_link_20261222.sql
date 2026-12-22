-- fc_clients_link_20261222 (Tarek 2026-12-22)
-- "Rename all to the temp table and connect Shipment's list (Salah's list) to the temp table till we decide.
--  Make sure we don't lose data: it's just a rename of the existing Shipments record to the name from the temp table."
--
-- What it does (no row is deleted, no code changes, no master record or inspection changes):
--  1. field_crop_clients.ref_code  -> ref_options.code (other_crops / client). Every temp name gets one.
--  2. Existing Field crops client options are RENAMED to the temp table's active spelling (label_en, and label_ar
--     when it is a Latin copy; real Arabic labels are kept). Shipments store the CODE, so saved shipments just show the
--     new name. Master links (master_tags) stay as they are; the System config Client/Sub-client records are untouched.
--  3. Temp names with no option yet are ADDED to Salah's list (not linked to a master record yet).
--  4. Two-way sync until the real client model lands:
--       temp card add/rename/turn off/delete  -> Salah's list option
--       Salah adds/renames/turns off          -> temp card row
--     Master renames (config_list_change) are NOT pushed into the temp table (it keeps the chosen spelling).
-- Undo: DROP the 4 triggers + 2 functions, ALTER TABLE field_crop_clients DROP COLUMN ref_code; renamed labels are in
-- audit_log (trg_ref_options_audit) and in _bak_fcc_ref_labels_20261222.

-- 0. backup of every Field crops client option as it is now
CREATE TABLE IF NOT EXISTS public._bak_fcc_ref_labels_20261222 AS
  SELECT id, code, label_ar, label_en, active, sort_order, now() AS backed_up_at
    FROM public.ref_options WHERE product_id = 'other_crops' AND list_key = 'client';
ALTER TABLE public._bak_fcc_ref_labels_20261222 ENABLE ROW LEVEL SECURITY;   -- no policies: service role only
REVOKE ALL ON public._bak_fcc_ref_labels_20261222 FROM anon, authenticated;

-- 1. link column
ALTER TABLE public.field_crop_clients ADD COLUMN IF NOT EXISTS ref_code text REFERENCES public.ref_options(code);
CREATE INDEX IF NOT EXISTS field_crop_clients_ref_code_idx ON public.field_crop_clients (ref_code);

-- helper: is this text a Latin copy (no Arabic letters)?
CREATE OR REPLACE FUNCTION public._fcc_is_latin(p text) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS
$$ SELECT p IS NULL OR p !~ '[\u0600-\u06FF]' $$;

-- helper: a new unused client code from a name
CREATE OR REPLACE FUNCTION public._fcc_new_code(p_name text) RETURNS text LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE v_base text; v_code text; n int := 1;
BEGIN
  v_base := 'CLT_' || pg_catalog.left(pg_catalog.btrim(pg_catalog.regexp_replace(pg_catalog.upper(p_name), '[^A-Z0-9]+', '_', 'g'), '_'), 36);
  IF v_base = 'CLT_' THEN v_base := 'CLT_CLIENT'; END IF;
  v_code := v_base;
  WHILE EXISTS (SELECT 1 FROM public.ref_options r WHERE r.code = v_code) LOOP
    n := n + 1; v_code := v_base || '_' || n;
  END LOOP;
  RETURN v_code;
END $$;

-- 2 + 3. one-time alignment
DO $$
DECLARE t record; v_code text; v_sort int;
BEGIN
  PERFORM pg_catalog.set_config('mc.via_rpc', 'on', true);    -- allow label changes on master-linked options (guard)
  PERFORM pg_catalog.set_config('fcc.sync', 'on', true);

  -- the 8 near-duplicates Tarek reviewed (temp spelling -> existing option)
  CREATE TEMP TABLE _fcc_manual(name text, code text) ON COMMIT DROP;
  INSERT INTO _fcc_manual VALUES
    ('Robert Debono Fresh Fruit & Veg Ltd','CLT_ROBERT_DEBONO'), ('Carrefour - Dubai','CLT_CARREFOUR'),
    ('DE Fruits','CLT_DE_FRUITS'), ('LWM RUS - USD','CLT_LWM'), ('RGS','CLT_RGS'), ('Metro Ru','CLT_METRO'),
    ('Patatas Melendez','CLT_MELENDEZ'), ('Sevillana de patatas','CLT_SEVILLANA');

  -- the merged, turned-off CLT_CARREFOUR_DUBAI ("Carrefour Dubai") would clash with the new live name "Carrefour - Dubai"
  -- (same name after clean-up); give the dead option a distinct English name. Nothing uses it (0 shipments).
  UPDATE public.ref_options SET label_en = 'Carrefour Dubai (merged into Carrefour)' WHERE code = 'CLT_CARREFOUR_DUBAI' AND NOT active;

  -- link: manual first, then same name (English or Latin label), surviving (not merged) options first
  UPDATE public.field_crop_clients f SET ref_code = m.code FROM _fcc_manual m WHERE pg_catalog.lower(pg_catalog.btrim(f.name)) = pg_catalog.lower(m.name);
  UPDATE public.field_crop_clients f SET ref_code = (
      SELECT r.code FROM public.ref_options r
       WHERE r.product_id = 'other_crops' AND r.list_key = 'client'
         AND (public._oc_fold(r.label_en) = public._oc_fold(f.name) OR public._oc_fold(r.label_ar) = public._oc_fold(f.name))
       ORDER BY (EXISTS (SELECT 1 FROM public.master_tags mt WHERE mt.ref_code = r.code AND mt.merged_into IS NOT NULL)), r.active DESC, r.code
       LIMIT 1)
   WHERE f.ref_code IS NULL;

  -- rename linked options to the temp spelling: the active temp row (longest name if several), else any linked row
  FOR t IN
    SELECT DISTINCT ON (f.ref_code) f.ref_code, f.name
      FROM public.field_crop_clients f WHERE f.ref_code IS NOT NULL
     ORDER BY f.ref_code, f.active DESC, pg_catalog.length(f.name) DESC
  LOOP
    -- Tarek 2026-12-22: ARDZHIES LLC (RGS) keeps the long name (the temp table's active "RGS" is the short one)
    CONTINUE WHEN t.ref_code = 'CLT_RGS';
    UPDATE public.ref_options r
       SET label_en = t.name,
           label_ar = CASE WHEN public._fcc_is_latin(r.label_ar) THEN t.name ELSE r.label_ar END
     WHERE r.code = t.ref_code
       AND (r.label_en IS DISTINCT FROM t.name OR (public._fcc_is_latin(r.label_ar) AND r.label_ar IS DISTINCT FROM t.name));
  END LOOP;

  -- add the temp names that have no option yet
  SELECT coalesce(max(sort_order), 0) INTO v_sort FROM public.ref_options WHERE product_id = 'other_crops' AND list_key = 'client';
  FOR t IN SELECT id, name, active FROM public.field_crop_clients WHERE ref_code IS NULL ORDER BY sort_order, name LOOP
    v_code := public._fcc_new_code(t.name); v_sort := v_sort + 10;
    INSERT INTO public.ref_options (product_id, list_key, code, label_ar, label_en, active, sort_order)
    VALUES ('other_crops', 'client', v_code, t.name, t.name, t.active, v_sort);
    UPDATE public.field_crop_clients SET ref_code = v_code WHERE id = t.id;
  END LOOP;

  -- Salah's options with no temp row yet (e.g. ones he adds later are handled by the trigger; today: none expected
  -- except merged/off ones, which are left alone)
END $$;

-- 4a. temp card -> Salah's list
CREATE OR REPLACE FUNCTION public._fcc_to_ref() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_code text; v_sort int; v_mc text := coalesce(pg_catalog.current_setting('mc.via_rpc', true), '');
BEGIN
  IF coalesce(pg_catalog.current_setting('fcc.sync', true), '') = 'on' THEN RETURN coalesce(NEW, OLD); END IF;
  PERFORM pg_catalog.set_config('fcc.sync', 'on', true);
  PERFORM pg_catalog.set_config('mc.via_rpc', 'on', true);
  IF TG_OP = 'INSERT' THEN
    IF NEW.ref_code IS NULL THEN
      SELECT r.code INTO v_code FROM public.ref_options r
       WHERE r.product_id = 'other_crops' AND r.list_key = 'client'
         AND (public._oc_fold(r.label_en) = public._oc_fold(NEW.name) OR public._oc_fold(r.label_ar) = public._oc_fold(NEW.name))
       ORDER BY r.active DESC, r.code LIMIT 1;
      IF v_code IS NULL THEN
        v_code := public._fcc_new_code(NEW.name);
        SELECT coalesce(max(sort_order), 0) + 10 INTO v_sort FROM public.ref_options WHERE product_id = 'other_crops' AND list_key = 'client';
        INSERT INTO public.ref_options (product_id, list_key, code, label_ar, label_en, active, sort_order)
        VALUES ('other_crops', 'client', v_code, NEW.name, NEW.name, NEW.active, v_sort);
      ELSIF NEW.active THEN
        UPDATE public.ref_options SET active = true WHERE code = v_code AND NOT active;
      END IF;
      UPDATE public.field_crop_clients SET ref_code = v_code WHERE id = NEW.id;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.ref_code IS NOT NULL AND NEW.name IS DISTINCT FROM OLD.name AND NEW.active THEN
      UPDATE public.ref_options r SET label_en = NEW.name,
             label_ar = CASE WHEN public._fcc_is_latin(r.label_ar) THEN NEW.name ELSE r.label_ar END
       WHERE r.code = NEW.ref_code;
    END IF;
    IF NEW.ref_code IS NOT NULL AND NEW.active IS DISTINCT FROM OLD.active THEN
      UPDATE public.ref_options r SET active = EXISTS (SELECT 1 FROM public.field_crop_clients f WHERE f.ref_code = r.code AND f.active)
       WHERE r.code = NEW.ref_code;
    END IF;
  ELSE  -- DELETE: never delete an option (shipments use it); turn it off when no on temp row is left
    IF OLD.ref_code IS NOT NULL THEN
      UPDATE public.ref_options r SET active = false
       WHERE r.code = OLD.ref_code AND r.active
         AND NOT EXISTS (SELECT 1 FROM public.field_crop_clients f WHERE f.ref_code = r.code AND f.active AND f.id <> OLD.id);
    END IF;
  END IF;
  PERFORM pg_catalog.set_config('fcc.sync', '', true);
  PERFORM pg_catalog.set_config('mc.via_rpc', v_mc, true);
  RETURN coalesce(NEW, OLD);
END $$;

-- 4b. Salah's list -> temp card (skipped for our own sync and for master-driven renames)
CREATE OR REPLACE FUNCTION public._fcc_from_ref() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_name text := coalesce(NEW.label_en, NEW.label_ar); v_id uuid; v_sort int;
BEGIN
  IF NEW.product_id <> 'other_crops' OR NEW.list_key <> 'client' THEN RETURN NEW; END IF;
  IF coalesce(pg_catalog.current_setting('fcc.sync', true), '') = 'on'
     OR coalesce(pg_catalog.current_setting('mc.via_rpc', true), '') = 'on' THEN RETURN NEW; END IF;
  PERFORM pg_catalog.set_config('fcc.sync', 'on', true);
  IF TG_OP = 'INSERT' THEN
    SELECT f.id INTO v_id FROM public.field_crop_clients f WHERE pg_catalog.lower(pg_catalog.btrim(f.name)) = pg_catalog.lower(pg_catalog.btrim(v_name));
    IF v_id IS NULL THEN
      SELECT coalesce(max(sort_order), 0) + 1 INTO v_sort FROM public.field_crop_clients;
      INSERT INTO public.field_crop_clients (name, active, sort_order, ref_code) VALUES (v_name, NEW.active, v_sort, NEW.code);
    ELSE
      UPDATE public.field_crop_clients SET ref_code = NEW.code WHERE id = v_id AND ref_code IS NULL;
    END IF;
  ELSE
    IF coalesce(NEW.label_en, NEW.label_ar) IS DISTINCT FROM coalesce(OLD.label_en, OLD.label_ar) THEN
      UPDATE public.field_crop_clients f SET name = v_name
       WHERE f.ref_code = NEW.code
         AND pg_catalog.lower(pg_catalog.btrim(f.name)) IN (pg_catalog.lower(pg_catalog.btrim(coalesce(OLD.label_en, ''))), pg_catalog.lower(pg_catalog.btrim(coalesce(OLD.label_ar, ''))))
         AND NOT EXISTS (SELECT 1 FROM public.field_crop_clients g WHERE g.id <> f.id AND pg_catalog.lower(pg_catalog.btrim(g.name)) = pg_catalog.lower(pg_catalog.btrim(v_name)));
    END IF;
    IF NEW.active IS DISTINCT FROM OLD.active THEN
      IF NEW.active THEN   -- turn back on the row that carries the option's name
        UPDATE public.field_crop_clients f SET active = true
         WHERE f.ref_code = NEW.code AND pg_catalog.lower(pg_catalog.btrim(f.name)) = pg_catalog.lower(pg_catalog.btrim(v_name));
      ELSE
        UPDATE public.field_crop_clients SET active = false WHERE ref_code = NEW.code AND active;
      END IF;
    END IF;
  END IF;
  PERFORM pg_catalog.set_config('fcc.sync', '', true);
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_fcc_to_ref ON public.field_crop_clients;
CREATE TRIGGER trg_fcc_to_ref AFTER INSERT OR UPDATE OR DELETE ON public.field_crop_clients
  FOR EACH ROW EXECUTE FUNCTION public._fcc_to_ref();
DROP TRIGGER IF EXISTS trg_fcc_from_ref ON public.ref_options;
CREATE TRIGGER trg_fcc_from_ref AFTER INSERT OR UPDATE ON public.ref_options
  FOR EACH ROW EXECUTE FUNCTION public._fcc_from_ref();

REVOKE ALL ON FUNCTION public._fcc_to_ref(), public._fcc_from_ref(), public._fcc_new_code(text), public._fcc_is_latin(text) FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';
