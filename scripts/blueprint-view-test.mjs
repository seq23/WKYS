import assert from 'node:assert/strict';
// The released Blueprint is laid out from the stored canonical text, display only. Built from the SAME server
// renderers that write the published text (structure + financial model + research appendix), so a change in the
// canonical shape fails here instead of silently falling back on a customer's screen.
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel} from '../server/assessment-financial.mjs';
import {researchAppendix} from '../server/assessment-research.mjs';

// Minimal DOM: enough for createElement/append/textContent/className/id/href/setAttribute.
class Node_{constructor(tag){this.tag=tag;this.childNodes=[];this.className='';this.attrs={};this._text=null;}
 append(...xs){for(const x of xs)this.childNodes.push(typeof x==='string'?new Text_(x):x);}
 setAttribute(k,v){this.attrs[k]=String(v);}
 set textContent(v){this._text=String(v);this.childNodes=[];}
 get textContent(){return this._text??this.childNodes.map(c=>c.textContent).join('');}
 all(pred,out=[]){if(pred(this))out.push(this);for(const c of this.childNodes)if(c instanceof Node_)c.all(pred,out);return out;}}
class Text_{constructor(t){this.textContent=t;}}
globalThis.document={createElement:t=>new Node_(t),createTextNode:t=>new Text_(t)};
const {parseBlueprint,renderBlueprint,splitApproach,fieldLabel}=await import('../assets/blueprint-view.js');

const ready={...answersFixture,finance_total_hours_week:'100',finance_eligible_hours_week:'40',finance_hourly_value_usd:'50',finance_avoidable_cash_month_usd:'2000',finance_setup_usd:'10000',finance_recurring_usd:'500'};
const doc=structureFixture(ready);
// Version 2 Blueprints state the four approaches in one field (server/blueprint-founder.mjs checks 'BUY:' and 'HYBRID:').
for(const r of doc.sections['Implementation options'])r.approach='BUY: No product evaluated; CONFIGURE: Filter view in existing Sheets; BUILD: A scheduled script; HYBRID: Configure now, script after the 90-day gate. RECOMMENDED: CONFIGURE';
const evidence=[{id:'E1',product:'Example Sheets add-on',source_url:'https://example.com/pricing',checked_at:'2026-12-01T00:00:00Z',evidence_hash:'a'.repeat(64),price_lines:['$12 per user per month','Example Sheets add-on Pro seat: USD 14 per user per month'],capability_lines:['Creates Gmail drafts']}];
const variants={
 ready:attachFinancialModel(renderStructure(doc),ready,{draft:true}),
 missing:attachFinancialModel(renderStructure(structureFixture()),answersFixture,{draft:true}),
 scoped:attachFinancialModel(renderStructure(structureFixture({...answersFixture,automation_scope:'business'})),{...answersFixture,automation_scope:'business'},{draft:true}),
 research:attachFinancialModel(renderStructure(doc),ready,{draft:true})+researchAppendix(evidence),
};
for(const [name,text] of Object.entries(variants)){
 const before=text;
 const parsed=parseBlueprint(text);
 assert.ok(parsed,name+': canonical Blueprint text must parse (else the customer sees the raw text)');
 const headings=text.split('\n').filter((l,i,a)=>/^1\. .+ record$/.test(a[i+1]||'')).map(l=>l.trim());
 for(const h of headings)assert.ok(parsed.sections.some(s=>s.heading===h),name+': section kept: '+h);
 const view=renderBlueprint(text);assert.ok(view,name+': rendered');
 const shown=view.textContent;
 // No raw machine keys reach the reader.
 for(const raw of ['workflow id:','approach: BUY','BUY:','HYBRID:',' record\n','--- SPRY FINANCIAL MODEL','--- END SPRY','Intake evidence (','spry-financial-v','spry-scope-economics-v','SHA-256'])assert.ok(!shown.includes(raw),name+': raw text shown: '+raw);
 assert.ok(!/\b\d+\. [A-Z][a-z].+ record\b/.test(shown),name+': record counters shown');
 // Every field VALUE still reaches the reader (display only: nothing is dropped except ids and blank "None.").
 for(const s of parsed.sections)for(const r of s.records)for(const f of r.fields){
  if(f.key==='approach'&&splitApproach(f.value)){for(const o of splitApproach(f.value))assert.ok(shown.includes(o.text),name+': option text missing');continue;}
  const v=f.key==='workflow id'?'Workflow '+f.value.replace(/^W/,''):f.key==='priority'?'Priority '+f.value:f.value;
  assert.ok(shown.includes(v),name+': value missing for '+s.heading+' / '+f.key);
 }
 assert.ok(view.all(n=>n.tag==='h4').length===parsed.sections.length,name+': one heading per section');
 assert.equal(text,before,name+': display changed the stored text');
}
// Sources (5 Dec 2026): evidence IDs never reach the reader; sources are numbered 1..N in first-citation order, the
// citations use the same numbers, and the appendix says vendor, link, date checked, price seen and what it was used for.
{const d=structureFixture(ready);d.sections['Cost assumptions'][0].setup_cost='E2: $40 one-time setup';d.sections['Technology alternatives'][0].verification='E1: Creates Gmail drafts';d.sections['Technology alternatives'][0].tradeoff='Cheaper than the form seat priced in E2 and the add-on (E1, E2)';
 const ev=[{...evidence[0],price_lines:[]},{id:'E2',product:'Example Forms tool',source_url:'https://forms.example.com/pricing',checked_at:'2026-12-02T00:00:00Z',evidence_hash:'b'.repeat(64),price_lines:['$40 one-time setup'],capability_lines:[]}];
 const text=attachFinancialModel(renderStructure(d),ready,{draft:true})+researchAppendix(ev,d.sections),before=text;
 const shown=renderBlueprint(text).textContent;
 assert.ok(!/\bE\d+\b/.test(shown),'an evidence ID is shown: '+(shown.match(/.{0,40}\bE\d+\b.{0,40}/)||[''])[0]);
 for(const w of [/cached public vendor/i,/capability fragments/i,/research evidence/i,/pricing fragments/i])assert.ok(!w.test(shown),'internal wording shown: '+w);
 assert.ok(shown.includes('Sources we checked')&&shown.indexOf('1. Example Forms tool')>=0&&shown.indexOf('2. Example Sheets add-on')>shown.indexOf('1. Example Forms tool'),'sources numbered in first-citation order');
 assert.ok(shown.includes('$40 one-time setup (Example Forms tool public page, source 1)')&&shown.includes('Example Sheets add-on lists “Creates Gmail drafts” on its public page (source 2).'),'citations use the source numbers');
 assert.ok(shown.includes('Cheaper than the form seat priced in source 1 and the add-on (sources 1 and 2)'),'an ID inside a sentence reads as its source number in the web view (10 Dec 2026)');
 assert.ok(shown.includes('December 1, 2026')&&!/Not listed/i.test(shown)&&shown.split('Price on the page').length===2,'date checked in words; only the page that showed a price has a price row (never "Not listed")');
 assert.equal(text,before,'display changed the stored text');
 // Item 22 (batch B): a source the appendix holds but nothing in the text cites is not listed ("not cited in the text" never prints);
 // one the text only names inside a sentence stays, labelled by where it is named.
 {const ev3=[...ev,{id:'E3',product:'Example Ledger app',source_url:'https://ledger.example.com/pricing',checked_at:'2026-12-02T00:00:00Z',evidence_hash:'c'.repeat(64),price_lines:['$12 a month'],capability_lines:[]}];
  const withHidden=researchAppendix(ev3,{...d.sections,internal:[{note:'E3'}]});
  const t3=attachFinancialModel(renderStructure(d),ready,{draft:true})+withHidden,s3=renderBlueprint(t3).textContent;
  assert.ok(s3.includes('Example Forms tool')&&!s3.includes('Example Ledger app'),'an uncited source is not listed');
  assert.ok(!/not cited in the text/i.test(s3)&&!/Checked for this Blueprint/i.test(s3),'the old "not cited" row never prints');
  const d2=structureFixture(ready);d2.sections['Cost assumptions'][0].setup_cost='E2: $40 one-time setup';d2.sections['Technology alternatives'][0].tradeoff='Seat priced in E3 by the vendor';
  const ev3b=ev3.map(e=>e);const t4=attachFinancialModel(renderStructure(d2),ready,{draft:true})+researchAppendix(ev3b,d2.sections),s4=renderBlueprint(t4).textContent;
  assert.ok(s4.includes('Example Ledger app')&&/Named in the text \(Technology alternatives\)/.test(s4)&&!/\bE3\b/.test(s4),'a source the text names in a sentence stays, and says where');}
 const none=renderBlueprint(attachFinancialModel(renderStructure(doc),ready,{draft:true})+researchAppendix(evidence)).textContent;
 assert.ok(none.includes('We found no public vendor page to cite')&&!/No matching fresh, integrity-checked/.test(none),'no sources: one plain sentence');}
// Implementation options show the four approaches as labelled options.
const opts=renderBlueprint(variants.ready).all(n=>n.className==='bp-option-label').map(n=>n.textContent);
assert.ok(['Buy','Configure','Build','Hybrid'].every(l=>opts.includes(l)),'approach split into Buy / Configure / Build / Hybrid');
assert.deepEqual(splitApproach('BUY: a; CONFIGURE: b; BUILD: c; HYBRID: d').map(o=>o.label+'='+o.text),['Buy=a','Configure=b','Build=c','Hybrid=d']);
assert.equal(splitApproach('Use the BUY: option later'),null,'only the canonical shape is split');
// The writer's closing RECOMMENDED label marks one option and is not shown as part of the Hybrid text.
{const s=splitApproach('BUY: Not needed; no tool was evaluated. CONFIGURE: Filter view in the existing sheet. BUILD: A script, only if allowed. HYBRID: A filter view plus a manual checklist. RECOMMENDED: CONFIGURE');
 assert.deepEqual(s.map(o=>o.label+'='+o.recommended+'='+o.text),['Buy=false=Not needed; no tool was evaluated','Configure=true=Filter view in the existing sheet','Build=false=A script, only if allowed','Hybrid=false=A filter view plus a manual checklist']);
 const tags=renderBlueprint(variants.ready).all(n=>n.className==='bp-option-tag');assert.ok(tags.length>0&&tags.every(n=>n.textContent==='Recommended'),'recommended option is marked');}
assert.equal(fieldLabel('failure path'),'If it fails');assert.equal(fieldLabel('data flow'),'Data flow');
// Financial: a ready model (wording 4, frozen v7 design) shows costs and capacity and no scenario cases or payback;
// a missing model lists the inputs.
const fin=renderBlueprint(variants.ready).all(n=>n.className==='bp-scenario').map(n=>n.textContent);
assert.equal(fin.length,0,'no scenario headings: '+fin.join('|'));
{const all=renderBlueprint(variants.ready).all(()=>true).map(n=>n.textContent||'').join(' ');assert.match(all,/Costs and capacity/,'the costs-and-capacity line is shown');assert.doesNotMatch(all,/payback|\bROI\b/i,'no payback or ROI in the view');}
assert.ok(renderBlueprint(variants.missing).all(n=>n.className==='bp-list').length>=1,'missing inputs listed');
// Unknown shape: no guessing, the caller shows the plain stored text.
for(const odd of ['','Just a paragraph of text.','Executive summary\n1. Executive summary record\noutcome: x\nsome stray line',
 'Executive summary\n2. Other heading record\noutcome: x','Financial scenarios\n--- SPRY FINANCIAL MODEL v1 ---\nMethod: x'])assert.equal(parseBlueprint(odd),null,'unknown shape refused: '+JSON.stringify(odd.slice(0,30)));
assert.equal(renderBlueprint('Just text'),null);
console.log('BLUEPRINT_VIEW_PASS '+Object.keys(variants).length+' canonical variants');
// Read of the paid TEST batch on e064df1: "Setup cost: Unknown" next to the buyer's own budget. Display only.
{const t=renderStructure(structureFixture());assert.match(t,/setup cost: Unknown/,'fixture still stores Unknown');
 const shown=renderBlueprint(attachFinancialModel(t,answersFixture,{draft:true})).textContent;
 assert.ok(shown.includes('Quote needed: no public price was found'),'the buyer reads "Quote needed: no public price was found"');
 assert.ok(!/Setup cost\s*Unknown|Recurring cost\s*Unknown/.test(shown),'never a bare Unknown cost');}

// PD66: after deletion the portal names the deletion date (Central), says the buyer's copy is the only one we can give
// them, and what we keep. The deletion sentence is a legal line (counsel, 12 Dec 2026), pinned word for word: deleted from
// the live system, backup copies expire within 7 days; it never claims the files are gone from everywhere at once.
{const {filesDeletedNotice,downloadWindowCopy}=await import('../assets/blueprint-view.js');const n=filesDeletedNotice('2026-12-01T15:00:00Z');
 assert.equal(n.deleted,'Your files were deleted from the live system on December 1, 2026; backup copies expire within 7 days. The copy you saved is the only copy we can give you.');
 const before=downloadWindowCopy({applies:true,files_delete_on:'2026-12-23T15:00:00Z'},{early_delete_tick:'t',early_delete_warning:'w',legal_hold_notice:'h'},Date.parse('2026-12-12T15:00:00Z'));
 assert.ok(before.lines.some(l=>/delete them from the live system \(backup copies expire within 7 days\)/.test(l)),'the window card says the same about backups');
 for(const l of [n.deleted,...before.lines])assert.doesNotMatch(l,/from our systems|only copy\.|gone for good|permanently/i,'never more than is true about backups');
 assert.match(n.kept,/no contents/);assert.doesNotMatch(n.kept+n.deleted,/7 years|zero|nothing is kept|instantly/i);
 // The status line above the card never says Ready once the files are gone (funnel-client.js renderAssessment).
 assert.match(n.status,/deleted/i);assert.doesNotMatch(n.status,/ready/i);
 assert.match((await import('node:fs')).readFileSync('assets/funnel-client.js','utf8'),/'Status: '\+\(a\.files_deleted_at\?filesDeletedNotice\(a\.files_deleted_at\)\.status:/,'portal status line reads the deletion first');
 // Founder walk item 38: no internal id or how-it's-made label on the buyer's screen, in any row, title or summary.
{const labels=n=>n.tag==='dt'||n.tag==='h5';
 for(const [name,text] of Object.entries(variants)){const shown=renderBlueprint(text).all(labels).map(n=>n.textContent.toLowerCase());
  for(const bad of ['move id','expert kind','intake workflow','fact key','fact quote','workflow id'])assert.ok(!shown.includes(bad),name+': internal label "'+bad+'" shown');}
 const withIds=text=>text.replace(/(\n\d+\. Prioritized opportunities record\n)/,'$1move id: G2\nexpert kind: hvac\nintake workflow: W1\n');
 const injected=renderBlueprint(withIds(variants.ready));assert.ok(injected,'still lays out');
 const rows=injected.all(labels).map(n=>n.textContent.toLowerCase());for(const bad of ['move id','expert kind','intake workflow'])assert.ok(!rows.includes(bad),'injected '+bad+' is hidden');
 assert.ok(!injected.textContent.includes('hvac'),'hidden fields hide their value too');
 assert.equal(fieldLabel('ai work'),'Work the AI does');}
console.log('Files-deleted notice: date, only-copy line and content-free record.');}

// The client's page shows a sourced suggestion as its own labelled section and changes nothing above it.
{const {outsideBlock}=await import('../server/outside-suggestion.mjs');
 const block=outsideBlock([{product:'Example Tool',url:'https://example.com/pricing',checked:'2026-12-01',price_lines:['$5 per month'],says:[]}]);
 const before=parseBlueprint(variants.research),after=parseBlueprint(variants.research+block),last=after.sections.at(-1);
 assert.equal(last.heading,'Tools to check');assert.equal(last.suggestions.length,1);assert.deepEqual(after.sections.slice(0,-1),before.sections);
 const view=renderBlueprint(variants.research+block);assert.match(view.textContent,/Example Tool \(suggestion\)/);assert.ok(view.all(n=>n.className==="bp-source-link").some(n=>n.href==="https://example.com/pricing"),"the vendor page is a link");
 console.log('a sourced suggestion shows on the Blueprint page');}
// A price line has the same "Words: rest" shape as a labelled field; the source card must still print every price.
{const cited=structuredClone(doc);cited.sections["Technology alternatives"][0].alternative="Keep the sheet (E1)";
 const text=attachFinancialModel(renderStructure(cited),ready,{draft:true})+researchAppendix(evidence,cited.sections);
 const src=parseBlueprint(text).sections.find(s=>s.appendix).appendix[0];
 assert.equal(src.pairs.find(p=>p.label==="Price on the page")?.text,"$12 per user per month; Example Sheets add-on Pro seat: USD 14 per user per month");
 console.log("a source card prints every price the page showed");}
