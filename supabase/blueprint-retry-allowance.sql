-- A retry after one transient model failure gets the allowance that is really left (her rulings 5 Dec 2026: "it should
-- be generous ... no more than 1 or 2 retries before im alerted").
-- Cause (paid TEST run on 12b7acb, 6 Dec 2026, owner profile, 8 workflows): attempt 1 made four writer calls that
-- billed $3.92 and a fifth that ended with no answer (MODEL_TRANSIENT). Every call had reserved its worst case
-- (64,000 output tokens plus every request byte as an input token, about $1.5 to $2.5 each), and the per-Blueprint and
-- daily checks summed reserved_microusd, which spry_record_assessment_usage never lowers to the billed amount. The five
-- worst cases (about $9.4) filled the TEST database's $10 per-Blueprint budget, so attempt 2's first writer call was
-- refused at once: BUDGET_OR_LEASE_BLOCKED, a failed Blueprint and an URGENT alarm after one transient error.
-- Production's $60 fills the same way, only later: a large Blueprint's worst cases (up to 14 calls an attempt, each
-- reserving its full output cap) add up across retries long before its bills do.
-- Change: the per-Blueprint and daily checks in spry_reserve_assessment_provider and spry_reserve_ai_cloudflare_fallback
-- count a call whose usage the provider reported (receipt_state 'received') at its billed amount, reported_microusd.
-- Everything else stays at its full reservation: a call in flight ('reserved'), one with no usage ('uncertain'),
-- refused ('failed'), over its reservation ('overrun', already raised to the billed amount) and 'legacy' rows. Each new
-- call must still fit its own worst case under what is left, and the call caps (14 an attempt, 42 a job) and the
-- 3-attempt limit are unchanged, so a runaway loop is still stopped. Rows are not changed: reserved_microusd keeps the
-- original reservation for the cost comparison.
-- Additive and re-runnable, the same in-place method as blueprint-richer-limits.sql: each function is read from the live
-- database (pg_get_functiondef), each change applies only where its old text occurs exactly once, already-applied text
-- is skipped, and the whole file rolls back if anything does not match. It touches only the four budget-sum lines, so
-- it applies in either order with blueprint-finishing-part.sql (which swaps the purpose clause of the same function).
begin;
create temp table retry_swaps(sig text not null,old_text text not null,new_text text not null) on commit drop;
insert into retry_swaps values
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',
  $s$select coalesce(sum(reserved_microusd),0) into used from$s$,
  $s$select coalesce(sum(case when receipt_state='received' and reported_microusd is not null then reported_microusd else reserved_microusd end),0) into used from$s$),
 ('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)',
  $s$select coalesce(sum(reserved_microusd),0) into life from$s$,
  $s$select coalesce(sum(case when receipt_state='received' and reported_microusd is not null then reported_microusd else reserved_microusd end),0) into life from$s$),
 ('public.spry_reserve_ai_cloudflare_fallback(uuid,text,bigint,bigint,uuid)',
  $s$select coalesce(sum(reserved_microusd),0) into used from$s$,
  $s$select coalesce(sum(case when receipt_state='received' and reported_microusd is not null then reported_microusd else reserved_microusd end),0) into used from$s$),
 ('public.spry_reserve_ai_cloudflare_fallback(uuid,text,bigint,bigint,uuid)',
  $s$select coalesce(sum(reserved_microusd),0) into life from$s$,
  $s$select coalesce(sum(case when receipt_state='received' and reported_microusd is not null then reported_microusd else reserved_microusd end),0) into life from$s$);
do $migration$
declare
 fsig text;def text;s record;hits integer;
begin
 for fsig in select distinct v.sig from retry_swaps v loop
  def:=pg_get_functiondef(to_regprocedure(fsig));
  if def is null then raise exception 'blueprint-retry-allowance: function % not found',fsig;end if;
  for s in select v.old_text,v.new_text from retry_swaps v where v.sig=fsig loop
   hits:=(length(def)-length(replace(def,s.old_text,'')))/length(s.old_text);
   if hits=0 and position(s.new_text in def)>0 then continue;end if; -- already applied
   if hits<>1 then raise exception 'blueprint-retry-allowance: % has % copies of %',fsig,hits,s.old_text;end if;
   def:=replace(def,s.old_text,s.new_text);
  end loop;
  execute def;
 end loop;
end $migration$;
commit;
