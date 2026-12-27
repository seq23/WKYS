-- CI ONLY. Puts a disposable database into the state a configured production database is in: model
-- roles set, the private code required, a Blueprint owner present. It opens a transaction and never
-- commits it: it runs in the same psql session as one rollback fixture, whose closing rollback takes
-- this seed with it. Run alone, it is rolled back when the session ends.
begin;
insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at)
 values('5eed0000-0000-4000-8000-000000000001','authenticated','authenticated','seeded-owner@example.invalid',now(),now(),now());
insert into public.spry_founders(user_id) values('5eed0000-0000-4000-8000-000000000001');
insert into public.spry_blueprint_owners(user_id) values('5eed0000-0000-4000-8000-000000000001');
update public.spry_commercial_settings set p4_founder_email='seeded-owner@example.invalid',p4_private_code_required=true where id;
insert into public.spry_ai_model_roles(role,provider,model,enabled,input_rate,output_rate) values
 ('blueprint_generation','anthropic','claude-opus-5-5',true,4,20),
 ('independent_review','gemini','gemini-3.5-flash',true,2,9),
 ('research_analysis','gemini','gemini-2.5-flash',true,1,3)
 on conflict(role) do update set provider=excluded.provider,model=excluded.model,enabled=true;
-- A seed that changed nothing would let every fixture pass for the wrong reason.
do $$ begin
 if not coalesce((select p4_private_code_required from public.spry_commercial_settings where id),false)
  or (select count(*) from public.spry_ai_model_roles where enabled)<>3
  or not exists(select 1 from public.spry_blueprint_owners where user_id='5eed0000-0000-4000-8000-000000000001')
 then raise exception 'SEED_NOT_APPLIED';end if;
end $$;
