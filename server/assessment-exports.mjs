// Private, deterministic exports of the exact publication, never a new AI draft.
// No external runtime service, third-party package or executable workbook cell.
import {need} from './funnel.mjs';
import {schema,renderStructure} from './assessment-structure.mjs';
import {renderLLMHandoff,HANDOFF_TITLE} from './assessment-llm-handoff.mjs';
import {researchAppendix,evidenceClaimMap,evidenceIdentity,publicProvenance} from './assessment-research.mjs';
import {renderFinancialModel,FINANCIAL_PLACEHOLDER,financialInputSnapshot} from './assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {hash,catalog} from './commercial.mjs';
import {decisionDocuments,documentText} from './assessment-decision.mjs';
import {leadershipDeck} from './assessment-leadership-deck.mjs';
const enc=new TextEncoder();
const bytes=s=>enc.encode(s);
const join=parts=>{const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const p of parts){out.set(p,at);at+=p.length;}return out;};
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const title='SPRY AI Blueprint';
const cleanXML=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'\ufffd').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
// SpreadsheetML's _xHHHH_ escapes must not reinterpret user text.
const cellText=s=>cleanXML(String(s).replace(/_x[0-9a-f]{4}_/gi,m=>'_x005F_'+m.slice(1)));
const fieldLabel=s=>s.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const headings=new Set(schema.map(s=>s.heading));
const formatVersion=1;
// The structured parser consumes a published canonical text snapshot. It never
// trusts current research cache contents. Old heading-only publications remain
// downloadable as exact text, explicitly not a structured assessment.
export async function publicationExport(pub,answers={}){
 need(pub&&typeof pub.report==='string'&&pub.report.length>0&&pub.report.length<=45000,404,'Published assessment unavailable.');
 const report=pub.report,report_sha256=await hash(report),published_at=pub.published_at;
 const owner_notes=pub.owner_notes==null?'':pub.owner_notes;
 need(typeof owner_notes==='string'&&owner_notes.length<=2000,409,'Published optional owner note is invalid.');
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
   const block=/^Financial scenarios\n--- SPRY FINANCIAL MODEL v1 ---\n[\s\S]*?\n--- END SPRY FINANCIAL MODEL ---$/m.exec(report)?.[0];
   if(!block)fail();
   const stable=v=>JSON.stringify(v,(_,a)=>a&&typeof a==='object'&&!Array.isArray(a)?Object.fromEntries(Object.keys(a).sort().map(k=>[k,a[k]])):a);
   if(Object.hasOwn(x,'financial_inputs')){
    const saved=x.financial_inputs;
    if(!saved||typeof saved!=='object'||Array.isArray(saved)||stable(financialInputSnapshot(saved))!==stable(saved)||stable(calculateFinancialModel(saved))!==stable(m)||renderFinancialModel(saved)!==block)fail();
   }else if(m.status==='ready'){
    const saved=Object.fromEntries(Object.entries(m.inputs).map(([k,v])=>[k,(v/100).toFixed(2)]));
    if(stable(calculateFinancialModel(saved))!==stable(m)||renderFinancialModel(saved)!==block)fail();
   }else{
    // Non-ready snapshots contain no original numerical inputs. Require the
    // persisted intake to reproduce both metadata and the exact printed block.
    // If intake has changed, fail closed rather than export unauthenticated metadata.
    if(!['incomplete','invalid'].includes(m.status)||stable(calculateFinancialModel(answers))!==stable(m)||renderFinancialModel(answers)!==block)fail();
   }
   // Only fields printed in the approved appendix may leave the server.
   // Raw excerpts are not bound by the printed report; never export them.
   if(x.evidence.length>3)fail();
   publicEvidence=x.evidence.map((e,i)=>{if(!e||e.id!=='E'+(i+1)||!evidenceIdentity(e)||!Number.isFinite(Date.parse(e.checked_at))||!/^[0-9a-f]{64}$/.test(e.evidence_hash||''))fail();const fragments=v=>Array.isArray(v)&&v.length<=3&&v.every(t=>typeof t==='string'&&t.length>=3&&t.length<=240&&!/[\r\n]/.test(t));if(!fragments(e.price_lines)||!fragments(e.capability_lines??[]))fail();return {id:e.id,product:e.product,source_url:e.source_url,checked_at:e.checked_at,evidence_hash:e.evidence_hash,price_lines:e.price_lines,capability_lines:e.capability_lines??[],...(e.provenance?{provenance:publicProvenance(e.provenance)}:{})};});
   if(new Set(publicEvidence.map(e=>e.product)).size!==publicEvidence.length)fail();
   const rendered=renderStructure({version:1,sections:x.sections}).replace('Financial scenarios\n'+FINANCIAL_PLACEHOLDER,block)+(publicEvidence.length?researchAppendix(publicEvidence,x.sections):'');
   if(rendered!==report)fail();
   // Reject unexpected fields that would otherwise appear only in the workbook/JSON.
   const expected=schema.filter(s=>s.min);
   if(Object.keys(x.sections).length!==expected.length)fail();
   for(const s of expected){const rows=x.sections[s.heading];if(!Array.isArray(rows)||rows.length<s.min||rows.length>s.max)fail();for(const r of rows){const keys=[...s.fields,'fact_key','fact_quote','unknowns_or_assumptions'];if(Object.keys(r).length!==keys.length||keys.some(k=>typeof r[k]!=='string'))fail();}}
   // Existing published reports remain downloadable; historical cost-basis
   // mismatches are explicitly flagged, never silently rewritten.
   claims=evidenceClaimMap({version:1,sections:x.sections},publicEvidence,{strictBasis:false});
  }catch{fail();}
  return {...base,format:'structured',sections:x.sections,financial_model:x.financial_model,evidence:publicEvidence,evidence_claims:claims};
 }
 // Legacy structured records can be recovered losslessly; numerical exports
 // are admitted only if persisted intake reproduces the exact printed block.
 const lines=report.split('\n');let i=0;const sections={};const take=()=>lines[i++];const expect=v=>{if(take()!==v)throw Error('legacy structure');};
 try{
 for(const [index,s] of schema.entries()){
  if(!s.min){const f=renderFinancialModel(answers).split('\n');for(const l of f)expect(l);}
  else{expect(s.heading);const rows=[];while(lines[i]===`${rows.length+1}. ${s.heading} record`){if(rows.length>=s.max)throw Error('legacy row limit');i++;const row={};for(const k of s.fields){const prefix=k.replaceAll('_',' ')+': ';const l=take();if(!l?.startsWith(prefix))throw Error('legacy field');row[k]=l.slice(prefix.length);}const m=/^Intake evidence \(([a-z_]+)\): (.+)$/.exec(take()||'');if(!m)throw Error('legacy evidence');row.fact_key=m[1];row.fact_quote=m[2];const p='Unknowns / assumptions: ',l=take();if(!l?.startsWith(p))throw Error('legacy assumptions');row.unknowns_or_assumptions=l.slice(p.length);rows.push(row);if(lines[i]===''&&lines[i+1]===`${rows.length+1}. ${s.heading} record`)i++;else break;}if(rows.length<s.min)throw Error('legacy row count');sections[s.heading]=rows;}
  if(index<schema.length-1)expect('');
 }
 const remainder=lines.slice(i).join('\n').trim();if(remainder&&!remainder.startsWith('Research evidence (cached public vendor observations; not a customer quote)'))throw Error('legacy appendix');
 return {...base,format:'structured_legacy',sections,financial_model:calculateFinancialModel(answers),evidence:[],legacy_evidence_appendix:remainder||null};
 }catch{return {...base,format:'legacy_text',sections:null,financial_model:null,evidence:[],warning:'Legacy report lacks a verified structured publication snapshot. Exact published text is preserved; no numeric model is reconstructed.'};}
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
const financialRows=m=>{
 if(m?.status!=='ready')return [['Financial model','Status'],['Financial estimates',m?.status||'Unavailable'],['Missing inputs',(m?.missing||[]).join('; ')],['Limitations','No missing value is treated as zero.']];
 const scenarios=m.scenarios;const out=[['Financial metric',...scenarios.map(s=>s.name)],['Assumed realization',...scenarios.map(s=>metric(s,'realization_percent',100,4))],['Annual freed hours',...scenarios.map(s=>metric(s,'annual_freed_hours_hundredths',100,5))],['Gross annual capacity value (not cash)',...scenarios.map(s=>metric(s,'annual_capacity_value_cents'))],['Monthly avoidable cash',...scenarios.map(s=>metric(s,'monthly_avoidable_cash_cents'))],['Monthly incremental cost',...scenarios.map(s=>metric(s,'monthly_incremental_cost_cents'))],['Monthly net cash',...scenarios.map(s=>metric(s,'monthly_net_cash_cents'))],['Annual avoidable cash',...scenarios.map(s=>metric(s,'annual_avoidable_cash_cents'))],['Upfront cost',...scenarios.map(s=>metric(s,'upfront_cost_cents'))],['Year-one total cost',...scenarios.map(s=>metric(s,'year_one_total_cost_cents'))],['Year-one net cash',...scenarios.map(s=>metric(s,'year_one_net_cash_cents'))],['Year-one cash ROI',...scenarios.map(s=>metric(s,'year_one_cash_roi_basis_points',10000,4))],['Cash payback (months)',...scenarios.map(s=>metric(s,'cash_payback_months_hundredths',100,5))],['Basis','Customer-entered estimates; assumed realization, not a promise. Capacity value excluded from cash ROI.']];return out;
};
const styleXML=XML+`<styleSheet xmlns="${NS}"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0.00;(&quot;$&quot;#,##0.00)"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/><color rgb="FF253B47"/></font><font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF184B48"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
export function workbookExport(data){const sheets=[{name:'Read me',rows:[['SPRY AI Blueprint','Published Blueprint details'],['Published',data.published_at||'Unknown'],['Report SHA-256',data.report_sha256],['Format',data.format],['Privacy','Private customer deliverable. Do not redistribute without permission.'],['Financial limitations','Estimates and assumptions only; capacity value is not cash savings.'],['Usage','All numeric values are published estimates, not live formulas. See JSON for exact machine-readable data.'],['Legacy warning',data.warning||'None']],widths:[32,95]}];
 if(data.sections){const workflowRows=[['Workflow','Section','Field','Value']];for(const [heading,records] of Object.entries(data.sections))for(const row of records)for(const [k,v] of Object.entries(row))workflowRows.push([row.workflow_id||'General',heading,fieldLabel(k),v]);sheets.push({name:'Workflow inventory',rows:workflowRows,widths:[18,36,28,96]});}
 sheets.push({name:'Financial scenarios',rows:financialRows(data.financial_model),widths:[48,27,27,27]});
 const scoped=data.financial_model?.scope_economics;
 if(scoped?.personal){const {time,cash}=scoped.personal;const rows=[['Personal economics','Conservative','Base','Optimistic'],['Time estimate status',time.status],['Cash estimate status',cash.status],['Missing personal time inputs',time.missing.join('; ')],['Missing personal cash inputs',cash.missing.join('; ')]];if(time.status==='ready')rows.push(['Annual recovered personal hours (not money)',...time.scenarios.map(s=>metric(s,'annual_recovered_hours_hundredths',100,5))]);if(cash.status==='ready')for(const [label,key,div,style] of [['Monthly net cash','monthly_net_cash_cents',100,3],['Year-one net cash','year_one_net_cash_cents',100,3],['Cash payback months','cash_payback_months_hundredths',100,5]])rows.push([label,...cash.scenarios.map(s=>metric(s,key,div,style))]);rows.push(['Basis','Personal time has no dollar value; exclude all business costs.']);sheets.push({name:'Personal economics',rows,widths:[52,28,28,28]});}
 if(scoped?.ventures)for(const v of scoped.ventures)sheets.push({name:'Priority venture '+v.slot,rows:financialRows(v.model),widths:[48,27,27,27]});
 if(data.financial_model?.inputs)sheets.push({name:'Financial inputs',rows:[['Input (see unit)','Customer estimate'],...Object.entries(data.financial_model.inputs).map(([k,v])=>[fieldLabel(k.replace(/^finance_/,'')),num(v/100,5)])],widths:[56,30]});
 sheets.push({name:'Evidence',rows:[['ID','Vendor','Source URL','Retrieved','Source SHA-256','Observed price fragments','Observed capability fragments'],...(data.evidence||[]).map(e=>[e.id,e.product,e.source_url,e.checked_at,e.evidence_hash,(e.price_lines||[]).join('\n'),(e.capability_lines||[]).join('\n')]),...(data.legacy_evidence_appendix?[[null,null,null,null,null,data.legacy_evidence_appendix,null]]:[])],widths:[12,22,66,28,68,70,70]});
 if(data.evidence?.some(e=>e.provenance))sheets.push({name:'Evidence provenance',rows:[['ID','Source type','Approval reference','Corroboration URL','Corroborated at','Corroboration SHA-256'],...data.evidence.filter(e=>e.provenance).map(e=>[e.id,e.provenance.source_type,e.provenance.approval_ref??'',e.provenance.corroboration_url??'',e.provenance.corroborated_at??'',e.provenance.corroboration_hash??''])]});
 if(data.evidence_claims?.length)sheets.push({name:'Evidence claim map',rows:[['Section','Workflow','Field','Evidence ID','Vendor','Exact fragment','Cost basis','Basis matches field','Source URL','Retrieved','SHA-256'],...data.evidence_claims.map(c=>[c.section,c.workflow_id,c.field,c.evidence_id,c.product,c.fragment,c.basis||'unknown',c.basis_matches_field?'Yes':'No — historical publication',c.source_url,c.checked_at,c.evidence_hash])],widths:[36,14,24,12,22,80,20,26,65,28,68]});
 if(data.llm_handoff)sheets.push({name:'LLM handoff',rows:[['Line','Private implementation handoff'],...data.llm_handoff.split('\n').map((l,i)=>[i+1,l])],widths:[12,120]});
 sheets.push({name:'Published report',rows:[['Line','Exact published report'],...data.report.split('\n').map((l,i)=>[i+1,l])],widths:[12,120]});if(data.proposal)sheets.push({name:'Approved proposal',rows:[['Line','Exact approved proposal'],...data.proposal.split('\n').map((l,i)=>[i+1,l])],widths:[12,120]});
 const files={'[Content_Types].xml':XML+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>','_rels/.rels':XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,'xl/workbook.xml':XML+`<workbook xmlns="${NS}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s,i)=>`<sheet name="${cleanXML(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`,'xl/_rels/workbook.xml.rels':XML+`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="${REL}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,'xl/styles.xml':styleXML};sheets.forEach((s,i)=>files[`xl/worksheets/sheet${i+1}.xml`]=sheetXML(s.rows,s.widths));return storedZip(files);}
// PDF uses standard PDF fonts and WinAnsi. Unsupported characters are rendered
// explicitly as U+ notation rather than silently removed. JSON/XLSX retain UTF-8.
const winAnsi=new Map([...`€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ`].map((c,i)=>[c,[128,130,131,132,133,134,135,136,137,138,139,140,142,145,146,147,148,149,150,151,152,153,154,155,156,158,159][i]]));
// Standard Helvetica/Helvetica-Bold WinAnsi advance widths; use the larger width for safe wrapping.
const glyphWidths=[1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,1000,278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,1015,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,350,556,350,278,556,500,1000,556,556,333,1000,667,333,1000,350,611,350,350,278,278,500,500,350,556,1000,333,1000,556,333,944,350,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556];
const displayWidth=s=>[...s].reduce((n,c)=>n+(glyphWidths[winAnsi.get(c)??c.codePointAt(0)]??1000),0);
// One shared segmenter: building an ICU segmenter per call cost ~90% of export time (p0-quality child timeout).
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('und',{granularity:'grapheme'}):null;
const graphemes=s=>segmenter?[...segmenter.segment(String(s))].map(x=>x.segment):[...String(s)];
function representable(c){const n=c.codePointAt(0);return (n>=32&&n<=126)||(n>=160&&n<=255)||winAnsi.has(c);}
function pdfDisplay(s){return graphemes(s).map(g=>{const normalized=g.normalize('NFC');return [...normalized].map(c=>{const n=c.codePointAt(0);if(c==='−')return '-';if(representable(c))return c;if(c==='\t')return ' ';return '[U+'+n.toString(16).toUpperCase().padStart(4,'0')+']';}).join('');}).join('');}
function pdfString(s){return '(' + [...s].map(c=>{const n=winAnsi.get(c)??c.codePointAt(0);return n>=128?'\\'+n.toString(8).padStart(3,'0'):'()\\'.includes(c)?'\\'+c:c;}).join('')+')';}
// Conservative standard font advance budget. Long unbroken
// source URLs and tokens wrap safely. Page numbers and running title are fixed.
// Wrap original code points, accounting for the width of their visible fallback.
// ActualText retains the original Unicode for supporting PDF readers; visual
// support is still limited to WinAnsi until an embedded shaping renderer exists.
function wrap(s,n){
 const out=[];
 // A pathological combining-mark cluster can exceed the entire printable
 // width. Split only such clusters, preserving all original code points.
 const chars=graphemes(s).flatMap(g=>displayWidth(pdfDisplay(g))>n?[...g]:[g]);let offset=0;
 while(offset<chars.length){
  let end=offset,width=0,lastSpace=-1;
  while(end<chars.length){
   const visible=pdfDisplay(chars[end]);
   if(end>offset&&width+displayWidth(visible)>n)break;
   width+=displayWidth(visible);end++;
   if(chars[end-1]===' '||chars[end-1]==='\t')lastSpace=end;
  }
  if(end<chars.length&&lastSpace>offset&&lastSpace-offset>=Math.floor((end-offset)/2))end=lastSpace;
  const raw=chars.slice(offset,end).join('');
  out.push({raw,display:pdfDisplay(raw)});offset=end;
 }
 return out.length?out:[{raw:'',display:''}];
}
function actualText(s){return '<FEFF'+Array.from({length:s.length},(_,i)=>s.charCodeAt(i).toString(16).padStart(4,'0')).join('').toUpperCase()+'>';}
export function unsupportedPdfCodepoints(s){
 return [...new Set(graphemes(s).flatMap(g=>[...g.normalize('NFC')]).filter(c=>!['\n','\r','\t','−'].includes(c)&&!representable(c)).map(c=>'U+'+c.codePointAt(0).toString(16).toUpperCase().padStart(4,'0')))].sort();
}
// What the customer reads (5 Dec 2026 full read of the TEST Blueprints): the delimiters of the server-owned money block
// and the source hashes are audit data (the workbook keeps both), and a bare "E3: <fragment>" citation means nothing to
// a reader, so it says where the line was seen.
const PDF_HIDDEN=/^--- (END )?SPRY FINANCIAL MODEL|^(Corroboration )?SHA-256: /;
// A cost field the writer had to leave as Unknown (no vendor price verified) reads to a buyer who typed a budget as if
// nobody listened (paid TEST batch on e064df1). Display only: the stored, hashed text keeps Unknown.
// Read of the on-ddf341c batch: "Not yet quoted" beside a Financial scenarios cost read as a contradiction to 4 of 4 buyers.
export const NOT_QUOTED='Not yet quoted by a vendor; Financial scenarios use the budget you entered until a quote arrives';
export const readableCitation=line=>line.replace(/^verification: (E\d): (.+)$/,'verification: seen on the public vendor page listed as $1 under Research evidence: "$2"').replace(/^(setup cost|recurring cost): Unknown(?: pending (?:scope|provider verification))?$/i,'$1: '+NOT_QUOTED);
export function pdfExport(data,{documentTitle=title,sectionHeadings=headings}={}){const pages=[];let page=[],y=704;const margin=54;function add(cmd){page.push(cmd);}function start(){page=[];y=704;add('0.09 0.29 0.28 rg 0 746 612 46 re f');add('BT /F2 13 Tf 1 1 1 rg 54 763 Td (SPRY  /  PRIVATE ADVISORY) Tj ET');}function finish(){add('0.73 0.81 0.80 RG 54 46 m 558 46 l S');add(`BT /F1 8 Tf 0.32 0.40 0.42 rg 54 32 Td ${pdfString('Private Blueprint  |  '+data.report_sha256.slice(0,12))} Tj ET`);add(`BT /F1 8 Tf 0.32 0.40 0.42 rg 520 32 Td (Page ${pages.length+1}) Tj ET`);pages.push(page.join('\n'));}function line(s,{size=10,bold=false,color='0.13 0.21 0.24',gap=14}={}){if(y<66){finish();start();}add(`/Span << /ActualText ${actualText(s.raw)} >> BDC BT /${bold?'F2':'F1'} ${size} Tf ${color} rg ${margin} ${y} Td ${pdfString(s.display)} Tj ET EMC`);y-=gap;}function paragraph(s,opts={}){const size=opts.size||10;for(const l of wrap(s,Math.floor(500000/size)))line(l,opts);}start();paragraph(documentTitle,{size:23,bold:true,gap:30,color:'0.09 0.29 0.28'});y-=10;paragraph('Published '+(data.published_at||'date unknown'),{size:11,gap:16});paragraph('Confidential customer deliverable',{size:11,bold:true,gap:18});paragraph('Financial projections are estimates based on customer inputs, not guaranteed savings. Exact Unicode text is available in the JSON and Excel exports.',{size:10,gap:15});const customerReport=data.report+(data.llm_handoff?'\n\n'+data.llm_handoff:'');const unsupported=unsupportedPdfCodepoints(customerReport+'\n'+(data.proposal||''));
 if(unsupported.length)paragraph('PDF visual coverage is limited. Unsupported characters are marked by code point. For exact readable Unicode, use the JSON or Excel export.',{size:10,bold:true,gap:15,color:'0.65 0.18 0.10'});
 y-=12;for(const raw of customerReport.split('\n')){if(!raw){y-=8;continue;}if(PDF_HIDDEN.test(raw))continue;const l=readableCitation(raw);if(sectionHeadings.has(l)||l===HANDOFF_TITLE||l.startsWith('Research evidence (')){if(y<125){finish();start();}y-=8;paragraph(l,{size:14,bold:true,gap:21,color:'0.09 0.29 0.28'});add(`0.73 0.81 0.80 RG ${margin} ${y+4} m 558 ${y+4} l S`);y-=4;}else if(/^\d+\. .+ record$/.test(l)||/^(CONSERVATIVE|BASE|OPTIMISTIC) \(/.test(l)){if(y<110){finish();start();}paragraph(l,{size:11,bold:true,gap:16});}else paragraph(l);}if(data.proposal){if(y<130){finish();start();}y-=16;paragraph('Approved implementation proposal',{size:14,bold:true,gap:21,color:'0.09 0.29 0.28'});for(const l of data.proposal.split('\n'))l?paragraph(l):y-=8;}if(data.owner_notes){if(y<130){finish();start();}y-=16;paragraph("Owner's notes (optional)",{size:14,bold:true,gap:21,color:'0.09 0.29 0.28'});for(const l of data.owner_notes.split('\n'))l?paragraph(l):y-=8;}finish();const objects=['<< /Type /Catalog /Pages 2 0 R >>',`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_,i)=>`${5+i*2} 0 R`).join(' ')}] >>`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];pages.forEach((p,i)=>{objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6+i*2} 0 R >>`,`<< /Length ${bytes(p).length} >>\nstream\n${p}\nendstream`);});const parts=[bytes('%PDF-1.4\n%SPRY\n')],offsets=[0];let off=parts[0].length;for(const [i,o] of objects.entries()){offsets.push(off);const p=bytes(`${i+1} 0 obj\n${o}\nendobj\n`);parts.push(p);off+=p.length;}parts.push(bytes(`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(v=>String(v).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${off}\n%%EOF\n`));return join(parts);}
export async function exportResponse(pub,answers,format){
 const mime={'llm-handoff':'text/plain; charset=utf-8',pdf:'application/pdf',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',json:'application/json; charset=utf-8','decision-zip':'application/zip','leadership-pptx':'application/vnd.openxmlformats-officedocument.presentationml.presentation'};
 need(Object.hasOwn(mime,format),400,'Invalid assessment export format.');
 const data=await publicationExport(pub,answers);if(['structured','structured_legacy'].includes(data.format))data.llm_handoff=renderLLMHandoff(data);let body,filename='SPRY-assessment.'+format;
 if(format==='llm-handoff'){need(!!data.llm_handoff,409,'Verified structured publication required for LLM handoff.');body=data.llm_handoff;filename='SPRY-LLM-implementation-handoff.txt';}else if(format==='pdf')body=pdfExport(data);else if(format==='xlsx')body=workbookExport(data);else if(format==='json')body=JSON.stringify(data,null,2);else{
  const packet=decisionDocuments(data),deck=leadershipDeck(packet,storedZip);
  if(format==='leadership-pptx'){body=deck;filename='SPRY-leadership-brief.pptx';}else{
   const files={'START-HERE.txt':['Private SPRY decision packet.',`Source report SHA-256: ${packet.meta.source_sha256}`,`Scope: ${packet.meta.scope_label}`,'All files are deterministic derivatives of a verified publication. Review and redact before sharing. No purchase, permission, approval or guaranteed outcome is established. Consult the canonical Blueprint and actual quotations before implementation.','Each memo, business case, implementation plan and procurement brief includes a printable PDF and editable text. The leadership presentation is an editable PowerPoint file.'].join('\n'),'leadership-brief.pptx':deck};
   for(const doc of packet.documents){const report=documentText(packet,doc);files[doc.id+'.txt']=report;files[doc.id+'.pdf']=pdfExport({...data,report,proposal:''},{documentTitle:doc.title,sectionHeadings:new Set(doc.groups.map(g=>g.title))});}
   const manifest={...packet.meta,derivation:'deterministic verified publication only',files:Object.fromEntries(await Promise.all(Object.entries(files).map(async([name,content])=>[name,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',content instanceof Uint8Array?content:bytes(content))),b=>b.toString(16).padStart(2,'0')).join('')])))};
   files['MANIFEST.json']=JSON.stringify(manifest,null,2);body=storedZip(files);filename='SPRY-decision-packet.zip';
  }
 }
 return new Response(body,{headers:{'Content-Type':mime[format],'Content-Disposition':`attachment; filename="${filename}"`,'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
}
