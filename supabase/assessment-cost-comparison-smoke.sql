begin;
do $$ begin
 if has_table_privilege('authenticated','public.spry_assessment_cost_comparisons','SELECT')
 or has_table_privilege('anon','public.spry_assessment_cost_comparisons','INSERT')
 or has_table_privilege('service_role','public.spry_assessment_cost_comparisons','UPDATE')
 or has_table_privilege('service_role','public.spry_assessment_cost_comparisons','DELETE')
 or has_function_privilege('authenticated','public.spry_record_cost_comparison(uuid,uuid,uuid,bigint,bigint,bigint,text)','EXECUTE')
 or not has_function_privilege('service_role','public.spry_record_cost_comparison(uuid,uuid,uuid,bigint,bigint,bigint,text)','EXECUTE')
 then raise exception 'cost comparison privilege mismatch'; end if;
end $$;
rollback;
