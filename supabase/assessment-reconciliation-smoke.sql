begin;
do $$ begin
 if has_table_privilege('authenticated','public.spry_assessment_cost_observations','SELECT') or has_table_privilege('anon','public.spry_assessment_notice_reconciliation','SELECT') or has_table_privilege('service_role','public.spry_assessment_cost_observations','UPDATE') or has_table_privilege('service_role','public.spry_assessment_notice_reconciliation','DELETE') then raise exception 'reconciliation privilege regression'; end if;
 if has_function_privilege('authenticated','public.spry_ack_assessment_notice(uuid,uuid,text,text,integer,text)','EXECUTE') then raise exception 'direct acknowledgment grant'; end if;
end $$;
rollback;
