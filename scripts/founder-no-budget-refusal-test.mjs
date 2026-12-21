// Her words 21 Dec 2026: "the word budget being the cause of a quality check refusal is petty and that type of thing needs to be
// stripped at the root". A refused founder call names its real reason; the SQL itself is proven by its smoke file in CI.
import assert from 'node:assert/strict';
import {reserveProvider} from '../server/assessment-metering.mjs';
const client='11111111-1111-4111-8111-111111111111';
const ask=async rows=>{const call=async path=>{
  if(path.includes('/rpc/spry_reserve_assessment_provider'))return null;
  if(path.includes('spry_ai_operations'))return [{paused:rows.paused===true}];
  if(path.includes('spry_assessments')){if(rows.unread)throw new Error('down');return [{revision:25,draft_status:'ready',ai_consent_at:'2026-12-01',...rows.a}];}
  throw new Error('unexpected '+path);};
 try{await reserveProvider(call,{provider:'gemini',purpose:'publication_review',model:'m',input:1,output:1,client,revision:25,actor:client});}catch(e){return e;}
 assert.fail('a refused reservation must throw');};
for(const [rows,want] of [[{paused:true},/paused in Settings/],[{a:{draft_status:'running'}},/being written right now/],[{a:{revision:26}},/Reload the page/],[{a:{ai_consent_at:null}},/withdrawn permission/],[{},/did not start/],[{unread:true},/did not start/]]){
 const e=await ask(rows);assert.equal(e.status,409);assert.match(e.message,want);assert.doesNotMatch(e.message,/budget|exhausted|limit/i);assert.match(e.message,/[Nn]othing was charged/);
}
console.log('founder-no-budget-refusal-test: PASS');
