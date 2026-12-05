-- Run only on a disposable database after all ordered migrations. Rollback only.
begin;
do $$
declare owner_id uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid(); rid uuid:=gen_random_uuid(); h text; d date:=(now() at time zone 'UTC')::date; mb integer; n bigint; scope jsonb:='{"deliverables":"Implement approved synthetic workflow and documented outputs.","dependencies":"Customer supplies approved synthetic inputs and test environment.","milestones":"First test, reviewed deliverable and handover after acceptance.","acceptance":"All documented synthetic tests pass and evidence is reviewed.","exclusions":"No unapproved subscriptions, work or external access.","handover":"Supply reproducible configuration and operator instructions."}';
begin
 if has_function_privilege('anon','public.spry_p4_issue_partnership_quote(uuid,integer,bigint,bigint,jsonb,date,uuid)','EXECUTE') or has_function_privilege('authenticated','public.spry_p4_respond_partnership_quote(uuid,text,uuid,text,text)','EXECUTE') or has_function_privilege('authenticated','public.spry_p4_save_daily_digest(date,jsonb,jsonb)','EXECUTE') then raise exception 'Private RPC exposed';end if;
 insert into auth.users(id,email,email_confirmed_at) values(owner_id,owner_id||'@example.invalid',now()),(buyer,buyer||'@example.invalid',now()),(stranger,stranger||'@example.invalid',now());
 insert into public.spry_founders(user_id) values(owner_id);
 insert into public.spry_corporate_requests(id,user_id,email,company,offer,scope,purchase_role,objective,no_purchase_ack,privacy_ack,status,revision) values(rid,buyer,buyer||'@example.invalid','Synthetic Company','partnership','business','authorized_signer','Synthetic requirements only for isolated verification.',true,true,'approved_for_discussion',2);
 begin perform public.spry_p4_issue_partnership_quote(rid,2,2500000,0,scope,d+7,owner_id);raise exception using errcode='Z0001',message='Missing discovery accepted';exception when raise_exception then null;end;
 insert into public.spry_corporate_request_reviews(request_id,actor,previous_status,new_status,previous_revision,next_revision,note) values(rid,owner_id,'in_review','approved_for_discussion',1,2,'Founder-attested discovery call completed '||d::text||'. Scope review only; no quote, agreement, charge or fulfillment authorization. Synthetic review.');
 select count(*) into n from public.spry_orders;
 select margin_bps into mb from public.spry_blueprint_policy_versions order by version desc limit 1;
 if mb is null then raise exception 'Policy required';end if;
 begin perform public.spry_p4_issue_partnership_quote(rid,2,2499999,0,scope,d+7,owner_id);raise exception using errcode='Z0001',message='Under minimum';exception when raise_exception then null;end;
 if mb>0 then begin perform public.spry_p4_issue_partnership_quote(rid,2,2500000,2500000,scope,d+7,owner_id);raise exception using errcode='Z0001',message='Below margin';exception when raise_exception then null;end;end if;
 begin perform public.spry_p4_issue_partnership_quote(rid,2,2500000,0,scope,d+7,stranger);raise exception using errcode='Z0001',message='Nonfounder accepted';exception when insufficient_privilege then null;end;
 h:=public.spry_p4_issue_partnership_quote(rid,2,2500000,0,scope,d+7,owner_id);
 if h !~ '^[a-f0-9]{64}$' then raise exception 'Invalid proposal hash';end if;
 begin update public.spry_corporate_requests set p4_quote=p4_quote||'{"amount_cents":2500001}' where id=rid;raise exception using errcode='Z0001',message='Mutation accepted';exception when raise_exception then null;end;
 begin perform public.spry_p4_respond_partnership_quote(rid,h,stranger,stranger||'@example.invalid','request_agreement');raise exception using errcode='Z0001',message='Cross tenant response';exception when raise_exception then null;end;
 begin perform public.spry_p4_respond_partnership_quote(rid,repeat('0',64),buyer,buyer||'@example.invalid','request_agreement');raise exception using errcode='Z0001',message='Wrong hash accepted';exception when raise_exception then null;end;
 if not public.spry_p4_respond_partnership_quote(rid,h,buyer,buyer||'@example.invalid','request_agreement') then raise exception 'Valid response failed';end if;
 if not public.spry_p4_withdraw_partnership_quote(rid,h,owner_id) then raise exception 'Withdrawal failed';end if;
 if (select count(*) from public.spry_orders)<>n then raise exception 'Proposal created an order';end if;
 update public.spry_automation_settings set paused=true where id;
 if public.spry_p4_save_daily_digest(d,null,null) then raise exception 'Pause ignored';end if;
 update public.spry_automation_settings set paused=false where id;
 if public.spry_p4_save_daily_digest(d,null,'{"untrusted":1}') then raise exception 'Unknown evidence accepted';end if;
 if not exists(select 1 from public.spry_p3_daily_digest where day=d) then
 if not public.spry_p4_save_daily_digest(d,null,null) or public.spry_p4_save_daily_digest(d,null,null) then raise exception 'Daily digest duplicate';end if;
 if not exists(select 1 from public.spry_p3_daily_digest where day=d and metrics->'fulfillment'='null'::jsonb) then raise exception 'Missing evidence presented as measured';end if;
 end if;
end $$;
rollback;
