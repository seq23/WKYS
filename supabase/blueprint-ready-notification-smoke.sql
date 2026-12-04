-- Run after migrations in an isolated database.
begin;
do $$ begin
 if not exists(select 1 from public.spry_campaign_templates where kind='blueprint_ready' and not marketing) then raise exception 'missing transactional template'; end if;
 if has_table_privilege('anon','public.spry_blueprint_notice_config','SELECT') or has_table_privilege('authenticated','public.spry_blueprint_notice_config','SELECT') then raise exception 'configuration exposed'; end if;
 if has_function_privilege('authenticated','public.spry_enqueue_lifecycle_alerts()','EXECUTE') then raise exception 'alert RPC exposed'; end if;
 if exists(select 1 from public.spry_lifecycle_eligible e left join public.spry_contacts c on c.id=e.contact_id left join public.spry_assessment_publications p on p.client_id=c.client_id where e.kind='blueprint_ready' and (p.client_id is null or not exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid'))) then raise exception 'ineligible notice'; end if;
end $$;
rollback;
