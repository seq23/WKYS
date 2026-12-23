-- Rollback-only PostgreSQL regression for not-a-flag.sql ("Not a real flag", her ask c1qnmy, 22 Dec 2026).
-- Proves:
-- 1. Only a signed-in Blueprint owner can mark a flag; anon and authenticated cannot run the weekly read or the save.
-- 2. A mark is record-only (the order's assessment row is unchanged) and a second click on the same flag is a no-op.
-- 3. The weekly read returns only flags marked on 2 or more DIFFERENT orders (one order marked twice does not count).
-- 4. A saved week is never read twice (not_due), and the run row exists even when nothing repeated.
-- 5. Deleting an order deletes its marks, so a customer's deletion leaves no mark behind.
begin;
set local session_replication_role=replica;
insert into public.spry_clients(id,name) values
 ('f0000000-0000-4000-8000-000000000001','TEST notflag A'),
 ('f0000000-0000-4000-8000-000000000002','TEST notflag B'),
 ('f0000000-0000-4000-8000-000000000003','TEST notflag C');
insert into public.spry_assessments(client_id,answers,status) values
 ('f0000000-0000-4000-8000-000000000001','{"buyer_family":"owner"}','submitted'),
 ('f0000000-0000-4000-8000-000000000002','{"buyer_family":"creator"}','submitted'),
 ('f0000000-0000-4000-8000-000000000003','{"buyer_family":"owner"}','submitted');
set local session_replication_role=origin;

do $$
declare
 founder_u uuid:=gen_random_uuid();
 a constant uuid:='f0000000-0000-4000-8000-000000000001';
 b constant uuid:='f0000000-0000-4000-8000-000000000002';
 c constant uuid:='f0000000-0000-4000-8000-000000000003';
 r jsonb;before_status text;n integer;
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at)
 values(founder_u,'authenticated','authenticated',founder_u::text||'@example.invalid',now(),now(),now());
 insert into public.spry_founders(user_id) values(founder_u);
 insert into public.spry_blueprint_owners(user_id) values(founder_u);

 -- 1. Nobody signed in: refused.
 begin
  perform public.spry_blueprint_not_a_flag(a,1,'review_flag:pricing:abc12345','digest','review flag · Pricing','ready_for_review');
  raise exception 'an unsigned caller marked a flag';
 exception when others then if sqlerrm not like '%owner authorization required%' then raise; end if;
 end;
 if has_function_privilege('anon','public.spry_flag_repeat_read(text)','execute') or has_function_privilege('authenticated','public.spry_flag_repeat_read(text)','execute')
  or has_function_privilege('authenticated','public.spry_flag_findings_save(text,integer,jsonb)','execute') then
  raise exception 'the weekly read or save is open to signed-in users';
 end if;
 if not has_function_privilege('service_role','public.spry_flag_repeat_read(text)','execute') then raise exception 'service_role cannot run the weekly read';end if;

 perform set_config('request.jwt.claim.sub',founder_u::text,true),
  set_config('request.jwt.claims',jsonb_build_object('sub',founder_u,'role','authenticated','aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','otp'),jsonb_build_object('method','totp')))::text,true);

 -- 2. Record only; a second click is a no-op.
 select status into before_status from public.spry_assessments where client_id=a;
 r:=public.spry_blueprint_not_a_flag(a,1,'review_flag:pricing:abc12345','digest','review flag · Pricing','ready_for_review');
 if r->>'recorded'<>'true' or (r->>'already_marked')::boolean then raise exception 'first mark not recorded: %',r;end if;
 r:=public.spry_blueprint_not_a_flag(a,1,'review_flag:pricing:abc12345','digest','review flag · Pricing','ready_for_review');
 if not (r->>'already_marked')::boolean then raise exception 'second click was not a no-op: %',r;end if;
 if (select status from public.spry_assessments where client_id=a)<>before_status then raise exception 'a mark changed the order';end if;
 if public.spry_flag_not_real_keys(a,1)<>'["review_flag:pricing:abc12345"]'::jsonb then raise exception 'marked keys wrong: %',public.spry_flag_not_real_keys(a,1);end if;

 -- A bad key, label or source is refused; an unknown order is refused.
 begin perform public.spry_blueprint_not_a_flag(a,1,'x','digest','l','s');raise exception 'short key accepted';
 exception when others then if sqlerrm not like '%flag key and label required%' then raise; end if; end;
 begin perform public.spry_blueprint_not_a_flag(a,1,'review_flag:pricing:abc12345','nonsense','l','s');raise exception 'bad source accepted';
 exception when others then if sqlerrm not like '%source must be digest or reviewer%' then raise; end if; end;
 begin perform public.spry_blueprint_not_a_flag(gen_random_uuid(),1,'review_flag:pricing:abc12345','digest','l','s');raise exception 'unknown order accepted';
 exception when others then if sqlerrm not like '%order not found%' then raise; end if; end;

 -- 3. One order is not a repeat. A second different order is. A flag marked on one order only never shows.
 perform public.spry_blueprint_not_a_flag(a,2,'review_flag:pricing:abc12345','digest','review flag · Pricing','delivered');
 perform public.spry_blueprint_not_a_flag(a,1,'held_finding:scope:99999999','reviewer','held finding · Scope','needs_qa');
 perform set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','',true);
 r:=public.spry_flag_repeat_read('2026-W52');
 if r->>'state'<>'read' or jsonb_array_length(r->'rows')<>0 then raise exception 'one order marked twice counted as a repeat: %',r;end if;
 -- (that read did not save, so the week is still open)
 perform set_config('request.jwt.claim.sub',founder_u::text,true),
  set_config('request.jwt.claims',jsonb_build_object('sub',founder_u,'role','authenticated','aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','otp'),jsonb_build_object('method','totp')))::text,true);
 perform public.spry_blueprint_not_a_flag(b,1,'review_flag:pricing:abc12345','digest','review flag · Pricing','ready_for_review');
 perform public.spry_blueprint_not_a_flag(c,1,'review_flag:pricing:abc12345','digest','review flag · Pricing','ready_for_review');
 perform set_config('request.jwt.claim.sub','',true),set_config('request.jwt.claims','',true);
 r:=public.spry_flag_repeat_read('2026-W52');
 if jsonb_array_length(r->'rows')<>1 or r->'rows'->0->>'flag_key'<>'review_flag:pricing:abc12345' or (r->'rows'->0->>'orders')::int<>3 then raise exception 'repeat read wrong: %',r;end if;
 if (r->'rows'->0->>'times')::int<>4 then raise exception 'times wrong: %',r;end if;
 if (r->>'marks_read')::int<>5 then raise exception 'marks_read wrong: %',r;end if;

 -- 4. Save, then the week is done; a bad week or rows are refused.
 begin perform public.spry_flag_repeat_read('week 52');raise exception 'bad week accepted';
 exception when others then if sqlerrm not like '%week required%' then raise; end if; end;
 begin perform public.spry_flag_findings_save('2026-W52',5,'{"a":1}'::jsonb);raise exception 'non-array rows accepted';
 exception when others then if sqlerrm not like '%rows must be an array%' then raise; end if; end;
 r:=public.spry_flag_findings_save('2026-W52',5,jsonb_build_array(jsonb_build_object('flag_key','review_flag:pricing:abc12345','source','digest','flag_label','review flag · Pricing','times',4,'orders',3,'buyer_families',jsonb_build_array('owner','creator'),'proposed_fix','Change the rule.')));
 if r->>'state'<>'saved' or (r->>'findings')::int<>1 then raise exception 'save wrong: %',r;end if;
 if public.spry_flag_repeat_read('2026-W52')->>'state'<>'not_due' then raise exception 'a saved week read twice';end if;
 if public.spry_flag_findings_save('2026-W52',5,'[]'::jsonb)->>'state'<>'not_due' then raise exception 'a saved week saved twice';end if;
 -- Nothing repeated next week: the run row still exists and the old finding stays until it is rewritten.
 r:=public.spry_flag_findings_save('2026-W53',0,'[]'::jsonb);
 if (r->>'findings')::int<>0 or (select count(*) from public.spry_flag_weekly_runs)<>2 then raise exception 'empty week not recorded: %',r;end if;
 -- A finding needs 2+ (check constraint).
 begin insert into public.spry_flag_findings(flag_key,source,flag_label,times,orders,proposed_fix,first_week,last_week) values('review_flag:x:12345678','digest','l',1,1,'f','w','w');raise exception 'one-time finding accepted';
 exception when check_violation then null; end;

 perform set_config('request.jwt.claim.sub',founder_u::text,true),
  set_config('request.jwt.claims',jsonb_build_object('sub',founder_u,'role','authenticated','aal','aal2','amr',jsonb_build_array(jsonb_build_object('method','otp'),jsonb_build_object('method','totp')))::text,true);
 r:=public.spry_flag_findings_list();
 if jsonb_array_length(r->'findings')<>1 or r->'last_run'->>'week'<>'2026-W53' then raise exception 'findings list wrong: %',r;end if;

 -- 5. An order's deletion deletes its marks.
 delete from public.spry_clients where id=b;
 select count(*) into n from public.spry_flag_not_real where client_id=b;
 if n<>0 then raise exception 'marks outlived their order';end if;
end $$;
rollback;
