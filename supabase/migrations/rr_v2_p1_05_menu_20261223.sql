-- Rejection Review v2, Part 1, script 5: tell the page whether the signed-in person is a reviewer or board member.
-- Why:    the menu showed only while the person had an open task, so it vanished after the last one was decided.
-- Adds:   rr_is_named(), read-only, answers only about the caller. No table, no data and no existing function changes.
-- Undo:   rr_v2_p1_05_menu_20261223_down.sql
CREATE FUNCTION public.rr_is_named() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $f$
  SELECT public.rf_my_role() IS NOT NULL AND (
       EXISTS (SELECT 1 FROM public.rr_tasks t WHERE t.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.rr_step_assignments a WHERE a.active
                  AND ((a.kind = 'user' AND a.user_id = auth.uid()) OR (a.kind = 'role' AND a.role = public.rf_my_role()))))
$f$;
REVOKE ALL ON FUNCTION public.rr_is_named() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rr_is_named() TO authenticated;
NOTIFY pgrst, 'reload schema';
