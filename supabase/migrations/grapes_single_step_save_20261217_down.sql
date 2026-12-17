-- Only after the app stopped calling them (GRAPES_ONE_STEP=false in vision.js)
DROP FUNCTION IF EXISTS public.save_grapes_inspection_full(jsonb);
DROP FUNCTION IF EXISTS public.edit_grapes_inspection_full(jsonb);
DROP FUNCTION IF EXISTS public._grapes_defect_id(text);
NOTIFY pgrst, 'reload schema';
