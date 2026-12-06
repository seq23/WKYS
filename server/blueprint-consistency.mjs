// Cross-section consistency, checked in code (writer quality v2, 6 Dec 2026). Five fresh buyer reads of the paid TEST
// batches found about six contradictions per Blueprint (who owns a tab, day 60 against day 90, seat counts, dollar
// figures nobody could trace) although the writer and the independent review both carried the rule in their prompts.
// Prompt rules alone did not converge, so these are refused at admission and sent back for the one repair.
// Code reads only structure the writer was told to keep exact: role names from Executive summary team_roles, the
// numbers in "day N", "N seats" and "N hours a week". Dollar figures outside the cost fields are already refused by
// the QA money check (assessment-qa.mjs), so none is checked again here. Whether a plan is good is still the model review's call.
import {ROADMAP,teamRoles,planHours} from './assessment-structure.mjs';

const OWNER_FIELDS=Object.freeze([['Prioritized opportunities','owner'],[ROADMAP,'owner'],['Build specifications','owner'],['Learning curriculum','owner'],['Ownership transfer','owner'],['Acceptance and rollback','owner'],['AI workforce blueprint','supervisor']]);
const SAME_OWNER=Object.freeze(['Build specifications','Acceptance and rollback']);
const WORDS=Object.freeze({one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,fifteen:15,twenty:20});
const SKIP=new Set(['workflow_id','fact_key','fact_quote','window','rank']);
const textOf=r=>Object.entries(r).filter(([k,v])=>!SKIP.has(k)&&typeof v==='string');
const key=s=>s.trim().toLowerCase();
const num=s=>Object.hasOwn(WORDS,s.toLowerCase())?WORDS[s.toLowerCase()]:Number(s.replaceAll(',',''));

// Every dollar amount in a text, as whole cents ("$1,500", "$52,000.00", "$2.5k", "$1M").
export function dollarAmounts(text){
 return [...String(text).matchAll(/\$\s?(\d[\d,]*(?:\.\d+)?)(?:\s?([kKmM])\b)?/g)].map(m=>Math.round(Number(m[1].replaceAll(',',''))*(m[2]?(/k/i.test(m[2])?1000:1e6):1)*100));
}
// Day numbers ("day 45", "days 31-60" gives 31), seat counts and hours-a-week figures.
const days=t=>[...t.matchAll(/\bdays?\s+(\d{1,4})\b/gi)].map(m=>Number(m[1]));
const seats=t=>[...t.matchAll(/\b(\d{1,4}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty)\s+(?:paid\s+|named\s+|user\s+)?(?:seats?|licen[cs]es?)\b/gi)].map(m=>num(m[1]));
const weeklyHours=t=>[...t.matchAll(/\b(\d{1,3}(?:\.\d+)?)\s*(?:hours?|hrs?)\s+(?:a|per|each)\s+week\b/gi)].map(m=>Number(m[1]));

// sections: a parsed version 3 document's sections. allowed.dollars: whole cents the text may name (intake answers,
// cited price lines, the Financial scenarios block); allowed.hours: hours-a-week figures from the intake answers.
// eligibleHours: the eligible hours a week entered in the intake (NaN when none). Returns [{section, issue}].
export function consistencyIssues(sections,{dollars=new Set(),hours=new Set(),eligibleHours=NaN}={}){
 const issues=[],add=(section,issue)=>{if(!issues.some(x=>x.section===section&&x.issue===issue))issues.push({section,issue});};
 const roles=new Set(teamRoles(sections['Executive summary']?.[0]?.team_roles).map(key));
 for(const [heading,field] of OWNER_FIELDS)for(const r of sections[heading]||[])if(!roles.has(key(String(r[field]??''))))add(heading,`${r.workflow_id?r.workflow_id+' ':''}${field} must be exactly one name from Executive summary team_roles`);
 const owner=Object.fromEntries((sections['Prioritized opportunities']||[]).map(r=>[r.workflow_id,key(String(r.owner??''))]));
 for(const heading of SAME_OWNER)for(const r of sections[heading]||[])if(owner[r.workflow_id]!==undefined&&key(String(r.owner??''))!==owner[r.workflow_id])add(heading,`${r.workflow_id} owner differs from its Prioritized opportunities owner`);
 const planned=Object.fromEntries((sections['Prioritized opportunities']||[]).map(r=>[r.workflow_id,planHours(r.hours_week)]));
 const total=Object.values(planned).reduce((a,b)=>a+(Number.isFinite(b)?b:0),0);
 if(Number.isFinite(eligibleHours)&&total>eligibleHours+1e-9)add('Prioritized opportunities',`hours_week adds up to ${total} hours a week, more than the ${eligibleHours} eligible hours a week entered`);
 const seatsBy={};
 for(const [heading,rows] of Object.entries(sections)){if(!Array.isArray(rows))continue;for(const r of rows){for(const [field,t] of textOf(r)){
  for(const d of days(t)){if(d<1||d>90)add(heading,`day ${d} is outside the 90-day plan (${field})`);else if(heading===ROADMAP&&Number(r.window)&&d>Number(r.window))add(heading,`${r.workflow_id||''} window ${r.window} names day ${d}`.trim());}
  if(r.workflow_id){for(const s of seats(t))(seatsBy[r.workflow_id]??=new Map()).set(s,heading);
   for(const h of weeklyHours(t))if(h!==planned[r.workflow_id]&&!hours.has(h))add(heading,`${r.workflow_id} ${field} says ${h} hours a week, not its hours_week of ${planned[r.workflow_id]}`);}
 }}}
 for(const [id,m] of Object.entries(seatsBy))if(m.size>1)for(const heading of new Set(m.values()))add(heading,`${id} names different seat or licence counts (${[...m.keys()].join(' and ')})`);
 return issues;
}
// What the text may name: every dollar amount and hours-a-week figure the intake answers contain, every price line of
// the evidence, and every dollar amount in the rendered Financial scenarios block.
export function allowedFigures(answers={},evidence=[],financialBlock=''){
 const intake=Object.values(answers).filter(v=>typeof v==='string').join('\n');
 const dollars=new Set([...dollarAmounts(intake),...evidence.flatMap(e=>(e.price_lines||[]).flatMap(dollarAmounts)),...dollarAmounts(financialBlock)]);
 // A bare number the customer typed in a money field ("2000") counts as dollars too.
 for(const [k,v] of Object.entries(answers))if(/_usd$/.test(k)&&/^\d[\d,]*(?:\.\d+)?$/.test(String(v).trim()))dollars.add(Math.round(Number(String(v).replaceAll(',',''))*100));
 const hours=new Set([...intake.matchAll(/\b(\d{1,3}(?:\.\d+)?)\b/g)].map(m=>Number(m[1])));
 return {dollars,hours};
}
