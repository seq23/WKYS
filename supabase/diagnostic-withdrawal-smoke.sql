begin;
do $$ begin
 if has_function_privilege('authenticated','public.spry_withdraw_diagnostic(uuid,uuid,integer)','EXECUTE')
 or has_function_privilege('anon','public.spry_withdraw_diagnostic(uuid,uuid,integer)','EXECUTE')
 or not has_function_privilege('service_role','public.spry_withdraw_diagnostic(uuid,uuid,integer)','EXECUTE')
 or has_table_privilege('authenticated','public.spry_diagnostic_withdrawals','SELECT')
 or has_table_privilege('service_role','public.spry_diagnostic_withdrawals','INSERT')
 then raise exception 'diagnostic withdrawal privilege mismatch'; end if;
end $$;
rollback;
