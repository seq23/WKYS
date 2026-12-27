// The dated vendor library (design v7 PD23, A4, V17): an undated row is never picked, a row older than 180 days never
// prints a price, "to confirm" never reaches the buyer, and the recheck job never confirms a page it could not read.
import assert from 'node:assert/strict';
import {VENDOR_PRICES,VENDOR_LIBRARY,PRINT_MAX_AGE_DAYS,datedRow,vendorFact,priceSourced,priceListEntry,priceListEvidence,quoteOnlyLine} from '../server/vendor-prices.mjs';
import {coverage,recheck,loadPackFiles,toolName,OUTREACH_PACKS,pageHas,rowQuotes} from './vendor-library.mjs';
import {importRow,applyPass} from './vendor-library-import.mjs';
import {moneyKeep} from '../server/money-keep.mjs';
import LIB from '../data/vendor-library.json' with {type:'json'};

const DAY=86400000,NOW=Date.parse('2026-12-23T12:00:00Z');
const row=(x={})=>({product:'Acme FSM',category:'fsm',source_url:'https://acme.example/pricing',checked_at:'2026-12-01T12:00:00.000Z',checked_by:'read on the vendor pricing page',paid_relationship:false,page_words:['Pro $49/user/month'],price_lines:['Acme FSM Pro seat: USD 49 per user per month'],...x});
const fact=(r,now=NOW)=>vendorFact('Acme FSM',{now,feature:'AI dispatch',rows:[r]});
const hasPrice=t=>/\$\s?\d|\bUSD\s?\d/.test(t);

// 1. A dated, sourced row prints its price with "as of {month year}".
{const f=fact(row());assert.equal(f.priced,true);assert.match(f.text,/USD 49/);assert.match(f.text,/\(as of December 2026\)/);assert.equal(f.digest,null);}
// 2. An undated row is never picked: no date, a blank date, a non-date, or a date in the future.
for(const checked_at of [undefined,'','to confirm','late 2026',new Date(NOW+DAY).toISOString()]){
 const r=row({checked_at});assert.equal(datedRow('Acme FSM',NOW,[r]),null,`undated row picked: ${checked_at}`);
 const f=fact(r);assert.equal(f.priced,false);assert.equal(hasPrice(f.text),false,`undated row printed a price: ${f.text}`);
 assert.equal(f.text,'Acme FSM: check your plan for AI dispatch.');assert.ok(f.digest,'undated row is flagged for the digest');
}
// 3. A row with no source page, no checked_by, or a paid relationship (A4) is never picked.
for(const x of [{source_url:''},{source_url:'http://acme.example/p'},{checked_by:''},{checked_by:undefined},{paid_relationship:true},{paid_relationship:undefined}])
 assert.equal(datedRow('Acme FSM',NOW,[row(x)]),null,'picked a row with '+JSON.stringify(x));
// 4. Older than 180 days: the tool name and "check your plan", never a price; day 180 still prints.
{const at=d=>row({checked_at:new Date(NOW-d*DAY).toISOString()});
 assert.equal(PRINT_MAX_AGE_DAYS,180);
 const old=fact(at(181));assert.equal(old.priced,false);assert.equal(hasPrice(old.text),false,'a 181-day-old row printed a price');
 assert.equal(old.text,'Acme FSM: check your plan for AI dispatch.');assert.match(old.digest,/181 days old/);
 const edge=fact(at(180));assert.equal(edge.priced,true,'a 180-day-old row still prints');
}
// 5. A tool with no library row at all prints only its name; "to confirm" never reaches customer copy.
for(const p of loadPackFiles())for(const t of p.software.map(toolName)){
 const f=vendorFact(t,{now:NOW,feature:'AI features'});
 assert.doesNotMatch(f.text,/to confirm/i,`${p.id}: "to confirm" in customer copy for ${t}`);
 if(!f.priced)assert.equal(hasPrice(f.text),false,`${p.id}: unpriced line for ${t} carries a price`);
}
// 6. Every real library row carries source_url, a date and checked_by, has no paid relationship, and is picked
//    the day after it was dated.
for(const e of VENDOR_LIBRARY){
 assert.ok(/^https:\/\//.test(e.source_url)&&String(e.checked_by).trim()&&e.paid_relationship===false,e.product);
 if(VENDOR_LIBRARY.find(r=>r.product===e.product)===e)assert.equal(datedRow(e.product,Date.parse(e.checked_at)+DAY),e,e.product+' is picked while fresh');
}
// 7. Recheck: a failed or refused fetch is unknown, never confirmed; missing page words are drifted.
{const page=body=>async()=>({ok:true,status:200,text:async()=>body});
 const r=row();
 assert.equal((await recheck([r],{fetchImpl:async()=>{throw new Error('network down');}}))[0].status,'unknown');
 assert.equal((await recheck([r],{fetchImpl:async()=>({ok:false,status:503,text:async()=>''})}))[0].status,'unknown');
 const drift=(await recheck([r],{fetchImpl:page('<p>Pro $59/user/month</p>')}))[0];assert.equal(drift.status,'drifted');assert.equal(drift.checked_at,undefined,'a drifted row is never re-dated');
 assert.equal((await recheck([row({page_words:[]})],{fetchImpl:page('anything')}))[0].status,'unknown','a row with nothing to check is never confirmed');
 const ok=(await recheck([r],{fetchImpl:page('<div>Pro&nbsp;$49/user/month</div>'),now:NOW}))[0];
 assert.equal(ok.status,'confirmed');assert.equal(ok.checked_by,'scripts/vendor-library.mjs');assert.equal(ok.checked_at,new Date(NOW).toISOString());
}
// 8. Coverage names each outreach pack's undated systems, read from the real pack files.
{const rep=coverage(loadPackFiles(),NOW);
 assert.deepEqual(rep.filter(r=>r.outreach).map(r=>r.id).sort(),[...OUTREACH_PACKS].sort());
 for(const r of rep){assert.ok(r.top.length<=5);assert.deepEqual([...r.dated,...r.undated].sort(),[...r.top].sort());}
 const fixture=coverage([{id:'home_services',software:['Acme FSM (AI voice)','Nope CRM']}],NOW,[row()]);
 assert.deepEqual(fixture[0],{id:'home_services',top:['Acme FSM','Nope CRM'],dated:['Acme FSM'],undated:['Nope CRM'],outreach:true});
}
// 9. Import (P1b): a quote is sourced only when its own page shows it word for word; anything else stays unsourced.
{const page='<h2>Pro</h2><p>$49 / user / month</p><p>Includes 5 seats</p><p>Our AI assistant is on every plan.</p><p>Connect with our public API on Pro.</p>';
 const research=(x={})=>({product:'Acme FSM',category:'fsm',pack:'home_services',source_url:'https://acme.example/pricing',paid_relationship:false,
  page_words:['Pro $49 / user / month','Includes 5 seats'],price_lines:['Acme FSM Pro, 5 seats included: USD 49 per user per month'],
  native_ai:'yes, every plan',api_on_plan:'tier Pro',automation_allowed:'api',sources:{all:'https://acme.example/pricing'},
  pass2:[{field:'native_ai',url:'https://acme.example/pricing',page_words:'Our AI assistant is on every plan.'}],...x});
 const ok=importRow(research(),{'https://acme.example/pricing':page});
 assert.deepEqual(ok.row.price_lines,research().price_lines);assert.equal(ok.failed.length,0);assert.equal(ok.row.quote_only,false);
 assert.equal(ok.row.facts.native_ai.page_words[0],'Our AI assistant is on every plan.');assert.equal(ok.row.checked_at,'2026-12-12T00:00:00.000Z');
 // the page changed one word: the quote fails, the price is not imported, the failure is listed
 const drift=importRow(research(),{'https://acme.example/pricing':page.replace('$49','$59')});
 assert.deepEqual(drift.row.price_lines,[]);assert.ok(drift.failed.some(f=>f.words==='Pro $49 / user / month'&&f.reason==='not on the page'));
 assert.equal(vendorFact('Acme FSM',{now:NOW,rows:[drift.row]}).priced,false);
 // an unread page is never a match
 const down=importRow(research(),{'https://acme.example/pricing':null});
 assert.deepEqual(down.row.price_lines,[]);assert.ok(down.failed.every(f=>f.reason==='page could not be read'));assert.equal(down.row.facts.native_ai,null);
 // a number in a price line that no found quote shows (here the seats) keeps the price out
 assert.deepEqual(importRow(research({price_lines:['Acme FSM Pro, 10 seats included: USD 49 per user per month']}),{'https://acme.example/pricing':page}).row.price_lines,[]);
 // a fact whose own quote is not on its page stays unsourced
 assert.equal(importRow(research({pass2:[{field:'native_ai',url:'https://acme.example/pricing',page_words:'AI on Enterprise only.'}]}),{'https://acme.example/pricing':page}).row.facts.native_ai,null);
 assert.equal(importRow(research({native_ai:'unsourced'}),{'https://acme.example/pricing':page}).row.facts.native_ai,null);
 // quote-only only when the research says the vendor publishes no price
 const q=importRow(research({price_lines:[],pass2:[{field:'price',status:'unsourced',why:'quote-only: vendor publishes no price'}]}),{'https://acme.example/pricing':page});
 assert.equal(q.row.quote_only,true);assert.deepEqual(q.row.price_lines,[]);
 assert.equal(importRow(research({price_lines:[],pass2:[]}),{'https://acme.example/pricing':page}).row.quote_only,false,'no price researched is not quote-only');
 // "..." marks a cut: the pieces must appear in order
 assert.equal(pageHas('Extended API Connect your tools. Get pricing','Extended API ... Get pricing'),true);
 assert.equal(pageHas('Get pricing. Extended API','Extended API ... Get pricing'),false);
}
// 10. Recheck reads every page a row quotes: a fact quote gone from its own page is drift.
{const r=row({facts:{native_ai:{value:'yes',source_url:'https://acme.example/ai',page_words:['AI on every plan']}}});
 const pages={'https://acme.example/pricing':'Pro $49/user/month','https://acme.example/ai':'AI is coming soon'};
 const out=(await recheck([r],{fetchImpl:async u=>({ok:true,status:200,text:async()=>pages[u]})}))[0];
 assert.equal(out.status,'drifted');assert.deepEqual(out.missing,['AI on every plan']);
 assert.deepEqual(rowQuotes(r).map(x=>x.url),['https://acme.example/pricing','https://acme.example/ai']);}
// 11. No price without a source: every figure a Blueprint can print for a library tool is a number in a quote read on
//     that row's pages; a row whose price line has a figure with no quote prints no price at all.
{const figures=t=>[...String(t).matchAll(/(?:USD\s?|\$)(\d[\d,]*(?:\.\d+)?)/g)].map(m=>Number(m[1].replace(/,/g,'')));
 const quoted=e=>new Set(rowQuotes(e).flatMap(x=>x.words).flatMap(w=>[...String(w).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map(m=>Number(m[0].replace(/,/g,'')))));
 for(const e of VENDOR_LIBRARY){const f=vendorFact(e.product,{now:Date.parse(e.checked_at)+DAY});
  for(const n of figures(f.text))assert.ok(quoted(e).has(n),`${e.product}: prints ${n} with no quote showing it`);
  if(f.priced)assert.ok(priceSourced(e),e.product);}
 for(const e of VENDOR_PRICES){assert.ok(priceSourced(e),`${e.product}: research evidence with an unsourced price`);
  for(const n of figures(e.price_lines.join(' ')))assert.ok(quoted(e).has(n),`${e.product}: ${n}`);}
 const forged=row({price_lines:['Acme FSM Pro seat: USD 59 per user per month']});
 assert.equal(priceSourced(forged),false);const f=fact(forged);assert.equal(f.priced,false);assert.equal(hasPrice(f.text),false,'an unsourced price rendered');
}
// 12. Quote-only (p1b copy): no figure, who to ask and the seven items; never research evidence, never in a total.
{const qo=VENDOR_LIBRARY.filter(e=>e.quote_only===true);assert.ok(qo.length>=10,'the researched quote-only systems are in the library');
 for(const e of qo){assert.deepEqual(e.price_lines,[],e.product);assert.equal(priceListEntry(e.product),null,e.product+' is never priced evidence');
  const f=vendorFact(e.product,{now:Math.max(NOW,Date.parse(e.checked_at)+DAY||NOW),seats:12,plan:'the distribution modules'});
  assert.equal(f.quote_only,true);assert.equal(f.priced,false);assert.doesNotMatch(f.text.replace(/\(as of [A-Z][a-z]+ \d{4}\)/,'').replace('12 users','').replaceAll(e.product,''),/\$|USD|\d/,e.product+': a figure on a quote-only tool');
  assert.ok(f.text.includes(`Ask ${e.product}'s sales team`)&&f.text.includes('12 users on the distribution modules'),f.text);
  for(const item of ['yearly total','price per user','one-time setup','AI and API features','minimum term','at renewal'])assert.ok(f.text.includes(item),e.product+': '+item);
  assert.equal(f.text.includes('partner that serves your area'),e.sells_through_partners===true,e.product+': partner wording only for partner sellers');
  // a quote-only row with a price line forced in still prints no figure
  assert.equal(hasPrice(vendorFact(e.product,{now:NOW,rows:[{...e,price_lines:['X: USD 99 per user per month'],page_words:['$99']}]}).text),false);}
 assert.match(quoteOnlyLine({product:'Acme'},{short:true}),/^Priced on request\. Ask Acme for a written quote for the number of users you need:/);
 // §8b money (the real total path): a switch to a quote-only tool never yields a figure; a priced one does.
 const ans={c1:'owner',c21:[{tool:'Old AMS',usd:900}]};
 const viaQuote=moneyKeep({answers:ans,switches:[{tool:'Old AMS',alternative:qo[0].product}],now:NOW});
 assert.equal(viaQuote.rows.find(r=>r.tool==='Old AMS').figure_usd_year,null,'a quote-only tool was counted in a total');
 const viaPriced=moneyKeep({answers:{c1:'owner',c21:[{tool:'Old suite',usd:40}]},switches:[{tool:'Old suite',alternative:'Microsoft 365'}],now:NOW});
 assert.equal(viaPriced.rows.find(r=>r.tool==='Old suite').figure_usd_year,(40-7)*12,'priced switch uses the dated lowest list price');
}
// 13. The stale rows the brief named: Microsoft 365 Business Standard USD 14.00 (was 12.50) and Premium USD 22.00; TaxDome
//     per client with 20 seats included, AI add-on USD 200, Extended API quote-only (the USD 100 was Managed Client Care).
{const ms=datedRow('Microsoft 365',NOW),words=rowQuotes(ms).flatMap(x=>x.words).join(' | ');
 assert.equal(ms.checked_at.slice(0,10),'2026-12-12');assert.match(ms.price_lines[0],/Business Standard \(no Copilot\): USD 14 per user per month/);
 assert.match(ms.price_lines[1],/Business Premium \(no Copilot\): USD 22 per user per month/);
 assert.match(words,/Microsoft 365 Business Standard \$14\.00 user\/month, paid yearly/);assert.match(words,/Microsoft 365 Business Premium \$22\.00 user\/month, paid yearly/);
 assert.doesNotMatch(JSON.stringify(ms.price_lines),/12\.50/);assert.equal(priceListEntry('Microsoft 365'),ms);
 const td=datedRow('TaxDome',NOW);
 assert.match(td.price_lines.join(' '),/20 seats included/);assert.ok(td.page_words.includes('Includes 20 seats'));
 assert.ok(td.price_lines.some(l=>/USD 1500 per year/.test(l))&&td.price_lines.some(l=>/USD 0\.83 per client per month/.test(l))&&td.price_lines.some(l=>/AI add-on.*USD 200 per month/.test(l)));
 assert.doesNotMatch(td.price_lines.join(' '),/Extended API|USD 100\b/);assert.deepEqual(td.quote_only_parts,['Extended API']);}
// 14. The imported file: dated, every sourced fact carries its page and quote, and no failed quote is ever sourced.
{assert.equal(LIB.read,'2026-12-12');
 for(const e of VENDOR_LIBRARY.filter(e=>e.research_note))assert.doesNotMatch(priceListEvidence(e),/SUSPECTED|unsourced|12\.50/,e.product+': a research note reached the evidence text');
 assert.ok(LIB.rows.every(e=>e.note===undefined),'imported rows carry research_note, never a printed note');
 const failed=new Set(LIB.failed_quotes.map(f=>f.words));
 for(const e of LIB.rows){assert.ok(['2026-12-12T12:00:00.000Z','2026-12-22T12:00:00.000Z'].includes(e.checked_at),e.product+': imported on 12 Dec, or re-read by hand on 22 Dec 2026 (price recheck)');assert.equal(e.paid_relationship,false,e.product);
  for(const q of rowQuotes(e))for(const w of q.words)assert.ok(!failed.has(w),`${e.product}: a failed quote was imported as sourced: ${w}`);
  for(const [k,f] of Object.entries(e.facts))if(f){assert.ok(/^https:\/\//.test(f.source_url)&&f.page_words.length,`${e.product}.${k}`);
   assert.doesNotMatch(JSON.stringify(f.value),/unsourced|to confirm/i,`${e.product}.${k}`);}}}
// 15. Pass 3 (vendor follow-up, 12 Dec 2026): a fixed quote replaces the one that failed wherever the row carries it, a
//     "..." cut in the failed quote finds the full quote it was cut from, an unsourced entry leaves the failing quote in,
//     a fix with no row is reported (never skipped quietly), and new rows are added or replace the same product.
{const base={generated:'2026-12-11',rows:[{product:'Acme',page_words:['Pro $49/mo.','Team $99/mo billed monthly'],pass2:[{field:'api_on_plan',page_words:'Our API is a high-performance layer that exposes REST endpoints for partners'}]},{product:'Old FSM',page_words:['x']}]};
 const pass={generated:'2026-12-12',fixes:[
  {vendor:'Acme',field:'price',failed_words:'Pro $49/mo.',exact_page_string:'Pro $49 /mo, billed annually',status:'fixed'},
  {vendor:'Acme',field:'api_on_plan',failed_words:'Our API is a high-performance layer ...',exact_page_string:'Our API is a high‑performance layer',status:'fixed'},
  {vendor:'Acme',field:'price',failed_words:'Team $99/mo billed monthly',exact_page_string:null,status:'unsourced'}],
  rows:[{product:'New FSM',page_words:['Get pricing']},{product:'Old FSM',page_words:['y']}]};
 const x=applyPass(base,pass),acme=x.research.rows.find(r=>r.product==='Acme');
 assert.equal(x.applied,2);assert.deepEqual(x.missed,[]);assert.equal(x.research.generated,'2026-12-12');
 assert.deepEqual(acme.page_words,['Pro $49 /mo, billed annually','Team $99/mo billed monthly'],'fixed quote swapped; the unsourced one stays and keeps failing');
 assert.equal(acme.pass2[0].page_words,'Our API is a high‑performance layer','a "..." cut finds the full quote it was cut from');
 assert.deepEqual(x.research.rows.map(r=>r.product),['Acme','Old FSM','New FSM']);assert.deepEqual(x.research.rows[1].page_words,['y']);
 assert.deepEqual(base.rows[0].page_words,['Pro $49/mo.','Team $99/mo billed monthly'],'the earlier pass is never changed in place');
 const miss=applyPass(base,{fixes:[{vendor:'Nobody',field:'price',failed_words:'a',exact_page_string:'b',status:'fixed'},{vendor:'Acme',field:'price',failed_words:'not in the row',exact_page_string:'b',status:'fixed'},{vendor:'Acme',field:'price',failed_words:'Pro $49/mo.',exact_page_string:'',status:'fixed'}]});
 assert.equal(miss.missed.length,3,'a fixed entry that cannot be applied is reported');assert.equal(miss.applied,0);}
// 16. The three research-file fixes, through importRow on rows shaped like the research file: n8n prints USD (the page a
//     US reader sees), never EUR; Zapier keeps only the yearly view's figures, never the toggle-only monthly ones;
//     HawkSoft's "Included in your HawkSoft subscription" (HawkLink, a browser extension) never backs an API or
//     automation fact.
{const n8nPage='Starter Build and run your first workflows and agents. $20 /mo, billed annually 2.5K workflow executions with unlimited steps Pro For solo builders and small teams running automations in production. $50 /mo, billed annually Trial limits: 1,000 executions, 5 concurrent executions'.padEnd(260,' .');
 const n=importRow({product:'n8n Cloud',category:'automation',source_url:'https://n8n.io/pricing/',paid_relationship:false,
  page_words:['Starter Build and run your first workflows and agents. $20 /mo, billed annually','2.5K workflow executions with unlimited steps','Pro For solo builders and small teams running automations in production. $50 /mo, billed annually','Trial limits: 1,000 executions, 5 concurrent executions'],
  price_lines:['n8n Cloud Starter: EUR 20 per month billed annually, 2,500 executions','n8n Cloud Pro: EUR 50 per month billed annually, 10,000 executions'],
  native_ai:'unsourced',api_on_plan:'unsourced',automation_allowed:'unsourced',sources:{all:'https://n8n.io/pricing/'},
  free_runs_month:{free:0,unit:'executions',first_paid:'Starter EUR 20/mo annual, 2,500 executions'}},{'https://n8n.io/pricing/':n8nPage});
 assert.ok(n.row.price_lines.length===2&&n.row.price_lines.every(l=>/USD (20|50)\b/.test(l)),JSON.stringify(n.row.price_lines));
 assert.doesNotMatch(JSON.stringify([n.row.price_lines,n.row.facts]),/EUR|€/,'n8n never prints EUR');
 assert.equal(priceSourced(n.row),true,'every n8n figure is on the page read');
 const zPage='Free Free forever $0 /month 100 tasks Two-step Professional Starting from $19.99 /month 750 tasks Team Starting from $69 /month 2,000 tasks'.padEnd(260,' .');
 const z=importRow({product:'Zapier',category:'automation',source_url:'https://zapier.com/pricing',paid_relationship:false,
  page_words:['Free Free forever $0 /month 100 tasks','Two-step','Professional Starting from $19.99 /month 750 tasks','$29.99/mo billed monthly','Team Starting from $69 /month 2,000 tasks','$103.50/mo billed monthly'],
  price_lines:['Zapier Free: 100 tasks per month, two-step Zaps','Zapier Professional: from USD 19.99 per month annual (USD 29.99 monthly) for 750 tasks','Zapier Team: from USD 69 per month annual (USD 103.50 monthly) for 2,000 tasks'],
  native_ai:'unsourced',api_on_plan:'unsourced',automation_allowed:'unsourced',sources:{all:'https://zapier.com/pricing'},
  free_runs_month:{free:100,unit:'tasks',first_paid:'Professional 750 tasks, USD 19.99/mo annual, USD 29.99 monthly'}},{'https://zapier.com/pricing':zPage});
 assert.equal(z.row.price_lines.length,3);assert.equal(priceSourced(z.row),true,'Zapier prices print once the monthly figures are gone');
 assert.doesNotMatch(JSON.stringify([z.row.price_lines,z.row.facts]),/29\.99|103\.5/,'no toggle-only monthly figure');
 assert.equal(z.failed.filter(f=>/billed monthly/.test(f.words)).length,2,'the monthly quotes stay listed as failed');
 const hp='https://hawksoft.com/partners/',hPage='Two-way API Integrated ... bindable quotes instead of ballpark estimates. Included in your HawkSoft subscription.'.padEnd(260,' .');
 const hRaw=over=>({product:'HawkSoft',category:'ams',source_url:hp,paid_relationship:false,page_words:['bindable quotes instead of ballpark estimates. Included in your HawkSoft subscription.',...over],price_lines:[],
  native_ai:'unsourced',api_on_plan:'unsourced',automation_allowed:'partner (listed API partners, two-way API integrations)',sources:{automation_allowed:hp},pass2:[{field:'price',status:'unsourced',why:'quote-only: vendor publishes no price'}]});
 const h=importRow(hRaw([]),{[hp]:hPage});
 assert.equal(h.row.facts.automation_allowed,null,'the HawkLink quote alone never sources the automation fact');
 assert.doesNotMatch(JSON.stringify(rowQuotes(h.row)),/Included in your HawkSoft subscription/);
 const h2=importRow(hRaw(['Two-way API Integrated']),{[hp]:hPage});
 assert.deepEqual(h2.row.facts.automation_allowed.page_words,['Two-way API Integrated'],'its own partner quote still sources it');}
// 17. The imported pass 3 library: n8n in USD, Zapier without monthly figures, HawkSoft without the HawkLink quote, the
//     three field-service systems quote-only with no figure, and only the researched unsourced quotes left failing.
{const get=p=>LIB.rows.find(e=>e.product===p);
 const n=get('n8n Cloud');assert.ok(n.price_lines.length&&n.price_lines.every(l=>/USD/.test(l)));assert.doesNotMatch(JSON.stringify(n),/EUR|€/);
 const z=get('Zapier');assert.ok(z.price_lines.length);assert.doesNotMatch(JSON.stringify([z.price_lines,z.facts]),/29\.99|103\.5/);
 assert.doesNotMatch(JSON.stringify(rowQuotes(get('HawkSoft'))),/Included in your HawkSoft subscription/);
 for(const p of ['ServiceTitan','FieldEdge','Successware']){const e=get(p);assert.ok(e,`${p} is in the library`);
  assert.equal(e.quote_only,true,p);assert.deepEqual(e.price_lines,[],p);assert.equal(e.pack,'home_services');
  const f=vendorFact(p,{now:NOW});assert.equal(f.quote_only,true,p);assert.equal(hasPrice(f.text),false,`${p} printed a figure: ${f.text}`);}
 assert.ok(LIB.from.includes('pass3'),'built from the pass 3 file');
 assert.deepEqual([...new Set(LIB.failed_quotes.map(q=>q.product))].filter(p=>!['NetSuite','Acumatica','Zapier'].includes(p)),[],'a re-sourced quote still failing');}
console.log(`Vendor library: undated, unsourced, paid or future rows never picked; over ${PRINT_MAX_AGE_DAYS} days prints no price; recheck never confirms an unread page.`);
