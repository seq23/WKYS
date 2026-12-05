-- P4 final: bounded, bilateral agency work-order amendments; customer contract unchanged.
begin;
alter table public.spry_wl_contracts add column p4_work_amendment jsonb, add column p4_work_amendment_applied_at timestamptz;
-- One live addendum per project, including the applied version. Withdrawn unsigned drafts may be replaced.
create unique index spry_wl_p4_work_amendment_live on public.spry_wl_contracts(project_id) where kind='agency-work-amendment' and state in ('draft','issued');
create function spry_private.p4_work_amendment_capacity(p public.spry_wl_projects, proposed bigint) returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(proposed>(p).p4_deposit_cents and (p).p4_gross_cents>0 and (p).p4_other_cost_cents>=0 and proposed+(p).p4_other_cost_cents+coalesce((select max(c.p4_expense_limit_cents) from public.spry_wl_contracts c where c.project_id=(p).id and c.kind='agency-expense-amendment' and c.state in ('draft','issued')),0)<=floor((p).p4_gross_cents::numeric*(10000-b.margin_bps)/10000),false) from public.spry_blueprint_policy_versions b order by b.version desc limit 1;
$$;
revoke all on function spry_private.p4_work_amendment_capacity(public.spry_wl_projects,bigint) from public,anon,authenticated,service_role;
create function spry_private.p4_work_amendment_ready(p public.spry_wl_projects, proposed bigint) returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce((p).state='accepted' and (p).implementation_order_id is not null and (p).p4_packet_sha256 is not null and (p).p4_final_approved_at is null and (p).p4_handover_closed_at is null and spry_private.wl_p4_paid((p).implementation_order_id,(p).client_id) and spry_private.p4_work_amendment_capacity(p,proposed) and not exists(select 1 from public.spry_wl_items i where i.project_id=(p).id and i.p4_invoice_stage is not null and i.state<>'rejected' and not(i.p4_invoice_stage='deposit' and i.state='paid')) and not exists(select 1 from public.spry_wl_publications r join public.spry_wl_files v on v.id=r.file_id where v.project_id=(p).id),false);
$$;
revoke all on function spry_private.p4_work_amendment_ready(public.spry_wl_projects,bigint) from public,anon,authenticated,service_role;
alter function public.spry_wl_action(text,jsonb) set schema spry_private;
alter function spry_private.spry_wl_action(text,jsonb) rename to wl_action_before_negotiated_amendments;
revoke all on function spry_private.wl_action_before_negotiated_amendments(text,jsonb) from public,anon,authenticated,service_role;
create function public.spry_wl_action(p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); f boolean:=spry_private.wl_founder(); enabled boolean; p public.spry_wl_projects; c public.spry_wl_contracts; pid uuid; x uuid; proposed bigint; new_due date; scope_text text; identities text[]; candidate jsonb; terms jsonb; ver integer; result jsonb; mb integer; pv bigint; begin
 if u is null or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>120000 then raise exception 'Invalid request' using errcode='42501'; end if;
 select p4_amendments_enabled and p4_delivery_closeout_enabled and p4_structured_packet_enabled into enabled from public.spry_commercial_settings where id;
 if p_action='contract_create' and p_data->>'kind'='agency-work-amendment' then raise exception 'Use negotiated work amendment'; end if;
 if p_action in ('work_amendment_create','work_amendment_withdraw') then
  if not f then raise exception 'Founder required' using errcode='42501'; end if;
  if p_action='work_amendment_withdraw' then
   select * into c from public.spry_wl_contracts where id=(p_data->>'id')::uuid and kind='agency-work-amendment';
   select * into p from public.spry_wl_projects where id=c.project_id for update;
   select * into c from public.spry_wl_contracts where id=c.id for update;
   if c.id is null or c.state not in ('draft','issued') or c.p4_work_amendment_applied_at is not null or exists(select 1 from public.spry_wl_acceptances where contract_id=c.id) then raise exception 'Only an unsigned amendment may be withdrawn'; end if;
   update public.spry_wl_contracts set state='superseded' where id=c.id; x:=c.id;
  else
   if not coalesce(enabled,false) then raise exception 'Negotiated amendments disabled'; end if;
   pid:=(p_data->>'project_id')::uuid; proposed:=(p_data->>'compensation_cents')::bigint; new_due:=(p_data->>'due')::date; scope_text:=btrim(coalesce(p_data->>'scope',''));
   select * into p from public.spry_wl_projects where id=pid for update;
   if p.id is null or not spry_private.p4_work_amendment_ready(p,proposed) or not spry_private.wl_agreements(p.agency_id,p.id) or new_due is null or new_due<current_date or length(scope_text) not between 20 and 3000 or (p_data->>'cost_reviewed')::boolean is not true or (p_data->>'within_customer_scope')::boolean is not true or (p_data->>'no_payment_in_progress')::boolean is not true then raise exception 'Current paid project, reviewed costs, signed customer scope and no pending payment required'; end if;
   select array[z.name,z.company,z.email,a.signer_name,a.signer_email,w.name,split_part(z.email,'@',2),case when exists(select 1 from public.spry_orders o where o.id=p.implementation_order_id and o.p4_partnership_request_id is not null) then a.proposal_snapshot::jsonb->>'company' else null end]||array(select part from regexp_split_to_table(z.name||' '||a.signer_name,'[[:space:]]+') part where length(part)>=3) into identities from public.spry_agreement_acceptances a join public.spry_contacts z on z.id=a.contact_id join public.spry_clients w on w.id=z.client_id where a.order_id=p.implementation_order_id and w.id=p.client_id;
   if identities is null then raise exception 'Known customer identifiers required'; end if;
   candidate:=spry_private.p4_packet_candidate(scope_text,identities);
   if candidate->>'ready' is distinct from 'true' or length(p.brief)+length(candidate->>'brief')+100>30000 then raise exception 'Correct unsafe or oversized scope before amendment'; end if;
   terms:=jsonb_build_object('prior_compensation_cents',p.wholesale_cents,'compensation_cents',proposed,'deposit_cents',p.p4_deposit_cents,'prior_due',p.due,'due',new_due,'prior_brief_sha256',encode(sha256(convert_to(p.brief,'UTF8')),'hex'),'scope',candidate->>'brief');
   select coalesce(max(version),0)+1 into ver from public.spry_wl_contracts where project_id=pid and kind='agency-work-amendment';
   insert into public.spry_wl_contracts(project_id,agency_id,kind,version,title,body,p4_work_amendment) values(pid,p.agency_id,'agency-work-amendment',ver,'Negotiated agency work-order addendum','WKYS project '||pid::text||'. Prior compensation USD cents: '||p.wholesale_cents||'. Revised total USD cents: '||proposed||'. Unchanged deposit cents: '||p.p4_deposit_cents||'. Revised final balance cents: '||(proposed-p.p4_deposit_cents)||'. Revised due: '||new_due||'. This clarification is within the existing signed customer scope; no customer contract, retail price, prior payment or separately authorized expense cap is changed. No additional work or revised compensation is authorized before acceptance. Existing confidentiality, security, QA, handover, invoice and termination obligations remain in force.'||E'\n\n'||(candidate->>'brief'),terms) returning id into x;
  end if;
  insert into public.spry_wl_audit(actor,action,target) values(u,p_action,x); return jsonb_build_object('ok',true,'id',x);
 end if;
 if p_action in ('contract_issue','contract_accept') then
  select * into c from public.spry_wl_contracts where id=(p_data->>'id')::uuid and kind='agency-work-amendment';
  if c.id is not null then
   select * into p from public.spry_wl_projects where id=c.project_id for update;
   select * into c from public.spry_wl_contracts where id=c.id for update;
   if c.p4_work_amendment_applied_at is not null then
    if p_action='contract_accept' and spry_private.wl_agency(p.agency_id,true) and exists(select 1 from public.spry_wl_acceptances where contract_id=c.id and user_id=u) then return jsonb_build_object('ok',true,'id',c.id); end if;
    raise exception 'Executed amendment immutable';
   end if;
   terms:=c.p4_work_amendment; proposed:=(terms->>'compensation_cents')::bigint; new_due:=(terms->>'due')::date;
   if not coalesce(enabled,false) or c.agency_id is distinct from p.agency_id or terms is null or not spry_private.p4_work_amendment_ready(p,proposed) or p.wholesale_cents is distinct from (terms->>'prior_compensation_cents')::bigint or p.p4_deposit_cents is distinct from (terms->>'deposit_cents')::bigint or p.due is distinct from (terms->>'prior_due')::date or encode(sha256(convert_to(p.brief,'UTF8')),'hex') is distinct from terms->>'prior_brief_sha256' or new_due<current_date then raise exception 'Stale amendment, payment or cost evidence; withdraw and review'; end if;
   if p_action='contract_issue' then
    if not f or not spry_private.wl_agreements(p.agency_id,p.id) or (p_data->>'scope_confirmed')::boolean is not true then raise exception 'Founder, current agreements and masked scope confirmation required'; end if;
    return spry_private.wl_action_before_negotiated_amendments(p_action,p_data);
   end if;
   if not spry_private.wl_agency(p.agency_id,true) or (p_data->>'agree')::boolean is not true then raise exception 'Authorized agency acceptance required' using errcode='42501'; end if;
   result:=spry_private.wl_action_before_negotiated_amendments(p_action,p_data);
   if not spry_private.wl_agreements(p.agency_id,p.id) then raise exception 'All current agreements must be accepted'; end if;
   select version,margin_bps into pv,mb from public.spry_blueprint_policy_versions order by version desc limit 1;
   update public.spry_wl_projects set wholesale_cents=proposed,due=new_due,brief=brief||E'\n\nAccepted work-order addendum:\n'||(terms->>'scope'),p4_policy_version=pv,p4_margin_bps=mb where id=p.id;
   update public.spry_wl_contracts set p4_work_amendment_applied_at=now() where id=c.id;
   insert into public.spry_wl_audit(actor,action,target) values(u,'work_amendment_applied',c.id);
   return result;
  end if;
 end if;
 -- Pending issued addendum pauses new financial/QA work even for the founder. Emergency revocation and withdrawal remain available.
 if p_action in ('item_create','expense_authorize','expense_submit','work_final_approve','handover_close','file_begin','assign') then pid:=(p_data->>'project_id')::uuid;
 elsif p_action='item_state' then select project_id into pid from public.spry_wl_items where id=(p_data->>'id')::uuid;
 elsif p_action in ('file_review','publish') then select project_id into pid from public.spry_wl_files where id=(p_data->>'id')::uuid; end if;
 if pid is not null then
  perform 1 from public.spry_wl_projects where id=pid for update;
  if exists(select 1 from public.spry_wl_contracts where project_id=pid and kind='agency-work-amendment' and state='issued' and p4_work_amendment_applied_at is null) then raise exception 'Pending negotiated amendment must be accepted or withdrawn'; end if;
 end if;
 return spry_private.wl_action_before_negotiated_amendments(p_action,p_data);
end $$;
revoke all on function public.spry_wl_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.spry_wl_action(text,jsonb) to authenticated;
commit;
