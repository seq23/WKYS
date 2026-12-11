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
assert(discover.includes('href="/ai-opportunity-assessment"'));
const hub=await read('public/free-ai-tools.html');
for(const [slug] of tools){assert(hub.includes(`href="/${slug}"`),'missing free tool '+slug);await stat(`public/${slug}.html`);}
for (const page of LANDING){
 const html=await read(`public/${page.slug}.html`);
 assert.equal((html.match(/data-blueprint-cta="top"/g)||[]).length,1,page.slug+' top');
 assert.equal((html.match(/data-blueprint-cta="bottom"/g)||[]).length,1,page.slug+' bottom');
 const parts=[html.match(/<div class="lp-blueprint-action" data-blueprint-cta="top">([\s\S]*?)<\/div>/)?.[1],html.match(/<div class="lp-blueprint-action" data-blueprint-cta="bottom">([\s\S]*?)<\/div>/)?.[1]];
 for(const part of parts)assert(part?.includes('href="/ai-opportunity-assessment"')&&part.includes('Start your Blueprint'),page.slug+' must directly link to paid initial offer');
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
assert(JSON.parse(config).action.url.endsWith('/ai-opportunity-assessment'),'future Search Loop uses direct Blueprint route');
const old=await read('public/ai-opportunity-assessment.html');
assert(old.includes('id="direct-purchase"')&&old.includes('assets/direct-checkout.js'),'protected purchase form remains');
console.log(JSON.stringify({test:'P1.5 Discover package finder and sitewide conversion',landings:LANDING.length,queryPages:LANDING.filter(x=>x.kind==='question').length,newEditorial:blitz.length,freeTools:tools.length,passed:true}));
