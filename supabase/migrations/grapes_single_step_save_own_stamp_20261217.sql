-- Applied 2026-12-17. edit_grapes_inspection_full keeps the app's own edit stamp (last_edited_at), so saving again
-- after a lost reply is not taken for another device. Already included in grapes_single_step_save_20261217.sql.
DO $$
DECLARE d text := pg_get_functiondef('public.edit_grapes_inspection_full(jsonb)'::regprocedure); n text;
BEGIN
  n := replace(d, 'last_edited_at = now(), updated_at = now()', 'last_edited_at = COALESCE(NULLIF(v_header->>''last_edited_at'','''')::timestamptz, now()), updated_at = now()');
  IF n = d THEN RAISE EXCEPTION 'text not found'; END IF;
  EXECUTE n;
END $$;
