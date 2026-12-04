-- P4: reuse approved scope with deterministic identity redaction, no second generation.
-- Deliberately gated; scope and disclosure confirmation before release.
begin;
alter table public.spry_commercial_settings add column p4_structured_packet_enabled boolean not null default false;
alter table public.spry_wl_projects add column p4_packet_sha256 text check(p4_packet_sha256 ~ '^[0-9a-f]{64}$');
-- A deterministic projection of the existing signed scope; zero new model calls.
-- Known identifiers are removed case-insensitively; no raw intake/Blueprint is exported.
create function spry_private.p4_packet_candidate(source text, identities text[]) returns jsonb language plpgsql immutable security invoker set search_path='' as $$
declare brief text; term text; line text; j jsonb; safe_lines text[]:=array[]::text[]; field text; v text; begin
 if source is null or length(source) not between 20 and 20000 then return jsonb_build_object('ready',false,'reason','Approved scope missing or too large'); end if;
 -- Direct Transformation stores six signed scope fields as JSON. Only those fields are copied.
 if left(ltrim(source),1)='{' then
  begin j:=source::jsonb; exception when invalid_text_representation then return jsonb_build_object('ready',false,'reason','Invalid signed structured scope'); end;
  if jsonb_typeof(j) is distinct from 'object' or not (j ?& array['deliverables','dependencies','milestones','acceptance','exclusions','handover']) or exists(select 1 from jsonb_each(j) e where e.key not in ('deliverables','dependencies','milestones','acceptance','exclusions','handover') or jsonb_typeof(e.value)<>'string') then return jsonb_build_object('ready',false,'reason','Unrecognized signed scope fields'); end if;
  brief:=''; foreach field in array array['deliverables','dependencies','milestones','acceptance','exclusions','handover'] loop v:=j->>field; brief:=brief||field||':'||E'\n'||v||E'\n\n'; end loop;
 else brief:=source; end if;
 -- Credentials are never converted to a work packet; correct the source and reapprove.
 if brief ~* '(api[ _-]?key|secret[ _-]?key|password|access[ _-]?token|private[ _-]?key|authorization)[[:space:]]*[:=]|-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-[[:alnum:]_-]{12,}' then return jsonb_build_object('ready',false,'reason','Credential-like material in signed scope; obtain corrected scope'); end if;
 -- Drop identity/contact and retail pricing headings before replacing known literal values.
 for line in select regexp_split_to_table(brief,E'\n') loop
  if line ~* '^[[:space:]#*_-]*(customer|client|company|organization|contact|signer|billing)[[:space:]_-]*(name|email|phone|address|contact|website|identity|details|price|pricing|fee|payment)[[:space:]*_-]*[:=]' or line ~* '^[[:space:]#*_-]*(email|e-mail|phone|telephone|mobile|address|company|organization|retail price|contract value|customer payment|profit margin|contribution margin)[[:space:]*_-]*[:=]' then continue; end if;
  safe_lines:=array_append(safe_lines,line);
 end loop;
 brief:=array_to_string(safe_lines,E'\n');
 brief:=regexp_replace(brief,'[[:alnum:]_.%+!-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}','[redacted]','gi');
 brief:=regexp_replace(brief,'(https?://|www\.|mailto:|tel:)[^[:space:]<>]+','[redacted link]','gi');
 brief:=regexp_replace(brief,'[[:alnum:]_-]+(\.[[:alnum:]_-]+)*\.(com|net|org|io|co|ai)([^[:alnum:]_.-]|$)','[redacted domain] ','gi');
 brief:=regexp_replace(brief,'([+]?[0-9][[:space:]().-]*){7,}','[redacted number]','g');
 brief:=regexp_replace(brief,'(\$[[:space:]]*[0-9][0-9,.]*|USD[[:space:]]+[0-9][0-9,.]*|[0-9][0-9,.]*[[:space:]]+USD)','[redacted commercial amount]','gi');
 -- ***= is PostgreSQL's literal regular-expression director; no user value is executed as regex.
 -- Longest first avoids partial matching a full identity before its components.
 for term in select t from (select distinct btrim(x) as t from unnest(coalesce(identities,array[]::text[])) x where length(btrim(x)) between 2 and 254) q order by length(t) desc,t loop
  brief:=regexp_replace(brief,'***='||term,'[redacted]','gi');
 end loop;
 -- Reuse the existing download guard; do not silently truncate unsupported or risky input.
 if coalesce(length(btrim(brief)),0)<20 or length(brief)>28000 or exists(select 1 from regexp_split_to_table(brief,E'\n') part where length(btrim(part))>0 and not spry_private.p4_relay_text_safe(part)) then return jsonb_build_object('ready',false,'reason','Scope cannot be safely projected; request corrected scope through existing intake'); end if;
 brief:='Approved implementation scope (identity and commercial details automatically removed):'||E'\n\n'||brief||E'\n\n'||'Implement only the signed scope. Submit functional and failure-path tests, permissions and security evidence, operating instructions, rollback, customer-controlled handover and access revocation. Do not connect production systems, spend money or expand scope without authorization. Route questions through SPRY moderated Q&A.';
 return jsonb_build_object('ready',true,'brief',brief,'requires_scope_confirmation',true,'limited',false,'method','existing_scope_deterministic_redaction','provider_calls',0);
end $$;
revoke all on function spry_private.p4_packet_candidate(text,text[]) from public,anon,authenticated;
create function spry_private.p4_order_packet(oid uuid,cid uuid) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare snap text; r jsonb; identities text[]; begin
 if not spry_private.wl_p4_paid(oid,cid) then raise exception 'Verified signed paid implementation required' using errcode='42501'; end if;
 select a.proposal_snapshot,array[c.name,c.company,c.email,a.signer_name,a.signer_email,w.name,split_part(c.email,'@',2)]||array(select part from regexp_split_to_table(c.name||' '||a.signer_name,'[[:space:]]+') part where length(part)>=3) into snap,identities from public.spry_agreement_acceptances a join public.spry_contacts c on c.id=a.contact_id join public.spry_clients w on w.id=c.client_id where a.order_id=oid and w.id=cid;
 r:=spry_private.p4_packet_candidate(snap,identities);
 if (r->>'ready')::boolean then r:=r||jsonb_build_object('sha256',encode(sha256(convert_to(oid::text||':'||snap||':'||(r->>'brief'),'UTF8')),'hex')); end if;
 return r;
end $$;
revoke all on function spry_private.p4_order_packet(uuid,uuid) from public,anon,authenticated;
alter function public.spry_wl_action(text,jsonb) set schema spry_private;
alter function spry_private.spry_wl_action(text,jsonb) rename to wl_action_before_structured_packet;
revoke all on function spry_private.wl_action_before_structured_packet(text,jsonb) from public,anon,authenticated,service_role;
create function public.spry_wl_action(p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare enabled boolean; candidate jsonb; result jsonb; oid uuid; cid uuid; p public.spry_wl_projects; begin
 if auth.uid() is null or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>120000 then raise exception 'Invalid request' using errcode='42501'; end if;
 select p4_structured_packet_enabled into enabled from public.spry_commercial_settings where id;
 if p_action='packet_options' then return jsonb_build_object('enabled',coalesce(enabled,false) and spry_private.wl_founder()); end if;
 if p_action='packet_preview' then
  if not coalesce(enabled,false) or not spry_private.wl_founder() then raise exception 'Founder required' using errcode='42501'; end if;
  return spry_private.p4_order_packet((p_data->>'implementation_order_id')::uuid,(p_data->>'client_id')::uuid);
 end if;
 if coalesce(enabled,false) and p_action='project_create' then
  if not spry_private.wl_founder() then raise exception 'Founder required' using errcode='42501'; end if;
  oid:=(p_data->>'implementation_order_id')::uuid; cid:=(p_data->>'client_id')::uuid;
  candidate:=spry_private.p4_order_packet(oid,cid);
  if (candidate->>'ready')::boolean is not true or (p_data->>'packet_confirmed')::boolean is not true or p_data->>'packet_sha256' is distinct from candidate->>'sha256' then raise exception 'Current masked packet and scope approval required'; end if;
  -- Never use submitted alias or brief, even from a founder. Project the signed scope here.
  result:=spry_private.wl_action_before_structured_packet(p_action,p_data||jsonb_build_object('alias','Implementation project','brief',candidate->>'brief'));
  update public.spry_wl_projects set p4_packet_sha256=candidate->>'sha256' where implementation_order_id=oid and client_id=cid;
  return result;
 end if;
 if coalesce(enabled,false) and p_action='project_state' and p_data->>'state'='offered' then
  if not spry_private.wl_founder() then raise exception 'Founder required' using errcode='42501'; end if;
  select * into p from public.spry_wl_projects where id=(p_data->>'project_id')::uuid for update;
  if p.implementation_order_id is null or p.p4_packet_sha256 is null then raise exception 'Masked scope packet required; legacy draft must not be released'; end if;
  candidate:=spry_private.p4_order_packet(p.implementation_order_id,p.client_id);
  if candidate->>'sha256' is distinct from p.p4_packet_sha256 or candidate->>'brief' is distinct from p.brief then raise exception 'Approved scope changed; stop and reconcile'; end if;
  -- Current masked projection and owner scope confirmation required; existing offer checks remain.
  return spry_private.wl_action_before_structured_packet(p_action,p_data||jsonb_build_object('masking_reviewed',true));
 end if;
 return spry_private.wl_action_before_structured_packet(p_action,p_data);
end $$;
revoke all on function public.spry_wl_action(text,jsonb) from public,anon,authenticated;
grant execute on function public.spry_wl_action(text,jsonb) to authenticated;
commit;
