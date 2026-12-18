// A hand-made TEST publication for the renderer (no client data): the P4 schema fixture with four workflows and their
// cards, verified through the real publicationExport. Shared by scripts/blueprint-render-test.mjs and
// scripts/render-fixture.mjs (the local render that writes the committed fixture PDFs and page screenshots).
import {renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel,financialInputSnapshot} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {hash} from '../server/commercial.mjs';
import {publicationExport} from '../server/assessment-exports.mjs';
import {structureFixtureV3,multiAnswersFixture} from './assessment-structure-fixture.mjs';
export const fixtureAnswers={...multiAnswersFixture,automation_scope:'business',buyer_family:'owner',
 business_scope:'Brightline Studio, a 14-person brand design studio in Memphis (TEST)',
 approval_boundary:'Every invoice, refund and client email needs the owner\'s yes',
 // The v7 intake block page 1 is worked out from (blueprint-plan.mjs pageOneFor): four TEST workflows, the owner's own
 // rate band, two outside-service cards (tile 2's hard lever) and card 1's tracked number (tile 3).
 intake_version:2,v2:{c1:'owner',c1b:'pro_services',biz_customers:'Founder-led consumer brands raising their first round, who pick us for fast, fixed-price identity work (TEST)',site_services:[{item:'Brand identity',price:'$18,000'},{item:'Website design',price:'$12,000'},{item:'Monthly design retainer',price:'$4,500 a month'}],top_offer:'Brand identity earns the most; we want more retainers (TEST)',money_mix:'repeat',o1_size:'6_15',c2:'Brightline Studio (TEST)',c13:'h4',time_back:['grow'],order:['wf_invoice','wf_status','wf_onboard','wf_timesheet'],
  wf:[{id:'wf_invoice',name:'Weekly invoice preparation',freq_n:1,freq_per:'week',minutes:'half_day',otherwise:'outside',metric:'Invoices out by Friday',good:'every invoice out by Friday noon'},
   {id:'wf_status',name:'Monthly client status reports',freq_n:12,freq_per:'week',minutes:'30',otherwise:'overtime'},
   {id:'wf_onboard',name:'New client onboarding checklist',freq_n:2,freq_per:'week',minutes:'60'},
   {id:'wf_timesheet',name:'Friday timesheet reminders',freq_n:14,freq_per:'week',minutes:'5'}]}};
export async function fixturePublication({n=4,answers=fixtureAnswers,mutate=d=>d}={}){
 const doc=mutate(structureFixtureV3(answers,{n}));
 const report=attachFinancialModel(renderStructure(doc),answers,{draft:true}),digest=await hash(report);
 const pub={report,report_sha256:digest,published_at:'2026-12-12T00:00:00Z',proposal:'',export_json:{version:1,report_sha256:digest,sections:doc.sections,financial_model:calculateFinancialModel(answers),financial_inputs:financialInputSnapshot(answers),evidence:[]}};
 return {pub,doc,answers,data:await publicationExport(pub,answers)};
}
