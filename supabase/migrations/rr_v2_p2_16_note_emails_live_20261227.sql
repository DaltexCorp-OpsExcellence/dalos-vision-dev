-- Rejection Review v2, script 16: turn new-note emails ON for real lots (cases that follow the v2 flow).
-- Notes written before this are not emailed. Off again: the _down file.
CREATE OR REPLACE FUNCTION public.fn_rr_note_emails_live() RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public', 'pg_temp' AS $$ SELECT true $$;
