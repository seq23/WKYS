// Nothing is cut off on a Blueprint page: in both volumes, for every buyer type, every piece of text ends inside the
// page's text width in the print layout, and a copied formula or address is still the exact text. The long runs below
// (a formula from a real TEST delivery, an address with no break in it) are put into the fields that carry such text.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {blueprintVolumes,withFonts} from '../server/blueprint-html.mjs';
import {fontsFromDisk} from './replay/local-render.mjs';
import {fixturePublication} from './render-fixture-data.mjs';
import {BUYER_FIXTURES,fixtureKits} from './kit-fixture-kits.mjs';
import {PDF_OPTIONS} from '../server/pdf-check.mjs';

// Letter (8.5in) less the two 0.8in side margins of the template's @page rule, in CSS pixels.
const WIDTH=Math.floor((8.5-1.6)*96);
const FORMULA='=IF(OR(A2="",B2=""),"",IF(E2="","Check",IF(AND(G2<>"",F2<>"",F2=0),"Closed",IF(TODAY()>WORKDAY(EOMONTH(B2,0),3,{DATE(2027,1,1),DATE(2027,1,18),DATE(2027,2,15),DATE(2027,5,31),DATE(2027,6,18),DATE(2027,7,5)}),"Late","Open"))))';
const UNBROKEN='https://example.com/'+'a1'.repeat(90);
const LONG_FIELDS=['steps','actions','deliverable','expected_output','prompt','acceptance','failure_path','rollback','system','owner','unknowns_or_assumptions','skip','instead'];
const injected=doc=>{
 for(const rows of Object.values(doc.sections))if(Array.isArray(rows))for(const row of rows)if(row&&typeof row==='object')
  for(const k of LONG_FIELDS)if(typeof row[k]==='string'&&row[k])row[k]+=' '+FORMULA+' '+UNBROKEN;
 return doc;
};

const fonts=fontsFromDisk(),browser=await chromium.launch();
let volumes=0;
try{
 const page=await (await browser.newContext({viewport:{width:WIDTH,height:900}})).newPage();
 await page.emulateMedia({media:'print'});
 for(const name of ['render fixture',...BUYER_FIXTURES]){
  // Injected after the export is verified: this test is about the page, not about what the plan's checks allow.
  const {answers,data}=name==='render fixture'?await fixturePublication({n:4}):await fixtureKits(name,{n:4}).then(f=>({answers:f.answers,data:f.approved}));
  injected(data);
  const vols=blueprintVolumes(data,{answers,preparedFor:'Fixture (TEST)'});
  for(const key of ['blueprint','workbook']){
   await page.setContent(withFonts(vols[key].html,fonts),{waitUntil:'load'});
   const seen=await page.evaluate(async ({width,formula,unbroken})=>{
    await document.fonts.ready;
    const over=[],walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let checked=0;
    for(let node;(node=walk.nextNode());){
     if(!node.textContent.trim())continue;
     checked++;
     const range=document.createRange();range.selectNodeContents(node);
     for(const box of range.getClientRects())if(box.width>1&&(box.right>width+1||box.left<-1)){over.push(node.textContent.trim().slice(0,60)+' ends at '+Math.round(box.right));break;}
    }
    // textContent is what a copy reads: the added wrap points must add no character to it.
    const text=document.body.textContent;
    return {over,checked,formulas:text.split(formula).length-1,addresses:text.split(unbroken).length-1};
   },{width:WIDTH,formula:FORMULA,unbroken:UNBROKEN});
   assert.ok(seen.checked>40,`${name} ${key}: only ${seen.checked} pieces of text were on the page`);
   assert.ok(seen.formulas>0&&seen.addresses>0,`${name} ${key}: the long formula and address are not on the page as exact text (${seen.formulas}, ${seen.addresses})`);
   assert.deepEqual(seen.over.slice(0,5),[],`${name} ${key}: ${seen.over.length} pieces of text run past the page's ${WIDTH}px text width`);
   if(key==='workbook'){const breaks=await page.evaluate(()=>[...document.querySelectorAll('article.card')].map(c=>getComputedStyle(c).breakBefore));
    assert.ok(breaks.length>1,name+': no workflow cards on the page');
    assert.ok(!breaks.includes('page'),name+': a workflow card forces a new page, leaving the one before it nearly empty');}
   volumes++;
  }
 }

 // "Your plan on one page" prints on one sheet for every buyer type (the ready line, 27 Dec 2026, pushed the closing
 // notice to a second sheet until the section was tightened). Only that section is kept, then printed as production does.
 // The unsure owner's Blueprint carries one more line ("Your dashboard", 27 Dec 2026); page 1 must still be one sheet with it in the plan.
 const unsure=a=>a.v2?{...a,v2:{...a.v2,c27:['github','terminal','cloudflare','api_key'],site_has:'yes',domain_login:'me'}}:a;
 for(const [name,amend] of [...BUYER_FIXTURES.map(n=>[n]),['buyer-owner',unsure]]){
  const {answers,approved}=await fixtureKits(name,{n:4,amend});
  if(amend)assert.ok(blueprintVolumes(approved,{answers}).blueprint.html.includes('<b>Your dashboard:</b>'),'the unsure owner case prints the dashboard line');
  await page.setContent(withFonts(blueprintVolumes(approved,{answers,preparedFor:'Fixture (TEST)'}).blueprint.html,fonts),{waitUntil:'load'});
  const kept=await page.evaluate(async()=>{
   const one=document.getElementById('blueprint-executive-summary');if(!one)return false;
   one.style.breakBefore='auto';document.body.replaceChildren(one);await document.fonts.ready;return true;
  });
  assert.ok(kept,`${name}: no "Your plan on one page" section`);
  const sheets=(await page.pdf({...PDF_OPTIONS})).toString('latin1').match(/\/Type\s*\/Page\b/g)?.length;
  assert.equal(sheets,1,`${name}: "Your plan on one page" prints on ${sheets} sheets`);
 }

 // Build specifications flow from sheet to sheet: three of a little over a page each take four sheets, not six with the
 // tail of each alone on its own.
 const long=Array.from({length:28},(_,i)=>`Step ${i+1}: add the column, save the sheet and check the test row.`).join(' ');
 const specs=await fixtureKits(BUYER_FIXTURES[0],{n:4});
 const rows=specs.approved.sections['Build specifications'].slice(0,3).map(r=>({...r,steps:long}));
 assert.equal(rows.length,3,'the fixture has three build specifications to lay out');
 specs.approved.sections['Build specifications']=rows;
 await page.setContent(withFonts(blueprintVolumes(specs.approved,{answers:specs.answers,preparedFor:'Fixture (TEST)'}).workbook.html,fonts),{waitUntil:'load'});
 const alone=await page.evaluate(async()=>{
  const one=[...document.querySelectorAll('.section')].find(s=>s.querySelector('.record.spec'));if(!one)return false;
  one.style.breakBefore='auto';document.body.replaceChildren(one);await document.fonts.ready;return true;
 });
 assert.ok(alone,'no build specification records in the workbook');
 const flowed=(await page.pdf({...PDF_OPTIONS})).toString('latin1').match(/\/Type\s*\/Page\b/g)?.length;
 assert.ok(flowed<=5,`three build specifications of just over a page each print on ${flowed} sheets`);
 assert.ok(flowed>=3,`the long specifications were not laid out (${flowed} sheets)`);
}finally{await browser.close();}
assert.equal(volumes,(BUYER_FIXTURES.length+1)*2);
console.log(`blueprint page fit: ${volumes} volumes, no text past the page width`);
