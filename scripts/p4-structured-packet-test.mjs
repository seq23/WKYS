import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fulfillment} from '../server/fulfillment.mjs';
const origin='https://wekeepyouspry.com',env={SPRY_SUPABASE_URL:'https://mock.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_mock',SPRY_FUNNEL_SERVICE_KEY:'service-test',SPRY_FULFILLMENT_ENABLED:'true'};
const orig=globalThis.fetch;let allowed=true,calls=[];
try{globalThis.fetch=async(url,opts)=>{let p=new URL(url).pathname;if(p.endsWith('/user'))return Response.json({id:'11111111-1111-4111-8111-111111111111'});if(p.endsWith('/spry_wl_action')){const b=JSON.parse(opts.body);calls.push(b);if(!allowed)return Response.json({message:'denied'},{status:403});return Response.json({ready:true,limited:false,brief:'Masked technical scope',sha256:'a'.repeat(64)});}throw Error('Unexpected path '+p);};
 const run=(action,token=true)=>fulfillment(new Request(origin+'/api/fulfillment/action',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer test.jwt.value'}:{})},body:JSON.stringify({action,data:{implementation_order_id:'22222222-2222-4222-8222-222222222222',client_id:'33333333-3333-4333-8333-333333333333'}})}),env,'action');
 assert.equal((await run('packet_preview',false)).status,401);assert.equal(calls.length,0);assert.equal((await run('packet_preview')).status,200);assert.equal(calls[0].p_action,'packet_preview');allowed=false;assert.notEqual((await run('packet_preview')).status,200);
}finally{globalThis.fetch=orig;}
const sql=readFileSync('supabase/p4-structured-packet.sql','utf8');for(const term of ['wl_p4_paid(oid,cid)','proposal_snapshot','packet_confirmed','packet_sha256','wl_action_before_structured_packet','Masked scope packet required','p4_structured_packet_enabled','existing_scope_deterministic_redaction','provider_calls',"regexp_replace(brief,'***='||term",'p4_relay_text_safe(part)','Approved scope changed'])assert.ok(sql.includes(term),term);
const ui=readFileSync('assets/fulfillment.js','utf8');assert.match(ui,/let autoPacket=false/);assert.match(ui,/no manual redaction/);assert.match(ui,/packet_sha256:generated.sha256/);
console.log('P4 packet gateway auth and source safeguards pass; deterministic SQL fixture and real privacy/scope acceptance remain unexecuted.');
