-- 2026-12-27 (Tarek: "Yes, all 14"): 14 Field crops shipments of 2026/27 that travelled by truck (براد) were saved as Container
-- (4 Potatoes) or Vessel "براد" (10 Sweet potato). Same shape a new Truck shipment gets: reference = truck no., no vessel, no container count.
-- APPLIED 2026-12-27 14:58 Cairo, right after prod df67d3e (the older Sweet potato form turned a truck back into a container on edit).
do $$
declare v_season constant uuid := '3681f50e-8feb-4039-82b0-e1ee10cc4b81'; v_ids uuid[]; v_ships int; v_n int; v_bad text;
begin
  perform 1 from public.shipments_v2 where season_id = v_season and product_id in ('potatoes','other_crops') and deleted_at is null for update;
  select array_agg(id), count(distinct (product_id, container_number, loading_date)) into v_ids, v_ships
    from public.shipments_v2 s
   where season_id = v_season and deleted_at is null and nullif(btrim(raw_data->>'Truck No.'),'') is not null
     and ((product_id = 'potatoes' and raw_data->>'Shipment Type' = 'container'
           and (container_number, loading_date) in (('2131/2924','2026-12-26'::date),('7546/8786','2026-12-26'),('5639/3932','2026-12-24'),('براد','2026-12-24')))
       or (product_id = 'other_crops' and raw_data->>'Shipment Type' = 'vessel' and transport_code = 'TRN_REEFER' and container_number like 'براد / %'));
  if v_ships is distinct from 14 then raise exception 'expected 14 shipments, found %', v_ships; end if;
  -- the new reference must be free on that date in every product
  select string_agg(o.container_number, ', ') into v_bad from public.shipments_v2 s join public.shipments_v2 o
      on o.loading_date = s.loading_date and o.deleted_at is null and not (o.id = any(v_ids))
     and public._oc_cn_key(o.container_number) = public._oc_cn_key(s.raw_data->>'Truck No.')
   where s.id = any(v_ids);
  if v_bad is not null then raise exception 'reference already used: %', v_bad; end if;
  if exists (select 1 from (select container_number c from public.crm_claims union all select container_number from public.crm_gradings
                            union all select container_number from public.crm_redirections) x
             join public.shipments_v2 s on s.id = any(v_ids) and public._shipments_v2_norm_cn(x.c) = public._shipments_v2_norm_cn(s.container_number)) then
    raise exception 'a CRM record uses one of these references';
  end if;
  update public.shipments_v2 s set
      container_number = case when product_id = 'other_crops' then public._oc_cn(raw_data->>'Truck No.') else public._shipments_v2_norm_cn(raw_data->>'Truck No.') end,
      vessel = null, transport_code = null, updated_at = now(),
      raw_data = (raw_data - 'Vessel Name' - 'Container Count') || jsonb_build_object('Shipment Type', 'truck')
   where s.id = any(v_ids);
  get diagnostics v_n = row_count;
  if v_n <> cardinality(v_ids) then raise exception 'changed % of %', v_n, cardinality(v_ids); end if;
end $$;
