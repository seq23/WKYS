begin;
-- V20 / PD45 / PD47 / PD82 / PD151 (frozen v7 design): the "about your trade" step.
-- WRITTEN, NOT APPLIED: this runs on the live database only after her AUTHORIZE line. Until then the code keeps working
-- without it: server/trade-route.mjs logs TRADE_MIGRATION_ABSENT and shows only the seven fixed questions (no model
-- call is made, because a question set it cannot store could never be checked against the buyer's answers).
-- Additive only: two new tables, one trigger function, one trigger, one schema_version row. Nothing is dropped or
-- altered on an existing table.
--   spry_trade_sets      one row per question-set attempt (at most 3 per block, PD82), keyed to the order; holds the
--                        questions the server wrote (the client never supplies questions), the validated normaliser
--                        output, the tap consent time and the per-order research rows. Deleted with the intake.
--   spry_trade_library   public-source research rows shared across orders (PD83, PD151): final URL, verbatim quote,
--                        jurisdiction, domain, fetched date, kind and the code-normalised noun. No order id, no client
--                        id, no model-written text.

create table if not exists public.spry_schema_version(migration text primary key,applied_at timestamptz not null default now());
alter table public.spry_schema_version enable row level security;
revoke all on public.spry_schema_version from public,anon,authenticated;

create table if not exists public.spry_trade_sets(
 id uuid primary key default gen_random_uuid(),
 client_id uuid not null references public.spry_clients(id) on delete cascade,
 block text not null check(block ~ '^(main|mv:[0-9]{1,2})$'),
 attempt smallint not null check(attempt between 1 and 3),
 state text not null default 'writing' check(state in ('writing','ready','failed')),
 questions jsonb not null default '[]'::jsonb check(jsonb_typeof(questions)='array' and jsonb_array_length(questions)<=10),
 starters jsonb not null default '[]'::jsonb check(jsonb_typeof(starters)='array' and jsonb_array_length(starters)<=12),
 kpis jsonb not null default '[]'::jsonb check(jsonb_typeof(kpis)='array' and jsonb_array_length(kpis)<=8),
 normaliser jsonb not null default '{}'::jsonb check(jsonb_typeof(normaliser)='object'),
 refused jsonb not null default '[]'::jsonb check(jsonb_typeof(refused)='array'),
 noun text check(noun is null or (length(noun)<=60 and noun=lower(noun))),
 model text not null default '' check(length(model)<=100),
 consented_at timestamptz not null,
 consent_text_sha256 text not null check(consent_text_sha256 ~ '^[0-9a-f]{64}$'),
 research jsonb not null default '[]'::jsonb check(jsonb_typeof(research)='array' and jsonb_array_length(research)<=20),
 created_at timestamptz not null default now(),
 unique(client_id,block,attempt)
);
alter table public.spry_trade_sets enable row level security;
revoke all on public.spry_trade_sets from public,anon,authenticated;
grant select,insert,update,delete on public.spry_trade_sets to service_role;

create table if not exists public.spry_trade_library(
 id bigint generated always as identity primary key,
 noun text not null check(length(noun) between 1 and 60 and noun=lower(noun) and noun !~ '[0-9@/:]'),
 jurisdiction text not null check(length(jurisdiction) between 2 and 80),
 kind text not null check(kind in ('rule','system','kpi','benchmark','practice')),
 final_url text not null check(final_url ~ '^https://' and length(final_url)<=2048),
 domain text not null check(length(domain)<=253),
 quote text not null check(length(quote) between 1 and 300),
 fetched_at date not null,
 unique(noun,jurisdiction,final_url,quote)
);
alter table public.spry_trade_library enable row level security;
revoke all on public.spry_trade_library from public,anon,authenticated;
grant select,insert,update,delete on public.spry_trade_library to service_role;

-- PD45: the trade set, its answers and the per-order research go with the intake. The retention purge clears an
-- intake by setting spry_assessments.answers to '{}' (supabase/retention-v7.sql); this trigger deletes that order's
-- trade sets in the same transaction, so no purge routine has to know about them. Rows are matched by client_id only.
create or replace function public.spry_trade_sets_follow_purge() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.answers='{}'::jsonb and old.answers is distinct from '{}'::jsonb then
  delete from public.spry_trade_sets where client_id=new.client_id;
 end if;
 return new;
end $$;
revoke all on function public.spry_trade_sets_follow_purge() from public,anon,authenticated;
create or replace trigger spry_trade_sets_follow_purge after update of answers on public.spry_assessments
 for each row execute function public.spry_trade_sets_follow_purge();

insert into public.spry_schema_version(migration) values('trade-step-v7') on conflict do nothing;
commit;
