-- WKYS (her words 20 Dec 2026): "this sounds ok but also sounds cumbersome. i have to press a button to add another row then
-- type then press another button". The client box becomes ONE text box: everything that is wrong and what it should say
-- instead, as many things as they like, one per line. spry_submit_revision_items now also takes an item with no part and no
-- "instead" (that one box), stored as the client's own words with no labels, and "what is wrong" may run to 5,000
-- characters. Everything else (membership, flood guard, open after the window, one founder alert) is unchanged.
-- Additive: one function re-created. Re-runnable.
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
  if jsonb_typeof(it)<>'object' or jsonb_typeof(it->'wrong') is distinct from 'string' or (it ? 'part' and jsonb_typeof(it->'part') not in ('string','null'))
   or (it ? 'instead' and jsonb_typeof(it->'instead') not in ('string','null')) then return jsonb_build_object('ok',false,'reason','invalid','item',i);end if;
  part:=btrim(coalesce(it->>'part',''));wrong:=btrim(it->>'wrong');instead:=btrim(coalesce(it->>'instead',''));
  if part ~ ctl or wrong ~ ctl or instead ~ ctl or char_length(part)>80 or char_length(wrong) not between 10 and 5000 or char_length(instead)>700
   then return jsonb_build_object('ok',false,'reason','invalid','item',i);end if;
  msg:=msg||case when i>1 then E'\n\n' else '' end||case when n>1 then 'Problem '||i||' of '||n||E'\n' else '' end
   ||case when part='' and instead='' then wrong
     else case when part='' then '' else 'Part of the Blueprint: '||part||E'\n' end||'What is wrong: '||wrong||E'\nWhat it should say or do instead: '||case when instead='' then '(not given)' else instead end end;
 end loop;
 perform pg_advisory_xact_lock(hashtextextended('revision-request:'||p_client::text,0));
 w:=public.spry_order_windows(p_client);
 if w is null or coalesce((w->>'applies')::boolean,false) is not true then return jsonb_build_object('ok',false,'reason','closed');end if;
 if (select count(*) from public.spry_portal_requests r where r.client_id=p_client and r.subject='Free revision request' and r.created_at>now()-interval '1 hour')>=20 then return jsonb_build_object('ok',false,'reason','too_many');end if;
 insert into public.spry_portal_requests(client_id,user_id,subject,message) values(p_client,p_user,'Free revision request',msg) returning id into rid;
 insert into public.spry_wl_notifications(event_key,category,target) values('blueprint-urgent:revision-request:'||rid::text,'blueprint_urgent',rid) on conflict(event_key) do nothing;
 return jsonb_build_object('ok',true,'id',rid,'items',n,'revision_until',w->>'revision_until',
  'free',coalesce((w->>'revision_used')::boolean,false) is not true and (w->>'revision_until')::timestamptz>now());
end $$;
revoke all on function public.spry_submit_revision_items(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.spry_submit_revision_items(uuid,uuid,jsonb) to service_role;
insert into public.spry_schema_version(migration) values('revision-box-one-text') on conflict do nothing;
commit;
