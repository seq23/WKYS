-- Rollback-only PostgreSQL regression for blueprint-founder-resume.sql. No provider calls, no real payments.
-- A draft held at AI_CALLS_CAP or WRITER_CEILING is released by a founder only; anything else is refused and left alone.
begin;
do $$
declare c uuid;w uuid;o uuid;k uuid;fu uuid:=gen_random_uuid();ou uuid:=gen_random_uuid();em text:=gen_random_uuid()::text||'@example.invalid';j public.spry_automation_jobs%rowtype;
begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before founder-resume smoke';end if;
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values(fu,'authenticated','authenticated',fu::text||'@example.invalid',now(),now(),now()),(ou,'authenticated','authenticated',ou::text||'@example.invalid',now(),now(),now());
 insert into public.spry_founders(user_id) values(fu);
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic resume fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now() where client_id=w;
 perform public.spry_scan_jobs();
 select id into k from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text;
 if k is null then raise exception 'no draft job';end if;
 -- Not held: a queued job that is merely waiting is not released or changed, and a non-founder cannot release anything.
 if public.spry_founder_resume_draft(c,fu)<>'not_held' then raise exception 'a job that is not held was released';end if;
 update public.spry_automation_jobs set state='queued',error_code='AI_CALLS_CAP',available_at='infinity',ai_calls=30 where id=k;
 if public.spry_founder_resume_draft(c,ou)<>'ineligible' then raise exception 'a non-founder resumed a draft';end if;
 if public.spry_founder_resume_draft(c,null)<>'ineligible' then raise exception 'a null actor resumed a draft';end if;
 if public.spry_founder_resume_draft(gen_random_uuid(),fu)<>'ineligible' then raise exception 'an unknown contact resumed a draft';end if;
 select * into j from public.spry_automation_jobs where id=k;
 if j.available_at<>'infinity' or j.error_code<>'AI_CALLS_CAP' then raise exception 'a refused resume changed the job';end if;
 -- A closed contact is refused and left held.
 update public.spry_contacts set stage='closed' where id=c;
 if public.spry_founder_resume_draft(c,fu)<>'ineligible' then raise exception 'a closed contact resumed';end if;
 update public.spry_contacts set stage='new_inquiry' where id=c;
 -- A founder releases an AI_CALLS_CAP hold: due now, code cleared, counters untouched, one audit row, one history entry.
 if public.spry_founder_resume_draft(c,fu)<>'resumed' then raise exception 'founder resume refused';end if;
 select * into j from public.spry_automation_jobs where id=k;
 if j.state<>'queued' or j.error_code<>'' or j.available_at>now() or j.ai_calls<>30 then raise exception 'resumed job wrong: % % % %',j.state,j.error_code,j.available_at,j.ai_calls;end if;
 if (select count(*) from public.spry_funnel_audit where action='assessment_draft_resumed' and target=w and actor=fu)<>1 then raise exception 'audit row missing';end if;
 if j.attempt_history->-1->>'state'<>'resumed' or j.attempt_history->-1->>'code'<>'AI_CALLS_CAP' then raise exception 'history entry missing';end if;
 if public.spry_founder_resume_draft(c,fu)<>'not_held' then raise exception 'a released job resumed twice';end if;
 -- The writer ceiling hold is released the same way; a running job that carries a stale code is not touched.
 update public.spry_automation_jobs set state='queued',error_code='WRITER_CEILING',available_at='infinity' where id=k;
 if public.spry_founder_resume_draft(c,fu)<>'resumed' then raise exception 'writer-ceiling resume refused';end if;
 update public.spry_automation_jobs set state='running',error_code='AI_CALLS_CAP',available_at='infinity' where id=k;
 if public.spry_founder_resume_draft(c,fu)<>'not_held' then raise exception 'a running job was released';end if;
 update public.spry_automation_jobs set state='queued',error_code='MODEL_TRANSIENT',available_at='infinity' where id=k;
 if public.spry_founder_resume_draft(c,fu)<>'not_held' then raise exception 'a job held for another reason was released';end if;
end $$;
rollback;
