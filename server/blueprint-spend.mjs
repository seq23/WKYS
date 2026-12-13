// The per-Blueprint AI spend ceiling (frozen v7 design PD22, R16; plan ambiguity 2, coordinator ruling 12 Dec 2026).
// R16 (her ruling 11 Dec 2026): the ceiling is 2x the most expensive Blueprint the engine can produce, computed from the
// engine's own caps. The amount is HER money call at step 4 (the per-Blueprint ceiling against the Claude workspace's
// monthly cap), so it is ONE setting: data/engine-settings.json blueprint_spend_ceiling_usd. Left null, it is the plan's
// reading (2x the computed worst case); a number she sets replaces it. Nothing here spends money: it only decides when a
// Blueprint run stops.
import {AssessmentJobError} from './assessment-jobs.mjs';
import {CALL_CAPS,JOB_CALLS_MAX,MESSAGE_MAX,WORKFLOW_MAX} from './blueprint-limits.mjs';
import {CLAUDE_WRITER_MAX_OUTPUT,REVIEW_MAX_OUTPUT,MODEL_MAX_OUTPUT,roleForPurpose} from './ai-providers.mjs';
import {TRADE_MAX_TOKENS} from './trade-route.mjs';
import {MAX_SETS} from './trade-step.mjs';
import settings from '../data/engine-settings.json' with {type:'json'};

// Route rates in microdollars per token, as the switch-on script seals them (scripts/activation/shared-wkys.mjs WRITER
// and CHECKER; scripts/blueprint-spend-test.mjs fails if they drift). The research and trade calls run on cheaper routes;
// they are priced here at the writer's rates, an upper bound that needs no unread price.
export const RATES=Object.freeze({writer:Object.freeze({input:4,output:20}),checker:Object.freeze({input:4,output:18})});
// Grounding with Google Search: $35 per 1,000 grounded prompts (ai.google.dev pricing, "Pricing for tools", read 12 Dec 2026).
export const GROUNDED_PROMPT_MICROUSD=35000;
// The largest input any call can reserve: the database reserves the message's bytes plus 1,024 as tokens
// (server/assessment-metering.mjs), and MESSAGE_MAX bounds a message.
export const MAX_INPUT_TOKENS=MESSAGE_MAX+1024;
// Trade step (PD82): MAX_SETS question sets per block, each a question call and a normaliser call; a business has at
// most one block per venture, bounded here by the 15 planned workflows (every workflow is tagged to one venture).
export const TRADE_BLOCKS_MAX=WORKFLOW_MAX;
const TRADE_INPUT_TOKENS=64000;
// Research (PD41, PD83; server/trade-research.mjs): per lane the first set, two retries and the second set.
export const RESEARCH_CALLS_PER_LANE=4;
const RESEARCH_OUTPUT_TOKENS=4096,RESEARCH_INPUT_TOKENS=16000;

const call=(rate,input,output)=>input*rate.input+output*rate.output;
const WRITER_PURPOSES=['generation','generation_part','repair','research_analysis'];
const outputFor=p=>p==='research_analysis'?MODEL_MAX_OUTPUT:CLAUDE_WRITER_MAX_OUTPUT;

// The most expensive run the caps allow, in microdollars, with its parts. The job limit (R10) bounds the writer and
// check calls together, so the worst case takes the JOB_CALLS_MAX dearest calls the per-attempt caps allow over three
// attempts; then adds the trade step, research and one revision (a second full job on the revision's own cap, PD67).
export function worstCase(){
 const each=[];
 for(let attempt=0;attempt<3;attempt++)for(const [p,n] of Object.entries(CALL_CAPS))for(let i=0;i<n;i++)
  each.push(WRITER_PURPOSES.includes(p)?call(RATES.writer,MAX_INPUT_TOKENS,outputFor(p)):call(RATES.checker,MAX_INPUT_TOKENS,REVIEW_MAX_OUTPUT));
 each.sort((a,b)=>b-a);
 const job=each.slice(0,JOB_CALLS_MAX).reduce((a,b)=>a+b,0);
 const trade=TRADE_BLOCKS_MAX*MAX_SETS*2*call(RATES.writer,TRADE_INPUT_TOKENS,TRADE_MAX_TOKENS);
 const research=TRADE_BLOCKS_MAX*RESEARCH_CALLS_PER_LANE*(call(RATES.writer,RESEARCH_INPUT_TOKENS,RESEARCH_OUTPUT_TOKENS)+GROUNDED_PROMPT_MICROUSD);
 const revision=job;
 const total=job+trade+research+revision;
 return Object.freeze({job_microusd:job,trade_microusd:trade,research_microusd:research,revision_microusd:revision,total_microusd:total});
}
// The plan's reading (R16): 2x the worst case, in whole dollars, rounded up.
export const planCeilingUsd=()=>Math.ceil(2*worstCase().total_microusd/1e6);

// The one setting. null or absent = the plan's reading; a positive number = her amount. Anything else is refused by
// name, so a typo never becomes "no ceiling".
export function ceilingUsd(s=settings){
 const v=s?.blueprint_spend_ceiling_usd;
 if(v===null||v===undefined)return planCeilingUsd();
 if(typeof v!=='number'||!Number.isFinite(v)||v<=0||v>100000)throw new Error('ENGINE_SETTING_INVALID blueprint_spend_ceiling_usd');
 return v;
}
export const ceilingMicrousd=(s=settings)=>Math.round(ceilingUsd(s)*1e6);

// The daily ceiling holds at least one worst-case order at the setting (PD22: "at least 2x the worst case per order").
export const dailyFloorMicrousd=(s=settings)=>ceilingMicrousd(s);

// The stored database ceiling (spry_ai_budget.assessment_microusd) must be at least the setting. A short or unread
// row is named, never treated as fine.
export function storedCeilingFinding(stored,s=settings){
 const n=Number(stored);
 if(stored===null||stored===undefined||stored===''||!Number.isSafeInteger(n))return {ok:false,code:'SPEND_CEILING_UNREAD'};
 const want=ceilingMicrousd(s);
 return n>=want?{ok:true,code:null}:{ok:false,code:'SPEND_CEILING_BELOW_SETTING',stored:n,want};
}

// The named stop: before a call reserves, the Blueprint's spend so far plus that call's reservation must fit the
// ceiling. Past it the run stops as BLUEPRINT_SPEND_CEILING (the draft goes to the founder queue, R10); never a quiet
// pass, never a cheaper or free model.
export function assertUnderCeiling(spentMicrousd,nextMicrousd,s=settings){
 const spent=Number(spentMicrousd),next=Number(nextMicrousd),cap=ceilingMicrousd(s);
 if(!Number.isFinite(spent)||!Number.isFinite(next)||spent<0||next<0)
  throw new AssessmentJobError('BLUEPRINT_SPEND_CEILING','Blueprint spend unknown; the run stops before the next AI call.');
 if(spent+next>cap)throw new AssessmentJobError('BLUEPRINT_SPEND_CEILING',`Blueprint AI spend would pass the per-Blueprint ceiling (${(spent+next)/1e6} > ${cap/1e6} USD).`);
 return cap-spent-next;
}

// The reservation one call makes, in microdollars, at the route rates above (a review purpose at the checker's rate,
// every other purpose at the writer's, the dearer). Tokens are what the database reserves: the message bytes plus 1,024
// in, the route's max output out (server/assessment-metering.mjs). An unreadable count is no number (assertUnderCeiling
// then stops the run).
export function callMicrousd(purpose,input,output){
 const i=Number(input),o=Number(output);
 if(!Number.isFinite(i)||!Number.isFinite(o)||i<0||o<0)return NaN;
 return call(roleForPurpose(purpose)==='independent_review'?RATES.checker:RATES.writer,i,o);
}
