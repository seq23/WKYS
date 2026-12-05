// The owner's implementation proposal for the acceptance run. In the Review Center the owner reads the derived
// proposal (an object: one option per workflow) and types the offer into a text box; the edit route stores text only.
// The acceptance run stands in for her: it writes the derived options out as text and adds the parts only the owner
// decides (price, schedule, named owners, training, defect correction), exactly as she would before release.
export const OWNER_PROPOSAL_MAX=20000;
const one=s=>String(s??'').replace(/\s+/g,' ').trim();
export function ownerProposalText(derived,{customerOwner}){
 if(!derived||typeof derived!=='object'||!Array.isArray(derived.options)||derived.options.length===0)throw new Error('Review Center derived no proposal options');
 if(typeof customerOwner!=='string'||customerOwner.trim().length<3)throw new Error('customer owner name required');
 const lines=['Implementation proposal (TEST acceptance run, synthetic studio)',
  'This is the optional done-for-you offer: the Blueprint is a plan your own team can follow, and here SPRY builds that same plan for you instead.',
  `Customer owner: ${customerOwner.trim()}, who approves each stage, provides access and signs acceptance. Delivery owner: the SPRY founder, who leads the build and handover.`,
  'Price: the standard Transformation price is $10,000 USD. The paid Blueprint credit of $1,500 applies once, so $8,500 USD is due on acceptance through the secure checkout. Third-party subscriptions are not included and are paid by the customer directly. The signed implementation agreement governs; nothing here is binding until both parties sign it.',
  'Schedule: week 1 kickoff, access and permissions; weeks 2 and 3 build; week 4 acceptance tests run with the customer owner; week 5 handover and training. Dates are confirmed at kickoff.',
  `Training and handover: two 60-minute recorded sessions for ${customerOwner.trim()} and anyone they name, plus the run instructions named under each workflow. The customer owns every file and account; any access SPRY was given is removed at handover.`,
  'Defect correction: for 30 days after acceptance, SPRY corrects any defect against the acceptance tests below at no extra charge. New scope needs a written change.',''];
 for(const o of derived.options){
  lines.push(`Workflow ${one(o.workflow_id)} (${one(o.approach)})`,
   `Alternatives considered: ${one(o.alternatives)}`,`Approach and tradeoffs: ${one(o.tradeoffs)}`,`Verification required before build: ${one(o.verification_required)}`,
   `Deliverables: ${one(o.deliverables)}`,`Excluded: ${one(o.exclusions)}`,`Customer dependencies: ${one(o.dependencies)}`,
   `Account permissions: ${one(o.account_permissions)}`,`Responsibilities: ${one(o.responsibilities)}`,`Effort assumptions (not yet verified): ${one(o.effort_assumptions)}`,
   `Security: ${one(o.security)}`,`Acceptance tests: ${one(o.acceptance_tests)}`,`Rollback and recovery: ${one(o.rollback)}`,`Deployment and ownership handover: ${one(o.deployment_handover)}`,'');
 }
 const text=lines.join('\n').trim();
 if(text.length>OWNER_PROPOSAL_MAX)throw new Error(`owner proposal ${text.length} characters, over the ${OWNER_PROPOSAL_MAX} the edit route accepts`);
 return text;
}
