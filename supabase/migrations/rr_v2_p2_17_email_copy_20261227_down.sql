-- Undo script 17. Removes the copy list and its rows.
DELETE FROM public.rr_step_assignments WHERE step = 'copy';
ALTER TABLE public.rr_step_assignments DROP CONSTRAINT rr_step_assignments_step_check;
ALTER TABLE public.rr_step_assignments ADD CONSTRAINT rr_step_assignments_step_check CHECK (step IN ('review','decide','notify','board'));
DROP FUNCTION public.rr_email_copy(uuid);

NOTIFY pgrst, 'reload schema';
