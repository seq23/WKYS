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
const status=fn=>{try{fn();return 200;}catch(e){return e.status||500;}};

// 1. The 11 rewritten test buyers are complete, the right type, and keep their workflows as cards.
assert.deepEqual(Object.keys(fixtures).sort(),[...BUYERS].sort(),'one v2 fixture per test buyer');
for(const [id,f] of Object.entries(fixtures)){
 assert.equal(f.intake_version,2,id);const v=I.normalizeIntakeV2(f.v2);
 assert.equal(v.c1,id.replace('buyer-','').replace('-','_'),id);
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
assert.ok(vis('owner','o2')&&vis('owner','c13')&&vis('owner','c14')&&vis('owner','o5'),'owner: roles, staff cost, spend, after hours');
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
 for(const w of v.wf)for(const fl of I.wfFieldsFor(t))if(fl.id!=='name'&&(typeof fl.req==='function'?fl.req(t,w):fl.req))w[fl.id]=I.NOT_SURE;
 const n=I.normalizeIntakeV2(v);assert.deepEqual(I.missingIntakeV2(n),[],id+': all Not sure still complete');
 assert.ok(I.notSureList(n).length>10);assert.ok(I.totals(n).hours_week>0,'Not sure becomes a labelled assumption, never zero');
}

// 5. Uncapped cards, every card the same minimum, optional never blocks; ranking, star and reorder.
{const base=structuredClone(fixtures['buyer-owner'].v2),tmpl=base.wf[0];
 base.wf=Array.from({length:40},(_,i)=>({...tmpl,id:'w'+i.toString(36)+'x',name:'Task '+i,freq_n:String(i+1),freq_per:'week'}));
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
assert.equal(I.NOTE_REMINDER,'No real customer names or details. Use nicknames and made-up examples.');
assert.equal(I.SUBMIT_ACK,'I confirm I haven’t entered real customer or third-party personal data, payment details, passwords, regulated records or confidential information I’m not allowed to share, and I’m responsible for what I entered under the Blueprint agreement.');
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
 assert.deepEqual(done.ack_record,{accepted_at:'2026-12-11T15:04:05.000Z',text:I.SUBMIT_ACK},'acceptance stored with a server timestamp');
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
 assert.ok(codes({...solo,c7b:['hipaa'],c7a:['passwords']}).includes('regime_unprotected'));assert.ok(!codes({...solo,c7b:['hipaa'],c7a:['passwords','health']}).includes('regime_unprotected'));
 // summary card carries type, hours, hourly source, the top 15 with refs, the Not-sure count and the flags
 const s=I.intakeSummary({intake_version:2,v2:{...solo,c11:'hire',c14:'zero'},ack_record:{accepted_at:'2026-12-11T00:00:00.000Z',text:I.SUBMIT_ACK}});
 assert.equal(s.type,'solo');assert.ok(s.hours_week>0);assert.ok(['given','median'].includes(s.hourly.source));assert.ok(s.top.every(t=>/^wf\.w[a-z0-9]+\.name$/.test(t.ref)));
 assert.ok(s.contradictions.some(c=>c.code==='zero_budget_hire'));assert.equal(s.ack.accepted_at,'2026-12-11T00:00:00.000Z');
 const ind=I.intakeSummary({intake_version:2,v2:fixtures['buyer-individual'].v2});assert.equal(ind.hourly,null,'individuals: time back, never dollars');assert.equal(ind.value_week_usd,null);
 const median=I.hourlyRate({c1:'technology',c13:I.NOT_SURE});assert.equal(median.source,'median');assert.match(median.label,/median/);}

// 11. The real save route: the v2 body is whitelisted, saved, and the acceptance recorded; v1 saves are untouched.
{const env={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'fixture-service-key'};
 const origin='https://wekeepyouspry.com',client='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222';
 let record={client_id:client,answers:{},status:'intake',revision:0},patches=0;const original=globalThis.fetch;
 globalThis.fetch=async(url,opts)=>{const p=new URL(url).pathname,body=opts?.body?JSON.parse(opts.body):null;
  if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'fixture@example.com'});
  if(p.endsWith('/spry_founders'))return Response.json([]);
  if(p.endsWith('/spry_memberships'))return Response.json([{client_id:client,user_id:user}]);
  if(p.endsWith('/spry_clients'))return Response.json([{id:client,service_tier:'assessment'}]);
  if(p.endsWith('/spry_assessments'))return Response.json([record]);
  if(p.endsWith('/spry_save_p0_intake')){patches++;record={...record,answers:body.p_answers,revision:record.revision+1,status:body.p_submit?'submitted':'intake'};return Response.json({revision:record.revision,status:record.status});}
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
  assert.equal(record.status,'submitted');assert.equal(record.answers.ack_record.text,I.SUBMIT_ACK);assert.ok(Date.parse(record.answers.ack_record.accepted_at)>=before-1000,'timestamped by the server');
 }finally{globalThis.fetch=original;}}

// 12. Up-front questions (owner + revised design, 11 Dec 2026): agents, daily view, website W1-W9 (W10 hidden), ads AD1-AD7.
{const site=['site_has','site_url','site_action','site_services','site_areas','site_platform','site_competitors','content_publish','content_cadence','site_publisher','site_read_consent'];
 const ads=['ads_run','ads_platforms','ads_spend_band','ads_result','ads_margin','ads_sensitive','ads_computer'];
 for(const t of TYPES){for(const id of ['agents_pref','agents_keep','daily_view','daily_view_line','daily_where','daily_how','security_level'])assert.ok(vis(t,id),`${t} sees ${id}`);
  for(const id of [...site.filter(x=>x!=='site_has'),...ads])assert.equal(vis(t,id),t!=='individual',`${t} ${id}`);assert.equal(vis(t,'site_quote'),false,'W10 hidden until priced');}
 assert.ok(!vis('multi_venture','site_has')&&vis('multi_venture','site_by_venture'),'multi-venture: website per venture');
 assert.equal(I.ALL_FIELDS.get('agents_pref').prefill(),'you_decide','agents default: you decide');
 assert.ok(I.goalOptions&&I.optionsFor(I.ALL_FIELDS.get('daily_view'),'individual').every(o=>!/customer|lead|ad/i.test(o.label)),'individual daily view has no business words');
 assert.match(I.fieldLabel(I.ALL_FIELDS.get('c12'),'owner'),/first 30 days/);
 const base=structuredClone(fixtures['buyer-owner'].v2);const miss=v=>I.missingIntakeV2(I.normalizeIntakeV2(v)).map(([k])=>k);
 for(const id of ['agents_pref','daily_view','ads_run','site_has','security_level']){const v=structuredClone(base);delete v[id];assert.ok(miss(v).includes(id),id+' required');}
 assert.deepEqual(miss({...base,ads_run:'no'}),[],'no ads, no follow-ups');
 assert.deepEqual(miss({...base,ads_run:'yes_team'}).sort(),['ads_platforms','ads_result','ads_spend_band'],'AD2-AD4 required when running ads');
 assert.deepEqual(miss({...base,ads_run:'yes_me',ads_platforms:['google'],ads_spend_band:'a2',ads_result:I.NOT_SURE}),[],'AD5-AD7 optional; Not sure accepted');
 assert.deepEqual(miss({...base,site_has:'want'}).sort(),['site_action','site_services'],'W2-W3 required when a site exists or is wanted');
 const withSite={...base,site_has:'yes',site_url:'example.com',site_action:'book',site_services:[{item:'Repairs'}]};
 assert.deepEqual(miss(withSite),['site_read_consent'],'W9 consent required once an address is given');assert.deepEqual(miss({...withSite,site_read_consent:true}),[]);
 assert.deepEqual(miss({...base,site_has:'no_need'}),[]);
 const mv=structuredClone(fixtures['buyer-multi-venture'].v2);mv.site_by_venture=[{venture:'A',has:'want'}];assert.ok(miss(mv).includes('site_action'),'a venture that wants a site switches the follow-ups on');
 const full={...withSite,site_read_consent:true,agents_pref:'mix',agents_keep:[{nick:'Ivy',does:'inbox triage',runs:'ChatGPT',keep:'must_keep'}],daily_view:['money'],daily_where:'spreadsheet',daily_how:'morning',security_notes:'tighter on money',site_areas:'Memphis',site_platform:'wix',site_competitors:[{url:'a.example'},{url:'b.example'}],content_publish:['blog'],content_cadence:'monthly',site_publisher:'agency',ads_run:'yes_team',ads_platforms:['google','meta'],ads_spend_band:'a2',ads_result:'booking',ads_margin:'m40',ads_sensitive:['none'],ads_computer:'mac_apple'};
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
 const before=I.totals(I.normalizeIntakeV2(owner));owner.wf[0].lane='personal';const after=I.totals(I.normalizeIntakeV2(owner));
 assert.equal(after.hours_week,before.hours_week);assert.ok(after.business_hours_week<before.business_hours_week&&after.value_week_usd<before.value_week_usd,'a personal card is time back, never dollars');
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
console.log('intake-v2: 11 buyers, packs per type, required/optional, Not sure, uncapped same-minimum cards, free-writing boxes, warnings + timestamped confirmation, v1 load, stable IDs, contradictions, real save route, agents/ads/website, personal lane + extra asks, security level: PASS');
