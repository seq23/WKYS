// §8b "Money you can keep" (design v7 PD127 to PD141, V30): one card, built by code, for every buyer. Every figure is
// arithmetic on the buyer's own answers and dated library list prices (server/vendor-prices.mjs datedRow); no figure
// is estimated, averaged or invented, and a row with no figure says what to check instead. The model writes only the
// one-line why per row, later, and never a number. The pinned words come from server/line-sets.mjs.
import {line,stateLine} from './line-sets.mjs';
import {buyerState} from './us-state.mjs';
import {datedRow,PRINT_MAX_AGE_DAYS} from './vendor-prices.mjs';

const str=v=>typeof v==='string'?v.trim():'';
const arr=v=>Array.isArray(v)?v:[];
// A money number the buyer typed: a finite amount above 0, else null (blank or "not sure" is never a figure, PD15).
const amount=v=>{const n=typeof v==='number'?v:typeof v==='string'&&/^\s*\$?\s*\d[\d,]*(?:\.\d+)?\s*$/.test(v)?Number(v.replace(/[$,\s]/g,'')):NaN;return Number.isFinite(n)&&n>0?n:null;};
const usd=n=>'$'+Math.round(n).toLocaleString('en-US');
const same=(a,b)=>str(a).toLowerCase()===str(b).toLowerCase()&&str(a)!=='';
// Fill a pinned line's {slots} ("${A}" keeps its dollar sign: the slot is {A}); a slot with no value is left out of the call, never guessed.
export function fill(id,vals={}){
 let t=line(id);
 for(const [k,v] of Object.entries(vals))t=t.split('{'+k+'}').join(String(v));
 return t;
}

// IF150, counsel 12 Dec 2026 (insurance-licensing and consumer-protection lenses): the insurance call script asks for a
// rate or retention offer only, never a coverage level, carrier or product, and carries this fixed line.
export const INSURANCE_SCRIPT_LINE='Ask about discounts and a better rate. Don’t cancel or drop coverage until a new policy is in place.';
// Fixed row text (design wording, PD128 to PD139); figures only through the pinned money lines.
export const ROW_TEXT=Object.freeze({
 cancel_setup:tool=>`Cancel ${tool} during setup.`,
 cancel_renewal:(tool,month)=>`Cancel ${tool} at renewal (${month}).`,
 seats:(tool,seats,n)=>`Check: ${tool} shows ${seats} seats; this plan uses ${n} people.`,
 one_ai_plan:'Pick one business AI plan; cancel the others after week 1.',
 pay_yearly:'Pay yearly only for a tool you have used for 3 months and will keep; start new tools monthly.',
 mailboxes:suite=>`Addresses that only forward or are shared can usually be aliases or groups in ${suite} at no extra cost, or Cloudflare Email Routing addresses. Check your plan before you remove a paid mailbox, and keep its mail first.`,
 domain_login:'Get your domain into the business\'s own account.',
 domain_transfer_check:'Check whether moving your domain registration to Cloudflare\'s at-cost price is worth it; never inside 60 days of buying or moving it.',
 card_fees:fees=>`At the volume and rate you gave, card fees are about ${usd(fees)} a year.`,
 card_fees_check:'Check your processor statement: total fees ÷ total sales.',
 ach:tool=>`Offer bank transfer (ACH) on larger invoices, and autopay for repeat clients; check whether ${tool||'your invoicing tool'} supports it.`,
 rate_review:'Ask your processor for a rate review once a year.',
 slow_pay:band=>`Your invoices take ${band} to be paid: list who owes what each Monday.`,
 paper_checks:'Check whether clients will pay by link or bank transfer instead; mailing and depositing checks takes time.',
 deposit_check:'Consider taking a deposit or the first month up front on new work; check any rules for your trade first.',
 separate_accounts:'If business and personal spending share an account, ask your accountant whether to separate them.',
 own_accounts:'Your domain, website, Google Business Profile, AI plan, every tool admin and any ad or social accounts should be in the business\'s own account, with you as an owner and a second admin you trust. Where a designer, agency or former staff member holds a login, ask for owner access (script included).',
 exit_check:'Before you buy: can you export your data and leave without a penalty? (check the terms).',
 phones:'Check: compare your phone bill with the phone add-on in your suite or a business phone app; keep your numbers by porting them, and never cancel before the port completes.',
 renewal:(tool,month)=>`Decide before ${month}: keep, renegotiate or cancel ${tool}. Ask for the price in writing.`,
 zero_budget:'Every card starts on tools you already have; a new tool shows only as "Later, if this pays back".',
 zero_budget_pilot:'Card 1 runs only on tools you already have; any purchase goes to your sponsor as an ask, with its lead time in "Waiting on others".',
 inside_company_ai:suite=>`Use what IT already licenses first (${suite}'s AI chat with company data protection, where your plan includes it: check with IT).`,
 procurement:'Ask procurement for a time-boxed pilot rather than a purchase.',
 baseline_case:'Your week-1 baseline is the business case for any spend.',
 // 20 Dec 2026 (her words: "teams in side companies can make suggestions"): owner money ideas reach a team inside a company
 // as ideas to pass on to whoever runs that area, never as moves they make themselves.
 pass_on_payments:'Idea to pass on to Finance: ask when the card processing rate was last reviewed, and whether large invoices can be paid by bank transfer instead of card.',
 pass_on_phones:'Idea to pass on to IT: ask for the paid mailboxes that only forward, and the phone lines or seats nobody uses.',
 pass_on_slow_pay:'Idea to pass on to Finance: if your customers pay slowly, ask whether reminders before the due date can go out automatically.',
 hire_alternatives:'Before you hire: options to compare are a part-time or seasonal helper, an outsourced service for this one job (bookkeeping, answering, scheduling), or a fractional specialist.',
 sbdc:'Small Business Development Centers and SCORE mentors give free advising.',
 nonprofit:'Nonprofit programmes from Google Workspace, Microsoft 365 and the AI vendors, only if your organisation is a registered nonprofit.',
 mep:'Your state\'s Manufacturing Extension Partnership gives low-cost help to small and mid-sized manufacturers.',
 family_plan:'Check whether a subscription you pay twice can be shared on your family plan.',
 bill_call:bill=>`Call script for ${bill}: ask for a better rate or a retention offer. Your AI drafts it; you make the call.${bill==='insurance'?' '+INSURANCE_SCRIPT_LINE:''}`,
 stop_test:'Test it: stop for two weeks and see who asks.',
 stop_merge:other=>`Merge it into ${other||'the other workflow'} before automating either.`,
 stop_keep:'Keep: required.',
 // Batch B item 19: the buyer already answered "yes, we use the result", so the check question would ask what they said.
 // A customer's call or form, or money coming in, starts it: someone is waiting on it, so the check question answers itself.
 stop_customer:'Keep: a customer starts it and waits on the answer.',
 stop_used:'Keep: you told us your team uses the result.',
 stop_refused:'Required: keep.',
 stop_ask:name=>`Check first: if ${name||'this workflow'} stopped for two weeks, would anyone ask for it? If not, stop it instead of automating it.`,
});
// The record a regulated pack must keep, named on every cancel or seat line (PD127).
// Each row's source is kept as the answer's id (render records), and printed in the buyer's words (HVAC owner paid run,
// 20 Dec 2026: the Workbook printed "From your answer: c8" and "§8 tools"). A source with no label here fails money-keep-test.
export const MONEY_SOURCE_LABEL=Object.freeze({c21:'the tools you want to cut',c10:'your seat counts',c8:'the AI tools you use',
 c9:'your email suite',c14:'your budget',spend:'what you can spend',domain_login:'who controls your domain',domain_cost:'what your domain costs',
 paid_mailboxes:'your paid mailboxes','card_volume, card_rate':'your card sales and card fee rate',invoice_size:'your typical invoice size',
 pay_methods:'how customers pay you',days_to_paid:'how fast customers pay',industry:'your industry','buyer type':'who you are buying for',
 phone_setup:'your phone setup',insurance_renewal:'your insurance renewal month','§8 tools':'the tools this plan adds',org_status:'your organisation type',
 otherwise:'what you would otherwise do',inside_owns:'the parts you run yourself',renewals:'your renewal months',i4:'your family plans',i_bills:'your household bills'});
export const moneySourceLabel=from=>MONEY_SOURCE_LABEL[from]||'your answers';
export const RECORD_DUTY=Object.freeze({wealth:'books and records',insurance:'books and records',accounting:'client files',law_pi:'client files',law_other:'client files',health_practice:'patient records'});
// Surcharging is never recommended; its one restricted line is suppressed for these (PD130).
export const NO_SURCHARGE_LINE=Object.freeze(['insurance','property_mgmt','law_pi','law_other','health_practice']);
const DEPOSIT_PACKS=['home_services','construction'];
const LOCAL_PACKS=['home_services','health_practice'],LARGE_HEADCOUNT=['51_200','201_1000','1000_plus'];
const BUSINESS_TYPES_NO_SUITE=['individual'];
import {INSIDE_COMPANY_TYPES as INSIDE} from '../assets/intake-v2.js'; // the one inside list
const PAID_AI=new Set(['chatgpt_plus','chatgpt_business','chatgpt_enterprise','claude_pro','claude_team','claude_max','claude_enterprise','gemini_advanced','gemini_business','copilot_pro','m365_copilot','perplexity_pro']);
const SUITE_NAME={google:'Google Workspace',microsoft:'Microsoft 365'};

function guard(pack){const duty=RECORD_DUTY[pack];return line('money_record_keeping_guard')+(duty?` For your practice that includes your ${duty}.`:'');}

// input: {answers, pack (industry pack id), new_tools:[{product, usd_month, lane}], doers (people named on full cards),
//  cards:[{id, name, needed, needed_other, required}], switches:[{tool, alternative}], hire_card:boolean, now}
// Returns {opener, rows, lanes:{business,personal}, page1:{business,personal}, stop_box, row_count, figure_rows}.
export function moneyKeep({answers={},pack='other',new_tools=[],doers=0,cards=[],switches=[],hire_card=false,now=Date.now(),edition=2}={}){
 const v=answers||{},type=str(v.c1),individual=type==='individual',inside=INSIDE.includes(type);
 // A published report (edition 1) re-renders the rows it was delivered with; the newer row rules are for new ones.
 const fresh=edition>=2;
 const rows=[],add=(r)=>rows.push({lane:individual?'personal':'business',figure_usd_year:null,math:null,lines:[],...r});
 const renewals=arr(v.renewals);
 const renewalOf=tool=>renewals.find(r=>same(r?.tool,tool)&&r?.month!=='not_sure');
 const cutTools=new Set();
 // PD128 and PD141: every c21 row by name; a cut with no replacement counts its full stated monthly cost x 12.
 for(const r of arr(v.c21)){const tool=str(r?.tool);if(!tool)continue;cutTools.add(tool.toLowerCase());
  const lane=individual?'personal':r?.lane==='personal'?'personal':'business',cost=amount(r?.usd),ren=renewalOf(tool),month=str(ren?.month);
  const sw=arr(switches).find(s=>same(s?.tool,tool));
  const swRow=sw?datedRow(str(sw.alternative),now):null,swPrice=swRow?listedMonthly(swRow,now):null;
  let figure=null,math=null;
  if(cost!=null&&sw&&swPrice!=null&&cost>swPrice.usd){figure=(cost-swPrice.usd)*12;math=fill('money_math_line',{X:fmt(cost),tool,alternative:swRow.product,Y:fmt(swPrice.usd),date:swPrice.as_of,'(X−Y)×12':fmt(figure),'time, features lost, plan limits, fees':'check what the cheaper plan leaves out'});}
  else if(cost!=null&&!sw){figure=cost*12;math=`You told us ${usd(cost)}/mo for ${tool} = about ${usd(figure)}/yr less once it is cancelled.`;}
  add({kind:'cut',what:month?ROW_TEXT.cancel_renewal(tool,month):ROW_TEXT.cancel_setup(tool),from:'c21',tool,lane,where:month?'renewal':'setup step 3',
   figure_usd_year:figure,math:math&&(ren?math+` From your next renewal in ${month}.`:math),monthly_usd:cost,lines:[guard(pack)]});}
 // Seats above the people this plan uses (c10 seats).
 const people=Math.max(0,Math.floor(Number(doers)||0));
 for(const r of arr(v.c10)){const seats=Number(r?.seats);if(str(r?.tool)&&Number.isFinite(seats)&&people>0&&seats>people)add({kind:'seats',what:ROW_TEXT.seats(str(r.tool),seats,people),from:'c10',tool:str(r.tool),where:'check',lines:[guard(pack)]});}
 // PD132: one AI plan.
 const ai=arr(v.c8).filter(x=>PAID_AI.has(x));
 if(ai.length>1)add({kind:'ai_plan',what:ROW_TEXT.one_ai_plan,from:'c8',where:'setup step 3',lines:[guard(pack)]});
 if(!inside)add({kind:'ai_plan_yearly',what:ROW_TEXT.pay_yearly,from:'c8',where:'setup step 1'});
 // An inside buyer gets the owner rows below only for the areas they run (inside_owns); the rest come back as ideas to
 // pass on, one per area, for the teams whose work touches customers or systems.
 const owns=area=>!inside||arr(v.inside_owns).includes(area);
 if(inside){
  // Payment ideas only for a team whose own work bills customers (it answered how it charges or where its money comes
  // from), and the card idea only when card payments are named (film-studio division paid run 395f0e8, 20 Dec 2026: a
  // post-production division was told to ask Finance about card processing rates).
  const bills=!!str(v.billing)&&v.billing!=='not_sure'||!!str(v.money_mix)&&v.money_mix!=='not_sure';
  if(!owns('payments')&&bills&&['functional','champion','division'].includes(type)){
   if(arr(v.pay_methods).includes('card')||/card/i.test(str(v.billing)))add({kind:'pass_on',what:ROW_TEXT.pass_on_payments,from:'inside_owns',where:'pass on'});
   add({kind:'pass_on',what:ROW_TEXT.pass_on_slow_pay,from:'inside_owns',where:'pass on'});}
  if(!owns('phones'))add({kind:'pass_on',what:ROW_TEXT.pass_on_phones,from:'inside_owns',where:'pass on'});
 }
 if(!individual){
  // PD129: domain and email.
  if(v.domain_login&&v.domain_login!=='me')add({kind:'domain',what:ROW_TEXT.domain_login,from:'domain_login',where:'waiting'});
  if(owns('phones')&&amount(v.domain_cost)!=null)add({kind:'domain',what:ROW_TEXT.domain_transfer_check,from:'domain_cost',where:'check'});
  const mailboxes=Number(v.paid_mailboxes);
  if(owns('phones')&&Number.isFinite(mailboxes)&&mailboxes>=1)add({kind:'email',what:ROW_TEXT.mailboxes(SUITE_NAME[v.c9]||'your email suite'),from:'paid_mailboxes',where:'check',lines:[guard(pack)]});
  // PD130: getting paid. Card fees only from the buyer's own volume and rate, never an assumed rate.
  const pays=owns('payments')?arr(v.pay_methods):[],cards_=pays.includes('card');
  if(cards_){const vol=amount(v.card_volume),rate=amount(v.card_rate);
   add({kind:'card_fees',what:vol!=null&&rate!=null?ROW_TEXT.card_fees(vol*(rate/100)*12):ROW_TEXT.card_fees_check,from:'card_volume, card_rate',where:'check'});
   if(['2500_10k','10k_plus'].includes(v.invoice_size)||(fresh?[].concat(v.billing||[]).some(b=>['retainer','subscription'].includes(b)):['retainer','subscription'].includes(v.billing)))add({kind:'ach',what:ROW_TEXT.ach(str(v.invoice_tool)),from:'invoice_size',where:'check',lines:[line('ach_confirmation_line')]});
   add({kind:'rate_review',what:ROW_TEXT.rate_review,from:'pay_methods',where:'check'});
   if(!NO_SURCHARGE_LINE.includes(pack))add({kind:'surcharging',what:line('surcharging_line'),from:'pay_methods',where:'check'});}
  if(owns('payments')&&['31_60','60_plus'].includes(v.days_to_paid))add({kind:'slow_pay',what:ROW_TEXT.slow_pay({'31_60':'31 to 60 days','60_plus':'over 60 days'}[v.days_to_paid]),from:'days_to_paid',where:'check'});
  if(pays.includes('check'))add({kind:'paper',what:ROW_TEXT.paper_checks,from:'pay_methods',where:'check'});
  // Who the small-business rows below are for (READ.md, 27 Dec 2026: a fund partner and a monthly bookkeeper were told to
  // take deposits, claim a Google Business Profile and see SCORE). Each follows the buyer's own answers.
  const fund=type==='pe',billing=[].concat(v.billing||[]),local=arr(v.channels).includes('maps')||LOCAL_PACKS.includes(pack);
  const depositWork=DEPOSIT_PACKS.includes(pack)||billing.some(b=>['per_job','hourly'].includes(b))||v.money_mix==='new';
  const smallFirm=!fund&&!individual&&!LARGE_HEADCOUNT.includes(v.p1_size);
  // Deposits, late fees and the MEP are owner-business moves: a division or team inside a company sets none of them (paid run
  // 3e81cc9, 20 Dec 2026: a corporate packaging division was told to take deposits and apply to its state MEP).
  if(!inside&&(!fresh||!fund&&!individual&&depositWork))add({kind:'deposits',what:ROW_TEXT.deposit_check,from:'industry',where:'check',lines:[...(DEPOSIT_PACKS.includes(pack)?[stateLine('deposits_line',buyerState({v2:v}))]:[]),line('late_fee_line')]});
  if(['solo','owner','combined'].includes(type))add({kind:'separate',what:pack==='accounting'?ROW_TEXT.separate_accounts.replace('ask your accountant whether to','decide whether to'):ROW_TEXT.separate_accounts,from:'buyer type',where:'check'});
  // PD135: phones and renewals.
  if(owns('phones')&&arr(v.phone_setup).some(p=>['landline','multi_line'].includes(p)))add({kind:'phones',what:ROW_TEXT.phones,from:'phone_setup',where:'check'});
  if(!inside&&str(v.insurance_renewal)&&v.insurance_renewal!=='not_sure')add({kind:'insurance',what:line('insurance_renewal_line'),from:'insurance_renewal',where:'renewal calendar'});
  // PD137: own your accounts, and an exit on every tool.
  if(!inside)add({kind:'own_accounts',what:ownAccounts(!fresh||local,type==='solo'&&v.domain_login!=='former_staff'),from:'buyer type',where:'check'});
  if(arr(new_tools).length)add({kind:'exit',what:ROW_TEXT.exit_check,from:'§8 tools',where:'check'});
  // PD133: eligibility checks, never a promised outcome.
  if(!inside&&['nonprofit','school'].includes(v.org_status))add({kind:'eligibility',what:ROW_TEXT.nonprofit,from:'org_status',where:'check',lines:[line('eligibility_line')]});
  if(!inside&&(!fresh||smallFirm&&pack!=='accounting'))add({kind:'eligibility',what:ROW_TEXT.sbdc,from:'buyer type',where:'check',lines:[line('eligibility_line')]});
  if(pack==='manufacturing'&&!inside)add({kind:'eligibility',what:ROW_TEXT.mep,from:'industry',where:'check',lines:[line('eligibility_line')]});
  // PD138: alternatives to hiring.
  if(hire_card)add({kind:'hiring',what:ROW_TEXT.hire_alternatives,from:'otherwise',where:'check',lines:[pack==='accounting'?line('worker_classification_line').replace('your accountant or employment lawyer','an employment lawyer'):line('worker_classification_line')]});
 }
 for(const r of renewals){const tool=str(r?.tool),month=str(r?.month);if(tool&&month&&month!=='not_sure'&&!cutTools.has(tool.toLowerCase()))add({kind:'renewal',what:ROW_TEXT.renewal(tool,month),from:'renewals',tool,where:'renewal calendar'});}
 // PD136: the $0 budget path and inside-company buyers with no budget.
 if(v.c14==='zero')add({kind:'zero_budget',what:ROW_TEXT.zero_budget,from:'c14',where:'plan'});
 // PD136: "not sure" is planned as "with approval". The pilot line sat inside this comment until 20 Dec 2026, so it never ran.
 // Said only when it is true: no new tool in the plan.
 if(inside&&['with_approval','no_budget','not_sure'].includes(v.spend)&&!arr(new_tools).length)add({kind:'zero_budget',what:ROW_TEXT.zero_budget_pilot,from:'spend',where:'plan'});
 // A team inside a company gets its own money moves whatever its budget (paid run 3e81cc9: once the owner-only deposit line
 // left inside buyers, a technology buyer with a budget had no rows at all).
 if(inside){if(SUITE_NAME[v.c9])add({kind:'zero_budget',what:ROW_TEXT.inside_company_ai(SUITE_NAME[v.c9]),from:'c9',where:'check'});
  add({kind:'zero_budget',what:ROW_TEXT.procurement,from:'buyer type',where:'check'});add({kind:'zero_budget',what:ROW_TEXT.baseline_case,from:'buyer type',where:'check'});}
 // PD139: household money (individuals and the personal lane of combined buyers).
 if(individual||type==='combined'){
  if(['apple_family','google_family'].includes(v.i4))add({kind:'household',lane:'personal',what:ROW_TEXT.family_plan,from:'i4',where:'check'});
  // IF150: the buyer chooses; a script per picked bill unless they said "No thanks" (prefilled Yes).
  if(v.i_bills_script!=='no')for(const b of arr(v.i_bills))if(str(b))add({kind:'household',lane:'personal',what:ROW_TEXT.bill_call(str(b)),from:'i_bills',where:'check'});
 }
 // PD131: stop or simplify first, per full card; never a stop item on a required step.
 const stop_box=[];
 const cardStops=arr(cards).map(c=>{if(c?.required!==true&&c?.needed==='not_sure')stop_box.push(str(c.name));return {id:c?.id,line:cardStop(c)};});
 // Net line per lane (PD127): A = new monthly spend in this plan, B = what the buyer said they'd cut.
 const lanes={};
 for(const lane of individual?['personal']:type==='combined'?['business','personal']:['business']){
  const A=arr(new_tools).filter(t=>(t?.lane==='personal'?'personal':'business')===lane).reduce((a,t)=>a+(amount(t?.usd_month)||0),0);
  const cut=rows.filter(r=>r.kind==='cut'&&r.lane===lane&&r.monthly_usd!=null);
  const B=cut.length?cut.reduce((a,r)=>a+r.monthly_usd,0):null;
  const total=rows.filter(r=>r.lane===lane&&r.figure_usd_year!=null).reduce((a,r)=>a+r.figure_usd_year,0);
  const figures=rows.filter(r=>r.lane===lane&&r.figure_usd_year!=null).length;
  lanes[lane]={A,B,net_line:B==null?fill('money_net_line',{A:fmt(A)}).replace(/ Spend you said you'd cut:.*$/,' '+line('money_net_line_blank')):fill('money_net_line',{A:fmt(A),B:fmt(B),'A−B':fmt(A-B)}).replace('$-','-$'),
   new_spend_line:`New monthly spend in this plan: ${'$'+fmt(A)}`,
   money_line:figures?fill('money_page1_line',{total:fmt(total)}):line('money_page1_line_nofigure'),total_usd_year:figures?total:null};
 }
 const opener=line('money_opener_pd127');
 return {opener,rows,card_stops:cardStops,stop_box,lanes,row_count:rows.length,figure_rows:rows.filter(r=>r.figure_usd_year!=null).length,
  // Page 1 (C4, PD127): a business buyer's page 1 shows the business lane only; an individual's shows the personal lane.
  page1:individual?lanes.personal:lanes.business};
}
// PD131: one card's "Stop or simplify first?" line, from its intake pick wf.<id>.needed. A required step never gets a
// stop item. No pick at all (and "used" is no stop line): null; the card writer prints the fixed check question.
export function cardStop(c){
 if(c?.required===true)return ROW_TEXT.stop_refused;
 if(c?.needed==='not_sure')return ROW_TEXT.stop_test;
 if(c?.needed==='duplicates')return ROW_TEXT.stop_merge(str(c.needed_other));
 if(c?.needed==='required')return ROW_TEXT.stop_keep;
 if(c?.needed==='used')return ROW_TEXT.stop_used;
 // The buyer did not answer "would anyone notice": the row's own picks (how it starts, how it ends) still say when it is obvious.
 if(c?.starts==='call'||c?.starts==='form'||c?.ends==='payment'||c?.o_after_hours==='yes')return ROW_TEXT.stop_customer;
 return null;
}
// Whole dollars with thousands commas; cents only when the buyer gave cents.
const fmt=n=>Number.isInteger(Math.round(n*100)/100)?Math.round(n).toLocaleString('en-US'):(Math.round(n*100)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
// A dated library row's lowest monthly list price, and its as-of month; null when the row is too old to print (PD23).
function listedMonthly(row,now){
 const t=Date.parse(row.checked_at);if(!Number.isFinite(t)||now-t>PRINT_MAX_AGE_DAYS*86400000)return null;
 const prices=arr(row.price_lines).map(l=>{const m=/USD\s*([\d,]+(?:\.\d+)?)/.exec(l);if(!m)return null;const n=Number(m[1].replace(/,/g,''));return /per year|a year/i.test(l)&&!/per month/i.test(l)?n/12:n;}).filter(n=>n!=null);
 if(!prices.length)return null;
 return {usd:Math.min(...prices),as_of:new Date(t).toLocaleString('en-US',{month:'long',year:'numeric',timeZone:'UTC'})};
}

// ---- checks (copy test, PD127, PD141) ----
// Code bans: a savings promise, a guaranteed or qualifying outcome, an estimated or industry-average saving, and any
// surcharging recommendation. "Less", "about", "stop spending" and the math line are allowed.
export const MONEY_BANS=Object.freeze([
 ['you will save',/\byou\s+will\s+save\b/i],['you\'ll save',/\byou(?:'|’)ll\s+save\b/i],['guaranteed',/\bguarantee(?:d|s)?\b/i],
 ['you qualify',/\byou\s+qualify\b/i],['you\'ll get',/\byou(?:'|’)ll\s+get\b/i],
 ['estimated or industry-average saving',/\b(?:industry[- ]average|estimated|typical|average)\s+(?:annual\s+|monthly\s+)?savings?\b/i],
 ['surcharging recommendation',/\b(?:add|charge|pass(?:ing)?\s+on|apply|start)\s+(?:a\s+)?(?:card\s+)?(?:surcharge|convenience\s+fee)s?\b/i],
]);
export function moneyFindings(text){
 const s=String(text??''),out=[];
 // "You may qualify" (the pinned eligibility line) is allowed; "you qualify" alone is not.
 const plain=s.split(line('eligibility_line')).join(' ');
 for(const [name,re] of MONEY_BANS)if(re.test(plain))out.push({check:'money_bans',issue:`Banned money wording "${name}": figures print only as the math on the buyer's own answers.`});
 return out;
}
// Every c21 row with a value appears by name in the rendered text (PD141 TEST).
export function c21Findings(text,answers={}){
 const s=String(text??'').toLowerCase(),out=[];
 for(const r of arr(answers?.c21)){const tool=str(r?.tool);if(tool&&amount(r?.usd)!=null&&!s.includes(tool.toLowerCase()))out.push({check:'c21',issue:`The tool "${tool}" the buyer said they'd cut ($${amount(r.usd)}/mo) is not named in §8b.`});}
 return out;
}
// A §8b with no rows is flagged before release (PD127 cockpit; PD85).
export const moneyKeepFlags=m=>m.row_count?[]:[{check:'money_rows',issue:'§8b has no rows: flag before release.'}];
// The opener promises "list prices dated below" only when a printed row carries one (the math line is the only dated price).
export const openerFor=(opener,rows)=>rows.some(r=>r.math)?opener:opener.replace(' and list prices dated below','');
// A business of one has had no staff to hold a login, unless they said a former one does.
function ownAccounts(local,alone){
 const text=local?ROW_TEXT.own_accounts:ROW_TEXT.own_accounts.replace(' Google Business Profile,','');
 return alone?text.replace('a designer, agency or former staff member','a designer or agency'):text;
}
// The text a §8b renders to, for the checks above and for the writer's facts sheet.
export function moneyKeepText(m,{lane=null}={}){
 const rows=m.rows.filter(r=>!lane||r.lane===lane);
 return [openerFor(m.opener,rows),...rows.map(r=>[r.what,r.math,...r.lines].filter(Boolean).join(' ')),...Object.entries(m.lanes).filter(([k])=>!lane||k===lane).map(([,l])=>l.net_line)].join('\n');
}
