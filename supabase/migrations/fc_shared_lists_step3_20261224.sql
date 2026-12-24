-- 2026-12-24 (Tarek "Promote"): STEP 3, after prod 1ddca3f: the old Potatoes copies are turned off (rows kept). Grade and Size 2 stay on.
-- Way back: same UPDATE with active=true, except STN_PT_EL_ADHAM which was already off; then revert prod 1ddca3f.
SET LOCAL lock_timeout='5s';
UPDATE public.ref_options SET active=false WHERE product_id='potatoes' AND list_key NOT IN ('grade','size') AND active;
