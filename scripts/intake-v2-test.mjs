// Intake v2 (11 Dec 2026): the expert panel's final intake with the owner's overrides (same card for every workflow,
// optional free-writing boxes everywhere, warnings and a required confirmation instead of PII scanning).
// Proves on the real module, the real save route and the 11 rewritten test buyers:
// each buyer type sees only its pack; required versus optional is enforced; "Not sure" is accepted everywhere; cards
// are uncapped and every card has the same minimum; free-writing boxes are present, optional and round-trip; the
// confirmation is required and stored with a server timestamp; an old v1 intake still loads; stable IDs round-trip;
// the contradiction flags fire; the cockpit summary is built; abuse is refused with 400 and nothing saved.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import * as I from '../assets/intake-v2.js';
import {buildV2Answers} from '../server/intake-v2-save.mjs';
import {missingIntake} from '../assets/assessment-questions.js';
import {profileAnswers,profileById} from './activation/p0-quality-profiles.mjs';
import {onRequest} from '../functions/api/funnel/[[path]].js';

const dir=new URL('./fixtures/intake-v2/',import.meta.url);
const fixtures=Object.fromEntries(readdirSync(dir).filter(f=>f.endsWith('-v2.json')).map(f=>[f.replace('-v2.json',''),JSON.parse(readFileSync(new URL(f,dir),'utf8'))]));
const TYPES=I.BUYER_TYPES.map(t=>t.id);
const BUYERS=['buyer-solo','buyer-owner','buyer-multi-venture','buyer-functional','buyer-ai-leader','buyer-pe','buyer-champion','buyer-individual','buyer-combined','buyer-division','buyer-technology'];
const EXTRA_BUYERS=['buyer-division-film','buyer-solo-coach']; // fixture only, no recorded replies yet (scripts/replay/saved-drafts.mjs EXTRA_BUYERS)
const status=fn=>{try{fn();return 200;}catch(e){return e.status||500;}};

// 1. The 11 rewritten test buyers are complete, the right type, and keep their workflows as cards.
assert.deepEqual(Object.keys(fixtures).sort(),[...BUYERS,...EXTRA_BUYERS].sort(),'one v2 fixture per test buyer');
for(const [id,f] of Object.entries(fixtures)){
 assert.equal(f.intake_version,2,id);const v=I.normalizeIntakeV2(f.v2);
 assert.equal(v.c1,id==='buyer-division-film'?'division':id==='buyer-solo-coach'?'solo':id.replace('buyer-','').replace('-','_'),id);
 assert.deepEqual(I.missingIntakeV2(v),[],id+' is complete');
 assert.ok(v.wf.length>=3,id+' keeps its workflows');
 // stable IDs round-trip: what is saved is what loads, byte for byte
 assert.deepEqual(I.normalizeIntakeV2(JSON.parse(JSON.stringify(v))),v,id+' round-trips');
 // the old engine's keys are rebuilt from v2 and satisfy the v1 completeness check it relies on
 assert.deepEqual(missingIntake(I.legacyProjection(v)),[],id+' projects to a complete v1 shape');
}

// 2. Each buyer type sees only its own pack, and the must-find questions are there.
const packIds=Object.fromEntries(TYPES.map(t=>[t,new Set(I.packFieldIds(t))]));
for(const t of TYPES){
 const seen=new Set(I.visibleFields(t).map(f=>f.id));
 for(const u of TYPES)for(const id of packIds[u])assert.equal(seen.has(id),u===t,`${t} sees ${id}: ${u===t}`);
}
const vis=(t,id)=>I.visibleFields(t).some(f=>f.id===id),wfVis=(t,id)=>I.wfFieldsFor(t).some(f=>f.id===id);
assert.ok(!wfVis('solo','who')&&!wfVis('solo','people')&&vis('solo','s2')&&/rate/.test(I.fieldLabel(I.ALL_FIELDS.get('c13'),'solo')),'solo: no team questions, client count, rate');
assert.ok(wfVis('multi_venture','venture')&&vis('multi_venture','mv1')&&I.ALL_FIELDS.get('mv4_separate').prefill().length===4,'multi-venture: venture rows, tag, separation pre-ticked');
assert.ok(vis('functional','f2')&&vis('functional','f1_roles')&&vis('functional','c13'),'functional: approvers, roles, hourly band');
assert.ok(vis('ai_leader','a2')&&vis('ai_leader','a3')&&vis('ai_leader','c13'),'AI leader: approved platforms, proof metric, hourly band');
assert.ok(vis('owner','o2')&&vis('owner','c13')&&vis('owner','c14')&&vis('owner','after_hours'),'owner: roles, staff cost, spend, after hours');
assert.ok(vis('pe','p1_nick')&&vis('pe','p4_count')&&vis('pe','c13')&&I.showsNdaLine('pe'),'PE: nickname, repeat, band, NDA line');
assert.ok(vis('champion','ch2_tools')&&vis('champion','ch1_sponsor')&&I.showsNdaLine('champion')&&!I.showsNdaLine('owner'),'champion: tools allowed, sponsor, NDA line');
assert.ok(!vis('individual','c13')&&!vis('individual','c20')&&vis('individual','i2_phone')&&!I.goalOptions('individual').some(g=>g.id==='renewals'),'individual: no wage, no renewals goal, device');
assert.ok(wfVis('combined','lane')&&I.ALL_FIELDS.get('cb2').prefill().length===3,'combined: lane per workflow, separation pre-ticked');
assert.ok(vis('division','d1_units')&&vis('division','d2')&&vis('division','c13'),'division: units, approvers, band');
assert.ok(vis('technology','t1')&&wfVis('technology','t_access')&&vis('technology','t3')&&vis('technology','t4'),'technology: records, read/write, residency, platform');
assert.ok(!I.goalOptions('individual').some(g=>/customer/i.test(g.label)),'individual goals carry no business words');

// 3. Required versus optional: an empty intake lists every required field of its type and never an optional one.
for(const t of TYPES){
 const miss=new Set(I.missingIntakeV2({c1:t}).map(([k])=>k));
 for(const f of I.visibleFields(t)){const req=typeof f.req==='function'?f.req(t):f.req;if(f.prefill||f.id==='c1'||f.showIf)continue;assert.equal(miss.has(f.id),!!req,`${t}.${f.id} required=${!!req}`);}
 assert.ok(miss.has('wf'),'at least one workflow');assert.ok(!miss.has('core_notes')&&!miss.has('pack_notes')&&!miss.has('final_notes'));
}
assert.ok(I.missingIntakeV2({c1:'individual'}).every(([k])=>k!=='c14'),'monthly spend optional for individuals');

// 4. "Not sure" is accepted for every required field of every type, cards included.
for(const [id,f] of Object.entries(fixtures)){
 const v=structuredClone(f.v2),t=v.c1;
 for(const fl of I.visibleFields(t))if(fl.id!=='c1'&&(typeof fl.req==='function'?fl.req(t):fl.req))v[fl.id]=I.NOT_SURE;
 delete v.c1b_sub;
 for(const w of v.wf)for(const fl of I.wfFieldsFor(t))if(fl.id!=='name'&&(typeof fl.req==='function'?fl.req(t,w):fl.req))w[fl.id]=I.NOT_SURE;
 const n=I.normalizeIntakeV2(v);assert.deepEqual(I.missingIntakeV2(n),[],id+': all Not sure still complete');
 assert.ok(I.notSureList(n).length>10);
 // Never inflate (11 Dec 2026): every answer "Not sure" is 0 hours, each card labelled "measure in week 1"; never dollars.
 const tot=I.totals(n);assert.equal(tot.hours_week,0,id+': all Not sure is 0 hours');assert.equal(tot.to_measure,n.wf.length);
 assert.ok(tot.value_week_usd===null||tot.value_week_usd===0,id+': no dollars from guessed hours');
 for(const r of I.rankWorkflows(n)){assert.equal(r.hours,0);assert.ok(r.measure&&r.assumptions.length>0&&r.assumptions.every(([ref,why])=>ref.startsWith(`wf.${r.id}.`)&&why===I.MEASURE),id+' labelled measure in week 1');}
 assert.match(I.legacyProjection(n).workflows,new RegExp(I.MEASURE),'the engine is told to measure, not given a guess');
}
// One "Not sure" on a card zeroes that card only; given answers count in full; projects and seasonal work never guess.
{const w={id:'wq1',name:'x',freq_n:'10',freq_per:'week',minutes:'30',tool:'t',starts:'email',ends:'message'},v={c1:'solo'};
 assert.equal(I.workflowHours(v,w).hours,5);assert.equal(I.workflowHours(v,{...w,minutes:I.NOT_SURE}).hours,0);
 assert.equal(I.workflowHours(v,{...w,freq_n:I.NOT_SURE}).hours,0);assert.equal(I.workflowHours(v,{...w,freq_per:I.NOT_SURE}).hours,0);
 assert.equal(I.workflowHours(v,{...w,freq_per:'seasonal',freq_n:undefined}).hours,0,'seasonal with no count: measure, never 4 a year');
 assert.equal(I.workflowHours(v,{...w,freq_per:'seasonal',freq_n:'52'}).hours,0.5,'seasonal count is times a year');
 assert.equal(I.workflowHours(v,{...w,freq_per:'project',freq_n:'2'}).hours,0,'per project with no projects a month: measure');
 assert.equal(I.workflowHours(v,{...w,freq_per:'project',freq_n:'2',per_month:'13'}).hours,Math.round(2*13*12/52*30/60*100)/100);}

// 5. Uncapped cards, every card the same minimum, optional never blocks; ranking, star and reorder.
{const base=structuredClone(fixtures['buyer-owner'].v2),tmpl=base.wf[0];
 base.wf=Array.from({length:40},(_,i)=>({...tmpl,id:'w'+i.toString(36)+'x',name:'Task '+i,freq_n:String(i+1),freq_per:'week',minutes:'15'}));
 const v=I.normalizeIntakeV2(base);assert.equal(v.wf.length,40);assert.deepEqual(I.missingIntakeV2(v),[]);
 const r=I.rankWorkflows(v);assert.equal(r.filter(x=>x.plan==='full').length,15);assert.equal(r.filter(x=>x.plan==='ranked').length,25);
 assert.equal(r[0].name,'Task 39','ranked by weekly hours');
 const starred=I.rankWorkflows({...v,star:v.wf[0].id});assert.equal(starred.findIndex(x=>x.starred),14,'the star is always in the top 15');
 const order=[...v.wf].map(w=>w.id);const moved=I.rankWorkflows({...v,order});assert.equal(moved[0].id,v.wf[0].id,'the buyer’s order wins');
 const req=I.wfFieldsFor('owner').filter(f=>typeof f.req==='function'?f.req('owner',v.wf[33]):f.req).map(f=>f.id);
 assert.deepEqual(req.sort(),['ends','freq_n','freq_per','minutes','name','people','starts','tool','who'].sort(),'the same minimum on every card');
 for(const id of req){const c=structuredClone(v);delete c.wf[33][id];if(id==='freq_per')delete c.wf[33].freq_n;assert.ok(I.missingIntakeV2(c).some(([k])=>k===`wf.${c.wf[33].id}.${id==='freq_per'?'freq_per':id}`),'card 34 missing '+id);}
 const bare=structuredClone(v);for(const f of I.wfFieldsFor('owner'))if(!req.includes(f.id))delete bare.wf[20][f.id];assert.deepEqual(I.missingIntakeV2(bare),[],'optional card fields never block');
 assert.equal(status(()=>I.normalizeIntakeV2({...v,wf:Array.from({length:I.MAX_WORKFLOWS+1},(_,i)=>({id:'w'+i.toString(36)}))})),400,'abuse bound only');
 // a seasonal card needs no count; a weekly one does
 const s=structuredClone(v);delete s.wf[1].freq_n;s.wf[1].freq_per='seasonal';assert.deepEqual(I.missingIntakeV2(s),[]);
 // champion pilot on a blocked tool, and the type-specific required card fields
 assert.ok(I.wfFieldsFor('champion').find(f=>f.id==='ch_allowed').req,'champion: tool allowed is required');
}

// 6. Free-writing boxes: present, optional, round-trip, bounded, under the same reminder.
{const v=structuredClone(fixtures['buyer-solo'].v2);const big='x'.repeat(2000);
 Object.assign(v,{core_notes:big,pack_notes:'pack',final_notes:'final'});v.wf[0].notes='card note';
 const n=I.normalizeIntakeV2(v);assert.equal(n.core_notes,big);assert.equal(n.wf[0].notes,'card note');
 assert.equal(status(()=>I.normalizeIntakeV2({...v,final_notes:big+'x'})),400,'2,000 characters at most');
 const c=structuredClone(v);c.wf[0].notes=big+'x';assert.equal(status(()=>I.normalizeIntakeV2(c)),400);
 for(const id of ['core_notes','pack_notes','final_notes'])assert.ok(I.ALL_FIELDS.get(id).note&&!I.ALL_FIELDS.get(id).req&&I.ALL_FIELDS.get(id).why===I.NOTE_REMINDER,id);
 assert.ok(I.WF_FIELDS.find(f=>f.id==='notes').note);
 const p=I.legacyProjection(n);assert.ok(p.customer_notes.includes('pack')&&p.customer_notes.includes('final')&&p.workflows.includes('card note'),'the engine reads every box');
 const s=I.intakeSummary({intake_version:2,v2:n});assert.equal(s.notes.pack_notes,'pack');assert.equal(s.workflow_notes[0].notes,'card note');
 for(const t of TYPES)for(const id of ['core_notes','pack_notes','final_notes'])assert.ok(vis(t,id),`${t} sees ${id}`);
}

// 7. Warnings and the confirmation (owner, 11 Dec 2026: burden on the buyer). Safety texts are pinned word for word.
assert.equal(I.FIRST_SCREEN_WARNING,'Don’t enter real customer names, contact details, payment or bank details, passwords, health or patient information, or anything you’re under an NDA or company policy not to share. Use nicknames and made-up examples. You’re responsible for what you enter.');
assert.equal(I.NOTE_REMINDER,'No real customer names or details. Use nicknames and made-up examples. Use first names or roles; no account numbers, passwords or door codes.');
assert.equal(I.SUBMIT_ACK,'I confirm I haven’t entered real customer or third-party personal data, payment details, passwords, regulated records or confidential information I’m not allowed to share, and I’m responsible for what I entered under the Blueprint agreement. '+I.AI_PLANNING_LINE);
// Legal line (owner, 11 Dec 2026), pinned word for word: on the first screen and in the required confirmation.
assert.equal(I.AI_PLANNING_LINE,'I understand the Blueprint is AI-generated planning, not advice from a lawyer, CPA, tax or financial adviser, and I’ll get professional review before acting on legal, tax or financial matters.');
assert.ok(I.SUBMIT_ACK.endsWith(I.AI_PLANNING_LINE)&&I.SUBMIT_ACK.includes('I’m responsible for what I entered'),'the confirmation keeps the data warning and adds the AI-planning line');
assert.match(readFileSync(new URL('../assets/intake-v2-form.js',import.meta.url),'utf8'),/createTextNode\(AI_PLANNING_LINE\)/,'drawn on the first screen');
{const form=readFileSync(new URL('../assets/intake-v2-form.js',import.meta.url),'utf8');
 assert.match(form,/FIRST_SCREEN_WARNING\)/,'first-screen warning drawn');assert.match(form,/if\(TEXT_KINDS\.has\(f\.kind\)\)box\.append\(el\('p',NOTE_HINT,'iv2-why'\),el\('p',NOTE_REMINDER/,'hint and reminder under every free-text box');
 assert.equal(I.NOTE_HINT,'Tell us anything; we’ll turn it into a plan or tell you what we’d do instead.');
 assert.match(form,/SUBMIT_ACK/);assert.match(form,/HEALTH_CONSENT/);assert.match(form,/NDA_LINE/);assert.match(form,/PATIENT_LINE/);
 for(const src of [form,readFileSync(new URL('../assets/intake-v2.js',import.meta.url),'utf8')])assert.doesNotMatch(src,/no (?:ai )?training|not used (?:for|to) train|never train/i,'no "no training" claim until the route is proven');}
{const v=fixtures['buyer-solo'].v2,{ack,...noAck}=v;assert.equal(ack,true);
 assert.equal(status(()=>buildV2Answers({answers:{intake_version:2,v2:noAck},submit:true,ai_consent:true})),400,'the confirmation is required to submit');
 assert.equal(status(()=>buildV2Answers({answers:{intake_version:2,v2:{...v,ack:false}},submit:true,ai_consent:true})),400);
 assert.equal(status(()=>buildV2Answers({answers:{intake_version:2,v2:v},submit:true,ai_consent:false})),400,'AI consent still required');
 const saved=buildV2Answers({answers:{intake_version:2,v2:noAck},submit:false});assert.equal(saved.ack_record,undefined,'a draft save never records acceptance');
 const done=buildV2Answers({answers:{intake_version:2,v2:v},submit:true,ai_consent:true},{now:()=>new Date('2026-12-11T15:04:05.000Z')});
 assert.deepEqual(done.ack_record,{accepted_at:'2026-12-11T15:04:05.000Z',text:I.SUBMIT_ACK,text_version:I.SUBMIT_ACK_VERSION},'acceptance stored with a server timestamp');
 assert.equal(status(()=>buildV2Answers({answers:{intake_version:2,v2:v,ack_record:{accepted_at:'1999-01-01'}},submit:false})),400,'a client-sent acceptance is refused');
 assert.equal(status(()=>buildV2Answers({answers:{intake_version:2,v2:{...v,ack_record:{}}},submit:false})),400);
 // health chip needs its consent line
 const ind=structuredClone(fixtures['buyer-individual'].v2);ind.i1=[...new Set([...(ind.i1||[]),'health'])];delete ind.health_consent;
 assert.ok(I.missingIntakeV2(ind).some(([k])=>k==='health_consent'));ind.health_consent=true;assert.ok(!I.missingIntakeV2(ind).some(([k])=>k==='health_consent'));
 assert.ok(I.showsPatientLine({c7b:['hipaa']})&&!I.showsPatientLine({c7b:['none']}));}

// 8. Abuse: every caller is lying. Unknown keys, wrong choices, foreign ids and control characters are refused.
{const v=fixtures['buyer-pe'].v2;const bad=x=>status(()=>I.normalizeIntakeV2(x));
 assert.equal(bad({...v,role_override:'admin'}),400);assert.equal(bad({...v,c6:'act_everything'}),400);assert.equal(bad({...v,c4_goals:['hours_back','x']}),400);
 assert.equal(bad({...v,p2:['revenue','margin','cash']}),400,'pick limits hold');
 assert.equal(bad({...v,star:'wzzz'}),400);assert.equal(bad({...v,order:['wzzz']}),400);
 assert.equal(bad({...v,wf:[v.wf[0],{...v.wf[1],id:v.wf[0].id}]}),400,'duplicate workflow id');
 assert.equal(bad({...v,wf:[{...v.wf[0],admin:true}]}),400);assert.equal(bad({...v,c2:'a\u0000b'}),400);
 assert.equal(bad({...v,c16_start:'2026-02-30'}),400,'impossible date');assert.equal(bad({...v,wf:[{...v.wf[0],freq_n:'-3'}]}),400);
 assert.equal(bad({...v,c10:[{tool:'x',secret:'y'}]}),400,'unknown row column');
 assert.equal(status(()=>buildV2Answers({answers:{intake_version:2,v2:v,profile:'injected v1 text'},submit:false})),400,'v1 keys never ride along');
 const kept=I.normalizeIntakeV2({...v,c1:'solo',p1_nick:'Zephyrcorp'});assert.equal(kept.p1_nick,'Zephyrcorp','a type change hides, never deletes, the old pack');
 assert.ok(!JSON.stringify(I.legacyProjection(kept)).includes('Zephyrcorp'),'hidden pack answers are not sent on as the new type');}

// 9. An old v1 intake still loads, and is marked v1.
{const v1=profileAnswers(profileById('buyer-solo'));
 assert.equal(I.intakeVersion(v1),1);const s=I.intakeSummary(v1);assert.equal(s.version,1);assert.match(s.note,/v1 intake/);
 const loaded=I.fromLegacy(v1);assert.equal(loaded.c1,'solo');assert.ok(loaded.wf.length>=1&&loaded.wf.every(w=>/^w[a-z0-9]+$/.test(w.id)));
 assert.ok(loaded.final_notes.startsWith('Earlier answers:'));assert.doesNotThrow(()=>I.normalizeIntakeV2(loaded),'a mapped v1 intake saves as v2');
 assert.deepEqual(missingIntake(v1),[],'v1 answers still satisfy the v1 checks the current engine uses');
 assert.equal(I.intakeVersion({intake_version:2,v2:fixtures['buyer-solo'].v2}),2);}

// 10. Contradiction flags (cockpit), each positive and negative.
{const codes=v=>I.contradictions(I.normalizeIntakeV2(v)).map(c=>c.code);
 const solo=fixtures['buyer-solo'].v2,tech=fixtures['buyer-technology'].v2,champ=fixtures['buyer-champion'].v2;
 assert.ok(codes({...solo,c11:'hire',c14:'zero'}).includes('zero_budget_hire'));assert.ok(!codes({...solo,c11:'me',c14:'zero'}).includes('zero_budget_hire'));
 const many={...solo,c12:'1_2',wf:Array.from({length:15},(_,i)=>({...solo.wf[0],id:'wm'+i}))};assert.ok(codes(many).includes('setup_hours_low'));assert.ok(!codes({...many,c12:'6_10'}).includes('setup_hours_low'));
 assert.ok(codes({...tech,t2:[]}).includes('tech_no_platform'));assert.ok(!codes(tech).includes('tech_no_platform'));
 const blocked=structuredClone(champ);const first=I.rankWorkflows(I.normalizeIntakeV2(blocked))[0].id;blocked.wf.find(w=>w.id===first).ch_allowed='no';
 assert.ok(codes(blocked).includes('champion_tool_blocked'));blocked.wf.find(w=>w.id===first).ch_allowed='yes';assert.ok(!codes(blocked).includes('champion_tool_blocked'));
 assert.ok(codes({...solo,c7b:['hipaa'],c7a:{passwords:'never'}}).includes('regime_unprotected'));assert.ok(codes({...solo,c7b:['hipaa'],c7a:{passwords:'never',health:'fine'}}).includes('regime_unprotected'),'health marked fine under HIPAA');
 for(const x of ['never','approved'])assert.ok(!codes({...solo,c7b:['hipaa'],c7a:{passwords:'never',health:x}}).includes('regime_unprotected'),x+' protects');
 assert.ok(codes({...solo,c7b:['export_control'],c7a:{customer_drawings:'fine'}}).includes('regime_unprotected'),'export control needs drawings protected');
 // summary card carries type, hours, hourly source, the top 15 with refs, the Not-sure count and the flags
 const s=I.intakeSummary({intake_version:2,v2:{...solo,c11:'hire',c14:'zero'},ack_record:{accepted_at:'2026-12-11T00:00:00.000Z',text:I.SUBMIT_ACK}});
 assert.equal(s.type,'solo');assert.ok(s.hours_week>0);assert.ok(['given','median'].includes(s.hourly.source));assert.ok(s.top.every(t=>/^wf\.w[a-z0-9]+\.name$/.test(t.ref)));
 assert.ok(s.contradictions.some(c=>c.code==='zero_budget_hire'));assert.equal(s.ack.accepted_at,'2026-12-11T00:00:00.000Z');
 const ind=I.intakeSummary({intake_version:2,v2:fixtures['buyer-individual'].v2});assert.equal(ind.hourly,null,'individuals: time back, never dollars');assert.equal(ind.value_week_usd,null);
 const median=I.hourlyRate({c1:'technology',c13:I.NOT_SURE});assert.equal(median.source,'median');assert.match(median.label,/median/);}

// 11. The real save route: the v2 body is whitelisted, saved, and the acceptance recorded; v1 saves are untouched.
{const env={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'fixture-service-key'};
 const origin='https://wekeepyouspry.com',client='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222';
  // What the database does (supabase/p0-fulfillment.sql): the answers as jsonb text, refused with null over 180,000 bytes.
 const jsonbText=x=>Array.isArray(x)?'['+x.map(jsonbText).join(', ')+']':x&&typeof x==='object'?'{'+Object.entries(x).map(([k,y])=>JSON.stringify(k)+': '+jsonbText(y)).join(', ')+'}':JSON.stringify(x);
 let record={client_id:client,answers:{},status:'intake',revision:0},patches=0;const original=globalThis.fetch;
 globalThis.fetch=async(url,opts)=>{const p=new URL(url).pathname,body=opts?.body?JSON.parse(opts.body):null;
  if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'fixture@example.com'});
  if(p.endsWith('/spry_founders'))return Response.json([]);
  if(p.endsWith('/spry_memberships'))return Response.json([{client_id:client,user_id:user}]);
  if(p.endsWith('/spry_clients'))return Response.json([{id:client,service_tier:'assessment'}]);
  if(p.endsWith('/spry_assessments'))return Response.json([record]);
  if(p.endsWith('/spry_save_p0_intake')){if(Buffer.byteLength(jsonbText(body.p_answers))>180000)return Response.json(null);patches++;record={...record,answers:body.p_answers,revision:record.revision+1,status:body.p_submit?'submitted':'intake'};return Response.json({revision:record.revision,status:record.status});}
  if(p.endsWith('/spry_contacts'))return Response.json([]);
  throw Error('Unexpected fixture call: '+p);};
 const run=body=>onRequest({request:new Request(origin+'/api/funnel/assessment',{method:'POST',headers:{Authorization:'Bearer mock.jwt.value',Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({client_id:client,revision:record.revision,...body})}),env,params:{path:['assessment']}});
 try{
  const v=fixtures['buyer-owner'].v2,{ack,...noAck}=v;
  assert.equal((await run({answers:{intake_version:2,v2:{...v,c6:'everything'}}})).status,400);assert.equal(patches,0,'invalid v2 never saved');
  assert.equal((await run({answers:{intake_version:2,v2:noAck}})).status,200);assert.equal(patches,1);assert.equal(record.answers.intake_version,2);assert.deepEqual(record.answers.v2,I.normalizeIntakeV2(noAck));assert.equal(record.answers.ack_record,undefined);
  assert.equal(record.answers.buyer_family,'owner','v1 keys rebuilt server side for the current engine');
  assert.equal((await run({answers:{intake_version:2,v2:noAck},submit:true,ai_consent:true})).status,400);assert.equal(patches,1,'no confirmation, no submit');
  const before=Date.now();assert.equal((await run({answers:{intake_version:2,v2:v},submit:true,ai_consent:true})).status,200);
  assert.equal(record.status,'submitted');assert.equal(record.answers.ack_record.text,I.SUBMIT_ACK);assert.equal(record.answers.ack_record.text_version,I.SUBMIT_ACK_VERSION,'the accepted text version is stored');assert.ok(Date.parse(record.answers.ack_record.accepted_at)>=before-1000,'timestamped by the server');
  // Nightly check on #106: a long intake fits the request limit but its stored copy outgrows the database. The draft is
  // kept whole, the submit says how much to shorten, and shortening it goes through. Never "Reload and retry".
  record={...record,status:'intake'};
  const long=n=>({...v,wf:Array.from({length:n},(_,i)=>({...v.wf[0],id:'w'+i.toString(36)+'z',name:'Task '+i,notes:'n'.repeat(1900)}))});
  const size=x=>Buffer.byteLength(JSON.stringify(x)),big=long(45);delete big.star;delete big.order;
  assert.ok(size(big)>90000&&size(big)<119000,'the fixture fits one request: '+size(big));
  const n=patches,r1=await run({answers:{intake_version:2,v2:big}});assert.equal(r1.status,200,'a long draft saves: '+JSON.stringify(await r1.clone().json()));
  assert.equal(patches,n+1);assert.deepEqual(record.answers.v2,I.normalizeIntakeV2(big),'every answer of the buyer is kept');assert.equal(record.answers.buyer_family,'owner');
  const r2=await run({answers:{intake_version:2,v2:big},submit:true,ai_consent:true}),e2=(await r2.json()).error;
  assert.equal(r2.status,400);assert.equal(record.status,'intake');assert.match(e2,/\d+,000 characters too long/);assert.match(e2,/shorten/i);assert.match(e2,/draft/i);
  const ok=long(20);delete ok.star;delete ok.order;assert.equal((await run({answers:{intake_version:2,v2:ok},submit:true,ai_consent:true})).status,200,'shortened, it submits');assert.ok(record.answers.friction,'with the engine copy');
  record={...record,status:'intake'};const r3=await run({answers:{intake_version:2,v2:long(70)}});assert.equal(r3.status,413);assert.match((await r3.json()).error,/Shorten your longest notes/);
  const {storedBytes}=await import('../server/intake-v2-save.mjs');for(const x of [{},[],{a:[1,2,{b:'é"\n'}],c:null,d:true},record.answers])assert.equal(storedBytes(x),Buffer.byteLength(jsonbText(x)),'size counted the way the database counts it');
 }finally{globalThis.fetch=original;}}

// 12. Up-front questions (owner + revised design, 11 Dec 2026): agents, daily view, website W1-W9 (W10 hidden), ads AD1-AD7.
{const site=['site_has','site_url','site_action','site_services','site_areas','site_platform','site_competitors','content_publish','content_cadence','site_publisher','site_read_consent'];
 const ads=['ads_run','ads_platforms','ads_spend_band','ads_result','ads_margin','ads_sensitive','ads_computer'];
 for(const t of TYPES){for(const id of ['agents_pref','agents_keep','daily_view','daily_view_line','daily_where','daily_how','security_level'])assert.ok(vis(t,id),`${t} sees ${id}`);
  for(const id of [...site.filter(x=>x!=='site_has'),...ads])assert.equal(vis(t,id),t!=='individual',`${t} ${id}`);}
 assert.ok(!I.ALL_FIELDS.has('site_quote')&&!('FLAGS' in I),'W10 (website quote) and its flag are deleted: the service was dropped');
 assert.ok(!vis('multi_venture','site_has')&&vis('multi_venture','site_by_venture'),'multi-venture: website per venture');
 assert.equal(I.ALL_FIELDS.get('agents_pref').prefill(),'you_decide','agents default: you decide');
 assert.ok(I.goalOptions&&I.optionsFor(I.ALL_FIELDS.get('daily_view'),'individual').every(o=>!/customer|lead|ad/i.test(o.label)),'individual daily view has no business words');
 assert.match(I.fieldLabel(I.ALL_FIELDS.get('c12'),'owner'),/first 30 days/);
 // The owner's site answers are cleared so each site rule below starts from no site.
 const base=(({site_action,site_services,site_url,site_works,site_read_consent,...rest})=>({...rest,site_has:'not_sure'}))(structuredClone(fixtures['buyer-owner'].v2));const miss=v=>I.missingIntakeV2(I.normalizeIntakeV2(v)).map(([k])=>k);
 for(const id of ['agents_pref','daily_view','ads_run','site_has','security_level']){const v=structuredClone(base);delete v[id];assert.ok(miss(v).includes(id),id+' required');}
 assert.deepEqual(miss({...base,ads_run:'no'}),[],'no ads, no follow-ups');
 assert.deepEqual(miss({...base,ads_run:'yes_team'}).sort(),['ads_platforms','ads_result','ads_spend_band'],'AD2-AD4 required when running ads');
 assert.deepEqual(miss({...base,ads_run:'yes_me',ads_platforms:['google'],ads_spend_band:'a2',ads_result:I.NOT_SURE}),[],'AD5-AD7 optional; Not sure accepted');
 assert.deepEqual(miss({...base,site_has:'want'}).sort(),['site_action','site_services'],'W2-W3 required when a site exists or is wanted');
 const withSite={...base,site_has:'yes',site_url:'example.com',site_action:'book',site_services:[{item:'Repairs'}]};
 assert.deepEqual(miss(withSite),['site_read_consent'],'W9 consent required once an address is given');assert.deepEqual(miss({...withSite,site_read_consent:true}),[]);
 assert.deepEqual(miss({...base,site_has:'no_need'}),[]);
 const mv=structuredClone(fixtures['buyer-multi-venture'].v2);mv.site_by_venture=[{venture:'A',has:'want'}];assert.ok(miss(mv).includes('site_action'),'a venture that wants a site switches the follow-ups on');
 const full={...withSite,site_read_consent:true,agents_pref:'mix',agents_keep:[{nick:'Ivy',does:'inbox triage',runs:'ChatGPT',keep:'must_keep'}],daily_view:['money'],daily_where:'spreadsheet',daily_how:['morning_email'],security_notes:'tighter on money',site_areas:'Memphis',site_platform:'wix',site_competitors:[{url:'a.example'},{url:'b.example'}],content_publish:['blog'],content_cadence:'monthly',site_publisher:'agency',ads_run:'yes_team',ads_platforms:['google','meta'],ads_spend_band:'a2',ads_result:'booking',ads_margin:'m40',ads_sensitive:['none'],ads_computer:'mac_apple'};
 const n=I.normalizeIntakeV2(full);for(const [k,x] of Object.entries(full))assert.deepEqual(n[k],x,k+' round-trips');
 assert.equal(status(()=>I.normalizeIntakeV2({...full,site_competitors:[{url:'a'},{url:'b'},{url:'c'},{url:'d'}]})),400,'up to 3 competitors');
 assert.equal(status(()=>I.normalizeIntakeV2({...full,ads_platforms:['myspace']})),400);
 const p=I.legacyProjection(n);assert.ok(/Paid ads: Yes, staff or an agency \(Google, Meta/.test(p.tools)&&/Website: Yes/.test(p.tools)&&/Ivy/.test(p.tools)&&/tighter on money/.test(p.security),'the engine reads them');
 assert.deepEqual(I.intakeSummary({intake_version:2,v2:n}).modules,{agents:'A mix',ads:'Yes, staff or an agency',website:'Yes'});
 // briefing and calendar starter cards carry their own optional fields; the required minimum still applies
 const w={id:'wb1',name:I.BRIEFING_STARTER,pattern:'briefing'};assert.ok(I.wfFieldsFor('owner',w).some(f=>f.id==='b_sources')&&!I.wfFieldsFor('owner',{id:'wx'}).some(f=>f.id==='b_sources'));
 const bw=I.normalizeIntakeV2({...base,wf:[{...base.wf[0],id:'wb1',pattern:'briefing',b_topics:'freight rates',b_when:'7am email'}]});assert.equal(bw.wf[0].b_topics,'freight rates');assert.deepEqual(I.missingIntakeV2(bw),[]);
 assert.ok(I.wfFieldsFor('owner',{pattern:'calendar'}).some(f=>f.id==='k_calendars'));}

// 13. Personal items from any buyer (owner, 11 Dec 2026): a lane on every card, extra asks, and the two starters.
{for(const t of TYPES)assert.ok(wfVis(t,'lane'),`${t} can tag a card personal`);
 const owner=structuredClone(fixtures['buyer-owner'].v2);assert.deepEqual(I.missingIntakeV2(owner),[],'lane optional outside combined');
 const comb=structuredClone(fixtures['buyer-combined'].v2);delete comb.wf[0].lane;assert.ok(I.missingIntakeV2(comb).some(([k])=>k===`wf.${comb.wf[0].id}.lane`),'combined: lane required');
 owner.wf[0].minutes='15';const before=I.totals(I.normalizeIntakeV2(owner));const counted=owner.wf[0];counted.lane='personal';const after=I.totals(I.normalizeIntakeV2(owner));
 assert.equal(after.hours_week,before.hours_week);assert.ok(after.business_hours_week<before.business_hours_week&&after.value_week_usd<before.value_week_usd,'a personal card is time back, never dollars');
 counted.lane='shared';const half=I.totals(I.normalizeIntakeV2(owner));const h=I.workflowHours(owner,counted).hours;
 assert.ok(Math.abs(half.business_hours_week-(before.business_hours_week-h))<0.11,'a shared card with no business share counts no dollars, never a default');
 counted.biz_share=I.NOT_SURE;assert.ok(Math.abs(I.totals(I.normalizeIntakeV2(owner)).business_hours_week-(before.business_hours_week-h))<0.11,'not sure share: no dollars');
 counted.biz_share='80';assert.ok(Math.abs(I.totals(I.normalizeIntakeV2(owner)).business_hours_week-(before.business_hours_week-h*0.2))<0.11,'biz_share sets the business part');
 const asks=Array.from({length:120},(_,i)=>({item:'Daily industry and market briefing '+i}));
 const n=I.normalizeIntakeV2({...owner,extra_asks:asks});assert.deepEqual(n.extra_asks,asks,'extra asks round-trip, uncapped in practice');
 assert.deepEqual(I.missingIntakeV2(n),[],'extra asks never block');assert.ok(I.legacyProjection(n).customer_notes.includes('Daily industry and market briefing 7'),'the engine reads them');
 assert.equal(I.intakeSummary({intake_version:2,v2:n}).extra_asks.length,120);
 assert.equal(status(()=>I.normalizeIntakeV2({...owner,extra_asks:[{item:'x',secret:'y'}]})),400);
 for(const t of Object.keys(I.STARTERS))assert.ok(I.STARTERS[t].includes(I.BRIEFING_STARTER)&&I.STARTERS[t].includes(I.CALENDAR_STARTER),t);
 assert.match(readFileSync(new URL('../assets/intake-v2-form.js',import.meta.url),'utf8'),/Turn these into workflow cards/);}

// 14. Security level (owner, 11 Dec 2026): required, Balanced by default, "Not sure" planned as Balanced and labelled.
{const f=I.ALL_FIELDS.get('security_level');for(const t of TYPES)assert.ok(vis(t,'security_level'),t);
 assert.equal(f.prefill(),'balanced','Balanced is the default');for(const id of ['strict','balanced','convenience'])assert.ok(f.hints[id].length>20,id+' explained');
 const v=structuredClone(fixtures['buyer-owner'].v2);delete v.security_level;assert.ok(I.missingIntakeV2(v).some(([k])=>k==='security_level'),'required');
 assert.deepEqual(I.securityLevel({...v,security_level:I.NOT_SURE}),{level:'balanced',source:'not sure: planned as Balanced'});
 assert.deepEqual(I.missingIntakeV2({...v,security_level:I.NOT_SURE}),[]);
 for(const id of ['strict','convenience']){const n=I.normalizeIntakeV2({...v,security_level:id});assert.equal(n.security_level,id);assert.deepEqual(I.securityLevel(n),{level:id,source:'given'});assert.match(I.legacyProjection(n).security,new RegExp('Security level: '+id));}
 assert.equal(status(()=>I.normalizeIntakeV2({...v,security_level:'none'})),400);
 assert.equal(I.intakeSummary({intake_version:2,v2:{...v,security_level:I.NOT_SURE}}).security.level,'balanced');}
// 15. Hostile-review batches 1-6 and the design-v3 intake additions (11 Dec 2026).
{const own=fixtures['buyer-owner'].v2,miss=v=>I.missingIntakeV2(I.normalizeIntakeV2(v)).map(([k])=>k),show=(v,id)=>{const f=I.ALL_FIELDS.get(id);return I.visibleFor(f,I.typeOf(v))&&I.shown(f,v);};
 // Industry: 14 industries plus law (other practice) and other; required for every business buyer; loads its pack.
 const inds=I.INDUSTRIES.map(x=>x.id);assert.equal(inds.length,15);assert.ok(inds.includes('fitness'));for(const tool of ['Trainerize','Stripe'])assert.ok(I.industryTools({...own,c1b:'fitness'}).includes(tool),'fitness suggests '+tool);assert.ok(!inds.includes('pe_portfolio'),'IF61: PE is a role, never an industry');for(const id of ['home_services','property_mgmt','insurance','wealth','accounting','law_pi','law_other','msp','manufacturing','construction','distribution','freight','staffing','other'])assert.ok(inds.includes(id),id);
 for(const t of TYPES)assert.equal(vis(t,'c1b'),!['individual','multi_venture'].includes(t),t+' industry');
 {const v=structuredClone(own);delete v.c1b;delete v.c1b_sub;delete v.hs_fsm;delete v.hs_agreements;assert.ok(miss(v).includes('c1b'),'industry required');}
 assert.ok(miss({...own,c1b:'other',c1b_sub:undefined,c1b_line:undefined}).includes('c1b_line'),'“other” asks for it in their words');
 assert.equal(status(()=>I.normalizeIntakeV2({...own,c1b:'msp',c1b_sub:'hvac'})),400,'a sub-industry from another industry is refused');
 for(const x of I.INDUSTRIES){const v={...own,c1b:x.id};delete v.c1b_sub;
  assert.equal(I.safetyCritical(v),['home_services','property_mgmt'].includes(x.id),x.id+' safety_critical');
  for(const f of I.INDUSTRY_FIELDS)assert.equal(show(v,f.id),f.packs.includes(x.id),`${x.id} shows ${f.id}: ${f.packs.includes(x.id)}`);}
 for(const id of ['msp','manufacturing','property_mgmt'])assert.ok(I.INDUSTRY_FIELDS.filter(f=>f.industry===id).length>=5,id+' pack has its questions');
 assert.ok(I.industryTools({...own,c1b:'msp'}).includes('IT Glue'),'the pack loads that trade’s tools as suggestions');
 assert.ok(miss({...own,c1b:'manufacturing',c1b_sub:undefined}).includes('mf_export'),'manufacturing: export-control marking required');
 // After-hours cover: required only when safety-critical; "nobody" is flagged for the founder.
 for(const t of ['owner','functional','solo']){const base={...structuredClone(fixtures['buyer-'+t].v2)};delete base.after_hours;delete base.c1b_sub;
  assert.ok(miss({...base,c1b:'home_services'}).includes('after_hours'),t+' in a safety-critical trade must say who answers after hours');
  assert.ok(!miss({...base,c1b:'insurance'}).includes('after_hours'),t+' outside one: never required');}
 assert.ok(!vis('individual','after_hours')&&show({c1:'owner'},'after_hours')&&!show({c1:'functional',c1b:'insurance'},'after_hours'),'owners always see it; others only when safety-critical');
 const codes=v=>I.contradictions(I.normalizeIntakeV2(v)).map(c=>c.code);
 assert.ok(codes({...own,after_hours:'nobody'}).includes('safety_no_cover'));assert.ok(!codes({...own,after_hours:'answering_service'}).includes('safety_no_cover'));
 // Approvals split by recipient; the payment-detail change is locked on.
 const opt=(v,id)=>I.optionsFor(I.ALL_FIELDS.get(id),I.typeOf(v),v).map(x=>x.id);
 assert.ok(['msg_tenants','msg_owners','msg_vendors'].every(x=>opt({c1:'owner',c1b:'property_mgmt'},'c5').includes(x)),'property management: tenants, owners, vendors');
 assert.ok(['msg_shippers','msg_carriers'].every(x=>opt({c1:'pe',c1b:'freight'},'c5').includes(x)),'freight: shippers, carriers');
 assert.ok(['customer_messages','msg_suppliers'].every(x=>opt({c1:'functional',c1b:'other'},'c5').includes(x)),'functional lead: customers and suppliers split');
 const rt=I.retickRecipients({c1:'owner',c1b:'staffing',c5:['customer_messages','spending']});assert.deepEqual(rt.c5.sort(),['msg_candidates','msg_clients','msg_suppliers','spending'].sort(),'picking the industry splits the customer approval');
 assert.ok(I.normalizeIntakeV2({...own,c5:[]}).c5.includes('pay_change'),'a caller cannot drop the payment-detail approval');
 assert.ok(I.approvalsOf({c5:I.NOT_SURE}).includes('pay_change')&&I.ALL_FIELDS.get('c5').locked.includes('pay_change'));
 {const x=I.approvalsOf({c1:'individual',c5:['customer_messages']});
  assert.ok(!x.includes('customer_messages'),'a generic tick is never printed as a raw id: '+x);assert.ok(x.length>1);}
 // The three-choice data rule.
 const c7a=I.ALL_FIELDS.get('c7a');assert.deepEqual(I.DATA_CHOICES.map(x=>x.id),['never','approved','fine']);
 assert.equal(c7a.prefill('owner').passwords,'never');assert.equal(c7a.prefill('pe').fund_lp,'never');assert.equal(c7a.prefill('pe').company_financials,'approved');
 assert.equal(status(()=>I.normalizeIntakeV2({...own,c7a:{passwords:'sometimes'}})),400);assert.equal(status(()=>I.normalizeIntakeV2({...own,c7a:{secrets:'never'}})),400);assert.equal(status(()=>I.normalizeIntakeV2({...own,c7a:['passwords']})),400,'the old one-choice list is refused');
 assert.match(I.legacyProjection(I.normalizeIntakeV2({...own,c7a:{passwords:'never',client_contracts:'approved',customer_records:'fine'}})).data,/Never into AI: Passwords, Door, lockbox, gate and alarm codes\. Only in approved tools under confidentiality terms: Client contracts and pricing\. Fine: Customer records/);
 // Regulated work split; comms archive for regulated firms.
 for(const id of ['employment','housing','export_control','sec_adviser','state_adviser','broker_dealer','insurance'])assert.ok(opt(own,'c7b').includes(id),id);
 assert.equal(status(()=>I.normalizeIntakeV2({...own,c7b:['sec_finra']})),400,'the merged SEC/FINRA option is gone');
 assert.ok(show({...own,c7b:['broker_dealer']},'archive')&&show({c1:'owner',c1b:'wealth'},'archive')&&!show(own,'archive'),'archive asked of regulated firms only');
 // Card fields: the same card for every workflow, all new fields optional and they round-trip.
 const w0={...own.wf[0],win:'win_work',otherwise:'hire',other_team:'Finance',peak_weeks:'June-August',peak_runs:'40',freq_per:'bid',per_month:'12'};
 const n=I.normalizeIntakeV2({...own,wf:[w0,...own.wf.slice(1)]});for(const k of ['win','otherwise','other_team','peak_weeks','peak_runs','per_month'])assert.equal(n.wf[0][k],w0[k],k+' round-trips');
 assert.deepEqual(I.missingIntakeV2(n),[],'card details never block');for(const t of TYPES)for(const id of ['win','otherwise','other_team','peak_weeks'])assert.ok(wfVis(t,id),`${t} card has ${id}`);
 assert.match(I.legacyProjection(n).workflows,/needs another team: Finance/);
 // Billing, channels, seasons, setup-today, export question.
 assert.ok(show(fixtures['buyer-solo'].v2,'billing')&&show(own,'billing')&&!show({c1:'functional',c1b:'other'},'billing')&&show({c1:'functional',c1b:'accounting'},'billing'),'billing: solo, owner and professional services');
 assert.ok(vis('owner','channels')&&vis('solo','channels')&&!vis('individual','channels'));for(const t of TYPES)assert.ok(vis(t,'c27'),t+' setup today');
 assert.ok(vis('technology','export_counts')&&!vis('individual','export_counts'));
 // Per buyer type (MUST FIND).
 assert.ok(!wfVis('solo','who')&&!vis('solo','f1_size')&&I.industryTools(fixtures['buyer-solo'].v2).includes('Karbon'),'solo: short path, pack tools, no team questions');
 const mvcols=I.ALL_FIELDS.get('mv1').cols.map(c=>c[0]);assert.ok(['industry','regulated','tools','voice'].every(c=>mvcols.includes(c)),'multi-venture: per-venture industry, regulation, tools, voice');
 assert.ok(I.safetyCritical({c1:'multi_venture',mv1:[{nick:'A'},{nick:'B',industry:'property_mgmt'}]}),'a venture’s industry loads its pack and safety rule');
 assert.equal(status(()=>I.normalizeIntakeV2({...fixtures['buyer-multi-venture'].v2,mv1:[{nick:'A',industry:'bakery'}]})),400);
 assert.ok(wfVis('functional','other_team')&&vis('functional','f6_policy')&&vis('functional','f6_tools'),'functional: needs another team, policy pair, allowed tools');
 assert.ok(vis('ai_leader','a4')&&I.ALL_FIELDS.get('a4').kind==='multi'&&vis('ai_leader','a8')&&vis('ai_leader','a9'),'AI leader: A4 checklist, A8, A9');
 assert.ok(vis('owner','billing')&&vis('owner','channels')&&vis('owner','o6_locations'),'owner: billing, channels, locations');
 {const v=structuredClone(fixtures['buyer-pe'].v2);delete v.p5;assert.ok(miss(v).includes('p5'),'PE: P5 required');assert.equal(status(()=>I.normalizeIntakeV2({...v,p5:'quarterly',p7:['revenue','margin','exit']})),400,'P7: up to 2');assert.ok(vis('pe','p5_next')&&vis('pe','p4_rows'));}
 {const v=structuredClone(fixtures['buyer-champion'].v2);delete v.ch4;assert.ok(miss(v).includes('ch4'),'champion: CH4 required');assert.ok(vis('champion','ch6'));}
 // CHAMPION_VENDOR_LINE: the source holds a build marker; scripts/line-markers-test.mjs checks the served words.
 assert.equal(I.EMPLOYER_AI_LINE,'Don’t use an employer-provided AI (for example work Copilot) for family matters.');
 assert.equal(I.OTHER_ADULTS_LINE,'Before an AI reads another adult’s email, calendar or accounts, get their OK; for a parent’s finances, use the access their bank offers (authorised user or power of attorney), never their password.');
 for(const t of ['individual','combined']){const v=structuredClone(fixtures['buyer-'+t].v2);delete v.i5;assert.ok(miss(v).includes('i5'),t+': personal email and calendar required');}
 assert.ok(!vis('owner','i5')&&I.ALL_FIELDS.get('i5').cols.some(c=>c[0]==='email'),'personal providers only on the personal side');
 assert.equal(status(()=>I.normalizeIntakeV2({...fixtures['buyer-individual'].v2,i5:[{role:'me',email:'aol'}]})),400);
 assert.ok(!I.goalOptions('individual').some(g=>/customer|client|team/i.test(g.label))&&!vis('individual','channels')&&!vis('individual','billing'),'individual: no business labels');
 {const ind=fixtures['buyer-individual'].v2,lab=id=>I.optionsFor(I.ALL_FIELDS.get(id),'individual',ind).map(x=>x.label).join(' | ');
  assert.doesNotMatch(lab('c7a')+' | '+lab('c5'),/customer|client|supplier|employee|compan|board|fund|drawing|price/i,'individual: no business labels in data or approvals');
  assert.ok(!I.dataRule(ind).open.some(l=>/client|compan|fund/i.test(l)));}
 assert.ok(I.WF_FIELDS.find(f=>f.id==='lane').opts().some(x=>x.id==='shared'),'combined: work / personal / both tag');
 assert.ok(vis('division','d1_unit_rows')&&vis('division','lead_time')&&vis('division','d7'),'division: per-unit rows, buying lead time, union line');
 assert.ok(vis('technology','t7')&&vis('technology','t8')&&vis('technology','t9_policy')&&vis('technology','t9_use_cases')&&vis('technology','export_counts'),'technology: identity, connectors, AI policy, export question');
 {const v=structuredClone(fixtures['buyer-technology'].v2);delete v.t7;assert.ok(miss(v).includes('t7'),'T7 required');}
 // The founder summary carries the industry, safety flag, data rule and approvals.
 const sm=I.intakeSummary({intake_version:2,v2:own});assert.match(sm.industry,/Home services/);assert.equal(sm.safety_critical,true);assert.ok(sm.approvals.some(a=>/bank or payment/.test(a)));assert.ok(sm.data.never.includes('Passwords'));assert.equal(typeof sm.to_measure,'number');
 assert.match(I.legacyProjection(own).profile,/Your industry: Home services.*Safety-critical trade/);}

// 16. What they'd do with the time back (owner, 11 Dec 2026): every type, optional, after the goals, up to 2, personal picks
// for individuals; the free line carries the no-real-data reminder like every free box; the founder sees it.
{const own=fixtures['buyer-owner'].v2;for(const t of TYPES){assert.ok(vis(t,'time_back')&&vis(t,'time_back_line'),t);const ids=I.visibleFields(t).map(f=>f.id);assert.equal(ids.indexOf('time_back'),ids.indexOf('c4_goals')+2,t+': right after the goals');}
 assert.ok(!I.missingIntakeV2(own).some(([k])=>k.startsWith('time_back')),'optional');
 const ind=I.timeBackOptions('individual').map(x=>x.id),biz=I.timeBackOptions('owner').map(x=>x.id);
 assert.ok(['health','family','learning','side_project','rest'].every(x=>ind.includes(x))&&!ind.some(x=>['grow','serve','lead'].includes(x)),'individuals: personal picks only');
 assert.ok(['grow','serve','plan','lead','build','family','rest'].every(x=>biz.includes(x))&&!I.timeBackOptions('solo').some(x=>x.id==='lead'),'business picks; no team for a solo');
 assert.equal(status(()=>I.normalizeIntakeV2({...own,time_back:['grow','plan','rest']})),400,'up to 2');
 const n=I.normalizeIntakeV2({...own,time_back:['grow','family'],time_back_line:'Bid more commercial work'});
 const sm=I.intakeSummary({intake_version:2,v2:n});assert.deepEqual(sm.time_back,['Grow the business','Family and life']);assert.equal(sm.time_back_line,'Bid more commercial work');
 assert.match(I.legacyProjection(n).goals,/10 hours a week back.*Grow the business.*Bid more commercial work/,'the engine reads it');
 assert.deepEqual(I.intakeSummary({intake_version:2,v2:{...own,time_back:I.NOT_SURE}}).time_back,['Not sure']);
 assert.match(readFileSync(new URL('../assets/intake-summary-founder.js',import.meta.url),'utf8'),/time_back/,'on the founder summary card');}

// 17. Dashboard, its look, and how they reach their AI (owner, 11 Dec 2026): optional for every type, "you decide" pre-set,
// personal wording for individuals, read by the engine and shown to the founder.
{const own=fixtures['buyer-owner'].v2,ind=fixtures['buyer-individual'].v2,opt=(t,id)=>I.optionsFor(I.ALL_FIELDS.get(id),t);
 for(const t of TYPES)for(const id of ['daily_how','dash_look','dash_like','reach_ai'])assert.ok(vis(t,id),`${t} sees ${id}`);
 for(const id of ['daily_how','dash_look','reach_ai']){const p=I.ALL_FIELDS.get(id).prefill();assert.ok(p==='you_decide'||(Array.isArray(p)&&p.join()==='you_decide'),id+' pre-set to you decide');}
 assert.ok(!I.missingIntakeV2({...own,daily_how:undefined,dash_look:undefined,reach_ai:undefined}).some(([k])=>['daily_how','dash_look','dash_like','reach_ai'].includes(k)),'all optional');
 assert.ok(opt('pe','daily_how').some(o=>o.id==='own_site'&&/founder\..*email-code login/.test(o.label)),'a private page at founder.<their domain> behind a login (IF125 wording)');
 assert.ok(['morning_email','own_site','tool_page','you_decide'].every(x=>opt('owner','daily_how').some(o=>o.id===x)));
 assert.ok(['email','text','slack_teams','voice','phone_app','dashboard','you_decide'].every(x=>opt('owner','reach_ai').some(o=>o.id===x))&&/Siri/.test(opt('owner','reach_ai').find(o=>o.id==='voice').label));
 assert.doesNotMatch([...opt('individual','daily_how'),...opt('individual','dash_look'),...opt('individual','reach_ai')].map(o=>o.label).join('|'),/website|brand|Slack|Teams|tool I/i,'individuals: personal wording');
 assert.equal(status(()=>I.normalizeIntakeV2({...own,reach_ai:['carrier_pigeon']})),400);assert.equal(status(()=>I.normalizeIntakeV2({...own,daily_how:'morning'})),400,'the old single pick is refused');
 const n=I.normalizeIntakeV2({...own,site_has:'yes',site_url:'example.com',site_action:'book',site_services:[{item:'Repairs'}],site_read_consent:true,daily_how:['morning_email','own_site'],dash_look:'brand',dash_like:'Linear',reach_ai:['voice','text']});
 const p=I.legacyProjection(n).tools;assert.match(p,/A morning email, A private page at founder\.yourdomain\.com/);assert.match(p,/look: Match my brand \(likes Linear\); brand from example\.com/);assert.match(p,/Reaches the AI by: Voice on my phone.*Text message/);
 const d=I.intakeSummary({intake_version:2,v2:n}).dashboard;assert.equal(d.look,'Match my brand');assert.equal(d.like,'Linear');assert.match(d.how,/morning email/);assert.match(d.reach,/Voice/);
 assert.equal(I.intakeSummary({intake_version:2,v2:{...ind,daily_how:['own_site']}}).dashboard.how,'A private page just for me (behind a login)');
 assert.match(readFileSync(new URL('../assets/intake-summary-founder.js',import.meta.url),'utf8'),/s\.dashboard/,'on the founder summary card');}

// 18. Grow-the-business panel (11 Dec 2026): no "EBITDA" in any option, a growth goal for every business type, the worth of
// one more unit (industry-worded, blank or "not sure" never defaulted), and "Grow my area" inside a company.
{const own=fixtures['buyer-owner'].v2,labels=[];
 for(const t of TYPES){for(const f of [...I.visibleFields(t),...I.WF_FIELDS])for(const x of I.optionsFor(f,t))labels.push(x.label);for(const g of I.goalOptions(t))labels.push(g.label);}
 for(const x of I.INDUSTRIES){labels.push(x.label);for(const s of x.subs)labels.push(s.label);}
 assert.ok(labels.length>500&&!labels.some(l=>/EBITDA/i.test(l)),'no option label says EBITDA');
 for(const t of TYPES)assert.equal(I.goalOptions(t).some(g=>g.id==='grow_revenue'),t!=='individual',t+' growth goal');
 assert.ok(vis('owner','unit_value')&&!vis('individual','unit_value'));
 assert.match(I.fieldLabel(I.ALL_FIELDS.get('unit_value'),'owner',own),/one more booked call after direct costs \(gross profit\)/);assert.match(I.fieldLabel(I.ALL_FIELDS.get('unit_value'),'owner',{c1:'owner',c1b:'property_mgmt'}),/one more door/);
 assert.match(I.fieldLabel(I.ALL_FIELDS.get('unit_value'),'staffing',{c1:'owner',c1b:'staffing'}),/placement/);
 assert.match(I.fieldLabel(I.ALL_FIELDS.get('unit_value'),'pe',{c1:'pe',c1b:'freight'}),/one more load after direct costs \(gross profit\)/,'freight: dollars per load, not a % band');
 assert.equal(I.INDUSTRY_FIELDS.find(f=>f.id==='pi_leads').kind,'number','PI leads a month is a number');
 {const opts=[];for(const t of TYPES)for(const f of [...I.visibleFields(t),...I.WF_FIELDS])for(const x of I.optionsFor(f,t))opts.push(x.label);for(const t of TYPES)for(const g of I.goalOptions(t))opts.push(g.label);
  assert.ok(!opts.some(l=>/headcount|layoff|lay off|cut staff|reduce staff|fewer staff|fewer people|cost out/i.test(l)),'no option suggests cutting staff');}
 assert.ok(!I.missingIntakeV2(own).some(([k])=>k==='unit_value'),'optional');assert.deepEqual(I.unitRows(own),[],'blank: no value');
 assert.deepEqual(I.unitRows({...own,unit_value:I.NOT_SURE}),[],'not sure: no value, never a default');assert.deepEqual(I.intakeSummary({intake_version:2,v2:{...own,unit_value:I.NOT_SURE}}).unit_values,[]);
 const n=I.normalizeIntakeV2({...own,unit_value:'450'});assert.deepEqual(I.unitRows(n),[{row:1,usd:450,kind:'gross_profit',label:null,unit:'booked call'}]);assert.match(I.legacyProjection(n).economics,/\$450 kept after direct costs \(gross profit\) from one more booked call/i);
 const sales=I.normalizeIntakeV2({...own,unit_value:[{usd:'9000',kind:'sales'}]});assert.match(I.legacyProjection(sales).economics,/\$9000 in sales, before their costs, from one more booked call/);assert.doesNotMatch(I.legacyProjection(sales).economics,/gross profit/,'the writer is never told a sales figure is profit');
 assert.equal(status(()=>I.normalizeIntakeV2({...own,unit_value:'lots'})),400);
 for(const t of ['functional','ai_leader','technology','champion'])assert.equal(I.timeBackOptions(t).find(x=>x.id==='grow').label,'Grow my area',t);
 assert.equal(I.timeBackOptions('owner').find(x=>x.id==='grow').label,'Grow the business');assert.ok(I.timeBackOptions('individual').some(x=>x.id==='career'));}

// IF4: children's details are never pre-answered for any buyer, individual and combined included; the buyer must pick.
{const c7a=I.CORE.find(f=>f.id==='c7a');
 for(const {id:t} of I.BUYER_TYPES){const m=c7a.prefill(t);assert.equal(m.children,undefined,`${t}: children's details start unanswered`);}
 for(const t of ['individual','combined']){const v={c1:t};
  // the real load path: the form fills pre-ticked answers through applyPrefill on a fresh intake
  const {applyPrefill}=await import('../assets/intake-v2-form.js');applyPrefill(v);
  assert.equal(v.c7a.children,undefined,`${t}: not pre-approved after the form's prefill`);
  assert.equal(v.c7a.health,'never',`${t}: the rest of the safe default stays`);
  const kids=I.optionsFor(c7a,t).find(x=>x.id==='children');assert.ok(kids,`${t} is asked about children's details`);
  assert.ok(I.dataRule(v).open.includes(kids.label),`${t}: summarised as not chosen until the buyer picks`);
  assert.ok(!I.dataRule(v).approved.includes(kids.label)&&!I.dataRule(v).fine.includes(kids.label),`${t}: never counted as allowed`);}
 const chose={c1:'individual',c7a:{children:'approved'}};const {applyPrefill}=await import('../assets/intake-v2-form.js');applyPrefill(chose);assert.equal(chose.c7a.children,'approved','a buyer\'s own pick is never overwritten');}

// Who does a workflow and its hours, as the writer and the handoff read them (panel 27 Dec 2026: "done by not_sure", and
// a PE pack that said both "10 hours a week today" and "About 2 h/week" from a "2h+" answer).
{const v=JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-pe-v2.json',import.meta.url))),base=v.v2||v,line=w=>JSON.stringify(I.legacyProjection({...base,wf:[{...base.wf[0],...w}]}));
 assert.ok(line({}).includes('done by Finance analyst')&&line({}).includes('At least 2 h/week')&&!line({}).includes('About 2 h/week'),'a "2h+" answer is a floor, not an exact figure');
 assert.ok(line({minutes:'60'}).includes('About 1 h/week'),'a closed bucket stays "About"');
 assert.ok(line({who:'not_sure',people:'not_sure'}).includes('done by not_sure (not_sure people)'),'the evidence text a Blueprint quotes is unchanged');
 assert.ok(line({who:'',who_role:'csr'}).includes('done by Customer service rep'),'a picked role reaches the writer');}

console.log('intake-v2: 11 buyers, packs per type, required/optional, Not sure, uncapped same-minimum cards, free-writing boxes, warnings + timestamped confirmation, v1 load, stable IDs, contradictions, real save route, agents/ads/website, personal lane + extra asks, security level: PASS');
