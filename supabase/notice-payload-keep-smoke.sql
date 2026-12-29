-- Rollback-only regression for notice-payload-keep.sql: the first body of a founder alert is kept and given
-- back to the retry; only the worker holding a live lease can read or write it. No provider calls; nothing is kept.
begin;
do $$
declare n uuid; a uuid; old_lease uuid:=gen_random_uuid(); new_lease uuid:=gen_random_uuid(); first text:='{"subject":"first"}';
begin
 insert into public.spry_wl_notifications(event_key,category,state,attempts,lease,next_at) values('smoke-keep:'||gen_random_uuid(),'payment_exception','running',1,old_lease,now()+interval '10 minutes') returning id into n;
 if public.spry_keep_notice_payload(n,old_lease,null) is not null then raise exception 'SMOKE a body appeared before one was kept'; end if;
 if public.spry_keep_notice_payload(n,old_lease,first) is distinct from first then raise exception 'SMOKE the first body was not kept'; end if;
 if public.spry_keep_notice_payload(n,old_lease,'{"subject":"changed"}') is distinct from first then raise exception 'SMOKE a later body replaced the first'; end if;
 update public.spry_wl_notifications set lease=new_lease,attempts=2 where id=n;
 if public.spry_keep_notice_payload(n,old_lease,null) is not null then raise exception 'SMOKE a stale lease read the body'; end if;
 if public.spry_keep_notice_payload(n,new_lease,null) is distinct from first then raise exception 'SMOKE the retry did not get the first body'; end if;
 update public.spry_wl_notifications set next_at=now()-interval '1 second' where id=n;
 if public.spry_keep_notice_payload(n,new_lease,null) is not null then raise exception 'SMOKE an expired lease read the body'; end if;
 insert into public.spry_wl_notifications(event_key,category,state,attempts,lease,next_at) values('smoke-keep-a:'||gen_random_uuid(),'assessment_exception','running',1,old_lease,now()+interval '10 minutes') returning id into a;
 if public.spry_keep_notice_payload(a,old_lease,first) is not null then raise exception 'SMOKE the assessment path has its own store rule'; end if;
end $$;
set local role authenticated;
do $$ begin
 begin perform public.spry_keep_notice_payload(gen_random_uuid(),gen_random_uuid(),'{}');raise exception 'browser keep allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
