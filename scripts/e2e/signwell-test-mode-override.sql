-- HARNESS ONLY. Never a migration, never in supabase/, never run by a deploy or activation script
-- (scripts/e2e-override-guard-test.mjs fails the build if any of those paths names this file).
--
-- Production's money functions demand a SignWell snapshot with test_mode = false, and they stay
-- byte-for-byte as they are. The local acceptance run signs a real SignWell TEST MODE document, so on
-- its throwaway database only, every public function holding that check is recreated with the one
-- predicate flipped to demand test_mode = true. Every other check in those functions is unchanged.
-- Refuses to run unless the database carries the disposable acceptance marker (production never has it),
-- and refuses to finish having changed nothing.
do $override$
declare
  r record;
  def text;
  changed text[] := '{}';
  live_eq constant text := $q$s.provider_snapshot->'test_mode'='false'::jsonb$q$;
  test_eq constant text := $q$s.provider_snapshot->'test_mode'='true'::jsonb$q$;
  live_ne constant text := $q$s.provider_snapshot->'test_mode' is distinct from 'false'::jsonb$q$;
  test_ne constant text := $q$s.provider_snapshot->'test_mode' is distinct from 'true'::jsonb$q$;
begin
  -- Two statements: PL/pgSQL plans each one when it runs, so the marker table is never read where it does not exist.
  if to_regclass('public.spry_acceptance_boundary') is null then
    raise exception 'E2E_OVERRIDE_REFUSED: not the disposable acceptance database';
  end if;
  if not exists(select 1 from public.spry_acceptance_boundary) then
    raise exception 'E2E_OVERRIDE_REFUSED: the disposable acceptance marker is empty';
  end if;
  for r in
    select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (strpos(p.prosrc, live_eq) > 0 or strpos(p.prosrc, live_ne) > 0)
    order by p.proname
  loop
    def := replace(replace(pg_get_functiondef(r.oid), live_eq, test_eq), live_ne, test_ne);
    execute def;
    changed := changed || r.proname::text;
  end loop;
  if not ('spry_implementation_signature_ready' = any(changed)) then
    raise exception 'E2E_OVERRIDE_NOOP: the $8,500 signature check was not found (changed: %)', changed;
  end if;
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (strpos(p.prosrc, live_eq) > 0 or strpos(p.prosrc, live_ne) > 0)) then
    raise exception 'E2E_OVERRIDE_INCOMPLETE: a live test_mode=false check is still present';
  end if;
end
$override$;
