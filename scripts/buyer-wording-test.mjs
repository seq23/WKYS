// Fixed text follows the buyer and the trade (READ.md, 27 Dec 2026). Every row below is checked for all the intake
// fixtures, so a line written for a local trade cannot reach a fund, a monthly bookkeeper or a household again.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {moneyKeep} from '../server/money-keep.mjs';
import {growthContext,growthLibrary,growthPackId} from '../server/growth-parts.mjs';
import {expertRole,PACK_IDS} from '../server/packs.mjs';
import {cardPackId} from '../server/card-parts.mjs';
import {CARD_RULE} from '../server/card-parts.mjs';

const dir=new URL('./fixtures/intake-v2/',import.meta.url);
const buyers=readdirSync(dir).filter(f=>/^buyer-.*-v2\.json$/.test(f)).map(f=>[f.slice(6,-8),JSON.parse(readFileSync(new URL(f,dir),'utf8'))]);
assert.ok(buyers.length>=13,'every buyer fixture is read');
const types=new Set(buyers.map(([,a])=>a.v2.c1));
assert.equal(types.size,11,'all 11 buyer types: '+[...types].join(' '));

// Expert names: "local" reads only on the trades whose customers are local.
const LOCAL_TRADES=['home_services','health_practice'];
for(const id of PACK_IDS)assert.equal(/local-reputation/.test(expertRole(id,'reviews and reputation').role),LOCAL_TRADES.includes(id),id+' reputation expert');
assert.match(CARD_RULE,/claim, dispute or damage file is never that kind/);

const seen={deposits:[],sbdc:[],profile:[]};
for(const [name,a] of buyers){
 const v=a.v2,rows=moneyKeep({answers:v,pack:cardPackId(a),now:Date.parse('2026-12-27')}).rows;
 const text=rows.map(r=>r.what).join('\n');
 if(rows.some(r=>r.kind==='deposits'))seen.deposits.push(name);
 if(/SCORE mentors/.test(text))seen.sbdc.push(name);
 if(/Google Business Profile/.test(text))seen.profile.push(name);
 const lib=growthLibrary(growthPackId(a)),ctx=growthContext(a),offered=[...ctx.full,...ctx.rest].map(m=>m.opportunity);
 const bought=(v.p7||[]).includes('ma_integration');
 for(const t of offered)assert.ok(bought||!/M&A integration|across companies/i.test(t),`${name}: "${t}" without the M&A lever`);
 for(const m of [...ctx.full,...ctx.rest])assert.equal(lib.find(x=>x.id===m.id).opportunity,m.opportunity,name+': ids never shift');
}
// Who each small-business line reaches, pinned by buyer so a new condition cannot widen it quietly.
assert.deepEqual(seen.deposits,['combined','multi-venture','owner','solo-coach'],'deposit rows');
assert.deepEqual(seen.profile,['owner'],'Google Business Profile rows');
for(const name of ['pe','solo','individual'])assert.ok(!seen.sbdc.includes(name),name+' sees no SCORE line');
assert.ok(seen.sbdc.includes('owner'),'an owner-run trade keeps the SCORE line');

// The lever brings its rows back.
const pe=buyers.find(([n])=>n==='pe')[1];
const withMa={v2:{...pe.v2,p7:[...pe.v2.p7,'ma_integration']}},ctx=growthContext(withMa);
assert.ok([...ctx.full,...ctx.rest].some(m=>/M&A integration/.test(m.opportunity)),'a fund that chose M&A integration keeps the row');

// A retainer or subscription buyer who takes cards gets the bank-transfer row (billing is a list).
const solo=buyers.find(([n])=>n==='solo')[1];
const card={...solo.v2,pay_methods:['card'],billing:['retainer'],invoice_size:'under_500'};
assert.ok(moneyKeep({answers:card,pack:'accounting'}).rows.some(r=>r.kind==='ach'),'ACH row for a retainer');
console.log('buyer-wording-test: ok');

// Free run, 27 Dec 2026: one Blueprint mixed British and American spelling, and page 18 read "One integration identity".
{const {structurePrompt}=await import('../server/assessment-structure.mjs'),{moduleFrames}=await import('../server/module-frames.mjs');
 assert.match(structurePrompt(),/^Write US English /,'the writer is told US English in every part');
 const row=moduleFrames({c1:'solo'}).security.rows_b.find(r=>r.id==='agent_identity');
 assert.match(JSON.stringify(row),/one separate account for your automations/);
 const home=moduleFrames({c1:'individual'}).security.rows_b.find(r=>r.id==='approvals');
 assert.match(home.applied,/sends a message or moves money/);
 assert.doesNotMatch(JSON.stringify(home),/customer-facing/,'a household has no customers');
 assert.doesNotMatch(JSON.stringify(row),/integration identity|licence/);
 console.log('US spelling and a plain agent identity setting');}

// 29 Dec 2026: a card said no AI is in the workflow while the kit ships saved AI prompts for that same workflow.
{const {withPromptTruth}=await import('../server/blueprint-html.mjs'),{PROMPTS}=await import('../server/assessment-structure.mjs');
 const said='No AI is in this workflow, so nothing is drafted by AI.';
 const cards=[{workflow_id:'W1',exceptions:`Check the date. ${said}`},{workflow_id:'W2',exceptions:said}];
 const out=withPromptTruth(cards,[{workflow_id:'W1'}]);
 assert.doesNotMatch(out[0].exceptions,/No AI is in this workflow/,'a workflow with saved prompts never says it has no AI');
 assert.match(out[0].exceptions,/^Check the date\. .*saved prompts draft/);
 assert.equal(out[1].exceptions,said,'a workflow with no prompts keeps its own sentence');
 assert.ok(PROMPTS,'the prompts section key exists');
 // The wired path: the printed Blueprint itself, not only the helper.
 const {blueprintVolumes}=await import('../server/blueprint-html.mjs'),{fixturePublication}=await import('./render-fixture-data.mjs');
 const {CARD}=await import('../server/card-parts.mjs'),{data,answers}=await fixturePublication();
 const [first,...rest]=data.sections[CARD];
 assert.ok(first?.workflow_id,'the fixture has a card to mark');
 const html=blueprintVolumes({...data,sections:{...data.sections,[CARD]:[{...first,exceptions:said},...rest],[PROMPTS]:[...(data.sections[PROMPTS]||[]),{workflow_id:first.workflow_id}]}},{answers,preparedFor:'TEST Co'}).workbook.html;
 assert.match(html,/The steps themselves run without AI/,'the card printed in the Workbook says what really runs');
 assert.doesNotMatch(html,/No AI is in this workflow/);
 console.log('No-AI claim only where no prompt ships');}
