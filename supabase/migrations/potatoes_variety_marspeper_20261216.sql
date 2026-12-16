-- APPLIED 2026-12-16 (Tarek "Yes, add it"): Marspeper is a separate variety from Marisper.
INSERT INTO public.varieties (product_id, name, active)
SELECT 'potatoes', 'Marspeper', true
WHERE NOT EXISTS (SELECT 1 FROM public.varieties WHERE product_id = 'potatoes' AND lower(btrim(name)) = 'marspeper');
