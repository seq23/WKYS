// Public, deterministic *advisory* package finder. Never assesses private costs,
// authorizes an implementation, issues quotes or changes checkout eligibility.
export const scopes = Object.freeze([
 ['personal','Personal systems'],['business','One business'],['multi_venture','Multiple ventures'],
 ['combined','Personal and business'],['department','One department'],['division','One division'],
 ['initiative','One AI initiative'],['portfolio_company','One portfolio company']
]);
export const questions = Object.freeze([
 ['scope','Which scope needs help?',scopes],
 ['ownership','How would you prefer to implement?',[['','Choose one'],['done_for_you','Have WKYS build it and hand over the keys'],['self_service','Use a professional plan and implement it myself'],['unknown','Not decided yet']]],
 ['workflows','How many distinct workflows need implementation?',[['','Choose one'],['one','One'],['two_three','Two or three'],['four_plus','Four or more'],['unknown','Not yet defined']]],
 ['teams','How many teams or independently operated businesses are involved?',[['','Choose one'],['one','One'],['multiple','Multiple'],['unknown','Not yet defined']]],
 ['integrations','What would implementation require?',[['','Choose one'],['standard','Existing tools or documented integrations'],['custom','Custom software, complex integrations or major migrations'],['unknown','Not assessed']]],
 ['access','Can the decision-maker authorize the proposed accounts and work?',[['','Choose one'],['yes','Yes, for the defined scope'],['pending','Not yet; approvals are pending'],['unknown','Not sure']]],
 ['safety','Which boundary best describes the project?',[['','Choose one'],['ordinary','Ordinary business workflows with human oversight'],['sensitive','Regulated, sensitive or safety-critical decisions'],['unknown','Not yet assessed']]],
 ['budget','Which implementation budget is realistic, excluding subscriptions?',[['','Choose one'],['blueprint','Only planning or less than $10,000'],['transformation','Around $10,000'],['partnership','$25,000 or more'],['unknown','Not decided']]],
]);
const allowed = Object.fromEntries(questions.map(([id,,opts])=>[id,new Set(opts.map(x=>x[0]).filter(Boolean))]));
const conclusion = (route,reasons,flags=[])=>Object.freeze({route,reasons,flags,advisory:true});
export function recommendPackage(input){
 if (!input||typeof input!=='object'||Array.isArray(input)) throw Error('Answer each question to view a recommendation.');
 for(const [field,options] of Object.entries(allowed))if(!options.has(input[field]))throw Error('Please select an answer for every package question.');
 const unexplored=['unknown'].some(x=>[input.ownership,input.workflows,input.teams,input.integrations,input.access,input.safety,input.budget].includes(x));
 if (input.ownership==='self_service')return conclusion('blueprint',['You prefer to implement independently. The standalone Blueprint gives you specifications and a practical roadmap.'],['Independent implementation is not verified by a free diagnostic.']);
 if (input.access!=='yes'||input.safety!=='ordinary')return conclusion('blueprint',['Required authorization or risk boundaries are unresolved. Start with an advisory Blueprint before discussing implementation.'],['No automatic approval or quote; sensitive and safety-critical use cases may be unsuitable.']);
 if (unexplored||input.ownership!=='done_for_you')return conclusion('blueprint',['Key delivery decisions are not yet defined; the Blueprint can establish scope, dependencies and viable choices.'],['Implementation eligibility and costs remain unverified.']);
 if (input.budget==='blueprint')return conclusion('blueprint',['The stated budget does not support either advertised implementation starting point. The $1,500 Blueprint is useful independently.'],['No implementation commitment.']);
 const complex=input.workflows==='four_plus'||input.teams==='multiple'||input.integrations==='custom';
 if (complex)return conclusion('partnership',['The stated multi-workflow, multi-team or custom integration complexity calls for individually scoped Partnership review.'],['Partnership starts at $25,000, but no custom price, schedule or authorization is calculated by this tool.','A smaller scope would require its own assessment.']);
 return conclusion('transformation',['A bounded project involving one team, one to three workflows and known integration boundaries may fit Transformation review.'],['$10,000 Transformation is a preliminary possibility only; independently supported scope, costs, approvals and contract are still required.','30 days is a target for accepted, eligible scopes, not a guarantee.']);
}
export const packageDisplay=Object.freeze({
 blueprint:{title:'Begin with the $1,500 Blueprint',url:'/ai-opportunity-assessment',button:'Start the $1,500 Blueprint'},
 transformation:{title:'Potential fit: $10,000 Transformation',url:'/30-day-ai-implementation',button:'Explore the $10,000 Transformation'},
 partnership:{title:'Potential fit: Partnership scoping review',url:'/90-day-ai-engagement',button:'Explore custom Partnership from $25,000'}
});
