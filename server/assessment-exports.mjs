// Private, deterministic exports of the exact publication, never a new AI draft.
// No external runtime service, third-party package or executable workbook cell.
import {moduleFrameIssues} from './module-frames.mjs';
import {need} from './funnel.mjs';
import {schema,renderStructure,shapeOk,fieldsFor,REPORT_MAX} from './assessment-structure.mjs';
import {renderLLMHandoff,HANDOFF_TITLE,HANDOFF_FILE} from './assessment-llm-handoff.mjs';
import {researchAppendix,evidenceClaimMap,evidenceIdentity,publicProvenance} from './assessment-research.mjs';
import {renderFinancialModel,FINANCIAL_PLACEHOLDER,FINANCIAL_HEADING,FINANCIAL_WORDINGS,financialInputSnapshot,financialBlockOf} from './assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {hash,catalog} from './commercial.mjs';
import {decisionDocuments,documentText} from './assessment-decision.mjs';
import {leadershipDeck} from './assessment-leadership-deck.mjs';
import {handoffZip} from './handoff-zip.mjs';
import {isCombined} from './blueprint-lanes.mjs';
import {planTracker,leadershipSlidesFile,TRACKER_FILES} from './plan-tracker.mjs';
import {renderVolume,VOLUME_FILES} from './blueprint-render.mjs';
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
export async function publicationExport(pub,answers={}){
 need(pub&&typeof pub.report==='string'&&pub.report.length>0&&pub.report.length<=REPORT_MAX,404,'Published assessment unavailable.');
 const report=pub.report,report_sha256=await hash(report),published_at=pub.published_at;
 const owner_notes=pub.owner_notes==null?'':pub.owner_notes;
 need(typeof owner_notes==='string'&&owner_notes.length<=20000,409,'Published optional owner note is invalid.');
 const base={version:formatVersion,title,published_at,report_sha256,report,proposal:typeof pub.proposal==='string'?pub.proposal:'',...(owner_notes?{owner_notes}:{})};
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
   if(x.evidence.length>3)fail();
   publicEvidence=x.evidence.map((e,i)=>{if(!e||e.id!=='E'+(i+1)||!evidenceIdentity(e)||!Number.isFinite(Date.parse(e.checked_at))||!/^[0-9a-f]{64}$/.test(e.evidence_hash||''))fail();const fragments=v=>Array.isArray(v)&&v.length<=3&&v.every(t=>typeof t==='string'&&t.length>=3&&t.length<=240&&!/[\r\n]/.test(t));if(!fragments(e.price_lines)||!fragments(e.capability_lines??[]))fail();return {id:e.id,product:e.product,source_url:e.source_url,checked_at:e.checked_at,evidence_hash:e.evidence_hash,price_lines:e.price_lines,capability_lines:e.capability_lines??[],...(e.provenance?{provenance:publicProvenance(e.provenance)}:{})};});
   if(new Set(publicEvidence.map(e=>e.product)).size!==publicEvidence.length)fail();
   const rendered=renderStructure({version:1,sections:x.sections}).replace(FINANCIAL_HEADING+'\n'+FINANCIAL_PLACEHOLDER,()=>block)+(publicEvidence.length?researchAppendix(publicEvidence,x.sections):'');
   if(rendered!==report)fail();
   // Reject unexpected fields that would otherwise appear only in the workbook/JSON.
   if(!shapeOk(x.sections))fail();
   // Existing published reports remain downloadable; historical cost-basis
   // mismatches are explicitly flagged, never silently rewritten.
   claims=evidenceClaimMap({version:1,sections:x.sections},publicEvidence,{strictBasis:false});
  }catch{fail();}
  return {...base,format:'structured',sections:x.sections,financial_model:withoutReturns(x.financial_model),evidence:publicEvidence,evidence_claims:claims,...(Array.isArray(x.card_frames)?{card_frames:x.card_frames}:{}),...(x.growth_frames&&typeof x.growth_frames==='object'?{growth_frames:x.growth_frames}:{}),...(x.sponsor_frame&&typeof x.sponsor_frame==='object'?{sponsor_frame:x.sponsor_frame}:{}),...(x.module_frames&&!moduleFrameIssues(x.module_frames,answers).length?{module_frames:x.module_frames}:{})};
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
 return {...base,format:'structured_legacy',sections,financial_model:withoutReturns(calculateFinancialModel(answers)),evidence:[],legacy_evidence_appendix:remainder||null};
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
const num=(value,style)=>value===null||value===undefined?'Not available':{value,style};
const metric=(s,k,div=100,style=3)=>num(s[k]==null?null:s[k]/div,style);
// No ROI or payback figure leaves in any download (frozen v7 design, 12 Dec 2026). The stored model is untouched, so a
// published Blueprint still verifies against it; only what is handed out drops these two keys.
const NO_RETURN_KEYS=new Set(['year_one_cash_roi_basis_points','cash_payback_months_hundredths']);
export const withoutReturns=m=>m==null?m:JSON.parse(JSON.stringify(m,(k,v)=>NO_RETURN_KEYS.has(k)?undefined:v));
const financialRows=m=>{
 if(m?.status!=='ready')return [['Financial model','Status'],['Financial estimates',m?.status||'Unavailable'],['Missing inputs',(m?.missing||[]).join('; ')],['Limitations','No missing value is treated as zero.']];
 const scenarios=m.scenarios;const out=[['Financial metric',...scenarios.map(s=>s.name)],['Assumed realization',...scenarios.map(s=>metric(s,'realization_percent',100,4))],['Annual freed hours',...scenarios.map(s=>metric(s,'annual_freed_hours_hundredths',100,5))],['Gross annual capacity value (not cash)',...scenarios.map(s=>metric(s,'annual_capacity_value_cents'))],['Monthly avoidable cash',...scenarios.map(s=>metric(s,'monthly_avoidable_cash_cents'))],['Monthly incremental cost',...scenarios.map(s=>metric(s,'monthly_incremental_cost_cents'))],['Monthly net cash',...scenarios.map(s=>metric(s,'monthly_net_cash_cents'))],['Annual avoidable cash',...scenarios.map(s=>metric(s,'annual_avoidable_cash_cents'))],['Upfront cost',...scenarios.map(s=>metric(s,'upfront_cost_cents'))],['Year-one total cost',...scenarios.map(s=>metric(s,'year_one_total_cost_cents'))],['Year-one net cash',...scenarios.map(s=>metric(s,'year_one_net_cash_cents'))],['Basis','Customer-entered estimates; assumed realization, not a promise. Capacity value is time, never cash. No ROI or payback is stated (removed 12 Dec 2026).']];return out;
};
const styleXML=XML+`<styleSheet xmlns="${NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00;(&quot;$&quot;#,##0.00)"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/><color rgb="FF253B47"/></font><font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF184B48"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
export function workbookExport(data){const sheets=[{name:'Read me',rows:[['SPRY AI Blueprint','Published Blueprint details'],['Published',data.published_at||'Unknown'],['Report SHA-256',data.report_sha256],['Format',data.format],['Privacy','Private customer deliverable. Do not redistribute without permission.'],['Financial limitations','Estimates and assumptions only; capacity value is not cash savings.'],['Usage','All numeric values are published estimates, not live formulas. See JSON for exact machine-readable data.'],['Legacy warning',data.warning||'None']],widths:[32,95]}];
 if(data.sections){const workflowRows=[['Workflow','Section','Field','Value']];for(const [heading,records] of Object.entries(data.sections))for(const row of records)for(const [k,v] of Object.entries(row))workflowRows.push([row.workflow_id||'General',heading,fieldLabel(k),v]);sheets.push({name:'Workflow inventory',rows:workflowRows,widths:[18,36,28,96]});}
 sheets.push({name:FINANCIAL_HEADING,rows:financialRows(data.financial_model),widths:[48,27,27,27]});
 const scoped=data.financial_model?.scope_economics;
 if(scoped?.personal){const {time,cash}=scoped.personal;const rows=[['Personal economics','Conservative','Base','Optimistic'],['Time estimate status',time.status],['Cash estimate status',cash.status],['Missing personal time inputs',time.missing.join('; ')],['Missing personal cash inputs',cash.missing.join('; ')]];if(time.status==='ready')rows.push(['Annual recovered personal hours (not money)',...time.scenarios.map(s=>metric(s,'annual_recovered_hours_hundredths',100,5))]);if(cash.status==='ready')for(const [label,key,div,style] of [['Monthly net cash','monthly_net_cash_cents',100,3],['Year-one net cash','year_one_net_cash_cents',100,3]])rows.push([label,...cash.scenarios.map(s=>metric(s,key,div,style))]);rows.push(['Basis','Personal time has no dollar value; exclude all business costs.']);sheets.push({name:'Personal economics',rows,widths:[52,28,28,28]});}
 if(scoped?.ventures)for(const v of scoped.ventures)sheets.push({name:'Priority venture '+v.slot,rows:financialRows(v.model),widths:[48,27,27,27]});
 if(data.financial_model?.inputs)sheets.push({name:'Financial inputs',rows:[['Input (see unit)','Customer estimate'],...Object.entries(data.financial_model.inputs).map(([k,v])=>[fieldLabel(k.replace(/^finance_/,'')),num(v/100,5)])],widths:[56,30]});
 sheets.push({name:'Evidence',rows:[['ID','Vendor','Source URL','Retrieved','Source SHA-256','Observed price fragments','Observed capability fragments'],...(data.evidence||[]).map(e=>[e.id,e.product,e.source_url,e.checked_at,e.evidence_hash,(e.price_lines||[]).join('\n'),(e.capability_lines||[]).join('\n')]),...(data.legacy_evidence_appendix?[[null,null,null,null,null,data.legacy_evidence_appendix,null]]:[])],widths:[12,22,66,28,68,70,70]});
 if(data.evidence?.some(e=>e.provenance))sheets.push({name:'Evidence provenance',rows:[['ID','Source type','Approval reference','Corroboration URL','Corroborated at','Corroboration SHA-256'],...data.evidence.filter(e=>e.provenance).map(e=>[e.id,e.provenance.source_type,e.provenance.approval_ref??'',e.provenance.corroboration_url??'',e.provenance.corroborated_at??'',e.provenance.corroboration_hash??''])]});
 if(data.evidence_claims?.length)sheets.push({name:'Evidence claim map',rows:[['Section','Workflow','Field','Evidence ID','Vendor','Exact fragment','Cost basis','Basis matches field','Source URL','Retrieved','SHA-256'],...data.evidence_claims.map(c=>[c.section,c.workflow_id,c.field,c.evidence_id,c.product,c.fragment,c.basis||'unknown',c.basis_matches_field?'Yes':'No — historical publication',c.source_url,c.checked_at,c.evidence_hash])],widths:[36,14,24,12,22,80,20,26,65,28,68]});
 if(data.llm_handoff)sheets.push({name:'LLM handoff',rows:[['Line','Private implementation handoff'],...data.llm_handoff.split('\n').map((l,i)=>[i+1,l])],widths:[12,120]});
 sheets.push({name:'Published report',rows:[['Line','Exact published report'],...data.report.split('\n').map((l,i)=>[i+1,l])],widths:[12,120]});if(data.proposal)sheets.push({name:'Optional proposal',rows:[['Line','Exact proposal text (optional)'],...data.proposal.split('\n').map((l,i)=>[i+1,l])],widths:[12,120]});
 return xlsxPackage(sheets);}
// One SpreadsheetML package from named sheets (inline-string cells, never formulas).
export function xlsxPackage(sheets){
 const files={'[Content_Types].xml':XML+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>','_rels/.rels':XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,'xl/workbook.xml':XML+`<workbook xmlns="${NS}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s,i)=>`<sheet name="${cleanXML(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`,'xl/_rels/workbook.xml.rels':XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="${REL}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,'xl/styles.xml':styleXML};sheets.forEach((s,i)=>files[`xl/worksheets/sheet${i+1}.xml`]=sheetXML(s.rows,s.widths));return storedZip(files);}
// The PDF (layout, fonts, WinAnsi fallbacks) lives in assessment-pdf.mjs.
export {pdfExport,unsupportedPdfCodepoints,NOT_QUOTED,readableCitation} from './assessment-pdf.mjs';
import {pdfExport} from './assessment-pdf.mjs';
import {pdfShownText} from './pdf-text.mjs';
import {printedNoticeFindings} from './blueprint-notices.mjs';
import {buyerFamily} from './assessment-structure.mjs';
// R4 at publication: the Blueprint PDF a buyer downloads is read back, and one with a notice or the never-relax line
// missing, cut, repeated or out of order is refused (never sent), named by code.
export function assertNoticesPrinted(pdf,answers){const f=printedNoticeFindings(pdfShownText(pdf),{household:buyerFamily(answers||{})==='personal'});need(!f.length,500,'Notice dropped from the Blueprint PDF: '+f.map(x=>x.id).join(', '));return pdf;}
// pdfRender: the PDF renderer (a test passes one that drops a notice, to prove publication refuses it).
export async function exportResponse(pub,answers,format,{preparedFor='',sampleLabel='',complimentary=null,render=null,pdfRender=pdfExport}={}){
 const mime={'blueprint-pdf':'application/pdf','workbook-pdf':'application/pdf','personal-workbook-pdf':'application/pdf','handoff-zip':'application/zip','kit-personal':'application/zip','plan-tracker':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','plan-tracker-personal':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','leadership-slides':'application/vnd.openxmlformats-officedocument.presentationml.presentation','llm-handoff':'text/plain; charset=utf-8',pdf:'application/pdf',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',json:'application/json; charset=utf-8','decision-zip':'application/zip','leadership-pptx':'application/vnd.openxmlformats-officedocument.presentationml.presentation'};
 need(Object.hasOwn(mime,format),400,'Invalid assessment export format.');
 const data=await publicationExport(pub,answers);if(['structured','structured_legacy'].includes(data.format))data.llm_handoff=renderLLMHandoff(data,answers,{preparedFor});let body,filename='SPRY-assessment.'+format;
 if(format==='llm-handoff'){need(!!data.llm_handoff,409,'Verified structured publication required for LLM handoff.');body=renderLLMHandoff(data,answers,{preparedFor,setupFiles:true});filename=HANDOFF_FILE;}
 else if(format==='plan-tracker'||format==='plan-tracker-personal'){need(!!data.sections,409,'Verified structured publication required for the plan tracker.');const lane=format==='plan-tracker-personal'?'personal':isCombined(answers)?'business':'';body=planTracker(data,answers,{lane});filename=TRACKER_FILES[lane];}
 else if(format==='leadership-slides'){need(!!data.sections,409,'Verified structured publication required for the slides.');body=leadershipSlidesFile(data,answers);filename='leadership-slides.pptx';}
 else if(format==='handoff-zip'||format==='kit-personal'){need(!!data.llm_handoff,409,'Verified structured publication required for LLM handoff.');({body,name:filename}=await handoffZip(data,answers,{preparedFor,...(format==='kit-personal'?{lane:'personal'}:{})}));}else if(format==='blueprint-pdf'||format==='workbook-pdf'||format==='personal-workbook-pdf'){need(!!data.sections,409,'Verified structured publication required for the Blueprint volumes.');const volume=format.split('-')[0];body=await renderVolume(render,data,volume,{answers,preparedFor,complimentary});filename=VOLUME_FILES[volume];}else if(format==='pdf')body=assertNoticesPrinted(pdfRender(data,{preparedFor,sampleLabel,answers,complimentary}),answers);else if(format==='xlsx')body=workbookExport(data);else if(format==='json')body=JSON.stringify(data,null,2);else{
  const packet=decisionDocuments(data),deck=leadershipDeck(packet,storedZip);
  if(format==='leadership-pptx'){body=deck;filename='SPRY-leadership-brief.pptx';}else{
   const files={'START-HERE.txt':['Private SPRY decision packet.',`Source report SHA-256: ${packet.meta.source_sha256}`,`Scope: ${packet.meta.scope_label}`,'All files are deterministic derivatives of a verified publication. Review and redact before sharing. No purchase, permission, approval or guaranteed outcome is established. Consult the canonical Blueprint and actual quotations before implementation.','Each memo, business case, implementation plan and procurement brief includes a printable PDF and editable text. The leadership presentation is an editable PowerPoint file.'].join('\n'),'leadership-brief.pptx':deck};
   // Decision PDFs are for leadership: the AI handoff (it now quotes the buyer's own intake answers) stays out of them.
   for(const doc of packet.documents){const report=documentText(packet,doc);files[doc.id+'.txt']=report;files[doc.id+'.pdf']=pdfExport({...data,report,proposal:'',llm_handoff:''},{documentTitle:doc.title,sectionHeadings:new Set(doc.groups.map(g=>g.title))});}
   const manifest={...packet.meta,derivation:'deterministic verified publication only',files:Object.fromEntries(await Promise.all(Object.entries(files).map(async([name,content])=>[name,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',content instanceof Uint8Array?content:bytes(content))),b=>b.toString(16).padStart(2,'0')).join('')])))};
   files['MANIFEST.json']=JSON.stringify(manifest,null,2);body=storedZip(files);filename='SPRY-decision-packet.zip';
  }
 }
 return new Response(body,{headers:{'Content-Type':mime[format],'Content-Disposition':`attachment; filename="${filename}"`,'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
}
