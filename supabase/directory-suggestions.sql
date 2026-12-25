-- "Suggest a workflow" on /directory (her ask, 25 Dec 2026). A visitor's words and an optional email go into a review
-- queue that only the founder reads. Nothing is ever published from this table. Additive and re-runnable.
begin;

create table if not exists public.spry_directory_suggestions(
 id uuid primary key,
 suggestion text not null check (length(suggestion) between 3 and 600),
 email text check (email is null or length(email) between 3 and 254),
 is_test boolean not null default false,
 status text not null default 'new' check (status in ('new','done')),
 created_at timestamptz not null default now()
);
alter table public.spry_directory_suggestions enable row level security;
revoke all on table public.spry_directory_suggestions from public,anon,authenticated;
grant select,insert on table public.spry_directory_suggestions to service_role;
-- The founder's review queue: read, mark done, delete (deleting is how an email address is erased). Founders only.
grant select,delete on table public.spry_directory_suggestions to authenticated;
grant update(status) on table public.spry_directory_suggestions to authenticated;
drop policy if exists directory_suggestions_founder on public.spry_directory_suggestions;
create policy directory_suggestions_founder on public.spry_directory_suggestions for all to authenticated
 using(exists(select 1 from public.spry_founders where user_id=(select auth.uid())))
 with check(exists(select 1 from public.spry_founders where user_id=(select auth.uid())));

-- The existing public spam guard (hostile-hardening.sql) with its own budget for suggestions, so a flood of
-- suggestions can never use up the budget of the inquiry and one-pager forms: 5 an hour per visitor, 60 an hour in all.
create or replace function public.spry_public_rate(p_scope text,p_key text) returns boolean language plpgsql security invoker set search_path='' as $$ declare b timestamptz:=date_trunc('hour',now()); a integer; total integer; max_local integer; max_global integer; begin
 if p_scope not in ('capture','checkout','email_login','suggest') or p_key !~ '^[0-9a-f]{64}$' then return false;end if;
 max_local:=case p_scope when 'capture' then 20 when 'checkout' then 10 when 'suggest' then 50 else 8 end;max_global:=case p_scope when 'capture' then 300 when 'suggest' then 60 else 100 end;
 perform pg_advisory_xact_lock(hashtextextended(p_scope,73945106));
 delete from public.spry_public_rate_counters where scope=p_scope and bucket<now()-interval '2 days';
 select hits into a from public.spry_public_rate_counters where scope=p_scope and key_hash=p_key and bucket=b;
 select hits into total from public.spry_public_rate_counters where scope=p_scope and key_hash='global' and bucket=b;
 if coalesce(a,0)>=max_local or coalesce(total,0)>=max_global then return false;end if;
 insert into public.spry_public_rate_counters(scope,key_hash,bucket,hits) values(p_scope,p_key,b,1),(p_scope,'global',b,1) on conflict(scope,key_hash,bucket) do update set hits=spry_public_rate_counters.hits+1;return true;
end $$;
revoke all on function public.spry_public_rate(text,text) from public,anon,authenticated;grant execute on function public.spry_public_rate(text,text) to service_role;

-- One call: a repeat of the same submission is 'saved' once, over the limit is 'limited' (nothing stored).
create or replace function public.spry_directory_suggest(p_id uuid,p_key text,p_text text,p_email text,p_test boolean) returns text language plpgsql security invoker set search_path='' as $$ begin
 if exists(select 1 from public.spry_directory_suggestions where id=p_id) then return 'saved';end if;
 if not public.spry_public_rate('suggest',p_key) then return 'limited';end if;
 insert into public.spry_directory_suggestions(id,suggestion,email,is_test) values(p_id,p_text,nullif(p_email,''),coalesce(p_test,false)) on conflict(id) do nothing;
 return 'saved';
end $$;
revoke all on function public.spry_directory_suggest(uuid,text,text,text,boolean) from public,anon,authenticated;grant execute on function public.spry_directory_suggest(uuid,text,text,text,boolean) to service_role;

insert into public.spry_schema_version(migration) values('directory-suggestions') on conflict do nothing;
commit;
