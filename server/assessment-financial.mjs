import {calculateFinancialModel,planHoursHundredths,financialFields,inspectFinancialInputs,inspectScopedFinancialInputs,scopedFinancialFieldRegistry,scopedFinancialFields} from '../assets/assessment-financial.js';
import {HttpError} from './funnel.mjs';
import {ROLE_MEDIANS} from '../assets/intake-v2.js';
import {REPORT_MAX} from './blueprint-limits.mjs';
import {ASSESSMENT_CREDIT_CENTS} from './prices.mjs';
import {line} from './line-sets.mjs';

export const FINANCIAL_PLACEHOLDER='[SPRY SERVER FINANCIAL MODEL]';
// A personal-lane workflow's hours_week (combined buyers) is written "2 personal" (assessment-structure.mjs planHours).
const PERSONAL_HOURS=/^(\S+) personal$/;
export const personalHours=value=>PERSONAL_HOURS.test(String(value??'').trim());
export const hoursNumber=value=>{const s=String(value??'').trim();return PERSONAL_HOURS.exec(s)?.[1]??s;};
const BEGIN='--- SPRY FINANCIAL MODEL v1 ---';
// The section's heading (frozen v7 design §5 Blueprint volume list: "costs and capacity"). Wording 5 prints the new
// name; wordings 1-4 print the old one, so a stored published block still reproduces byte for byte. Every reader of a
// stored report (exports, decision packet, PDF, review, QA) accepts both names.
export const FINANCIAL_HEADING='Costs and capacity';
export const LEGACY_FINANCIAL_HEADING='Financial scenarios';
export const FINANCIAL_HEADINGS=Object.freeze([FINANCIAL_HEADING,LEGACY_FINANCIAL_HEADING]);
export const isFinancialHeading=h=>FINANCIAL_HEADINGS.includes(h);
export const FINANCIAL_BLOCK=/^(?:Costs and capacity|Financial scenarios)\n--- SPRY FINANCIAL MODEL v1 ---\n[\s\S]*?\n--- END SPRY FINANCIAL MODEL ---$/m;
export const financialBlockOf=report=>FINANCIAL_BLOCK.exec(String(report??''))?.[0]??null;
const headingFor=wording=>wording>=5?FINANCIAL_HEADING:LEGACY_FINANCIAL_HEADING;
const END='--- END SPRY FINANCIAL MODEL ---';
// Wording of the printed block. The block is stored inside each published report and exported as is (PDF, decision
// packet, JSON, workbook), so a published Blueprint keeps the wording it was published with: wording 1 is frozen byte
// for byte, and export verification accepts a block only if one of these wordings reproduces it exactly from the saved
// inputs. New Blueprints print FINANCIAL_WORDING. Wording 2 (buyer read 10 Dec 2026): no per-scenario "loses cash", no
// -100% cash ROI when no avoidable cash was entered (the return is freed time, not cash, said once), and the avoidable
// cash marked as the buyer's own estimate, the same story the PDF tells.
// Wording 3 (10 Dec 2026, "pending quote" left the buyer stuck): a plan whose quoted items carry their published planning
// band states the payback as a range and the next step, never "confirmed once the vendor quotes are in".
// Wording 4 (frozen v7 design, 12 Dec 2026: no payback, ROI, scenarios or "fee covered" anywhere): costs and capacity
// only, each figure the buyer's own answer restated (notice 2). Wordings 1-3 are kept ONLY so stored published blocks
// still verify and export byte for byte; nothing new is ever printed in them.
// Wording 5 (P2d, 12 Dec 2026): wording 4 under the design's heading "Costs and capacity", so its opening line no
// longer repeats the name. Wording 4 is kept, like 1-3, only so stored blocks verify.
// Wording 6 (class G, 16 Dec 2026): wording 5 plus, when a quote is still open inside the budget, what the priced items
// commit, what is left for the quote and what happens to a quote above it. Wording 5 is kept only so stored blocks verify.
export const FINANCIAL_WORDING=6;
export const FINANCIAL_WORDINGS=Object.freeze([6,5,4,3,2,1]);
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2});
const money=cents=>usd.format(cents/100);
const decimal=n=>(n/100).toFixed(2);
// Hours read as a person writes them (paid TEST batch on 76d8e89: "1560.00 hours" sat under "3,120 hours").
const hours=n=>(n/100).toLocaleString('en-US',{maximumFractionDigits:2});
const label=key=>key==='plan_cost'?'The plan\'s own costs (Cost assumptions)':[...financialFields,...scopedFinancialFieldRegistry].find(f=>f.key===key)?.label||key;
const scopedActive=(a,key)=>scopedFinancialFields(a).some(f=>f.key===key);

// Capture only normalized numeric values and invalid markers. No free-form
// intake, credentials or unrelated PII enter the export snapshot.
export function financialInputSnapshot(answers={}){
  const {values,missing}=inspectFinancialInputs(answers);
  const snapshot=Object.fromEntries(financialFields.filter(f=>!missing.includes(f.key)).map(f=>[f.key,Object.hasOwn(values,f.key)?(values[f.key]/100).toFixed(2):'invalid']));
  const model=calculateFinancialModel(answers);
  if(model.scope_economics){snapshot.automation_scope=answers.automation_scope;const inspected=inspectScopedFinancialInputs(answers);for(const f of scopedFinancialFieldRegistry){if(Object.hasOwn(inspected.values,f.key))snapshot[f.key]=(inspected.values[f.key]/100).toFixed(2);else if(Object.hasOwn(answers,f.key)&&(!scopedActive(answers,f.key)||typeof answers[f.key]!=='string'||answers[f.key].trim()))snapshot[f.key]='invalid';}}
  const plan=planHoursHundredths(answers.plan_hours_week);if(plan!==null&&model.status==='ready')snapshot.plan_hours_week=(Number(plan)/100).toFixed(2);
  if(model.status==='ready'&&model.cost_source==='plan'){snapshot.plan_setup_usd=(model.plan_setup_cents/100).toFixed(2);snapshot.plan_recurring_usd=(model.plan_recurring_cents/100).toFixed(2);if(typeof answers.plan_quote_needed==='string'&&answers.plan_quote_needed.trim())snapshot.plan_quote_needed=answers.plan_quote_needed.trim();}
  // The v2 intake's own markers (intake-v2.js moneyInputs): hours from the plan, the labelled national median for a
  // "Not sure" hourly value (only one of the intake's own labels, never free text) and budgets read from bands.
  if(answers.finance_hours_from_plan==='yes')snapshot.finance_hours_from_plan='yes';
  if(Object.values(ROLE_MEDIANS).some(r=>r.label===answers.finance_hourly_note))snapshot.finance_hourly_note=answers.finance_hourly_note;
  if(answers.finance_v2==='yes')snapshot.finance_v2='yes';
  if(['setup','monthly','both'].includes(answers.finance_budget_exact))snapshot.finance_budget_exact=answers.finance_budget_exact;
  return snapshot;
}

// One hour reads "1 hour", never "1 hours" (buyer read 6 Dec 2026: "1 hours/week").
const hrs=n=>`${hours(n)} hour${n===100?'':'s'}`;
// The one shape of a Cost assumptions setup_cost / recurring_cost field (money fix, 6 Dec 2026). The structure validator
// refuses anything else, so the writer's repair loop fixes it; this module sums only what it can read here.
//   None: <why>                                   nothing new is bought for this part (counts as $0)
//   USD <amount>[ a month]: <what>, source E<n>   a priced cost, counted in every total
//   Quote needed: <what>                          not priced; named beside the figures and kept out of every total
//   Billed by use: <what>                         a tool billed by usage (tokens, calls, minutes, e.g. AWS Bedrock): no monthly
//                                                 price to add up and nothing to quote; named beside the figures, kept out of every total
const COST_SHAPE=/^(?:None: (.+)|USD (\d{1,3}(?:,\d{3})+|\d{1,9})(?:\.(\d{2}))?( a month)?: (.+), source (E[1-9]\d?)|Quote needed: (.+)|Billed by use: (.+))$/;
const COST_SHAPES='exactly one of: "None: <why nothing new is bought, e.g. uses tools you already pay for>", "USD <amount>: <what>, source E<n>" (setup_cost, one-time) or "USD <amount> a month: <what>, source E<n>" (recurring_cost, the monthly total for the seats the plan needs), or "Quote needed: <what has to be quoted, with the seats or units the plan needs> (priced on request)" for a tool that publishes no price, with no figure, band or range, or "Billed by use: <the tool and the workflow it serves, with the cost of one run worked out in For your situation>" for a tool billed by usage (tokens, calls or minutes, such as AWS Bedrock) that has no monthly price to add up and nothing to quote, with no figure, band or range here. Price on the monthly-billed price line when the vendor offers one; when the only price the plan can use is billed yearly and paid up front, recurring_cost is still the monthly equivalent and that record\'s verification says so in words with the year\'s charge (seats times price times 12) and the week it is paid, so no upfront payment is hidden';
// A figure on a Quote needed item: a currency amount, a planning band or a price range (design v7: quote-only tools
// print no invented figure). Seat and unit counts ("for 4 technicians") are not figures.
export const QUOTE_FIGURE=/(?:\$|\bUSD\b)\s?\d|\bplanning (?:band|estimate)\b|\bper (?:user|seat|tech|month)\b.*\d|\d\s?(?:–|-|to)\s?\$?\d[\d,]*\s?(?:\/|a |per )(?:month|user|seat|year)/i;
// The ending code gives a tool billed per token (decided-fills.mjs recurring): it publishes a price, so it is never
// called priced on request.
export const BILLED_BY_USE=' (billed by use)';
// The items of a plan_quote_needed list ("W1 monthly: <what>; W2 setup: <what>"), each as its <what>.
export const quoteItems=items=>String(items??'').split(/; (?=\S+ (?:setup|monthly): )/).filter(Boolean).map(q=>q.replace(/^\S+ (?:setup|monthly): /,'').replace(/\s*\(priced on request\)$/i,'').trim());
export const COST_FIELD_RULE='each Cost assumptions setup_cost and recurring_cost is '+COST_SHAPES;
// A recurring purchase priced on request that rides on another tool's record (decided-fills seatCarriers) is a
// "; Quote needed: <what>" tail after the field's one shape: named beside the figures with the other quotes, kept out of
// every total. A None field takes no tail: nothing new is bought there.
// A second priced purchase on the same record (her ruling 19 Dec 2026: "priced tools should not stop a blue print and it
// should not be an issue ---we can have multiple priced tools") is a "; Plus USD <amount>[ a month]: <what>, source E<n>"
// tail: cited like any priced field, counted in every total, its own claim. A tail may follow None (the record's own part
// buys nothing new, the extra tool does).
const TAILS=/; (?=Quote needed: |Plus USD )/;
const PLUS=/^Plus USD (\d{1,3}(?:,\d{3})+|\d{1,9})(?:\.(\d{2}))?( a month)?: (.+), source (E[1-9]\d?)$/;
export function parseCostField(value){
 const parts=(typeof value==='string'?value:'').split(TAILS),head=parts[0],tails=parts.slice(1).map(q=>q.trim());
 const also=tails.filter(t=>t.startsWith('Quote needed: ')).map(t=>t.slice(14).trim()),plus=[];
 for(const t of tails.filter(t=>t.startsWith('Plus USD '))){const p=PLUS.exec(t);if(!p)return null;const cents=Number(p[1].replaceAll(',',''))*100+Number(p[2]||0);if(!(cents>0)||!Number.isSafeInteger(cents)||!p[4].trim())return null;plus.push({cents,monthly:!!p[3],what:p[4].trim(),source:p[5]});}
 const m=COST_SHAPE.exec(head);if(!m||also.some(q=>q.length<8))return null;
 const more={...(also.length?{also}:{}),...(plus.length?{plus}:{})};
 if(m[1]!==undefined)return m[1].trim().length>=8?{kind:'none',cents:0,why:m[1].trim(),...more}:null;
 if(m[7]!==undefined)return m[7].trim().length>=8?{kind:'quote',what:m[7].trim(),...more}:null;
 if(m[8]!==undefined)return m[8].trim().length>=8?{kind:'use',what:m[8].trim(),...more}:null;
 const cents=Number(m[2].replaceAll(',',''))*100+Number(m[3]||0);
 return cents>0&&Number.isSafeInteger(cents)&&m[5].trim()?{kind:'usd',cents,monthly:!!m[4],what:m[5].trim(),source:m[6],...more}:null;
}
// The problem with one cost field, in words the writer can fix, or null when it has the one shape.
export function costFieldIssue(value,key){
 const c=parseCostField(value);if(!c)return `Cost assumptions ${key} must be ${COST_SHAPES}`;
 // A None that says the tool is billed by use is a usage cost read as $0.00/month (all-11 sim, 24 Dec 2026: AWS Bedrock).
 if(c.kind==='none'&&/\bbilled by (?:use|usage)\b|\bpay[- ]as[- ]you[- ]go\b|\bper (?:token|call|request|minute)\b/i.test(c.why))return `Cost assumptions ${key} says None but names a tool billed by usage: write "Billed by use: <the tool and the workflow it serves, with the cost of one run worked out in For your situation>" with no figure`;
 if(c.kind==='use'&&QUOTE_FIGURE.test(c.what))return `Cost assumptions ${key} is Billed by use, and a tool billed by usage carries no price, band or range here: write "Billed by use: <the tool and the workflow it serves, with the cost of one run worked out in For your situation>" with no figure`;
 if([...(c.kind==='quote'?[c.what]:[]),...(c.also||[])].some(q=>QUOTE_FIGURE.test(q)))return `Cost assumptions ${key} is Quote needed, and a tool that publishes no price is priced on request: write "Quote needed: <what, with the seats or units> (priced on request)" with no price, band or range`;
 if((c.plus||[]).some(p=>p.monthly!==(key==='recurring_cost')))return key==='recurring_cost'?'Cost assumptions recurring_cost is a monthly cost: write each extra priced tool as "; Plus USD <amount> a month: <what>, source E<n>"':'Cost assumptions setup_cost is one-time: write each extra priced item as "; Plus USD <amount>: <what>, source E<n>" with no "a month"';
 if(c.kind==='usd'&&c.monthly!==(key==='recurring_cost'))return key==='recurring_cost'?'Cost assumptions recurring_cost is a monthly cost: write "USD <amount> a month: <what>, source E<n>"':'Cost assumptions setup_cost is one-time: write "USD <amount>: <what>, source E<n>" with no "a month"';
 return null;
}
// The plan's own costs: the sum of the priced setup and monthly amounts over Cost assumptions, plus the items that still
// need a quote. Absent or any field not in the one shape: null (no plan cost is read).
export function planCostFromRows(rows){
 if(!Array.isArray(rows)||!rows.length)return null;
 let setup=0,recurring=0;const quotes=[];
 for(const r of rows)for(const key of ['setup_cost','recurring_cost']){
  if(costFieldIssue(r?.[key],key))return null;const c=parseCostField(r[key]);
  const tag=`${r.workflow_id} ${key==='setup_cost'?'setup':'monthly'}: `;
  if(c.kind==='quote')quotes.push(tag+c.what);
  else if(c.kind==='use')quotes.push(tag+c.what+BILLED_BY_USE); // the downstream lists keep the one by-use mark
  else if(key==='setup_cost')setup+=c.cents;else recurring+=c.cents;
  for(const q of c.also||[])quotes.push(tag+q);
  for(const p of c.plus||[])if(key==='setup_cost')setup+=p.cents;else recurring+=p.cents;
 }
 return Number.isSafeInteger(setup)&&Number.isSafeInteger(recurring)?{setup_cents:setup,recurring_cents:recurring,quotes}:null;
}
// Each priced item of a cost field as its own one-shape field ("USD <amount>[ a month]: <what>, source E<n>"), so the
// citation and claim checks read the head and every Plus tail the same way.
export function pricedItems(value){const c=parseCostField(value);if(!c)return [];const one=x=>`USD ${(x.cents/100).toFixed(2).replace(/\.00$/,'')}${x.monthly?' a month':''}: ${x.what}, source ${x.source}`;
 return [...(c.kind==='usd'?[one(c)]:[]),...(c.plus||[]).map(one)];}
export const planCostFromSections=sections=>planCostFromRows(sections?.['Cost assumptions']);
export function planCostFromReport(report){
 const lines=String(report).replace(/\r\n?/g,'\n').split('\n'),start=lines.indexOf('Cost assumptions');if(start<0)return null;
 const rows=[];let row=null;
 for(let i=start+1;i<lines.length;i++){const l=lines[i];if(/^[A-Z][^:]*$/.test(l))break;const m=/^(workflow id|setup cost|recurring cost): (.*)$/.exec(l);if(!m)continue;
  if(m[1]==='workflow id'){row={workflow_id:m[2]};rows.push(row);}else if(row)row[m[1]==='setup cost'?'setup_cost':'recurring_cost']=m[2];}
 return planCostFromRows(rows);
}
const PLAN_COST_KEYS=['plan_setup_usd','plan_recurring_usd','plan_quote_needed'];
export function withPlanCost(answers,cost){const a={...answers};for(const k of PLAN_COST_KEYS)delete a[k];if(cost){a.plan_setup_usd=(cost.setup_cents/100).toFixed(2);a.plan_recurring_usd=(cost.recurring_cents/100).toFixed(2);if(cost.quotes.length)a.plan_quote_needed=cost.quotes.join('; ');}return a;}
// The plan's hours and costs together, the one way every Blueprint path builds the answers the money is calculated from.
export const withPlanFromSections=(answers,sections)=>withPlanCost(withPlanHours(answers,planHoursFromSections(sections)),planCostFromSections(sections));
export const withPlanFromReport=(answers,report)=>withPlanCost(withPlanHours(answers,planHoursFromReport(report)),planCostFromReport(report));

// Said once under the scenarios (wording 2 and the PDF): with no avoidable cash in any case, that the return is staff
// time, not cash; otherwise which cases' cash does not cover the year-one cost. fmt formats cents (the PDF rounds).
// Whole weeks for the base case's freed time plus avoidable cash, less the new running cost, to cover the $1,500 fee plus
// the plan's one-time cost; null when that never happens. Page 1's "Fee covered by freed time" and the money section both
// use it, so the two never disagree (buyer read 10 Dec 2026: page 1 "36 weeks" beside "cash payback does not apply").
export function timePayback(base){
 const weekly=(base.annual_capacity_value_cents+base.annual_avoidable_cash_cents-12*base.monthly_incremental_cost_cents)/52,covers=ASSESSMENT_CREDIT_CENTS+base.upfront_cost_cents;
 return {weeks:weekly>0?Math.ceil(covers/weekly):null,covers_cents:covers};
}
const timeCover=(base,fmt,quote)=>{ if(quote)return 'Payback is confirmed once the vendor quotes are in.';const t=timePayback(base),what=base.upfront_cost_cents>0?`the ${fmt(ASSESSMENT_CREDIT_CENTS)} Blueprint fee and the plan's one-time cost (${fmt(t.covers_cents)} in all)`:`the ${fmt(ASSESSMENT_CREDIT_CENTS)} Blueprint fee`;
 return t.weeks==null?`Counted as time, the freed hours do not cover ${what} in year one.`:`Counted as time, the freed hours cover ${what} in about ${t.weeks} ${t.weeks===1?'week':'weeks'}, the same figure as "Fee covered by freed time" in Your answer on one page.`;};
export function scenarioCashNote(model,fmt=money,{quote=false}={}){
 const sc=model?.status==='ready'?model.scenarios:null;if(!sc?.length)return '';
 const base=sc.find(s=>s.name==='base')||sc[0];
 if(sc.every(s=>!s.annual_avoidable_cash_cents)){const cost=base.year_one_total_cost_cents;
  return `No avoidable cash spending was entered, so in every case the return is freed time, not cash: the hours freed above, worth an estimated ${fmt(base.annual_capacity_value_cents)} a year in the base case at your hourly value${cost>0?`, against a year-one cost of ${fmt(cost)}`:''}. A cash ROI or cash payback does not apply. ${timeCover(base,fmt,quote)}`;}
 const short=sc.filter(s=>s.year_one_net_cash_cents<0).map(s=>s.name.toLowerCase());
 const shortNote=short.length?`In the ${short.length>1?short.slice(0,-1).join(', ')+' and '+short.at(-1)+' cases':short[0]+' case'}, the cash saved does not cover the year-one cost in year one; the freed time is the rest of the return.`:'';
 // Quote-only items print no range or payback (design v7): the note stays the same with or without them.
 return shortNote;
}
function renderBusinessModel(answers,wording=FINANCIAL_WORDING){
  const m=calculateFinancialModel(answers);
  const planned=Object.hasOwn(m,'plan_hours_week_hundredths'),priced=m.cost_source==='plan';
  const sources=[planned?'the hours a week each planned workflow frees (Prioritized opportunities)':null,'your hourly value',priced?'the plan\'s own priced costs (Cost assumptions)':'the costs entered in your intake'].filter(Boolean);
  const lines=[headingFor(wording),BEGIN,planned||priced?`Method: calculated from ${sources.slice(0,-1).join(', ')} and ${sources.at(-1)}, with the realization, weeks and timing assumptions stated below; nothing else is added.`:'Method: calculated from the estimates entered in your intake and the realization, weeks and timing assumptions stated below; nothing else is added.'];
  if(m.status!=='ready'){
    lines.push(wording>=5?'Status: costs and capacity figures unavailable. No missing value is treated as zero.':wording>=4?'Status: quantitative financial scenarios unavailable. No missing value is treated as zero.':'Status: quantitative financial scenarios unavailable. No missing value is treated as zero. No financial return or payback can be inferred.');
    if(m.missing.length)lines.push('Missing inputs: '+m.missing.map(label).join('; ')+'.');
    if(m.errors.length)lines.push('Inputs requiring correction: '+m.errors.map(e=>label(e.field)).join('; ')+'.');
    lines.push('Confirm these inputs with SPRY during review; enter an explicit zero only when the relevant cost or value is actually zero.',END);
    return lines.join('\n');
  }
  if(wording>=4)return costsAndCapacity(answers,m,wording);
  const i=m.inputs;
  const b=m.scenarios.find(s=>s.name==='base');
  const cost=b.year_one_total_cost_cents,cash=b.annual_avoidable_cash_cents,time=b.annual_capacity_value_cents;
  const quotes=priced&&typeof answers.plan_quote_needed==='string'&&answers.plan_quote_needed.trim()?answers.plan_quote_needed.trim():'';
  // Nothing to buy: the plan prices no cost and nothing waits on a quote. Then there is no cash ROI or payback to state.
  const nothingToBuy=priced&&cost===0&&!quotes,unpriced=priced&&cost===0&&!!quotes;
  const freed=Math.round(b.annual_freed_hours_hundredths/100);
  const cashLine=nothingToBuy?(cash===0?'it needs no new spending: nothing in the plan has to be bought':`it needs no new spending: nothing in the plan has to be bought, and it would also remove an estimated ${money(cash)} of cash spending a year`)
   :unpriced?(cash===0?'no cost is priced yet: the items that need a quote are listed below and are not in these totals':`it would also remove an estimated ${money(cash)} of cash spending a year; no cost is priced yet: the items that need a quote are listed below and are not in these totals`)
   :cost===0?(cash===0?'it would remove no cash spending, and no year-one cost was entered':`it would also remove an estimated ${money(cash)} of cash spending a year, and no year-one cost was entered`)
   :cash===0?`it would remove no cash spending, so its year-one cost of ${money(cost)} would not be recovered in cash${time>=cost?' and the case rests on the time it would free':''}`
   :b.year_one_net_cash_cents<0?`it would also remove an estimated ${money(cash)} of cash spending a year, which would not cover the year-one cost of ${money(cost)}`
   :`it would also remove an estimated ${money(cash)} of cash spending a year, which would cover the year-one cost of ${money(cost)}`;
  lines.push(`In short (base case): this would free an estimated ${freed.toLocaleString('en-US')} hour${freed===1?'':'s'} a year, worth an estimated ${money(time)} at your hourly value (not cash); ${cashLine}.`);
  if(nothingToBuy)lines.push(`Plain verdict: nothing new has to be bought; the only cost is your own time to set it up, and the return is the estimated ${freed.toLocaleString('en-US')} hour${freed===1?'':'s'} a year it frees${cash>0?' plus the cash spending it removes':''}.`);
  else if(cost>0&&time+cash<cost)lines.push(`Plain verdict: at these figures the plan does not pay for itself in year one, even counting the freed time. Do not commit the ${money(cost)} until the 30-day pilot has measured the hours; start with the quick wins that need no purchase and the lowest-cost option in Implementation options, or do not go ahead.`);
  else if(cost>0&&cash<cost)lines.push(`Plain verdict: ${cash>0?`the ${money(cash)} of cash spending it removes a year does not cover the year-one cost`:'no cash comes back in year one'}; the ${money(cost)} buys time worth an estimated ${money(time)}. It is worth doing only if that time goes to work you value at ${money(i.finance_hourly_value_usd)} an hour; otherwise choose the lowest-cost option in Implementation options or wait.`);
  else if(cost>0)lines.push('Plain verdict: the cash spending it removes covers the year-one cost; the freed time comes on top.');
  lines.push('Status: illustrative estimate; the underlying workload, costs and feasibility have not been independently verified.',
    `Total scoped workload: ${hrs(i.finance_total_hours_week)}/week. Eligible non-overlapping workload: ${hrs(i.finance_eligible_hours_week)}/week.${planned?` Hours the planned workflows free, used below: ${hrs(m.modeled_hours_week_hundredths)}/week.`:''} Capacity value: ${money(i.finance_hourly_value_usd)}/hour.`);
  if(priced){
   const setup=m.plan_setup_cents,monthly=m.plan_recurring_cents,bs=i.finance_setup_usd,bm=i.finance_recurring_usd;
   lines.push(`Potential avoidable cash spending: ${money(i.finance_avoidable_cash_month_usd)}/month. ${nothingToBuy?'The plan\'s own costs (Cost assumptions): nothing new to buy, so $0.00 one-time and $0.00/month.':`The plan's own costs (Cost assumptions): ${money(setup)} one-time and ${money(monthly)}/month.`}`);
   if(quotes)lines.push(`Quote needed, not in these totals: ${quotes}.`);
   const over=[setup>bs?`its one-time cost of ${money(setup)} is above your ${money(bs)} setup budget`:null,monthly>bm?`its running cost of ${money(monthly)}/month is above your ${money(bm)}/month budget`:null].filter(Boolean);
   lines.push(over.length?`Over the budget you entered (${money(bs)} setup and ${money(bm)} a month): ${over.join(' and ')}.`:`Within the budget you entered: ${money(bs)} setup and ${money(bm)} a month${quotes?' (priced items only; the items that need a quote are not counted)':''}.`);
  }else lines.push(`Potential avoidable cash spending: ${money(i.finance_avoidable_cash_month_usd)}/month. Total one-time investment: ${money(i.finance_setup_usd)}. Incremental recurring cost: ${money(i.finance_recurring_usd)}/month.`);
  lines.push('Assumed realization of eligible hours and avoidable cash spend: conservative 25%, base 50%, optimistic 75%. These are sensitivity assumptions, not empirical predictions. Uses 52 weeks and 12 months per year; assumes immediate steady state. Excludes ramp-up, tax, financing, inflation and any unmodeled costs. No guaranteed outcomes.');
  const na=nothingToBuy?'not applicable: nothing to buy':unpriced?'not calculated: the costs still need a quote':null;
  const noCash=m.scenarios.every(s=>!s.annual_avoidable_cash_cents);
  if(wording>=2){
   for(const s of m.scenarios){
    const roi=na??(s.year_one_cash_roi_basis_points===null?'not defined (zero modeled cost)':decimal(s.year_one_cash_roi_basis_points)+'%');
    const payback=na??(s.cash_payback_months_hundredths===null?'not reached at modeled monthly net cash':s.cash_payback_months_hundredths===0?'immediate (no upfront setup cost)':decimal(s.cash_payback_months_hundredths)+' months at steady state');
    lines.push('',`${s.name.toUpperCase()} (${s.realization_percent}% assumed realization)`,
      `Annual freed capacity: ${hrs(s.annual_freed_hours_hundredths)}; gross annual capacity value: ${money(s.annual_capacity_value_cents)} (not cash).`,
      `Monthly avoidable cash (your estimate): ${money(s.monthly_avoidable_cash_cents)}; incremental recurring cost: ${money(s.monthly_incremental_cost_cents)}${noCash?'':`; monthly net cash: ${money(s.monthly_net_cash_cents)}`}.`,
      `Annual avoidable cash (your estimate): ${money(s.annual_avoidable_cash_cents)}; year-one total investment including recurring costs: ${money(s.year_one_total_cost_cents)}${noCash?'':`; year-one net cash: ${money(s.year_one_net_cash_cents)}`}.`,
      ...(noCash?[]:[`Year-one cash ROI (on your cash estimate): ${roi}. Cash payback: ${payback}.`]));
   }
   const note=scenarioCashNote(m,money,{quote:!!quotes});if(note)lines.push('',note);
   lines.push('',noCash?'Capacity value is the freed hours at your hourly value; it is not cash and is never counted as cash. Validate non-overlap, the hours actually freed, actual quotations and adoption before committing funds.':'Cash ROI = (annual avoidable cash − upfront investment − 12 × incremental monthly cost) / (upfront investment + 12 × incremental monthly cost). Cash payback = upfront investment / positive monthly net cash. Capacity value is never added to cash ROI. Validate non-overlap, realized savings, actual quotations and adoption before committing funds.',END);
   return lines.join('\n');
  }
  // Wording 1, frozen: published Blueprints carry it and must keep verifying and exporting byte for byte.
  for(const s of m.scenarios){
    const roi=na??(s.year_one_cash_roi_basis_points===null?'not defined (zero modeled cost)':decimal(s.year_one_cash_roi_basis_points)+'%');
    const payback=na??(s.cash_payback_months_hundredths===null?'not reached at modeled monthly net cash':s.cash_payback_months_hundredths===0?'immediate (no upfront setup cost)':decimal(s.cash_payback_months_hundredths)+' months at steady state');
    lines.push('',`${s.name.toUpperCase()} (${s.realization_percent}% assumed realization)`,
      `Annual freed capacity: ${hrs(s.annual_freed_hours_hundredths)}; gross annual capacity value: ${money(s.annual_capacity_value_cents)} (not cash).`,
      `Monthly avoidable cash: ${money(s.monthly_avoidable_cash_cents)}; incremental recurring cost: ${money(s.monthly_incremental_cost_cents)}; monthly net cash: ${money(s.monthly_net_cash_cents)}.`,
      `Annual avoidable cash: ${money(s.annual_avoidable_cash_cents)}; year-one total investment including recurring costs: ${money(s.year_one_total_cost_cents)}; year-one net cash: ${money(s.year_one_net_cash_cents)}.`,
      `Year-one cash ROI: ${roi}. Cash payback: ${payback}.${s.year_one_net_cash_cents<0?' In plain words: this case loses cash in year one.':''}`);
  }
  lines.push('','Cash ROI = (annual avoidable cash − upfront investment − 12 × incremental monthly cost) / (upfront investment + 12 × incremental monthly cost). Cash payback = upfront investment / positive monthly net cash. Capacity value is never added to cash ROI. Validate non-overlap, realized savings, actual quotations and adoption before committing funds.',END);
  return lines.join('\n');
}

// Wording 4: the plan's hours, that time at the buyer's own hourly value (capacity, not cash), the plan's own costs with
// any quoted item at its published planning band, the spending the buyer said it could replace, and their budget. No
// realization cases, no ROI, no payback, no verdict on whether it pays for itself.
function costsAndCapacity(answers,m,wording=FINANCIAL_WORDING){
  const i=m.inputs,planned=Object.hasOwn(m,'plan_hours_week_hundredths'),priced=m.cost_source==='plan';
  const weekly=Number(planned?m.modeled_hours_week_hundredths:i.finance_eligible_hours_week),rate=Number(i.finance_hourly_value_usd);
  const quotes=priced&&typeof answers.plan_quote_needed==='string'&&answers.plan_quote_needed.trim()?answers.plan_quote_needed.trim():'';
  const lead='each figure below is your own answer restated, or the plan\'s own priced costs. Nothing here is a forecast of revenue, savings, profit or return.';
  const lines=[headingFor(wording),BEGIN,wording>=5?lead[0].toUpperCase()+lead.slice(1):'Costs and capacity: '+lead];
  // Page 1 restates these two figures (pageOneFigures, same base): hours a month and their worth a month, never a second figure.
  const b=m.scenarios.find(x=>x.name==='base'),month=Math.round(b.annual_freed_hours_hundredths/12);
  // v2 markers (moneyInputs): hours the buyer could not yet size come from the plan, and a "Not sure" hourly value is the
  // labelled national median; each is said as such, never as the buyer's own figure.
  const fromPlan=planned&&answers.finance_hours_from_plan==='yes',note=Object.values(ROLE_MEDIANS).find(r=>r.label===answers.finance_hourly_note)?.label;
  const value=note?`at ${money(rate)} an hour (you answered Not sure, so this uses the ${note})`:`at your hourly value of ${money(rate)}`;
  lines.push(`${planned?'Hours a week the planned workflows free (Prioritized opportunities)':'Hours a week you said AI could help with'}: ${hrs(weekly)}${fromPlan?' (the plan\'s own estimates, because you were not sure of the minutes; week 1 measures them)':''}. To stay conservative this plan counts ${b.realization_percent}% of them: ${hrs(month)} a month, worth ${money(Math.round(b.annual_capacity_value_cents/1200)*100)} a month of capacity ${value}; it is time, not cash.`);
  const setup=priced?m.plan_setup_cents:i.finance_setup_usd,monthly=priced?m.plan_recurring_cents:i.finance_recurring_usd;
  // Quote-only items (design v7, p1b): named beside the total as priced on request (line-sets vendor_quote_only_total), never a figure.
  const notCounting=quotes?', '+quoteItems(quotes).map(q=>q.endsWith(BILLED_BY_USE)?'not counting '+q.slice(0,-BILLED_BY_USE.length)+', billed by use':line('vendor_quote_only_total').replace('[Vendor]',q)).join('; '):'';
  lines.push(priced?(setup===0&&monthly===0&&!quotes?'The plan\'s own costs (Cost assumptions): nothing new to buy, so $0.00 one-time and $0.00/month.':`The plan's own costs (Cost assumptions): ${money(setup)} one-time and ${money(monthly)}/month${notCounting}.`)
   :`Costs you entered: ${money(setup)} one-time and ${money(monthly)}/month.`);
  const cash=i.finance_avoidable_cash_month_usd;
  if(cash>0)lines.push(`Spending you said this could replace (your own estimate, not checked by this Blueprint): ${money(cash)}/month.`);
  if(priced){const bs=i.finance_setup_usd,bm=i.finance_recurring_usd,band=answers.finance_v2==='yes';
   // A v2 budget is the top of the band picked; a band with no top (or none picked) sets no ceiling and is never quoted.
   const parts=[bs!==undefined?`${money(bs)} setup`:null,bm!==undefined?`${money(bm)} a month`:null].filter(Boolean);
   const over=[bs!==undefined&&setup>bs?`its one-time cost of ${money(setup)} is above your ${money(bs)} setup budget`:null,bm!==undefined&&monthly>bm?`its running cost of ${money(monthly)}/month is above your ${money(bm)}/month budget`:null].filter(Boolean);
   // An exact figure the buyer gave (moneyInputs finance_budget_exact) is said as their figure, never as a band's top.
   const ex=answers.finance_budget_exact,exS=ex==='both'||ex==='setup',exM=ex==='both'||ex==='monthly';
   const allExact=(bs===undefined||exS)&&(bm===undefined||exM),anyExact=(bs!==undefined&&exS)||(bm!==undefined&&exM);
   const what=!band?'the budget you entered':allExact?'the budget figures you gave':anyExact?'your budget (the exact figure you gave, and the top of the band you picked for the other)':'the top of the budget band you picked';
   if(!parts.length)lines.push('No budget ceiling is checked: the budget bands you picked have no upper limit.');
   else lines.push(over.length?`Over ${what} (${parts.join(' and ')}): ${over.join(' and ')}.`:`Within ${what}: ${parts.join(' and ')}${quotes?' (priced items only; the items that need a quote are not counted)':''}.`);
   // Class G (multi-venture buyer, 15 Dec 2026): a yes on the budget with a quote still open named neither what the priced
   // items already commit nor what happens if the quote comes in over the rest. Code says both, from the same figures.
   if(wording>=6&&!over.length&&parts.length&&quotes){const left=[bs!==undefined?`${money(Math.max(0,bs-setup))} setup`:null,bm!==undefined?`${money(Math.max(0,bm-monthly))} a month`:null].filter(Boolean).join(' and ');
    lines.push(`Committed to the priced items: ${money(setup)} one-time and ${money(monthly)}/month. Left for the items that need a quote: ${left}. A quote above what is left is not signed: it goes to the plan's approver, who either says yes to the higher figure in writing or picks the other option in Technology alternatives.`);}}
  lines.push('Validate the hours actually freed, the vendor quotes and adoption before committing funds.',END);
  return lines.join('\n');
}

// Canonical scope-specific text is part of the immutable financial block and
// therefore covered by publication hash, independent review and export verification.
const scopeLabels={personal:'Personal life',business:'One business',multi_venture:'Multiple ventures',department:'One department',division:'One division',initiative:'One AI initiative',portfolio_company:'One portfolio company',combined:'Combined personal and business'};
export function renderFinancialModel(answers,{wording=FINANCIAL_WORDING}={}){
 if(!FINANCIAL_WORDINGS.includes(wording))throw new Error('Unknown financial model wording.');
 const m=calculateFinancialModel(answers),c=m.scope_economics;
 const base=renderBusinessModel(answers,wording);
 if(!c)return base;
 // Read of the on-ddf341c batch: the internal version name and a ventures/personal-time warning printed for one plant or
 // one finance team read as boilerplate; each warning now prints only for the scope it is about.
 const lines=[`Scope economics: ${scopeLabels[c.scope]}.`, 'All figures are customer estimates, not verified outcomes.'+(c.scope==='combined'?' Personal time is kept apart from business capacity.':'')+(c.scope==='multi_venture'&&m.status!=='ready'?' Estimates for different ventures are never combined.':'')];
 if(c.status==='invalid')lines.push('Scoped estimates invalid; correct the input before relying on any scoped estimate.');
 if(c.personal&&wording>=4){const {time,cash}=c.personal;lines.push('Personal time recovery (not money):');
  const tb=time.scenarios?.find(x=>x.name==='base');
  const v2=answers.finance_v2==='yes';
  lines.push(time.status==='ready'?`Personal hours a week in scope: ${hrs(time.inputs.personal_total_hours_week)}; hours a week AI could help with: ${hrs(time.inputs.personal_eligible_hours_week)}. Counted conservatively at ${tb.realization_percent}%: ${hrs(Math.round(tb.annual_recovered_hours_hundredths/52))} a week back.`:v2?'Personal hours: you were not sure of the minutes for some personal tasks, so week 1 measures them; no personal time figure is given before then.':'Personal time estimate unavailable; enter total and eligible personal hours.');
  lines.push(cash.status!=='ready'&&v2?'Personal costs: the intake asked for no personal spending figure, so none is restated here; the plan\'s own costs are in its Cost assumptions.':cash.status==='ready'?`Personal costs you entered: ${money(cash.inputs.personal_setup_usd)} one-time and ${money(cash.inputs.personal_recurring_usd)}/month.${cash.inputs.personal_avoidable_cash_month_usd>0?` Personal spending you said this could replace (your own estimate): ${money(cash.inputs.personal_avoidable_cash_month_usd)}/month.`:''}`:'Personal costs unavailable; enter the personal cost estimates.');}
 else if(c.personal){const {time,cash}=c.personal;lines.push('Personal time recovery (not money):');if(time.status==='ready'){lines.push(`Scoped personal time: ${hrs(time.inputs.personal_total_hours_week)}/week; eligible personal time: ${hrs(time.inputs.personal_eligible_hours_week)}/week.`);for(const s of time.scenarios)lines.push(`${s.name}: ${hrs(s.annual_recovered_hours_hundredths)}/year at ${s.realization_percent}% assumed realization.`);}else lines.push('Personal time estimate unavailable; enter total and eligible personal hours.');lines.push('Personal cash costs only (no valuation of time):');if(cash.status==='ready'){lines.push(`Avoidable personal cash: ${money(cash.inputs.personal_avoidable_cash_month_usd)}/month; one-time personal investment: ${money(cash.inputs.personal_setup_usd)}; incremental cost: ${money(cash.inputs.personal_recurring_usd)}/month.`);for(const s of cash.scenarios)lines.push(`${s.name} (${s.realization_percent}%): monthly net cash ${money(s.monthly_net_cash_cents)}; year-one net cash ${money(s.year_one_net_cash_cents)}; cash payback ${s.cash_payback_months_hundredths===null?'not reached':decimal(s.cash_payback_months_hundredths)+' months'}.`);}else lines.push('Personal cash scenario unavailable; enter all three personal cash estimates.');}
 if(c.ventures){// 6b free run 18 Dec 2026: this printed beside "never combined" and was read as pooling. A ready model here means the buyer
  // entered ONE set of figures for the ventures together (scopedFinancialFields allows that or per-venture figures, never both).
  lines.push(m.status==='ready'?'You entered one set of figures for these ventures together, so the figures above are for them together, as you gave them; no venture\'s figures were added to another\'s. Keep each venture\'s billing, accounts and budgets separate when rolling out.':(wording>=4?'Priority ventures are shown separately; their figures are never added together. Additional ventures remain inventory only.':'Priority ventures are modeled separately. No portfolio-wide ROI or combined budget is calculated. Additional ventures remain inventory only.'));if(m.status!=='ready')for(const v of c.ventures){lines.push(`Priority venture ${v.slot}: ${v.model.status}.`);if(v.model.status==='ready'){const a=Object.fromEntries(Object.entries(v.model.inputs).map(([k,x])=>[k,(x/100).toFixed(2)]));lines.push(...renderBusinessModel(a,wording).split('\n').slice(2,-1));}else lines.push('Separate venture estimate unavailable; enter all six estimates for that venture.');}}
 if(c.scope==='personal')return [headingFor(wording),BEGIN,...lines,END].join('\n');
 return base.slice(0,-END.length)+lines.join('\n')+'\n'+END;
}

// Replace only a clearly delimited section. The draft requires an exact empty
// placeholder; publication recomputes from persisted intake rather than trusting
// model output or founder/browser edits to this block.
function heading(line){return line.trim().replace(/^#{1,6}\s+/,'').replace(/^\*\*(.*?)\*\*$/,'$1').replace(/:$/,'').trim().toLowerCase();}
const positions=(lines,predicate)=>lines.flatMap((line,index)=>predicate(line)?[index]:[]);
const nextHeadings=new Set(['build specifications','personalized prompt library','learning curriculum','ownership transfer','acceptance and rollback']);
// The plan's own hours (writer quality v2): the sum of hours_week over Prioritized opportunities, read from structured
// sections or from the rendered report text, joins the answers the model is calculated from. Absent or malformed: none.
// A personal-lane workflow ("2 personal", combined buyers) is left out: its hours are never business capacity (p9, 10 Dec 2026).
export function planHoursFromSections(sections){const all=sections?.['Prioritized opportunities'];if(!Array.isArray(all))return null;const rows=all.filter(r=>!personalHours(r?.hours_week));if(!rows.length||rows.some(r=>planHoursHundredths(r?.hours_week)===null))return null;return rows.reduce((a,r)=>a+planHoursHundredths(r.hours_week),0n);}
export function planHoursFromReport(report){
  const lines=String(report).replace(/\r\n?/g,'\n').split('\n'),start=lines.indexOf('Prioritized opportunities');if(start<0)return null;
  const values=[];for(let i=start+1;i<lines.length;i++){if(/^[A-Z][^:]*$/.test(lines[i]))break;const m=/^hours week: (.+)$/.exec(lines[i]||'');if(m)values.push(m[1]);}
  const business=values.filter(v=>!personalHours(v));if(!business.length||business.some(v=>planHoursHundredths(v)===null))return null;return business.reduce((a,v)=>a+planHoursHundredths(v),0n);
}
export function withPlanHours(answers,plan){const a={...answers};delete a.plan_hours_week;if(typeof plan==='bigint'&&plan>0n)a.plan_hours_week=(Number(plan)/100).toFixed(2);return a;}
export function attachFinancialModel(report,answers,{draft=false}={}){
  const fail=message=>{throw new HttpError(draft?502:400,message);};
  if(typeof report!=='string')fail('Assessment report must be text.');
  const lines=report.replace(/\r\n?/g,'\n').split('\n');
  const hs=positions(lines,l=>FINANCIAL_HEADINGS.some(h=>h.toLowerCase()===heading(l)));
  const bs=positions(lines,l=>l.trim()===BEGIN),es=positions(lines,l=>l.trim()===END);
  const placeholders=positions(lines,l=>l.trim()===FINANCIAL_PLACEHOLDER);
  const replacement=renderFinancialModel(withPlanFromReport(answers,report));
  let result;
  if(hs.length>1||bs.length>1||es.length>1)fail('Multiple financial sections detected; keep exactly one financial section.');
  if(draft){
    if(hs.length!==1||bs.length||es.length||placeholders.length!==1)fail('Draft must contain exactly one server financial model placeholder.');
    const start=hs[0],next=lines.findIndex((l,i)=>i>start&&heading(l)==='build specifications');
    if(next<0||lines.slice(start+1,next).join('\n').trim()!==FINANCIAL_PLACEHOLDER)fail('Draft financial section must contain only the server placeholder followed by Build specifications.');
    result=[...lines.slice(0,start),replacement,'',...lines.slice(next)].join('\n');
  }else if(bs.length||es.length){
    if(hs.length!==1||bs.length!==1||es.length!==1||bs[0]!==hs[0]+1||es[0]<=bs[0]||placeholders.length)fail('Malformed financial model boundaries. Restore the original financial model block or remove the entire section.');
    result=[...lines.slice(0,hs[0]),replacement,...lines.slice(es[0]+1)].join('\n');
  }else if(hs.length===1){
    const start=hs[0],next=lines.findIndex((l,i)=>i>start&&nextHeadings.has(heading(l)));
    if(next<0)fail('Unbounded legacy financial section. Remove it or place it before a recognized following assessment heading.');
    if(placeholders.some(p=>p<=start||p>=next))fail('Financial model placeholder outside its section.');
    result=[...lines.slice(0,start),replacement,'',...lines.slice(next)].join('\n');
  }else{
    if(placeholders.length)fail('Financial model placeholder outside its section.');
    result=report.trimEnd()+'\n\n'+replacement;
  }
  if(result.length>REPORT_MAX)fail('Report is too long after adding the financial model. Shorten other sections before retrying.');
  return result;
}

// For the writer, in words only. The return is usually freed staff time (capacity value), which the cash ROI line
// leaves out on purpose; a summary must say which kind of return this is, never call a time return a loss, and never
// claim cash savings or payback the model does not show (5 Dec 2026). No figures: the numbers stay in the money block.
export function financialVerdict(answers={}){
 const m=calculateFinancialModel(answers);
 if(m.scope_economics?.scope==='personal'){
  const p=m.scope_economics.personal;
  if(!p||p.time?.status!=='ready')return 'not_modeled: personal time figures are incomplete, so Costs and capacity shows no time recovery';
  const cash=p.cash?.status==='ready'&&(p.cash.scenarios.find(s=>s.name==='base')?.annual_avoidable_cash_cents||0)>0?'some avoidable personal cash spending is removed':'no avoidable personal cash spending is modeled';
  return `personal base case: the main return is recovered personal hours (never monetized as an hourly wage or business revenue); ${cash}; personal setup and monthly spend are tracked separately in Costs and capacity`;
 }
 // Hours the buyer could not size come from the plan (finance_hours_from_plan), which the writer has not written yet: the
 // model is read with a stand-in hour so the summary is told the return is freed time, never "figures incomplete" while
 // Costs and capacity goes on to show the plan's hours and their worth (paid TEST run 19 Dec 2026, technology buyer).
 if(m.status!=='ready'&&answers.finance_hours_from_plan==='yes'&&answers.plan_hours_week==null&&calculateFinancialModel({...answers,plan_hours_week:'1.00'}).status==='ready')
  return 'base case: the main return is freed staff time (capacity value, not cash), sized from the plan\'s own hour estimates in Prioritized opportunities and shown in Costs and capacity; the cost is what Cost assumptions prices; never say the figures are incomplete or that no return is shown, and never say whether or when the cost is recovered or paid back';
 if(m.status!=='ready')return 'not_modeled: the customer figures are incomplete, so Costs and capacity shows no return';
 const base=m.scenarios.find(s=>s.name==='base');
 // Money fix (6 Dec 2026): the writer sees this before it prices the plan, so it says nothing about cost recovery; the
 // cost is the plan's own (Cost assumptions) and only Costs and capacity states whether it is recovered.
 const time=base.annual_capacity_value_cents<=0?'no freed staff time is modeled':'the main return is freed staff time (capacity value, not cash)';
 const cash=base.annual_avoidable_cash_cents===0?'no cash spending is removed':'some cash spending is removed';
 return `base case: ${time}; ${cash}; the cost is what Cost assumptions prices; never say whether or when it is recovered or paid back`;
}

// Page 1 of the Blueprint (elevation spec, 6 Dec 2026): the one-page answer, built from the same base case as Costs and
// capacity (the plan's own hours and costs), so page 1 equals the money section by construction. Not ready: null.
//   new_cost_month_usd: the plan's new running cost a month (0 when nothing new is bought). No payback or fee-covered
//   figure (frozen v7 design: banned on every surface).
// business: the intake's business_name answer; else the company named at checkout (preparedFor, the name the export
// already prints on the cover); else the first clause of the business_scope answer before ':' (Name: what it does).
// business_source says which, so page 1 never presents a guess as the buyer's name.
const ORG_SCOPE_KEYS=['business_scope','department_scope','division_scope','initiative_scope','portfolio_scope','venture_1','profile'];
const AT_ORG=/\bat\s+([A-Z][A-Za-z0-9&'’.-]*(?:\s+(?:[A-Z][A-Za-z0-9&'’.-]*|of|and|for|the|&)){0,7})(?=\s*(?:[,;:(\u2014\u2013—–]|$))/;
function extractOrg(raw,allowColon=true){
 if(typeof raw!=='string')return '';
 const s=raw.trim();if(!s)return '';
 const atMatch=AT_ORG.exec(s);
 if(atMatch){const name=atMatch[1].replace(/\s+(?:of|and|for|the)$/i,'').trim();if(name&&name.length<=80)return name;}
 if(allowColon){const at=s.indexOf(':'),clause=at>0?s.slice(0,at).trim():'';if(clause&&clause.length<=80)return clause;}
 return '';
}
// Her ruling 20 Dec 2026: "the Prepared for shouldnt be complicated nor somethign that has room to fail. whatever they enter is
// the name used for that". The intake asks "The name to print on your plan" (v2 field c2): that answer wins everywhere.
export function enteredName(answers={}){for(const v of [answers?.v2?.c2,answers?.business_name]){const s=typeof v==='string'?v.trim():'';if(s)return s.slice(0,120);}return '';}
export function pageOneBusiness(answers={},preparedFor=''){
 const named=enteredName(answers);if(named)return {business:named.slice(0,120),business_source:'business_name answer'};
 const company=typeof preparedFor==='string'?preparedFor.trim():'';if(company)return {business:company.slice(0,120),business_source:'checkout company'};
 if(answers.automation_scope==='multi_venture'||answers.buyer_family==='multi_venture'){
  const v1=extractOrg(answers.venture_1),v2=extractOrg(answers.venture_2);
  if(v1&&v2&&v1.toLowerCase()!==v2.toLowerCase()){
   const combined=`${v1} & ${v2}`;
   if(combined.length<=120)return {business:combined,business_source:'venture_1 & venture_2 answers'};
  }
 }
 for(const k of ORG_SCOPE_KEYS){
  const name=extractOrg(answers[k],k!=='profile');
  if(name)return {business:name,business_source:`${k} answer`};
 }
 return {business:null,business_source:null};
}
// The name on a cover, a file and the setup kit: the intake's business_name answer first, then the company typed at checkout
// ("TEST" on a founder's test order must not beat the name the buyer gave in the intake). Never the guessed names
// pageOneBusiness reads out of free text, and '' when neither was given (a household buyer's cover says "you").
export function coverName(answers,company=''){const b=pageOneBusiness(answers||{},company);return b.business&&(b.business_source==='business_name answer'||b.business_source==='checkout company')?b.business:'';}
export function pageOneFigures(answers,sections,{preparedFor=''}={}){
 const a=withPlanFromSections(answers,sections),m=calculateFinancialModel(a);
 if(m.scope_economics?.scope==='personal'){
  const p=m.scope_economics.personal;
  if(!p||p.time?.status!=='ready')return null;
  const tBase=p.time.scenarios.find(s=>s.name==='base');
  const cBase=p.cash?.status==='ready'?p.cash.scenarios.find(s=>s.name==='base'):null;
  const names=Object.fromEntries((sections?.['Workflow inventory']||[]).map(r=>[r.workflow_id,r.name]));
  const top=(sections?.['Prioritized opportunities']||[]).slice(0,3).map(r=>({id:r.workflow_id,name:names[r.workflow_id]??null}));
  const first=sections?.['Executive summary']?.[0]?.first_monday;
  const planCost=planCostFromSections(sections);
  const newCostMonthly=planCost?planCost.recurring_cents/100:(cBase?cBase.monthly_incremental_cost_cents/100:0);
  const nothingToBuy=planCost?(planCost.setup_cents===0&&planCost.recurring_cents===0&&!planCost.quotes.length):(cBase?cBase.year_one_total_cost_cents===0:true);
  return {...pageOneBusiness(answers,preparedFor),personal:true,top,
   hours_month:Math.round(tBase.annual_recovered_hours_hundredths/12)/100,
   // p8 (10 Dec 2026): a personal Blueprint leads with the hours back each week and the setup it gives, never a dollar line.
   hours_week:Math.round(tBase.annual_recovered_hours_hundredths/52)/100,
   workflows_planned:(sections?.['Prioritized opportunities']||[]).length,
   avoidable_cash_month_usd:cBase?Math.round(cBase.monthly_avoidable_cash_cents/100):0,
   new_cost_month_usd:newCostMonthly,
   nothing_to_buy:nothingToBuy,
   quote_needed:Boolean(planCost?.quotes?.length),
   first_monday:typeof first==='string'&&first.trim()?first.trim():null};
 }
 if(m.status!=='ready'||m.cost_source!=='plan')return null;
 const b=m.scenarios.find(s=>s.name==='base'),names=Object.fromEntries((sections?.['Workflow inventory']||[]).map(r=>[r.workflow_id,r.name]));
 const top=(sections?.['Prioritized opportunities']||[]).slice(0,3).map(r=>({id:r.workflow_id,name:names[r.workflow_id]??null}));
 const first=sections?.['Executive summary']?.[0]?.first_monday;
 return {...pageOneBusiness(answers,preparedFor),top,
  hours_month:Math.round(b.annual_freed_hours_hundredths/12)/100,value_month_usd:Math.round(b.annual_capacity_value_cents/1200),
  avoidable_cash_month_usd:Math.round(b.monthly_avoidable_cash_cents/100),
  // What the hours and cash figures come from, so page 1 can say it truly (buyer read 10 Dec 2026): the hours a week the
  // plan frees (never more than the eligible hours entered), the eligible hours entered, the base realization, and the
  // avoidable cash a month the buyer entered (their own figure, not one the plan proved).
  plan_hours_week:Number(m.modeled_hours_week_hundredths??m.inputs.finance_eligible_hours_week)/100,eligible_hours_week:Number(m.inputs.finance_eligible_hours_week)/100,
  realization_percent:b.realization_percent,avoidable_cash_entered_month_usd:Number(m.inputs.finance_avoidable_cash_month_usd)/100,
  new_cost_month_usd:b.monthly_incremental_cost_cents/100,nothing_to_buy:b.year_one_total_cost_cents===0&&!a.plan_quote_needed,
  quote_needed:Boolean(a.plan_quote_needed),
  first_monday:typeof first==='string'&&first.trim()?first.trim():null};
}
// §8b figure A, "new monthly spend in this plan" (PD127; coordinator catch on #149: A was always 0 because every
// production caller passed new_tools=[]). Built by code from the verified publication's own admitted Cost assumptions:
// only a recurring_cost in the one priced shape ("USD <amount> a month: <what>, source E<n>") counts, so every amount is
// evidence-cited and never model-arithmetic; None and Quote needed add nothing. The same tool priced the same on two
// workflows is counted once. laneOf(workflow_id) -> 'business' | 'personal' (combined and individual buyers).
// The plan's purchases priced on request (Quote needed, head or tail), each once, as its <what>: page 1 names them beside
// "no new tools" (paid TEST 19 Dec 2026, multi-venture: page 1 said "No new tools; everything uses what you already pay
// for" while Costs and capacity listed a Coupler.io seat priced on request). byUse: billed per token, never "a quote".
export function quotedToolsFromSections(sections,keep=()=>true){
 const out=[],seen=new Set();
 for(const r of Array.isArray(sections?.['Cost assumptions'])?sections['Cost assumptions']:[]){if(!keep(String(r?.workflow_id)))continue;
  for(const key of ['setup_cost','recurring_cost']){if(costFieldIssue(r?.[key],key))continue;const c=parseCostField(r[key]);if(!c)continue;
   for(const q of [...(c.kind==='quote'?[c.what]:c.kind==='use'?[c.what+BILLED_BY_USE]:[]),...(c.also||[])]){const byUse=q.endsWith(BILLED_BY_USE),what=(byUse?q.slice(0,-BILLED_BY_USE.length):q).replace(/\s*\(priced on request\)$/i,'').trim(),k=what.toLowerCase();
    if(!what||seen.has(k))continue;seen.add(k);out.push({what,byUse});}}}
 return out;
}
export function newToolsFromSections(sections,laneOf=()=>'business'){
 const out=[],seen=new Set();
 for(const r of Array.isArray(sections?.['Cost assumptions'])?sections['Cost assumptions']:[]){
  if(costFieldIssue(r?.recurring_cost,'recurring_cost'))continue;
  const c=parseCostField(r.recurring_cost);if(!c)continue;
  const lane=laneOf(String(r.workflow_id))==='personal'?'personal':'business';
  for(const x of [...(c.kind==='usd'&&c.monthly?[c]:[]),...(c.plus||[]).filter(p=>p.monthly)]){const key=lane+'|'+x.what.toLowerCase().replace(/\s+/g,' ')+'|'+x.cents;
   if(seen.has(key))continue;seen.add(key);
   out.push({product:x.what,usd_month:x.cents/100,lane,source:x.source,workflow_id:String(r.workflow_id)});}
 }
 return out;
}
