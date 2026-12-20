-- Rollback-only regression for gift150-permanent.sql: the GIFT150 binder carries no end date.
begin;
do $$ begin
 if position('2027' in pg_get_functiondef(to_regprocedure('public.spry_bind_public_promo_code(uuid,text,text)')))>0 then raise exception 'GIFT150 still has an end date';end if;
 if position('GIFT150' in pg_get_functiondef(to_regprocedure('public.spry_bind_public_promo_code(uuid,text,text)')))=0 then raise exception 'GIFT150 binder missing';end if;
end $$;
rollback;
