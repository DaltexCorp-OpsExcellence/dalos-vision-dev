-- APPLIED 2026-12-29 (Tarek 'Page and database'; the DB is shared with production).
-- Client QC pre-fill (loading date, client, country): optional season, so a container used again in
-- another season cannot fill in the wrong shipment. Old callers pass no season and keep today's behaviour.
begin;
drop function public.sv2_cqc_container_lookup(text, text);
create function public.sv2_cqc_container_lookup(p_container text, p_product text default null, p_season uuid default null)
 returns table(product_id text, loading_date date, client text, subclient text, receiving_country text)
 language sql stable security definer set search_path to 'public', 'pg_temp'
as $function$
  select s.product_id, s.loading_date, s.client, s.subclient, s.receiving_country
  from shipments_v2 s
  where upper(regexp_replace(btrim(s.container_number), '\s+', ' ', 'g')) = public._shipments_v2_norm_cn(p_container)
    and s.deleted_at is null
    and s.product_id is not null
    and (p_product is null or s.product_id = p_product)
    and (p_season is null or s.season_id = p_season)
    and public._shipments_v2_can_read(s.product_id)
    and (s.product_id <> 'other_crops' or public._oc_can_read())
  order by s.loading_date desc nulls last, s.net_weight desc nulls last
  limit 1
$function$;
revoke all on function public.sv2_cqc_container_lookup(text, text, uuid) from public, anon;
grant execute on function public.sv2_cqc_container_lookup(text, text, uuid) to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
