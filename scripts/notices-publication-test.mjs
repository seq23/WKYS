import assert from 'node:assert/strict';
// P4 step 6 (plan row P4: "a notice dropped -> red"): the Blueprint PDF a buyer downloads is read back at publication;
// one with a notice or the never-relax line missing, altered, repeated or out of order is refused by name, never sent.
import {exportResponse,assertNoticesPrinted} from '../server/assessment-exports.mjs';
import {pdfExport} from '../server/assessment-pdf.mjs';
import {pdfShownText} from '../server/pdf-text.mjs';
import {printedNoticeFindings,notices,NOTICE_IDS} from '../server/blueprint-notices.mjs';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {hash} from '../server/commercial.mjs';
import {pdfPages} from './pdf-read.mjs';

const report='Executive summary\nPrivate assessment (fixture).';
const pub={report,report_sha256:await hash(report),published_at:'2026-11-30T00:00:00Z',proposal:''};
// The server reader sees what the test reader sees.
{const pdf=pdfExport({report:renderStructure(structureFixture(answersFixture)),report_sha256:'a'.repeat(64),published_at:'2026-12-06T02:30:00Z',proposal:''},{preparedFor:'Fixture Holdings LLC',answers:answersFixture});
 assert.equal(pdfShownText(pdf),pdfPages(pdf).map(p=>p.join('\n')).join('\n'));
 assert.deepEqual(printedNoticeFindings(pdfShownText(pdf)),[],'a full Blueprint prints every notice');}
// The real publication path passes a whole PDF.
{const r=await exportResponse(pub,{},'pdf');assert.equal(r.status,200);}
// A renderer that drops, alters or repeats a notice is refused by name.
const lead=k=>notices({customer:'x',releaseDate:'x',version:'1',contact:'x'})[k].lead;
const drop=(k,how)=>(data,o)=>{const src=Buffer.from(pdfExport(data,o)).toString('latin1');const l=lead(k).replace(/[()\\]/g,m=>'\\'+m);assert.ok(src.includes(l),'lead drawn as text');return Buffer.from(how(src,l),'latin1');};
await assert.rejects(exportResponse(pub,{},'pdf',{pdfRender:drop(4,(s,l)=>s.replace(l,''))}),/Notice dropped from the Blueprint PDF: notice_5/,'a dropped notice lead is red');
await assert.rejects(exportResponse(pub,{},'pdf',{pdfRender:drop(8,(s,l)=>s.replace(l,l.replace('.',' (edited).')))}),/Notice dropped from the Blueprint PDF: notice_9/,'an altered notice is red');
{const pdf=pdfExport(pub,{answers:{}}),t=pdfShownText(pdf);
 assert.deepEqual(printedNoticeFindings(t+'\n'+notices({customer:'x',releaseDate:'x',version:'1',contact:'x'})[0].text).map(f=>f.id),['notice_1'],'a repeated notice is red');
 assert.throws(()=>assertNoticesPrinted(Buffer.from(Buffer.from(pdf).toString('latin1').replace(/\(Never relax[^)]*\) Tj/g,'() Tj').replace(/Door, lockbox/g,'Door'),'latin1'),{}),/access_codes_line/,'the never-relax line missing is red');}
assert.equal(NOTICE_IDS.length,11);
console.log('NOTICES_PUBLICATION_PASS: the downloaded PDF is read back; a dropped, altered or repeated notice or a missing never-relax line refuses publication by name');
