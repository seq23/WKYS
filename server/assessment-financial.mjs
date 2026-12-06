import {calculateFinancialModel,planHoursHundredths,financialFields,inspectFinancialInputs,inspectScopedFinancialInputs,scopedFinancialFieldRegistry,scopedFinancialFields} from '../assets/assessment-financial.js';
import {HttpError} from './funnel.mjs';
import {REPORT_MAX} from './blueprint-limits.mjs';

export const FINANCIAL_PLACEHOLDER='[SPRY SERVER FINANCIAL MODEL]';
const BEGIN='--- SPRY FINANCIAL MODEL v1 ---';
const END='--- END SPRY FINANCIAL MODEL ---';
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2});
const money=cents=>usd.format(cents/100);
const decimal=n=>(n/100).toFixed(2);
// Hours read as a person writes them (paid TEST batch on 76d8e89: "1560.00 hours" sat under "3,120 hours").
const hours=n=>(n/100).toLocaleString('en-US',{maximumFractionDigits:2});
const label=key=>[...financialFields,...scopedFinancialFieldRegistry].find(f=>f.key===key)?.label||key;
const scopedActive=(a,key)=>scopedFinancialFields(a).some(f=>f.key===key);

// Capture only normalized numeric values and invalid markers. No free-form
// intake, credentials or unrelated PII enter the export snapshot.
export function financialInputSnapshot(answers={}){
  const {values,missing}=inspectFinancialInputs(answers);
  const snapshot=Object.fromEntries(financialFields.filter(f=>!missing.includes(f.key)).map(f=>[f.key,Object.hasOwn(values,f.key)?(values[f.key]/100).toFixed(2):'invalid']));
  const model=calculateFinancialModel(answers);
  if(model.scope_economics){snapshot.automation_scope=answers.automation_scope;const inspected=inspectScopedFinancialInputs(answers);for(const f of scopedFinancialFieldRegistry){if(Object.hasOwn(inspected.values,f.key))snapshot[f.key]=(inspected.values[f.key]/100).toFixed(2);else if(Object.hasOwn(answers,f.key)&&(!scopedActive(answers,f.key)||typeof answers[f.key]!=='string'||answers[f.key].trim()))snapshot[f.key]='invalid';}}
  const plan=planHoursHundredths(answers.plan_hours_week);if(plan!==null&&model.status==='ready')snapshot.plan_hours_week=(Number(plan)/100).toFixed(2);
  return snapshot;
}

function renderBusinessModel(answers){
  const m=calculateFinancialModel(answers);
  const planned=Object.hasOwn(m,'plan_hours_week_hundredths');
  const lines=['Financial scenarios',BEGIN,planned?'Method: calculated from the hours a week each planned workflow frees (Prioritized opportunities), your hourly value and the costs entered in your intake, with the realization, weeks and timing assumptions stated below; nothing else is added.':'Method: calculated from the estimates entered in your intake and the realization, weeks and timing assumptions stated below; nothing else is added.'];
  if(m.status!=='ready'){
    lines.push('Status: quantitative financial scenarios unavailable. No missing value is treated as zero. No financial return or payback can be inferred.');
    if(m.missing.length)lines.push('Missing inputs: '+m.missing.map(label).join('; ')+'.');
    if(m.errors.length)lines.push('Inputs requiring correction: '+m.errors.map(e=>label(e.field)).join('; ')+'.');
    lines.push('Confirm these inputs with SPRY during review; enter an explicit zero only when the relevant cost or value is actually zero.',END);
    return lines.join('\n');
  }
  const i=m.inputs;
  // The headline first (5 Dec 2026): a CFO reads the first line as the verdict, and the cash-only ROI lines below leave
  // freed staff time out on purpose, so with no cash removed they read -100% while the plan frees real time.
  const b=m.scenarios.find(s=>s.name==='base');
  // No payback claim the numbers do not make (FTC lens, paid TEST batch on 76d8e89): "paid back in staff time" was printed
  // even when the freed time is worth less than the cost, and "does not yet cover" promised cover when monthly net is negative.
  // Review note (5 Dec 2026): every figure here is the customer's own estimate, so the headline says "would" and
  // "an estimated", never states savings as fact. When the staff time is worth less than the cost it states both and
  // recommends nothing; a $0 cost is never "not recovered".
  const cost=b.year_one_total_cost_cents,cash=b.annual_avoidable_cash_cents,time=b.annual_capacity_value_cents;
  const cashLine=cost===0?(cash===0?'it would remove no cash spending, and no year-one cost was entered':`it would also remove an estimated ${money(cash)} of cash spending a year, and no year-one cost was entered`)
   :cash===0?`it would remove no cash spending, so its year-one cost of ${money(cost)} would not be recovered in cash${time>=cost?' and the case rests on the staff time it would free':''}`
   :b.year_one_net_cash_cents<0?`it would also remove an estimated ${money(cash)} of cash spending a year, which would not cover the year-one cost of ${money(cost)}`
   :`it would also remove an estimated ${money(cash)} of cash spending a year, which would cover the year-one cost of ${money(cost)}`;
  lines.push(`In short (base case): this would free an estimated ${Math.round(b.annual_freed_hours_hundredths/100).toLocaleString('en-US')} hours of staff time a year, worth an estimated ${money(time)} at your hourly value (not cash); ${cashLine}.`);
  // Writer quality v2 (6 Dec 2026, buyer reads: "a cash ROI of -100% in every scenario" with no plain word on it): when
  // year one loses cash the block says so in plain words and what to do instead, from the figures alone.
  if(cost>0&&time+cash<cost)lines.push(`Plain verdict: at these figures the plan does not pay for itself in year one, even counting the freed staff time. Do not commit the ${money(cost)} until the 30-day pilot has measured the hours; start with the quick wins that need no purchase and the lowest-cost option in Implementation options, or do not go ahead.`);
  else if(cost>0&&cash<cost)lines.push(`Plain verdict: no cash comes back in year one; the ${money(cost)} buys staff time worth an estimated ${money(time)}. It is worth doing only if that time goes to work you value at ${money(i.finance_hourly_value_usd)} an hour; otherwise choose the lowest-cost option in Implementation options or wait.`);
  else if(cost>0)lines.push('Plain verdict: the cash spending it removes covers the year-one cost; the freed staff time comes on top.');
  lines.push('Status: illustrative estimate; the underlying workload, costs and feasibility have not been independently verified.',
    `Total scoped workload: ${hours(i.finance_total_hours_week)} hours/week. Eligible non-overlapping workload: ${hours(i.finance_eligible_hours_week)} hours/week.${planned?` Hours the planned workflows free, used below: ${hours(m.modeled_hours_week_hundredths)} hours/week.`:''} Capacity value: ${money(i.finance_hourly_value_usd)}/hour.`,
    `Potential avoidable cash spending: ${money(i.finance_avoidable_cash_month_usd)}/month. Total one-time investment: ${money(i.finance_setup_usd)}. Incremental recurring cost: ${money(i.finance_recurring_usd)}/month.`,
    'Assumed realization of eligible hours and avoidable cash spend: conservative 25%, base 50%, optimistic 75%. These are sensitivity assumptions, not empirical predictions. Uses 52 weeks and 12 months per year; assumes immediate steady state. Excludes ramp-up, tax, financing, inflation and any unmodeled costs. No guaranteed outcomes.');
  for(const s of m.scenarios){
    lines.push('',`${s.name.toUpperCase()} (${s.realization_percent}% assumed realization)`,
      `Annual freed capacity: ${hours(s.annual_freed_hours_hundredths)} hours; gross annual capacity value: ${money(s.annual_capacity_value_cents)} (not cash).`,
      `Monthly avoidable cash: ${money(s.monthly_avoidable_cash_cents)}; incremental recurring cost: ${money(s.monthly_incremental_cost_cents)}; monthly net cash: ${money(s.monthly_net_cash_cents)}.`,
      `Annual avoidable cash: ${money(s.annual_avoidable_cash_cents)}; year-one total investment including recurring costs: ${money(s.year_one_total_cost_cents)}; year-one net cash: ${money(s.year_one_net_cash_cents)}.`,
      `Year-one cash ROI: ${s.year_one_cash_roi_basis_points===null?'not defined (zero modeled cost)':decimal(s.year_one_cash_roi_basis_points)+'%'}. Cash payback: ${s.cash_payback_months_hundredths===null?'not reached at modeled monthly net cash':decimal(s.cash_payback_months_hundredths)+' months at steady state'}.${s.year_one_net_cash_cents<0?' In plain words: this case loses cash in year one.':''}`);
  }
  lines.push('','Cash ROI = (annual avoidable cash − upfront investment − 12 × incremental monthly cost) / (upfront investment + 12 × incremental monthly cost). Cash payback = upfront investment / positive monthly net cash. Capacity value is never added to cash ROI. Validate non-overlap, realized savings, actual quotations and adoption before committing funds.',END);
  return lines.join('\n');
}

// Canonical scope-specific text is part of the immutable financial block and
// therefore covered by publication hash, independent review and export verification.
const scopeLabels={personal:'Personal life',business:'One business',multi_venture:'Multiple ventures',department:'One department',division:'One division',initiative:'One AI initiative',portfolio_company:'One portfolio company',combined:'Combined personal and business'};
export function renderFinancialModel(answers){
 const m=calculateFinancialModel(answers),c=m.scope_economics;
 const base=renderBusinessModel(answers);
 if(!c)return base;
 // Read of the on-ddf341c batch: the internal version name and a ventures/personal-time warning printed for one plant or
 // one finance team read as boilerplate; each warning now prints only for the scope it is about.
 const lines=[`Scope economics: ${scopeLabels[c.scope]}.`, 'All figures are customer estimates, not verified outcomes.'+(c.scope==='combined'?' Personal time is kept apart from business capacity.':'')+(c.scope==='multi_venture'?' Estimates for different ventures are never combined.':'')];
 if(c.status==='invalid')lines.push('Scoped estimates invalid; correct the input before relying on any scoped estimate.');
 if(c.personal){const {time,cash}=c.personal;lines.push('Personal time recovery (not money):');if(time.status==='ready'){lines.push(`Scoped personal time: ${hours(time.inputs.personal_total_hours_week)} hours/week; eligible personal time: ${hours(time.inputs.personal_eligible_hours_week)} hours/week.`);for(const s of time.scenarios)lines.push(`${s.name}: ${hours(s.annual_recovered_hours_hundredths)} hours/year at ${s.realization_percent}% assumed realization.`);}else lines.push('Personal time estimate unavailable; enter total and eligible personal hours.');lines.push('Personal cash costs only (no valuation of time):');if(cash.status==='ready'){lines.push(`Avoidable personal cash: ${money(cash.inputs.personal_avoidable_cash_month_usd)}/month; one-time personal investment: ${money(cash.inputs.personal_setup_usd)}; incremental cost: ${money(cash.inputs.personal_recurring_usd)}/month.`);for(const s of cash.scenarios)lines.push(`${s.name} (${s.realization_percent}%): monthly net cash ${money(s.monthly_net_cash_cents)}; year-one net cash ${money(s.year_one_net_cash_cents)}; cash payback ${s.cash_payback_months_hundredths===null?'not reached':decimal(s.cash_payback_months_hundredths)+' months'}.`);}else lines.push('Personal cash scenario unavailable; enter all three personal cash estimates.');}
 if(c.ventures){lines.push(m.status==='ready'?'The business scenario above is a single bounded workflow-set estimate, not a portfolio-wide return. Separate venture scenarios are unavailable in this mode.':'Priority ventures are modeled separately. No portfolio-wide ROI or combined budget is calculated. Additional ventures remain inventory only.');for(const v of c.ventures){lines.push(`Priority venture ${v.slot}: ${v.model.status}.`);if(v.model.status==='ready'){const a=Object.fromEntries(Object.entries(v.model.inputs).map(([k,x])=>[k,(x/100).toFixed(2)]));lines.push(...renderBusinessModel(a).split('\n').slice(2,-1));}else lines.push('Separate venture estimate unavailable; enter all six estimates for that venture.');}}
 if(c.scope==='personal')return ['Financial scenarios',BEGIN,...lines,END].join('\n');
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
export function planHoursFromSections(sections){const rows=sections?.['Prioritized opportunities'];if(!Array.isArray(rows)||!rows.length||rows.some(r=>planHoursHundredths(r?.hours_week)===null))return null;return rows.reduce((a,r)=>a+planHoursHundredths(r.hours_week),0n);}
export function planHoursFromReport(report){
  const lines=String(report).replace(/\r\n?/g,'\n').split('\n'),start=lines.indexOf('Prioritized opportunities');if(start<0)return null;
  const values=[];for(let i=start+1;i<lines.length;i++){if(/^[A-Z][^:]*$/.test(lines[i]))break;const m=/^hours week: (.+)$/.exec(lines[i]||'');if(m)values.push(m[1]);}
  if(!values.length||values.some(v=>planHoursHundredths(v)===null))return null;return values.reduce((a,v)=>a+planHoursHundredths(v),0n);
}
export function withPlanHours(answers,plan){const a={...answers};delete a.plan_hours_week;if(typeof plan==='bigint'&&plan>0n)a.plan_hours_week=(Number(plan)/100).toFixed(2);return a;}
export function attachFinancialModel(report,answers,{draft=false}={}){
  const fail=message=>{throw new HttpError(draft?502:400,message);};
  if(typeof report!=='string')fail('Assessment report must be text.');
  const lines=report.replace(/\r\n?/g,'\n').split('\n');
  const hs=positions(lines,l=>heading(l)==='financial scenarios');
  const bs=positions(lines,l=>l.trim()===BEGIN),es=positions(lines,l=>l.trim()===END);
  const placeholders=positions(lines,l=>l.trim()===FINANCIAL_PLACEHOLDER);
  const replacement=renderFinancialModel(withPlanHours(answers,planHoursFromReport(report)));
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
 if(m.status!=='ready')return 'not_modeled: the customer figures are incomplete, so Financial scenarios shows no return';
 const base=m.scenarios.find(s=>s.name==='base');
 const time=base.annual_capacity_value_cents<=0?'no freed staff time is modeled':base.annual_capacity_value_cents<base.year_one_total_cost_cents?'freed staff time is modeled (capacity value, not cash), but the staff time is worth less than the cost':'the main return is freed staff time (capacity value, not cash)';
 const cash=base.year_one_total_cost_cents===0?(base.annual_avoidable_cash_cents===0?'no cash spending is removed and no cost was entered':'some cash spending is removed and no cost was entered'):base.annual_avoidable_cash_cents===0?'no cash spending is removed, so the cost is not recovered in cash':base.year_one_net_cash_cents<0?'some cash spending is removed, but those cash savings do not cover the cost in year one':'cash savings cover the cost in year one';
 return `base case: ${time}; ${cash}`;
}
