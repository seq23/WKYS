-- Rollback-only scope projection and privacy fixture. No model/provider calls.
begin;
do $$ declare r jsonb; begin
 r:=spry_private.p4_packet_candidate(E'Customer name: Alice Example\nCompany: Example Corp\nImplement document ingestion using a 250 MB limit, route failed records into a review queue, preserve the 3 approval steps. Alice Example at Example Corp, ALICE@EXAMPLE.COM, +1 (901) 555-0123, https://example.com. Retail price: $10,000.',array['Alice Example','Alice','Example Corp','example.com']);
 if r->>'ready'<>'true' or r->>'provider_calls'<>'0' or r->>'brief' !~ '250 MB limit' or r->>'brief' !~ '3 approval steps' or r->>'brief' ~* 'alice|example\.com|example corp|555-0123|\$10,000' then raise exception 'Redaction or scope preservation failed: %',r; end if;
 r:=spry_private.p4_packet_candidate('{"deliverables":"Build CRM routing and duplicate detection","dependencies":"Test records only","milestones":"Deliver test build in 14 days","acceptance":"Verify duplicate detection","exclusions":"No production deployment","handover":"Document configuration and restore process"}',array['Example Corp']);
 if r->>'ready'<>'true' or r->>'brief' !~ 'duplicate detection' or r->>'brief' !~ '14 days' then raise exception 'Direct structured scope not preserved'; end if;
 r:=spry_private.p4_packet_candidate('Build integration; api_key: sk-veryprivatevalue12345678',array[]::text[]);
 if r->>'ready'<>'false' or r ? 'brief' then raise exception 'Credential-bearing scope must be held'; end if;
 r:=spry_private.p4_packet_candidate('{"unknown":"Customer private record"}',array[]::text[]);
 if r->>'ready'<>'false' or r ? 'brief' then raise exception 'Unknown JSON shape must be held'; end if;
 if has_function_privilege('authenticated','spry_private.p4_order_packet(uuid,uuid)','EXECUTE') or has_function_privilege('authenticated','spry_private.wl_action_before_structured_packet(text,jsonb)','EXECUTE') or has_function_privilege('authenticated','spry_private.p4_packet_candidate(text,text[])','EXECUTE') then raise exception 'Internal wrapper bypass'; end if;
end $$;
rollback;
