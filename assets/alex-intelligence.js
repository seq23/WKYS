// P1.6: bounded, explainable pre-sales discovery. Ephemeral, self-reported only.
// No identity collection, lead persistence, financial eligibility, pricing or deal approval.
export const ALEX_SCOPES=Object.freeze({
 personal:'Personal',business:'One business',multi_venture:'Multiple ventures',combined:'Personal and business',
 department:'Department',division:'Division',initiative:'AI initiative',portfolio_company:'Portfolio company'
});
export const ALEX_ROLES=Object.freeze({
 individual:'Individual',solo:'Solopreneur',owner:'Owner or CEO',division:'Division leader',functional:'Department leader',
 ai_leader:'AI transformation leader',technology:'Technology leader',pe:'Portfolio operations leader',champion:'Internal change agent'
});
const match=(q,rules)=>rules.find(([regex])=>regex.test(q))?.[1]||null;
// Assertions are not proof of budget, authority, technical feasibility or a signed scope.
export function identifyAlexSignals(text){
 const q=String(text||'').toLowerCase().slice(0,500);
 const scope=match(q,[
  [/\b(?:multiple (?:startups|ventures|businesses)|multi[- ]venture|several companies)\b/,'multi_venture'],
  [/\b(?:personal and business|both my life and (?:my )?business|personal and professional)\b/,'combined'],
  [/\b(?:portfolio company|one portfolio company)\b/,'portfolio_company'],
  [/\b(?:department|finance team|sales team|operations team|hr team|customer support team|it team)\b/,'department'],
  [/\b(?:division|business unit|regional business)\b/,'division'],
  [/\b(?:one ai (?:project|initiative)|specific (?:project|workflow)|pilot)\b/,'initiative'],
  [/\b(?:personal life|my household|just for myself|personal productivity)\b/,'personal'],
  [/\b(?:my business|one business|my company|our business|our company|small business|solopreneur|freelance)\b/,'business']
 ]);
 const role=match(q,[
  [/\b(?:pe operating partner|portfolio operations|private equity operating|portfolio value creation)\b/,'pe'],
  [/\b(?:chief ai officer|ai transformation lead|ai enablement|ai leader|caio)\b/,'ai_leader'],
  [/\b(?:cio|cto|it director|technology leader|enterprise architect|head of it)\b/,'technology'],
  [/\b(?:division president|general manager|regional manager|division leader)\b/,'division'],
  [/\b(?:cfo|coo|cro|cmo|controller|department head|director of|operations director|finance director|revops|hr director)\b/,'functional'],
  [/\b(?:chief of staff|internal champion|transformation manager|process improvement)\b/,'champion'],
  [/\b(?:founder|owner|ceo|chief executive)\b/,'owner'],
  [/\b(?:freelanc|consultant|solopreneur|one.person business)\b/,'solo'],
  [/\b(?:individual|personal use|for myself)\b/,'individual']
 ]);
 const objective=match(q,[
  [/\b(?:customer support|service desk|tickets|inbound inquiries|client questions)\b/,'customer_support'],
  [/\b(?:finance|accounting|reconcil|month.end|invoice|close process)\b/,'finance'],
  [/\b(?:sales|revops|crm|lead routing|follow.up)\b/,'revenue'],
  [/\b(?:hr|onboard|recruit|employee)\b/,'people'],
  [/\b(?:document|knowledge base|search|retrieval)\b/,'knowledge'],
  [/\b(?:workflow|automat|process|manual work|time saving)\b/,'workflow']
 ]);
 const delivery=match(q,[
  [/\b(?:do it myself|do it ourselves|build it myself|implement (?:it )?ourselves|self[- ]service|diy|just (?:a )?plan|blueprint)\b/,'self_service'],
  [/\b(?:done.for.you|build (?:it|this|everything) for (?:me|us)|implement for us|handle (?:the )?build|hand (?:us|me) the keys|no (?:time|team|capacity) to build)\b/,'done_for_you'],
  [/\b(?:custom engagement|partnership|enterprise.wide|organization.wide|multiple departments|across (?:all|several) divisions)\b/,'custom']
 ]);
 const explicitNoBuild=/\b(?:do not|don't|not) (?:want|need) (?:a )?(?:done.for.you|build.for.me|build.for.us)\b/.test(q);
 const timeline=match(q,[
  [/\b(?:urgent|asap|immediately|this week|next week)\b/,'urgent'],
  [/\b(?:30 days?|one month|this month|next month)\b/,'near_term'],
  [/\b(?:this quarter|next quarter|90 days?|three months?)\b/,'quarter'],
  [/\b(?:exploring|no rush|someday|researching)\b/,'exploring']
 ]);
 const authority=match(q,[
  [/\b(?:need board approval|awaiting procurement|need procurement to approve|need to get approval|not the decision maker|need (?:my )?boss to approve)\b/,'approval_needed'],
  [/\b(?:i approve the budget|i own the budget|i am the decision maker|i can authorize)\b/,'self_reported_sponsor']
 ]);
 const risk=/\b(?:patient records|medical diagnosis|credit decision|underwriting|legal judgement|legal judgment|autonomous hiring|safety.critical|regulated personal data)\b/.test(q)?'sensitive':null;
 const complexity=/\b(?:enterprise.wide|multiple (?:departments|teams|divisions|integrations|systems)|cross.company|multi.venture|several companies|complex legacy)\b/.test(q)?'material':null;
 const request=/\b(?:which (?:offer|package)|recommend (?:a|the) (?:package|offer)|what (?:should|do) (?:i|we) buy|best fit|which service)\b/.test(q);
 return {role,scope,objective,delivery:explicitNoBuild&&delivery==='done_for_you'?null:delivery,timeline,authority,risk,complexity,request};
}
const NEXT=Object.freeze({
 scope:'Is this for one business, a department, a division, a specific AI initiative, a portfolio company, personal use, or several ventures?',
 objective:'Which workflow or business outcome would you most like to improve? A general, non-sensitive description is enough.',
 delivery:'Would you prefer to implement from a professional plan yourself, or have SPRY build and hand over the agreed system?',
 authority:'Are you the project sponsor, or would another decision-maker or procurement team need to approve the work?',
 timeline:'Is this exploratory, a near-term priority, or tied to an external deadline?'
});
const scopeLabels=ALEX_SCOPES;
const objectives=Object.freeze({customer_support:'customer support',finance:'finance operations',revenue:'sales and revenue operations',people:'people operations',knowledge:'knowledge/document retrieval',workflow:'workflow automation'});
export function createAlexDiscovery(){
 let state={role:null,scope:null,objective:null,delivery:null,timeline:null,authority:null,risk:null,complexity:null};
 let count=0;
 return {
  reset(){state={role:null,scope:null,objective:null,delivery:null,timeline:null,authority:null,risk:null,complexity:null};count=0;},
  // `read` is the model's reading of this line (functions/api/concierge.js); without one the words decide.
  // A sensitive-decision word still stops at a person either way.
  update(question,read){
   const words=identifyAlexSignals(question);count=Math.min(12,count+1);
   const signal=read?{...read,risk:read.risk||words.risk}:words;
   for(const key of Object.keys(state))if(signal[key])state[key]=signal[key];
   const needs=state.risk?'human_review':state.delivery==='self_service'?'blueprint':state.delivery==='custom'||state.delivery==='done_for_you'&&(state.complexity==='material'||state.scope==='multi_venture'||state.scope==='combined')?'partnership_review':state.delivery==='done_for_you'?'transformation_review':'undetermined';
   // Recommendations are advisory: payment, permission, cost, security, feasibility and contract checks happen elsewhere.
   const recommendation=needs==='partnership_review'?'partnership':needs==='transformation_review'?'transformation':needs==='blueprint'?'blueprint':null;
   const known=['scope','objective','delivery','authority','timeline'].filter(k=>state[k]);
   const missing=['scope','objective','delivery','authority','timeline'].find(k=>!state[k]);
   const questionToAsk=count<=10&&missing?NEXT[missing]:null;
   const summary=[state.scope&&scopeLabels[state.scope],state.objective&&objectives[state.objective],state.delivery==='self_service'?'self-implementation':state.delivery==='done_for_you'?'done-for-you':state.delivery==='custom'?'custom delivery':null].filter(Boolean).join(' · ');
   const explanation=needs==='human_review'?'This may involve a sensitive or regulated decision. It needs human scoping before any implementation recommendation.':
    needs==='partnership_review'?'A broader or customized scope may call for Partnership review. The starting price is public; an exact quote requires human-approved scope and pricing.':
    needs==='transformation_review'?'A bounded done-for-you build may fit Transformation, but feasibility, authorization, dependencies, cost and written scope must be checked first. A Blueprint purchase is not required.':
    needs==='blueprint'?'The standalone Blueprint is a professional implementation plan you can use yourself. It is not a prerequisite for an implementation inquiry.':
    'The Blueprint is the hero planning offer; you can also inquire directly about done-for-you Transformation or custom Partnership. Tell me your scope and preferred delivery path to narrow the options.';
   return Object.freeze({route:needs,offer:recommendation,summary:summary||'Scope and delivery preference not established',explanation,
    question:questionToAsk,observedFields:known.length,role:state.role?ALEX_ROLES[state.role]:null,
    ownerApprovalRequired:needs!=='blueprint',eligibilityConfirmed:false,customQuoteCents:null,version:'alex-p1.6-v1'});
  },
  snapshot(){return {...state};}
 };
}
