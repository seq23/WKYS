-- Reviewed non-binding Partnership proposal, with immutable scope/price and a private response.
-- No order, signature, payment or fulfillment authorization is created here.
begin;
alter table public.spry_corporate_requests add column p4_quote jsonb,
 add column p4_quote_hash text check(p4_quote_hash ~ '^[a-f0-9]{64}$'),
 add column p4_quote_state text check(p4_quote_state in ('offered','agreement_requested','declined','withdrawn')),
 add column p4_quote_response_at timestamptz,
 add constraint p4_quote_fields_consistent check((p4_quote is null and p4_quote_hash is null and p4_quote_state is null and p4_quote_response_at is null) or (p4_quote is not null and p4_quote_hash is not null and p4_quote_state is not null));
create function public.spry_p4_issue_partnership_quote(p_id uuid,p_revision integer,p_amount bigint,p_cost bigint,p_scope jsonb,p_valid_until date,p_actor uuid) returns text language plpgsql security invoker set search_path='' as $$
declare r public.spry_corporate_requests; mb integer; pv integer; q jsonb; h text; k text; v text; begin
 if not exists(select 1 from public.spry_founders where user_id=p_actor) or not exists(select 1 from auth.users where id=p_actor and email_confirmed_at is not null) then raise exception 'Verified founder required' using errcode='42501'; end if;
 select * into r from public.spry_corporate_requests where id=p_id for update;
 if r.id is null or r.offer<>'partnership' or r.status<>'approved_for_discussion' or r.revision is distinct from p_revision or r.p4_quote is not null or r.purchase_role<>'authorized_signer' or not exists(select 1 from public.spry_corporate_request_reviews x where x.request_id=r.id and x.next_revision=r.revision and x.new_status='approved_for_discussion' and x.note like 'Founder-attested discovery call completed ____-__-__. Scope review only; no quote, agreement, charge or fulfillment authorization.%') then raise exception 'Current authorized Partnership discovery record required'; end if;
 if p_amount is null or p_amount not between 2500000 and 1000000000 or p_cost is null or p_cost<0 or p_cost>p_amount or p_valid_until is null or p_valid_until<(now() at time zone 'UTC')::date or p_valid_until>(now() at time zone 'UTC')::date+30 then raise exception 'Invalid price, cost or expiry'; end if;
 select version,margin_bps into pv,mb from public.spry_blueprint_policy_versions order by version desc limit 1;
 if pv is null or p_cost>floor(p_amount::numeric*(10000-mb)/10000) then raise exception 'Current margin policy requires lower costs or revised price'; end if;
 if jsonb_typeof(p_scope) is distinct from 'object' or octet_length(p_scope::text)>90000 or (select count(*) from jsonb_object_keys(p_scope))<>6 then raise exception 'Complete exact scope required'; end if;
 foreach k in array array['deliverables','dependencies','milestones','acceptance','exclusions','handover'] loop
  v:=p_scope->>k;
  if jsonb_typeof(p_scope->k) is distinct from 'string' or length(btrim(coalesce(v,''))) not between 20 and 3000 or v~*'(\[complete\]|\{\{|\}\}|(api[_ -]?key|secret[_ -]?key|password|access[_ -]?token)[[:space:]]*[:=])' then raise exception 'Incomplete or unsafe scope'; end if;
 end loop;
 q:=jsonb_build_object('schema',1,'request_id',r.id,'request_revision',r.revision,'amount_cents',p_amount,'forecast_cost_cents',p_cost,'margin_policy_version',pv,'margin_bps',mb,'currency','USD','scope',p_scope,'valid_until',p_valid_until,'issued_at',now(),'issued_by',p_actor);
 h:=encode(sha256(convert_to(q::text,'UTF8')),'hex');
 update public.spry_corporate_requests set p4_quote=q,p4_quote_hash=h,p4_quote_state='offered',updated_at=now() where id=r.id;
 return h;
end $$;
create function public.spry_p4_respond_partnership_quote(p_id uuid,p_hash text,p_actor uuid,p_email text,p_response text) returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.spry_corporate_requests; next_state text; begin
 if p_response is null or p_response not in ('request_agreement','decline') or not exists(select 1 from auth.users where id=p_actor and lower(email)=p_email and email_confirmed_at is not null) then raise exception 'Verified customer required' using errcode='42501'; end if;
 select * into r from public.spry_corporate_requests where id=p_id and user_id=p_actor and email=p_email for update;
 if r.id is null or r.purchase_role<>'authorized_signer' or r.offer<>'partnership' or r.p4_quote_state is distinct from 'offered' or r.p4_quote_hash is distinct from p_hash or p_hash is distinct from encode(sha256(convert_to(r.p4_quote::text,'UTF8')),'hex') or (r.p4_quote->>'valid_until')::date<(now() at time zone 'UTC')::date or (r.p4_quote->>'request_revision')::integer<>r.revision then raise exception 'Current unexpired offer required'; end if;
 next_state:=case when p_response='request_agreement' then 'agreement_requested' else 'declined' end;
 update public.spry_corporate_requests set p4_quote_state=next_state,p4_quote_response_at=now(),updated_at=now() where id=r.id;
 return true;
end $$;
create function public.spry_p4_withdraw_partnership_quote(p_id uuid,p_hash text,p_actor uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.spry_founders where user_id=p_actor) or not exists(select 1 from auth.users where id=p_actor and email_confirmed_at is not null) then raise exception 'Verified founder required' using errcode='42501';end if;
 update public.spry_corporate_requests set p4_quote_state='withdrawn',p4_quote_response_at=now(),updated_at=now() where id=p_id and p4_quote_hash=p_hash and p4_quote_state in ('offered','agreement_requested');return found;
end $$;
-- Immutable quote payload even if a service operator accidentally attempts a normal update.
create function public.spry_p4_freeze_partnership_quote() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.p4_quote is not null then
  if tg_op='DELETE' then raise exception 'Preserve issued Partnership proposal';end if;
  if new.p4_quote is distinct from old.p4_quote or new.p4_quote_hash is distinct from old.p4_quote_hash or new.user_id is distinct from old.user_id or new.email is distinct from old.email or new.revision is distinct from old.revision or new.status is distinct from old.status or new.offer is distinct from old.offer or new.scope is distinct from old.scope or new.company is distinct from old.company or new.objective is distinct from old.objective or new.purchase_role is distinct from old.purchase_role then raise exception 'Issued Partnership proposal and request are immutable';end if;
  if new.p4_quote_state is distinct from old.p4_quote_state and not ((old.p4_quote_state='offered' and new.p4_quote_state in ('agreement_requested','declined','withdrawn')) or (old.p4_quote_state='agreement_requested' and new.p4_quote_state='withdrawn')) then raise exception 'Invalid proposal state transition';end if;
  if new.p4_quote_state is not distinct from old.p4_quote_state and new.p4_quote_response_at is distinct from old.p4_quote_response_at then raise exception 'Preserve proposal response evidence';end if;
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create trigger spry_p4_freeze_partnership_quote before update or delete on public.spry_corporate_requests for each row execute function public.spry_p4_freeze_partnership_quote();
revoke all on function public.spry_p4_issue_partnership_quote(uuid,integer,bigint,bigint,jsonb,date,uuid),public.spry_p4_respond_partnership_quote(uuid,text,uuid,text,text),public.spry_p4_withdraw_partnership_quote(uuid,text,uuid),public.spry_p4_freeze_partnership_quote() from public,anon,authenticated;
grant execute on function public.spry_p4_issue_partnership_quote(uuid,integer,bigint,bigint,jsonb,date,uuid),public.spry_p4_respond_partnership_quote(uuid,text,uuid,text,text),public.spry_p4_withdraw_partnership_quote(uuid,text,uuid),public.spry_p4_freeze_partnership_quote() to service_role;
-- Reuse the immutable P3 snapshot and transaction lock. Null means unmeasured.
create function public.spry_p4_save_daily_digest(p_day date,p_provider jsonb,p_fulfillment jsonb) returns boolean language plpgsql security invoker set search_path='' as $$
declare k text; v jsonb; metrics jsonb; keys text[]:=array['active','offered','committed_cents','invoiced_cents','approved_unpaid_cents','recorded_paid_cents','awaiting_invoice_review','awaiting_quality','revoked_or_declined','reimbursement_requested_cents','reimbursement_approved_unpaid_cents','reimbursement_paid_cents']; begin
 if p_day is distinct from (now() at time zone 'UTC')::date or not exists(select 1 from public.spry_automation_settings where id and not paused) then return false;end if;
 if p_provider is not null and (jsonb_typeof(p_provider)<>'object' or octet_length(p_provider::text)>8000 or not (p_provider ? 'payouts' and p_provider ? 'refunds')) then return false;end if;
 if p_fulfillment is not null then
  if jsonb_typeof(p_fulfillment)<>'object' or octet_length(p_fulfillment::text)>4000 or (select count(*) from jsonb_object_keys(p_fulfillment))<>cardinality(keys)+1 or jsonb_typeof(p_fulfillment->'observed_at') is distinct from 'string' then return false;end if;
  foreach k in array keys loop v:=p_fulfillment->k; if jsonb_typeof(v) is distinct from 'number' or v::text !~ '^[0-9]+$' or (v::text)::numeric>9007199254740991 then return false;end if; end loop;
 end if;
 perform pg_advisory_xact_lock(73945193);
 if not exists(select 1 from public.spry_automation_settings where id and not paused) then return false;end if;
 metrics:=public.spry_p3_conversion_summary()||jsonb_build_object('measurement',public.spry_p3_measurement_summary(),'fulfillment',p_fulfillment);
 if p_provider is not null then metrics:=metrics||jsonb_build_object('provider_evidence',p_provider);end if;
 insert into public.spry_p3_daily_digest(day,metrics) values(p_day,metrics) on conflict do nothing;return found;
end $$;
revoke all on function public.spry_p4_save_daily_digest(date,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.spry_p4_save_daily_digest(date,jsonb,jsonb) to service_role;
commit;
