-- Transactional test. No real notices or provider calls.
begin;
do $$
declare n uuid; old_lease uuid:=gen_random_uuid(); new_lease uuid:=gen_random_uuid(); legacy uuid; other uuid;
begin
 insert into public.spry_wl_notifications(event_key,category,state,attempts,lease,next_at) values('smoke-payload:'||gen_random_uuid(),'assessment_exception','running',1,old_lease,now()+interval '10 minutes') returning id into n;
 if not public.spry_bind_assessment_notice_payload(n,old_lease,'{"subject":"fixture"}') then raise exception 'initial payload bind failed'; end if;
 if public.spry_bind_assessment_notice_payload(n,old_lease,'{"subject":"changed"}') then raise exception 'payload change accepted'; end if;
 update public.spry_wl_notifications set lease=new_lease,attempts=2 where id=n;
 if public.spry_bind_assessment_notice_payload(n,old_lease,'{"subject":"fixture"}') then raise exception 'stale lease accepted'; end if;
 if not public.spry_bind_assessment_notice_payload(n,new_lease,'{"subject":"fixture"}') then raise exception 'identical retry rejected'; end if;
 update public.spry_wl_notifications set next_at=now()-interval '1 second' where id=n;
 if public.spry_bind_assessment_notice_payload(n,new_lease,'{"subject":"fixture"}') then raise exception 'expired lease accepted'; end if;
 insert into public.spry_wl_notifications(event_key,category,state,attempts,lease,next_at) values('smoke-legacy:'||gen_random_uuid(),'assessment_exception','running',2,old_lease,now()+interval '10 minutes') returning id into legacy;
 if public.spry_bind_assessment_notice_payload(legacy,old_lease,'{"subject":"fixture"}') then raise exception 'ambiguous legacy retry allowed'; end if;
 insert into public.spry_wl_notifications(event_key,category,state,attempts,lease,next_at) values('smoke-other:'||gen_random_uuid(),'daily_pipeline','running',1,old_lease,now()+interval '10 minutes') returning id into other;
 if public.spry_bind_assessment_notice_payload(other,old_lease,'{"subject":"fixture"}') then raise exception 'unrelated category accepted'; end if;
 if not exists(select 1 from public.spry_assessment_notice_payloads where notice_id=n and payload='{"subject":"fixture"}') then raise exception 'payload not persisted'; end if;
 if has_table_privilege('service_role','public.spry_assessment_notice_payloads','UPDATE') or has_table_privilege('service_role','public.spry_assessment_notice_payloads','DELETE') then raise exception 'service role can mutate payload'; end if;
end $$;
set local role authenticated;
do $$ begin
 begin perform public.spry_bind_assessment_notice_payload(gen_random_uuid(),gen_random_uuid(),'{}');raise exception 'browser bind allowed';exception when insufficient_privilege then null;end;
 begin perform 1 from public.spry_assessment_notice_payloads;raise exception 'browser payload read allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
