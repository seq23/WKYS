begin;
create table public.spry_cal_reconcile_state (
 id boolean primary key default true check(id),
 watermark timestamptz not null default now()-interval '7 days',
 scan_to timestamptz, cursor text, lease uuid, lease_until timestamptz,
 next_run timestamptz not null default now()
);
insert into public.spry_cal_reconcile_state default values;
alter table public.spry_cal_reconcile_state enable row level security;
revoke all on public.spry_cal_reconcile_state from public,anon,authenticated,service_role;
create function public.spry_cal_reconcile_claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.spry_cal_reconcile_state%rowtype;
begin
 update public.spry_cal_reconcile_state set lease=gen_random_uuid(),lease_until=now()+interval '5 minutes',
 scan_to=coalesce(scan_to,now()-interval '1 minute')
 where id and next_run<=now() and (lease_until is null or lease_until<now()) returning * into r;
 if not found then return null; end if;
 return jsonb_build_object('lease',r.lease,'from',r.watermark-interval '5 minutes','to',r.scan_to,'cursor',r.cursor);
end $$;
create function public.spry_cal_reconcile_finish(p_lease uuid,p_cursor text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_cursor is not null and length(p_cursor)>4096 then raise exception 'cursor too long'; end if;
 update public.spry_cal_reconcile_state set cursor=p_cursor,lease=null,lease_until=null,
 watermark=case when p_cursor is null then scan_to else watermark end,
 scan_to=case when p_cursor is null then null else scan_to end,
 next_run=case when p_cursor is null then now()+interval '15 minutes' else now() end
 where id and lease=p_lease and lease_until>now();
 return found;
end $$;
revoke all on function public.spry_cal_reconcile_claim(),public.spry_cal_reconcile_finish(uuid,text) from public,anon,authenticated;
grant execute on function public.spry_cal_reconcile_claim(),public.spry_cal_reconcile_finish(uuid,text) to service_role;
commit;
