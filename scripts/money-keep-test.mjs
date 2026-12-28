// §8b Money you can keep (design v7 PD127 to PD141): figures only as math on the buyer's own answers and dated list
// prices; every c21 row by name; no savings promise; lanes kept apart.
import assert from 'node:assert/strict';
import {moneyKeep,moneyKeepText,moneyFindings,c21Findings,moneyKeepFlags,MONEY_SOURCE_LABEL} from '../server/money-keep.mjs';
import fs from 'node:fs';
import {line} from '../server/line-sets.mjs';

const NOW=Date.parse('2026-12-12T12:00:00Z');
const owner={c1:'owner',c9:'google',c21:[{tool:'Squarespace',usd:'23'},{tool:'Hootsuite',usd:'99'},{tool:'Calendly',usd:''}],c8:['chatgpt_plus','claude_pro'],pay_methods:['card'],renewals:[{tool:'Hootsuite',month:'March'}]};
const m=moneyKeep({answers:owner,pack:'home_services',new_tools:[{product:'Jobber',usd_month:69}],now:NOW});
const text=moneyKeepText(m);
// Paid run 3e81cc9 (20 Dec 2026): deposits, late fees and the MEP are owner-business moves, never a division's.
{const kinds=x=>moneyKeep({answers:x,pack:'manufacturing',now:NOW}).rows?.map(r=>r.kind)||[];const t=x=>moneyKeepText(moneyKeep({answers:x,pack:'manufacturing',now:NOW}));
 assert.doesNotMatch(t({c1:'division'}),/deposit|Manufacturing Extension|late fee/i,'a division gets no owner-business money moves');
 assert.match(t({c1:'owner'}),/Manufacturing Extension Partnership gives low-cost help/,'an owner manufacturer still gets the MEP, as a sentence');
 assert.match(t({c1:'technology',spend:'have_budget'}),/time-boxed pilot/,'an inside buyer with a budget still gets inside-company money moves');
 assert.match(t({c1:'division',spend:'with_approval'}),/Card 1 runs only on tools you already have/,'the pilot line runs (it sat inside a comment)');
 assert.doesNotMatch(moneyKeepText(moneyKeep({answers:{c1:'division',spend:'with_approval'},pack:'manufacturing',new_tools:[{product:'Jobber',usd_month:69}],now:NOW})),/Card 1 runs only on tools you already have/,'never said when the plan buys a tool');}
// Every c21 row is named; the pinned opener leads.
for(const t of ['Squarespace','Hootsuite','Calendly'])assert.ok(text.includes(t),`${t} is named`);
assert.equal(text.split('\n')[0],line('money_opener_pd127'));
assert.deepEqual(c21Findings(text,owner),[],'a render naming every c21 row passes');
// MUTATION TARGET: a c21 row with a value missing by name is refused.
assert.equal(c21Findings(text.replaceAll('Hootsuite','another tool'),owner).length,1,'a c21 row missing by name is refused');
// Figures: only the rows with a stated cost; a cut with no replacement counts its stated monthly cost x 12.
assert.equal(m.page1.total_usd_year,(23+99)*12);
assert.equal(m.page1.money_line,'Money you can stop spending: about 1,464/yr, from your own answers.'.replace('about ','about $'));
assert.equal(m.rows.find(r=>r.tool==='Calendly').figure_usd_year,null,'a blank cost is never a figure');
assert.match(m.rows.find(r=>r.tool==='Hootsuite').what,/at renewal \(March\)/,'an annual tool cancels at its renewal month');
// The net line: A from the plan's new tools, B from c21.
assert.equal(m.page1.net_line,'New monthly spend in this plan: $69. Spend you said you\'d cut: $122. Net: -$53 a month.');
assert.equal(m.page1.new_spend_line,'New monthly spend in this plan: $69','savings never print without the new cost');
// Every cancel or seat line carries the record-keeping guard.
for(const r of m.rows.filter(r=>['cut','seats','ai_plan'].includes(r.kind)))assert.ok(r.lines.some(l=>l.startsWith(line('money_record_keeping_guard'))),`${r.kind} carries the guard`);
// More than one paid AI plan: keep one.
assert.ok(m.rows.some(r=>r.kind==='ai_plan'));
// No figure anywhere: page 1 says where to check, never $0.
const none=moneyKeep({answers:{c1:'solo',c21:[{tool:'Canva',usd:'not sure'}]},now:NOW});
assert.equal(none.page1.money_line,line('money_page1_line_nofigure'));
assert.doesNotMatch(none.page1.money_line,/\$0\b/);
assert.equal(none.page1.net_line,'New monthly spend in this plan: $0. '+line('money_net_line_blank'));
// A switch prints its math only with the buyer's own cost and a dated library list price.
const sw=moneyKeep({answers:{c1:'owner',c21:[{tool:'Microsoft 365',usd:'30'}]},switches:[{tool:'Microsoft 365',alternative:'Google Workspace'}],now:NOW});
const row=sw.rows.find(r=>r.kind==='cut');
assert.equal(row.figure_usd_year,(30-7)*12);assert.match(row.math,/You told us \$30\/mo for Microsoft 365 → Google Workspace \$7\/mo at its listed price \(as of December 2026\) = about \$276\/yr less/);
// A library row older than 180 days prints no figure for the switch.
const stale=moneyKeep({answers:{c1:'owner',c21:[{tool:'Microsoft 365',usd:'30'}]},switches:[{tool:'Microsoft 365',alternative:'Google Workspace'}],now:NOW+400*86400000});
assert.equal(stale.rows.find(r=>r.kind==='cut').figure_usd_year,null,'a stale list price never makes a figure');
// Combined buyers: each lane's figures stay in its own lane (PD127, Part K combined row).
const combined=moneyKeep({answers:{c1:'combined',c21:[{tool:'Slack',usd:'40',lane:'business'},{tool:'Netflix',usd:'15',lane:'personal'}],i_bills:['phone'],i4:'apple_family'},new_tools:[{product:'Claude Team',usd_month:25},{product:'Claude Pro',usd_month:20,lane:'personal'}],now:NOW});
assert.equal(combined.lanes.business.total_usd_year,480);assert.equal(combined.lanes.personal.total_usd_year,180);
assert.equal(combined.lanes.business.A,25);assert.equal(combined.lanes.personal.A,20);
assert.ok(!moneyKeepText(combined,{lane:'business'}).includes('Netflix'),'no personal row in the business lane');
assert.ok(!moneyKeepText(combined,{lane:'business'}).includes('family plan'),'household rows stay personal');
assert.equal(combined.page1.total_usd_year,480,'page 1 of a combined buyer carries the business lane only');
// Individuals: household money, no business rows.
const ind=moneyKeep({answers:{c1:'individual',c21:[{tool:'Hulu',usd:'18'}],i_bills:['car insurance']},now:NOW});
assert.ok(ind.rows.every(r=>r.lane==='personal'));assert.ok(!ind.rows.some(r=>['own_accounts','card_fees','surcharging'].includes(r.kind)));
assert.deepEqual(Object.keys(ind.lanes),['personal']);
// Surcharging is never recommended; its restricted line is suppressed for insurance, rent, trust and health (PD130).
const ins=moneyKeep({answers:{c1:'owner',pay_methods:['card']},pack:'insurance',now:NOW});
assert.ok(!ins.rows.some(r=>r.kind==='surcharging'));
// Card fees only from the buyer's own volume and rate, never an assumed rate.
assert.match(m.rows.find(r=>r.kind==='card_fees').what,/Check your processor statement/);
const fees=moneyKeep({answers:{c1:'owner',pay_methods:['card'],card_volume:'10000',card_rate:'3'},now:NOW});
assert.match(fees.rows.find(r=>r.kind==='card_fees').what,/about \$3,600 a year/);
// A regulated pack names its record duty on every cancel line.
const ria=moneyKeep({answers:{c1:'owner',c21:[{tool:'Redtail',usd:'99'}]},pack:'wealth',now:NOW});
assert.match(ria.rows.find(r=>r.kind==='cut').lines[0],/books and records/);
// Stop or simplify first: a required step is never a stop item (PD131).
const stops=moneyKeep({answers:{c1:'owner'},cards:[{id:'W1',name:'Old report',needed:'not_sure'},{id:'W2',name:'Trust reconciliation',needed:'not_sure',required:true}],now:NOW});
assert.deepEqual(stops.stop_box,['Old report']);assert.equal(stops.card_stops[1].line,'Required: keep.');
// Inside-company buyers with no budget get the zero-budget pilot.
const champ=moneyKeep({answers:{c1:'champion',spend:'no_budget',c9:'microsoft'},now:NOW});
assert.ok(champ.rows.some(r=>/time-boxed pilot/.test(r.what)));assert.ok(!champ.rows.some(r=>r.kind==='own_accounts'));

// MUTATION TARGET: banned money wording is refused; the allowed words pass.
for(const bad of ['With this plan you\'ll save $3,000 a year.','You will save hours.','Results guaranteed.','You qualify for the credit.','The industry-average savings are 20%.','Add a card surcharge of 3%.'])
 assert.ok(moneyFindings(bad).length>=1,`refused: ${bad}`);
assert.deepEqual(moneyFindings(text),[],'the built §8b passes its own bans');
assert.deepEqual(moneyFindings(line('eligibility_line')+' about $276/yr less; stop spending'),[],'"You may qualify", "less", "about" and "stop spending" are allowed');
// A §8b with no rows is flagged before release.
assert.equal(moneyKeepFlags({row_count:0}).length,1);assert.equal(moneyKeepFlags(m).length,0);
// Every row source money-keep can set prints in the buyer's words, never as an answer id like c8 or §8 tools.
{const src=fs.readFileSync(new URL('../server/money-keep.mjs',import.meta.url),'utf8');const used=[...src.matchAll(/from:'([^']+)'/g)].map(m=>m[1]);
 assert.ok(used.length>=20,'reads the row sources');for(const f of new Set(used))assert.ok(MONEY_SOURCE_LABEL[f],`row source ${f} has a plain label`);
 for(const v of Object.values(MONEY_SOURCE_LABEL))assert.ok(!/\bc\d|§|_/.test(v),'a label is plain words: '+v);}
console.log('money-keep-test: ok');

// Template lines true for this buyer (read, 28 Dec 2026): no "list prices dated below" over rows with no price, no "ask your
// accountant" to an accounting firm, no "former staff member" to a business of one that never had one.
{const {openerFor}=await import('../server/money-keep.mjs'),opener='Worked from your answers and list prices dated below.';
 assert.equal(openerFor(opener,[{what:'x',math:null}]),'Worked from your answers.');
 assert.equal(openerFor(opener,[{what:'x',math:'12 x 20'}]),opener);
 const solo={c1:'solo',c9:'google',c21:[]},bare=moneyKeep({answers:solo,pack:'accounting',now:NOW}),priced=bare.rows.some(r=>r.math);
 const t=moneyKeepText(bare);
 assert.equal(/and list prices dated below/.test(t),priced,'the opener promises prices only when a row has one');
 assert.match(t,/share an account, decide whether to separate them/);assert.doesNotMatch(t,/ask your accountant/i);
 assert.match(t,/a designer or agency/);assert.doesNotMatch(t,/former staff member/);
 assert.match(moneyKeepText(moneyKeep({answers:{...solo,domain_login:'former_staff'},pack:'accounting',now:NOW})),/former staff member/,'a former one who holds a login is still named');
 assert.match(moneyKeepText(moneyKeep({answers:{...solo,c1:'owner'},pack:'home_services',now:NOW})),/ask your accountant whether to separate them/,'other packs keep the line');
 const hire=moneyKeepText(moneyKeep({answers:solo,pack:'accounting',hire_card:true,now:NOW}));
 assert.match(hire,/an employment lawyer/);assert.doesNotMatch(hire,/your accountant or employment lawyer/);}
console.log('money-keep: lines true for this buyer');
