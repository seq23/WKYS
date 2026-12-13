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
 approval_boundary:'Every invoice, refund and client email needs the owner\'s yes'};
export async function fixturePublication({n=4,answers=fixtureAnswers,mutate=d=>d}={}){
 const doc=mutate(structureFixtureV3(answers,{n}));
 const report=attachFinancialModel(renderStructure(doc),answers,{draft:true}),digest=await hash(report);
 const pub={report,report_sha256:digest,published_at:'2026-12-12T00:00:00Z',proposal:'',export_json:{version:1,report_sha256:digest,sections:doc.sections,financial_model:calculateFinancialModel(answers),financial_inputs:financialInputSnapshot(answers),evidence:[]}};
 return {pub,doc,answers,data:await publicationExport(pub,answers)};
}
