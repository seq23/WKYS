// Private, deterministic exports of the exact publication, never a new AI draft.
// No external runtime service, third-party package or executable workbook cell.
import {moduleFrameIssues} from './module-frames.mjs';
import {BLUEPRINT_ID_RE} from './plan-facts.mjs';
import {need} from './funnel.mjs';
import {schema,renderStructure,shapeOk,fieldsFor,REPORT_MAX,buyerFamily} from './assessment-structure.mjs';
import {renderLLMHandoff,HANDOFF_TITLE,HANDOFF_FILE,LANE_HANDOFF_FILES} from './assessment-llm-handoff.mjs';
import {researchAppendix,SOURCE_PAGE_WORDS,evidenceClaimMap,evidenceIdentity,publicProvenance,limits} from './assessment-research.mjs';
import {outsideBlock} from './outside-suggestion.mjs';
import {renderFinancialModel,FINANCIAL_PLACEHOLDER,FINANCIAL_HEADING,FINANCIAL_WORDINGS,financialInputSnapshot,financialBlockOf} from './assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {hash,catalog} from './commercial.mjs';
import {figureShape} from './benchmarks.mjs';
import {handoffZip,companySlug} from './handoff-zip.mjs';
import {isCombined,laneData,laneAnswers} from './blueprint-lanes.mjs';
import {planTracker,leadershipSlidesFile,plainGates} from './plan-tracker.mjs';
import {renderVolume,VOLUME_FILES} from './blueprint-render.mjs';
import {soloBuyer} from './buyer-voice.mjs';
import {savedWording} from './saved-wording.mjs';
const enc=new TextEncoder();
const bytes=s=>enc.encode(s);
const join=parts=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const p of parts){out.set(p,at);at+=p.length;}return out;};
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const title='SPRY AI Blueprint';
const cleanXML=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'\ufffd').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
// SpreadsheetML's _xHHHH_ escapes must not reinterpret user text.
const cellText=s=>cleanXML(String(s).replace(/_x[0-9a-f]{4}_/gi,m=>'_x005F_'+m.slice(1)));
const fieldLabel=s=>s.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const formatVersion=1;
// The structured parser consumes a published canonical text snapshot. It never
// trusts current research cache contents. Old heading-only publications remain
// downloadable as exact text, explicitly not a structured assessment.
// Founder walk 56 (20 Dec 2026): the name the buyer typed, stored with the publication, so the cover and portal keep it after the
// intake answers are deleted (her words: "whatever they enter is the name used for that").
export const storedName=x=>typeof x?.prepared_for==='string'?x.prepared_for.trim().slice(0,120):'';
// A saved draft may name the buyer by the role word itself ("Owner"), which prints as "Owner: Owner" in their own kit
// (paid run 11, combined and owner kits). Only the exact field value, only where the buyer is that owner.
const namesTheBuyer=v=>typeof v==='string'&&v.trim().toLowerCase()==='owner';
function buyerAsYou(sections,answers){
 if(!['owner','combined'].includes(buyerFamily(answers)))return sections;
 const row=r=>r&&typeof r==='object'?{...r,...(namesTheBuyer(r.owner)?{owner:'You'}:{}),...(namesTheBuyer(r.supervisor)?{supervisor:'You'}:{})}:r;
 return Object.fromEntries(Object.entries(sections).map(([k,rows])=>[k,Array.isArray(rows)?rows.map(row):rows]));
}
// Every file a person reads says a roadmap gate in words; the JSON file stays the verified publication, byte for byte.
function readable(data,format){
 if(format==='json')return data;
 const walk=v=>typeof v==='string'?plainGates(v):Array.isArray(v)?v.map(walk):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,walk(x)])):v;
 return {...data,report:plainGates(data.report),...(data.sections?{sections:{...data.sections,'30/60/90 roadmap':walk(data.sections['30/60/90 roadmap'])}}:{})};
}
export async function publicationExport(pub,answers={}){
 need(pub&&typeof pub.report==='string'&&pub.report.length>0&&pub.report.length<=REPORT_MAX,404,'Published assessment unavailable.');
 const report=pub.report,report_sha256=await hash(report),published_at=pub.published_at;
 const owner_notes=pub.owner_notes==null?'':pub.owner_notes;
 need(typeof owner_notes==='string'&&owner_notes.length<=20000,409,'Published optional owner note is invalid.');
 // PD142: the Blueprint ID stored with the publication at first publication (supabase/unapplied/blueprint-id-v7.sql);
 // preview: the founder's unpublished candidate, which has no ID yet.
 const blueprint_id=typeof pub.blueprint_id==='string'&&BLUEPRINT_ID_RE.test(pub.blueprint_id)?pub.blueprint_id:null;
 const base={version:formatVersion,title,published_at,report_sha256,report,proposal:typeof pub.proposal==='string'?pub.proposal:'',...(owner_notes?{owner_notes}:{}),...(blueprint_id?{blueprint_id}:{}),...(pub.preview===true?{preview:true}:{})};
 if(pub.report_sha256)need(pub.report_sha256===report_sha256,409,'Publication integrity check failed.');
 need(base.proposal.length<=45000,409,'Published proposal exceeds export limit.');
 if(pub.proposal_sha256)need(pub.proposal_sha256===await hash(base.proposal),409,'Proposal integrity check failed.');
 if(pub.export_json){
  const x=pub.export_json;let publicEvidence,claims;
  const fail=()=>need(false,409,'Structured publication integrity check failed.');
  need(x.version===formatVersion&&x.report_sha256===report_sha256&&x.sections&&x.financial_model&&Array.isArray(x.evidence),409,'Structured publication integrity check failed.');
  // A report digest alone does not authenticate a separately stored JSON snapshot.
  // Reconstruct the text and independently verify quantitative values without
  // consulting mutable customer intake or the live research cache.
  try {
   const m=x.financial_model;
   const block=financialBlockOf(report);
   if(!block)fail();
   // The stored block keeps the wording it was published with (assessment-financial.mjs FINANCIAL_WORDINGS): it must
   // be exactly what one known wording prints from the same inputs, so old Blueprints export unchanged.
   const printed=a=>FINANCIAL_WORDINGS.some(wording=>renderFinancialModel(a,{wording})===block);
   const stable=v=>JSON.stringify(v,(_,a)=>a&&typeof a==='object'&&!Array.isArray(a)?Object.fromEntries(Object.keys(a).sort().map(k=>[k,a[k]])):a);
   if(Object.hasOwn(x,'financial_inputs')){
    const saved=x.financial_inputs;
    if(!saved||typeof saved!=='object'||Array.isArray(saved)||stable(financialInputSnapshot(saved))!==stable(saved)||stable(calculateFinancialModel(saved))!==stable(m)||!printed(saved))fail();
   }else if(m.status==='ready'){
    const saved=Object.fromEntries(Object.entries(m.inputs).map(([k,v])=>[k,(v/100).toFixed(2)]));
    if(stable(calculateFinancialModel(saved))!==stable(m)||!printed(saved))fail();
   }else{
    // Non-ready snapshots contain no original numerical inputs. Require the
    // persisted intake to reproduce both metadata and the exact printed block.
    // If intake has changed, fail closed rather than export unauthenticated metadata.
    if(!['incomplete','invalid'].includes(m.status)||stable(calculateFinancialModel(answers))!==stable(m)||!printed(answers))fail();
   }
   // Only fields printed in the approved appendix may leave the server.
   // Raw excerpts are not bound by the printed report; never export them.
   if(x.evidence.length>limits.vendors)fail();
   publicEvidence=x.evidence.map((e,i)=>{if(!e||e.id!=='E'+(i+1)||!evidenceIdentity(e)||!Number.isFinite(Date.parse(e.checked_at))||!/^[0-9a-f]{64}$/.test(e.evidence_hash||''))fail();const fragments=(v,max)=>Array.isArray(v)&&v.length<=max&&v.every(t=>typeof t==='string'&&t.length>=3&&t.length<=240&&!/[\r\n]/.test(t));if(!fragments(e.price_lines,limits.priceLines)||!fragments(e.capability_lines??[],limits.capabilityLines))fail();return {id:e.id,product:e.product,source_url:e.source_url,checked_at:e.checked_at,evidence_hash:e.evidence_hash,price_lines:e.price_lines,capability_lines:e.capability_lines??[],...(e.provenance?{provenance:publicProvenance(e.provenance)}:{})};});
   if(new Set(publicEvidence.map(e=>e.product)).size!==publicEvidence.length)fail();
   const body=renderStructure({version:1,sections:x.sections}).replace(FINANCIAL_HEADING+'\n'+FINANCIAL_PLACEHOLDER,()=>block),after=outsideBlock(x.outside_suggestions);
   if(!SOURCE_PAGE_WORDS.some(page=>body+(publicEvidence.length?researchAppendix(publicEvidence,x.sections,page):'')+after===report))fail();
   // Reject unexpected fields that would otherwise appear only in the workbook/JSON.
   if(!shapeOk(x.sections))fail();
   // Existing published reports remain downloadable; historical cost-basis
   // mismatches are explicitly flagged, never silently rewritten.
   claims=evidenceClaimMap({version:1,sections:x.sections},publicEvidence,{strictBasis:false});
  }catch{fail();}
  return {...base,format:'structured',...(storedName(x)?{prepared_for:storedName(x)}:{}),sections:savedWording(buyerAsYou(x.sections,answers),answers,x.decisions),financial_model:withoutReturns(x.financial_model),evidence:publicEvidence,evidence_claims:claims,...(Number.isSafeInteger(x.wording_edition)?{wording_edition:x.wording_edition}:{}),...(Array.isArray(x.card_frames)?{card_frames:x.card_frames}:{}),...(Array.isArray(x.benchmarks)?{benchmarks:x.benchmarks.filter(figureShape)}:{}),...(x.growth_frames&&typeof x.growth_frames==='object'?{growth_frames:x.growth_frames}:{}),...(x.sponsor_frame&&typeof x.sponsor_frame==='object'?{sponsor_frame:x.sponsor_frame}:{}),...(x.module_frames&&!moduleFrameIssues(x.module_frames,answers).length?{module_frames:x.module_frames}:{})};
 }
 // Legacy structured records can be recovered losslessly; numerical exports
 // are admitted only if persisted intake reproduces the exact printed block.
 const lines=report.split('\n');let i=0,sections={};const take=()=>lines[i++];const expect=v=>{if(take()!==v)throw Error('legacy structure');};
 // The money block may be in any known wording (assessment-financial.mjs FINANCIAL_WORDINGS); each is tried in turn.
 for(const wording of FINANCIAL_WORDINGS){i=0;sections={};
 try{
 for(const [index,s] of schema.entries()){
  if(s.optional||s.since>1)continue; // legacy text reports predate versions 3 and 4
  if(!s.min){const f=renderFinancialModel(answers,{wording}).split('\n');for(const l of f)expect(l);}
  else{expect(s.heading);const rows=[];while(lines[i]===`${rows.length+1}. ${s.heading} record`){if(rows.length>=s.max)throw Error('legacy row limit');i++;const row={};for(const k of fieldsFor(s,1)){const prefix=k.replaceAll('_',' ')+': ';const l=take();if(!l?.startsWith(prefix))throw Error('legacy field');row[k]=l.slice(prefix.length);}const m=/^Intake evidence \(([a-z_]+)\): (.+)$/.exec(take()||'');if(!m)throw Error('legacy evidence');row.fact_key=m[1];row.fact_quote=m[2];const p='Unknowns / assumptions: ',l=take();if(!l?.startsWith(p))throw Error('legacy assumptions');row.unknowns_or_assumptions=l.slice(p.length);rows.push(row);if(lines[i]===''&&lines[i+1]===`${rows.length+1}. ${s.heading} record`)i++;else break;}if(rows.length<s.min)throw Error('legacy row count');sections[s.heading]=rows;}
  if(index<schema.length-1)expect('');
 }
 const remainder=lines.slice(i).join('\n').trim();if(remainder&&!remainder.startsWith('Research evidence (cached public vendor observations; not a customer quote)'))throw Error('legacy appendix');
 return {...base,format:'structured_legacy',sections:savedWording(buyerAsYou(sections,answers),answers),financial_model:withoutReturns(calculateFinancialModel(answers)),evidence:[],legacy_evidence_appendix:remainder||null};
 }catch{}}
 {return {...base,format:'legacy_text',sections:null,financial_model:null,evidence:[],warning:'Legacy report lacks a verified structured publication snapshot. Exact published text is preserved; no numeric model is reconstructed.'};}
}
// CSV formula injection is avoided by actual XLSX inline-string cells, not CSV.
// Compact uncompressed ZIP writer (ECMA-376 packages, no Zip64 needed here).
const crcTable=Uint32Array.from({length:256},(_,n)=>{for(let i=0;i<8;i++)n=(n&1)?(0xedb88320^(n>>>1)):(n>>>1);return n>>>0;});
function crc32(data){let c=0xffffffff;for(const b of data)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
export function storedZip(files){const locals=[],central=[];let offset=0;for(const [name,value] of Object.entries(files)){const n=bytes(name),data=value instanceof Uint8Array?value:bytes(value),crc=crc32(data);const h=new Uint8Array(30),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,n.length,true);locals.push(h,n,data);const c=new Uint8Array(46),w=new DataView(c.buffer);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(8,0x800,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,data.length,true);w.setUint32(24,data.length,true);w.setUint16(28,n.length,true);w.setUint32(42,offset,true);central.push(c,n);offset+=h.length+n.length+data.length;}const dir=join(central),end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,Object.keys(files).length,true);e.setUint16(10,Object.keys(files).length,true);e.setUint32(12,dir.length,true);e.setUint32(16,offset,true);return join([...locals,dir,end]);}
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
function colName(i){let s='';for(i++;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;}
function sheetXML(rows,widths){const width=Math.max(1,...rows.map(r=>r.length));const data=rows.map((r,i)=>{const lines=Math.max(1,...r.map((value,j)=>{const v=value&&typeof value==='object'?value.value:value;const w=Math.max(8,Math.floor((widths?.[j]||42)*0.8));return String(v??'').split('\n').reduce((sum,l)=>sum+Math.max(1,Math.ceil([...l].length/w)),0);}));const height=i===0?30:Math.min(409,Math.max(18,lines*16+6));return '<row r="'+(i+1)+'" ht="'+height+'" customHeight="1">'+r.map((value,j)=>{const ref=colName(j)+(i+1),v=value&&typeof value==='object'&&!Array.isArray(value)?value.value:value,style=i===0?1:(value&&typeof value==='object'?value.style:2);return finite(v)?`<c r="${ref}" s="${style||2}"><v>${v}</v></c>`:`<c r="${ref}" s="${style||2}" t="inlineStr"><is><t xml:space="preserve">${cellText(v??'')}</t></is></c>`;}).join('')+'</row>';}).join('');return XML+`<worksheet xmlns="${NS}"><dimension ref="A1:${colName(width-1)}${rows.length}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="42"/><cols>${Array.from({length:width},(_,j)=>`<col min="${j+1}" max="${j+1}" width="${widths?.[j]||42}" customWidth="1"/>`).join('')}</cols><sheetData>${data}</sheetData><autoFilter ref="A1:${colName(width-1)}${rows.length}"/><pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/></worksheet>`;}
// No ROI or payback figure leaves in any download (frozen v7 design, 12 Dec 2026). The stored model is untouched, so a
// published Blueprint still verifies against it; only what is handed out drops these two keys.
const NO_RETURN_KEYS=new Set(['year_one_cash_roi_basis_points','cash_payback_months_hundredths']);
export const withoutReturns=m=>m==null?m:JSON.parse(JSON.stringify(m,(k,v)=>NO_RETURN_KEYS.has(k)?undefined:v));
const styleXML=XML+`<styleSheet xmlns="${NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00;(&quot;$&quot;#,##0.00)"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/><color rgb="FF253B47"/></font><font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF184B48"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
// One SpreadsheetML package from named sheets (inline-string cells, never formulas).
export function xlsxPackage(sheets){
 const files={'[Content_Types].xml':XML+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>','_rels/.rels':XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,'xl/workbook.xml':XML+`<workbook xmlns="${NS}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s,i)=>`<sheet name="${cleanXML(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`,'xl/_rels/workbook.xml.rels':XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="${REL}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,'xl/styles.xml':styleXML};sheets.forEach((s,i)=>files[`xl/worksheets/sheet${i+1}.xml`]=sheetXML(s.rows,s.widths));return storedZip(files);}
// The two volumes are HTML printed by the render Worker (server/blueprint-html.mjs, server/blueprint-render.mjs).
// Formats replaced by the two volumes, the plan tracker and the leadership slides (design v7 PD87/PD88): a stale page
// asking for one is told to reload, never served the old single PDF, spreadsheet or decision packet.
export const RETIRED_FORMATS=Object.freeze(['pdf','xlsx','decision-zip','leadership-pptx']);
export const EXPORT_MIME=Object.freeze({'blueprint-pdf':'application/pdf','workbook-pdf':'application/pdf','personal-workbook-pdf':'application/pdf','handoff-zip':'application/zip','kit-personal':'application/zip','plan-tracker':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','plan-tracker-personal':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','leadership-slides':'application/vnd.openxmlformats-officedocument.presentationml.presentation','llm-handoff':'text/plain; charset=utf-8','llm-handoff-personal':'text/plain; charset=utf-8',json:'application/json; charset=utf-8'});
// PD87/PD66: the files each buyer type gets, one list for the portal, the founder cockpit and the download route (a
// format not on the buyer's list is refused, so no button can ask for a file the buyer does not get). Every business
// buyer gets the slides; individuals never. Combined buyers get each lane's own Workbook, kit and tracker, and slides
// from the business lane only. "technical" files sit behind the portal's "Other formats" disclosure.
export function deliveryFiles(answers){
 const family=buyerFamily(answers||{}),personal=family==='personal',combined=family==='combined';
 const f=(format,label,technical=false)=>Object.freeze({format,label,...(technical?{technical:true}:{})});
 return Object.freeze([
  f('blueprint-pdf','The Blueprint (PDF)'),
  f('workbook-pdf',combined?'The Business Workbook (PDF)':'The Workbook (PDF)'),
  ...(combined?[f('personal-workbook-pdf','The Personal Workbook (PDF)')]:[]),
  f('handoff-zip',combined?'Business AI setup kit (.zip)':'Your AI setup kit (.zip)'),
  ...(combined?[f('kit-personal','Personal AI setup kit (.zip)')]:[]),
  f('plan-tracker',combined?'Plan tracker, business (.xlsx)':'Plan tracker (.xlsx)'),
  ...(combined?[f('plan-tracker-personal','Plan tracker, personal (.xlsx)')]:[]),
  ...(personal?[]:[f('leadership-slides',soloBuyer(answers)?'Plan slides (.pptx)':'Leadership slides (.pptx)')]),
  f('llm-handoff',combined?'Single setup file, business (.txt)':'Single setup file (.txt)',true),
  ...(combined?[f('llm-handoff-personal','Single setup file, personal (.txt)',true)]:[]),
  f('json','Blueprint data (JSON)',true)]);
}
// render: the BLUEPRINT_RENDER binding; build: the volume builder (a test passes one that drops a notice, to prove the
// volume is refused before it is printed, server/blueprint-render.mjs).
export async function exportResponse(pub,answers,format,{preparedFor='',complimentary=null,render=null,build}={}){
 need(!RETIRED_FORMATS.includes(format),410,'This download was replaced by your current files. Reload the page to see them.');
 need(Object.hasOwn(EXPORT_MIME,format),400,'Invalid assessment export format.');
 need(deliveryFiles(answers).some(x=>x.format===format),404,'This file is not part of your Blueprint. Reload the page to see your files.');
 const data=readable(await publicationExport(pub,answers),format);if(['structured','structured_legacy'].includes(data.format))data.llm_handoff=renderLLMHandoff(data,answers,{preparedFor,dates:pub.export_json?.decisions});let body,filename='SPRY-assessment.'+format;
 if(format==='llm-handoff'||format==='llm-handoff-personal'){need(!!data.llm_handoff,409,'Verified structured publication required for LLM handoff.');
  // Combined buyers: each side's file is rendered from that side alone, the way its kit is.
  const lane=format==='llm-handoff-personal'?'personal':isCombined(answers)?'business':'';filename=lane?LANE_HANDOFF_FILES[lane]:HANDOFF_FILE;
  body=renderLLMHandoff(lane?laneData(data,lane):data,lane?laneAnswers(answers,lane):answers,{preparedFor,setupFiles:true,file:filename,dates:pub.export_json?.decisions});}
 else if(format==='plan-tracker'||format==='plan-tracker-personal'){need(!!data.sections,409,'Verified structured publication required for the plan tracker.');const lane=format==='plan-tracker-personal'?'personal':isCombined(answers)?'business':'';body=planTracker({...data,decisions:pub.export_json?.decisions},answers,{lane});filename=`SPRY-Plan-Tracker${lane==='business'?'-Business':lane==='personal'?'-Personal':''}-${companySlug(preparedFor)||'Blueprint'}.xlsx`;}
 else if(format==='leadership-slides'){need(!!data.sections,409,'Verified structured publication required for the slides.');body=leadershipSlidesFile({...data,decisions:pub.export_json?.decisions,prepared_for:pub.export_json?.prepared_for},answers,{preparedFor});filename=`SPRY-${soloBuyer(answers)?'Plan':'Leadership'}-Slides-${companySlug(preparedFor)||'Blueprint'}.pptx`;}
 else if(format==='handoff-zip'||format==='kit-personal'){need(!!data.llm_handoff,409,'Verified structured publication required for LLM handoff.');({body,name:filename}=await handoffZip(data,answers,{preparedFor,decisions:pub.export_json?.decisions,...(format==='kit-personal'?{lane:'personal'}:{})}));}
 else if(format==='json')body=JSON.stringify(data,null,2);
 else{need(!!data.sections,409,'Verified structured publication required for the Blueprint volumes.');const volume=format.split('-')[0];body=await renderVolume(render,{...data,decisions:pub.export_json?.decisions},volume,{answers,preparedFor,complimentary,detail:data.preview===true,...(build?{build}:{})});filename=companySlug(preparedFor)?VOLUME_FILES[volume].replace(/\.pdf$/,'-'+companySlug(preparedFor)+'.pdf'):VOLUME_FILES[volume];}
 return new Response(body,{headers:{'Content-Type':EXPORT_MIME[format],'Content-Disposition':`attachment; filename="${filename}"`,'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
}
