import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {LANDING} from '../site/pages/index.mjs';
import {tools} from '../assets/growth-engine.js';
const read=path=>readFile(path,'utf8');
const nav=await read('public/index.html');
for(const target of ['/resources','/free-ai-tools','/experiences','/faq'])assert(nav.includes(`href="${target}"`),'missing main navigation '+target);
const library=await read('public/resources.html');
assert(library.includes('id="resource-search"'),'search index must be interactive');
for(const p of LANDING){
 assert(library.includes(`data-kind="${p.kind}"`));
 assert(library.includes(`href="/${p.slug}"`),'missing published page: '+p.slug);
 const body=await read(`public/${p.slug}.html`);
 const cta=p.kind==="offer"&&["install","engagement"].includes(p.offer)?"data-inquire-cta":"data-blueprint-cta"; // $10K and $25K pages lead to their own inquiry (18 Dec 2026)
 for(const pos of ["top","bottom"])assert(body.includes(`${cta}="${pos}"`),`${p.slug}: ${pos} main CTA`);
 if(p.kind==='question')assert(body.includes('href="/free-ai-tools"')&&body.includes('class="lp-free-tool"'),`${p.slug}: free resource link`);
}
assert.equal(new Set(LANDING.map(x=>x.slug)).size,LANDING.length,'unique landings');
const ui=await read('assets/growth-ui.js');
assert(ui.includes("if(slug!=='discover')")&&ui.includes("el('a','Start your Blueprint'"),'tool-specific results should contain CTA');
for(const [slug] of tools){
 const html=await read(`public/${slug}.html`);
 assert(html.includes('href="/blueprint"'),slug+' static CTA');
 assert(html.includes('id="diagnostic-result"'),slug+' results container');
}
const founder=await read('public/index.html');
assert(founder.includes('more than 20 years across investment banking, startup growth and investing'));
assert(!founder.includes('I began building my own applications'));
assert(!founder.includes('our 100+ specialists'));
console.log(JSON.stringify({test:'P1.5 hostile conversion review',landings:LANDING.length,questionPages:LANDING.filter(x=>x.kind==='question').length,freeTools:tools.length,newPages:4,passed:true}));
