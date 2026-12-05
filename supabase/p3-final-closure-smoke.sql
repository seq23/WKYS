begin;
do $$
declare s jsonb;
begin
 if has_function_privilege('anon','public.spry_p3_closeout_summary()','EXECUTE') or has_function_privilege('authenticated','public.spry_p3_enqueue_escalation()','EXECUTE') then raise exception 'closeout permissions';end if;
 s:=public.spry_p3_closeout_summary();if s->>'version'<>'1' or not(s ? 'refund_cohort' and s ? 'time_month' and s ? 'escalations') then raise exception 'closeout shape';end if;
 update public.spry_automation_settings set paused=true where id;
 if public.spry_p3_enqueue_escalation() then raise exception 'paused escalation queued';end if;
end $$;
rollback;
