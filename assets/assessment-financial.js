// Versioned, deterministic arithmetic shared by the intake UI and server.
// Amounts are USD cents; hours are hundredths of an hour. Inputs are estimates,
// not verified savings. No provider, network call, or model inference is used.
export const FINANCIAL_MODEL_VERSION = 'spry-financial-v1';
export const financialFields = Object.freeze([
  {key:'finance_total_hours_week',label:'Total working hours per week across the people in scope',unit:'hours/week',max:100000,help:'Include the total workload for the same people and workflows used below.'},
  {key:'finance_eligible_hours_week',label:'Non-overlapping recurring hours per week that AI could realistically assist',unit:'hours/week',max:100000,help:'Count every recurring admin task (month-end close, chasing people for missing items, reconciliation, billing, client email), each once. Do not exceed the total workload.'},
  {key:'finance_hourly_value_usd',label:'Estimated value of one hour of freed capacity',unit:'USD/hour',max:10000,help:'This is a capacity valuation, not a cash saving or a new revenue forecast.'},
  {key:'finance_avoidable_cash_month_usd',label:'Current monthly cash spending that could genuinely be eliminated',unit:'USD/month',max:100000000,help:'Use only separately identifiable avoidable costs. Do not count the value of freed staff time as cash.'},
  {key:'finance_setup_usd',label:'Total one-time investment for the modeled project',unit:'USD',max:100000000,help:'Include relevant assessment, implementation, migration and training costs once. This estimate does not set the price of any SPRY offer.'},
  {key:'finance_recurring_usd',label:'New incremental recurring operating cost after implementation',unit:'USD/month',max:100000000,help:'Include incremental software, model usage, support and other recurring costs; do not include existing unchanged costs.'}
].map(Object.freeze));
const fieldByKey = new Map(financialFields.map(f=>[f.key,f]));
export const isFinancialField = key=>fieldByKey.has(key);

function parseHundredths(value,max){
  if(value===undefined || value==='') return {missing:true};
  if(typeof value!=='string' || value.length>24) return {invalid:true};
  const text=value.trim();
  if(!text) return {missing:true};
  // Reject exponent notation, signs, currency formatting, non-finite numbers,
  // and precision that would otherwise be silently rounded.
  if(!/^\d{1,9}(?:\.\d{1,2})?$/.test(text)) return {invalid:true};
  const [whole,fraction='']=text.split('.');
  const n=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  return Number.isSafeInteger(n)&&n>=0&&n<=max*100 ? {value:n} : {invalid:true};
}

export function inspectFinancialInputs(answers={}){
  const values={},missing=[],errors=[];
  for(const field of financialFields){
    const result=parseHundredths(Object.hasOwn(answers||{},field.key)?answers[field.key]:undefined,field.max);
    if(result.invalid) errors.push({field:field.key,message:`${field.label}: enter a decimal from 0 to ${field.max} with at most two decimal places.`});
    else if(result.missing) missing.push(field.key);
    else values[field.key]=result.value;
  }
  if(Object.hasOwn(values,'finance_total_hours_week')&&Object.hasOwn(values,'finance_eligible_hours_week')&&values.finance_eligible_hours_week>values.finance_total_hours_week){
    errors.push({field:'finance_eligible_hours_week',message:'Eligible weekly hours cannot exceed total weekly working hours.'});
  }
  return {status:errors.length?'invalid':missing.length?'incomplete':'ready',missing,errors,values};
}

// Round half away from zero using integer arithmetic. BigInt intermediates
// prevent rounding drift/overflow even at the declared input limits.
function roundDiv(n,d){
  if(d<=0n) throw new RangeError('Positive divisor required');
  const sign=n<0n?-1n:1n;
  return sign*((n*sign*2n+d)/(2n*d));
}
function safe(n){const value=Number(n);if(!Number.isSafeInteger(value))throw new RangeError('Financial result exceeds safe integer range');return value;}
// The plan's own hours a week as hundredths (from "14" or "14.5"), or null when absent or not a plain positive number.
export function planHoursHundredths(value){const s=String(value??'').trim();if(!/^\d{1,6}(?:\.\d{1,2})?$/.test(s))return null;const [w,f='']=s.split('.');const h=BigInt(w)*100n+BigInt((f+'00').slice(0,2));return h>0n?h:null;}
function calculateBusinessFinancialModel(answers={}){
  const inspected=inspectFinancialInputs(answers);
  const basis={version:FINANCIAL_MODEL_VERSION,currency:'USD',weeks_per_year:52,months_per_year:12,source:'customer_entered_estimates',rates_are_assumptions:true};
  // A v2 intake (intake-v2.js moneyInputs) leaves out what it never asked: the eligible hours when a workflow's minutes are
  // "Not sure" (the plan's own hours are used, finance_hours_from_plan) and a budget band with no top (no ceiling). Both
  // are allowed only in a priced Blueprint with planned hours; anything else missing still makes the model incomplete.
  const plan=planHoursHundredths(answers.plan_hours_week),fromPlan=answers.finance_hours_from_plan==='yes'&&plan!==null;
  const planCost=Object.hasOwn(answers,'plan_setup_usd')||Object.hasOwn(answers,'plan_recurring_usd');
  const may=new Set([...(fromPlan?['finance_total_hours_week','finance_eligible_hours_week']:[]),...(planCost?['finance_setup_usd','finance_recurring_usd']:[])]);
  const missing=inspected.missing.filter(k=>!may.has(k)),status=inspected.errors.length?'invalid':missing.length?'incomplete':'ready';
  if(status!=='ready')return {...basis,status,missing:inspected.missing,errors:inspected.errors,scenarios:[]};
  const v=inspected.values;
  // Writer quality v2 (6 Dec 2026): the hours come from the plan itself (the sum of each planned workflow's hours a week),
  // never more than the eligible hours entered, so every headline figure is the plan's own hours x your hourly value.
  const entered=fromPlan&&!Object.hasOwn(v,'finance_eligible_hours_week')?null:BigInt(v.finance_eligible_hours_week);
  const hours=entered===null?plan:plan!==null&&plan<entered?plan:entered,hourValue=BigInt(v.finance_hourly_value_usd),avoidable=BigInt(v.finance_avoidable_cash_month_usd);
  // Money fix (6 Dec 2026, a buyer read "COST $2,160" and "-100% ROI" on a plan that buys nothing): in a Blueprint the cost
  // is the plan's own priced setup and monthly costs (sum of Cost assumptions), never the budget the customer entered; the
  // budget is only a ceiling the money section checks against. Without plan costs (intake preview, older publications)
  // the entered figures are the modeled cost, as before.
  let setup=BigInt(v.finance_setup_usd??0),recurring=BigInt(v.finance_recurring_usd??0);
  if(planCost){
   const s=parseHundredths(answers.plan_setup_usd,100000000),r=parseHundredths(answers.plan_recurring_usd,100000000);
   if(!Object.hasOwn(s,'value')||!Object.hasOwn(r,'value'))return {...basis,status:'invalid',missing:[],errors:[{field:'plan_cost',message:'The plan\'s own costs could not be read from Cost assumptions.'}],scenarios:[]};
   setup=BigInt(s.value);recurring=BigInt(r.value);
  }
  const scenarios=[['conservative',25],['base',50],['optimistic',75]].map(([name,realizationPercent])=>{
    const rate=BigInt(realizationPercent);
    const annualHours=roundDiv(hours*52n*rate,100n);
    const annualCapacity=roundDiv(hours*52n*rate*hourValue,10000n);
    const monthlyCash=roundDiv(avoidable*rate,100n);
    // Use the same rounded monthly cash flow for all cash totals and payback.
    const annualCash=monthlyCash*12n;
    const monthlyNet=monthlyCash-recurring;
    const totalYearOneCost=setup+recurring*12n;
    const yearOneNet=annualCash-totalYearOneCost;
    return {name,realization_percent:realizationPercent,
      annual_freed_hours_hundredths:safe(annualHours),annual_capacity_value_cents:safe(annualCapacity),
      monthly_avoidable_cash_cents:safe(monthlyCash),annual_avoidable_cash_cents:safe(annualCash),
      monthly_incremental_cost_cents:safe(recurring),monthly_net_cash_cents:safe(monthlyNet),
      upfront_cost_cents:safe(setup),year_one_total_cost_cents:safe(totalYearOneCost),year_one_net_cash_cents:safe(yearOneNet),
      year_one_cash_roi_basis_points:totalYearOneCost>0n?safe(roundDiv(yearOneNet*10000n,totalYearOneCost)):null,
      cash_payback_months_hundredths:monthlyNet>0n?safe(roundDiv(setup*100n,monthlyNet)):null};
  });
  return {...basis,status:'ready',inputs:{...v},...(plan!==null?{plan_hours_week_hundredths:safe(plan),modeled_hours_week_hundredths:safe(hours)}:{}),...(planCost?{cost_source:'plan',plan_setup_cents:safe(setup),plan_recurring_cents:safe(recurring)}:{}),scenarios};
}

// P1.3: independent economics lanes. Never use a personal hourly wage or add
// separate venture models to an aggregate. All new fields are optional.
export const SCOPE_ECONOMICS_VERSION='spry-scope-economics-v1';
const supportedScopes=new Set(['personal','business','multi_venture','department','division','initiative','portfolio_company','combined']);
const personalFields=[
 {key:'personal_total_hours_week',label:'Personal time in the bounded workflow set',unit:'hours/week',max:168,help:'Count only time in scope, not all waking hours.'},
 {key:'personal_eligible_hours_week',label:'Personal time that AI could assist',unit:'hours/week',max:168,help:'Exclude business hours and overlapping tasks.'},
 {key:'personal_avoidable_cash_month_usd',label:'Personal avoidable cash costs',unit:'USD/month',max:100000000,help:'Only actual spending that could be eliminated, never a value assigned to your time.'},
 {key:'personal_setup_usd',label:'Personal one-time investment',unit:'USD',max:100000000,help:'Exclude business costs; allocate shared costs only once.'},
 {key:'personal_recurring_usd',label:'Personal incremental operating costs',unit:'USD/month',max:100000000,help:'Exclude costs already counted for a business.'}
].map(Object.freeze);
const ventureFields=[1,2].flatMap(n=>financialFields.map(f=>Object.freeze({...f,key:`venture${n}_${f.key}`,label:`Priority venture ${n}: ${f.label}`,help:f.help+' Exclude the other venture and personal costs.'})));
const allScopedFields=[...personalFields,...ventureFields];
export const isScopedFinancialField=key=>allScopedFields.some(f=>f.key===key);
export const scopedFinancialFieldRegistry=Object.freeze([...allScopedFields]);
export function scopedFinancialFields(a={}){return [...(['personal','combined'].includes(a.automation_scope)?personalFields:[]),...(a.automation_scope==='multi_venture'?ventureFields:[])];}
const present=v=>v!==undefined&&!(typeof v==='string'&&!v.trim());
export function inspectScopedFinancialInputs(a={}){
 const fields=scopedFinancialFields(a),active=new Set(fields.map(f=>f.key)),values={},errors=[];
 for(const f of allScopedFields){if(!Object.hasOwn(a,f.key))continue;if(!active.has(f.key)){errors.push({field:f.key,message:'Financial input is outside the selected scope.'});continue;}const r=parseHundredths(a[f.key],f.max);if(r.invalid)errors.push({field:f.key,message:`${f.label}: enter a decimal from 0 to ${f.max} with at most two decimal places.`});else if(!r.missing)values[f.key]=r.value;}
 for(const [total,eligible] of [['personal_total_hours_week','personal_eligible_hours_week'],...[1,2].map(n=>[`venture${n}_finance_total_hours_week`,`venture${n}_finance_eligible_hours_week`])])if(Object.hasOwn(values,total)&&Object.hasOwn(values,eligible)&&values[eligible]>values[total])errors.push({field:eligible,message:'Eligible hours cannot exceed total hours in this lane.'});
 if(a.automation_scope==='personal'&&financialFields.some(f=>present(a[f.key])))errors.push({field:'automation_scope',message:'Personal-only scope cannot include business financial estimates.'});
 if(a.automation_scope==='multi_venture'&&ventureFields.some(f=>present(a[f.key]))&&financialFields.some(f=>present(a[f.key])))errors.push({field:'automation_scope',message:'Use either separate venture estimates or a bounded business-set estimate, not both.'});
 return {status:errors.length?'invalid':'valid',values,errors};
}
function personalEconomics(values){
 const timeKeys=personalFields.slice(0,2).map(f=>f.key),cashKeys=personalFields.slice(2).map(f=>f.key);
 const missingTime=timeKeys.filter(k=>!Object.hasOwn(values,k)),missingCash=cashKeys.filter(k=>!Object.hasOwn(values,k));
 const time={status:missingTime.length?'incomplete':'ready',missing:missingTime,scenarios:[]};
 if(!missingTime.length){time.inputs=Object.fromEntries(timeKeys.map(k=>[k,values[k]]));time.scenarios=[25,50,75].map((r,i)=>({name:['conservative','base','optimistic'][i],realization_percent:r,annual_recovered_hours_hundredths:safe(roundDiv(BigInt(values.personal_eligible_hours_week)*52n*BigInt(r),100n))}));}
 const cash={status:missingCash.length?'incomplete':'ready',missing:missingCash,scenarios:[]};
 if(!missingCash.length){cash.inputs=Object.fromEntries(cashKeys.map(k=>[k,values[k]]));const model=calculateBusinessFinancialModel({finance_total_hours_week:'0',finance_eligible_hours_week:'0',finance_hourly_value_usd:'0',...Object.fromEntries(cashKeys.map(k=>[k.replace('personal_','finance_'),(values[k]/100).toFixed(2)]))});cash.scenarios=model.scenarios.map(({annual_capacity_value_cents,annual_freed_hours_hundredths,...s})=>s);}
 return {time,cash};
}
export function calculateFinancialModel(a={}){
 const base=calculateBusinessFinancialModel(a);
 if(!supportedScopes.has(a.automation_scope))return base;
 const inspected=inspectScopedFinancialInputs(a),scope=a.automation_scope;
 const context={version:SCOPE_ECONOMICS_VERSION,scope,status:inspected.status,errors:inspected.errors};
 if(inspected.status==='invalid'){const {inputs,...rest}=base;return {...rest,status:'invalid',missing:base.missing||[],errors:[...(base.errors||[]),...inspected.errors],scenarios:[],scope_economics:context};}
 if(['personal','combined'].includes(scope))context.personal=personalEconomics(inspected.values);
 if(scope==='multi_venture')context.ventures=[1,2].map(n=>({slot:n,model:calculateBusinessFinancialModel(Object.fromEntries(financialFields.filter(f=>Object.hasOwn(inspected.values,`venture${n}_${f.key}`)).map(f=>[f.key,(inspected.values[`venture${n}_${f.key}`]/100).toFixed(2)])))}));
 return {...base,scope_economics:context};
}
