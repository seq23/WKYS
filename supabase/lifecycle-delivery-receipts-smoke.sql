begin;
do $$ begin
 if has_table_privilege('anon','public.spry_lifecycle_delivery_receipts','SELECT')
 or has_table_privilege('authenticated','public.spry_lifecycle_delivery_receipts','SELECT')
 or not has_table_privilege('service_role','public.spry_lifecycle_delivery_receipts','SELECT')
 then raise exception 'Unexpected lifecycle receipt privileges'; end if;
end $$;
rollback;
