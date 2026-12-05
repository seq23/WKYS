begin;
do $$ begin
 if has_table_privilege('anon','public.spry_diagnostic_privacy_dispositions','SELECT') or has_table_privilege('authenticated','public.spry_diagnostic_privacy_dispositions','INSERT') or has_table_privilege('service_role','public.spry_diagnostic_privacy_dispositions','UPDATE') then raise exception 'privacy disposition grants too broad'; end if;
 if has_function_privilege('anon','public.spry_record_privacy_disposition(uuid,uuid,uuid,integer,text,text)','EXECUTE') or not has_function_privilege('authenticated','public.spry_record_privacy_disposition(uuid,uuid,uuid,integer,text,text)','EXECUTE') then raise exception 'incorrect RPC grants'; end if;
end $$;
rollback;
