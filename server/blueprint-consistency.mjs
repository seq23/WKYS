// Cross-section consistency, checked in code (writer quality v2, 6 Dec 2026). Five fresh buyer reads of the paid TEST
// batches found about six contradictions per Blueprint (who owns a tab, day 60 against day 90, seat counts, dollar
// figures nobody could trace) although the writer and the independent review both carried the rule in their prompts.
// Prompt rules alone did not converge, so these are refused at admission and sent back for the one repair.
// Code reads only structure the writer was told to keep exact: role names from Executive summary team_roles, the
// numbers in "day N", "N seats" and "N hours a week". Dollar figures outside the cost fields are already refused by
// the QA money check (assessment-qa.mjs), so none is checked again here. Whether a plan is good is still the model review's call.
import {ROADMAP,FIRST_WEEKS,SITUATION,FINISHED,teamRoles,planHours,buyerFamily} from './assessment-structure.mjs';
import {need} from './funnel.mjs';

const OWNER_FIELDS=Object.freeze([['Prioritized opportunities','owner'],[FIRST_WEEKS,'owner'],[ROADMAP,'owner'],['Build specifications','owner'],['Learning curriculum','owner'],['Ownership transfer','owner'],['Acceptance and rollback','owner'],['AI workforce blueprint','supervisor']]);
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
const weeklyHours=t=>[...t.matchAll(/\b(\d{1,3}(?:\.\d+)?)(?:\s*(?:[-–—]|to)\s*(\d{1,3}(?:\.\d+)?))?\s*(?:hours?|hrs?)(?:\s+(?:a|per|each)\s+week|\/(?:week|wk))\b/gi)].map(m=>{const lo=Number(m[1]),hi=m[2]!==undefined?Number(m[2]):lo;return {lo:Math.min(lo,hi),hi:Math.max(lo,hi)};});

// sections: a parsed version 3 document's sections. allowed.dollars: whole cents the text may name (intake answers,
// cited price lines, the Financial scenarios block); allowed.hours: hours-a-week figures from the intake answers.
// eligibleHours: the eligible hours a week entered in the intake (NaN when none). Returns [{section, issue}].
export function consistencyIssues(sections,{dollars=new Set(),hours=new Set(),eligibleHours=NaN,answers={}}={}){
 const issues=[],add=(section,issue)=>{if(!issues.some(x=>x.section===section&&x.issue===issue))issues.push({section,issue});};
 const isPe=buyerFamily(answers)==='pe';
 const roles=new Set(teamRoles(sections['Executive summary']?.[0]?.team_roles).map(key));
 for(const [heading,field] of OWNER_FIELDS)for(const r of sections[heading]||[])if(!roles.has(key(String(r[field]??''))))add(heading,`${r.workflow_id?r.workflow_id+' ':''}${field} must be exactly one name from Executive summary team_roles`);
 // A workflow's Build and Acceptance owners must be its Prioritized owner: refused earlier by validateAssessmentQuality.
 const planned=Object.fromEntries((sections['Prioritized opportunities']||[]).map(r=>[r.workflow_id,planHours(r.hours_week)]));
 const total=Object.values(planned).reduce((a,b)=>a+(Number.isFinite(b)?b:0),0);
  // First five weeks (version 4): each week's hours fit the eligible hours a week the buyer entered.
 // An ai_leader's cost per run (the one place a dollar amount is allowed outside the cost fields): each amount is a figure
 // the intake, the evidence price lines or Financial scenarios holds, or the result of the arithmetic shown (after "= ").
 for(const r of sections[SITUATION]||[])if(r.kind==='cost_per_run'){const shown=new Set([...String(r.body).matchAll(/=\s*(\$\s?\d[\d,]*(?:\.\d+)?)/g)].flatMap(m=>dollarAmounts(m[1])));for(const c of dollarAmounts(r.body))if(!dollars.has(c)&&!shown.has(c))add(SITUATION,`cost_per_run names $${(c/100).toFixed(2)}, which is no supplied price and no shown result`);}
 if(Number.isFinite(eligibleHours))for(const r of sections[FIRST_WEEKS]||[]){const h=planHours(r.hours);if(h>eligibleHours+1e-9)add(FIRST_WEEKS,`week ${r.week} plans ${h} hours, more than the ${eligibleHours} eligible hours a week entered`);}
 if(Number.isFinite(eligibleHours)&&total>eligibleHours+1e-9)add('Prioritized opportunities',`hours_week adds up to ${total} hours a week, more than the ${eligibleHours} eligible hours a week entered`);
 const EXAMPLE_FIELDS=new Set(['deliverable','example_input','expected_output']);
 const seatsBy={};
 for(const [heading,rows] of Object.entries(sections)){if(!Array.isArray(rows))continue;for(const r of rows){for(const [field,t] of textOf(r)){
  const maxDay=isPe||(heading===SITUATION&&r.kind==='portco_100_day')?100:90;
  for(const d of days(t)){if(d<1||d>maxDay)add(heading,`day ${d} is outside the ${maxDay}-day plan (${field})`);else if(heading===ROADMAP&&Number(r.window)&&d>Number(r.window))add(heading,`${r.workflow_id||''} window ${r.window} names day ${d}`.trim());}
  if(r.workflow_id&&!(heading===FINISHED&&EXAMPLE_FIELDS.has(field))){for(const s of seats(t))(seatsBy[r.workflow_id]??=new Map()).set(s,heading);
   for(const h of weeklyHours(t)){const p=planned[r.workflow_id];const inRange=Number.isFinite(p)&&p>=h.lo-1e-9&&p<=h.hi+1e-9;const fromIntake=h.lo===h.hi?hours.has(h.lo):(hours.has(h.lo)&&hours.has(h.hi));if(!inRange&&!fromIntake)add(heading,`${r.workflow_id} ${field} says ${h.lo===h.hi?h.lo:`${h.lo}-${h.hi}`} hours a week, not its hours_week of ${p}`);}}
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

// Page 1 (elevation spec, 6 Dec 2026): the one-page answer must equal the money section. pageOneFigures builds it from the
// same base case; this reads the BASE lines the reader sees in Financial scenarios (the rendered block) and refuses a page
// 1 whose hours, value, running cost or payback differ, or whose top three and first Monday differ from the sections.
const parseMoney=t=>Number(String(t).replace(/[$,]/g,''));
const parseHours=t=>Number(String(t).replace(/,/g,''));
export function pageOneIssues(page,block,sections={}){
 const issues=[];if(!page||typeof page!=='object')return ['page 1 figures missing'];
 if(page.personal){
  const pBase=/\nbase: ([\d,.]+) hours?\/year at \d+% assumed realization\./.exec(String(block));
  if(!pBase)return ['Financial scenarios has no personal base case to match page 1 against'];
  const hoursYear=parseHours(pBase[1]);
  if(Math.abs(page.hours_month-hoursYear/12)>0.006)issues.push(`hours_month ${page.hours_month} is not ${hoursYear} hours a year / 12`);
  const top=(sections['Prioritized opportunities']||[]).slice(0,3).map(r=>r.workflow_id);
  if(JSON.stringify((page.top||[]).map(t=>t.id))!==JSON.stringify(top))issues.push(`top workflows ${(page.top||[]).map(t=>t.id).join(',')} are not ${top.join(',')}`);
  const first=sections['Executive summary']?.[0]?.first_monday;if(typeof first==='string'&&page.first_monday!==first.trim())issues.push('first_monday is not the Executive summary first_monday');
  return issues;
 }
 const base=/\nBASE \(\d+% assumed realization\)\nAnnual freed capacity: ([\d,.]+) hours?; gross annual capacity value: (\$[\d,.]+) \(not cash\)\.\nMonthly avoidable cash: (\$[\d,.]+); incremental recurring cost: (\$[\d,.]+);[^\n]*\nAnnual avoidable cash: (\$[\d,.]+); year-one total investment including recurring costs: (\$[\d,.]+);/.exec(String(block));
 if(!base)return ['Financial scenarios has no base case to match page 1 against'];
 const [hoursYear,valueYear,,monthly,cashYear,yearOne]=[parseHours(base[1]),...base.slice(2).map(parseMoney)];
 if(Math.abs(page.hours_month-hoursYear/12)>0.006)issues.push(`hours_month ${page.hours_month} is not ${hoursYear} hours a year / 12`);
 if(Math.abs(page.value_month_usd-valueYear/12)>0.5)issues.push(`value_month_usd ${page.value_month_usd} is not ${valueYear} a year / 12`);
 if(Math.abs(page.new_cost_month_usd-monthly)>0.005)issues.push(`new_cost_month_usd ${page.new_cost_month_usd} is not the ${monthly} incremental recurring cost`);
 const weekly=(valueYear+cashYear-12*monthly)/52,covers=1500+(yearOne-12*monthly),payback=weekly>0?Math.ceil(covers/weekly-1e-9):null;
 if(payback===null?page.payback_weeks!==null:Math.abs((page.payback_weeks??-99)-payback)>1)issues.push(`payback_weeks ${page.payback_weeks} is not ${payback} from the base case`);
 const top=(sections['Prioritized opportunities']||[]).slice(0,3).map(r=>r.workflow_id);
 if(JSON.stringify((page.top||[]).map(t=>t.id))!==JSON.stringify(top))issues.push(`top workflows ${(page.top||[]).map(t=>t.id).join(',')} are not ${top.join(',')}`);
 const first=sections['Executive summary']?.[0]?.first_monday;if(typeof first==='string'&&page.first_monday!==first.trim())issues.push('first_monday is not the Executive summary first_monday');
 return issues;
}
export function assertPageOne(page,block,sections){const issues=pageOneIssues(page,block,sections);need(!issues.length,502,'Page 1 differs from Financial scenarios: '+issues.join('; ')+'.');return page;}
