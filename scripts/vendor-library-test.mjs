// The dated vendor library (design v7 PD23, A4, V17): an undated row is never picked, a row older than 180 days never
// prints a price, "to confirm" never reaches the buyer, and the recheck job never confirms a page it could not read.
import assert from 'node:assert/strict';
import {VENDOR_PRICES,PRINT_MAX_AGE_DAYS,datedRow,vendorFact} from '../server/vendor-prices.mjs';
import {coverage,recheck,loadPackFiles,toolName,OUTREACH_PACKS} from './vendor-library.mjs';

const DAY=86400000,NOW=Date.parse('2026-12-12T12:00:00Z');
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
for(const e of VENDOR_PRICES){
 assert.ok(/^https:\/\//.test(e.source_url)&&String(e.checked_by).trim()&&e.paid_relationship===false,e.product);
 assert.ok(datedRow(e.product,Date.parse(e.checked_at)+DAY),e.product+' is picked while fresh');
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
console.log(`Vendor library: undated, unsourced, paid or future rows never picked; over ${PRINT_MAX_AGE_DAYS} days prints no price; recheck never confirms an unread page.`);
