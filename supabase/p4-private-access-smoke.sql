-- Disposable Auth-compatible database only; never real users, email or providers.
begin;
update public.spry_commercial_settings set fulfillment_access_enabled=true where id;
do $$ declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); owner_id uuid:=gen_random_uuid(); other_owner uuid:=gen_random_uuid(); partner uuid:=gen_random_uuid(); stranger uuid:=gen_random_uuid(); buyer uuid:=gen_random_uuid(); owner_session uuid:=gen_random_uuid(); partner_session uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); msg uuid:=gen_random_uuid(); answer uuid:=gen_random_uuid(); k text; contract_id uuid; x jsonb; begin
 if has_function_privilege('anon','public.spry_wl_action(text,jsonb)','EXECUTE') or has_function_privilege('authenticated','spry_private.wl_action_before_relay(text,jsonb)','EXECUTE') or has_function_privilege('authenticated','public.spry_p4_code_email_allowed(text,text)','EXECUTE') then raise exception 'Private access boundary'; end if;
 insert into auth.users(id,email,email_confirmed_at) values(owner_id,owner_id||'@example.invalid',now()),(other_owner,other_owner||'@example.invalid',now()),(partner,partner||'@example.invalid',now()),(stranger,stranger||'@example.invalid',now()),(buyer,buyer||'@example.invalid',now());
 insert into auth.sessions(id,user_id,created_at,updated_at) values(owner_session,owner_id,now(),now()),(partner_session,partner,now(),now());
 insert into public.spry_founders(user_id) values(owner_id),(other_owner);
 insert into public.spry_clients(id,name,service_tier) values(c,'Synthetic private customer','implementation');insert into public.spry_memberships(client_id,user_id) values(c,buyer);
 insert into public.spry_wl_agencies(id,name) values(a,'Synthetic approved partner'),(b,'Synthetic unrelated partner');insert into public.spry_wl_members(agency_id,user_id,role) values(a,partner,'admin'),(b,stranger,'admin');
 insert into public.spry_wl_projects(id,client_id,agency_id,alias,brief,wholesale_cents,due,state) values(p,c,a,'Masked workflow','Build and test the routing workflow.',100,current_date,'accepted');
 foreach k in array array['agency-msa','agency-nda','agency-noncircumvention','agency-ip','agency-dpa','agency-security','agency-subcontract','agency-deletion','agency-work-order'] loop
  insert into public.spry_wl_contracts(project_id,agency_id,kind,version,title,body,state) values(case when k='agency-work-order' then p else null end,a,k,1,k,repeat('Synthetic reviewed text. ',10),'issued') returning id into contract_id;
  insert into public.spry_wl_acceptances(contract_id,user_id,signer) values(contract_id,partner,'Synthetic signer');
 end loop;
 update public.spry_commercial_settings set p4_private_code_required=true,p4_founder_email=owner_id||'@example.invalid',p4_relay_enabled=true,founder_mfa_required=true where id;
 if not public.spry_p4_code_email_allowed(owner_id||'@example.invalid','founder') or public.spry_p4_code_email_allowed(other_owner||'@example.invalid','founder') or public.spry_p4_code_email_allowed(buyer||'@example.invalid','agency') then raise exception 'Email allowlist failure';end if;
 perform set_config('request.jwt.claim.sub',owner_id::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'email',owner_id||'@example.invalid','session_id',owner_session,'aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','password')))::text,true);
 if spry_private.wl_founder() then raise exception 'Password founder allowed'; end if;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'email',owner_id||'@example.invalid','session_id',owner_session,'aal','aal1','amr',jsonb_build_array(jsonb_build_object('method','otp')))::text,true);
 if not spry_private.p4_code_session(true) or spry_private.wl_founder() then raise exception 'OTP must preserve TOTP gate';end if;
 -- Partner submits original question. No customer disclosure until approval.
 perform set_config('request.jwt.claim.sub',partner::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',partner,'email',partner||'@example.invalid','session_id',partner_session,'aal','aal1','amr',jsonb_build_array(jsonb_build_object('method','otp')))::text,true);
 if not spry_private.wl_project(p) then raise exception 'OTP partner scope missing'; end if;
 perform public.spry_wl_action('relay_submit',jsonb_build_object('project_id',p,'id',msg,'text','What format? Raw private reference sender@example.invalid'));
 if jsonb_array_length(public.spry_wl_action('list','{}')->'items')<>0 then raise exception 'Raw relay visible via generic list';end if;
 begin perform public.spry_wl_action('relay_review',jsonb_build_object('id',msg,'state','approved','text','What format?','privacy_reviewed',true));raise exception using errcode='Z0001',message='Partner moderated own message';exception when insufficient_privilege then null;end;
 -- Customer can submit, but cannot view the unreviewed partner original.
 perform set_config('request.jwt.claim.sub',buyer::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',buyer,'role','authenticated','amr',jsonb_build_array(jsonb_build_object('method','password')))::text,true);
 x:=public.spry_wl_action('relay_list','{}');if jsonb_array_length(x->'messages')<>0 then raise exception 'Pending partner message leaked';end if;
 perform public.spry_wl_action('relay_submit',jsonb_build_object('project_id',p,'id',answer,'text','PDF and Word. Contact buyer@example.invalid'));
 begin perform public.spry_wl_action('packet_download',jsonb_build_object('project_id',p));raise exception using errcode='Z0001',message='Customer received partner economics';exception when insufficient_privilege then null;end;
 -- Founder approves a sanitized version, after verifying both email OTP and MFA.
 perform set_config('request.jwt.claim.sub',owner_id::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'email',owner_id||'@example.invalid','session_id',owner_session,'aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','otp'),jsonb_build_object('method','totp')))::text,true);
 if not spry_private.wl_founder() then raise exception 'Authorized founder denied';end if;
 begin perform public.spry_wl_action('relay_review',jsonb_build_object('id',answer,'state','approved','text','buyer@example.invalid','privacy_reviewed',true));raise exception using errcode='Z0001',message='Contact information allowed';exception when raise_exception then null;end;
 perform public.spry_wl_action('relay_review',jsonb_build_object('id',msg,'state','approved','text','Which file formats are required?','privacy_reviewed',true));
 perform public.spry_wl_action('relay_review',jsonb_build_object('id',answer,'state','approved','text','PDF and Word.','privacy_reviewed',true));
 perform set_config('request.jwt.claim.sub',partner::text,true);perform set_config('request.jwt.claims',jsonb_build_object('sub',partner,'email',partner||'@example.invalid','session_id',partner_session,'aal','aal1','amr',jsonb_build_array(jsonb_build_object('method','otp')))::text,true);
 x:=public.spry_wl_action('relay_list','{}');if position('buyer@example.invalid' in x::text)>0 or position('PDF and Word.' in x::text)=0 then raise exception 'Relay masking failed';end if;
 x:=public.spry_wl_action('packet_download',jsonb_build_object('project_id',p));if x ? 'client_id' or x ? 'p4_gross_cents' or x->>'brief'<>'Build and test the routing workflow.' then raise exception 'Packet masking failed';end if;
 update public.spry_wl_members set active=false where user_id=partner;
 if jsonb_array_length(public.spry_wl_action('relay_list','{}')->'projects')<>0 or public.spry_p4_code_email_allowed(partner||'@example.invalid','agency') then raise exception 'Revoked partner retained access';end if;
end $$;
rollback;
