// Public, local-only diagnostic context. No customer data or pricing authority.
// Scope IDs come from the existing paid-intake contract; no parallel intake engine.
import {scopes,buyers} from './assessment-questions.js';
export const contextScopes=Object.freeze(Object.entries(scopes));
export const contextBuyers=Object.freeze(Object.entries(buyers));
export const informationalTools=Object.freeze(['ai-readiness-assessment','ai-roi-calculator','build-your-ai-team','ai-ecosystem-builder','ai-time-savings-audit','industry-ai-opportunity-audit']);
const personalBoundaries=['Use non-sensitive summaries or synthetic examples; do not enter health, financial account or family records.','Draft reminders, agendas and messages for your review; do not automatically send, book or spend.','Keep your own account credentials and access under your control.'];
const businessBoundaries=['Limit the pilot to one named workflow, authorized information and a responsible reviewer.','Require explicit permission before sending customer messages, changing records, spending or publishing.','Check vendor claims and integration permissions in a test workspace before any live connection.'];
export function diagnosticContext({scope,buyer,tool}={}){
 if(!Object.hasOwn(scopes,scope)||!Object.hasOwn(buyers,buyer)||!informationalTools.includes(tool))throw Error('Choose a valid scope and role to run this diagnostic.');
 const isPersonal=scope==='personal',isCombined=scope==='combined',isMulti=scope==='multi_venture';
 const isBusiness=!isPersonal&&!isCombined;
 const boundaries=isPersonal?personalBoundaries:isCombined?[
  'Keep personal and business data in separate accounts, storage and permission scopes.',
  'No automatic messages, bookings, spending, deployment or access grants without the responsible owner’s approval.',
  'Model personal time separately from business capacity and verified avoidable expenses.'
 ]:isMulti?[
  'Choose one priority workflow in each named venture; do not pool unrelated budgets or customer records.',
  'Keep venture tenants, repositories, integrations, credentials, costs and approvals separate.',
  'Review any cross-venture digest before sharing information between businesses.'
 ]:businessBoundaries;
 const next=isPersonal?'Write a personal recurring-task checklist and pilot a draft-only reminder or priority digest.':isCombined?'Choose one personal task and one business workflow; design separate read-only pilots and review checkpoints.':isMulti?'Inventory two priority ventures independently and pilot one bounded task in each without cross-account access.':scope==='department'||scope==='division'||scope==='initiative'||scope==='portfolio_company'?'Confirm a scoped sponsor, systems owner and procurement/security approvals before testing one draft-only workflow.':'Choose one high-frequency business workflow, log the current baseline, then test five synthetic examples with a human reviewer.';
 return Object.freeze({scope,buyer,scopeLabel:scopes[scope],buyerLabel:buyers[buyer],economicsMode:isBusiness?'business_scenario':'time_only',boundaries:Object.freeze([...boundaries]),next,notCertification:true});
}
