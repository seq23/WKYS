import assert from 'node:assert/strict';
// P4 step 6 / P6 (plan row P4: "a notice dropped -> red"; design v7 R4: the notices close both PDFs): the HTML each
// volume is printed from is read back before printing; one with a notice or the never-relax line missing, altered,
// repeated or out of order is refused by name and never sent to the print Worker.
import {exportResponse,publicationExport} from '../server/assessment-exports.mjs';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {shownText} from '../server/render-records.mjs';
import {noticeFindings,neverRelaxLines,NOTICE_IDS} from '../server/blueprint-notices.mjs';
import {fixturePublication,fixtureAnswers} from './render-fixture-data.mjs';
import {captureRender} from './volume-text.mjs';

const {pub,answers}=await fixturePublication();
// Every volume a buyer can download carries all 11 notices and the never-relax line: business, individual, combined.
for(const [who,a] of [['business',answers],['individual',{...fixtureAnswers,automation_scope:'personal',buyer_family:'individual'}],['combined',{...fixtureAnswers,buyer_family:'combined'}]]){
 const {pub:p}=await fixturePublication({answers:a});
 for(const format of ['blueprint-pdf','workbook-pdf',...(who==='combined'?['personal-workbook-pdf']:[])]){
  const r=captureRender(),res=await exportResponse(p,a,format,{render:r,preparedFor:'Fixture Holdings LLC (TEST)'});
  assert.equal(res.status,200,who+' '+format);assert.equal(r.calls,1);
  const vols=blueprintVolumes(await publicationExport(p,a),{answers:a,preparedFor:'Fixture Holdings LLC (TEST)',...(format==='personal-workbook-pdf'?{lane:'personal'}:who==='combined'&&format==='workbook-pdf'?{lane:'business'}:{})});
  assert.deepEqual(noticeFindings(shownText(r.html),vols.notices),[],`${who} ${format}: every notice, in order, once, and the never-relax line`);}}

// A builder that drops, alters or repeats a notice, or the never-relax line, in either volume is refused by name and
// nothing is printed.
const tamper=(volume,how)=>(data,o)=>{const v=blueprintVolumes(data,o);return {...v,[volume]:{...v[volume],html:how(v[volume].html,v.notices)}};};
const cases=[
 ['workbook','workbook-pdf',(h,n)=>h.replace(/<p class="notice"><span class="lead">5\.[\s\S]*?<\/p>/,''),/SPRY-AI-Blueprint-Workbook\.pdf: notice_5/,'a notice dropped from the Workbook'],
 ['blueprint','blueprint-pdf',(h,n)=>h.replace(/<p class="notice"><span class="lead">9\.[\s\S]*?<\/span>/,m=>m.replace('9.','9. (edited)')),/SPRY-AI-Blueprint\.pdf: notice_9/,'a notice altered in the Blueprint'],
 ['blueprint','blueprint-pdf',(h,n)=>h.replace('</section></body>',`<p>${n[0].text}</p></section></body>`).replace('</body>',`<p>${n[0].text}</p></body>`),/notice_1/,'a repeated notice'],
 ['workbook','workbook-pdf',h=>h.split(neverRelaxLines().find(l=>l.id==='access_codes_line').text.replace(/'/g,'&#39;')).join(''),/access_codes_line/,'the never-relax line missing from the Workbook']];
for(const [volume,format,how,want,what] of cases){const r=captureRender();
 await assert.rejects(exportResponse(pub,answers,format,{render:r,build:tamper(volume,how)}),e=>e.status===500&&want.test(e.message),what+' is red');
 assert.equal(r.calls,0,what+': nothing is sent to print');}
assert.equal(NOTICE_IDS.length,11);
console.log('NOTICES_PUBLICATION_PASS: every volume (business, individual, combined) is read back before printing; a dropped, altered or repeated notice or a missing never-relax line refuses it by name and nothing is printed');

// A sourced tool suggestion is printed in the workbook, the closing notices still close it, and the stored list must match the report.
{const {outsideBlock}=await import('../server/outside-suggestion.mjs'),{createHash}=await import('node:crypto');
 const list=[{product:'Example Tool',url:'https://example.com/pricing',checked:'2026-12-01',price_lines:['$5 per month'],says:[]}];
 const report=pub.report+outsideBlock(list),sha=createHash('sha256').update(report).digest('hex');
 const p2={...pub,report,report_sha256:sha,export_json:{...pub.export_json,report_sha256:sha,outside_suggestions:list}};
 const read=async p=>JSON.stringify(blueprintVolumes(await publicationExport(p,answers),{answers}));
 assert.match(await read(p2),/workbook-tools-to-check/);assert.match(await read(p2),/Example Tool/);assert.doesNotMatch(await read(pub),/workbook-tools-to-check/);
 const res=await exportResponse(p2,answers,'workbook-pdf',{render:captureRender(),preparedFor:'Fixture Holdings LLC (TEST)'});assert.equal(res.status,200);
 await assert.rejects(async()=>publicationExport({...p2,export_json:{...p2.export_json,outside_suggestions:[]}},answers),'a stored list that does not match the report is refused');
 console.log('a sourced suggestion prints in the workbook');}
