// Text batch (items 10, 18-24 of the founder walk): Blueprints published before 13 Dec 2026 keep their stored frames, so the
// renderer cleans them, and every line printed word for word in the Workbook is a whole sentence.
import assert from 'node:assert/strict';
import {blueprintVolumes,framesFor} from '../server/blueprint-html.mjs';
import {rankCards} from '../server/blueprint-plan.mjs';
const arr=a=>Array.isArray(a)?a:[];
import {growthFrames,worthSentence} from '../server/growth-parts.mjs';
import {buyerFamily} from '../server/assessment-structure.mjs';
import {pinnedSetsFor,NORMALISER_SETS} from '../server/line-sets.mjs';
import {PACKS} from '../server/packs.mjs';
import {fixturePublication} from './render-fixture-data.mjs';
import {intakeAnswers} from './free-run-v7.mjs';

const {data,answers}=await fixturePublication();
const text=html=>html.replace(/<style>[\s\S]*?<\/style>/,'').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const render=(d,a=answers)=>{const v=blueprintVolumes(d,{answers:a,preparedFor:'Brightline Studio (TEST)'});return {bp:text(v.blueprint.html),wb:text(v.workbook.html)};};

// An old publication: frames stored with the retired text (lens "…'s lens", a worth fragment, the generic "Check first" stop).
const old=structuredClone(data),oldAnswers=structuredClone(answers);
const cards=old.sections['Workflow card'];
cards[0].intake_workflow='wf_old_call';
const src=oldAnswers.v2&&typeof oldAnswers.v2==='object'?oldAnswers.v2:oldAnswers;
src.wf=[...(src.wf||[]),{id:'wf_old_call',name:'Order replies',starts:'call',ends:'done'}];
old.card_frames=framesFor(data,oldAnswers).map((f,i)=>({...f,lens:f.lens.replace(/$/,"'s lens"),stop:`Check first: if Card ${i} stopped for two weeks, would anyone ask for it? If not, stop it instead of automating it.`}));
const g=growthFrames(data.sections,answers,buyerFamily(answers));
assert.ok(g.full.length>=1,'the fixture has growth moves');
old.growth_frames={...g,full:g.full.map(f=>({...f,lens:f.lens+"'s lens",worth:'`hit_rate` × gross profit; DSO → target'}))};
{const {bp,wb}=render(old,oldAnswers);
 for(const [n,t] of [['blueprint',bp],['workbook',wb]]){
  assert.ok(!/'s lens|’s lens/i.test(t),n+' prints a stored "…\'s lens" header');
  assert.ok(!/`/.test(t),n+' prints a backtick');}
 assert.ok(/EXPERT LENS: a veteran /.test(wb),'the lens header still prints');

 const worths=[...wb.matchAll(/What it is worth\s+(\S[^\n]*)/g)].map(m=>m[1].trim());
 assert.ok(worths.length>=1&&worths.every(w=>/^Measure it /.test(w)&&!/[;→`]/.test(w)),'every "What it is worth" is a sentence: '+worths[0]);
 // The card whose intake row says a customer starts it loses the generic check question; the others keep it.

 assert.ok(!wb.includes('Check first: if Card 0 '),'a customer-started card no longer asks "would anyone ask for it"');
 assert.ok(wb.includes('Keep: a customer starts it and waits on the answer.'),'it says why it stays');
 assert.ok(wb.includes('Check first: if Card 1 '),'a card with no picks keeps the check question');}
assert.equal(worthSentence(worthSentence('lead response; DSO → target')),worthSentence('lead response; DSO → target'),'worthSentence is stable run twice');

// Every line printed word for word (the Workbook's "Words to keep in your messages", every pack, English and Spanish) is a
// whole sentence: capital first, closing punctuation, no raw {placeholder}.
{const seen=new Set();
 for(const p of Object.values(PACKS))for(const opts of [{normaliserSets:NORMALISER_SETS,safetyFlag:true},{normaliserSets:NORMALISER_SETS,safetyFlag:true,spanish:true},{}]){
  let sets;try{sets=pinnedSetsFor(p,opts);}catch{continue;}
  for(const g of sets)for(const t of g.lines)seen.add(String(t).trim());}
 assert.ok(seen.size>100,'read the printed pinned lines: '+seen.size);
 const bad=[...seen].filter(t=>!/^[A-Z0-9"“\[(¡¿]/.test(t)||!/[.!?:)\]"”']$/.test(t)||/\{(?!delivery date\})[a-z_ ]+\}/.test(t));
 assert.deepEqual(pinnedSetsFor(PACKS.household).map(g=>g.use),["Rules for your household"],"a household reads household rules, never an industry heading");
 assert.deepEqual(bad,[],'printed lines that are not whole sentences');}

{const {bp,wb}=render(data);assert.ok(!/\{[a-z_ ]+\}/.test(bp+wb),'no raw {placeholder} prints in either volume');}

// Item 10 with a real intake (home services, nobody on call after hours): the after-hours workflow is forced into the plan.
{const real=intakeAnswers('buyer-owner');
 const r=rankCards(real.v2);
 assert.ok(r.full.some(x=>arr(x.forced).includes('after-hours coverage')),'a real home-services intake (nobody on call) forces the after-hours workflow into the plan');}
console.log('batch text tests passed');
// Founder walk 57: the workbook's source rows print a labelled, clickable link with the short address under it, never a bare URL.
{
 const {sourceRow}=await import('../server/blueprint-html.mjs');
 const r=sourceRow({label:'Link',text:'https://claude.com/pricing'});
 assert.match(r,/<a href="https:\/\/claude\.com\/pricing">claude\.com: Pricing<\/a>/);
 assert.ok(!/<td>https?:\/\//.test(r),'no bare https:// as the cell text');
 assert.match(sourceRow({label:'Link',text:'Not recorded'}),/<td>Not recorded<\/td>/);
 assert.ok(!/href/.test(sourceRow({label:'Link',text:'javascript:alert(1)'})),'only http(s) addresses become links');
 assert.ok(!/<script/.test(sourceRow({label:'Link',text:'https://a.example/x?q="><script>'})),'escaped');
}
