-- Potato varieties: correct 7 spellings, add 39 (Tarek "Yes, update it", 2026-12-17).
-- Left out until checked: Vizinta (Vicenta?), Tereza (Theresa?), "trials". (O) varieties are separate entries. Bellini kept.
DO $$
DECLARE r record; n int; x text;
BEGIN
  FOR r IN SELECT * FROM (VALUES ('El Dorado','Eldorado'),('Safiya','Safiyah'),('Larisa','Larissa'),('Marspeper','Maris Piper'),
    ('Marisper','Maris Peer'),('Karosa','Caruso'),('Almundo','El Mundo')) t(old,new) LOOP
    IF EXISTS (SELECT 1 FROM varieties v WHERE v.product_id='potatoes' AND v.name=r.old AND (
         EXISTS (SELECT 1 FROM inspections i WHERE v.id IN (i.variety_id,i.variety2_id))
      OR EXISTS (SELECT 1 FROM sample_rows s WHERE s.sample_variety_id=v.id)
      OR EXISTS (SELECT 1 FROM farm_blocks b WHERE b.variety_id=v.id)))
      OR EXISTS (SELECT 1 FROM inspections i WHERE i.product_id='potatoes' AND i.extra_varieties ? r.old)
      OR EXISTS (SELECT 1 FROM shipments_v2 s WHERE s.product_id='potatoes' AND s.variety=r.old AND s.deleted_at IS NULL)
    THEN RAISE EXCEPTION '% is in use', r.old; END IF;
    UPDATE varieties SET name=r.new WHERE product_id='potatoes' AND name=r.old;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n<>1 THEN RAISE EXCEPTION '% matched % rows', r.old, n; END IF;
  END LOOP;
  FOREACH x IN ARRAY ARRAY['Austin','SH C 1010','Tyson','Storm','Corinna','Castor','Baby Lou','Georgina','Oscar','Brianna','Angelina','Vindika',
    'La Vie','Charlotte','Isabelia','Jazzy','Regina','Donata','Virginia','Cara','Nicola','Soprano','Sunshine','Queen Anne','Lea','Merle','Zorba',
    'Concordia','Jule','Amora','Ballerina','La Vida','Princess (O)','Isabelia (O)','Vitabella (O)','Inova (O)','Jelly (O)','Simonetta (O)','Regina (O)'] LOOP
    -- the app looks varieties up by name across all crops, so a name may exist only once
    IF EXISTS (SELECT 1 FROM varieties WHERE lower(btrim(name))=lower(x)) THEN RAISE EXCEPTION '% already exists', x; END IF;
    INSERT INTO varieties (product_id,name,active) VALUES ('potatoes',x,true);
  END LOOP;
  SELECT count(*) INTO n FROM varieties WHERE product_id='potatoes' AND active;
  IF n<>56 THEN RAISE EXCEPTION 'expected 56, got %', n; END IF;
END $$;
