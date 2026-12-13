import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {schema,renderStructure,fieldsFor,inferVersion} from '../server/assessment-structure.mjs';
import {attachFinancialModel,financialInputSnapshot} from '../server/assessment-financial.mjs';
import {calculateFinancialModel,financialFields} from '../assets/assessment-financial.js';
import {hash} from '../server/commercial.mjs';
import {publicationExport,exportResponse} from '../server/assessment-exports.mjs';
import {decisionDocuments,documentText} from '../server/assessment-decision.mjs';
const business=Object.fromEntries(financialFields.map((f,i)=>[f.key,['100','40','50','2000','10000','500'][i]]));
const personal={personal_total_hours_week:'20',personal_eligible_hours_week:'10',personal_avoidable_cash_month_usd:'100',personal_setup_usd:'200',personal_recurring_usd:'20'};
const ventures=Object.fromEntries([1,2].flatMap(n=>Object.entries(business).map(([k,v])=>['venture'+n+'_'+k,n===2&&k==='finance_eligible_hours_week'?'20':v])));
const fixtures={personal:['Personal owner','weekly personal administration checklist','approved personal task records',personal],business:['Solo business owner','draft client project checklist','approved client project rows',business],multi_venture:['Multi-startup founder','private venture launch checklist','approved venture project records',ventures],combined:['Founder account owner','private personal and startup planning checklist','approved separate task records',{...personal,...business}],department:['Department manager','draft inspection exception checklist','approved inspection records',business],division:['Division president','draft divisional operations checklist','approved division records',business],initiative:['AI initiative sponsor','pilot adoption checklist','approved pilot feedback',business],portfolio_company:['Portfolio company COO','private operating backlog checklist','approved backlog records',business]};
const output=process.env.WKYS_DECISION_FIXTURE_DIR,results=[];
let last;
for(const [scope,[owner,goal,input,numbers]] of Object.entries(fixtures)){
 const answers={...answersFixture,goals:goal,automation_scope:scope,...numbers};const doc=structureFixture(answers);
 // Synthetic, scope-specific recommendations. A fixture is not a customer report
 // or proof that the AI can follow the policy. Keep the canonical contract.
 // The optional Suggested next workflows section is absent when the fixture lists three or more workflows.
 for(const section of schema.filter(s=>s.min&&(!s.optional&&s.since<=1||Object.hasOwn(doc.sections,s.heading))))for(const r of doc.sections[section.heading]){
  for(const k of Object.keys(r))if(!['fact_key','fact_quote','workflow_id','window'].includes(k))r[k]=r[k].replace(/Studio owner|studio owner|Owner|owner/g,owner).replace(/completed project rows|Completed project rows|selected project row|approved project row|approved source row|project row|project sheet|approved row|selected row|source row/g,input).replace(/Weekly invoice preparation|weekly invoice preparation|invoice preparation delays|invoice preparation|invoice drafts|draft invoices|draft invoice|invoice draft|invoice batch|invoice fields|invoice review|invoice completeness|invoice|Invoice/g,goal).slice(0,600);
  r.fact_quote=goal;
 }
 doc.sections['Executive summary'][0].outcome=goal;doc.sections['Executive summary'][0].strategy=`Use ${input} to prepare ${goal}; obtain ${owner} review.`;
 if(scope==='multi_venture'||scope==='combined'){
  const lane1=scope==='multi_venture'?'Priority venture 1':'Personal lane',lane2=scope==='multi_venture'?'Priority venture 2':'Business lane';
  for(const s of schema.filter(s=>Object.hasOwn(doc.sections,s.heading)&&fieldsFor(s,inferVersion(doc.sections)).includes('workflow_id'))){const rows=doc.sections[s.heading];if(['Three quick wins','Personalized prompt library'].includes(s.heading)){rows.at(-1).workflow_id='W2';rows.at(-1)[s.heading==='Three quick wins'?'action':'prompt']+=` for ${lane2} only`;continue;}const r=rows[0],k=s.heading==='Cost assumptions'?'verification':s.fields.find(k=>k!=='workflow_id');r[k]=`${lane1}: ${r[k]}`;const second={...r,workflow_id:'W2',[k]:r[k].replace(lane1,lane2)};rows.push(second);}
  doc.sections['Executive summary'][0].constraints=`Keep ${lane1} and ${lane2} access and spending separate; no cross-sharing without permission.`;
 }
 // Exercise XML escaping and raw fact omission using inert text (not markup).
 doc.sections['Executive summary'][0].strategy+=' Review A & B < C; café 東京.';
 doc.sections['Executive summary'][0].fact_quote='PRIVATE-INTAKE-QUOTE-OMITTED';
 // This marker is a literal synthetic intake fact; no raw quotes should leak.
 answers.goals=goal+' PRIVATE-INTAKE-QUOTE-OMITTED';
 const report=attachFinancialModel(renderStructure(doc),answers,{draft:true}),digest=await hash(report);
 const pub={report,report_sha256:digest,published_at:'2026-12-01T00:00:00Z',proposal:'',export_json:{version:1,report_sha256:digest,sections:doc.sections,financial_model:calculateFinancialModel(answers),financial_inputs:financialInputSnapshot(answers),evidence:[]}};
 const data=await publicationExport(pub,{automation_scope:'personal'});assert.equal(data.format,'structured');const packet=decisionDocuments(data);assert.equal(packet.meta.scope,scope);assert.equal(packet.documents.length,4);
 // The retired decision-zip and leadership-pptx downloads (P6) leave these documents as the founder cockpit's private
 // previews (server/blueprint-founder.mjs): the same text, from the verified publication only.
 const texts=Object.fromEntries(packet.documents.map(d=>[d.id+'.txt',documentText(packet,d)])),entries=new Map(Object.entries(texts));
 assert.deepEqual(decisionDocuments(data),packet,'the documents are deterministic');
 for(const [n,t] of entries)assert.doesNotMatch(t,/PRIVATE-INTAKE-QUOTE-OMITTED/,n+' never quotes the raw intake');
 assert.match(entries.get('business-case.txt'),/--- SPRY FINANCIAL MODEL v1 ---/);
 if(scope==='personal'){assert.match(entries.get('decision-memo.txt'),/260\.00 hours\/year personal time, not money/);assert.doesNotMatch(entries.get('business-case.txt'),/Gross annual capacity value/i);}
 if(scope==='multi_venture'){assert.match(entries.get('decision-memo.txt'),/Priority venture 1/);assert.match(entries.get('decision-memo.txt'),/Priority venture 2/);assert.match(entries.get('implementation-plan.txt'),/workflow id: W2/);assert.match(entries.get('decision-memo.txt'),/Do not pool estimates or permissions/);}
 if(scope==='combined')assert.match(entries.get('decision-memo.txt'),/Separate business lane/);
 if(output){const path=join(output,scope);mkdirSync(path,{recursive:true});writeFileSync(join(path,'canonical.json'),JSON.stringify(data,null,2));}
 const altered=structuredClone(pub);altered.export_json.sections['Executive summary'][0].outcome='Changed';await assert.rejects(publicationExport(altered,{}),/integrity/);last=pub;
 for(const retired of ['decision-zip','leadership-pptx'])await assert.rejects(exportResponse(pub,{},retired),e=>e.status===410,retired+' is retired');
 const proof={scope,documents:packet.documents.map(d=>d.id)};
 results.push({...proof,fixture:true,actual_ai:false});console.log(scope+': private deterministic decision documents (founder previews), source binding and tamper rejection passed');
}
await assert.rejects(exportResponse(last,{},'__proto__'),/Invalid/);
if(output)writeFileSync(join(output,'receipt.json'),JSON.stringify(results,null,2));
console.log('P1.4: all eight scope derivative cases passed; actual AI/provider execution not run.');
