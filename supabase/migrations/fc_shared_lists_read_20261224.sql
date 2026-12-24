-- 2026-12-24 (Tarek "Yes, allow it"): anyone who can edit shipments can READ the shared Field crops lists (13 power users could enter
-- Potatoes shipments but not read them). Not crop / transport / grade / size, which Potatoes does not use. Writes unchanged (RPCs only).
-- Way back: USING (CASE WHEN product_id='other_crops' THEN public._oc_can_read() ELSE public._shipments_v2_can_read(product_id) END)
SET LOCAL lock_timeout='5s';
ALTER POLICY ref_options_read ON public.ref_options USING (CASE WHEN product_id='other_crops' THEN public._oc_can_read() OR (list_key NOT IN ('crop','transport','grade','size') AND public._shipments_v2_can_edit()) ELSE public._shipments_v2_can_read(product_id) END);
NOTIFY pgrst, 'reload schema';
