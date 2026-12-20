-- Additive and re-runnable. One-press "Open your Blueprint" link for the Blueprint-ready email (founder walk item 34).
-- The email carries a random 256-bit token in the URL FRAGMENT (never sent to a server by a mail scanner or a browser
-- request). Only the SHA-256 of the token is stored. Redeeming it once, within 24 hours, lets the funnel mint a fresh
-- short-lived Supabase session for that contact; an expired or used token only hands back the address so the sign-in page
-- can be filled in. Service role only. The raw token is never logged, stored by us, or put in a query string.
begin;
create table if not exists public.spry_open_links(
 token_hash text primary key check(token_hash ~ '^[0-9a-f]{64}$'),
 contact_id uuid not null references public.spry_contacts(id),
 expires_at timestamptz not null,
 used_at timestamptz,
 created_at timestamptz not null default now());
create index if not exists spry_open_links_contact_idx on public.spry_open_links(contact_id,created_at desc);
alter table public.spry_open_links enable row level security;
revoke all on public.spry_open_links from public,anon,authenticated;
grant select,insert,update,delete on public.spry_open_links to service_role;
create or replace function public.spry_open_link_mint(p_hash text,p_contact uuid,p_hours integer default 24) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' or p_contact is null or p_hours is null or p_hours not between 1 and 24 then return false;end if;
 if not exists(select 1 from public.spry_contacts where id=p_contact) then return false;end if;
 delete from public.spry_open_links where created_at<now()-interval '30 days';
 insert into public.spry_open_links(token_hash,contact_id,expires_at) values(p_hash,p_contact,now()+make_interval(hours=>p_hours)) on conflict do nothing;
 return found;
end $$;
-- ok: first use inside the window (the token is now spent). expired / used: the holder of the token gets only the address
-- back, to fill in the sign-in page. unknown: nothing.
create or replace function public.spry_open_link_redeem(p_hash text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare l public.spry_open_links%rowtype;e text;
begin
 if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('state','unknown');end if;
 update public.spry_open_links set used_at=now() where token_hash=p_hash and used_at is null and expires_at>now() returning * into l;
 if found then
  select email into e from public.spry_contacts where id=l.contact_id;
  return jsonb_build_object('state','ok','email',e);
 end if;
 select * into l from public.spry_open_links where token_hash=p_hash;
 if not found then return jsonb_build_object('state','unknown');end if;
 select email into e from public.spry_contacts where id=l.contact_id;
 return jsonb_build_object('state',case when l.used_at is not null then 'used' else 'expired' end,'email',e);
end $$;
revoke all on function public.spry_open_link_mint(text,uuid,integer) from public,anon,authenticated;
revoke all on function public.spry_open_link_redeem(text) from public,anon,authenticated;
grant execute on function public.spry_open_link_mint(text,uuid,integer) to service_role;
grant execute on function public.spry_open_link_redeem(text) to service_role;
create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
insert into public.spry_schema_version(migration) values('buyer-open-link') on conflict do nothing;
commit;
