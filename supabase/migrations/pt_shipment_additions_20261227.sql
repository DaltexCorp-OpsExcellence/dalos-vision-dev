-- 2026-12-27 (Tarek): Potatoes shipment form additions.
-- Header: Shipment type Truck (reference = truck no.), loading time, empty container received date + time, Pascol carta no.,
-- notes, photos. Line: quarantine code, peat moss. All stored in shipments_v2.raw_data; all optional.
-- The new form sends pt_add = '1'. A page without it (prod until promoted) keeps the stored values untouched.
-- Existing functions are edited by exact replacement: the migration stops if the live text is not what was reviewed.

create or replace function public._sv2_pt_add_header(p_header jsonb, p_stored jsonb)
 returns jsonb language plpgsql stable set search_path to ''
as $f$
declare v_lt text; v_rd date; v_rt text; v_ld date; v_pc text; v_n text; v_ph jsonb; x jsonb; k text;
begin
  if coalesce(p_header->>'pt_add','') <> '1' then
    -- older page: carry the stored values over
    if p_stored is null then return p_header; end if;
    return p_header || jsonb_strip_nulls(jsonb_build_object(
      'loading_time', p_stored->'Loading Time', 'received_date', p_stored->'Received Date', 'received_time', p_stored->'Received Time',
      'pascol_carta', p_stored->'Pascol Carta No.', 'notes', p_stored->'Shipment Notes', 'photos', p_stored->'Shipment Photos'))
      || case when p_stored->>'Shipment Type' = 'truck' then jsonb_build_object('transport_mode','truck','truck_no',p_stored->>'Truck No.') else '{}'::jsonb end;
  end if;
  v_lt := nullif(btrim(coalesce(p_header->>'loading_time','')),'');
  v_rt := nullif(btrim(coalesce(p_header->>'received_time','')),'');
  foreach k in array array[v_lt, v_rt] loop
    if k is not null and k !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Time must be HH:MM (24 hours), got "%"', k using errcode = '22023';
    end if;
  end loop;
  v_rd := nullif(btrim(coalesce(p_header->>'received_date','')),'')::date;
  v_ld := nullif(p_header->>'loading_date','')::date;
  if v_rt is not null and v_rd is null then
    raise exception 'Received time needs the received date' using errcode = '22023';
  end if;
  if v_rd > v_ld or (v_rd = v_ld and v_lt is not null and v_rt is not null and v_rt > v_lt) then
    raise exception 'Loading is before receiving. Check the received and loading dates and times' using errcode = '22023';
  end if;
  v_pc := public._oc_norm_text(public._oc_digits(p_header->>'pascol_carta'));
  v_n := nullif(btrim(coalesce(p_header->>'notes','')),'');
  if length(v_n) > 2000 then raise exception 'Notes are over 2,000 characters' using errcode = '22023'; end if;
  v_ph := p_header->'photos';
  if v_ph is null or jsonb_typeof(v_ph) = 'null' or v_ph = '[]'::jsonb then v_ph := null;
  else
    if jsonb_typeof(v_ph) <> 'array' then raise exception 'photos must be a list' using errcode = '22023'; end if;
    if jsonb_array_length(v_ph) > 20 then raise exception 'Up to 20 photos per shipment' using errcode = '22023'; end if;
    for x in select * from jsonb_array_elements(v_ph) loop
      if coalesce(x->>'path','') !~ '^[0-9a-f-]{36}/[0-9]{8}/[0-9A-Za-z-]+\.(jpg|png|webp|heic)$' or length(coalesce(x->>'caption','')) > 200 then
        raise exception 'A photo on this shipment is not valid. Remove it and add it again' using errcode = '22023';
      end if;
    end loop;
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('path', e->>'path', 'caption', nullif(btrim(coalesce(e->>'caption','')),''))) order by o)
      into v_ph from jsonb_array_elements(v_ph) with ordinality q(e,o);
  end if;
  return p_header || jsonb_build_object('loading_time', v_lt, 'received_date', v_rd, 'received_time', v_rt, 'pascol_carta', v_pc, 'notes', v_n, 'photos', v_ph);
end $f$;
revoke all on function public._sv2_pt_add_header(jsonb, jsonb) from public, anon, authenticated;

do $m$
declare
  d text;
  -- function, old text, new text (each old text must appear exactly once)
  e text[][] := array[
    ['_sv2_pivot_v2_header', $a$IF v_mode NOT IN ('container', 'vessel') THEN$a$,
      $b$IF v_mode NOT IN ('container', 'vessel') AND NOT (v_mode = 'truck' AND coalesce(p_header->>'pt_add', '') = '1') THEN$b$],
    ['_sv2_pivot_v2_header', $a$v_truck := public._oc_norm_text(public._oc_digits(p_header->>'truck_no'));$a$,
      $b$v_truck := public._oc_norm_text(public._oc_digits(p_header->>'truck_no'));
  IF v_mode = 'truck' THEN v_truck := public._shipments_v2_norm_cn(p_header->>'container_number'); END IF;   -- 2026-12-27: a truck shipment's reference is its truck no.$b$],
    ['_shipments_v2_potato_raw_data', $a$    'Entered','manual'
  ))$a$, $b$    'Entered','manual'
  ) || jsonb_build_object(   -- 2026-12-27 form additions
    'Loading Time',p_header->>'loading_time','Received Date',p_header->>'received_date','Received Time',p_header->>'received_time',
    'Pascol Carta No.',p_header->>'pascol_carta','Shipment Notes',p_header->>'notes','Shipment Photos',p_header->'photos',
    'Quarantine Code',nullif(btrim(coalesce(p_line->>'quarantine_code','')),''),
    'Peat Moss',case when p_line->>'peat_moss' in ('Yes','No') then p_line->>'peat_moss' end
  ))$b$],
    ['save_shipment_v2_potato_full', $a$  p_header := public._sv2_pivot_v2_header(p_header);$a$,
      $b$  p_header := public._sv2_pivot_v2_header(p_header);
  p_header := public._sv2_pt_add_header(p_header, null);   -- 2026-12-27 form additions$b$],
    ['edit_shipment_v2_potato_full', $a$  -- 2026-12-03: an old form sends no destination$a$,
      $b$  -- 2026-12-27 form additions (an older page keeps the stored values)
  p_header := public._sv2_pt_add_header(p_header, (select s.raw_data from public.shipments_v2 s where s.id = any(v_voyage) order by s.created_at, s.id limit 1));
  -- 2026-12-03: an old form sends no destination$b$],
    ['edit_shipment_v2_potato_full', $a$ - 'Receiving Port' - 'Departure Port' - 'Pivot')$a$,
      $b$ - 'Receiving Port' - 'Departure Port' - 'Pivot'
                      - array['Loading Time','Received Date','Received Time','Pascol Carta No.','Shipment Notes','Shipment Photos']
                      - case when p_header->>'pt_add' = '1' then array['Quarantine Code','Peat Moss'] else '{}'::text[] end)$b$],
    ['get_shipment_v2_potato_container', $a$raw_data->>'Shipment Pascol' as pascol_total$a$,
      $b$raw_data->>'Shipment Pascol' as pascol_total,
               raw_data->>'Loading Time' as loading_time, raw_data->>'Received Date' as received_date, raw_data->>'Received Time' as received_time,
               raw_data->>'Pascol Carta No.' as pascol_carta, raw_data->>'Shipment Notes' as notes, coalesce(raw_data->'Shipment Photos','[]'::jsonb) as photos$b$],
    ['get_shipment_v2_potato_container', $a$raw_data->>'Package Count' as package_count$a$,
      $b$raw_data->>'Package Count' as package_count,
               raw_data->>'Quarantine Code' as quarantine_code, raw_data->>'Peat Moss' as peat_moss$b$],
    ['rename_shipment_v2_voyage', $a$|| case when s.raw_data ? 'Loading Date' then$a$,
      $b$|| case when s.raw_data->>'Shipment Type' = 'truck' then jsonb_build_object('Truck No.', v_new_cn) else '{}'::jsonb end   -- 2026-12-27
                      || case when s.raw_data ? 'Loading Date' then$b$],
    ['get_pivot_shipments_export', $a$WHEN 'container' THEN 'Container' ELSE ''$a$, $b$WHEN 'container' THEN 'Container' WHEN 'truck' THEN 'Truck' ELSE ''$b$]
  ];
  i int;
begin
  for i in 1 .. array_length(e, 1) loop
    select pg_get_functiondef(p.oid) into strict d from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = e[i][1];
    if (length(d) - length(replace(d, e[i][2], ''))) / length(e[i][2]) <> 1 then
      raise exception 'pt additions: expected text not found once in % (step %)', e[i][1], i;
    end if;
    execute replace(d, e[i][2], e[i][3]);
  end loop;
end $m$;

-- list + preview: the new values per shipment (the listing function is shared with production and is not touched)
create or replace function public.get_potato_shipment_extras(p_season_id uuid)
 returns jsonb language plpgsql stable security definer set search_path to ''
as $f$
begin
  if not public._shipments_v2_can_read('potatoes') then
    raise exception 'You do not have access to potato shipments' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(g.j) from (
    select jsonb_build_object('ref', public._shipments_v2_norm_cn(s.container_number), 'loaded', s.loading_date,
             'h', (array_agg(jsonb_strip_nulls(jsonb_build_object('lt', s.raw_data->'Loading Time', 'rd', s.raw_data->'Received Date', 'rt', s.raw_data->'Received Time',
                    'pc', s.raw_data->'Pascol Carta No.', 'notes', s.raw_data->'Shipment Notes', 'photos', s.raw_data->'Shipment Photos')) order by s.created_at, s.id))[1],
             'lines', jsonb_agg(jsonb_build_object('v', s.variety, 'lot', s.raw_data->>'Lot #', 'net', s.net_weight,
                    'pivot', s.raw_data->>'Pivot', 'grade', s.raw_data->>'Grade', 'q', s.raw_data->>'Quarantine Code', 'pm', s.raw_data->>'Peat Moss') order by coalesce(s.carton_count, 0) desc, s.id)) j   -- same order as the listing
      from public.shipments_v2 s
     where s.product_id = 'potatoes' and s.deleted_at is null and (p_season_id is null or s.season_id = p_season_id)
     group by public._shipments_v2_norm_cn(s.container_number), s.loading_date
    having bool_or(s.raw_data ?| array['Loading Time','Received Date','Pascol Carta No.','Shipment Notes','Shipment Photos','Quarantine Code','Peat Moss'])) g), '[]'::jsonb);
end $f$;
revoke all on function public.get_potato_shipment_extras(uuid) from public, anon;
grant execute on function public.get_potato_shipment_extras(uuid) to authenticated, service_role;

-- photos: private bucket. Upload = people who can edit shipments, into their own folder. View = people who can open Potatoes shipments.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('shipment-photos', 'shipment-photos', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic','image/heif'])
on conflict (id) do nothing;

create or replace function public._sv2_photo_used(p_path text)
 returns boolean language sql stable security definer set search_path to ''
as $f$
  select exists (select 1 from public.shipments_v2 s where s.product_id = 'potatoes'
    and s.raw_data->'Shipment Photos' @> jsonb_build_array(jsonb_build_object('path', p_path)))
$f$;
revoke all on function public._sv2_photo_used(text) from public, anon;
grant execute on function public._sv2_photo_used(text) to authenticated;

create policy "shipment photos insert own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'shipment-photos' and (storage.foldername(name))[1] = (select auth.uid())::text and public._shipments_v2_can_edit());
create policy "shipment photos read" on storage.objects for select to authenticated
  using (bucket_id = 'shipment-photos' and public._shipments_v2_can_read('potatoes'));
create policy "shipment photos delete unused own" on storage.objects for delete to authenticated
  using (bucket_id = 'shipment-photos' and (storage.foldername(name))[1] = (select auth.uid())::text and not public._sv2_photo_used(name));

notify pgrst, 'reload schema';
