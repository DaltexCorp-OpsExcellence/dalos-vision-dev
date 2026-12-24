-- 2026-12-24 (Tarek): Potatoes and the other Field crops share one set of lists (ref_options 'other_crops'); only Grade and Size 2 stay
-- per product. STEP 1 (additive): Potatoes-only values are copied into the shared lists. The Potatoes rows stay until prod is promoted.
-- STEP 2 (at promote): copy again (anything added since), send "Not in list?" approvals to the shared lists
-- (submit_/resolve_shipment_list_suggestion, get_shipment_list_offlist), labels in get_potato_shipments, turn the Potatoes rows off.
SET LOCAL lock_timeout='5s';
UPDATE public.ref_options o SET active=true FROM public.ref_options p WHERE p.product_id='potatoes' AND o.product_id='other_crops' AND o.list_key=p.list_key AND p.list_key NOT IN ('grade','size') AND p.active AND NOT o.active AND (o.label_key=p.label_key OR public._oc_fold(o.label_en)=public._oc_fold(p.label_en));
INSERT INTO public.ref_options(product_id,list_key,code,label_ar,label_en,active,is_bulk,sort_order)
SELECT 'other_crops',p.list_key,replace(p.code,'_PT_','_'),p.label_ar,p.label_en,p.active,(p.list_key='packing_type' AND p.label_en ILIKE '%jumbo%'),
 (SELECT coalesce(max(sort_order),0) FROM public.ref_options x WHERE x.product_id='other_crops' AND x.list_key=p.list_key)+10*row_number() OVER (PARTITION BY p.list_key ORDER BY p.sort_order,p.label_ar)
FROM public.ref_options p WHERE p.product_id='potatoes' AND p.list_key NOT IN ('grade','size')
 AND NOT EXISTS (SELECT 1 FROM public.ref_options o WHERE o.product_id='other_crops' AND o.list_key=p.list_key AND (o.label_key=p.label_key OR public._oc_fold(o.label_en)=public._oc_fold(p.label_en)));
