begin;
do $$
declare tool text; u uuid; u2 uuid; w uuid; w2 uuid; c uuid; o uuid; e uuid; em text; snap jsonb:='{"version":1,"tool":"discover","goals":["Save time","Learn AI"],"level":"beginner"}'; h text:=repeat('a',64); sh text:=repeat('b',64); r jsonb;
begin
 foreach tool in array array['discover','ai-readiness-assessment','ai-ecosystem-builder','industry-ai-opportunity-audit','ai-roi-calculator','ai-time-savings-audit','build-your-ai-team'] loop
 u:=gen_random_uuid(); u2:=gen_random_uuid(); e:=gen_random_uuid(); em:=u::text||'@example.invalid'; snap:=jsonb_set(snap,'{tool}',to_jsonb(tool));
 if has_function_privilege('authenticated','public.spry_reuse_diagnostic(uuid,uuid,uuid,text,jsonb,text,integer)','EXECUTE')
 or has_table_privilege('authenticated','public.spry_diagnostic_imports','SELECT')
 or has_table_privilege('anon','public.spry_diagnostic_imports','SELECT') then raise exception 'diagnostic privilege regression'; end if;
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values(u,'authenticated','authenticated',em,now(),now(),now()),(u2,'authenticated','authenticated',u2::text||'@example.invalid',now(),now(),now());
 c:=public.spry_capture(e,em,'Synthetic diagnostic fixture','','profile',jsonb_build_object('diagnostic_reuse',jsonb_build_object('version',1,'proof_hash',h,'snapshot',snap)));
 insert into public.spry_orders(contact_id,kind,amount) values(c,'assessment',150000) returning id into o;
 w:=public.spry_apply_payment_v2(o,'smoke_'||o,150000,em,'pi_'||replace(o::text,'-',''));
 perform public.spry_claim_workspace(u);
 insert into public.spry_clients(name,service_tier) values('Other synthetic tenant','assessment') returning id into w2;
 insert into public.spry_memberships(client_id,user_id) values(w2,u2);
 insert into public.spry_assessments(client_id) values(w2);
 update public.spry_assessments set answers='{"tools":"Manual answer"}' where client_id=w;
 begin perform public.spry_reuse_diagnostic(w2,u2,e,h,snap,sh,0);raise exception 'unexpected cross-tenant success';exception when others then if sqlerrm='unexpected cross-tenant success' then raise;end if;end;
 begin perform public.spry_reuse_diagnostic(w,u,e,repeat('c',64),snap,sh,0);raise exception 'unexpected wrong proof success';exception when others then if sqlerrm='unexpected wrong proof success' then raise;end if;end;
 begin perform public.spry_reuse_diagnostic(w,u,e,h,snap,sh,1);raise exception 'unexpected stale revision success';exception when others then if sqlerrm='unexpected stale revision success' then raise;end if;end;
 r:=public.spry_reuse_diagnostic(w,u,e,h,snap,sh,0);
 if r->'answers'->>'goals' is distinct from 'Save time; Learn AI' or r->'answers'->>'tools' is distinct from 'Manual answer' or r->>'revision' is distinct from '1' then raise exception 'incorrect field merge';end if;
 if (select count(*) from public.spry_diagnostic_imports where source_event_id=e and client_id=w)<>1 then raise exception 'snapshot not recorded';end if;
 begin perform public.spry_reuse_diagnostic(w,u,e,h,snap,sh,1);raise exception 'unexpected replay success';exception when others then if sqlerrm='unexpected replay success' then raise;end if;end;
 end loop;
end $$;
rollback;
