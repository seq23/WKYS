// Batch B content polish, on the rendered Blueprint and Workbook (what the PDFs print):
// item 18 the lens header, 20 "what it is worth" as a sentence, 23 no "Item n" label, 24 one money style.
import assert from 'node:assert/strict';
import {blueprintVolumes,printedMoney,framesFor} from '../server/blueprint-html.mjs';
import {CARD} from '../server/card-parts.mjs';
import {fixturePublication} from './render-fixture-data.mjs';

const {data,answers}=await fixturePublication();
const text=html=>html.replace(/<style>[\s\S]*?<\/style>/,'').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const render=d=>{const v=blueprintVolumes(d,{answers,preparedFor:'Brightline Studio (TEST)'});return {bp:text(v.blueprint.html),wb:text(v.workbook.html)};};

// Item 24: "USD 25" in stored text (code-written lines and writer prose both carry it) prints as "$25" in both volumes.
const dollars=structuredClone(data);
dollars.sections['Cost assumptions'][0].setup_cost='USD 25 one-time setup';
dollars.sections['Cost assumptions'][0].recurring_cost='USD 40 a month, USD 480 a year';
{const {bp,wb}=render(dollars);
 for(const [n,t] of [['blueprint',bp],['workbook',wb]]){assert.ok(!/\bUSD\s?\d/.test(t),n+' still prints "USD <n>"');}
 assert.ok(/\$25 one-time setup/.test(bp+wb)&&/\$40 a month, \$480 a year/.test(bp+wb),'the amounts print with a dollar sign');}
assert.equal(printedMoney('USD 25 and USD25 and US$ 5'),'$25 and $25 and US$ 5','only "USD <digits>" changes');
assert.equal(printedMoney('a USDA grant, USD'),'a USDA grant, USD','words that merely start with USD stay');
assert.equal(dollars.sections['Cost assumptions'][0].setup_cost,'USD 25 one-time setup','stored text is untouched');

// Item 23: no "Item n" label above a record, the week row keeps its own "Week n".
{const {bp,wb}=render(data);
 for(const [n,t] of [['blueprint',bp],['workbook',wb]])assert.ok(!/\bItem \d+\b/.test(t),n+' prints an "Item n" label');
 assert.ok(/Week 1/.test(bp+wb),'the weeks still print');}

// Item 18: "EXPERT LENS: a veteran <role>", no "lens" twice, no "'s lens".
{const {bp,wb}=render(data);
 for(const [n,t] of [['blueprint',bp],['workbook',wb]]){
  assert.ok(/EXPERT LENS: a veteran [^.\n]{3,}/.test(t),n+' has the lens header');
  assert.ok(!/s's lens/i.test(t),n+' prints a possessive lens header');
  for(const f of framesFor(data,answers))assert.ok(t.includes(f.lens)&&/^EXPERT LENS: a veteran (?!.*\blens\b)/i.test(f.lens),n+' lens header: '+f.lens);}}

// Item 20: Growth moves print "What it is worth" as a sentence, never a ";" or "→" fragment.
{const {wb}=render(data);
 const worths=[...wb.matchAll(/What it is worth\s+([^\n]+?)(?=\s{2,}|\n|$)/g)].map(m=>m[1].trim());
 assert.ok(worths.length>=1,'the Workbook prints "What it is worth"');
 for(const w of worths){assert.match(w,/^Measure it /,'worth starts as a sentence: '+w);assert.match(w,/[.]$/,'worth ends as a sentence: '+w);assert.ok(!/→|;|their own/.test(w),'worth has no fragment marks: '+w);}}
console.log('batch B render tests passed');
