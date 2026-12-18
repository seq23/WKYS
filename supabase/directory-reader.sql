-- Directory readers (wekeepyouspry.com/directory, "Email me this one-pager") are their own kind, not Blueprint
-- inquiries (her questions 18 Dec 2026: "where do the emails go?", "do i get a notification on all of it?").
-- 1. contact stage 'directory_reader': kept out of the Blueprint pipeline, the inquiry acknowledgement and the
--    60-day follow-up (both key on kind 'inquiry' or the inquiry stages), and never the inquiry sheet backup.
-- 2. spry_capture takes kind 'directory_reader'; a reader who later inquires or completes a profile moves up to
--    'new_inquiry' / 'profile_completed'; an existing inquiry or client is never moved down.
-- 3. the founder notice lane also sends 'directory_reader' (subject "SPRY founder: directory reader"), queued by the
--    existing wl_event trigger on spry_contact_events, so she hears about every reader the same way as an inquiry.
-- Both functions are the live definitions (read 18 Dec 2026 with pg_get_functiondef) with only these changes.
alter table public.spry_contacts drop constraint spry_contacts_stage_check;
alter table public.spry_contacts add constraint spry_contacts_stage_check check(stage in ('new_inquiry','profile_completed','assessment_offered','assessment_paid','intake_in_progress','intake_complete','founder_review','blueprint_delivered','proposal_issued','implementation','graduated','closed','directory_reader'));

create or replace function public.spry_capture(p_id uuid,p_email text,p_name text,p_company text,p_kind text,p_payload jsonb) returns uuid language plpgsql set search_path to '' as $function$
declare cid uuid; existing uuid; prior_kind text; begin
 if p_kind not in ('inquiry','profile','directory_reader') or p_id is null or p_email is null or length(p_email)>254 or length(p_name) not between 1 and 120 or length(p_company)>160 or jsonb_typeof(p_payload)<>'object' or octet_length(p_payload::text)>16000 then raise exception 'invalid source';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_id::text,73945103));
 select contact_id,kind into existing,prior_kind from public.spry_contact_events where id=p_id;
 if existing is not null then
  if prior_kind<>p_kind or not exists(select 1 from public.spry_contacts where id=existing and email=lower(btrim(p_email))) then raise exception 'reference mismatch';end if;
  return existing;
 end if;
 -- Bound repeated unsolicited capture for an email; retries above remain idempotent.
 perform pg_advisory_xact_lock(hashtextextended(lower(btrim(p_email)),73945104));
 if (select count(*) from public.spry_contact_events e join public.spry_contacts c on c.id=e.contact_id where c.email=lower(btrim(p_email)) and e.created_at>now()-interval '1 hour')>=10 then raise exception 'capture rate exceeded';end if;
 insert into public.spry_contacts(email,name,company,source,stage) values(lower(btrim(p_email)),p_name,p_company,p_kind,case when p_kind='profile' then 'profile_completed' when p_kind='directory_reader' then 'directory_reader' else 'new_inquiry' end) on conflict(email) do update set updated_at=now() returning id into cid;
 insert into public.spry_contact_events(id,contact_id,kind,payload) values(p_id,cid,p_kind,p_payload);
 update public.spry_contacts set stage='new_inquiry' where id=cid and p_kind='inquiry' and stage='directory_reader';
 update public.spry_contacts set stage='profile_completed' where id=cid and p_kind='profile' and stage in ('new_inquiry','directory_reader');return cid;
end $function$;

create or replace function public.spry_claim_assessment_notice() returns setof public.spry_wl_notifications language plpgsql set search_path to '' as $function$
    begin
      update public.spry_wl_notifications
      set state='failed'
      where category in (
        'assessment_paid','implementation_paid','inquiry','intake_submitted',
        'assessment_ready','assessment_failed','payment_exception','support_request',
        'assessment_exception','service_delivery_exception','p3_operational_escalation','directory_reader'
      )
      and state='running' and next_at<=now() and attempts>=5;

      if not exists(select 1 from public.spry_wl_notify_settings where id and enabled and cardinality(recipients)>0) then
        return;
      end if;

      return query
      update public.spry_wl_notifications n
      set state='running', attempts=n.attempts+1, lease=gen_random_uuid(), next_at=now()+interval '10 minutes'
      where n.id=(
        select q.id from public.spry_wl_notifications q
        where q.category in (
          'assessment_paid','implementation_paid','inquiry','intake_submitted',
          'assessment_ready','assessment_failed','payment_exception','support_request',
          'assessment_exception','service_delivery_exception','p3_operational_escalation','directory_reader'
        )
        and q.state in ('queued','running') and q.next_at<=now() and q.attempts<5
        order by q.created_at
        for update skip locked
        limit 1
      )
      returning n.*;
    end $function$;

-- 4. her founder alert settings send the new kind (applied live 18 Dec 2026 with her yes); a '*' list already does.
update public.spry_wl_notify_settings set categories=array_append(categories,'directory_reader') where id and not ('directory_reader'=any(categories)) and not ('*'=any(categories));
