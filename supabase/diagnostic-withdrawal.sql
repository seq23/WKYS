begin;
-- Additive withdrawal receipt; the source remains consumed and immutable.
create table if not exists public.spry_diagnostic_withdrawals (
 source_event_id uuid primary key references public.spry_diagnostic_imports(source_event_id),
 actor uuid not null,
 withdrawn_at timestamptz not null default now(),
 before_revision integer not null,
 after_revision integer not null check(after_revision=before_revision+1),
 removed_imported_goals boolean not null
);
alter table public.spry_diagnostic_withdrawals enable row level security;
revoke all on public.spry_diagnostic_withdrawals from public,anon,authenticated,service_role;
create or replace function public.spry_diagnostic_active(p_client uuid,p_user uuid)
returns boolean language sql security definer set search_path='' as $$
 select exists(select 1 from public.spry_diagnostic_imports i
 join public.spry_memberships m on m.client_id=i.client_id and m.user_id=p_user
 where i.client_id=p_client and i.user_id=p_user
 and not exists(select 1 from public.spry_diagnostic_withdrawals w where w.source_event_id=i.source_event_id))
$$;
revoke all on function public.spry_diagnostic_active(uuid,uuid) from public,anon,authenticated;
grant execute on function public.spry_diagnostic_active(uuid,uuid) to service_role;
create or replace function public.spry_withdraw_diagnostic(p_client uuid,p_user uuid,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.spry_assessments%rowtype; i public.spry_diagnostic_imports%rowtype;
 imported text; removed boolean:=false; result jsonb; next_answers jsonb;
begin
 select * into a from public.spry_assessments where client_id=p_client for update;
 if not found or a.status<>'intake' or a.revision is distinct from p_revision then raise exception 'intake changed'; end if;
 if not exists(select 1 from public.spry_memberships m join public.spry_clients c on c.id=m.client_id
 join auth.users u on u.id=m.user_id where m.client_id=p_client and m.user_id=p_user
 and c.service_tier='assessment' and u.email_confirmed_at is not null) then raise exception 'unavailable'; end if;
 next_answers:=a.answers;
 for i in select d.* from public.spry_diagnostic_imports d where d.client_id=p_client and d.user_id=p_user
 and not exists(select 1 from public.spry_diagnostic_withdrawals w where w.source_event_id=d.source_event_id)
 order by d.after_revision desc
 loop
 -- Only remove a value if no subsequent save/import has occurred. Even an
 -- identical value after a manual save may represent an independent choice.
 select string_agg(v,'; ' order by ordinal) into imported from jsonb_array_elements_text(i.source_snapshot->'goals') with ordinality g(v,ordinal);
 if a.revision=i.after_revision and a.answers->>'goals'=imported then
 next_answers:=next_answers-'goals'; removed:=true;
 end if;
 insert into public.spry_diagnostic_withdrawals(source_event_id,actor,before_revision,after_revision,removed_imported_goals)
 values(i.source_event_id,p_user,a.revision,a.revision+1,a.revision=i.after_revision and coalesce(a.answers->>'goals'=imported,false));
 end loop;
 if not found then raise exception 'no active import'; end if;
 update public.spry_assessments set answers=next_answers,revision=a.revision+1,updated_at=now()
 where client_id=p_client returning jsonb_build_object('answers',answers,'revision',revision,'removed_imported_goals',removed) into result;
 insert into public.spry_funnel_audit(actor,action,target) values(p_user,'diagnostic_withdrawal',p_client);
 return result;
end $$;
revoke all on function public.spry_withdraw_diagnostic(uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.spry_withdraw_diagnostic(uuid,uuid,integer) to service_role;
commit;
