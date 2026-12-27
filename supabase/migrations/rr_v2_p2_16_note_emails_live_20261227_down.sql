-- Turns new-note emails OFF for real lots. Dummy season and Test Packhouse lots keep them.
CREATE OR REPLACE FUNCTION public.fn_rr_note_emails_live() RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public', 'pg_temp' AS $$ SELECT false $$;
