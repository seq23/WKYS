import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {LANDING} from '../site/pages/index.mjs';
import {tools} from '../assets/growth-engine.js';
const read=p=>readFile(p,'utf8');
const css=await read('assets/style.css');
const siteJS=await read('assets/site.js');
const render=await read('site/render.mjs');
for(const bp of [1180,920,600,460,350]){
  assert(css.includes(`@media(max-width:${bp}px)`),`missing responsive ${bp}px contract`);
}
assert(css.includes('grid-template-columns:repeat(3,minmax(0,1fr))'), 'footer desktop groups need three real columns');
assert(css.includes('.foot-links{grid-template-columns:repeat(2,minmax(0,1fr))'), 'footer tablet groups need two columns');
assert(css.includes('.foot-links{grid-template-columns:1fr'), 'narrow-phone footer must stack its groups');
assert(css.includes('.foot-links ul{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))'), 'phone footer links must use compact columns');
assert(css.includes('.four,.three,.experiences,.method-steps'), 'phone card grids must stack');
assert(css.includes('.pricing-card-grid{grid-template-columns:1fr}'), 'pricing cards must stack on tablets');
assert(css.includes('.growth-fields{grid-template-columns:1fr;margin-left:0}'), 'free-tool fields must stack');
assert(css.includes('min-height:44px')&&css.includes('min-height:52px'), 'mobile touch target contract');
assert(siteJS.includes("e.key==='Escape'") && siteJS.includes("menu.getAttribute('aria-expanded')"),'menu accessibility');
assert(render.includes('aria-controls="navlinks"')&&render.includes('href="/free-ai-tools"')&&render.includes('href="/resources"'), 'mobile nav accessible destinations');
for(const slug of ['index','pricing','approach','experiences','faq','resources','discover','free-ai-tools',...LANDING.map(x=>x.slug),...tools.map(([slug])=>slug)]){
 const html=await read(`public/${slug}.html`);
 assert(html.includes('name="viewport"'),`${slug}: responsive viewport`);
 assert(html.includes('class="foot-links"'),`${slug}: compact global footer`);
 assert(html.includes('aria-controls="navlinks"'),`${slug}: responsive navigation control`);
 assert(html.includes('href="/ai-opportunity-assessment"'),`${slug}: Blueprint route`);
}
const free=await read('assets/growth-ui.js');
assert(free.includes("el('a','Start your Blueprint'"),'free tool results need action');
console.log(JSON.stringify({test:'P1.5 responsive source contracts',viewports:[320,360,390,768,1024,1440],freeTools:tools.length,landingPages:LANDING.length,passed:true,browserRendering:'requires separate Playwright acceptance'}));
