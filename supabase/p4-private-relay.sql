-- Reuse existing project items. All originals are visible only to WKYS and
-- the submitting identity. Cross-party release is explicit and immutable.
begin;
alter table public.spry_commercial_settings add column p4_relay_enabled boolean not null default false;
alter table public.spry_wl_items add column p4_relay_direction text check(p4_relay_direction in ('customer_to_agency','agency_to_customer')),
 add column p4_relay_text text check(length(p4_relay_text) between 1 and 6000),
 add column p4_relay_reviewed_at timestamptz,
 add column p4_relay_reviewed_by uuid references auth.users(id),
 add constraint p4_relay_record check(p4_relay_direction is null or (kind='message' and state in ('submitted','approved','rejected') and amount_cents is null and length(body) between 1 and 6000 and ((state='submitted' and p4_relay_reviewed_at is null and p4_relay_reviewed_by is null and p4_relay_text is null) or (state='approved' and p4_relay_text is not null and p4_relay_reviewed_at is not null and p4_relay_reviewed_by is not null) or (state='rejected' and p4_relay_text is null and p4_relay_reviewed_at is not null and p4_relay_reviewed_by is not null))));
create index spry_wl_p4_relay_project on public.spry_wl_items(project_id,created_at,id) where p4_relay_direction is not null;
-- A conservative obvious-contact check is an extra guard, not an anonymizer.
-- Human review is still required for names, indirect identities and secrets.
create function spry_private.p4_relay_text_safe(t text) returns boolean language sql immutable security invoker set search_path='' as $$
 select coalesce(length(btrim(t)) between 1 and 6000 and t !~ '@' and t !~* '(https?://|www\.|mailto:|tel:|[[:alnum:]_-]+\.(com|net|org|io|co|ai)([^[:alnum:]]|$))' and t !~ '([+]?[0-9][[:space:]().-]*){7,}' and t !~* '(api[ _-]?key|secret[ _-]?key|password)[[:space:]]*[:=]',false)
$$;
revoke all on function spry_private.p4_relay_text_safe(text) from public,anon,authenticated;
-- Keep the prior, reviewed commercial RPC as the implementation of existing
-- actions. It is no longer directly callable by clients; the wrapper prevents
-- its generic list/state operations from exposing or changing relay originals.
alter function public.spry_wl_action(text,jsonb) set schema spry_private;
alter function spry_private.spry_wl_action(text,jsonb) rename to wl_action_before_relay;
revoke all on function spry_private.wl_action_before_relay(text,jsonb) from public,anon,authenticated,service_role;
create function public.spry_wl_action(p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); f boolean:=spry_private.wl_founder(); enabled boolean; p public.spry_wl_projects; i public.spry_wl_items; out jsonb; side text; direction text; body_text text; rid uuid; pid uuid; st text; begin
 if u is null then raise exception 'Sign in required' using errcode='42501'; end if;
 if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>120000 then raise exception 'Invalid input'; end if;
 select coalesce(p4_relay_enabled,false) into enabled from public.spry_commercial_settings where id;
 if p_action='list' then
  out:=spry_private.wl_action_before_relay(p_action,p_data);
  return jsonb_set(out,'{items}',(select coalesce(jsonb_agg(v),'[]'::jsonb) from jsonb_array_elements(coalesce(out->'items','[]'::jsonb)) v where v->>'p4_relay_direction' is null),true);
 elsif p_action='item_state' and exists(select 1 from public.spry_wl_items where id=(p_data->>'id')::uuid and p4_relay_direction is not null) then
  raise exception 'Use moderated relay review' using errcode='42501';
 elsif p_action='relay_list' then
  if not coalesce(enabled,false) then return jsonb_build_object('enabled',false,'projects','[]'::jsonb,'messages','[]'::jsonb); end if;
  return jsonb_build_object('enabled',true,
   'projects',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'label',case when f then x.alias else 'Implementation '||left(x.id::text,8) end,'side',case when f then 'founder' when spry_private.wl_project(x.id) then 'agency' else 'customer' end)),'[]') from public.spry_wl_projects x join public.spry_clients c on c.id=x.client_id where x.state='accepted' and c.service_tier='implementation' and (f or spry_private.wl_project(x.id) or spry_private.wl_customer(x.client_id))),
   'messages',(select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'project_id',m.project_id,'direction',m.p4_relay_direction,'state',m.state,'created_at',m.created_at,'own',m.actor=u,'original',case when f or m.actor=u then m.body else null end,'released',case when m.state='approved' then m.p4_relay_text else null end) order by m.created_at,m.id),'[]') from public.spry_wl_items m join public.spry_wl_projects x on x.id=m.project_id join public.spry_clients c on c.id=x.client_id where m.p4_relay_direction is not null and x.state='accepted' and c.service_tier='implementation' and (f or ((spry_private.wl_project(x.id) or spry_private.wl_customer(x.client_id)) and (m.actor=u or m.state='approved')))));
 elsif p_action in ('relay_submit','relay_review','packet_download') then
  if not coalesce(enabled,false) then raise exception 'Private relay is not active' using errcode='42501'; end if;
  if p_action='relay_review' then
   if not f then raise exception 'Founder required' using errcode='42501'; end if;
   rid:=(p_data->>'id')::uuid; select * into i from public.spry_wl_items where id=rid and p4_relay_direction is not null for update;
   if i.id is null or i.state<>'submitted' then raise exception 'Pending relay required'; end if; pid:=i.project_id;
  else pid:=(p_data->>'project_id')::uuid; end if;
  select * into p from public.spry_wl_projects where id=pid for update;
  if p.id is null or p.state<>'accepted' or not exists(select 1 from public.spry_clients where id=p.client_id and service_tier='implementation') then raise exception 'Project unavailable' using errcode='42501'; end if;
  side:=case when f then 'founder' when spry_private.wl_project(pid) then 'agency' when spry_private.wl_customer(p.client_id) then 'customer' else null end;
  if side is null then raise exception 'Project unavailable' using errcode='42501'; end if;
  if p_action='packet_download' then
   if side not in ('founder','agency') then raise exception 'Partner packet unavailable' using errcode='42501'; end if;
   -- Existing offer requires human masking review. Do not include raw client,
   -- payment, contact, retail price, margin, other costs or actor fields.
   if not spry_private.p4_relay_text_safe(left(p.alias,6000)) or length(p.brief)>30000 or exists(select 1 from regexp_split_to_table(p.brief,E'\\n') part where not spry_private.p4_relay_text_safe(part) and length(btrim(part))>0) then raise exception 'Packet requires privacy review'; end if;
   return jsonb_build_object('id',p.id,'alias',p.alias,'brief',p.brief,'due',p.due,'compensation_cents',p.wholesale_cents,'deposit_cents',p.p4_deposit_cents);
  elsif p_action='relay_submit' then
   direction:=case when side='agency' then 'agency_to_customer' when side='customer' then 'customer_to_agency' else p_data->>'direction' end;
   body_text:=btrim(p_data->>'text'); rid:=(p_data->>'id')::uuid;
   if direction is null or direction not in ('agency_to_customer','customer_to_agency') or rid is null or body_text is null or length(body_text) not between 1 and 6000 then raise exception 'Invalid message'; end if;
   insert into public.spry_wl_items(id,project_id,kind,title,body,actor,p4_relay_direction) values(rid,pid,'message','Private Q&A',body_text,u,direction) on conflict(id) do nothing;
   if not exists(select 1 from public.spry_wl_items where id=rid and project_id=pid and actor=u and p4_relay_direction=direction and body=body_text) then raise exception 'Message identity conflict'; end if;
   insert into public.spry_wl_audit(actor,action,target) values(u,'relay_submit',rid); return jsonb_build_object('ok',true,'id',rid);
  else
   st:=p_data->>'state'; body_text:=btrim(p_data->>'text');
   if st is null or st not in ('approved','rejected') or (st='approved' and ((p_data->>'privacy_reviewed')::boolean is not true or not spry_private.p4_relay_text_safe(body_text))) then raise exception 'Explicit privacy review and contact-free text required'; end if;
   update public.spry_wl_items set state=st,p4_relay_text=case when st='approved' then body_text else null end,p4_relay_reviewed_at=now(),p4_relay_reviewed_by=u where id=rid;
   insert into public.spry_wl_audit(actor,action,target) values(u,'relay_'||st,rid); return jsonb_build_object('ok',true,'id',rid);
  end if;
 end if;
 return spry_private.wl_action_before_relay(p_action,p_data);
end $$;
revoke all on function public.spry_wl_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.spry_wl_action(text,jsonb) to authenticated;
commit;
