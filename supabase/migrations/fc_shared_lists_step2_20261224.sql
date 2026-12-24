-- 2026-12-24 (Tarek "Promote"): STEP 2 of the shared Field crops lists. Every list except Grade and Size 2 lives under 'other_crops'.
-- 1) copy again anything added to the Potatoes copies since step 1; 2) "Not in list?" check / approve / merge and the off-list report
-- use the shared list; 3) get_potato_shipments (Analytics) takes its labels from the shared lists. Signatures and grants unchanged.
SET LOCAL lock_timeout='5s';
INSERT INTO public.ref_options(product_id,list_key,code,label_ar,label_en,active,is_bulk,sort_order)
SELECT 'other_crops',p.list_key,replace(p.code,'_PT_','_'),p.label_ar,p.label_en,p.active,(p.list_key='packing_type' AND p.label_en ILIKE '%jumbo%'),
 (SELECT coalesce(max(sort_order),0) FROM public.ref_options x WHERE x.product_id='other_crops' AND x.list_key=p.list_key)+10*row_number() OVER (PARTITION BY p.list_key ORDER BY p.sort_order,p.label_ar)
FROM public.ref_options p WHERE p.product_id='potatoes' AND p.list_key NOT IN ('grade','size')
 AND NOT EXISTS (SELECT 1 FROM public.ref_options o WHERE o.product_id='other_crops' AND o.list_key=p.list_key AND (o.label_key=p.label_key OR public._oc_fold(o.label_en)=public._oc_fold(p.label_en)));
DO $m$
DECLARE e record; d text; n int;
BEGIN
  FOR e IN SELECT * FROM (VALUES
    ('submit_shipment_list_suggestion','o.product_id = p_product_id AND o.list_key = p_list_key',
      'o.product_id = CASE WHEN p_list_key IN (''grade'',''size'') THEN p_product_id ELSE ''other_crops'' END AND o.list_key = p_list_key',1),
    ('get_shipment_list_offlist','o.product_id = r.pid AND o.list_key = r.lk',
      'o.product_id = CASE WHEN r.lk IN (''grade'',''size'') THEN r.pid ELSE ''other_crops'' END AND o.list_key = r.lk',1),
    ('resolve_shipment_list_suggestion','o.product_id = q.product_id AND o.list_key = q.list_key',
      'o.product_id = CASE WHEN q.list_key IN (''grade'',''size'') THEN q.product_id ELSE ''other_crops'' END AND o.list_key = q.list_key',2),
    ('resolve_shipment_list_suggestion','public.ref_option_add(q.product_id, q.list_key',
      'public.ref_option_add(CASE WHEN q.list_key IN (''grade'',''size'') THEN q.product_id ELSE ''other_crops'' END, q.list_key',1),
    ('get_potato_shipments','(o.product_id = ''potatoes'' or (o.product_id = ''other_crops'' and o.list_key in (''port'',''client'',''packing_station'')))',
      '((o.product_id = ''potatoes'' and o.list_key in (''grade'',''size'')) or (o.product_id = ''other_crops'' and o.list_key not in (''grade'',''size'',''crop'',''transport'')))',1)
  ) v(fn,a,b,want) LOOP
    SELECT pg_get_functiondef(p.oid) INTO STRICT d FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname=e.fn;
    n := (length(d)-length(replace(d,e.a,'')))/length(e.a);
    IF n <> e.want THEN RAISE EXCEPTION '% : expected % matches, found %', e.fn, e.want, n; END IF;
    EXECUTE replace(d,e.a,e.b);
  END LOOP;
END $m$;
NOTIFY pgrst, 'reload schema';
