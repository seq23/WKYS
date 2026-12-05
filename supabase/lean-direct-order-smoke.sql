-- Isolated staging only; all synthetic records roll back. No provider actions.
begin;
do $$
declare u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); c uuid; o uuid; t uuid; rejected boolean; em text:=u::text||'@example.invalid';
 fixture_body text:='Synthetic nonbinding full-price agreement fixture.'; scope jsonb:='{"deliverables":"Synthetic reviewed deliverables","dependencies":"Synthetic reviewed dependencies","milestones":"Synthetic reviewed milestones","acceptance":"Synthetic reviewed acceptance","exclusions":"Synthetic reviewed exclusions","handover":"Synthetic reviewed handover"}';
begin
 insert into auth.users(id,aud,role,email,email_confirmed_at,created_at,updated_at) values(u,'authenticated','authenticated',em,now(),now(),now()),(v,'authenticated','authenticated',v::text||'@example.invalid',now(),now(),now());
 insert into public.spry_contacts(email,name,source) values(em,'Synthetic direct buyer','fixture') returning id into c;
 insert into public.spry_direct_transformations(contact_id,owner_id,intake,scope,approved_by,approved_at) values(c,u,'{}',scope,v,now());
 insert into public.spry_agreement_templates(kind,version,body,body_hash,published_by,counsel_reference)
 select 'implementation',coalesce(max(version),0)+1,fixture_body,encode(sha256(convert_to(fixture_body,'UTF8')),'hex'),v,'SYNTHETIC ROLLBACK ONLY' from public.spry_agreement_templates where kind='implementation' returning id into t;
 rejected:=false;
 begin perform public.spry_authorize_direct_order(v,em,1,t); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'wrong owner accepted'; end if;
 rejected:=false;
 begin perform public.spry_authorize_direct_order(u,em,2,t); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'wrong revision accepted'; end if;
 o:=public.spry_authorize_direct_order(u,em,1,t);
 if o is distinct from public.spry_authorize_direct_order(u,em,1,t) then raise exception 'non-idempotent order'; end if;
 if not exists(select 1 from public.spry_orders where id=o and contact_id=c and amount=1000000 and status='pending' and blueprint_credit_order_id is null and proposal_revision=1) then raise exception 'invalid order'; end if;
 if not exists(select 1 from public.spry_agreement_acceptances where order_id=o and actor=u and template_id=t and proposal_snapshot=scope::text) then raise exception 'invalid acceptance'; end if;
 if (select client_id from public.spry_contacts where id=c) is not null then raise exception 'unpaid workspace created'; end if;
 rejected:=false;
 begin perform public.spry_prepare_signed_checkout(o); exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'unsigned checkout allowed'; end if;
 rejected:=false;
 begin update public.spry_direct_transformations set scope='{}' where contact_id=c; exception when raise_exception then rejected:=true; end;
 if not rejected then raise exception 'approved scope changed'; end if;
end $$;
rollback;
