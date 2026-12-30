-- Undo of script 18: puts back the two functions exactly as they were live on 2026-12-30.

CREATE OR REPLACE FUNCTION public.fn_rr_can_see(p_case_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT coalesce(public.rf_my_role() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.rr_cases c WHERE c.id = p_case_id
       AND (public.rf_my_role() = 'admin' OR c.opened_by = auth.uid()
         OR EXISTS (SELECT 1 FROM public.rr_tasks t WHERE t.case_id = c.id AND t.user_id = auth.uid())
         OR EXISTS (SELECT 1 FROM public.rr_watchers w WHERE w.case_id = c.id AND w.user_id = auth.uid())
         -- Commercial (the role, or anyone on the Commercial list) sees nothing before a lot is escalated
         OR (public.has_packhouse_access(c.packhouse_id) AND (c.escalated_at IS NOT NULL
             OR NOT (public.rf_my_role() = 'commercial' OR EXISTS (SELECT 1 FROM public.rr_step_assignments a WHERE a.step = 'notify' AND a.active
                       AND (a.user_id = auth.uid() OR a.role = public.rf_my_role()))))))), false)
$function$;

CREATE OR REPLACE FUNCTION public.rr_is_named()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT public.rf_my_role() IS NOT NULL AND (
       EXISTS (SELECT 1 FROM public.rr_tasks t WHERE t.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.rr_watchers w WHERE w.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.rr_step_assignments a WHERE a.active
                  AND ((a.kind = 'user' AND a.user_id = auth.uid()) OR (a.kind = 'role' AND a.role = public.rf_my_role()))))
$function$;
