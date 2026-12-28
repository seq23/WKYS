// "Not a real flag" (c1qnmy). Every case here guards one promise: the mark is record-only, the server never trusts the
// client's flag, a missing migration is refused/absent (never silent), and the weekly read only writes text.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blueprintFounder} from '../server/blueprint-founder.mjs';
import {buildDigest} from '../server/blueprint-founder-digest.mjs';
import {findFlag,markArgs,proposeFix,isoWeek,weeklyFlagRead,flagKey} from '../server/not-a-flag.mjs';
import {notAFlagControl,flagFindingsNode,renderDigestCard} from '../assets/blueprint-founder.js';

const client='11111111-1111-4111-8111-111111111111';
const sha='a'.repeat(64);
const cand=(over={})=>({client_id:client,client_name:'Acme Ops',revision:1,assessment_revision:0,state:'needs_qa',report:'x'.repeat(200),proposal:'',
 export_json:{version:1,report_sha256:sha,sections:{},financial_model:{},financial_inputs:{},evidence:[]},intake:{buyer_family:'owner',automation_scope:'business'},
 scheduled_release_at:null,paid_at:'2026-12-05T12:00:00Z',submitted_at:'2026-12-06T12:00:00Z',published_at:null,founder_override_reason:'',
 qa_findings:[{section:'Executive summary',issue:'Minor wording preference on 3 of 5 steps'}],...over});

// 1. The key: stable, digit-folded (the same flag with other numbers is one flag), different kinds or sections differ.
{const a={kind:'held_finding',where:'Executive summary',text:'The pass bar reads 4 of 5 here.'};
 assert.equal(flagKey(a),flagKey({...a,text:'The pass bar reads 3 of 7 here.'}),'numbers do not split one flag into two');
 assert.notEqual(flagKey(a),flagKey({...a,where:'Architecture'}));
 assert.notEqual(flagKey(a),flagKey({...a,kind:'review_flag'}));
 assert.notEqual(flagKey(a),flagKey({...a,text:'A different problem entirely.'}));
 assert.ok(flagKey(a).length<=120);}

// 1b. A noted item (nothing to clear) is still one this order has, so it can be marked not real too.
{const c=cand({export_json:{...cand().export_json,sections:{Notes:[{text:'TEST saves $9,999'}]}}});
 const note=buildDigest(c).advisory.find(b=>b.kind==='figure_unsourced');assert.ok(note,'the fixture has a noted figure');
 assert.equal(findFlag(c,note)?.key,flagKey(note),'a noted item can be marked');assert.equal(findFlag(c,{...note,text:'forged'}),null);}

// 2. The server only accepts a flag this order really has.
const real=buildDigest(cand()).blocking.find(b=>b.kind==='held_finding');
assert.ok(real,'the fixture order has a held-finding flag (a test on an empty list proves nothing)');
{const c=cand();
 const f=findFlag(c,real);assert.ok(f);assert.equal(f.source,'reviewer');assert.equal(f.key,flagKey(real));
 assert.equal(findFlag(c,{...real,text:'Something the reviewer never said'}),null,'a forged text is refused');
 assert.equal(findFlag(c,{...real,where:'Invented section'}),null,'a forged section is refused');
 assert.equal(findFlag(c,{...real,kind:'review_flag'}),null,'a forged kind is refused');
 assert.equal(findFlag(c,null),null);assert.equal(findFlag(c,{kind:1,where:2,text:3}),null);
 const args=markArgs(client,1,f,'needs_qa');
 assert.deepEqual(Object.keys(args).sort(),['p_client','p_flag_key','p_label','p_revision','p_source','p_state'],'no customer text is sent to be stored');
 assert.ok(!JSON.stringify(args).includes('Minor wording'),'the stored label holds no customer text');}

// 3. The mark route: any state, record only, forged flag refused, stale revision refused, missing migration refused.
const mk=(over={},extra={})=>{const calls=[];const rpc=async(fn,args)=>{calls.push([fn,args]);
 if(extra[fn])return extra[fn](args);
 if(fn==='spry_blueprint_owner_allowed')return true;
 if(fn==='spry_blueprint_get')return cand(over);
 if(fn==='spry_blueprint_not_a_flag')return {recorded:true};
 return null;};return {calls,rpc};};
const post=(rpc,body)=>blueprintFounder({path:'admin/blueprints/not-a-flag',method:'POST',body,query:new URLSearchParams(),ownerRpc:rpc});
{const {calls,rpc}=mk();
 const r=await post(rpc,{client_id:client,revision:1,...real});assert.equal(r.recorded,true);
 assert.ok(calls.some(c=>c[0]==='spry_blueprint_not_a_flag'));
 const writers=calls.map(c=>c[0]).filter(n=>!['spry_blueprint_get','spry_blueprint_owner_allowed','spry_blueprint_not_a_flag'].includes(n));
 assert.deepEqual(writers,[],'marking changes no state, approval or delivery: only the mark RPC is called');}
for(const state of ['needs_qa','ready_for_founder_review','approved','scheduled','delivered','published']){const {calls,rpc}=mk({state});
 const r=await post(rpc,{client_id:client,revision:1,...real});assert.equal(r.recorded,true,`a flag can be marked in state ${state}`);
 assert.equal(calls.find(c=>c[0]==='spry_blueprint_not_a_flag')[1].p_state,state,'the state is recorded as it was, never changed');}
{const {calls,rpc}=mk();
 const bad=await post(rpc,{client_id:client,revision:1,kind:'held_finding',where:'Executive summary',text:'Invented by a forged request'}).catch(e=>e);
 assert.equal(bad.status,404,'a flag the order does not have is refused');
 assert.ok(!calls.some(c=>c[0]==='spry_blueprint_not_a_flag'),'nothing is recorded for a forged flag');
 const stale=await post(rpc,{client_id:client,revision:7,...real}).catch(e=>e);
 assert.equal(stale.status,409,'a stale revision is refused');
 assert.ok(!calls.some(c=>c[0]==='spry_blueprint_not_a_flag'));}
{const {rpc}=mk({}, {spry_blueprint_not_a_flag:async()=>{throw Object.assign(Error('Provider request failed (404).'),{status:502});}});
 const r=await post(rpc,{client_id:client,revision:1,...real}).catch(e=>e);
 assert.equal(r.status,503,'migration missing: refused, never "recorded"');assert.match(r.message,/not-a-flag\.sql/);}
{const {rpc}=mk({}, {spry_blueprint_not_a_flag:async()=>{throw Object.assign(Error('boom'),{status:500});}});
 const r=await post(rpc,{client_id:client,revision:1,...real}).catch(e=>e);
 assert.notEqual(r?.recorded,true,'a database failure is never reported as recorded');assert.ok(r instanceof Error);}

// 4. The two reads say "not set up" when the migration is missing and never invent data.
{const miss=async fn=>{if(fn==='spry_blueprint_owner_allowed')return true;if(fn==='spry_blueprint_get')return cand();throw Object.assign(Error('Provider request failed (404).'),{status:502});};
 const k=await blueprintFounder({path:'admin/blueprints/not-a-flag',method:'GET',body:{},query:new URLSearchParams({client}),ownerRpc:miss});
 assert.equal(k.available,false);assert.deepEqual(k.keys,[]);
 const f=await blueprintFounder({path:'admin/blueprints/flag-findings',method:'GET',body:{},query:new URLSearchParams(),ownerRpc:miss});
 assert.equal(f.available,false);assert.deepEqual(f.findings,[]);
 const ok=async fn=>fn==='spry_blueprint_owner_allowed'?true:fn==='spry_blueprint_get'?cand():fn==='spry_flag_not_real_keys'?['k1']:{last_run:{week:'2026-W52',marks_read:4,findings:1},findings:[{flag_key:'k1'}]};
 assert.deepEqual((await blueprintFounder({path:'admin/blueprints/not-a-flag',method:'GET',body:{},query:new URLSearchParams({client}),ownerRpc:ok})).keys,['k1']);
 assert.equal((await blueprintFounder({path:'admin/blueprints/flag-findings',method:'GET',body:{},query:new URLSearchParams(),ownerRpc:ok})).findings.length,1);
 const down=async fn=>{if(fn==='spry_blueprint_owner_allowed')return true;if(fn==='spry_blueprint_get')return cand();throw Object.assign(Error('db down'),{status:500});};
 await assert.rejects(()=>blueprintFounder({path:'admin/blueprints/flag-findings',method:'GET',body:{},query:new URLSearchParams(),ownerRpc:down}),/db down/,'a real outage is an error, not "empty"');}

// 5. The week is the founder's (Chicago) ISO week.
assert.equal(isoWeek(new Date('2026-12-23T12:00:00Z')),'2026-W52');
assert.equal(isoWeek(new Date('2026-12-28T04:00:00Z')),'2026-W52','Sunday 22:00 Chicago is still the old week');
assert.equal(isoWeek(new Date('2026-12-28T07:00:00Z')),'2026-W53','Monday 01:00 Chicago is the new week');
assert.equal(isoWeek(new Date('2027-01-04T07:00:00Z')),'2027-W01');

// 6. The weekly read.
const logs=[];const log=m=>logs.push(m);
const restErr=(status,message)=>Object.assign(new Error(message),{status});
const callFor=h=>async(path,method,body)=>{const name=path.split('/').pop();calls.push([name,body]);return h[name](body);};
let calls=[];
{calls=[];const row={flag_key:'held_finding:executive-summary:abc',source:'reviewer',flag_label:'held finding · Executive summary',times:3,orders:2,buyer_families:['owner']};
 const call=callFor({spry_flag_repeat_read:()=>({state:'read',week:'x',marks_read:5,rows:[row]}),spry_flag_findings_save:b=>({state:'saved',findings:b.p_rows.length})});
 assert.equal(await weeklyFlagRead(call,{now:new Date('2026-12-23T12:00:00Z'),log}),'done');
 const save=calls.find(c=>c[0]==='spry_flag_findings_save')[1];
 assert.equal(save.p_week,'2026-W52');assert.equal(save.p_marks_read,5);assert.equal(save.p_rows.length,1);
 assert.match(save.p_rows[0].proposed_fix,/nothing changes until you review the fix PR/);
 assert.ok(!JSON.stringify(save).includes('Minor wording'),'no customer text reaches a finding');}
{calls=[];const call=callFor({spry_flag_repeat_read:()=>({state:'not_due',week:'x'})});
 assert.equal(await weeklyFlagRead(call,{log}),'not_due');assert.equal(calls.length,1,'a week already read is not read again');}
{calls=[];logs.length=0;const call=async()=>{throw restErr(404,'not found');};
 assert.equal(await weeklyFlagRead(call,{log}),'absent');assert.ok(logs.some(l=>/not-a-flag\.sql/.test(l)),'a missing migration is named in the log');}
{const call=async()=>{throw restErr(500,'db down');};await assert.rejects(()=>weeklyFlagRead(call,{log}),/db down/,'an outage fails the read');}
for(const bad of [null,{},{state:'read'},{state:'read',rows:'x',marks_read:1},{state:'read',rows:[],marks_read:-1},{state:'weird'}]){
 await assert.rejects(()=>weeklyFlagRead(async()=>bad,{log}),/FLAG_READ_BAD_RECEIPT/,'a bad receipt is never "done": '+JSON.stringify(bad));}
{const row={flag_key:'k',source:'digest',flag_label:'x · y',times:2,orders:2};
 const call=callFor({spry_flag_repeat_read:()=>({state:'read',marks_read:2,rows:[row]}),spry_flag_findings_save:()=>({state:'saved',findings:0})});
 await assert.rejects(()=>weeklyFlagRead(call,{log}),/FLAG_READ_BAD_RECEIPT/,'a save that kept fewer findings than were read is not "done"');}
{const call=callFor({spry_flag_repeat_read:()=>({state:'read',marks_read:0,rows:[]}),spry_flag_findings_save:b=>({state:'saved',findings:b.p_rows.length})});
 assert.equal(await weeklyFlagRead(call,{log}),'done','an empty week is still recorded as read');}
assert.ok(!/paid|model|openai|anthropic|fetch\(/i.test(readFileSync('server/not-a-flag.mjs','utf8').replace(/\/\/.*$/gm,'')),'the weekly read makes no model or network call');
assert.ok(!proposeFix({source:'digest',flag_label:'a · b',times:2,orders:2}).includes('undefined'));

// 7. The tick runs the read for the business lane and a failure is loud.
{const tick=readFileSync('functions/api/funnel/[[path]].js','utf8');
 assert.match(tick,/weeklyFlagRead\(/);assert.match(tick,/flag_read_state/);assert.match(tick,/WKYS_FLAG_READ_FAILED/);
 const w=readFileSync('scheduler/worker.mjs','utf8');assert.match(w,/flag_read_state==='failed'/);}

// 8. The page: the button is on every flag including a cleared one, records only, and shows "Marked" once done.
{const node=tag=>({tagName:tag,textContent:'',children:[],attrs:{},dataset:{},listeners:{},value:'',checked:false,disabled:false,hidden:false,className:'',
  append(...k){this.children.push(...k);},replaceChildren(...k){this.children=k;},setAttribute(k,v){this.attrs[k]=v;},
  addEventListener(e,f){(this.listeners[e]||=[]).push(f);},async fire(e){for(const f of this.listeners[e]||[])await f({preventDefault(){}});}});
 const prev=globalThis.document;globalThis.document={createElement:node};
 try{
  const walk=(n,o=[])=>{o.push(n);for(const k of n.children||[])walk(k,o);return o;};
  const text=n=>walk(n).map(x=>x.textContent).join(' ');
  const flag={kind:'held_finding',where:'Executive summary',text:'The pass bar reads 4 of 5 here.'};
  assert.equal(notAFlagControl(flag,{}),null,'no handler, no button');
  let sent=null;const c=notAFlagControl(flag,{onMark:async f=>{sent=f;}});
  const b=walk(c).find(n=>n.tagName==='button');assert.equal(b.textContent,'Not a real flag');
  assert.match(b.title,/does not clear the flag, approve or hold the order/);
  await b.fire('click');assert.deepEqual(sent,flag);assert.match(text(c),/Marked: not a real flag/);
  assert.ok(!walk(c).some(n=>n.tagName==='button'),'a marked flag has no second button');
  const already=notAFlagControl(flag,{onMark:async()=>{throw Error('must not be called');},marks:new Set([flagKey(flag)])});
  assert.match(text(already),/Marked: not a real flag/);
  const failing=notAFlagControl(flag,{onMark:async()=>{throw Error('Marking flags starts once supabase/not-a-flag.sql is applied.');}});
  await walk(failing).find(n=>n.tagName==='button').fire('click');
  assert.match(text(failing),/not-a-flag\.sql/,'a refused mark shows the reason and does not say "Marked"');assert.ok(!/Marked: not a real flag/.test(text(failing)));
  // On the digest card: a flag the founder already cleared still carries the button.
  const d=buildDigest(cand());
  const card=renderDigestCard({digest:d,stored:true,cleared:true,digest_sha256:'b'.repeat(64),approvable:false},{onNotFlag:async()=>{}});
  if(d.blocking.length)assert.ok(walk(card).some(n=>n.tagName==='button'&&n.textContent==='Not a real flag'),'cleared flags still offer the button');
  // The findings box.
  assert.match(text(flagFindingsNode({available:false})),/not been applied|not set up/);
  assert.match(text(flagFindingsNode({available:true,last_run:null,findings:[]})),/has not run yet/);
  assert.match(text(flagFindingsNode({available:true,last_run:{week:'2026-W52',marks_read:4,findings:0},findings:[]})),/No flag has been marked not real on 2 or more orders/);
  const full=flagFindingsNode({available:true,last_run:{week:'2026-W52',marks_read:4,findings:1},findings:[{flag_label:'held finding · Executive summary',orders:2,times:3,proposed_fix:'Change the reviewer rule.'}]});
  assert.match(text(full),/held finding · Executive summary · 2 orders · 3 marks/);assert.match(text(full),/Change the reviewer rule\./);
 }finally{globalThis.document=prev;}}

// 9. The migration is registered, probed, applied once, and holds no customer text.
{const inv=readFileSync('scripts/activation/acceptance-inventory.mjs','utf8');
 assert.match(inv,/\["not_a_flag", "not-a-flag\.sql"\]/);assert.match(inv,/"not-a-flag-smoke\.sql"/);assert.match(inv,/migration='not-a-flag'\) as not_a_flag/);
 const sql=readFileSync('supabase/not-a-flag.sql','utf8');
 assert.match(sql,/values\('not-a-flag'\)/);assert.match(sql,/on delete cascade/);assert.match(sql,/count\(distinct client_id\)>=2/);
 assert.ok(!/drop\s+(table|column)|delete\s+from|truncate/i.test(sql.replace(/--.*$/gm,'')),'the migration is additive only');
 assert.match(sql,/grant execute on function[\s\S]*spry_flag_repeat_read[\s\S]*to service_role/);}
console.log('Not a real flag: mark is record-only, forged flags refused, weekly read writes text only.');
