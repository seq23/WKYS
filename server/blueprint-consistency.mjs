// Cross-section consistency, checked in code (writer quality v2, 6 Dec 2026).
// Code checks only structured fields: role names from Executive summary team_roles, cost_per_run dollar figures,
// and hours arithmetic totals. Semantic prose consistency (days, seats, narrative hours) is the independent model review's call.
import {ROADMAP,FIRST_WEEKS,SITUATION,teamRoles,planHours,personalHours} from './assessment-structure.mjs';
import {need} from './funnel.mjs';
// Week 1 holds the one setup (frozen design v7 PD116: about one to two working days) on top of the weekly hours.
export const SETUP_ROOM_HOURS=16;

const OWNER_FIELDS=Object.freeze([['Prioritized opportunities','owner'],[FIRST_WEEKS,'owner'],[ROADMAP,'owner'],['Build specifications','owner'],['Learning curriculum','owner'],['Ownership transfer','owner'],['Acceptance and rollback','owner'],['AI workforce blueprint','supervisor']]);
const key=s=>s.trim().toLowerCase();

// Every dollar amount in a text, as whole cents ("$1,500", "$52,000.00", "$2.5k", "$1M").
// One pattern for a money figure, "$" or "USD" (code's own sentences write "USD 125"): every money reader uses it.
export const MONEY_SOURCE=String.raw`(?:\$|\bUSD)\s?(\d[\d,]*(?:\.\d+)?)(?:\s?([kKmM])\b)?`;
// A count of people or seats as written, at any size, with or without its commas; countValue reads it.
export const COUNT=String.raw`(?<![\w,.])(\d{1,3}(?:,\d{3})+|\d+)`;
export const countValue=s=>Number(String(s).replaceAll(',',''));
export function dollarAmounts(text){
 return [...String(text).matchAll(new RegExp(MONEY_SOURCE,'g'))].map(m=>Math.round(Number(m[1].replaceAll(',',''))*(m[2]?(/k/i.test(m[2])?1000:1e6):1)*100));
}

// sections: a parsed version 3 document's sections. allowed.dollars: whole cents the text may name (intake answers,
// cited price lines, the Costs and capacity block).
// eligibleHours: the eligible hours a week entered in the intake (NaN when none). Returns [{section, issue}].
export function consistencyIssues(sections,{dollars=new Set(),eligibleHours=NaN}={}){
 const issues=[],add=(section,issue)=>{if(!issues.some(x=>x.section===section&&x.issue===issue))issues.push({section,issue});};
 const roles=new Set(teamRoles(sections['Executive summary']?.[0]?.team_roles).map(key));
 for(const [heading,field] of OWNER_FIELDS)for(const r of sections[heading]||[])if(!roles.has(key(String(r[field]??''))))add(heading,`${r.workflow_id?r.workflow_id+' ':''}${field} must be exactly one name from Executive summary team_roles`);
 // A workflow's Build and Acceptance owners must be its Prioritized owner: refused earlier by validateAssessmentQuality.
 const planned=Object.fromEntries((sections['Prioritized opportunities']||[]).map(r=>[r.workflow_id,planHours(r.hours_week)]));
 const total=(sections['Prioritized opportunities']||[]).filter(r=>!personalHours(r.hours_week)).map(r=>planHours(r.hours_week)).reduce((a,b)=>a+(Number.isFinite(b)?b:0),0); // personal-lane hours are not business eligible hours
 // First five weeks (version 4): each week's hours fit the eligible hours a week the buyer entered.
 // An ai_leader's cost per run (the one place a dollar amount is allowed outside the cost fields): each amount is a figure
 // the intake, the evidence price lines or Costs and capacity holds, or the result of the arithmetic shown (after "= ").
 for(const r of sections[SITUATION]||[])if(r.kind==='cost_per_run'){const shown=new Set([...String(r.body).matchAll(/=\s*((?:\$|USD)\s?\d[\d,]*(?:\.\d+)?)/g)].flatMap(m=>dollarAmounts(m[1])));for(const c of dollarAmounts(r.body))if(!dollars.has(c)&&!shown.has(c))add(SITUATION,`cost_per_run names $${(c/100).toFixed(2)}, which is no supplied price and no shown result`);}
 // Week 1 is the one setup (frozen design v7 PD116: about one to two working days, every configuration done there), so
 // its hours are setup time, not the weekly work the eligible hours measure; weeks 2 to 5 stay inside the eligible hours.
 if(Number.isFinite(eligibleHours))for(const r of sections[FIRST_WEEKS]||[]){const h=planHours(r.hours);if(h>eligibleHours+(String(r.week)==='1'?SETUP_ROOM_HOURS:0)+1e-9)add(FIRST_WEEKS,String(r.week)==='1'?`week 1 plans ${h} hours, more than the ${eligibleHours} eligible hours a week entered plus the one setup (at most ${SETUP_ROOM_HOURS} hours, two working days)`:`week ${r.week} plans ${h} hours, more than the ${eligibleHours} eligible hours a week entered`);}
 if(Number.isFinite(eligibleHours)&&total>eligibleHours+1e-9)add('Prioritized opportunities',`hours_week adds up to ${total} hours a week, more than the ${eligibleHours} eligible hours a week entered`);
 return issues;
}
// What the text may name: every dollar amount and hours-a-week figure the intake answers contain, every price line of
// the evidence, and every dollar amount in the rendered Costs and capacity block.
export function allowedFigures(answers={},evidence=[],financialBlock=''){
 const intake=Object.values(answers).filter(v=>typeof v==='string').join('\n');
 const dollars=new Set([...dollarAmounts(intake),...evidence.flatMap(e=>(e.price_lines||[]).flatMap(dollarAmounts)),...dollarAmounts(financialBlock)]);
 // A bare number the customer typed in a money field ("2000") counts as dollars too.
 for(const [k,v] of Object.entries(answers))if(/_usd$/.test(k)&&/^\d[\d,]*(?:\.\d+)?$/.test(String(v).trim()))dollars.add(Math.round(Number(String(v).replaceAll(',',''))*100));
 const hours=new Set([...intake.matchAll(/\b(\d{1,3}(?:\.\d+)?)\b/g)].map(m=>Number(m[1])));
 return {dollars,hours};
}

// Page 1 (elevation spec, 6 Dec 2026): the one-page answer must equal the money section. pageOneFigures builds it from the
// same base case; this reads the BASE lines the reader sees in Costs and capacity (the rendered block) and refuses a page
// 1 whose hours, value or running cost differ, or whose top three and first Monday differ from the sections.
const parseMoney=t=>Number(String(t).replace(/[$,]/g,''));
const parseHours=t=>Number(String(t).replace(/,/g,''));
export function pageOneIssues(page,block,sections={}){
 const issues=[];if(!page||typeof page!=='object')return ['page 1 figures missing'];
 // Wordings 4 and 5 (frozen v7 design): costs and capacity, no scenarios and no payback. Page 1 must restate its figures and
 // must never carry a payback or fee-covered figure.
 if(/(?:^|\n)Costs and capacity(?:\n|: )|\nPersonal hours a week in scope: /.test(String(block))){
  const t=String(block);
  for(const k of ['payback_weeks','payback_covers_usd','payback_range_weeks'])if(page[k]!==undefined)issues.push(`page 1 carries ${k}; payback is never printed`);
  const top=(sections['Prioritized opportunities']||[]).slice(0,3).map(r=>r.workflow_id);
  if(JSON.stringify((page.top||[]).map(t=>t.id))!==JSON.stringify(top))issues.push(`top workflows ${(page.top||[]).map(t=>t.id).join(',')} are not ${top.join(',')}`);
  const first=sections['Executive summary']?.[0]?.first_monday;if(typeof first==='string'&&page.first_monday!==first.trim())issues.push('first_monday is not the Executive summary first_monday');
  if(page.personal){const w=/Counted conservatively at \d+%: ([\d,.]+) hours? a week back\./.exec(t);
   if(!w)return [...issues,'Costs and capacity has no personal hours to match page 1 against'];
   if(Math.abs(page.hours_week-parseHours(w[1]))>0.006)issues.push(`hours_week ${page.hours_week} is not the ${parseHours(w[1])} hours a week in Costs and capacity`);
   return issues;}
  const c=/counts \d+% of them: ([\d,.]+) hours? a month, worth (\$[\d,]+(?:\.\d+)?) a month/.exec(t);
  if(!c)return [...issues,'Costs and capacity has no capacity line to match page 1 against'];
  if(Math.abs(page.hours_month-parseHours(c[1]))>0.006)issues.push(`hours_month ${page.hours_month} is not the ${parseHours(c[1])} hours a month in Costs and capacity`);
  if(Math.abs(page.value_month_usd-parseMoney(c[2]))>0.5)issues.push(`value_month_usd ${page.value_month_usd} is not the ${c[2]} a month in Costs and capacity`);
  const run=/\(Cost assumptions\): (?:nothing new to buy, so \$0\.00 one-time and \$0\.00\/month|\$[\d,.]+ one-time and (\$[\d,]+(?:\.\d+)?)\/month)/.exec(t);
  const monthly=run?(run[1]?parseMoney(run[1]):0):null;
  if(monthly===null)issues.push('Costs and capacity states no plan running cost to match page 1 against');
  else if(Math.abs(page.new_cost_month_usd-monthly)>0.005)issues.push(`new_cost_month_usd ${page.new_cost_month_usd} is not the ${monthly} running cost in Costs and capacity`);
  return issues;
 }
 if(page.personal){
  const pBase=/\nbase: ([\d,.]+) hours?\/year at \d+% assumed realization\./.exec(String(block));
  if(!pBase)return ['Costs and capacity has no personal base case to match page 1 against'];
  const hoursYear=parseHours(pBase[1]);
  if(Math.abs(page.hours_month-hoursYear/12)>0.006)issues.push(`hours_month ${page.hours_month} is not ${hoursYear} hours a year / 12`);
  const top=(sections['Prioritized opportunities']||[]).slice(0,3).map(r=>r.workflow_id);
  if(JSON.stringify((page.top||[]).map(t=>t.id))!==JSON.stringify(top))issues.push(`top workflows ${(page.top||[]).map(t=>t.id).join(',')} are not ${top.join(',')}`);
  const first=sections['Executive summary']?.[0]?.first_monday;if(typeof first==='string'&&page.first_monday!==first.trim())issues.push('first_monday is not the Executive summary first_monday');
  return issues;
 }
 // Either wording of the money block (assessment-financial.mjs FINANCIAL_WORDINGS): wording 2 marks the avoidable cash as
 // the buyer's estimate and, with no avoidable cash, ends the cost lines without the net cash figures.
 const amt='(\\$[\\d,]+(?:\\.\\d+)?)';
 const base=new RegExp(`\\nBASE \\(\\d+% assumed realization\\)\\nAnnual freed capacity: ([\\d,.]+) hours?; gross annual capacity value: ${amt} \\(not cash\\)\\.\\nMonthly avoidable cash(?: \\(your estimate\\))?: ${amt}; incremental recurring cost: ${amt}[;.][^\\n]*\\nAnnual avoidable cash(?: \\(your estimate\\))?: ${amt}; year-one total investment including recurring costs: ${amt}[;.]`).exec(String(block));
 if(!base)return ['Costs and capacity has no base case to match page 1 against'];
 const [hoursYear,valueYear,,monthly,cashYear,yearOne]=[parseHours(base[1]),...base.slice(2).map(parseMoney)];
 if(Math.abs(page.hours_month-hoursYear/12)>0.006)issues.push(`hours_month ${page.hours_month} is not ${hoursYear} hours a year / 12`);
 if(Math.abs(page.value_month_usd-valueYear/12)>0.5)issues.push(`value_month_usd ${page.value_month_usd} is not ${valueYear} a year / 12`);
 if(Math.abs(page.new_cost_month_usd-monthly)>0.005)issues.push(`new_cost_month_usd ${page.new_cost_month_usd} is not the ${monthly} incremental recurring cost`);
 void cashYear;void yearOne; // page 1 carries no payback since the v7 design; the old blocks' payback is not re-checked
 const top=(sections['Prioritized opportunities']||[]).slice(0,3).map(r=>r.workflow_id);
 if(JSON.stringify((page.top||[]).map(t=>t.id))!==JSON.stringify(top))issues.push(`top workflows ${(page.top||[]).map(t=>t.id).join(',')} are not ${top.join(',')}`);
 const first=sections['Executive summary']?.[0]?.first_monday;if(typeof first==='string'&&page.first_monday!==first.trim())issues.push('first_monday is not the Executive summary first_monday');
 return issues;
}
export function assertPageOne(page,block,sections){const issues=pageOneIssues(page,block,sections);need(!issues.length,502,'Page 1 differs from Costs and capacity: '+issues.join('; ')+'.');return page;}
