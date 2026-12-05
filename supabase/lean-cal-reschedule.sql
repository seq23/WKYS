begin;
create or replace function public.spry_record_cal_booking(p_hash text,p_uid text,p_previous text,p_kind text,p_email text,p_state text,p_at timestamptz,p_start timestamptz,p_end timestamptz)
returns boolean language plpgsql security definer set search_path='' as $$
declare cid uuid; pub timestamptz; old public.spry_cal_bookings%rowtype; n integer;
begin
 perform pg_advisory_xact_lock(73945102);
 if p_kind not in ('strategy','presales') or p_state not in ('confirmed','cancelled') or p_uid !~ '^[A-Za-z0-9_-]{1,200}$' or p_end<=p_start or p_at>now()+interval '5 minutes' then raise exception 'invalid booking'; end if;
 insert into public.spry_cal_events(event_hash,booking_uid) values(p_hash,p_uid) on conflict do nothing;
 if not found then return true; end if;
 select count(*) into n from public.spry_contacts where lower(email)=lower(p_email);
 if n=1 then select id into cid from public.spry_contacts where lower(email)=lower(p_email); end if;
 if p_kind='strategy' then
 select x.published_at into pub from public.spry_contacts c join public.spry_assessment_publications x on x.client_id=c.client_id join public.spry_assessments a on a.client_id=c.client_id where c.id=cid and a.status='published' and exists(select 1 from public.spry_orders o where o.contact_id=c.id and o.kind='assessment' and o.status='paid');
 if pub is null then cid:=null; end if;
 end if;
 select * into old from public.spry_cal_bookings where uid=p_uid;
 if found then
 if old.kind<>p_kind or old.contact_id is distinct from cid then raise exception 'booking association changed'; end if;
 if old.observed_at>=p_at then return true; end if;
 if old.state='superseded' then return true; end if;
 end if;
 if p_previous is not null and p_previous<>p_uid then
 select * into old from public.spry_cal_bookings where uid=p_previous;
 if found then
 if old.kind<>p_kind or old.contact_id is distinct from cid then raise exception 'predecessor mismatch'; end if;
 update public.spry_cal_bookings set state='superseded',observed_at=p_at where uid=p_previous and observed_at<=p_at;
 else
 insert into public.spry_cal_bookings(uid,kind,contact_id,state,observed_at,starts_at,ends_at,publication_at) values(p_previous,p_kind,cid,'superseded',p_at,p_start,p_end,pub);
 end if;
 end if;
 insert into public.spry_cal_bookings(uid,kind,contact_id,state,observed_at,starts_at,ends_at,publication_at)
 values(p_uid,p_kind,cid,p_state,p_at,p_start,p_end,pub)
 on conflict(uid) do update set state=excluded.state,observed_at=excluded.observed_at,starts_at=excluded.starts_at,ends_at=excluded.ends_at;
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
