-- Read-only. Run before and after each rr_v2 script: every row must be identical both times.
-- Covers structure, not data: all public functions, and the columns, constraints, indexes, triggers, views, access rules
-- and grants of every public table and storage.objects. Only rr_ objects are left out.
WITH rel AS (
  SELECT c.oid, c.relname, c.relacl, c.relrowsecurity FROM pg_class c
   WHERE c.relkind IN ('r','p','v','m')
     AND ((c.relnamespace = 'public'::regnamespace AND c.relname !~ '^rr_')
       OR c.oid = to_regclass('storage.objects')))
SELECT 'functions' AS part, count(*) AS items,
       md5(string_agg(md5(pg_get_functiondef(p.oid) || coalesce(p.proacl::text,'')), '' ORDER BY p.oid)) AS fingerprint
  FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind IN ('f','p') AND p.proname !~ '^(fn_)?rr_'
UNION ALL SELECT 'tables + grants', count(*),
       md5(string_agg(relname || relrowsecurity || coalesce(relacl::text,''), '' ORDER BY oid)) FROM rel
UNION ALL SELECT 'columns', count(*),
       md5(string_agg(a.attrelid || a.attname || a.atttypid || a.attnotnull, '' ORDER BY a.attrelid, a.attnum))
  FROM pg_attribute a JOIN rel ON rel.oid = a.attrelid WHERE a.attnum > 0 AND NOT a.attisdropped
UNION ALL SELECT 'constraints', count(*),
       md5(string_agg(k.conname || pg_get_constraintdef(k.oid), '' ORDER BY k.oid))
  FROM pg_constraint k JOIN rel ON rel.oid = k.conrelid
UNION ALL SELECT 'indexes', count(*), md5(string_agg(pg_get_indexdef(x.indexrelid), '' ORDER BY x.indexrelid))
  FROM pg_index x JOIN rel ON rel.oid = x.indrelid
UNION ALL SELECT 'triggers', count(*), md5(string_agg(pg_get_triggerdef(t.oid) || t.tgenabled::text, '' ORDER BY t.oid))
  FROM pg_trigger t JOIN rel ON rel.oid = t.tgrelid WHERE NOT t.tgisinternal
UNION ALL SELECT 'access rules', count(*),
       md5(string_agg(o.polname || o.polcmd::text || o.polroles::text || coalesce(pg_get_expr(o.polqual, o.polrelid),'')
                      || coalesce(pg_get_expr(o.polwithcheck, o.polrelid),''), '' ORDER BY o.oid))
  FROM pg_policy o JOIN rel ON rel.oid = o.polrelid
UNION ALL SELECT 'views', count(*), md5(string_agg(md5(pg_get_viewdef(c.oid)), '' ORDER BY c.oid))
  FROM pg_class c JOIN rel ON rel.oid = c.oid WHERE c.relkind IN ('v','m')
ORDER BY 1;
