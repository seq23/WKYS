begin;
-- Pause and drain before rollout; never cancel or erase provider receipts.
do $$ begin
 if not coalesce((select paused from public.spry_automation_settings where id),false)
 or exists(select 1 from public.spry_automation_jobs where kind='assessment_draft' and state='running')
 then raise exception 'pause and drain assessment workers first'; end if;
end $$;
create function public.spry_guard_diagnostic_privacy_hold() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.spry_diagnostic_privacy_requests where client_id=new.client_id) then
  if new.ai_consent_at is not null then raise exception 'assessment privacy hold'; end if;
  if tg_op='UPDATE' then
   if new.report is distinct from old.report or new.proposal is distinct from old.proposal
      or new.draft is distinct from old.draft or new.ai_review is distinct from old.ai_review
   then raise exception 'assessment privacy hold'; end if;
  end if;
 end if;
 return new;
end $$;
create trigger spry_diagnostic_privacy_hold before insert or update on public.spry_assessments
for each row execute function public.spry_guard_diagnostic_privacy_hold();
create function public.spry_apply_diagnostic_privacy_hold() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.spry_assessments set ai_consent_at=null,revision=revision+1,updated_at=clock_timestamp()
 where client_id=new.client_id and ai_consent_at is not null;
 return new;
end $$;
create trigger spry_apply_diagnostic_privacy_hold after insert on public.spry_diagnostic_privacy_requests
for each row execute function public.spry_apply_diagnostic_privacy_hold();
-- Backfill requests recorded before this migration.
update public.spry_assessments a set ai_consent_at=null,revision=revision+1,updated_at=clock_timestamp()
where a.ai_consent_at is not null and exists(select 1 from public.spry_diagnostic_privacy_requests r where r.client_id=a.client_id);
revoke all on function public.spry_guard_diagnostic_privacy_hold(),public.spry_apply_diagnostic_privacy_hold() from public,anon,authenticated,service_role;
commit;
