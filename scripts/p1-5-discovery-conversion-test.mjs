import assert from 'node:assert/strict';
import { softMin } from './lib/soft-limit.mjs';
import { readFile, stat } from 'node:fs/promises';
import { recommendPackage,packageDisplay,questions,scopes } from '../assets/discover-package.js';
import { LANDING } from '../site/pages/index.mjs';
import { tools } from '../assets/growth-engine.js';
const read=path=>readFile(path,'utf8');
const base={scope:'department',ownership:'done_for_you',workflows:'two_three',teams:'one',integrations:'standard',access:'yes',safety:'ordinary',budget:'transformation'};
const route=(overrides={})=>recommendPackage({...base,...overrides}).route;
assert.equal(route(),'transformation');
for(const x of [{workflows:'four_plus'},{teams:'multiple'},{integrations:'custom'},{budget:'partnership',teams:'multiple'}])assert.equal(route(x),'partnership',JSON.stringify(x));
for(const x of [{ownership:'self_service'},{access:'pending'},{safety:'sensitive'},{integrations:'unknown'},{workflows:'unknown'},{budget:'blueprint'},{budget:'unknown'},{ownership:'unknown'}])assert.equal(route(x),'blueprint',JSON.stringify(x));
assert.equal(route({budget:'partnership'}),'transformation','high budget does not alone justify higher priced work');
assert.throws(()=>recommendPackage({...base,access:'administrator'}));
assert.throws(()=>recommendPackage({...base,budget:null}));
assert.throws(()=>recommendPackage(null));
assert.deepEqual(scopes.map(([id])=>id).sort(),['personal','business','multi_venture','combined','department','division','initiative','portfolio_company'].sort());
for(const q of questions.filter(q=>q[0]!=='scope'))assert(q[2].some(x=>x[0]==='unknown'||x[0]===''),'every question supports uncertainty rather than guessing');
for(const choice of Object.values(packageDisplay))assert(choice.url.startsWith('/')&&!choice.url.startsWith('//'));
const ui=await read('assets/growth-ui.js');
assert(ui.includes('recommendPackage(v)'),'Discover must invoke real classification');
assert(!ui.includes('Your personal learning path'),'old learning diagnostic must not remain');
assert(!ui.includes('Weekly time available to learn'),'learning-time intake removed');
const discover=await read('public/discover.html');
assert(discover.includes('FREE IMPLEMENTATION PACKAGE FINDER'));
assert(discover.includes('href="/blueprint"'));
const hub=await read('public/free-ai-tools.html');
for(const [slug] of tools){assert(hub.includes(`href="/${slug}"`),'missing free tool '+slug);await stat(`public/${slug}.html`);}
// The $10K Transformation and $25K Partnership pages lead to their own inquiry with that offer picked, never to the
// Blueprint (her words 18 Dec 2026: "it needs to lead to the form to inquire about $10K and $25K"); same for their pricing cards.
const {OFFERS}=await import('../site/data.mjs');
const pricing=await read('public/pricing.html');
for (const o of OFFERS.filter(o=>o.id!=='assessment')){
 const card=pricing.match(new RegExp(`<article class="pricing-tier pricing-tier-${o.id}"[\\s\\S]*?</article>`))?.[0]||'';
 assert(card.includes(`href="#inquire" data-offer="${o.formValue}"`),'pricing '+o.id+' card must open the inquiry with its offer');
 assert(!card.includes('href="/blueprint"'),'pricing '+o.id+' card must not send to the Blueprint');
}
assert(pricing.includes('id="inquire"'),'pricing page carries the inquiry form');
for (const page of LANDING){
 const html=await read(`public/${page.slug}.html`);
 const direct=page.kind==='offer'&&['install','engagement'].includes(page.offer)?OFFERS.find(o=>o.id===page.offer):null;
 if(direct){
  for(const pos of ['top','bottom']){
   const part=html.match(new RegExp(`<div class="lp-blueprint-action" data-inquire-cta="${pos}">([\\s\\S]*?)</div>`))?.[1]||'';
   assert(part.includes(`<a class="button lime cta-primary" href="#inquire" data-offer="${direct.formValue}"`),page.slug+' '+pos+' main button opens its inquiry');
  }
  assert(!/data-blueprint-cta=/.test(html),page.slug+' has no Start your Blueprint button');
  assert(html.includes(`<option value="${direct.formValue}" selected>`),page.slug+' form opens with its offer picked');
  continue;
 }
 assert.equal((html.match(/data-blueprint-cta="top"/g)||[]).length,1,page.slug+' top');
 assert.equal((html.match(/data-blueprint-cta="bottom"/g)||[]).length,1,page.slug+' bottom');
 const parts=[html.match(/<div class="lp-blueprint-action" data-blueprint-cta="top">([\s\S]*?)<\/div>/)?.[1],html.match(/<div class="lp-blueprint-action" data-blueprint-cta="bottom">([\s\S]*?)<\/div>/)?.[1]];
 // A page with its own Blueprint line names the price on the button (panel ruling: "Start the $1,500 Blueprint").
 const button=page.blueprintLine?`Start the ${OFFERS.find(o=>o.id==='assessment').display} Blueprint`:'Start your Blueprint';
 // A page may name the buy section of the same checkout page (buyHref); no other destination counts.
 const buy=page.buyHref||'/blueprint';
 assert(['/blueprint','/blueprint#buy'].includes(buy),page.slug+' buy link stays on the paid initial offer');
 for(const part of parts)assert(part?.includes(`href="${buy}"`)&&part.includes(button),page.slug+' must directly link to paid initial offer');
 if(page.kind==='question'){
  assert(html.includes('href="/free-ai-tools"'),page.slug+' free tool hub');
  assert(html.includes('class="lp-free-tool"'),page.slug+' specific free tool');
 }
}
const blitz=LANDING.filter(x=>x.published==='2026-12-01');
assert.equal(blitz.length,12,'exact one-time editorial batch');
assert.equal(blitz.filter(x=>x.kind==='niche').length,8);
assert.equal(blitz.filter(x=>x.kind==='question').length,4);
assert.equal(new Set(blitz.map(x=>x.title)).size,12);
// Word and section counts are our own copy, so they only warn (no-petty-tests); an empty answer or no sections still fails.
for(const page of blitz){assert(page.answer.trim().length>0,page.slug+' answer');assert(page.sections.length>0,page.slug+' sections');softMin(page.answer.split(/\s+/).length,30,page.slug+' answer words');softMin(page.sections.length,4,page.slug+' sections');softMin(page.sections.map(s=>(s.p||[]).join(' ')).join(' ').split(/\s+/).length,225,page.slug+' section words');}
const config=await read('search-loop.config.json');
assert(JSON.parse(config).action.url.endsWith('/blueprint'),'future Search Loop uses direct Blueprint route');
const old=await read('public/blueprint.html');
assert(old.includes('id="direct-purchase"')&&old.includes('assets/direct-checkout.js'),'protected purchase form remains');
console.log(JSON.stringify({test:'P1.5 Discover package finder and sitewide conversion',landings:LANDING.length,queryPages:LANDING.filter(x=>x.kind==='question').length,newEditorial:blitz.length,freeTools:tools.length,passed:true}));
