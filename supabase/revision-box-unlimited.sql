-- WKYS (her words 20 Dec 2026): "their ability to tell me about problems should be infinite right?" and "what if their
-- revision ask is multiple things?". The client's "Something wrong in your Blueprint?" box now:
--  * takes several problems in one send (1 to 10 items, each: part, what is wrong, what it should say instead), stored as
--    ONE spry_portal_requests row with numbered items and ONE founder alert, so the founder fixes them in one round;
--  * has no lifetime count: the old "5 requests per client" cap is gone; only a flood guard (more than 20 sends in one hour
--    for one client) answers too_many;
--  * stays open after the 7-day free-revision window and after the free revision is used: those requests still reach
--    the founder, and the founder cockpit and the alert email mark them outside the window, so she decides. A free fix is
--    still one round inside 7 days (refund policy 2026-12-06-v3, unchanged).
-- spry_founder_revision_requests now lists every request (no 20-row cut) and says which came after the latest delivery
-- (since_delivery), which the cockpit pre-fills together. Additive: one new function, one re-created read function.
-- spry_submit_revision_request (one item, capped) is kept, unused, so a rollback of the app needs no database change.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());

create or replace function public.spry_submit_revision_items(p_client uuid,p_user uuid,p_items jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w jsonb;it jsonb;part text;wrong text;instead text;n int;i int:=0;msg text:='';rid uuid;
 ctl constant text:='[\x01-\x08\x0b\x0c\x0e-\x1f\x7f]';
begin
 if p_client is null or p_user is null or not exists(select 1 from public.spry_memberships m where m.client_id=p_client and m.user_id=p_user) then return jsonb_build_object('ok',false,'reason','forbidden');end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' then return jsonb_build_object('ok',false,'reason','invalid');end if;
 n:=jsonb_array_length(p_items);
 if n<1 or n>10 then return jsonb_build_object('ok',false,'reason','invalid');end if;
 for it in select value from jsonb_array_elements(p_items) loop
  i:=i+1;
  if jsonb_typeof(it)<>'object' or jsonb_typeof(it->'part') is distinct from 'string' or jsonb_typeof(it->'wrong') is distinct from 'string'
   or (it ? 'instead' and jsonb_typeof(it->'instead') not in ('string','null')) then return jsonb_build_object('ok',false,'reason','invalid','item',i);end if;
  part:=btrim(it->>'part');wrong:=btrim(it->>'wrong');instead:=btrim(coalesce(it->>'instead',''));
  if part ~ ctl or wrong ~ ctl or instead ~ ctl or char_length(part) not between 1 and 80 or char_length(wrong) not between 10 and 2000 or char_length(instead)>700
   then return jsonb_build_object('ok',false,'reason','invalid','item',i);end if;
  msg:=msg||case when i>1 then E'\n\n' else '' end||case when n>1 then 'Problem '||i||' of '||n||E'\n' else '' end
   ||'Part of the Blueprint: '||part||E'\nWhat is wrong: '||wrong||E'\nWhat it should say or do instead: '||case when instead='' then '(not given)' else instead end;
 end loop;
 perform pg_advisory_xact_lock(hashtextextended('revision-request:'||p_client::text,0));
 w:=public.spry_order_windows(p_client);
 -- Only a delivered order on the current terms has this box; after the window or the free revision it still reaches her.
 if w is null or coalesce((w->>'applies')::boolean,false) is not true then return jsonb_build_object('ok',false,'reason','closed');end if;
 if (select count(*) from public.spry_portal_requests r where r.client_id=p_client and r.subject='Free revision request' and r.created_at>now()-interval '1 hour')>=20 then return jsonb_build_object('ok',false,'reason','too_many');end if;
 insert into public.spry_portal_requests(client_id,user_id,subject,message) values(p_client,p_user,'Free revision request',msg) returning id into rid;
 insert into public.spry_wl_notifications(event_key,category,target) values('blueprint-urgent:revision-request:'||rid::text,'blueprint_urgent',rid) on conflict(event_key) do nothing;
 return jsonb_build_object('ok',true,'id',rid,'items',n,'revision_until',w->>'revision_until',
  'free',coalesce((w->>'revision_used')::boolean,false) is not true and (w->>'revision_until')::timestamptz>now());
end $$;

create or replace function public.spry_founder_revision_requests(p_client uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare w jsonb;
begin
 if p_client is null then return null;end if;
 select public.spry_order_windows(p_client) into w;
 return jsonb_build_object('revision_until',w->>'revision_until','revision_used',coalesce((w->>'revision_used')::boolean,false),'delivered_at',w->>'delivered_at',
  'requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'created_at',r.created_at,'message',r.message,'status',r.status,
    'inside_window',case when w->>'revision_until' is null then null else r.created_at<=(w->>'revision_until')::timestamptz end,
    'since_delivery',case when w->>'delivered_at' is null then null else r.created_at>=(w->>'delivered_at')::timestamptz end) order by r.created_at desc)
   from public.spry_portal_requests r where r.client_id=p_client and r.subject='Free revision request'),'[]'::jsonb));
end $$;
revoke all on function public.spry_submit_revision_items(uuid,uuid,jsonb),public.spry_founder_revision_requests(uuid) from public,anon,authenticated;
grant execute on function public.spry_submit_revision_items(uuid,uuid,jsonb),public.spry_founder_revision_requests(uuid) to service_role;
insert into public.spry_schema_version(migration) values('revision-box-unlimited') on conflict do nothing;
commit;
