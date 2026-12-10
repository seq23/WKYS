-- Blueprint version 4 finishing call (elevation, 6 Dec 2026). Required before the version 4 writer runs on a real
-- Blueprint. Apply after blueprint-richer-limits.sql.
-- The writer makes one 'generation' call, up to five 'generation_part' calls of at most three workflows each (a real
-- three-workflow part used up to 53,897 of its 64,000 output tokens, so parts do not grow to four), and now one
-- finishing 'generation_part' call beside them: six an attempt. Nothing else changes: two 'repair' calls, every other
-- purpose once, 14 calls an attempt, 42 a job.
-- Additive and re-runnable: one change inside one function, read from the live database (pg_get_functiondef), applied
-- only where its old text occurs exactly once; already applied is a no-op; anything else rolls the whole file back.
-- No table, row, constraint or grant changes.
begin;
do $migration$
declare
 fsig constant text:='public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)';
 old_text constant text:=$s$when 'generation_part' then 5 when 'repair' then 2 else 1 end)$s$;
 old_text_6 constant text:=$s$when 'generation_part' then 6 when 'repair' then 2 else 1 end)$s$;
 new_text constant text:=$s$when 'generation_part' then 7 when 'repair' then 2 else 1 end)$s$;
 -- blueprint-review-rounds.sql later adds the check caps after the repair cap, so 'already applied' reads this prefix.
 applied constant text:=$s$when 'generation_part' then 7 when 'repair' then 2 $s$;
 old_renew constant text:=$s$attempt_ai_calls=attempt_ai_calls+case when is_model then 1 else 0 end where id=p_job;$s$;
 new_renew constant text:=$s$attempt_ai_calls=attempt_ai_calls+case when is_model then 1 else 0 end,lease_until=greatest(lease_until,clock_timestamp()+interval '15 minutes') where id=p_job;$s$;
 def text;hits integer;changed boolean:=false;
begin
 def:=pg_get_functiondef(to_regprocedure(fsig));
 if def is null then raise exception 'blueprint-finishing-part: function % not found',fsig;end if;
 if position(applied in def)=0 then
  hits:=(length(def)-length(replace(def,old_text,'')))/length(old_text);
  if hits=1 then def:=replace(def,old_text,new_text);changed:=true;
  else
   hits:=(length(def)-length(replace(def,old_text_6,'')))/length(old_text_6);
   if hits=1 then def:=replace(def,old_text_6,new_text);changed:=true;
   else raise exception 'blueprint-finishing-part: % has % copies of %; apply blueprint-richer-limits.sql first',fsig,hits,old_text;end if;
  end if;
 end if;
 if position(new_renew in def)=0 then
  hits:=(length(def)-length(replace(def,old_renew,'')))/length(old_renew);
  if hits<>1 then raise exception 'blueprint-finishing-part: % has % copies of lease renewal target',fsig,hits;end if;
  def:=replace(def,old_renew,new_renew);changed:=true;
 end if;
 if changed then execute def;end if;
end $migration$;
do $lease$
declare
 fsig constant text:='public.spry_claim_job()';
 old_text constant text:=$s$interval '14 minutes'$s$;
 new_text constant text:=$s$interval '30 minutes'$s$;
 def text;hits integer;
begin
 def:=pg_get_functiondef(to_regprocedure(fsig));
 if def is null then raise exception 'blueprint-finishing-part: function % not found',fsig;end if;
 hits:=(length(def)-length(replace(def,old_text,'')))/length(old_text);
 if hits=0 and position(new_text in def)>0 then return;end if; -- already applied
 if hits<>1 then raise exception 'blueprint-finishing-part: % has % copies of %',fsig,hits,old_text;end if;
 execute replace(def,old_text,new_text);
end $lease$;
commit;
