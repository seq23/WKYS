// The internal Blueprint gate (server/blueprint-buyer-read.mjs, owner's rulings 10 Dec 2026): a gap goes back to the writer
// within the bounded repair rounds and, still open, is held for the founder; nothing is ever judged or held over price or
// dollar value; the gate never reaches a buyer. Claude and Gemini are mocked; nothing leaves the machine.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {advancedDraft} from '../server/automation.mjs';
import {buyerReadPrompt,structureFindings,withStructure,SEAT,renderedFindings} from '../server/blueprint-buyer-read.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {buyerFamily} from '../server/assessment-structure.mjs';
import {renderFinancialModel,withPlanFromSections} from '../server/assessment-financial.mjs';
import {releaseProfiles,profileAnswers} from './activation/p0-quality-profiles.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {isEditorCall,isDeskRead,structureFixtureV3,writerReply,answersFixture} from './assessment-structure-fixture.mjs';

const priced=doc=>{for(const r of doc.sections['Cost assumptions']){r.setup_cost='None: uses tools the business already pays for';r.recurring_cost='USD 40 a month: two add-on seats, source E1';}return doc;};
// Design v7 (p1b quote-only line): a tool that publishes no price is "Quote needed: <what> (priced on request)", with no
// figure; a planning band is refused at the cost shape.
const unbanded=(doc,keep=false)=>{if(!keep)priced(doc);doc.sections['Cost assumptions'][0].recurring_cost='Quote needed: CRM integration add-on for the office team (priced on request)';return doc;};
const banded=(doc,keep=false)=>{if(!keep)priced(doc);doc.sections['Cost assumptions'][0].recurring_cost='Quote needed: CRM integration add-on for the office team (planning band USD 100–300 a month)';return doc;};
const sec=f=>f.findings.map(x=>x.section);

// 1. One fixture per buyer type (the 11 release profiles): a complete plan passes the code layer; a quote with no range
// (the payback would read pending) is sent back under Cost assumptions; a personal plan with no hours back is sent back.
assert.equal(releaseProfiles.length,11,'the 11 buyer types');
const families=new Set();
for(const p of releaseProfiles){
 const answers=profileAnswers(p),family=buyerFamily(answers);families.add(family);
 assert.ok(SEAT[family],'a peer reader for buyer family '+family);
 const prompt=buyerReadPrompt(answers);
 assert.ok(prompt.includes(SEAT[family][0])&&prompt.includes(SEAT[family][1]),p.id+': the read is as a peer in this buyer\'s seat');
 for(const re of [/digital products expert/,/AI implementation firm/,/install and configure AI across everything in scope in one go/,/specific to their business/,/leave them stuck/])assert.match(prompt,re,p.id+': the read asks '+re);
 assert.match(prompt,/never the price/,p.id+': the price is never judged');
 // The eight things an agency AI readiness sprint delivers, plus the DIY install, each a gap when missing (meaning, by concept).
 for(const re of [/current-state[^;]*workflows, tools and data/,/use-case inventory[^;]*impact and effort/,/data and tool readiness/,/AI use policy/,/who owns what[^;]*skills[^;]*adoption/,/30, 60 and 90 days/,/business case for each workflow[^;]*estimates/,/tool and vendor picks[^;]*setup/,/step-by-step do-it-yourself install and configuration/,/missing component is a gap/])assert.match(prompt,re,p.id+': readiness sprint component '+re);
 assert.doesNotMatch(prompt,/would (?:this buyer|they|you) pay|worth \$|\$1,500/,p.id+': no price-worthiness question');
 const doc=structureFixtureV3(answers,{n:2,version:3});
 if(family==='personal'){
  assert.deepEqual(structureFindings(answers,doc.sections).findings,[],p.id+': a personal plan with its hours passes');
  assert.deepEqual(sec(structureFindings({...answers,personal_eligible_hours_week:'0'},doc.sections)),['Prioritized opportunities'],p.id+': a personal setup with no hours back is sent back');
  continue;
 }
 const good=priced(structuredClone(doc));
 if(family==='combined')good.sections['Prioritized opportunities'].at(-1).hours_week='2 personal';
 assert.deepEqual(structureFindings(answers,good.sections).findings,[],p.id+': a complete plan passes the code layer');
 assert.deepEqual(structureFindings(answers,unbanded(structuredClone(good)).sections).findings,[],p.id+': a quote-only tool priced on request passes');
 const bad=structureFindings(answers,banded(structuredClone(good)).sections);
 assert.deepEqual(sec(bad),['Cost assumptions'],p.id+': a quote carrying a planning band is sent back to Cost assumptions');
 // Nothing is held over dollar value: a tiny plan (a quarter hour a week) with a readable payback passes the code layer.
 const tiny=structuredClone(good);for(const r of tiny.sections['Prioritized opportunities'])if(!/personal/.test(r.hours_week))r.hours_week='0.25';
 assert.deepEqual(structureFindings(answers,tiny.sections).findings,[],p.id+': a low-dollar plan is never sent back for its dollars');
 if(family==='combined')assert.deepEqual(sec(structureFindings(answers,priced(structuredClone(doc)).sections)),['Prioritized opportunities'],p.id+': personal hours pooled into business hours are sent back');
}
assert.equal(families.size,11,'the 11 profiles are 11 distinct buyer families: '+[...families]);
// The money block names a quote-only item beside the total as priced on request and never prints a band or range.
{const a=profileAnswers(releaseProfiles.find(p=>p.id==='buyer-owner')),d=unbanded(structureFixtureV3(a,{n:2,version:3}));
 const block=renderFinancialModel(withPlanFromSections(a,d.sections));
 assert.match(block,/not counting CRM integration add-on for the office team, priced on request/,'the block names the quote-only item beside the total');
 assert.doesNotMatch(block,/planning band|\$\d[\d,.]* to \$\d/,'no band or range');}
// withStructure: a code finding fails a passing verdict; no finding leaves it as the checker gave it.
assert.deepEqual(withStructure({version:1,verdict:'pass',findings:[]},{findings:[]}),{version:1,verdict:'pass',findings:[]});
assert.equal(withStructure({version:1,verdict:'pass',findings:[]},{findings:[{section:'Cost assumptions',issue:'a gap to rewrite'}]}).verdict,'fail');

// 2. The real path (advancedDraft on a durable job): the checker reads the BUYER READ; a gap is rewritten within the
// rounds; a gap still open after them is held (REVIEW_UNRESOLVED), never delivered; the writer never sees the read.
const ownerAnswers=profileAnswers(releaseProfiles.find(p=>p.id==='buyer-owner'));
const answers={...answersFixture,automation_scope:'business',...Object.fromEntries(Object.entries(ownerAnswers).filter(([k])=>k.startsWith('finance_')))};
async function run(doc,replies){
 const original=globalThis.fetch,env=await jobEnv(),seen=[];let next=0;
 try{const h=await blueprintJob(env,(messages,vendor)=>{const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');seen.push({vendor,sys,user:messages.filter(m=>m.role==='user').map(m=>m.content).join('\n')});const w=writerReply(doc,messages);if(w!==undefined)return w;const r=replies[next++];if(r===undefined)throw Error('unexpected call');return typeof r==='function'?r(messages):JSON.stringify(r);});
  try{return {out:await advancedDraft(env,{answers},[],h.call,h.job),seen};}
  catch(e){return {error:e,seen};}}finally{globalThis.fetch=original;}
}
const pass={version:1,verdict:'pass',findings:[]};
const base=structureFixtureV3(answers);
{const r=await run(structuredClone(base),[pass]);
 assert.ok(r.out,'a complete Blueprint the checker passes is filed: '+(r.error?.code||r.error?.message));
 const checker=r.seen.filter(c=>c.vendor==='gemini'),writer=r.seen.filter(c=>c.vendor==='anthropic');
 assert.equal(checker.length,1);assert.match(checker[0].sys,/BUYER READ/,'the checker reads the buyer read');
 assert.ok(writer.length&&writer.every(c=>(isEditorCall(c.sys)||isDeskRead(c.sys))===/BUYER READ/.test(c.sys+c.user)),'the calls that write a part never see the internal read; the desk readers and the editor finish the draft against it');
 assert.ok(!/BUYER READ|buyer read|internal gate/i.test(r.out.report),'the delivered Blueprint never mentions the gate');}
// The gap: a business workflow whose hours a week cannot be read (the money cannot be shown). Since the free run of
// 13 Dec 2026 the shared call that writes Prioritized opportunities is refused on it by name, and that one call is
// rewritten (server/blueprint-writer.mjs checkShared); a value with one unambiguous number is built into shape by code.
const hoursGap=doc=>{doc.sections['Prioritized opportunities'][0].hours_week='several hours';return doc;};
// run2: the writer's shared call answers gap first, then fixed (the rewrite carries "failed structure admission").
async function run2(first,second,replies){
 const original=globalThis.fetch,env=await jobEnv(),seen=[];let next=0;
 try{const h=await blueprintJob(env,(messages,vendor)=>{const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');seen.push({vendor,sys,user:messages.filter(m=>m.role==='user').map(m=>m.content).join('\n')});
   const w=writerReply(/failed structure admission/.test(sys)?second:first,messages);if(w!==undefined)return w;const r=replies[next++];if(r===undefined)throw Error('unexpected call');return JSON.stringify(r);});
  try{return {out:await advancedDraft(env,{answers},[],h.call,h.job),seen};}
  catch(e){return {error:e,seen};}}finally{globalThis.fetch=original;}
}
{const r=await run2(hoursGap(structuredClone(base)),structuredClone(base),[pass]);
 assert.ok(r.out,'a code-layer gap is rewritten and then filed: '+(r.error?.code||r.error?.message));
 const rewrite=r.seen.find(c=>c.vendor==='anthropic'&&/failed structure admission/.test(c.sys));assert.match(rewrite.sys,/hours_week/,'the rewrite reason reaches the writer');}
{const r=await run2(hoursGap(structuredClone(base)),hoursGap(structuredClone(base)),[pass,pass]);
 // Held for the founder by name since 16 Dec 2026 (a writer part out of tries), never delivered and never approvable as is.
 assert.ok(!r.out&&r.error?.code==='REVIEW_UNRESOLVED'&&/hours_week/i.test(r.error.findings[0].issue),'a gap still open after the rewrite is held by name, never delivered: '+(r.error?.code||r.error?.message));
 assert.equal(JSON.parse(r.error.review).verdict,'fail','a held draft carries no passing receipt');}
{const words=structuredClone(base);words.sections['Prioritized opportunities'][0].hours_week='about 3 hours a week';
 const r=await run(words,[pass]);assert.ok(r.out,'one unambiguous number in words of hours is built into shape by code: '+(r.error?.message||''));
 assert.ok(!r.seen.some(c=>/failed structure admission/.test(c.sys)),'and costs no rewrite');}

// 4. What the buyer reads (10 Dec 2026, "judge the presentation as well"): a clean draft has no rendered finding; a leaked
// raw markdown or a pipe table is sent back under the section it sits in.
{const clean=structureFixtureV3(answersFixture,{n:2,version:3}),doc=structuredClone(clean),text=d=>attachFinancialModel(renderStructure(d),answersFixture,{draft:true});
 assert.deepEqual(renderedFindings(text(clean)),[],'a clean draft reads clean');
 doc.sections['Workflow inventory'][0].bottleneck='The **slowest** step | col | col | col |';
 const f=renderedFindings(text(doc)),on=f.filter(x=>x.section==='Workflow inventory').map(x=>x.issue).join(' ');
 assert.ok(/formatting marks/.test(on)&&/pipes/.test(on),'markdown and pipe table found: '+on);
 assert.equal(renderedFindings('not a blueprint').length,0,'text in another shape is not judged here');}

// 3. No customer-facing text mentions the gate: the public pages and browser assets here; the delivered report in part 2.
const pub=[...readdirSync('.').filter(f=>f.endsWith('.html')),...readdirSync('assets').filter(f=>f.endsWith('.js')).map(f=>'assets/'+f)];
for(const f of pub)assert.doesNotMatch(readFileSync(f,'utf8'),/BUYER READ|blueprint-buyer-read|structureFindings|internal gate|value gate/,f+' never mentions the internal gate');
console.log(`BLUEPRINT_BUYER_READ_PASS: ${releaseProfiles.length} buyer types (${families.size} families) read by the readers on quality only; structural gaps rewritten then held; never judged on price; ${pub.length} customer-facing files free of the gate`);

// An unsourced number in a workflow's aim is told to the founder, never rewritten or held (review of #412, 28 Dec 2026).
{const answers={team_note:'4 people; about 12 late invoices a week'};
 const read=metric=>structureFindings(answers,{},null,{decided:{decisions:{workflows:[{workflow_id:'W1',aim:{metric,where:'the Invoice log',read_week:6}}]}}});
 const told=f=>f.shape.filter(x=>/ aim states /.test(x.issue));
 const bad=read('40% fewer late invoices, down from 12 a week');
 assert.equal(told(bad).length,1);
 assert.match(told(bad)[0].issue,/^W1 aim states 40, which the buyer's answers do not hold: /);
 assert.ok(!bad.findings.some(x=>/ aim states /.test(x.issue)),'a note, never a rewrite or a hold');
 assert.equal(told(read('fewer late invoices, down from 12 a week')).length,0,'the buyer\'s own number is sourced');
 console.log('Aim number: an unsourced figure is a founder note.');}
