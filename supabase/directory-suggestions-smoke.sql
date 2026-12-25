-- Rollback-only PostgreSQL regression for directory-suggestions.sql ("Suggest a workflow", her ask 25 Dec 2026).
-- Proves:
-- 1. A saved suggestion is stored once, a repeat of the same id stores nothing new, an empty email is stored as null.
-- 2. One visitor gets 5 an hour and everyone together 60; over the limit nothing is stored.
-- 3. Suggestions have their own budget: a used-up suggest budget leaves the capture budget open.
-- 4. Visitors and signed-in non-founders cannot read the queue or call the save; a founder can read, mark done, delete.
begin;
do $$
declare
 founder_u uuid:=gen_random_uuid(); other_u uuid:=gen_random_uuid();
 k constant text:=repeat('a',64);
 first_id constant uuid:='f1000000-0000-4000-8000-000000000001';
 r text; n integer;
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at)
 values(founder_u,'authenticated','authenticated',founder_u::text||'@example.invalid',now(),now(),now()),
       (other_u,'authenticated','authenticated',other_u::text||'@example.invalid',now(),now(),now());
 insert into public.spry_founders(user_id) values(founder_u);
 delete from public.spry_public_rate_counters where scope in ('suggest','capture');
 delete from public.spry_directory_suggestions;

 r:=public.spry_directory_suggest(first_id,k,'TEST weekly invoice chase','',true);
 if r<>'saved' then raise exception 'first save: %',r;end if;
 r:=public.spry_directory_suggest(first_id,k,'TEST weekly invoice chase','',true);
 if r<>'saved' then raise exception 'repeat: %',r;end if;
 select count(*) into n from public.spry_directory_suggestions where email is null and is_test and status='new';
 if n<>1 then raise exception 'stored % rows, expected 1',n;end if;

 for i in 2..5 loop
  if public.spry_directory_suggest(gen_random_uuid(),k,'TEST another task','',true)<>'saved' then raise exception 'save % refused',i;end if;
 end loop;
 if public.spry_directory_suggest(gen_random_uuid(),k,'TEST sixth task','',true)<>'limited' then raise exception 'one visitor got a sixth save';end if;
 select count(*) into n from public.spry_directory_suggestions;
 if n<>5 then raise exception 'a limited suggestion was stored: %',n;end if;

 for i in 1..55 loop
  if public.spry_directory_suggest(gen_random_uuid(),md5(i::text)||md5(i::text),'TEST flood task','',true)<>'saved' then raise exception 'global save % refused early',i;end if;
 end loop;
 if public.spry_directory_suggest(gen_random_uuid(),repeat('b',64),'TEST over the global cap','',true)<>'limited' then raise exception 'global cap not enforced';end if;
 if not public.spry_public_rate('capture',k) then raise exception 'a suggestion flood used up the capture budget';end if;

 if has_function_privilege('anon','public.spry_directory_suggest(uuid,text,text,text,boolean)','execute')
  or has_function_privilege('authenticated','public.spry_directory_suggest(uuid,text,text,text,boolean)','execute')
  or has_table_privilege('anon','public.spry_directory_suggestions','select')
  or has_table_privilege('authenticated','public.spry_directory_suggestions','insert')
 then raise exception 'a visitor can write or read the queue';end if;

 perform set_config('request.jwt.claims',json_build_object('sub',other_u,'role','authenticated')::text,true);
 set local role authenticated;
 select count(*) into n from public.spry_directory_suggestions;
 if n<>0 then raise exception 'a non-founder read % suggestions',n;end if;
 reset role;

 perform set_config('request.jwt.claims',json_build_object('sub',founder_u,'role','authenticated')::text,true);
 set local role authenticated;
 update public.spry_directory_suggestions set status='done' where id=first_id;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'founder could not mark done';end if;
 delete from public.spry_directory_suggestions where id=first_id;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'founder could not delete';end if;
 select count(*) into n from public.spry_directory_suggestions;
 if n<>59 then raise exception 'founder read % suggestions, expected 59',n;end if;
 reset role;
end $$;
rollback;
