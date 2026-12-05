-- Reuse existing private records, notifications and access rules. Off by default.
begin;
alter table public.spry_commercial_settings add column p4_delivery_closeout_enabled boolean not null default false;
alter table public.spry_wl_projects add column p4_handover_closed_at timestamptz;
-- The recipient list is private; never returned to browsers. Recomputed at send time.
create function spry_private.p4_notice_people(pid uuid,side text) returns table(user_id uuid,email text) language sql stable security invoker set search_path='' as $$
 select distinct u.id,u.email from public.spry_wl_projects p join public.spry_clients c on c.id=p.client_id
 join auth.users u on u.email_confirmed_at is not null and u.email is not null and (u.banned_until is null or u.banned_until<=now())
 where p.id=pid and c.service_tier='implementation' and (
 (side='customer' and p.state='accepted' and exists(select 1 from public.spry_memberships m where m.client_id=p.client_id and m.user_id=u.id)) or
 (side in ('offer','agency') and p.state=case when side='offer' then 'offered' else 'accepted' end
 and exists(select 1 from public.spry_wl_members m join public.spry_wl_agencies a on a.id=m.agency_id where m.agency_id=p.agency_id and m.user_id=u.id and m.active and a.active and (m.role='admin' or (side='agency' and exists(select 1 from public.spry_wl_assignments s where s.project_id=p.id and s.user_id=u.id and s.active))))
 and not exists(select 1 from public.spry_memberships m where m.user_id=u.id) and not exists(select 1 from public.spry_founders f where f.user_id=u.id)))
$$;
revoke all on function spry_private.p4_notice_people(uuid,text) from public,anon,authenticated;
-- Each notice is bound to one user, not an address supplied by a browser.
create function spry_private.p4_delivery_notice() returns trigger language plpgsql security definer set search_path='' as $$
declare pid uuid; side text; recipient record; category text; begin
 if not coalesce((select p4_delivery_closeout_enabled from public.spry_commercial_settings where id),false) then return new; end if;
 if tg_table_name='spry_wl_projects' and new.state='offered' and old.state='draft' then pid:=new.id; side:='offer'; category:='p4_partner_offer';
 elsif tg_table_name='spry_wl_items' and new.state='approved' and old.state='submitted' then
  if new.p4_relay_direction='agency_to_customer' then side:='customer'; elsif new.p4_relay_direction='customer_to_agency' then side:='agency'; else return new; end if;
  pid:=new.project_id; category:='p4_relay_release';
 elsif tg_table_name='spry_wl_publications' then
  if tg_op<>'INSERT' then return new; end if;
  select project_id into pid from public.spry_wl_files where id=new.file_id;
  side:='customer'; category:='p4_customer_delivery';
 else return new; end if;
 for recipient in select * from spry_private.p4_notice_people(pid,side) loop
  perform spry_private.wl_enqueue(category||':'||new.id::text||':'||recipient.user_id::text,category,new.id);
 end loop; return new;
end $$;
revoke all on function spry_private.p4_delivery_notice() from public,anon,authenticated;
create trigger p4_offer_notice after update of state on public.spry_wl_projects for each row execute function spry_private.p4_delivery_notice();
create trigger p4_relay_notice after update of state on public.spry_wl_items for each row execute function spry_private.p4_delivery_notice();
create trigger p4_publication_notice after insert on public.spry_wl_publications for each row execute function spry_private.p4_delivery_notice();
create function public.spry_p4_notice_recipient(p_id uuid,p_lease uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare j public.spry_wl_notifications; pid uuid; side text; uid uuid; address text; begin
 if not coalesce((select p4_delivery_closeout_enabled from public.spry_commercial_settings where id),false) then return null; end if;
 select * into j from public.spry_wl_notifications where id=p_id and lease=p_lease and state='running' and attempts=1 and next_at>now();
 if not found or j.category not in ('p4_partner_offer','p4_relay_release','p4_customer_delivery') or j.event_key !~ '^[a-z0-9_]+:[0-9a-f-]{36}:[0-9a-f-]{36}$' or split_part(j.event_key,1,':')<>j.category or split_part(j.event_key,2,':')<>j.target::text then return null; end if;
 uid:=split_part(j.event_key,3,':')::uuid;
 if j.category='p4_partner_offer' then pid:=j.target; side:='offer';
 elsif j.category='p4_relay_release' then
  select project_id,case p4_relay_direction when 'agency_to_customer' then 'customer' when 'customer_to_agency' then 'agency' end into pid,side from public.spry_wl_items where id=j.target and state='approved' and p4_relay_text is not null;
 else select f.project_id into pid from public.spry_wl_publications r join public.spry_wl_files f on f.id=r.file_id where r.id=j.target and r.state='published' and f.state='approved'; side:='customer'; end if;
 select q.email into address from spry_private.p4_notice_people(pid,side) q where q.user_id=uid;
 if address is null then return null; end if;
 return jsonb_build_object('email',address,'audience',case when side='customer' then 'customer' else 'partner' end);
end $$;
revoke all on function public.spry_p4_notice_recipient(uuid,uuid) from public,anon,authenticated;
grant execute on function public.spry_p4_notice_recipient(uuid,uuid) to service_role;
-- A successful closure requires final QA, every current approved file accepted by
-- the customer, full recorded compensation, and explicit ownership/access attestation.
-- Emergency revocation remains available. Customers retain their own publications.
alter function public.spry_wl_action(text,jsonb) set schema spry_private;
alter function spry_private.spry_wl_action(text,jsonb) rename to wl_action_before_delivery_closeout;
revoke all on function spry_private.wl_action_before_delivery_closeout(text,jsonb) from public,anon,authenticated,service_role;
create function public.spry_wl_action(p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare p public.spry_wl_projects; pid uuid; f boolean:=spry_private.wl_founder(); enabled boolean; paid bigint; result jsonb; begin
 if auth.uid() is null or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>120000 then raise exception 'Invalid request' using errcode='42501'; end if;
 select p4_delivery_closeout_enabled into enabled from public.spry_commercial_settings where id;
 if p_action='delivery_options' then return jsonb_build_object('enabled',coalesce(enabled,false) and f); end if;
 if p_action='packet_options' then
  result:=spry_private.wl_action_before_delivery_closeout(p_action,p_data);
  if f and coalesce(enabled,false) and result->>'enabled'='true' then
   result:=result||jsonb_build_object('eligible_orders', (select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select o.id as order_id,c.client_id,w.name as label,o.amount as payment_cents from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id join public.spry_clients w on w.id=c.client_id where o.kind='implementation' and o.status='paid' and not exists(select 1 from public.spry_wl_projects x where x.implementation_order_id=o.id) and spry_private.wl_p4_paid(o.id,w.id) order by o.paid_at desc,o.id limit 100) q));
  end if;
  return result;
 end if;
 if p_action='handover_close' then
  if not coalesce(enabled,false) or not f then raise exception 'Founder required' using errcode='42501'; end if;
  pid:=(p_data->>'project_id')::uuid;
  select * into p from public.spry_wl_projects where id=pid for update;
  if p.id is null or p.state<>'accepted' or p.implementation_order_id is null or p.p4_final_approved_at is null or p.p4_handover_closed_at is not null or not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) then raise exception 'Current paid implementation and final quality approval required'; end if;
  if (p_data->>'ownership_transferred')::boolean is not true or (p_data->>'access_revoked')::boolean is not true or (p_data->>'deletion_confirmed')::boolean is not true or (p_data->>'documentation_complete')::boolean is not true then raise exception 'Ownership, documentation, external access revocation and data handling confirmation required'; end if;
  -- Every current approved version must have accepted publication, with no outstanding revision.
  if not exists(select 1 from public.spry_wl_files v where v.project_id=pid and v.state='approved' and not exists(select 1 from public.spry_wl_files n where n.prior_id=v.id)) or exists(select 1 from public.spry_wl_files v where v.project_id=pid and not exists(select 1 from public.spry_wl_files n where n.prior_id=v.id) and (v.state in ('uploading','quarantine','revision') or (v.state='approved' and not exists(select 1 from public.spry_wl_publications r where r.file_id=v.id and r.client_id=p.client_id and r.state='accepted')))) then raise exception 'Customer acceptance of current approved versions required'; end if;
  select coalesce(sum(amount_cents),0) into paid from public.spry_wl_items where project_id=pid and kind='invoice' and p4_invoice_stage in ('deposit','final') and state='paid' and p4_payment_reference is not null;
  if paid is distinct from p.wholesale_cents or exists(select 1 from public.spry_wl_items where project_id=pid and ((kind in ('invoice','expense') and state not in ('rejected','paid')) or (kind in ('task','blocker','change') and state not in ('approved','rejected','done')))) then raise exception 'Reconcile compensation and outstanding project exceptions first'; end if;
  result:=spry_private.wl_action_before_delivery_closeout('project_state',jsonb_build_object('project_id',pid,'state','closed'));
  update public.spry_wl_assignments set active=false where project_id=pid;
  update public.spry_wl_projects set p4_handover_closed_at=now() where id=pid;
  insert into public.spry_wl_items(project_id,kind,title,body,state,actor) values(pid,'handover','Final handover confirmed','Owner confirmed documentation, customer ownership, external access revocation and contractual data return/deletion. Current deliverables accepted and milestone compensation reconciled.','approved',auth.uid());
  insert into public.spry_wl_audit(actor,action,target) values(auth.uid(),'handover_close',pid);
  return result;
 end if;
 if coalesce(enabled,false) and p_action='project_state' and p_data->>'state'='closed' then
  if not f then raise exception 'Founder required' using errcode='42501'; end if;
  select * into p from public.spry_wl_projects where id=(p_data->>'project_id')::uuid for update;
  if p.state='accepted' and p.implementation_order_id is not null then raise exception 'Use verified handover closure or emergency revocation'; end if;
 end if;
 if coalesce(enabled,false) and p_action in ('assign','file_begin','item_create') then
  select * into p from public.spry_wl_projects where id=(p_data->>'project_id')::uuid for update;
  if p.p4_handover_closed_at is not null then raise exception 'Closed handover is immutable'; end if;
 end if;
 if coalesce(enabled,false) and p_action='publish' then
  if not f then raise exception 'Founder required' using errcode='42501'; end if;
  select z.* into p from public.spry_wl_projects z join public.spry_wl_files v on v.project_id=z.id where v.id=(p_data->>'id')::uuid for update of z;
  if p.implementation_order_id is not null and (p.state<>'accepted' or p.p4_final_approved_at is null or not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) or exists(select 1 from public.spry_wl_files n where n.prior_id=(p_data->>'id')::uuid)) then raise exception 'Current final reviewed version and verified payment required'; end if;
 end if;
 return spry_private.wl_action_before_delivery_closeout(p_action,p_data);
end $$;
revoke all on function public.spry_wl_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.spry_wl_action(text,jsonb) to authenticated;
commit;
