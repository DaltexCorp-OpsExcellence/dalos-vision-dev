-- Potatoes, same one-line change as edit_rpcs_own_edit_stamp_20261217 (Citrus, Mango, Pomegranate).
-- No stamp sent (production today) or a wrong device clock (> 10 min off) = now(), as before.
DO $$
DECLARE d text := pg_get_functiondef('public.edit_potatoes_inspection_full(jsonb)'::regprocedure); n text;
BEGIN
  IF md5(d) <> '687f93e5a1f40696278ae1f322914b05' THEN RAISE EXCEPTION 'edit_potatoes_inspection_full changed since it was read'; END IF;
  n := regexp_replace(d, 'last_edited_at(\s*)=(\s*)now\(\)', 'last_edited_at\1=\2COALESCE((SELECT q.t FROM (SELECT NULLIF(v_header->>''last_edited_at'','''')::timestamptz AS t) q WHERE q.t BETWEEN now() - interval ''10 minutes'' AND now() + interval ''10 minutes''), now())');
  IF n = d THEN RAISE EXCEPTION 'text not found'; END IF;
  EXECUTE n;
END $$;
-- Undo: replace the COALESCE(...) expression with now().
