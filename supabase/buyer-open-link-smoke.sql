-- Rollback-only regression for buyer-open-link.sql. No provider calls, no email.
-- A minted link opens once inside its window; a second press, an expired link, a forged or malformed hash never open.
begin;
do $$
declare c uuid;em text:=gen_random_uuid()::text||'@example.invalid';h1 text:=repeat('a',64);h2 text:=repeat('b',64);h3 text:=repeat('c',64);r jsonb;
begin
 c:=public.spry_capture(gen_random_uuid(),em,'Synthetic open-link fixture','','profile','{}'::jsonb);
 if not public.spry_open_link_mint(h1,c,24) then raise exception 'mint refused';end if;
 if public.spry_open_link_mint(h1,c,24) then raise exception 'the same hash must not mint twice';end if;
 if public.spry_open_link_mint('not-a-hash',c,24) or public.spry_open_link_mint(h2,gen_random_uuid(),24) or public.spry_open_link_mint(h2,c,25) or public.spry_open_link_mint(h2,c,0) then raise exception 'bad input minted';end if;
 if exists(select 1 from public.spry_open_links where token_hash='not-a-hash') then raise exception 'bad hash stored';end if;
 r:=public.spry_open_link_redeem(h1);
 if r->>'state'<>'ok' or lower(r->>'email')<>lower(em) then raise exception 'first press did not open: %',r;end if;
 r:=public.spry_open_link_redeem(h1);
 if r->>'state'<>'used' or lower(r->>'email')<>lower(em) then raise exception 'second press must be used, with the email only: %',r;end if;
 if public.spry_open_link_mint(h3,c,24) is not true then raise exception 'second mint';end if;
 update public.spry_open_links set expires_at=now()-interval '1 minute' where token_hash=h3;
 r:=public.spry_open_link_redeem(h3);
 if r->>'state'<>'expired' or lower(r->>'email')<>lower(em) then raise exception 'expired link must say expired: %',r;end if;
 if (select used_at from public.spry_open_links where token_hash=h3) is not null then raise exception 'an expired press must not spend the link';end if;
 r:=public.spry_open_link_redeem(repeat('d',64));
 if r->>'state'<>'unknown' or r ? 'email' then raise exception 'a forged hash must learn nothing: %',r;end if;
 r:=public.spry_open_link_redeem('zzz');
 if r->>'state'<>'unknown' or r ? 'email' then raise exception 'malformed hash: %',r;end if;
 if not (select relrowsecurity from pg_class where oid='public.spry_open_links'::regclass) then raise exception 'RLS off';end if;
 if has_table_privilege('anon','public.spry_open_links','select') or has_table_privilege('authenticated','public.spry_open_links','select') then raise exception 'table readable by a signed-in role';end if;
 if has_function_privilege('anon','public.spry_open_link_redeem(text)','execute') or has_function_privilege('authenticated','public.spry_open_link_mint(text,uuid,integer)','execute') then raise exception 'function callable by a signed-in role';end if;
end $$;
rollback;
