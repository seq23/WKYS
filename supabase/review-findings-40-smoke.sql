-- Rollback-only PostgreSQL regression for review-findings-40.sql. No provider calls or real payments.
-- Proves 40 findings are recorded as a review receipt and kept on a held draft, and 41 are still refused.
begin;
do $$
declare c uuid;w uuid;o uuid;j public.spry_automation_jobs%rowtype;k uuid;used bigint;rid uuid;finish_result text;em text:=gen_random_uuid()::text||'@example.invalid';h text:=repeat('a',64);
 prop_h text:=encode(sha256(convert_to('','UTF8')),'hex');
 rep text:=repeat('Synthetic Blueprint report line for the forty findings smoke test. ',4);
 many jsonb;too_many jsonb;verdict jsonb;review text;founder_u uuid:=gen_random_uuid();pub uuid;arev integer;
begin
 if not coalesce((select paused from public.spry_automation_settings where id for update),false) or exists(select 1 from public.spry_automation_jobs where state='running') then raise exception 'pause and drain automation before forty-findings smoke';end if;
 select coalesce(sum(reserved_microusd),0) into used from public.spry_ai_reservations where created_at>now()-interval '24 hours';
 update public.spry_ai_budget set daily_microusd=used+100000000,assessment_microusd=100000000 where id;
 insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate) values
  ('blueprint_generation','anthropic','synthetic-writer',true,5,20),('independent_review','gemini','synthetic-checker',true,4,18)
  on conflict(role) do update set provider=excluded.provider,model=excluded.model,enabled=true,input_rate=excluded.input_rate,output_rate=excluded.output_rate;
 update public.spry_ai_operations set paused=false where id;
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic forty-findings fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 update public.spry_assessments set status='submitted',ai_consent_at=now() where client_id=w;
 perform public.spry_scan_jobs();
 select id into k from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text;
 update public.spry_automation_jobs set available_at='-infinity' where id=k;
 update public.spry_automation_settings set paused=false where id;
 select * into j from public.spry_claim_job();if j.id is distinct from k then raise exception 'claim failed';end if;
 if public.spry_begin_assessment_job(k,j.lease_id) is null then raise exception 'start failed';end if;
 select jsonb_agg(jsonb_build_object('section','Section '||n,'issue',repeat('long finding ',80))) into many from generate_series(1,40) n;
 too_many:=many||jsonb_build_array(jsonb_build_object('section','Section 41','issue','one too many'));
 verdict:=jsonb_build_object('version',1,'verdict','fail','findings',many);
 rid:=public.spry_reserve_assessment_provider('gemini','draft_review','synthetic-checker',1000,3000,k,j.lease_id,null,null,null);
 if rid is null then raise exception 'review reservation refused';end if;
 if not public.spry_record_assessment_usage(rid,'received',1000,1600) then raise exception 'usage not recorded';end if;
 if public.spry_record_assessment_review(rid,h,prop_h,false,jsonb_set(verdict,'{findings}',too_many)) is not null then raise exception '41 findings recorded';end if;
 if public.spry_record_assessment_review(rid,h,prop_h,false,verdict) is distinct from rid then raise exception '40 findings refused';end if;
 if (select jsonb_array_length(r.verdict->'findings') from public.spry_assessment_reviews r where r.id=rid)<>40 then raise exception 'stored review lost findings';end if;
 review:=jsonb_build_object('version',1,'verdict','fail','findings',many,'repairs',1,'writer_calls',3)::text;
 if length(review)<=16000 then raise exception 'fixture review is not over the old limit';end if;
 begin
  perform public.spry_finish_assessment_job(k,j.lease_id,'failed','REVIEW_UNRESOLVED',rep,review,too_many);
  raise exception '41 findings finished';
 exception when others then if sqlerrm<>'invalid assessment findings' then raise;end if;
 end;
 finish_result:=public.spry_finish_assessment_job(k,j.lease_id,'failed','REVIEW_UNRESOLVED',rep,review,many);
 if finish_result<>'failed' then raise exception 'finish with 40 findings returned %',finish_result;end if;
 if (select jsonb_array_length((a.ai_review::jsonb)->'findings') from public.spry_assessments a where a.client_id=w) is distinct from 40 then raise exception 'held draft lost findings';end if;
 -- The same findings reach the founder's exception record: from the failed job, and from a rejected publication review.
 if (select jsonb_array_length(e.details->'findings') from public.spry_assessment_exceptions e where e.client_id=w and e.code='REVIEW_UNRESOLVED') is distinct from 40 then raise exception 'job exception lost findings';end if;
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at)
 values(founder_u,'authenticated','authenticated',founder_u::text||'@example.invalid',now(),now(),now());
 insert into public.spry_founders(user_id) values(founder_u);
 insert into public.spry_blueprint_owners(user_id) values(founder_u);
 select revision into arev from public.spry_assessments where client_id=w;
 pub:=public.spry_reserve_assessment_provider('gemini','publication_review','synthetic-checker',1000,3000,null,null,w,arev,founder_u);
 if pub is null then raise exception 'publication review reservation refused';end if;
 if not public.spry_record_assessment_usage(pub,'received',1000,1600) then raise exception 'publication usage not recorded';end if;
 if public.spry_record_assessment_review(pub,h,prop_h,false,verdict) is distinct from pub then raise exception 'publication review with 40 findings refused';end if;
 if (select jsonb_array_length(e.details->'findings') from public.spry_assessment_exceptions e where e.event_key='review:'||pub::text) is distinct from 40 then raise exception 'publication exception lost findings';end if;
end $$;
rollback;
