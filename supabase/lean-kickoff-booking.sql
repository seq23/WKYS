begin;
alter table public.spry_cal_bookings drop constraint spry_cal_bookings_kind_check;
alter table public.spry_cal_bookings add constraint spry_cal_bookings_kind_check check(kind in ('strategy','presales','kickoff'));
alter table public.spry_cal_bookings add column kickoff_order_id uuid references public.spry_orders(id);
create table public.spry_kickoff_receipts (
 uid text primary key references public.spry_cal_bookings(uid),
 order_id uuid not null references public.spry_orders(id), user_id uuid not null,
 verified_at timestamptz not null default now()
);
alter table public.spry_kickoff_receipts enable row level security;
revoke all on public.spry_kickoff_receipts from public,anon,authenticated,service_role;
-- Exactly one eligible paid implementation order; no implicit choice among historical orders.
create function public.spry_kickoff_order(p_client uuid,p_user uuid) returns uuid
language sql stable security invoker set search_path='' as $$
 select case when count(*)=1 then (array_agg(o.id))[1] end
 from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id
 join public.spry_clients cl on cl.id=c.client_id
 join public.spry_memberships m on m.client_id=cl.id and m.user_id=p_user
 join auth.users u on u.id=m.user_id and u.email_confirmed_at is not null and lower(u.email)=lower(c.email)
 where cl.id=p_client and cl.service_tier='implementation' and c.stage<>'closed'
 and o.kind='implementation' and o.status='paid' and o.paid_at is not null
 and o.amount in (850000,1000000)
 and not exists(select 1 from public.spry_payment_holds h where h.client_id=cl.id and h.state in ('active','manual'));
$$;
revoke all on function public.spry_kickoff_order(uuid,uuid) from public,anon,authenticated;
-- Called only through authenticated server routes, not a browser RPC.
create function public.spry_kickoff_booking(p_client uuid,p_user uuid,p_uid text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare oid uuid; begin
 perform pg_advisory_xact_lock(73945102);
 oid:=public.spry_kickoff_order(p_client,p_user);
 if oid is null then return null; end if;
 if p_uid is not null then
  if not exists(select 1 from public.spry_cal_bookings b where b.uid=p_uid and b.kind='kickoff' and b.kickoff_order_id=oid and b.state='confirmed' and b.ends_at>now()) then return null; end if;
  insert into public.spry_kickoff_receipts(uid,order_id,user_id) values(p_uid,oid,p_user) on conflict(uid) do nothing;
  if not exists(select 1 from public.spry_kickoff_receipts r where r.uid=p_uid and r.order_id=oid and r.user_id=p_user) then return null; end if;
 end if;
 return jsonb_build_object('bookings',coalesce((select jsonb_agg(to_jsonb(x)) from (
 select b.state,b.starts_at,b.ends_at,b.observed_at from public.spry_cal_bookings b join public.spry_kickoff_receipts r on r.uid=b.uid
 where b.kind='kickoff' and b.kickoff_order_id=oid and r.order_id=oid and r.user_id=p_user order by b.observed_at desc limit 20) x),'[]'::jsonb));
end $$;
revoke all on function public.spry_kickoff_booking(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.spry_kickoff_booking(uuid,uuid,text) to service_role;

create or replace function public.spry_record_cal_booking(p_hash text,p_uid text,p_previous text,p_kind text,p_email text,p_state text,p_at timestamptz,p_start timestamptz,p_end timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare cid uuid; pub timestamptz; old public.spry_cal_bookings%rowtype; n integer; oid uuid;
begin
 perform pg_advisory_xact_lock(73945102);
 if p_kind not in ('strategy','presales','kickoff') or p_state not in ('confirmed','cancelled') or p_uid !~ '^[A-Za-z0-9_-]{1,200}$' or p_end<=p_start or p_at>now()+interval '5 minutes' then raise exception 'invalid booking'; end if;
 insert into public.spry_cal_events(event_hash,booking_uid) values(p_hash,p_uid) on conflict do nothing;
 if not found then return true; end if;
 select count(*) into n from public.spry_contacts where lower(email)=lower(p_email);
 if n=1 then select id into cid from public.spry_contacts where lower(email)=lower(p_email); end if;
 if p_kind='kickoff' then
 select case when count(*)=1 then (array_agg(o.id))[1] end into oid
 from public.spry_orders o join public.spry_contacts c on c.id=o.contact_id join public.spry_clients cl on cl.id=c.client_id
 where c.id=cid and o.kind='implementation' and o.status='paid' and o.paid_at is not null and o.paid_at<=p_at
 and o.amount in (850000,1000000) and cl.service_tier='implementation' and c.stage<>'closed';
 if oid is null then cid:=null; end if;
 -- Existing signed events retain their original association even when the workspace is suspended.
 select * into old from public.spry_cal_bookings where uid=p_uid or uid=p_previous order by (uid=p_uid) desc limit 1;
 if found and old.kind='kickoff' and old.kickoff_order_id is not null then
  if not exists(select 1 from public.spry_contacts c where c.id=old.contact_id and lower(c.email)=lower(p_email)) then raise exception 'kickoff attendee mismatch'; end if;
  cid:=old.contact_id; oid:=old.kickoff_order_id;
 end if;
 end if;
 if p_kind='strategy' then
 select x.published_at into pub from public.spry_contacts c join public.spry_assessment_publications x on x.client_id=c.client_id join public.spry_assessments a on a.client_id=c.client_id where c.id=cid and a.status='published' and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid');
 if pub is null then cid:=null; end if;
 end if;
 select * into old from public.spry_cal_bookings where uid=p_uid;
 if found then
 if old.kind<>p_kind or old.contact_id is distinct from cid or old.kickoff_order_id is distinct from oid then raise exception 'booking association changed'; end if;
 if old.observed_at>=p_at then return true; end if;
 if old.state='superseded' then return true; end if;
 end if;
 if p_previous is not null and p_previous<>p_uid then
 select * into old from public.spry_cal_bookings where uid=p_previous;
 if found then
 if old.kind<>p_kind or old.contact_id is distinct from cid or old.kickoff_order_id is distinct from oid then raise exception 'predecessor mismatch'; end if;
 if p_kind='kickoff' and (old.observed_at>p_at or old.state='superseded') then return true; end if;
 update public.spry_cal_bookings set state='superseded',observed_at=p_at where uid=p_previous and observed_at<=p_at;
 else
 insert into public.spry_cal_bookings(uid,kind,contact_id,state,observed_at,starts_at,ends_at,publication_at,kickoff_order_id) values(p_previous,p_kind,cid,'superseded',p_at,p_start,p_end,pub,oid);
 end if;
 end if;
 insert into public.spry_cal_bookings(uid,kind,contact_id,state,observed_at,starts_at,ends_at,publication_at,kickoff_order_id)
 values(p_uid,p_kind,cid,p_state,p_at,p_start,p_end,pub,oid)
 on conflict(uid) do update set state=excluded.state,observed_at=excluded.observed_at,starts_at=excluded.starts_at,ends_at=excluded.ends_at;
 if p_kind='kickoff' and p_state='confirmed' and p_previous is not null and p_previous<>p_uid and oid is not null then
  insert into public.spry_kickoff_receipts(uid,order_id,user_id)
  select p_uid,r.order_id,r.user_id from public.spry_kickoff_receipts r join public.spry_cal_bookings b on b.uid=r.uid
  join public.spry_contacts c on c.id=cid
  where r.uid=p_previous and r.order_id=oid and b.state='superseded' and b.observed_at=p_at
  and public.spry_kickoff_order(c.client_id,r.user_id)=oid on conflict(uid) do nothing;
 end if;
 -- Transfer only a previously verified receipt, never create ownership from email alone.
 if p_state='confirmed' and p_kind='strategy' and p_previous is not null and p_previous<>p_uid and cid is not null and pub is not null then
 insert into public.spry_cal_ownership(uid,contact_id,user_id,publication_at)
 select p_uid,o.contact_id,o.user_id,o.publication_at
 from public.spry_cal_ownership o
 join public.spry_cal_bookings predecessor on predecessor.uid=o.uid
 join public.spry_cal_bookings successor on successor.uid=p_uid
 join public.spry_contacts c on c.id=o.contact_id
 join public.spry_memberships m on m.client_id=c.client_id and m.user_id=o.user_id
 join auth.users u on u.id=o.user_id and u.email_confirmed_at is not null and lower(u.email)=lower(c.email)
 join public.spry_clients cl on cl.id=c.client_id and cl.service_tier<>'suspended'
 where o.uid=p_previous and o.contact_id=cid and o.publication_at=pub
 and predecessor.state='superseded' and predecessor.observed_at=p_at and predecessor.publication_at=pub
 and successor.state='confirmed' and successor.publication_at=pub and successor.contact_id=cid
 and c.stage<>'closed'
 on conflict(uid) do nothing;
 end if;
 return true;
end $$;
revoke all on function public.spry_record_cal_booking(text,text,text,text,text,text,timestamptz,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.spry_record_cal_booking(text,text,text,text,text,text,timestamptz,timestamptz,timestamptz) to service_role;
commit;
