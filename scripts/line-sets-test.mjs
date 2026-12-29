// Pinned line sets (design v7 A3, PD2, PD59, PD91, PD108, V25): one source for every pinned line; R5 only for the two
// safety-critical packs whoever asks; health lines only for health practices; danger_911 from a safety flag; the
// expert lens in its one form.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {LINES,LINE_IDS,line,linesFor,A3_SETS,NORMALISER_SETS,PACK_ONLY_SETS,MISSING_WORDING,SUPERSEDED_VARIANTS,expertLens,SPANISH_NATIVE_CHECK,spanishChecked,ES_PAIR,fillAfterHours,r5GoLive,AFTER_HOURS_BRACKETS,pinnedSetsFor} from '../server/line-sets.mjs';
import {PACKS,PACK_IDS,expertRole} from '../server/packs.mjs';

const R5=A3_SETS.r5_safety,HEALTH=A3_SETS.health_privacy;
const has=(r,ids)=>ids.some(id=>r.ids.includes(id));
// 1. R5 prints only for home services and property management, whoever asks: a health (or any other) pack given R5
//    by its own pack row, a c7b box or the normaliser gets no R5 line, and the refusal is reported for the digest.
for(const id of PACK_IDS){
 const p=PACKS[id],forged={...p,line_sets:[...p.line_sets,'r5_safety']};
 const r=linesFor(forged,{c7bSets:['r5_safety'],normaliserSets:['r5_safety']});
 if(p.safety_critical){assert.ok(R5.every(x=>r.ids.includes(x)),`${id}: R5 lines`);assert.deepEqual(r.ids.slice(0,2),['automated_reply_opener','r5_gas_co_line'],`${id}: opener, then the gas line first`);}
 else{assert.equal(has(r,R5),false,`${id}: R5 printed outside the safety-critical packs`);assert.ok(r.refused.some(x=>x.set==='r5_safety'),`${id}: R5 refusal reported`);}
}
assert.deepEqual(PACK_IDS.filter(id=>has(linesFor(PACKS[id]),R5)).sort(),['home_services','property_mgmt']);
assert.ok(!NORMALISER_SETS.includes('r5_safety')&&PACK_ONLY_SETS.includes('r5_safety'));
// 2. Health lines only for health practices; a HIPAA tick elsewhere adds only the BAA and minimum-necessary lines (PD91).
for(const id of PACK_IDS.filter(id=>id!=='health_practice')){
 const p=PACKS[id],r=linesFor({...p,line_sets:[...p.line_sets,'health_privacy']},{c7bSets:['health_privacy'],normaliserSets:['health_privacy']});
 assert.equal(has(r,HEALTH),false,`${id}: health lines printed outside health`);
 const t=linesFor(p,{hipaaTick:true});assert.deepEqual(t.ids.filter(x=>x.startsWith('health_')||x==='patient_line'),['health_privacy_baa','health_privacy_reminders'],`${id}: HIPAA tick`);
}
{const h=linesFor(PACKS.health_practice);assert.ok(HEALTH.filter(x=>x!=='health_emergency_en').every(x=>h.ids.includes(x)));
 assert.equal(h.ids[0],'health_emergency_en','the health emergency line opens with the automated-reply words, so it replaces the separate opener');
 assert.match(line('health_emergency_en'),new RegExp('^'+line('automated_reply_opener').replace('.','\\.')));
 const v=linesFor(PACKS.health_practice,{sub:'veterinary'});
 assert.ok(v.ids.includes('health_emergency_vet_en')&&!v.ids.includes('health_emergency_en'));
 assert.equal(v.ids.some(x=>['health_privacy_baa','patient_line','health_privacy_consumer_ai'].includes(x)),false,'veterinary records are not PHI: no HIPAA lines');
 const b=linesFor(PACKS.health_practice,{sub:'behavioural',spanish:true,nativeCheck:{native_check_date:'2026-12-10',checked_by:'native speaker (TEST fixture)'}});
 assert.deepEqual(b.ids.slice(0,4),['health_emergency_en','health_emergency_es','health_emergency_behavioural_add_en','health_emergency_behavioural_add_es']);}
// 3. A safety flag outside the R5 packs adds danger_911, never R5; an R5 pack keeps R5 and gets no danger_911.
{const o=linesFor(PACKS.other,{safetyFlag:true});assert.ok(A3_SETS.danger_911.every(x=>o.ids.includes(x))&&!has(o,R5));
 assert.equal(has(linesFor(PACKS.home_services,{safetyFlag:true}),A3_SETS.danger_911),false);
 assert.equal(has(linesFor(PACKS.other),A3_SETS.danger_911),false);}
// 4. The normaliser switches A3 sets on (never off), unknown ids are refused not thrown, and code-only sets stay code's.
{const r=linesFor(PACKS.other,{normaliserSets:['environmental','auto_renewal','not_a_set','danger_911',42]});
 assert.ok(['environmental_readings_log','environmental_spill_report','auto_renewal_line'].every(x=>r.ids.includes(x)));
 assert.deepEqual(r.refused.map(x=>x.set),['not_a_set','danger_911']);
 assert.ok(linesFor(PACKS.freight,{normaliserSets:[]}).ids.includes('freight_carrier_approval'),'normaliser never switches a pack line off');}
// 5. Every business lane opens with the automated-reply line; the household lane has no auto-reply and no business set.
for(const id of PACK_IDS.filter(id=>id!=='health_practice'&&id!=='household'))assert.equal(linesFor(PACKS[id]).ids[0],'automated_reply_opener',id);
{const h=linesFor(PACKS.household);assert.ok(!h.ids.includes('automated_reply_opener')&&h.ids.includes('notice_6_household')&&h.ids.includes('childrens_rule'));}
// 6. Packs name line ids, never words; every id a pack or set names exists; superseded and missing wording never prints.
for(const id of PACK_IDS)for(const sub of [null,...PACKS[id].subs])linesFor(PACKS[id],{sub});
for(const id of [...MISSING_WORDING,...Object.keys(SUPERSEDED_VARIANTS)]){assert.ok(!LINE_IDS.includes(id),id);assert.throws(()=>line(id),/UNKNOWN_LINE/);}
for(const t of Object.values(SUPERSEDED_VARIANTS))assert.ok(LINE_IDS.includes(t));
// 7. The safety words, pinned word for word (counsel panel, 11 Dec 2026).
assert.equal(line('r5_gas_co_line'),'If you smell gas or your carbon monoxide alarm is sounding, leave the building now and call 911 or your gas company from outside. Do not wait for a reply to this message.');
assert.equal(line('r5_urgent_line'),'If this is urgent, like no heat with someone at risk, call us now at [your after-hours number]. If anyone is in danger, call 911.');
assert.equal(line('automated_reply_opener'),'This is an automated reply.');
// 7b. The Spanish R5 lines (p1b, counsel 12 Dec 2026): off until a native-speaker check is logged with a date; then
//     each prints right after its English line, only with the Spanish chip, never alone.
{const R5_ES=['r5_gas_co_line_es','r5_urgent_line_es','automated_reply_opener_es'];
 const HEALTH_ES=['health_emergency_es','health_emergency_behavioural_add_es','health_emergency_pharmacy_add_es','health_emergency_vet_es'];
 assert.equal(SPANISH_NATIVE_CHECK.native_check_date,'','the native-speaker check is not logged yet, so the flag ships off');
 assert.deepEqual([...SPANISH_NATIVE_CHECK.lines].sort(),[...R5_ES,...HEALTH_ES].sort());
 // Every Spanish line in the registry waits for the check: none can print on the Spanish chip alone.
 assert.deepEqual(LINE_IDS.filter(x=>x.endsWith('_es')).filter(x=>!SPANISH_NATIVE_CHECK.lines.includes(x)),[],'a Spanish line outside the native-check flag');
 // 7b-health. The health emergency line and its Spanish sub-lines stay hidden on every health sub until the check is
 // logged, and the Spanish pick gets the translator go-live line instead; once checked, each follows its English line.
 for(const sub of [null,'behavioural','pharmacy','veterinary']){
  const NOWH=Date.parse('2026-12-12T12:00:00Z');
  const off=linesFor(PACKS.health_practice,{sub,spanish:true,clinicalOnCall:true,now:NOWH});
  assert.deepEqual(off.ids.filter(x=>x.endsWith('_es')),[],`health ${sub}: a Spanish line printed before the native check`);
  assert.ok(off.ids.includes('emergency_line_translator_go_live'),`health ${sub}: Spanish picked, check pending: the translator go-live line`);
  const on=linesFor(PACKS.health_practice,{sub,spanish:true,now:NOWH,nativeCheck:{native_check_date:'2026-12-10',checked_by:'native speaker (TEST fixture)'}});
  const en=sub==='veterinary'?'health_emergency_vet_en':'health_emergency_en';
  assert.equal(on.ids[on.ids.indexOf(en)+1],en.replace(/_en$/,'_es'),`health ${sub}: checked Spanish follows its English line`);
  assert.ok(!on.ids.includes('emergency_line_translator_go_live'));
  const future=linesFor(PACKS.health_practice,{sub,spanish:true,now:NOWH,nativeCheck:{native_check_date:'2026-12-13',checked_by:'native speaker (TEST fixture)'}});
  assert.deepEqual(future.ids.filter(x=>x.endsWith('_es')),[],`health ${sub}: a check dated tomorrow is not a check yet`);
 }
 const NOW=Date.parse('2026-12-12T12:00:00Z'),done={native_check_date:'2026-12-10',checked_by:'native speaker (TEST fixture)',lines:SPANISH_NATIVE_CHECK.lines};
 assert.equal(spanishChecked(NOW),false);
 for(const c of [{...done,native_check_date:''},{...done,checked_by:''},{...done,native_check_date:'2026-12-13'},{...done,native_check_date:'soon'},null])
  assert.equal(spanishChecked(NOW,c),false,'flag on without a dated, signed check: '+JSON.stringify(c));
 assert.equal(spanishChecked(NOW,done),true);
 for(const id of ['home_services','property_mgmt']){
  const off=linesFor(PACKS[id],{spanish:true,now:NOW});
  assert.equal(off.ids.some(x=>R5_ES.includes(x)),false,`${id}: a Spanish R5 line printed before the native check`);
  assert.ok(off.ids.includes('emergency_line_translator_go_live'),`${id}: Spanish picked, check pending: the translator go-live line`);
  assert.ok(['r5_gas_co_line','r5_urgent_line','r5_template_note'].every(x=>off.ids.includes(x)),`${id}: English ships either way`);
  const on=linesFor(PACKS[id],{spanish:true,now:NOW,nativeCheck:done});
  for(const [en,es] of Object.entries(ES_PAIR))assert.equal(on.ids[on.ids.indexOf(en)+1],es,`${id}: ${es} right after ${en}`);
  assert.ok(!on.ids.includes('emergency_line_translator_go_live'));
  const noChip=linesFor({...PACKS[id],lines:[...(PACKS[id].lines||[]),'r5_gas_co_line_es']},{now:NOW,nativeCheck:done});
  assert.equal(noChip.ids.some(x=>x.endsWith('_es')),false,`${id}: Spanish printed without the Spanish chip`);
 }
 // A pack naming a Spanish line whose English line is not printed never gets the Spanish alone.
 {const r=linesFor({...PACKS.other,lines:['r5_urgent_line_es']},{spanish:true,now:NOW,nativeCheck:done});assert.equal(r.ids.includes('r5_urgent_line_es'),false);}
 // The health emergency line already opens with the automated-reply words: no separate opener in either language.
 {const h=linesFor(PACKS.health_practice,{spanish:true,now:NOW,nativeCheck:done});assert.ok(!h.ids.includes('automated_reply_opener')&&!h.ids.includes('automated_reply_opener_es'));}
 // Safety words pinned word for word (p1b copy expert, counsel panel 12 Dec 2026).
 assert.equal(line('r5_gas_co_line_es'),'Si huele a gas o su alarma de monóxido de carbono está sonando, salga del edificio ahora mismo y llame al 911 o a su compañía de gas desde afuera. No espere una respuesta a este mensaje.');
 assert.equal(line('r5_urgent_line_es'),'Si es urgente, por ejemplo, si no hay calefacción y alguien está en riesgo, llámenos ahora al [su número fuera de horario]. Si alguien está en peligro, llame al 911.');
 assert.equal(line('automated_reply_opener_es'),'Esta es una respuesta automática.');
 assert.ok(A3_SETS.r5_safety.includes('r5_template_note'));
 assert.match(line('r5_template_note'),/English first with the Spanish right after it, never Spanish alone/);
}
// 7c. Go-live (V13): one after-hours field fills the English and the Spanish bracket; any unfilled bracket fails.
{const en=line('r5_urgent_line'),es=line('r5_urgent_line_es');
 assert.ok(AFTER_HOURS_BRACKETS.every(b=>en.includes(b)||es.includes(b)),'each bracket is in its line');
 assert.equal(r5GoLive([en,es]).ok,false);
 const num='(901) 555-0142';
 assert.equal(r5GoLive([fillAfterHours(en,num),es]).ok,false,'an unfilled Spanish bracket fails go-live');
 assert.deepEqual(r5GoLive([fillAfterHours(en,num),es]).issues,[line('r5_urgent_go_live')]);
 const both=[en,es].map(t=>fillAfterHours(t,num));
 assert.equal(r5GoLive(both).ok,true);assert.ok(both.every(t=>t.includes(num)),'one field fills both languages');
 for(const bad of ['','555','[your after-hours number]'])assert.equal(r5GoLive([en,es].map(t=>fillAfterHours(t,bad))).ok,false,'not a phone number: '+bad);
}
// 7d. The quote-only line (p1b copy, counsel 12 Dec 2026): no figure in either form.
for(const id of ['vendor_quote_only','vendor_quote_only_short','vendor_quote_only_total'])assert.doesNotMatch(line(id),/\$|USD|\d/,id);
// 8. The expert lens (PD2, PD108): one form, process only for licensed roles, never an authorship or years claim.
assert.equal(expertLens('HVAC dispatcher'),"EXPERT LENS: a veteran HVAC dispatcher");
assert.equal(expertLens('PI pre-litigation attorney',true),"EXPERT LENS: a veteran PI pre-litigation attorney (process only)");
for(const id of PACK_IDS)for(const kind of Object.keys(PACKS[id].expert_table)){const r=expertRole(id,kind);const l=expertLens(r.role,r.process_only);
 assert.doesNotMatch(l,/designed by|our expert|reviewed by a|\bcertified\b|\blicensed\b|from the expert's experience|\d+\s*years?/i,l);
 assert.match(l,/^EXPERT LENS: a veteran .+?( \(process only\))?$/,l);assert.doesNotMatch(l,/\blens\b.*\blens\b|'s lens|s' lens/i,'item 18: the word lens is printed once, in the label: '+l);}
assert.throws(()=>expertLens(''),TypeError);
// 9a. Word for word (V25, counsel): the lines whose copies used to live in pages, the agreement and tests are pinned
//     here by SHA-256, so every surface reads one text and no legal line changes by a single word unnoticed.
{const PINNED_SHA256={ai_consent_providers:'e2429103df6d17cc',ai_provider_retention_pd145:'6b8abca67a6fe75d',approach_planning_deliverable:'e79cd819db06f1e1',approval_definition:'197fb4d7054c3977',assessment_clause:'6c14bd568e5b5430',champion_pre_intake_line:'c9a5ae9c0c8c4bb9',checkout_windows_line:'33cab4805a1a1d6b',email_assessment_welcome:'b3e3f3d2365446f3',email_drip_521:'78ad917ecbc71aa6',email_in_review_subject:'594aefac47731859',health_admin_only_line:'d869582175180e8d',indemnity_household_limit:'dfed29269bb1181b',indemnity_my_company:'6995050d71902a26',indemnity_myself:'734b908fef6fd082',indemnity_spry_fault_carveout:'3b1ff860de11ec82',licence_client_delivery_sentence:'b4c907d4a2d22bd3',licence_pd13:'b8236b3151abd078',no_reliance_clause:'a4b30fd9fe7f4dff',own_business_use_phrase:'1bf51869d42a6598',parent_line:'9de8c45dcce6d037',pd150_it_doc_already_allowed:'32c6d6a17a29babe',pe_fund_payer_clause:'b179c44868080339',revision_14_day_remedy:'0a4fe44a0f87a4ee',revision_sentence_pd67:'e9444b5759f72aeb',setup_headline:'71747fd9ab6b6420',setup_inside_company_line:'b61345c482dd6cac',setup_support_line:'f4c9d24ee5220b14',terms_planning_deliverable:'0f14c0e351cc70d7'};
 for(const [id,sha] of Object.entries(PINNED_SHA256))assert.equal(createHash('sha256').update(line(id)).digest('hex').slice(0,16),sha,`${id}: pinned wording changed`);}
// 9. One source: no two lines share words, and a line's words appear in no other source file. Code reads line(id);
//    browser assets and root pages hold <!--@line:id--> markers the build fills (scripts/line-markers-test.mjs). The
//    only files still holding the words are frozen as published, pinned whole by SHA-256: a changed byte fails here,
//    and so does a new copy anywhere else.
{const texts=LINES.map(l=>l.text);assert.equal(new Set(texts).size,texts.length,'a pinned line is defined twice in line-sets.mjs');
 const ROOT=path.join(path.dirname(new URL(import.meta.url).pathname),'..'),files=[];
 const walk=d=>{for(const f of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,f.name);if(f.isDirectory()){if(!['node_modules','.git'].includes(f.name))walk(p);}else if(/\.(mjs|js|json|html|md|sql|txt|toml)$/.test(f.name))files.push(path.relative(ROOT,p));}};
 for(const d of ['server','functions','assets','site','data','scripts','supabase','docs','templates','scheduler','google-apps-script'])if(fs.existsSync(path.join(ROOT,d)))walk(path.join(ROOT,d));
 for(const f of fs.readdirSync(ROOT))if(/\.html$/.test(f))files.push(f);
 const SELF=new Set(['server/line-sets.mjs','scripts/line-sets-test.mjs']);
 // Frozen word for word: the applied email migration (live rows came from it) and every replaced policy version, kept
 // exactly as published for buyers who accepted it (policy archive). Never edited; a new version is a new file.
 const FROZEN_SHA256={
  'supabase/email-claims-v7.sql':'46d38e6ddc1c1bfc6412bbc4e5f55007f49126b60106d3805513b3e613e98dcb',
  'refund-policy-2026-12-01-v2.html':'967c1bf5166ac58c4c25fd0d1fcbe8ecd67b98f817094179a89fac82e948a961',
  'refund-policy-2026-12-06-v3.html':'eb4aae7b88898ccb11f5eea246c943a242e905078b25ac46a21e70989afbda29',
  'refund-policy-2026-12-06-v4.html':'5a38976ec9dbd980ea5fda2645fcc1770aefd8ba4898e5bdc43d4985c6b9d5fd',
  'refund-policy-2026-12-07-v5.html':'35a56fd56b105b154861bc1307a892273d132c5b55eb9b7309549d2d9edf9dfe',
  'refund-policy-2026-12-12-v6.html':'99a269036e092445fd9f463cfed84862189e188b78d6dcffbbc8bd14bf597520',
  'refund-policy-2026-12-12-v7.html':'9889212fd89ba80b1e28874097ef2e3667c7f26fa234b14e1efb99c0f9d420ac',
  'refund-policy-2026-12-12-v8.html':'3d6fa6130d57e157dc703e114c277f08e2ed8d4e80835b06948f79822be52127',
  'terms-2026-12-07-v2.html':'3ca06d8348233bf99d6edc72b80f421345dc2c92e7c8bec058f4cc874619c1ab',
  'terms-2026-12-12-v3.html':'4613db3a185769d285e17fbf07b8e008e871b1f2c88f790561dc0f3654aeb606',
 };
 for(const [f,sha] of Object.entries(FROZEN_SHA256))assert.equal(createHash('sha256').update(fs.readFileSync(path.join(ROOT,f))).digest('hex'),sha,`${f} is frozen as published and was changed`);
 const found={};
 for(const f of files){if(SELF.has(f))continue;const t=fs.readFileSync(path.join(ROOT,f),'utf8');for(const l of LINES)if(l.text.length>=24&&t.includes(l.text))(found[f]??=[]).push(l.id);}
 for(const [f,ids] of Object.entries(found))if(!FROZEN_SHA256[f])assert.deepEqual(ids,[],`pinned words copied outside server/line-sets.mjs in ${f}: read line(id), or a build marker`);
}
// Owner run 20 Dec 2026: linesFor had no caller, so no Blueprint printed its pack's sets (the gas/CO line among them).
// A line speaks in the buyer's own trade: a bookkeeper never reads a contractor's WIP and surety or a landlord's tenant.
{const books=linesFor(PACKS.accounting,{normaliserSets:['financial_schedule','review_requests']}),said=books.ids.map(line).join(' ');
 assert.doesNotMatch(said,/WIP|surety|cost to complete|your PM|patient|tenant/);
 assert.ok(books.ids.includes('schedule_line')&&books.ids.includes('review_universal_line_plain'));
 const groups=pinnedSetsFor(PACKS.accounting,{normaliserSets:['financial_schedule','review_requests']});
 assert.deepEqual(groups.find(g=>g.set==='financial_schedule').lines,[line('schedule_line')],'the variant keeps its own heading');
 assert.deepEqual(groups.find(g=>g.set==='review_requests').lines,[line('review_universal_line_plain')]);
 for(const p of [PACKS.construction,PACKS.home_services])assert.ok(linesFor(p,{normaliserSets:['financial_schedule']}).ids.includes('wip_line'),`${p.id} keeps the WIP line`);
 for(const p of [PACKS.health_practice,PACKS.property_mgmt])assert.ok(linesFor(p,{normaliserSets:['review_requests']}).ids.includes('review_universal_line'),`${p.id} keeps patient and tenant`);
 assert.ok(linesFor(PACKS.other,{hipaaTick:true,normaliserSets:['review_requests']}).ids.includes('review_universal_line'),'a HIPAA tick keeps patient');}
// The Workbook now prints them (blueprint-html.mjs pinnedWords) and the digest expects exactly what it prints.
{
 const {pinnedWords,WORDS_TITLE}=await import('../server/blueprint-html.mjs');
 const {legalLines}=await import('../server/render-records.mjs');
 const hs={v2:{c1:'business',c1b:'home_services'}};
 const html=pinnedWords(hs,'');
 for(const id of ['r5_gas_co_line','texting_line','review_universal_line_plain','financing_line','money_owed_reminders'])assert.ok(html.includes(line(id).replace(/'/g,'&#39;').replace(/"/g,'&quot;')),`home services Workbook misses ${id}`);
 assert.ok(html.includes(WORDS_TITLE));
 const plain=html.replace(/<[^>]+>/g,' ').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&amp;/g,'&');
 const ll=legalLines(plain,hs,null);for(const s of ll.expected.slice(1))assert.ok(ll.fired[s]>0,`${s} expected and not printed`);
 assert.equal(pinnedWords(hs,plain),'','a line already printed is not printed twice');
 for(const id of PACK_IDS)if(id!=='household')assert.ok(pinnedWords({v2:{c1:'business',c1b:id}},'').length>0,`${id} prints no pinned lines`);
}
// Item 21 (batch B): every line of the auto-renewal, financing and licence-number sets that the Workbook's "Words to keep in your messages" prints is a full sentence counsel signs,
// never a lowercase fragment or a bare [placeholder] standing alone.
for(const set of ['auto_renewal','financing','licence_number'])for(const id of A3_SETS[set]){const t=line(id);
 assert.match(t,/^[A-Z\u00C0-\u024F]/,`${set}/${id} starts with a capital: ${t}`);assert.match(t,/[.!?]$/,`${set}/${id} ends as a sentence: ${t}`);
 assert.doesNotMatch(t,/^\[[^\]]*\]\.?$/,`${set}/${id} is a bare placeholder: ${t}`);}
for(const id of ['auto_renewal_line','licence_number_placeholder','financing_placeholder','brokerage_licence_placeholder'])assert.ok(line(id).split(/\s+/).length>=6,`${id} is a full line: ${line(id)}`);
// Every pinned line is read by a customer as written (HVAC owner paid run, 20 Dec 2026: "comes from the settings library",
// "lost phone:" and design codes reached the page). No design reference (PD numbers, answer codes in backticks, design
// section marks like §12 B, "case d") ever prints, and a line starts with a capital unless it is one of the fragments
// below, which code always places inside a longer sentence or a table cell.
{const FRAGMENTS=new Set(["expert_lens_template","capacity_growth_line","it_mode_needs_ok","dash_shortcut_never_share","dash_stale_value","restricted_platform_line","restricted_texting_line","restricted_age_line","cannabis_vendor_terms","trade_title_company","trade_title_division","trade_title_combined","trade_tag","pd150_it_doc_vendor_confirm","company_policy_relax_cell","individual_c7a_hint","indemnity_spry_fault_carveout","own_business_use_phrase","assessment_clause","call_window","terms_planning_deliverable","approach_planning_deliverable","g2_ai_disclosure","vendor_quote_only_total"]);
 for(const l of LINES){
  assert.ok(!/\bPD\d+\b|`(?:c\d+[a-z]?|[a-z]+_[a-z_]+)`|§\s?\d{1,2}(?:\s?[A-Z])?(?![\d.])|\bcase [a-d]\b|settings library|Regime obligations/.test(l.text),`${l.id} prints a design reference: ${l.text.slice(0,90)}`);
  if(!FRAGMENTS.has(l.id))assert.ok(/^[^a-z]/.test(l.text),`${l.id} starts lowercase but is not a listed fragment: ${l.text.slice(0,60)}`);}
 for(const id of FRAGMENTS)assert.ok(LINES.some(l=>l.id===id),'fragment list names a real line: '+id);}
// A state's own example prints only for a buyer in that state, or one whose state we do not know (paid run 11: a
// Tennessee company read California's deposit cap). The row in the keep-or-switch table and the pinned words both follow it.
{
 const {pinnedWords}=await import('../server/blueprint-html.mjs');
 const {moneyKeep}=await import('../server/money-keep.mjs');
 const {legalLines}=await import('../server/render-records.mjs');
 const where=(c3_region,c3_country='US')=>({c3_region,c3_country});
 const pinned=at=>pinnedWords({v2:{c1:'business',c1b:'home_services',...at}},'').replace(/<[^>]+>/g,' ');
 const row=at=>moneyKeep({answers:{c1:'business',c1b:'home_services',c6:['deposits'],...at},pack:'home_services',now:Date.parse('2026-12-29')}).rows.find(r=>r.kind==='deposits').lines.join(' ');
 for(const [name,at,ca,fl] of [['Tennessee',where('TN'),false,false],['Florida',where('FL'),false,true],['California',where('CA'),true,true],['not said',{},true,true],['outside the US',where('Ontario','CA'),false,false]]){
  assert.equal(pinned(at).includes('for example California and Florida'),ca||fl,`${name}: the collections example`);
  assert.equal(pinned(at).includes('California: 10% of the price'),ca,`${name}: the deposit cap example`);
  assert.equal(row(at).includes('California'),ca,`${name}: the deposits row`);
  assert.ok(row(at).includes('Some states cap deposits on home-improvement work')&&row(at).includes("Check your state's contractor rules"),`${name}: the rule itself stays`);
  // The delivery check expects exactly the words this buyer's Workbook prints.
  const answers={v2:{c1:'business',c1b:'home_services',...at}},printed=pinnedWords(answers,'').replace(/<[^>]+>/g,' ').replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&amp;/g,'&');
  const ll=legalLines(printed,answers,null);for(const want of ll.expected.slice(1))assert.ok(ll.fired[want]>0,`${name}: ${want} expected and not printed`);
 }
}
console.log(`Line sets: ${LINES.length} pinned lines from one source; R5 only for ${PACK_IDS.filter(id=>PACKS[id].safety_critical).join(' and ')}; health lines only for health practices; no copy outside it except the SHA-256-frozen archive.`);
