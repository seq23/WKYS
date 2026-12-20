-- WKYS (her words 20 Dec 2026): "but how will i tell which customer it is ---shouldnt the customer email be promiennt there
-- or somewhere so i can know whose it is?". The founder alert email and the founder cockpit now carry who the customer is:
-- the buyer's name and email (the contact on the latest paid or comped Blueprint order, else the workspace's first contact),
-- the business (workspace) name and the "Prepared for" name on the delivered Blueprint. Founder-only reads (service role);
-- never shown to the writer. Additive: two read functions re-created with extra fields and one new helper. Re-runnable.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());

create or replace function public.spry_revision_customer(p_client uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'name',nullif(btrim(ct.name),''),'email',ct.email,'business',nullif(btrim(cl.name),''),
  'prepared_for',nullif(btrim(p.export_json->>'prepared_for'),''))
 from public.spry_clients cl
 left join lateral (select c.name,c.email from public.spry_contacts c left join public.spry_orders o on o.contact_id=c.id and o.kind='assessment' and o.status in ('paid','comped')
   where c.client_id=cl.id order by (o.id is not null) desc,o.paid_at desc nulls last,c.created_at limit 1) ct on true
 left join public.spry_assessment_publications p on p.client_id=cl.id
 where cl.id=p_client
$$;

create or replace function public.spry_revision_request_details(p_id uuid,p_lease uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare n public.spry_wl_notifications%rowtype;r public.spry_portal_requests%rowtype;o public.spry_orders%rowtype;w jsonb;
begin
 select * into n from public.spry_wl_notifications where id=p_id and category='blueprint_urgent' and state='running' and lease=p_lease and event_key like 'blueprint-urgent:revision-request:%';
 if not found then return null;end if;
 select * into r from public.spry_portal_requests where id=n.target;
 if not found then return null;end if;
 select o2.* into o from public.spry_orders o2 join public.spry_contacts c on c.id=o2.contact_id where c.client_id=r.client_id and o2.kind='assessment' and o2.status in ('paid','comped') order by o2.paid_at desc nulls last limit 1;
 w:=public.spry_order_windows(r.client_id);
 return jsonb_build_object('event','revision-request','event_key',n.event_key,'client_id',r.client_id,'order_id',o.id,'request_id',r.id,'message',r.message,'requested_at',r.created_at,
  'revision_until',w->>'revision_until','revision_used',w->'revision_used','customer',public.spry_revision_customer(r.client_id),
  'sent_by',(select u.email from auth.users u where u.id=r.user_id));
end $$;

create or replace function public.spry_founder_revision_requests(p_client uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare w jsonb;
begin
 if p_client is null then return null;end if;
 select public.spry_order_windows(p_client) into w;
 return jsonb_build_object('revision_until',w->>'revision_until','revision_used',coalesce((w->>'revision_used')::boolean,false),'delivered_at',w->>'delivered_at',
  'customer',public.spry_revision_customer(p_client),
  'requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'created_at',r.created_at,'message',r.message,'status',r.status,
    'inside_window',case when w->>'revision_until' is null then null else r.created_at<=(w->>'revision_until')::timestamptz end,
    'since_delivery',case when w->>'delivered_at' is null then null else r.created_at>=(w->>'delivered_at')::timestamptz end) order by r.created_at desc)
   from public.spry_portal_requests r where r.client_id=p_client and r.subject='Free revision request'),'[]'::jsonb));
end $$;
revoke all on function public.spry_revision_customer(uuid),public.spry_revision_request_details(uuid,uuid),public.spry_founder_revision_requests(uuid) from public,anon,authenticated;
grant execute on function public.spry_revision_customer(uuid),public.spry_revision_request_details(uuid,uuid),public.spry_founder_revision_requests(uuid) to service_role;
insert into public.spry_schema_version(migration) values('revision-request-customer') on conflict do nothing;
commit;
