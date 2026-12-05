-- B5 isolated, rollback-only transaction fixture. Never run on production.
-- Seeds synthetic approved scope/signature rows to exercise the payment transaction,
-- not to attest real publication, counsel approval, or provider acceptance.
begin;
do $$
declare u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); w uuid; other_w uuid; c uuid; o uuid; t uuid; a uuid;
 em text:=u::text||'@example.invalid'; suffix text:=replace(u::text,'-','');
 sid uuid:=gen_random_uuid(); doc uuid:=gen_random_uuid(); fixture_body text:=repeat('Synthetic nonbinding agreement fixture. ',3);
 session_id text:='cs_live_'||suffix; intent text:='pi_'||suffix; event_id text:='evt_'||suffix;
 rejected boolean:=false;
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values(u,'authenticated','authenticated',em,now(),now(),now()),(v,'authenticated','authenticated',v::text||'@example.invalid',now(),now(),now());
 insert into public.spry_clients(name,service_tier) values('Synthetic B5 buyer','assessment') returning id into w;
 insert into public.spry_clients(name,service_tier) values('Synthetic B5 other','implementation') returning id into other_w;
 insert into public.spry_memberships(client_id,user_id) values(w,u),(other_w,v);
 insert into public.spry_systems(client_id,title,status) values(w,'Synthetic system','planned'),(other_w,'Other system','planned');
 insert into public.spry_contacts(email,name,source,client_id) values(em,'Synthetic B5 buyer','fixture',w) returning id into c;
 insert into public.spry_orders(contact_id,kind,amount,status,paid_at) values(c,'assessment',150000,'paid',now());
 insert into public.spry_assessments(client_id,status,proposal_approved,proposal,revision) values(w,'published',true,'Synthetic approved scope',1);
 -- Only enable the template inside this rollback-only fixture. Do not start workers.
 update public.spry_launch_settings set started_at=now()-interval '1 minute' where id;
 update public.spry_campaign_templates set enabled=true where kind='implementation_welcome';
 o:=public.spry_upgrade_order(c,1,u);
 insert into public.spry_agreement_templates(kind,version,body,body_hash,published_by,counsel_reference)
 select 'implementation',coalesce(max(version),0)+1,fixture_body,encode(sha256(convert_to(fixture_body,'UTF8')),'hex'),u,'SYNTHETIC ROLLBACK ONLY' from public.spry_agreement_templates where kind='implementation' returning id into t;
 if not public.spry_accept_agreement(o,t,u,'Synthetic buyer',em,'Synthetic approved scope') then raise exception 'acceptance failed'; end if;
 begin perform public.spry_apply_checkout_event(o,session_id,850000,em,intent,event_id);
 exception when raise_exception then if sqlerrm<>'verified live implementation signature required' then raise; end if; rejected:=true; end;
 if not rejected or (select service_tier from public.spry_clients where id=w)<>'assessment' then raise exception 'unsigned payment upgraded tier'; end if;
 select id into a from public.spry_agreement_acceptances where order_id=o;
 insert into public.spry_external_signatures(id,order_id,contact_id,kind,template_id,signer_name,signer_email,state,created_by,acceptance_id,source_sha256,provider_document_id,verified_at,archive_path,archive_sha256,archive_bytes,provider_snapshot)
 values(sid,o,c,'implementation',t,'Synthetic buyer',em,'completed',u,a,repeat('a',64),doc,now(),'signwell/'||sid::text||'/'||doc::text||'.pdf',repeat('b',64),150,jsonb_build_object('id',doc,'status','completed','test_mode',false,'metadata',jsonb_build_object('wkys_order',o,'wkys_acceptance',a,'wkys_source_sha256',repeat('a',64))));
 perform public.spry_prepare_signed_checkout(o);
 if (select service_tier from public.spry_clients where id=w)<>'assessment' then raise exception 'signed-only upgraded tier'; end if;
 if exists(select 1 from public.spry_lifecycle_eligible where contact_id=c and kind='implementation_welcome') then raise exception 'signed-only customer eligible for paid welcome'; end if;
 perform set_config('spry.b5.u',u::text,true); perform set_config('spry.b5.w',w::text,true); perform set_config('spry.b5.other',other_w::text,true);
 perform set_config('spry.b5.order',o::text,true); perform set_config('spry.b5.contact',c::text,true); perform set_config('spry.b5.email',em,true);
 perform set_config('spry.b5.session',session_id,true); perform set_config('spry.b5.intent',intent,true); perform set_config('spry.b5.event',event_id,true);
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('spry.b5.u'),true),set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('spry.b5.u'),'role','authenticated','aal','aal1')::text,true);
do $$ begin
 if exists(select 1 from public.spry_systems where client_id in(current_setting('spry.b5.w')::uuid,current_setting('spry.b5.other')::uuid)) then raise exception 'signed-only or cross-tenant access'; end if;
end $$;
reset role;
do $$ declare o uuid:=current_setting('spry.b5.order')::uuid; w uuid:=current_setting('spry.b5.w')::uuid; r jsonb; replay jsonb; rejected boolean:=false; begin
 begin perform public.spry_apply_checkout_event(o,current_setting('spry.b5.session'),1000000,current_setting('spry.b5.email'),current_setting('spry.b5.intent'),current_setting('spry.b5.event')); exception when raise_exception then if sqlerrm<>'payment mismatch' then raise; end if; rejected:=true; end;
 if not rejected then raise exception 'wrong amount accepted'; end if;
 update public.spry_orders set stripe_session=current_setting('spry.b5.session') where id=o;
 r:=public.spry_apply_checkout_event(o,current_setting('spry.b5.session'),850000,current_setting('spry.b5.email'),current_setting('spry.b5.intent'),current_setting('spry.b5.event'));
 replay:=public.spry_apply_checkout_event(o,current_setting('spry.b5.session'),850000,current_setting('spry.b5.email'),current_setting('spry.b5.intent'),current_setting('spry.b5.event'));
 if r is distinct from replay or r->>'state'<>'applied' or r->>'workspace'<>w::text then raise exception 'payment replay mismatch'; end if;
 replay:=public.spry_apply_checkout_event(o,current_setting('spry.b5.session'),850000,current_setting('spry.b5.email'),current_setting('spry.b5.intent'),current_setting('spry.b5.event')||'Second');
 if r is distinct from replay then raise exception 'same payment under second event changed activation'; end if;
 if (select count(*) from public.spry_funnel_audit where target=w and action='payment_implementation')<>1 then raise exception 'duplicate activation audit'; end if;
 if (select service_tier from public.spry_clients where id=w)<>'implementation' then raise exception 'paid tier missing'; end if;
 if (select stage from public.spry_contacts where id=current_setting('spry.b5.contact')::uuid)<>'implementation' then raise exception 'contact activation missing'; end if;
 if (select count(*) from public.spry_lifecycle_eligible where contact_id=current_setting('spry.b5.contact')::uuid and kind='implementation_welcome' and dedupe_key=current_setting('spry.b5.contact')||':implementation_welcome:once')<>1 then raise exception 'paid welcome eligibility missing or duplicated'; end if;
end $$;
set local role authenticated;
do $$ begin
 if not exists(select 1 from public.spry_systems where client_id=current_setting('spry.b5.w')::uuid) then raise exception 'paid implementation access missing'; end if;
 if exists(select 1 from public.spry_systems where client_id=current_setting('spry.b5.other')::uuid) then raise exception 'cross-tenant access'; end if;
end $$;
reset role;
rollback;
