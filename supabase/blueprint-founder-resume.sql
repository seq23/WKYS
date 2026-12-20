-- WKYS: a founder can put a held Blueprint draft back to work (founder walk 27, her words 20 Dec 2026: "i dont want cost to
-- block a blueprint"). A draft job is held, never failed, in two ways: AI_CALLS_CAP (#239: state queued, available_at infinity;
-- blueprint-no-call-cap.sql stopped making new ones but did not release old ones) and WRITER_CEILING (a writing run that saved no new
-- step, or 20 pauses). spry_queue_assessment_draft answers 'already_queued' to any queued job, so the console's "Queue AI draft"
-- button never released one. This adds ONE new function: it releases only a held draft (queued, a held code, available_at infinity)
-- for a founder, with the same eligibility the queue function checks (paid or comped order, consent, not suspended, not closed),
-- and writes an audit row and an attempt-history entry. No limit, price, counter or budget changes (the database budget stays the
-- only stop). Anything else returns 'not_held' or 'ineligible' and changes nothing. Additive and re-runnable.
begin;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
create or replace function public.spry_founder_resume_draft(p_contact uuid,p_actor uuid) returns text language plpgsql security invoker set search_path='' as $$
declare c public.spry_contacts%rowtype; j public.spry_automation_jobs%rowtype; begin
 if p_actor is null or p_contact is null or not exists(select 1 from public.spry_founders where user_id=p_actor) then return 'ineligible';end if;
 select * into c from public.spry_contacts where id=p_contact;
 if not found or c.client_id is null then return 'ineligible';end if;
 select * into j from public.spry_automation_jobs where kind='assessment_draft' and dedupe_key='draft-v2:'||c.client_id::text for update;
 if not found or j.contact_id<>c.id then return 'ineligible';end if;
 if j.state<>'queued' or j.error_code not in ('AI_CALLS_CAP','WRITER_CEILING') or j.available_at<>'infinity' then return 'not_held';end if;
 if c.stage='closed'
  or not exists(select 1 from public.spry_assessments a where a.client_id=c.client_id and a.status in ('submitted','review') and a.ai_consent_at is not null)
  or not exists(select 1 from public.spry_clients w where w.id=c.client_id and w.service_tier<>'suspended')
  or not exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status in ('paid','comped')) then return 'ineligible';end if;
 update public.spry_automation_jobs set error_code='',available_at=now(),lease_id=null,lease_until=null,attempt_started=false,updated_at=now(),
  attempt_history=attempt_history||jsonb_build_array(jsonb_build_object('attempt',j.attempts,'state','resumed','code',j.error_code,'at',clock_timestamp(),'findings','[]'::jsonb))
  where id=j.id;
 insert into public.spry_funnel_audit(actor,action,target) values(p_actor,'assessment_draft_resumed',c.client_id);
 return 'resumed';
end $$;
revoke all on function public.spry_founder_resume_draft(uuid,uuid) from public,anon,authenticated;
grant execute on function public.spry_founder_resume_draft(uuid,uuid) to service_role;
insert into public.spry_schema_version(migration) values('blueprint-founder-resume') on conflict do nothing;
commit;
