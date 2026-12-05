-- Pre-release corrective pass. Additive to the final P4 migration sequence.
begin;
alter table public.spry_commercial_settings add column fulfillment_access_enabled boolean not null default false;
alter table public.spry_wl_projects add column retired_implementation_order_id uuid references public.spry_orders(id);
alter table public.spry_wl_files add column p4_upload_recovery_started_at timestamptz;
-- Access to existing paid work is not a new-checkout authorization. Use durable
-- entitlement evidence here; money actions still require current wl_p4_paid evidence.
create function spry_private.wl_entitled(pid uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.spry_wl_projects p join public.spry_clients c on c.id=p.client_id where p.id=pid and c.service_tier='implementation' and p.retired_implementation_order_id is null
 and not exists(select 1 from public.spry_payment_holds h where h.client_id=c.id and h.state<>'restored')
 and (p.implementation_order_id is null or exists(select 1 from public.spry_orders o join public.spry_contacts k on k.id=o.contact_id join public.spry_financial_observations f on f.order_id=o.id where o.id=p.implementation_order_id and k.client_id=c.id and o.status='paid' and k.stage<>'closed' and o.payment_event_version=o.payment_reconciled_version and f.collected_cents=o.amount and f.refunded_cents=0 and f.dispute_state in ('none','won') and (o.blueprint_credit_order_id is null or exists(select 1 from public.spry_orders b join public.spry_financial_observations bf on bf.order_id=b.id where b.id=o.blueprint_credit_order_id and b.contact_id=o.contact_id and b.status='paid' and b.payment_event_version=b.payment_reconciled_version and bf.collected_cents=b.amount and bf.refunded_cents=0 and bf.dispute_state in ('none','won'))))))
$$;
revoke all on function spry_private.wl_entitled(uuid) from public,anon,authenticated,service_role;
create or replace function spry_private.wl_project(p_id uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.spry_wl_projects p where p.id=p_id and p.state in ('offered','accepted') and spry_private.wl_entitled(p.id) and coalesce((select fulfillment_access_enabled from public.spry_commercial_settings where id),false) and spry_private.wl_agency(p.agency_id) and (spry_private.wl_agency(p.agency_id,true) or exists(select 1 from public.spry_wl_assignments a where a.project_id=p.id and a.user_id=auth.uid() and a.active)) and spry_private.wl_agreements(p.agency_id,p.id))
$$;
revoke all on function spry_private.wl_project(uuid) from public,anon,authenticated,service_role;
create or replace function spry_private.p4_notice_people(pid uuid,side text) returns table(user_id uuid,email text) language sql stable security invoker set search_path='' as $$
 select distinct u.id,u.email from public.spry_wl_projects p join public.spry_clients c on c.id=p.client_id
 join auth.users u on u.email_confirmed_at is not null and u.email is not null and (u.banned_until is null or u.banned_until<=now())
 where p.id=pid and spry_private.wl_entitled(p.id) and coalesce((select fulfillment_access_enabled from public.spry_commercial_settings where id),false) and c.service_tier='implementation' and (
 (side='customer' and p.state='accepted' and exists(select 1 from public.spry_memberships m where m.client_id=p.client_id and m.user_id=u.id)) or
 (side in ('offer','agency') and p.state=case when side='offer' then 'offered' else 'accepted' end
 and exists(select 1 from public.spry_wl_members m join public.spry_wl_agencies a on a.id=m.agency_id where m.agency_id=p.agency_id and m.user_id=u.id and m.active and a.active and (m.role='admin' or (side='agency' and exists(select 1 from public.spry_wl_assignments s where s.project_id=p.id and s.user_id=u.id and s.active))))
 and not exists(select 1 from public.spry_memberships m where m.user_id=u.id) and not exists(select 1 from public.spry_founders f where f.user_id=u.id)))
$$;

create or replace function spry_private.wl_p4_paid(p_order uuid,p_client uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id join public.spry_clients w on w.id=c.client_id join public.spry_financial_observations f on f.order_id=o.id
 where o.id=p_order and w.id=p_client and w.service_tier='implementation' and c.stage<>'closed' and o.kind='implementation' and o.status='paid' and o.paid_at is not null and left(o.stripe_session,8)='cs_live_' and o.blueprint_test_promotion_id is null and (o.amount in (850000,1000000) or o.p4_partnership_request_id is not null) and o.payment_event_version=o.payment_reconciled_version and f.observed_at>=now()-interval '1 day' and f.collected_cents=o.amount and f.refunded_cents=0 and f.dispute_state in ('none','won') and public.spry_implementation_signature_ready(o.id) and not exists(select 1 from public.spry_payment_holds h where h.client_id=w.id and h.state<>'restored')
 and ((o.p4_partnership_request_id is not null and o.blueprint_credit_order_id is null and exists(select 1 from public.spry_commercial_settings where id and p4_structured_packet_enabled)) or (o.amount=1000000 and o.blueprint_credit_order_id is null) or (o.amount=850000 and exists(select 1 from public.spry_orders b join public.spry_financial_observations bf on bf.order_id=b.id where b.id=o.blueprint_credit_order_id and b.contact_id=o.contact_id and b.kind='assessment' and b.status='paid' and b.amount=150000 and b.paid_at is not null and b.blueprint_test_promotion_id is null and left(b.stripe_session,8)='cs_live_' and b.payment_event_version=b.payment_reconciled_version and bf.observed_at>=now()-interval '1 day' and bf.collected_cents=b.amount and bf.refunded_cents=0 and bf.dispute_state in ('none','won')))));
$$;


-- Block known customer identifiers on additional project-specific text surfaces.
-- This is an extra guard, not a guarantee of anonymity. Do not rewrite signed text.
create function spry_private.wl_known_identity_free(pid uuid,t text,relay boolean default false) returns boolean language sql stable security invoker set search_path='' as $$
 select coalesce(t is not null and t !~* '[[:alnum:]_.%+!-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}' and t !~* '(password|api[ _-]?key|secret[ _-]?key|access[ _-]?token)[[:space:]]*[:=]' and not exists(select 1 from public.spry_wl_projects p join public.spry_clients w on w.id=p.client_id left join public.spry_contacts c on c.client_id=w.id left join public.spry_agreement_acceptances a on a.order_id=p.implementation_order_id left join public.spry_wl_agencies g on g.id=p.agency_id cross join lateral unnest(array[c.name,c.company,c.email,a.signer_name,a.signer_email,w.name,split_part(c.email,'@',2),case when relay then g.name else null end]) term where p.id=pid and length(btrim(term))>=3 and strpos(lower(t),lower(btrim(term)))>0),false)
$$;
revoke all on function spry_private.wl_known_identity_free(uuid,text,boolean) from public,anon,authenticated,service_role;
alter function public.spry_wl_action(text,jsonb) set schema spry_private;
alter function spry_private.spry_wl_action(text,jsonb) rename to wl_action_before_release_hardening;
revoke all on function spry_private.wl_action_before_release_hardening(text,jsonb) from public,anon,authenticated,service_role;
create function public.spry_wl_action(p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare invited_id uuid; u uuid:=auth.uid(); f boolean:=spry_private.wl_founder(); enabled boolean; pid uuid; p public.spry_wl_projects; v public.spry_wl_files; result jsonb; i public.spry_wl_items; c public.spry_wl_contracts; begin
 if u is null or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>120000 then raise exception 'Invalid request' using errcode='42501'; end if;
 select fulfillment_access_enabled into enabled from public.spry_commercial_settings where id;
 -- Independent database emergency stop. Owner can inspect records, revoke access,
 -- and record an already-completed external payment; cannot authorize new work.
 if not coalesce(enabled,false) and not coalesce(f and (p_action in ('list','upload_recovery') or (p_action='project_state' and p_data->>'state'='revoked') or (p_action='member_set' and p_data->>'active'='false') or (p_action='item_state' and p_data->>'state'='paid')),false) then raise exception 'Fulfillment access paused; contact SPRY' using errcode='42501'; end if;
 if p_action='partner_invite_lookup' then
  if not f or not exists(select 1 from public.spry_wl_agencies where id=(p_data->>'agency_id')::uuid and active) or coalesce(p_data->>'email','') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Founder and active agency required' using errcode='42501'; end if;
  select id into invited_id from auth.users where lower(email)=lower(p_data->>'email') and deleted_at is null;
  if invited_id is not null and (exists(select 1 from public.spry_founders where user_id=invited_id) or exists(select 1 from public.spry_memberships where user_id=invited_id) or exists(select 1 from public.spry_wl_members where agency_id=(p_data->>'agency_id')::uuid and user_id=invited_id and not active)) then raise exception 'Identity conflict or revoked membership; use owner review' using errcode='42501'; end if;
  return jsonb_build_object('user_id',invited_id);
 end if;
 if p_action='project_create' and not coalesce((select p4_structured_packet_enabled from public.spry_commercial_settings where id),false) then raise exception 'Structured packet required for paid assignment'; end if;
 if p_action='relay_list' then
  result:=spry_private.wl_action_before_release_hardening(p_action,p_data);
  if not f then
   result:=jsonb_set(result,'{projects}',(select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements(coalesce(result->'projects','[]'::jsonb)) x where spry_private.wl_entitled((x->>'id')::uuid)));
   result:=jsonb_set(result,'{messages}',(select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements(coalesce(result->'messages','[]'::jsonb)) x where spry_private.wl_entitled((x->>'project_id')::uuid)));
  end if;return result;
 end if;
 if p_action='list' then
  result:=spry_private.wl_action_before_release_hardening(p_action,p_data);
  if not f then result:=jsonb_set(result,'{contracts}',(select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements(coalesce(result->'contracts','[]'::jsonb)) x where x->>'project_id' is null or spry_private.wl_entitled((x->>'project_id')::uuid)));
   result:=jsonb_set(result,'{publications}',(select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements(coalesce(result->'publications','[]'::jsonb)) x join public.spry_wl_publications r on r.id=(x->>'id')::uuid join public.spry_wl_files z on z.id=r.file_id where spry_private.wl_entitled(z.project_id)));
  end if;
  return result;
 end if;
 if p_action in ('project_state','work_response','assign','item_create','file_begin','work_final_approve','handover_close','packet_download','relay_submit','expense_authorize','expense_submit','rework_open','work_amendment_create','release_unstarted_order') then pid:=(p_data->>'project_id')::uuid;
 elsif p_action in ('item_state','relay_review') then select * into i from public.spry_wl_items where id=(p_data->>'id')::uuid;pid:=i.project_id;
 elsif p_action in ('file_review','publish','upload_recovery') or (p_action='download' and p_data->>'customer' is distinct from 'true') then select * into v from public.spry_wl_files where id=(p_data->>'id')::uuid;pid:=v.project_id;
 elsif p_action in ('publication_state','download') then select z.* into v from public.spry_wl_publications r join public.spry_wl_files z on z.id=r.file_id where r.id=(p_data->>'id')::uuid;pid:=v.project_id;
 elsif p_action='contract_create' then pid:=(p_data->>'project_id')::uuid;
 elsif p_action in ('contract_issue','contract_accept','work_amendment_withdraw') then select * into c from public.spry_wl_contracts where id=(p_data->>'id')::uuid;pid:=c.project_id; end if;
 if pid is not null then
  select * into p from public.spry_wl_projects where id=pid for update;
  if p_action='upload_recovery' then
   select * into v from public.spry_wl_files where id=v.id for update;
   if not f or v.id is null or v.state<>'uploading' or v.created_at>now()-interval '10 minutes' or exists(select 1 from public.spry_wl_files x where x.prior_id=v.id) then raise exception 'Only an abandoned upload older than ten minutes can be reconciled' using errcode='42501'; end if;
   update public.spry_wl_files set p4_upload_recovery_started_at=coalesce(p4_upload_recovery_started_at,now()) where id=v.id;
   return jsonb_build_object('id',v.id,'object_path',v.object_path,'actor',v.actor);
  end if;
  if p_action='release_unstarted_order' then
   if not f or p.implementation_order_id is null or p.state not in ('draft','declined','revoked') or p.p4_final_approved_at is not null or p.p4_handover_closed_at is not null or (p_data->>'no_work_or_liability')::boolean is not true or exists(select 1 from public.spry_wl_items where project_id=pid) or exists(select 1 from public.spry_wl_files where project_id=pid) then raise exception 'Only unstarted work without expenses, files or liabilities can be released. Otherwise reconcile manually.'; end if;
   update public.spry_wl_assignments set active=false where project_id=pid;
   update public.spry_wl_contracts set state='superseded' where project_id=pid and state in ('draft','issued');
   update public.spry_wl_projects set state='revoked',retired_implementation_order_id=implementation_order_id,implementation_order_id=null where id=pid;
   insert into public.spry_wl_audit(actor,action,target) values(u,'release_unstarted_order',pid);
   return jsonb_build_object('ok',true,'id',pid);
  end if;
  if p.retired_implementation_order_id is not null then raise exception 'Historical assignment is read-only' using errcode='42501'; end if;
  if not spry_private.wl_entitled(pid) and not coalesce(f and ((p_action='project_state' and p_data->>'state'='revoked') or (p_action='item_state' and p_data->>'state' in ('paid','rejected')) or p_action='work_amendment_withdraw' or (p_action='publication_state' and p_data->>'state'='withdrawn')),false) then raise exception 'Project payment or entitlement hold; reconcile before continuing' using errcode='42501'; end if;
  if p_action='project_state' and p_data->>'state'='closed' and p.implementation_order_id is not null and p.state='accepted' then raise exception 'Use verified handover closure'; end if;
  if p_action='publish' and p.implementation_order_id is not null and (p.state<>'accepted' or p.p4_final_approved_at is null or not spry_private.wl_p4_paid(p.implementation_order_id,p.client_id) or exists(select 1 from public.spry_wl_files n where n.prior_id=v.id)) then raise exception 'Current final reviewed version and verified payment required'; end if;
  if p_action='project_state' and p_data->>'state'='offered' and p.implementation_order_id is not null and (p.p4_packet_sha256 is null or not coalesce((select p4_structured_packet_enabled from public.spry_commercial_settings where id),false)) then raise exception 'Structured packet required before offering paid work'; end if;
  if p_action='work_final_approve' and p.implementation_order_id is not null then
   if p.p4_deposit_cents>0 and not exists(select 1 from public.spry_wl_items z where z.project_id=pid and z.p4_invoice_stage='deposit' and z.state='paid' and z.amount_cents=p.p4_deposit_cents and z.p4_payment_reference is not null) then raise exception 'Record the agreed deposit payment before final quality approval'; end if;
   if exists(select 1 from public.spry_wl_files z where z.project_id=pid and z.state='rejected' and not exists(select 1 from public.spry_wl_files n where n.prior_id=z.id)) then raise exception 'Correct rejected deliverable versions before final quality approval'; end if;
  end if;
  if p_action='handover_close' and (length(btrim(coalesce(p_data->>'evidence_reference',''))) not between 3 and 500 or p_data->>'evidence_reference' ~* '(password|api[ _-]?key|secret[ _-]?key|access[ _-]?token)[[:space:]]*[:=]') then raise exception 'Handover evidence reference required; do not include credentials'; end if;
  if p_action='publish' and v.prior_id is not null and p.p4_final_approved_at is null then raise exception 'Review replacement and final QA before publication'; end if;
  if p_action='file_begin' then
   if p_data->>'prior_id' is not null and (not exists(select 1 from public.spry_wl_files n where n.id=(p_data->>'prior_id')::uuid and n.project_id=pid and n.state in ('approved','revision','rejected')) or exists(select 1 from public.spry_wl_files n where n.prior_id=(p_data->>'prior_id')::uuid)) then raise exception 'Use the latest version; parallel replacement is not permitted'; end if;
   if not spry_private.wl_known_identity_free(pid,coalesce(p_data->>'filename','')) then raise exception 'Use a neutral filename without customer identifiers'; end if;
  end if;
  if f and p_action='item_create' and not spry_private.wl_known_identity_free(pid,coalesce(p_data->>'title','')||' '||coalesce(p_data->>'body','')) then raise exception 'Partner-facing text contains a known identity or credential; request corrected scope'; end if;
  if f and p_action='contract_create' and p_data->>'agency_id' is not null and not spry_private.wl_known_identity_free(pid,coalesce(p_data->>'title','')||' '||coalesce(p_data->>'body','')) then raise exception 'Partner contract contains a known identity or credential'; end if;
  if p_action='relay_review' and p_data->>'state'='approved' and not spry_private.wl_known_identity_free(pid,coalesce(p_data->>'text',''),true) then raise exception 'Relay contains known identity or credential'; end if;
 end if;
 -- The old QA/deposit sequencing may already have stranded an order. Allow a
 -- founder to reopen only before final invoice/publication; keep all evidence.
 if p_action='recover_deposit_sequence' then
  if not f then raise exception 'Founder required' using errcode='42501'; end if;
  pid:=(p_data->>'project_id')::uuid;select * into p from public.spry_wl_projects where id=pid for update;
  if p.id is null or p.state<>'accepted' or p.implementation_order_id is null or p.p4_final_approved_at is null or p.p4_deposit_cents<=0 or exists(select 1 from public.spry_wl_items z where z.project_id=pid and z.p4_invoice_stage='deposit' and z.state='paid') or not spry_private.wl_entitled(pid) or exists(select 1 from public.spry_wl_items where project_id=pid and p4_invoice_stage='final' and state<>'rejected') or exists(select 1 from public.spry_wl_publications r join public.spry_wl_files z on z.id=r.file_id where z.project_id=pid) then raise exception 'Deposit recovery not eligible; reconcile manually'; end if;
  update public.spry_wl_projects set p4_final_approved_at=null where id=pid;
  insert into public.spry_wl_audit(actor,action,target) values(u,'recover_deposit_sequence',pid);return jsonb_build_object('ok',true,'id',pid);
 end if;
 result:=spry_private.wl_action_before_release_hardening(p_action,p_data);
 if p_action='handover_close' then
  update public.spry_wl_items set body=body||E'\nEvidence reference: '||btrim(p_data->>'evidence_reference') where id=(select id from public.spry_wl_items where project_id=pid and kind='handover' and state='approved' order by created_at desc,id desc limit 1);
 end if;
 if p_action='publish' and v.prior_id is not null then
  with recursive ancestors(id,prior_id) as (select x.id,x.prior_id from public.spry_wl_files x where x.id=v.prior_id union select x.id,x.prior_id from public.spry_wl_files x join ancestors a on x.id=a.prior_id), withdrawn as (update public.spry_wl_publications r set state='withdrawn' where r.file_id in (select id from ancestors) and r.state<>'withdrawn' returning r.id) insert into public.spry_wl_audit(actor,action,target) select u,'publication_superseded_by_reviewed_version',id from withdrawn;
 end if;
 return result;
end $$;
revoke all on function public.spry_wl_action(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.spry_wl_action(text,jsonb) to authenticated;
commit;
