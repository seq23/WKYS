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
export function ownerProposalText(derived,{customerOwner,route,approvalLimits}={}){
 if(!derived||typeof derived!=='object'||!Array.isArray(derived.options)||derived.options.length===0)throw new Error('Review Center derived no proposal options');
 if(typeof customerOwner!=='string'||customerOwner.trim().length<3)throw new Error('customer owner name required');
 // The short buyer-facing offer (server/implementation-proposal.mjs), never the derived options reprinted in full: every
 // detail is already in the Blueprint (buyer read of a paid TEST run, 6 Dec 2026).
 const text=customerProposalText(derived,{customerOwner:customerOwner.trim(),route,approvalLimits}).trim();
 if(text.length>OWNER_PROPOSAL_MAX)throw new Error(`owner proposal ${text.length} characters, over the ${OWNER_PROPOSAL_MAX} the edit route accepts`);
 return text;
}
