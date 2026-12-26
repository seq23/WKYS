import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {LANDING} from '../site/pages/index.mjs';

const read = path => readFile(path, 'utf8');
const CHECK = ['index','pricing','ai-assessment','30-day-ai-implementation','90-day-ai-engagement',
  'blueprint','approach','experiences','resources','faq','solutions','discover','free-ai-tools'];
const opening = html => html.match(/<section\b[^>]*class="[^"]*\b(?:hero|lp-hero|editorial-hero|growth-hero|tools-intro)\b[^>]*>[\s\S]*?<\/section>/)?.[0];
function text(html){return html.replace(/<[^>]+>/g,' ').replace(/&[^;]+;/g,' ').replace(/\s+/g,' ');}
for (const slug of CHECK){
  const html = await read(`public/${slug}.html`);
  const hero=opening(html);
  assert(hero, `${slug}: opening section missing`);
  assert(!/\$\s*\d[\d,]*/.test(text(hero)), `${slug}: prices have visual prominence in the opening hero`);
  assert(html.includes('href="/free-ai-tools"') && html.includes('href="/resources"'),`${slug}: site resources must stay discoverable`);
}
const homepage = await read('public/index.html');
assert(homepage.includes('class="button lime cta-primary" href="/blueprint"'));
assert(homepage.includes('class="navcta cta-primary"'));
const pricing = await read('public/pricing.html');
for (const price of ['$1,500','$10,000','$25,000']) assert(pricing.includes(price),`Pricing page hides ${price}`);
for (const page of LANDING){
 const html = await read(`public/${page.slug}.html`);
 const hero=opening(html);assert(hero,`Missing hero for ${page.slug}`);
 // Vendor price queries are genuine price-intent pages; they must show their prices below the fold.
 // The one exception is the $0 question pages (page.blueprintLine, panel ruling 26 Dec 2026): the
 // searcher asked about money, so the answer and the Blueprint button carry their prices up top.
 const priced=Boolean(page.blueprintLine);
 if(!priced) assert(!/\$\s*\d[\d,]*/.test(text(hero)),`${page.slug}: price in first-fold hero`);
 const buttons=[...html.matchAll(/<a\b([^>]*class="[^"]*(?:\bbutton\b|\bnavcta\b)[^"]*"[^>]*)>([\s\S]*?)<\/a>/g)];
 for (const [,props,contents] of buttons) {
  if (props.includes('href="/blueprint"')) {
   const showsPrice=/\$\s*\d[\d,]*/.test(text(contents));
   if(priced && !props.includes('navcta')) assert(showsPrice,`${page.slug}: Blueprint button lost its price`);
   else assert(!showsPrice,`${page.slug}: priced Blueprint CTA`);
   assert(props.includes('cta-primary'),`${page.slug}: Blueprint CTA lacks high visual weight`);
  }
 }
 const cta = page.kind==='offer'&&['install','engagement'].includes(page.offer)?'data-inquire-cta':'data-blueprint-cta'; // $10K and $25K pages lead to their own inquiry (18 Dec 2026)
 for(const pos of ['top','bottom'])assert(html.includes(`${cta}="${pos}"`), `${page.slug}: missing ${pos} CTA`);
}
const results = await read('assets/growth-ui.js');
assert(results.includes("el('a','Start your Blueprint'"),'Results CTA must be price-free');
assert(results.includes("class:'button lime cta-primary'"),'Results CTA lacks primary styling');
const css=await read('assets/style.css');
assert(css.includes('.cta-primary:focus-visible') && css.includes('min-height:58px'), 'Accessible primary-CTA visual hierarchy');
console.log(`P1.5 visual CTA regression: ${LANDING.length} landing pages plus ${CHECK.length} key pages PASS`);
