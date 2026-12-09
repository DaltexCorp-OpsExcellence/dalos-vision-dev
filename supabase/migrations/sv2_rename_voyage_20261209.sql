-- sv2_rename_voyage_20261209 — Shipments v2: change a shipment's Container No. and/or Loading Date.
-- 2026-12-09 (Tarek "Yes, build it"): the edit RPCs find a shipment by (container_number, loading_date), so both fields are
-- locked on edit and a typo could not be fixed. This function renames the whole voyage in one transaction.
--
-- What it changes (one transaction, all or nothing):
--   * shipments_v2: container_number + loading_date on every live line of the voyage (own product only);
--     raw_data 'Container No.' / 'Loading Date' too where those keys exist. The audit trigger (trg_sv2_audit) logs each line.
--   * CRM: crm_claims / crm_gradings / crm_redirections rows on the old voyage get the new container_number + voyage_key
--     (key = normalised container || '|' || loading date), so claims/grades/redirects stay on the shipment.
--   * shipment_list_queue: pending suggestions sent from this container (same product) follow the new number.
--   * audit_log: one 'rename_voyage' row with old + new key.
-- Not changed: inspections, client QC reports, pallets — they are separate records that match by container number
--   (renaming a mistyped shipment is what re-links them).
-- Guards: active user with shipment edit rights (same as edit/delete; Other crops also needs _oc_can_read);
--   row_version REQUIRED (stale page -> PT409); refuses when the new container+date is already used by ANY product
--   (compared ignoring spaces); refuses "no change"; season_id is NOT changed.

create or replace function public.rename_shipment_v2_voyage(
  p_product text, p_container text, p_loaded date,
  p_new_container text, p_new_loaded date, p_row_version text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_oc      boolean := (p_product = 'other_crops');
  v_old_key text;               -- comparison key of the old container
  v_new_key text;               -- comparison key of the new container (spaces ignored)
  v_old_cn  text;               -- stored container number of the voyage (first line)
  v_old_n   text;               -- normalised old container (CRM / row_version form)
  v_new_cn  text;               -- container number to store
  v_new_n   text;               -- normalised new container
  v_ids     uuid[];
  v_n       int;
  v_other   text;
  v_c int := 0; v_g int := 0; v_r int := 0; v_q int := 0;
begin
  if not _shipments_v2_active_user() or not _shipments_v2_can_edit() then
    raise exception 'You do not have permission to change shipments' using errcode = '42501';
  end if;
  if v_oc and not public._oc_can_read() then
    raise exception 'You do not have access to other crops shipments' using errcode = '42501';
  end if;
  if p_product is null or not exists (select 1 from products where id = p_product) then
    raise exception 'rename_shipment_v2_voyage: unknown product_id %', p_product using errcode = '22023';
  end if;
  if p_loaded is null or p_new_loaded is null or nullif(btrim(coalesce(p_container,'')),'') is null
     or nullif(btrim(coalesce(p_new_container,'')),'') is null then
    raise exception 'Container No. and Loading Date are required' using errcode = '22023';
  end if;

  v_old_key := case when v_oc then public._oc_cn_key(p_container) else _shipments_v2_norm_cn(p_container) end;
  v_new_cn  := case when v_oc then public._oc_cn(p_new_container) else _shipments_v2_norm_cn(p_new_container) end;
  v_new_n   := _shipments_v2_norm_cn(v_new_cn);
  v_new_key := public._oc_cn_key(v_new_cn);
  if v_new_cn is null or v_new_key is null then
    raise exception 'The new Container No. is empty' using errcode = '22023';
  end if;

  -- lock both keys in a fixed order (same lock family as edit/delete)
  perform pg_advisory_xact_lock(hashtext(k)) from (
    select unnest(array['shipments_v2|'||p_product||'|'||coalesce(_shipments_v2_norm_cn(p_container),'')||'|'||p_loaded,
                        'shipments_v2|'||p_product||'|'||v_new_n||'|'||p_new_loaded]) k order by 1) s;

  select coalesce(array_agg(id order by id), '{}'), min(container_number)
    into v_ids, v_old_cn
    from (select id, container_number from shipments_v2
           where product_id = p_product and loading_date = p_loaded and deleted_at is null
             and (case when v_oc then public._oc_cn_key(container_number) else _shipments_v2_norm_cn(container_number) end) = v_old_key
           for update) s;
  if cardinality(v_ids) = 0 then
    raise exception 'Shipment % loaded % was not found', p_container, p_loaded using errcode = 'P0002';
  end if;
  v_old_n := _shipments_v2_norm_cn(v_old_cn);

  if nullif(p_row_version, '') is null or p_row_version is distinct from _sv2_row_version(p_product, v_old_n, p_loaded) then
    raise exception 'This shipment was changed since you opened it % reload and try again', chr(8212) using errcode = 'PT409';
  end if;

  if v_new_cn = v_old_cn and p_new_loaded = p_loaded then
    raise exception 'Nothing to change: the Container No. and Loading Date are the same' using errcode = '22023';
  end if;

  -- the new container + date must be free in every product (spaces ignored), other than this voyage itself
  select product_id into v_other from shipments_v2
   where deleted_at is null and loading_date = p_new_loaded and public._oc_cn_key(container_number) = v_new_key
     and not (id = any(v_ids))
   limit 1;
  if v_other is not null then
    raise exception 'Container % loaded % already exists (%). Open that shipment instead.', v_new_cn, p_new_loaded, v_other
      using errcode = '23505';
  end if;

  update shipments_v2 s
     set container_number = v_new_cn,
         loading_date     = p_new_loaded,
         raw_data = case when s.raw_data is null then null else
                      s.raw_data
                      || case when s.raw_data ? 'Container No.' then jsonb_build_object('Container No.', v_new_cn) else '{}'::jsonb end
                      || case when s.raw_data ? 'Loading Date' then jsonb_build_object('Loading Date', to_char(p_new_loaded, 'DD/MM/YYYY')) else '{}'::jsonb end
                    end
   where s.id = any(v_ids) and s.product_id = p_product and s.deleted_at is null;
  get diagnostics v_n = row_count;
  if v_n <> cardinality(v_ids) then
    raise exception 'Rename affected % of % lines % aborted', v_n, cardinality(v_ids), chr(8212) using errcode = 'PT409';
  end if;

  -- CRM rows on the old voyage follow the shipment (container number is not product-scoped there; the edit RPCs keep a
  -- container+date in one product only, so the old key belongs to this shipment)
  update crm_claims set container_number = v_new_n, voyage_key = v_new_n||'|'||p_new_loaded
   where voyage_key = v_old_n||'|'||p_loaded;
  get diagnostics v_c = row_count;
  update crm_gradings set container_number = v_new_n, voyage_key = v_new_n||'|'||p_new_loaded
   where voyage_key = v_old_n||'|'||p_loaded;
  get diagnostics v_g = row_count;
  update crm_redirections set container_number = v_new_n, voyage_key = v_new_n||'|'||p_new_loaded
   where voyage_key = v_old_n||'|'||p_loaded;
  get diagnostics v_r = row_count;

  update shipment_list_queue set container_number = v_new_cn
   where product_id = p_product and status = 'pending' and _shipments_v2_norm_cn(container_number) = v_old_n;
  get diagnostics v_q = row_count;

  insert into audit_log(user_id, action, entity_type, entity_id, old_value, new_value)
  values (auth.uid(), 'rename_voyage', 'shipments_v2', p_product||'|'||v_old_n||'|'||p_loaded,
          jsonb_build_object('product_id', p_product, 'container_number', v_old_cn, 'loading_date', p_loaded, 'line_ids', to_jsonb(v_ids)),
          jsonb_build_object('container_number', v_new_cn, 'loading_date', p_new_loaded,
                             'crm_claims', v_c, 'crm_gradings', v_g, 'crm_redirections', v_r, 'list_queue', v_q));

  return jsonb_build_object('ok', true, 'product_id', p_product,
    'old_container', v_old_cn, 'old_loaded', p_loaded,
    'container_number', v_new_cn, 'loading_date', p_new_loaded, 'lines', v_n,
    'crm_claims', v_c, 'crm_gradings', v_g, 'crm_redirections', v_r, 'list_queue', v_q,
    'row_version', _sv2_row_version(p_product, v_new_n, p_new_loaded));
end
$function$;

revoke all on function public.rename_shipment_v2_voyage(text, text, date, text, date, text) from public, anon;
grant execute on function public.rename_shipment_v2_voyage(text, text, date, text, date, text) to authenticated, service_role;
