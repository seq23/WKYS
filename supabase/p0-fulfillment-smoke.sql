-- Isolated rollback-only fixture; no provider calls or financial disposition.
begin;
do $$
declare c uuid; w uuid; o uuid; u uuid:=gen_random_uuid(); other_u uuid:=gen_random_uuid(); em text:=u::text||'@example.invalid'; r jsonb;
begin
 insert into auth.users(id,email,email_confirmed_at) values(u,em,now()),(other_u,other_u::text||'@example.invalid',now());
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic intake fixture','','profile','{}'::jsonb);
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 perform public.spry_claim_workspace(u);
 if public.spry_save_p0_intake(w,other_u,0,'{}',false) is not null then raise exception 'cross-tenant intake accepted'; end if;
 r:=public.spry_save_p0_intake(w,u,0,'{"goals":"Synthetic draft"}',false);
 if r is distinct from '{"revision":1,"status":"intake"}'::jsonb or (select stage from public.spry_contacts where id=c)<>'intake_in_progress' then raise exception 'atomic draft failed'; end if;
 if public.spry_save_p0_intake(w,u,0,'{}',true) is not null then raise exception 'stale intake accepted'; end if;
 update public.spry_contacts set stage='closed' where id=c;
 if public.spry_save_p0_intake(w,u,1,'{}',true) is not null then raise exception 'closed intake accepted'; end if;
 update public.spry_contacts set stage='intake_in_progress' where id=c;
 update public.spry_clients set service_tier='suspended' where id=w;
 if public.spry_save_p0_intake(w,u,1,'{}',true) is not null then raise exception 'suspended intake accepted'; end if;
 update public.spry_clients set service_tier='assessment' where id=w;
 r:=public.spry_save_p0_intake(w,u,1,'{"goals":"Synthetic submission"}',true);
 if r is distinct from '{"revision":2,"status":"submitted"}'::jsonb or (select stage from public.spry_contacts where id=c)<>'intake_complete' or not exists(select 1 from public.spry_assessments where client_id=w and ai_consent_at is not null) then raise exception 'atomic submit failed'; end if;
 if public.spry_save_p0_intake(w,u,2,'{}',true) is not null then raise exception 'submitted intake overwritten'; end if;
 perform public.spry_scan_jobs(); perform public.spry_scan_jobs();
 if (select count(*) from public.spry_automation_jobs where dedupe_key='draft-v2:'||w::text)<>1 then raise exception 'durable intake scanner duplicate or missing'; end if;
 if has_function_privilege('anon','public.spry_save_p0_intake(uuid,uuid,integer,jsonb,boolean)','EXECUTE') or has_function_privilege('authenticated','public.spry_save_p0_intake(uuid,uuid,integer,jsonb,boolean)','EXECUTE') then raise exception 'intake RPC exposed'; end if;
end $$;
rollback;
