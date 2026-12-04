-- P1.7: Private, verified-account corporate procurement inquiries. Never creates invoices/orders.
-- Apply only after the prior schema and while automation is paused and drained.
begin;
do $$ begin
 if not coalesce((select paused from public.spry_automation_settings where id),false)
 or exists(select 1 from public.spry_automation_jobs where state='running')
 then raise exception 'pause and drain jobs before corporate procurement migration';end if;
end $$;
create table if not exists public.spry_corporate_requests (
 id uuid primary key,
 user_id uuid not null references auth.users(id),
 email text not null check(length(email) between 3 and 254),
 company text not null check(length(company) between 2 and 160),
 offer text not null check(offer in ('assessment','implementation','partnership')),
 scope text not null check(scope in ('personal','business','multi_venture','combined','department','division','initiative','portfolio_company')),
 purchase_role text not null check(purchase_role in ('authorized_signer','finance_procurement','internal_champion')),
 objective text not null check(length(objective) between 20 and 2000),
 no_purchase_ack boolean not null check(no_purchase_ack),
 privacy_ack boolean not null check(privacy_ack),
 status text not null default 'pending' check(status in ('pending','in_review','needs_information','declined','approved_for_discussion')),
 revision integer not null default 1 check(revision>=1),
 reviewer uuid references auth.users(id),
 reviewed_at timestamptz,
 decision_note text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index if not exists spry_corporate_one_pending_per_scope on public.spry_corporate_requests(user_id,company,offer,scope) where status='pending';
create index if not exists spry_corporate_review_queue on public.spry_corporate_requests(status,created_at);
create table if not exists public.spry_corporate_request_reviews (
 id uuid primary key default gen_random_uuid(), request_id uuid not null references public.spry_corporate_requests(id),
 actor uuid not null references auth.users(id), previous_status text not null, new_status text not null,
 previous_revision integer not null, next_revision integer not null,
 note text not null check(length(note) between 10 and 2000), created_at timestamptz not null default now()
);
create or replace function public.spry_review_corporate_request(p_id uuid,p_revision integer,p_status text,p_note text,p_actor uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.spry_corporate_requests%rowtype;
begin
 if not exists(select 1 from public.spry_founders where user_id=p_actor)
 or p_status not in ('in_review','needs_information','declined','approved_for_discussion')
 or length(btrim(coalesce(p_note,''))) not between 10 and 2000 then raise exception 'invalid founder procurement review';end if;
 select * into r from public.spry_corporate_requests where id=p_id for update;
 if not found or r.revision<>p_revision or r.status='declined' or r.status='approved_for_discussion'
 then raise exception 'stale or finalized procurement request';end if;
 update public.spry_corporate_requests set status=p_status,revision=r.revision+1,reviewer=p_actor,reviewed_at=now(),decision_note=btrim(p_note),updated_at=now() where id=p_id;
 insert into public.spry_corporate_request_reviews(request_id,actor,previous_status,new_status,previous_revision,next_revision,note)
 values(p_id,p_actor,r.status,p_status,r.revision,r.revision+1,btrim(p_note));
 return true;
end $$;
-- There is no purchase, invoice, payment, quote, entitlement or mail-send action in this migration.
alter table public.spry_corporate_requests enable row level security;
alter table public.spry_corporate_request_reviews enable row level security;
revoke all on public.spry_corporate_requests, public.spry_corporate_request_reviews from public,anon,authenticated,service_role;
grant select,insert,update on public.spry_corporate_requests to service_role;
grant select,insert on public.spry_corporate_request_reviews to service_role;
revoke all on function public.spry_review_corporate_request(uuid,integer,text,text,uuid) from public,anon,authenticated;
grant execute on function public.spry_review_corporate_request(uuid,integer,text,text,uuid) to service_role;
commit;
