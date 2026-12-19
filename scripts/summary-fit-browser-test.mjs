// Every summary box prints whole (paid TEST 19 Dec 2026, multi-venture: card 3's box had a fixed height with overflow
// hidden, so its long first step pushed the per-card legal notice out of sight and the "Full plan" line off the page; the
// text checks passed because the words were still in the PDF, only clipped). Lays out the Blueprint volume in Chromium for
// print, with one card's summary made long, and fails when any summary box hides content or its notice is clipped.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {CARD} from '../server/card-parts.mjs';
import {fixturePublication} from './render-fixture-data.mjs';
// The printable width of a Letter page at the template's @page margins (8.5in less 0.8in each side).
const PRINT_WIDTH_IN=8.5-0.8*2;
const {data,answers}=await fixturePublication();
const long=structuredClone(data),c=long.sections[CARD][0];
c.strategy='A strong operator treats every inbound request as a deal that cools by the hour: a first reply the same working day, the right format offered, the price taken from a written rate card rather than memory, every inquiry logged so returning buyers and empty slots are visible, and a weekly read of what was won and lost so the next week starts from facts instead of a feeling about how busy it was, '.repeat(3)+'and nothing is sent without the owner. '+c.strategy;
const html=blueprintVolumes(long,{answers,preparedFor:'Brightline Studio (TEST)'}).blueprint.html;
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
try{const page=await browser.newPage({viewport:{width:Math.round(PRINT_WIDTH_IN*96),height:1056}});await page.emulateMedia({media:'print'});await page.setContent(html,{waitUntil:'load'});
 const boxes=await page.evaluate(()=>[...document.querySelectorAll('article.summary')].map(a=>{const r=a.getBoundingClientRect(),n=a.querySelector('.callout.r4b'),x=a.querySelector('.xref'),clip=getComputedStyle(a).overflow!=='visible';
  const inside=e=>!e||!clip||e.getBoundingClientRect().bottom<=r.bottom+1;return {id:a.id,hidden:clip&&a.scrollHeight>a.clientHeight+1,notice:inside(n),xref:inside(x)};}));
 assert.ok(boxes.length>=4,'summary boxes found: '+boxes.length);
 const bad=boxes.filter(b=>b.hidden||!b.notice||!b.xref);
 assert.deepEqual(bad,[],'a summary box hides content (its legal notice or Full plan line clipped): '+JSON.stringify(bad));
}finally{await browser.close();}
console.log('Summary boxes print whole in Chromium: no clipped legal notice or Full plan line, a long card included');
