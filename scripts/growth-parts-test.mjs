// The growth call and the sponsor call (frozen design v7 PD21 steps 3 and 4, G2, D1; P4 step 5): code picks the moves
// and fills every fixed part, the model writes only the judgement, and each new key is admitted by the call that owns it.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GROWTH,SPONSOR,FROM_ANSWERS,growthContext,growthLibrary,growthIssue,growthFrame,growthFrames,fullMoves,hasSponsor,sponsorContext,sponsorInput,sponsorFrame,frameYes,growthFramesText,sponsorFrameText,SPONSOR_TYPES,worthSentence} from '../server/growth-parts.mjs';
import {line} from '../server/line-sets.mjs';
import {moduleFrames} from '../server/module-frames.mjs';
import {LIST_SEP,CARD as CARD_H} from '../server/card-parts.mjs';
import {parseStructure,structurePrompt} from '../server/assessment-structure.mjs';
import {checkGrowth,checkSponsor,growthPrompt,sponsorPrompt,writeBlueprint,GROWTH_SECTIONS,SPONSOR_SECTIONS,VERSION} from '../server/blueprint-writer.mjs';
import {advancedDraft} from '../server/automation.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {answersFixture,structureFixtureV3,growthFixture,sponsorFixture,writerReply} from './assessment-structure-fixture.mjs';

const v2=(o={})=>({...answersFixture,intake_version:2,v2:{c1:'owner',c1b:'home_services',o1_size:'6_15',c2:'Northside Heating',...o}});
const reply=rows=>JSON.stringify({version:VERSION,sections:{[GROWTH]:rows}});

// 1. Who gets how many moves in full (G2.2), at the headcount boundaries, and the library order (the ★ lead row first).
{assert.equal(fullMoves(v2({o1_size:'16_50'})),3);assert.equal(fullMoves(v2({o1_size:'51_200'})),4);
 assert.equal(fullMoves(v2({o1_size:'201_1000'})),5);assert.equal(fullMoves(v2({o1_size:'1000_plus'})),5);
 assert.equal(fullMoves(v2({c1:'solo',o1_size:undefined})),3);
 assert.equal(fullMoves(v2({c1:'pe',p1_size:'51_200',p7:['revenue','margin']})),3,'PE: one per p7 lever plus one');
 assert.equal(fullMoves(v2({c1:'pe',p7:['revenue']})),2);
 assert.equal(fullMoves(v2({c1:'pe',p7:['revenue','margin','pricing','retention']})),5,'PE: four levers, five moves in full (no cap of 3)');
 const lib=growthLibrary('home_services');assert.ok(lib[0].lead,'the lead row is G1');assert.deepEqual(lib.map(m=>m.id),lib.map((_,i)=>'G'+(i+1)));
 const ctx=growthContext(v2({o1_size:'51_200'}));assert.equal(ctx.full.length,4);assert.equal(ctx.rest.length,lib.length-4,'every other library move is ranked, one line each, never cut');
 assert.equal(growthContext(v2({c1:'pe',c1b:'construction',p7:['revenue']})).pack,'pe_overlay','PE reads the value-creation overlay');
 // Multi-venture: one per venture plus one shared, each named; division: one per unit in the listed order (M7).
 const mv=v2({c1:'multi_venture',o1_size:'201_1000',mv1:[{nick:'Northside Bakery',industry:'restaurant'},{nick:'Lakeview Rentals',industry:'property_mgmt'},{nick:''}]});
 assert.equal(fullMoves(mv),3,'two named ventures plus one shared, not the headcount count of 5');
 assert.deepEqual(growthContext(mv).full.map(m=>m.for),['Northside Bakery','Lakeview Rentals','all ventures'],'each full move names its venture');
 const dv=v2({c1:'division',o1_size:'51_200',d1_units:'4_10',d1_unit_rows:[{unit:'Plant B'},{unit:'Plant A'},{unit:'Plant C'},{unit:'Plant D'},{unit:'Plant E'}]});
 assert.equal(fullMoves(dv),5,'one per unit');assert.deepEqual(growthContext(dv).full.map(m=>m.for).slice(0,2),['Plant B','Plant A'],'in the order the units were listed');
 assert.equal(fullMoves(v2({c1:'division',o1_size:'51_200',d1_units:'2_3'})),2,'no unit rows: the band\'s smallest count');
 assert.equal(fullMoves(v2({c1:'division',o1_size:'51_200'})),4,'no unit answer at all: the headcount count');
 assert.equal(fullMoves(v2({c1:'multi_venture',o1_size:'51_200',mv1:[]})),4,'no named venture: the headcount count');
 assert.equal(growthContext(v2({o1_size:'51_200'})).full.some(m=>'for' in m),false,'a single business names no owner');
 assert.deepEqual(growthFrames({[GROWTH]:growthFixture(mv)},mv).full.map(f=>f.for).slice(0,2),['Northside Bakery','Lakeview Rentals'],'the frame carries the venture to the renderer');}

// 2. Admission: the growth call's checker owns the growth section and refuses every wrong shape.
{const a=v2(),ctx=growthContext(a),ok=growthFixture(a);
 assert.ok(checkGrowth(reply(ok),ctx));
 assert.throws(()=>checkGrowth(JSON.stringify({version:VERSION,sections:{[GROWTH]:ok,'Workflow card':[]}}),ctx),/Unexpected version or section set/,'a key the growth checker does not own');
 assert.throws(()=>checkGrowth(JSON.stringify({version:4,sections:{[GROWTH]:ok}}),ctx),/Unexpected version/);
 assert.throws(()=>checkGrowth(reply(ok.slice(1)),ctx),/missing the full moves G1/,'a full move dropped: refused');
 assert.throws(()=>checkGrowth(reply([...ok,ok[0]]),ctx),/appears twice/);
 assert.throws(()=>checkGrowth(reply([{...ok[0],move_id:'G9'},...ok.slice(1)]),ctx),/move_id must be one of/);
 assert.throws(()=>checkGrowth(reply([{...ok[0],expert_kind:'a veteran wizard'},...ok.slice(1)]),ctx),/expert_kind must be one of/);
 assert.throws(()=>checkGrowth(reply([{...ok[0],steps:'AI: drafts it'+LIST_SEP+'Owner: checks it'},...ok.slice(1)]),ctx),/steps needs 3 to 12/);
 assert.throws(()=>checkGrowth(reply([{...ok[0],steps:['AI: drafts it','Owner: checks it','then it is sent'].join(LIST_SEP)},...ok.slice(1)]),ctx),/must each give who does it/);
 const own={...ok[0],move_id:FROM_ANSWERS};
 assert.ok(checkGrowth(reply([...ok,own]),ctx),'one move from their own words is allowed');
 assert.throws(()=>checkGrowth(reply([...ok,own,own]),ctx),/at most 1 from_answers/);
 // An individual's household pack has no library rows: three moves come from their own words, never zero.
 const ind=v2({c1:'individual'}),ic=growthContext(ind);assert.equal(ic.full.length,0);assert.equal(ic.extra,3);assert.ok(ic.personal);
 assert.throws(()=>checkGrowth(reply([]),ic),/needs 3 from_answers moves/,'an empty growth section is refused, never passed');
 assert.ok(checkGrowth(reply(growthFixture(ind)),ic));
 assert.ok(growthPrompt().includes('GROWTH PART')&&structurePrompt().includes('growth_context.full'),'the prompt asks for the moves by their code ids');}

// Item 20 (batch B): the worth prints as one full sentence, never a bare fragment; every pack row yields one.
{const {readdirSync}=await import('node:fs');let n=0;
 for(const file of readdirSync(new URL('../data/packs/',import.meta.url)).filter(f=>f.endsWith('.json')))for(const r of JSON.parse(readFileSync(new URL('../data/packs/'+file,import.meta.url),'utf8')).growth_library||[]){n++;
  const w=worthSentence(r.worth);assert.match(w,/^Measure it (by|against) .+[^.]\.$/,`${file}: ${r.worth}`);assert.doesNotMatch(w,/→|;|\btheir own\b/,`${file}: ${w}`);}
 assert.ok(n>=90,'read every pack growth row, saw '+n);
 assert.equal(worthSentence('booked calls a week, from the week-1 missed-call count'),'Measure it by booked calls a week, from the week-1 missed-call count.');
 assert.equal(worthSentence('returns per season → target'),'Measure it by returns per season, against a target you set.');
 assert.equal(worthSentence(undefined),worthSentence('  '));assert.match(worthSentence(''),/^Measure it against your starting count/);}
// 3. Code parts of a full move: the expert lens, the worth unit from the pack's own library row (never a model figure),
// the approval point and the per-card line; a move from their answers carries the tracked number, no figure.
{const a=v2({c1b:'accounting',c5:['customer_messages','spending'],c5_spend_over:'500'}),ctx=growthContext(a);
 const lib=growthLibrary('accounting'),move={...growthFixture(a)[0],expert_kind:ctx.kinds[0]};
 const f=growthFrame(move,a);assert.match(f.lens,/^EXPERT LENS: /);assert.equal(f.worth,worthSentence(lib[0].worth));assert.equal(f.opportunity,lib[0].opportunity);
 assert.match(f.per_card_line,/tax \/ accounting/,'an accounting move carries the R4b line with its areas');
 assert.match(f.approval.line,/spending over \$500/);
 const own=growthFrame({...move,move_id:FROM_ANSWERS},a);assert.equal(own.opportunity,null);assert.equal(own.worth,worthSentence(''),'a move from their answers carries the tracked number, no figure');
 assert.throws(()=>growthFrame({...move,expert_kind:'wizard'},a),/not one of this pack's kinds/);
 const g=growthFrames({[GROWTH]:growthFixture(a)},a);assert.equal(g.full.length,ctx.full.length);assert.ok(growthFrames({[GROWTH]:growthFixture(a)},a,'pe',{c5_approver:'COO or CFO'}).full.every(f=>f.approval.who==='The Approver'),'no growth move prints a title');
 const text=growthFramesText(g);assert.ok(text.includes(f.lens)&&text.includes(lib.at(-1).opportunity),'the frames text carries the lens and the ranked rest for the checks');
 // The move's own title (19 Dec 2026 rerun): printed instead of the library name when the writer gives one; a bad title is
 // refused (or, softly, dropped with a flag so the library name prints).
 const titled=growthFrame({...move,title:'Catch incomplete access tickets on the first read'},a);assert.equal(titled.title,'Catch incomplete access tickets on the first read');assert.equal(titled.opportunity,lib[0].opportunity,'the library name stays as the fallback');
 assert.equal(f.title,undefined,'no title: the library name prints');
 assert.ok(growthFramesText({full:[titled],rest:[]}).includes('Catch incomplete access tickets'),'the title is scanned with the frames text');
 const rows=growthFixture(a).map((r,i)=>i?r:{...r,title:'Catch incomplete access tickets on the first read'});
 assert.ok(checkGrowth(JSON.stringify({version:VERSION,sections:{[GROWTH]:rows}}),ctx),'a titled move is admitted');
 const bad=growthFixture(a).map((r,i)=>i?r:{...r,title:'two\nlines'});
 assert.throws(()=>checkGrowth(JSON.stringify({version:VERSION,sections:{[GROWTH]:bad}}),ctx),/title must be one line/);
 {const d=structureFixtureV3(answersFixture);d.sections[GROWTH][0].title='Catch incomplete access tickets on the first read';assert.ok(parseStructure(JSON.stringify(d),answersFixture),'the whole Blueprint parses with a titled move');}
 {const soft=[],r2=structuredClone(bad);assert.equal(growthIssue(r2,ctx,soft),null);assert.equal(r2[0].title,undefined,'soft: the bad title is dropped');assert.match(soft[0].issue,/title/);}}

// Class B (multi-venture free run of 15 Dec 2026): growth moves G2 and G3 printed the plan-wide "Founder and COO approves"
// while the buyer had reserved the COO to Loop Labs investor items and kept Fieldnote's sponsor replies and prices to
// themself. Each move prints the buyer's own answer for its venture, word for word, never the plan-wide approver.
{const raw=JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-multi-venture-v2.json',import.meta.url),'utf8')),a={...answersFixture,intake_version:2,...raw},ctx=growthContext(a);
 const moves=growthFixture(a).map((m,i)=>({...m,expert_kind:ctx.kinds[0],move_id:ctx.full[i]?.id||m.move_id}));
 const g=growthFrames({[GROWTH]:moves},a,'multi_venture',{c5_approver:'Founder and COO'});
 assert.ok(g.full.length&&g.full.every(f=>f.approval.line.startsWith('The Approver must approve before')&&!/you answered/.test(f.approval.line)),'a move says the Approver; each venture\'s own answer stands in the one list');}

// 4. Sponsor: only the D1 types; the role and metric come from their own answers; personal time-back never reaches it.
{assert.deepEqual(SPONSOR_TYPES,['champion','functional','division','pe']);
 for(const t of ['owner','solo','individual','ai_leader','technology','multi_venture','combined'])assert.equal(hasSponsor(v2({c1:t})),false,t);
 const ch=v2({c1:'champion',ch3:'VP Operations',ch4:'Fewer late invoices'});assert.equal(hasSponsor(ch),true);
 assert.deepEqual(sponsorContext(ch),{type:'champion',role:'VP Operations',metric:'Fewer late invoices'});
 assert.equal(sponsorContext(v2({c1:'functional',f2:'COO',f3:['cost','speed']})).metric,'Cost, Speed');
 // The sponsor page names the approver in the words picked, never the id, and "Nobody else" is no person.
 assert.equal(sponsorFrame(v2({c1:'pe',p3:'coo'})).one_yes,'The one yes you need, and from whom: COO');
 assert.equal(sponsorFrame(v2({c1:'functional',f2:['boss','it_security']})).one_yes,'The yeses you need, and from whom: My boss, IT or security');
 assert.equal(sponsorFrame(v2({c1:'functional',f2:['nobody']})).one_yes,'The one yes you need, and from whom: your sponsor');
 // A stored frame from before the plural wording is corrected when printed; a frame whose answers are gone keeps its words.
 const stored={type:'functional',role:'My boss, IT or security',one_yes:'The one yes you need, and from whom: My boss, IT or security',cover:[]};
 assert.equal(frameYes(stored,v2({c1:'functional',f2:['boss','it_security']})),'The yeses you need, and from whom: My boss, IT or security');
 assert.equal(frameYes(stored,{}),stored.one_yes);
 {const {blueprintVolumes}=await import('../server/blueprint-html.mjs'),{fixturePublication}=await import('./render-fixture-data.mjs');
  const {data,answers}=await fixturePublication();
  const out=blueprintVolumes({...data,sections:{...data.sections,[SPONSOR]:[sponsorFixture()]},sponsor_frame:stored},{answers:{...answers,v2:{...answers.v2,f2:['boss','it_security']}},preparedFor:'TEST Co'});
  const printed=out.blueprint.html+out.workbook.html;
  assert.match(printed,/The yeses you need, and from whom: My boss, IT or security/,'the printed sponsor page uses the corrected line');
  assert.doesNotMatch(printed,/The one yes you need, and from whom: My boss/);}
 assert.equal(sponsorContext(v2()),null);
 const input={answers:{goals:'Reduce invoice preparation delays. With 10 hours a week back they would: Family and life, Rest (more evenings at home)',time_back:'Family and life',time_back_line:'more evenings at home',team:'Owner'}};
 assert.equal(sponsorInput({answers:{goals:'Grow. With 10 hours a week back they would: Rest (sleep in. see the kids)'}}).answers.goals,'Grow','a time-back line with a full stop inside is cut whole');
 const s=sponsorInput(input),dump=JSON.stringify(s);
 assert.doesNotMatch(dump,/Family and life|Rest|evenings at home/,'a personal time-back answer never reaches the sponsor call');
 assert.equal(s.answers.goals,'Reduce invoice preparation delays');assert.equal(s.answers.team,'Owner');
 const fr=sponsorFrame(ch,'Northside Heating');assert.equal(fr.cover[0],line('r4b_cover_line'));assert.ok(fr.cover[1].includes("Prepared for Northside Heating's internal use"));
 assert.equal(fr.one_yes,'The one yes you need, and from whom: VP Operations');assert.ok(sponsorFrameText(fr).includes('notice 6'));
 assert.equal(sponsorFrame(v2()),null);
 assert.ok(checkSponsor(JSON.stringify({version:VERSION,sections:{[SPONSOR]:[sponsorFixture()]}})));
 assert.throws(()=>checkSponsor(JSON.stringify({version:VERSION,sections:{[SPONSOR]:[]}})),/needs exactly 1 record/);
 assert.throws(()=>checkSponsor(JSON.stringify({version:VERSION,sections:{[SPONSOR]:[sponsorFixture()],[GROWTH]:[]}})),/Unexpected version or section set/);
 assert.ok(sponsorPrompt().includes('SPONSOR PART'));}

// 5. The whole document: the sponsor memo is required for a D1 type and refused for everyone else; growth is required.
{const ch=v2({c1:'champion',ch3:'VP Operations',ch4:'Fewer late invoices'}),doc=structureFixtureV3(ch);
 assert.ok(Array.isArray(doc.sections[SPONSOR]));assert.ok(parseStructure(JSON.stringify(doc),ch,{version:VERSION}));
 const {[SPONSOR]:_,...noMemo}=doc.sections;
 assert.throws(()=>parseStructure(JSON.stringify({...doc,sections:noMemo}),ch),/Sponsor memo is written only for/,'a champion plan without the sponsor memo: refused');
 const own=v2(),odoc=structureFixtureV3(own);assert.equal(odoc.sections[SPONSOR],undefined);
 assert.throws(()=>parseStructure(JSON.stringify({...odoc,sections:{...odoc.sections,[SPONSOR]:[sponsorFixture()]}}),own),/Sponsor memo is written only for/,'an owner plan never carries a sponsor memo');
 const {[GROWTH]:__,...noGrowth}=odoc.sections;
 assert.throws(()=>parseStructure(JSON.stringify({...odoc,sections:noGrowth}),own),/Unexpected version or section set/,'a version 5 plan without growth moves: refused');}

// 6. The writer: the growth call follows the parts, the sponsor call runs only for a D1 type, before the finishing call,
// and its input carries no personal time-back answer. A growth reply that stays wrong after its one rewrite stops.
{const run=(doc,seen)=>async(messages,purpose)=>{seen.push({purpose,sys:messages[0].content,user:messages.at(-1).content});return writerReply(doc,messages);};
 const ch=v2({c1:'champion',ch3:'VP Operations',ch4:'Fewer late invoices'}),doc=structureFixtureV3(ch),seen=[];
 const flat={...ch,goals:ch.goals+'. With 10 hours a week back they would: Family and life',time_back:'Family and life'};
 const input=JSON.stringify({answers:flat,growth_context:growthContext(ch),sponsor_context:sponsorContext(ch)});
 const out=await writeBlueprint(run(doc,seen),' RULES',input);
 const kinds=seen.map(c=>/(SHARED|WORKFLOW|GROWTH|SPONSOR|FINISHING) PART/.exec(c.sys)?.[1]);
 assert.deepEqual(kinds,['SHARED','WORKFLOW','GROWTH','SPONSOR','FINISHING']);assert.equal(out.calls,5);
 const sp=seen.find(c=>/SPONSOR PART/.test(c.sys));assert.doesNotMatch(sp.user,/Family and life/,'the sponsor call never sees a personal time-back answer');
 assert.doesNotMatch(sp.user,/"Executive summary"|You said invoice preparation/,'the sponsor call reads the business sections and the move names only, never model text that may quote a personal answer');
 assert.match(sp.user,/"sponsor_context":\{"type":"champion","role":"VP Operations"/);
 const merged=JSON.parse(out.raw);assert.equal(merged.sections[SPONSOR].length,1);assert.ok(parseStructure(out.raw,ch,{version:VERSION}));
 const own=v2(),odoc=structureFixtureV3(own),oseen=[];
 const oout=await writeBlueprint(run(odoc,oseen),' RULES',JSON.stringify({answers:own,growth_context:growthContext(own)}));
 assert.ok(!oseen.some(c=>/SPONSOR PART/.test(c.sys)),'no sponsor call for an owner');assert.equal(oout.calls,4);assert.equal(JSON.parse(oout.raw).sections[SPONSOR],undefined);
 // Outage: the growth call answers nothing usable, twice. The writer stops; it never returns a plan without growth.
 const bad=async(messages,purpose)=>/GROWTH PART/.test(messages[0].content)||/GROWTH PART/.test(messages.map(m=>m.content).join(''))&&purpose==='repair'?'not json':writerReply(odoc,messages);
 await assert.rejects(writeBlueprint(bad,' RULES',JSON.stringify({answers:own,growth_context:growthContext(own)}),{left:1}),/Structured assessment: Invalid JSON/);}

// 7. The real path: the job builds the writer input from the stored answers, so a champion's plan gets its sponsor call
// and memo through advancedDraft, and the publication export carries the growth and sponsor frames.
{const ch=v2({c1:'champion',ch3:'VP Operations',ch4:'Fewer late invoices'}),doc=structureFixtureV3(ch),seen=[];
 const jenv=await jobEnv(),original=globalThis.fetch;
 try{const h=await blueprintJob(jenv,(m,vendor)=>{if(vendor==='gemini'){checked.push(m.map(x=>x.content).join('\n'));return '{"version":1,"verdict":"pass","findings":[]}';}seen.push(m.filter(x=>x.role==='system').map(x=>x.content).join('\n'));return writerReply(doc,m);}),checked=[];
  const r=await advancedDraft(jenv,{answers:ch},[],h.call,h.job);
  assert.ok(seen.some(s=>/SPONSOR PART/.test(s)),'the job asks for the sponsor memo');
  const pub=typeof r.publication==='string'?JSON.parse(r.publication):r.publication;
  assert.equal(pub.export.sponsor_frame.one_yes,'The one yes you need, and from whom: VP Operations');
  assert.equal(pub.export.growth_frames.full.length,growthContext(ch).full.length);
  // One record of shared facts, end to end: the approver decided once is the one every card and growth move prints, and
  // the checker reads the same record.
  const who=doc.sections['Prioritized opportunities'][0].owner;assert.equal(pub.export.decisions.c5_approver,who);
  assert.ok([...pub.export.card_frames,...pub.export.growth_frames.full].every(f=>f.approval.who==='The Approver'),'printed approvers: '+[...pub.export.card_frames,...pub.export.growth_frames.full].map(f=>f.approval.who));
  assert.ok(checked.length&&checked.every(t=>t.includes('"c5_approver":"'+who+'"')&&t.includes('"folder_access_rule"')),'the checker is given the record');
  assert.deepEqual(pub.export.module_frames,moduleFrames(ch),'the job stores the code-built module frames (Part G, F, E, I) in the export');}
 finally{globalThis.fetch=original;}}
// 8. P4 step 6: the frames code prints go through the banned-claim checks. A sponsor role typed as "Payback lead"
// prints in the code frame; the draft is never passed with it: the frame finding holds it for the founder.
{const {frameFindings}=await import('../server/blueprint-buyer-read.mjs');
 assert.deepEqual(frameFindings({card_frames:[{lens:'A veteran dispatcher',stop:'Stop if late',approval:{line:'You approve each send',acts:[]},per_card_line:''}],growth_frames:{full:[{lens:'x',worth:'about 4 more jobs a month',approval:{line:'y',acts:[]}}],rest:[{opportunity:'Referral asks'}]},sponsor_frame:{cover:['For: VP Operations'],one_yes:'The one yes you need'}}),[],'clean frames pass');
 const f=frameFindings({card_frames:[{lens:'Guaranteed savings on every job',stop:'',approval:{line:'',acts:[]}}],growth_frames:{full:[],rest:[{opportunity:'This pays for itself'}]},sponsor_frame:{cover:['ROI in week 2'],one_yes:''}});
 assert.deepEqual(f.map(x=>x.section),[CARD_H,GROWTH,SPONSOR]);
 const ch=v2({c1:'champion',ch3:'Payback lead',ch4:'Fewer late invoices'}),doc=structureFixtureV3(ch);
 const jenv=await jobEnv(),original=globalThis.fetch;
 try{const h=await blueprintJob(jenv,(m,vendor)=>vendor==='gemini'?'{"version":1,"verdict":"pass","findings":[]}':writerReply(doc,m));
  const e=await advancedDraft(jenv,{answers:ch},[],h.call,h.job).then(()=>null,x=>x);
  assert.ok(e,'a draft whose frame carries a banned claim is never passed');
  assert.ok((e.findings||[]).some(x=>x.section===SPONSOR&&/payback/.test(x.issue)),'held with the frame finding: '+(e.code||e.message));}
 finally{globalThis.fetch=original;}}
console.log('growth-parts-test: ok');

// G2.1 on the real intake projection (no hand-typed goals line): a champion's family and rest answers, and their own
// words, never reach the sponsor call; their business goals do. Also when only their own words are given.
{const {readFileSync}=await import('node:fs');const I=await import('../assets/intake-v2.js');
 const f=JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-champion-v2.json',import.meta.url),'utf8'));
 for(const extra of [{time_back:['family','rest'],time_back_line:'Zorblat evenings with the kids'},{time_back:undefined,time_back_line:'Zorblat evenings with the kids'}]){
  const v=I.normalizeIntakeV2({...f.v2,...extra});if(extra.time_back===undefined)delete v.time_back;
  const p=I.legacyProjection(v);assert.ok(p.goals.includes('Zorblat'),'the projection carries the time-back words to the writer');
  const s=JSON.stringify(sponsorInput({answers:p}).answers);
  assert.ok(!s.includes('Zorblat')&&!/Family and life/.test(s),'no personal time-back answer reaches the sponsor call ('+(extra.time_back?'picks and words':'words only')+')');
  assert.ok(sponsorInput({answers:p}).answers.goals.length>0,'the business goals stay');}}
// Printed pack text carries no internal code (paid TEST run 19 Dec 2026: page 1 of an HVAC Blueprint printed "active
// agreements (`hs_agreements`) → target"): a growth row and the customer lines name things in the buyer's words.
{const {readdirSync}=await import('node:fs');
 for(const f of readdirSync('data/packs').filter(f=>f.endsWith('.json'))){const j=JSON.parse(readFileSync('data/packs/'+f,'utf8'));
  for(const r of j.growth_library||[])for(const [k,v] of Object.entries(r))if(typeof v==='string')assert.doesNotMatch(v,/`/,`${f} growth row ${k} prints an internal code: ${v}`);}
 for(const id of ['company_policy_relax_cell','inside_company_day1_no_ai'])assert.doesNotMatch(line(id),/`/,`${id} prints code marks`);
 console.log('growth rows and customer lines print no internal codes');}
