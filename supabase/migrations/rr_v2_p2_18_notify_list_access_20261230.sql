-- Rejection Review v2, script 18: people on the Rejection notify list can open the reviews they are emailed about, from the start.
-- Before: the Commercial role could open a review only once it was escalated, so the button in the email did not work for them.
-- Read (and notes while open, as for everyone who can open a case). No right to decide: that still needs a task or Admin.
-- The rest of Commercial still sees nothing before escalation. Taking a person off the list removes the access. Undo: the _down file.

CREATE OR REPLACE FUNCTION public.fn_rr_can_see(p_case_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT coalesce(public.rf_my_role() IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.rr_cases c WHERE c.id = p_case_id
       AND (public.rf_my_role() = 'admin' OR c.opened_by = auth.uid()
         OR EXISTS (SELECT 1 FROM public.rr_tasks t WHERE t.case_id = c.id AND t.user_id = auth.uid())
         OR EXISTS (SELECT 1 FROM public.rr_watchers w WHERE w.case_id = c.id AND w.user_id = auth.uid())
         -- on the notify list for this product and packhouse: the same people the emails go to
         OR EXISTS (SELECT 1 FROM public.rejection_notify_resolve(c.product_id, c.packhouse_id) n WHERE n.user_id = auth.uid())
         -- Commercial (the role, or anyone on the Commercial list) sees nothing before a lot is escalated
         OR (public.has_packhouse_access(c.packhouse_id) AND (c.escalated_at IS NOT NULL
             OR NOT (public.rf_my_role() = 'commercial' OR EXISTS (SELECT 1 FROM public.rr_step_assignments a WHERE a.step = 'notify' AND a.active
                       AND (a.user_id = auth.uid() OR a.role = public.rf_my_role()))))))), false)
$function$;

-- the Rejection Review button: also for people named on the notify list
CREATE OR REPLACE FUNCTION public.rr_is_named() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $function$
  SELECT public.rf_my_role() IS NOT NULL AND (
       EXISTS (SELECT 1 FROM public.rr_tasks t WHERE t.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.rr_watchers w WHERE w.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.rejection_notify_list n WHERE n.kind = 'user' AND n.audience = 'all' AND n.user_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.rr_step_assignments a WHERE a.active
                  AND ((a.kind = 'user' AND a.user_id = auth.uid()) OR (a.kind = 'role' AND a.role = public.rf_my_role()))))
$function$;
