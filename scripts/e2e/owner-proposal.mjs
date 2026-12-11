// The owner's implementation proposal for the acceptance run. In the Review Center the owner reads the derived
// proposal (an object: one option per workflow) and types the offer into a text box; the edit route stores text only.
// The acceptance run stands in for her with the short offer the server writes from the derived options.
import {customerProposalText} from '../../server/implementation-proposal.mjs';
export const OWNER_PROPOSAL_MAX=20000;
export function extractCustomerOwner(ownership,contactName=''){
 const text=typeof ownership==='string'?ownership.trim():'';
 if((text.match(/\bowns\b/gi)||[]).length>1)return 'You';
 const m=/^(The )?(.{2,60}?) owns /.exec(text);
 if(m)return m[1]?'the '+m[2]:m[2];
 const clean=typeof contactName==='string'?contactName.trim():'';
 if(clean&&!/^synthetic\b/i.test(clean))return clean;
 return 'You';
}
export function ownerProposalText(derived,{customerOwner,route,approvalLimits,family}={}){
 if(!derived||typeof derived!=='object'||!Array.isArray(derived.options)||derived.options.length===0)throw new Error('Review Center derived no proposal options');
 if(typeof customerOwner!=='string'||customerOwner.trim().length<3)throw new Error('customer owner name required');
 // The short buyer-facing offer (server/implementation-proposal.mjs), never the derived options reprinted in full: every
 // detail is already in the Blueprint (buyer read of a paid TEST run, 6 Dec 2026).
 const text=customerProposalText(derived,{customerOwner:customerOwner.trim(),route,approvalLimits,family}).trim();
 if(text.length>OWNER_PROPOSAL_MAX)throw new Error(`owner proposal ${text.length} characters, over the ${OWNER_PROPOSAL_MAX} the edit route accepts`);
 return text;
}
// Paid TEST p11 on b4cdbc9 (11 Dec 2026): owner QA flagged one Cost assumptions record and the paid run ended there. As the
// owner does in the Review Center, report findings that name a Blueprint section get ONE repair round: each named section
// is regenerated with its finding as the instruction (admin/blueprints/regenerate), applied as a new revision
// (admin/blueprints/edit), and QA runs once more; its verdict stands. Proposal findings and findings naming no section
// (Global) are not regenerated: the proposal is written by code, and a whole-plan rewrite is the founder's call.
// The database allows two editorial regenerations per assessment revision (spry_reserve_assessment_provider, every
// migration since p1-4a): past two named sections the round regenerates the first two in finding order and QA judges the
// rest, never a third request the database would refuse mid-run.
export const REGENERATIONS_PER_REVISION=2;
export async function ownerQaWithRepair(post,{client,rev,editable}){
 const runQa=r=>post('qa',{client_id:client,revision:r});
 const qa=await runQa(rev);if(qa.ok||qa.proposal_flagged)return {qa,rev,repaired:[]};
 const findings=Array.isArray(qa.findings)?qa.findings:[],named=[...new Set(findings.map(f=>f?.section).filter(s=>editable.has(s)))].slice(0,REGENERATIONS_PER_REVISION);
 if(!named.length)return {qa,rev,repaired:[]};
 for(const section of named){
  const issue=findings.filter(f=>f.section===section).map(f=>String(f.issue||'')).join(' ').replace(/[<>\u0000-\u001f]/g,' ');
  const regenerated=await post('regenerate',{client_id:client,revision:rev,section,instructions:('Owner QA finding: '+issue).slice(0,450)});
  const edited=await post('edit',{client_id:client,revision:rev,sections:regenerated.proposed_sections,note:'Owner QA repair round: '+section});
  rev=Number(edited.revision?.revision??edited.revision);
 }
 return {qa:await runQa(rev),rev,repaired:named};
}
