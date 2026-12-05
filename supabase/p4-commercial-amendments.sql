-- P4: one signed reimbursement cap per standard project; no automatic payments.
-- Existing accepted compensation and deposit/final invoice amounts remain immutable.
begin;
alter table public.spry_commercial_settings add column p4_amendments_enabled boolean not null default false;
alter table public.spry_wl_contracts add column p4_expense_limit_cents bigint check(p4_expense_limit_cents between 1 and 1000000000);
alter table public.spry_wl_items add column p4_expense_contract_id uuid references public.spry_wl_contracts(id), add column p4_expense_receipt_ref text check(p4_expense_receipt_ref ~ '^[A-Za-z0-9_.:-]{3,120}$');
create unique index spry_wl_p4_expense_receipt on public.spry_wl_items(p4_expense_receipt_ref) where p4_expense_receipt_ref is not null and state<>'rejected';
create function spry_private.p4_expense_capacity(p public.spry_wl_projects, cap bigint) returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(cap>0 and (p).p4_gross_cents>0 and (p).p4_other_cost_cents>=0 and (p).wholesale_cents+(p).p4_other_cost_cents+cap<=floor((p).p4_gross_cents::numeric*(10000-b.margin_bps)/10000),false) from public.spry_blueprint_policy_versions b order by b.version desc limit 1;
$$;
revoke all on function spry_private.p4_expense_capacity(public.spry_wl_projects,bigint) from public,anon,authenticated,service_role;
alter function public.spry_wl_action(text,jsonb) set schema spry_private;
alter function spry_private.spry_wl_action(text,jsonb) rename to wl_action_before_amendments;
revoke all on function spry_private.wl_action_before_amendments(text,jsonb) from public,anon,authenticated,service_role;
create function public.spry_wl_action(p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare f boolean:=spry_private.wl_founder(); u uuid:=auth.uid(); enabled boolean; p public.spry_wl_projects; c public.spry_wl_contracts; i public.spry_wl_items; pid uuid; x uuid; cap bigint; amt bigint; ref text; purpose text; result jsonb; s text; begin
 if u is null or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>120000 then raise exception 'Invalid request' using errcode='42501'; end if;
 select p4_amendments_enabled and p4_delivery_closeout_enabled into enabled from public.spry_commercial_settings where id;
 if p_action='amendment_options' then return jsonb_build_object('enabled',coalesce(enabled,false)); end if;
 if p_action in ('expense_authorize','expense_submit','rework_open') and not coalesce(enabled,false) then raise exception 'Amendments disabled' using errcode='42501'; end if;
 -- No generic contract creation can impersonate a bound, capped expense amendment.
 if p_action='contract_create' and p_data->>'kind'='agency-expense-amendment' then raise exception 'Use expense authorization'; end if;
 if p_action='expense_authorize' then
  if not f then raise exception 'Founder required' using errcode='42501'; end if;
  pid:=(p_data->>'project_id')::uuid; cap:=(p_data->>'cap_cents')::bigint; purpose:=btrim(coalesce(p_data->>'purpose',''));
  select * into p from public.spry_wl_projects where id=pid for update;
  if p.id is null or p.state<>'accepted' or p.p4_final_approved_at is not null or not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) or not spry_private.wl_agreements(p.agency_id,p.id) or not coalesce(spry_private.p4_expense_capacity(p,cap),false) or (p_data->>'cost_reviewed')::boolean is not true or length(purpose) not between 10 and 1000 or not spry_private.p4_relay_text_safe(purpose) then raise exception 'Current accepted work, sanitized purpose and reviewed margin capacity required'; end if;
  if exists(select 1 from public.spry_wl_contracts where project_id=pid and kind='agency-expense-amendment') then raise exception 'One capped reimbursement amendment per project; additional terms require commercial review outside this workflow'; end if;
  insert into public.spry_wl_contracts(project_id,agency_id,kind,version,title,body,p4_expense_limit_cents) values(pid,p.agency_id,'agency-expense-amendment',1,'Capped project expense reimbursement amendment','WKYS project '||pid::text||'. Approved purpose: '||purpose||'. Total additional reimbursement ceiling USD cents: '||cap::text||'. This amendment does not change agreed partner compensation, deposit or final balance. Only actual, necessary expenses incurred after execution, within this purpose and cap, are eligible. Submit unique invoice/receipt evidence without customer identity or credentials. WKYS must verify and authorize each reimbursement; no duplicate recovery, automatic payment or further scope expansion. Existing agency terms, confidentiality, data deletion, dispute and termination provisions remain in effect. No work or spending is authorized by an unsigned draft.',cap) returning id into x;
 elsif p_action='expense_submit' then
  pid:=(p_data->>'project_id')::uuid; amt:=(p_data->>'amount_cents')::bigint; ref:=btrim(coalesce(p_data->>'receipt_ref','')); purpose:=btrim(coalesce(p_data->>'purpose',''));
  select * into p from public.spry_wl_projects where id=pid for update;
  select * into c from public.spry_wl_contracts where id=(p_data->>'contract_id')::uuid and project_id=pid and agency_id=p.agency_id and kind='agency-expense-amendment' and state='issued';
  if p.id is null or p.state<>'accepted' or p.p4_final_approved_at is not null or c.id is null or c.p4_expense_limit_cents is null or not (f or (spry_private.wl_project(pid) and spry_private.wl_agency(p.agency_id,true))) or not spry_private.wl_agreements(p.agency_id,p.id) or not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) or amt is null or amt<=0 or ref !~ '^[A-Za-z0-9_.:-]{3,120}$' or length(purpose) not between 10 and 1000 or not spry_private.p4_relay_text_safe(purpose) then raise exception 'Accepted capped amendment, current payment and sanitized receipt evidence required'; end if;
  if amt+(select coalesce(sum(amount_cents),0) from public.spry_wl_items where p4_expense_contract_id=c.id and state<>'rejected')>c.p4_expense_limit_cents then raise exception 'Reimbursement cap exceeded'; end if;
  insert into public.spry_wl_items(project_id,kind,title,body,amount_cents,state,actor,p4_expense_contract_id,p4_expense_receipt_ref) values(pid,'expense','Reimbursement request',purpose,amt,'submitted',u,c.id,ref) returning id into x;
 elsif p_action='rework_open' then
  if not f then raise exception 'Founder required' using errcode='42501'; end if;
  pid:=(p_data->>'project_id')::uuid; select * into p from public.spry_wl_projects where id=pid for update;
  if p.id is null or p.state<>'accepted' or p.p4_final_approved_at is null or p.p4_handover_closed_at is not null or not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) or (p_data->>'no_payment_in_progress')::boolean is not true or (p_data->>'defect_only')::boolean is not true or not exists(select 1 from public.spry_wl_publications r join public.spry_wl_files v on v.id=r.file_id where v.project_id=pid and r.state='revision' and not exists(select 1 from public.spry_wl_files n where n.prior_id=v.id)) then raise exception 'Open customer revision, verified payment and no pending external payment required'; end if;
  -- Prior paid milestone survives; unpaid final approval is canceled, not silently reused.
  update public.spry_wl_items set state='rejected' where project_id=pid and p4_invoice_stage='final' and state not in ('paid','rejected');
  update public.spry_wl_projects set p4_final_approved_at=null where id=pid;
  insert into public.spry_wl_items(project_id,kind,title,body,state,actor) values(pid,'change','No-fee defect rework authorized','Customer requested revision. Prior QA reopened; compensation unchanged. Previously paid milestones preserved. New versions and explicit QA required before publication.','approved',u) returning id into x;
 elsif p_action='contract_issue' then
  select * into c from public.spry_wl_contracts where id=(p_data->>'id')::uuid;
  if c.kind='agency-expense-amendment' then
   select * into p from public.spry_wl_projects where id=c.project_id for update;
   if not coalesce(enabled,false) or not f or p.state<>'accepted' or p.p4_final_approved_at is not null or not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) or not coalesce(spry_private.p4_expense_capacity(p,c.p4_expense_limit_cents),false) then raise exception 'Current verified project and margin required'; end if;
  end if;
  return spry_private.wl_action_before_amendments(p_action,p_data);
 elsif p_action='item_state' then
  select * into i from public.spry_wl_items where id=(p_data->>'id')::uuid; s:=p_data->>'state';
  if i.p4_expense_contract_id is not null or (i.p4_invoice_stage='final' and s='paid') then
   select * into p from public.spry_wl_projects where id=i.project_id for update;
   select * into i from public.spry_wl_items where id=i.id for update;
   if not f or p.state<>'accepted' then raise exception 'Founder and active project required' using errcode='42501'; end if;
   if i.p4_invoice_stage='final' and s='paid' and p.p4_final_approved_at is null then raise exception 'Final quality approval required'; end if;
   if i.p4_expense_contract_id is not null then
    if not coalesce(enabled,false) then raise exception 'Amendments disabled'; end if;
    if s in ('approved','paid') and (not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) or not spry_private.wl_agreements(p.agency_id,p.id) or not exists(select 1 from public.spry_wl_contracts z where z.id=i.p4_expense_contract_id and z.project_id=p.id and z.state='issued' and coalesce(spry_private.p4_expense_capacity(p,z.p4_expense_limit_cents),false))) then raise exception 'Current payment and accepted reimbursement amendment required'; end if;
    if s='approved' and (p_data->>'receipt_reviewed')::boolean is not true then raise exception 'Review actual receipt and authorized expense purpose first'; end if;
    if s='paid' then ref:=coalesce(p_data->>'payment_reference',''); if ref !~ '^[A-Za-z0-9_.:-]{3,120}$' then raise exception 'Unique confirmed external payment reference required'; end if; update public.spry_wl_items set p4_payment_reference=ref where id=i.id; end if;
   end if;
  end if;
  return spry_private.wl_action_before_amendments(p_action,p_data);
 elsif p_action='work_final_approve' and coalesce(enabled,false) then
  pid:=(p_data->>'project_id')::uuid; select * into p from public.spry_wl_projects where id=pid for update;
  if exists(select 1 from public.spry_wl_publications r join public.spry_wl_files v on v.id=r.file_id where v.project_id=pid and r.state='revision' and not exists(select 1 from public.spry_wl_files n where n.prior_id=v.id and n.state='approved')) then raise exception 'Customer-requested revisions require approved replacement versions'; end if;
  return spry_private.wl_action_before_amendments(p_action,p_data);
 elsif p_action='list' then
  result:=spry_private.wl_action_before_amendments(p_action,p_data);
  if coalesce(enabled,false) and not f then result:=jsonb_set(result,'{items}',coalesce(result->'items','[]'::jsonb)||(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'project_id',i.project_id,'kind',i.kind,'title',i.title,'body',i.body,'amount_cents',i.amount_cents,'state',i.state,'p4_expense_contract_id',i.p4_expense_contract_id)),'[]'::jsonb) from public.spry_wl_items i where i.p4_expense_contract_id is not null and spry_private.wl_project(i.project_id))); end if;
  return result;
 else return spry_private.wl_action_before_amendments(p_action,p_data); end if;
 insert into public.spry_wl_audit(actor,action,target) values(u,p_action,x);
 return jsonb_build_object('ok',true,'id',x);
end $$;
revoke all on function public.spry_wl_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.spry_wl_action(text,jsonb) to authenticated;
commit;
