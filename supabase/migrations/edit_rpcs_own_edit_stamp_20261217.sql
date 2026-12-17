-- Citrus, Mango, Pomegranate edit functions keep the app's own edit stamp (last_edited_at), so the app can tell that an
-- edit whose reply was lost was its own. No stamp sent (production today) or a wrong device clock (> 10 min off) = now(), as before.
DO $$
DECLARE r record; d text; n text;
BEGIN
  FOR r IN SELECT * FROM (VALUES ('citrus','5aab1a27fc22b6e4621fa7ded3151eb6'),('mango','19c86c3874c4c45462253b69a3ad2fd0'),('pomegranate','234092d4230103ff080b333b0fdf4a9d')) v(c,m) LOOP
    d := pg_get_functiondef(('public.edit_'||r.c||'_inspection_full(jsonb)')::regprocedure);
    IF md5(d) <> r.m THEN RAISE EXCEPTION 'edit_%_inspection_full changed since it was read', r.c; END IF;
    n := regexp_replace(d, 'last_edited_at(\s*)=(\s*)now\(\)', 'last_edited_at\1=\2COALESCE((SELECT q.t FROM (SELECT NULLIF(v_header->>''last_edited_at'','''')::timestamptz AS t) q WHERE q.t BETWEEN now() - interval ''10 minutes'' AND now() + interval ''10 minutes''), now())');
    IF n = d THEN RAISE EXCEPTION 'text not found in %', r.c; END IF;
    EXECUTE n;
  END LOOP;
END $$;
-- Undo: the same loop with the COALESCE(...) expression replaced by now().
