// SPRY AI Blueprint intake v2 (the expert panel's final intake, 11 Dec 2026, with the owner's two overrides of that day:
// every workflow gets the SAME card with one required minimum and everything else optional and open, and optional
// free-writing boxes on every card and at the end of every section; and no PII scanning: clear warnings put the
// burden on the buyer, matching the Blueprint agreement). One pure module shared by the page, the server and the
// founder cockpit: the field spec, validation, ranking, contradiction flags, the cockpit summary, and the bridge to
// and from v1 (free-text) intakes.
//
// Answers are stored as answers.v2 with answers.intake_version=2. Every field has a stable ID (c13, s2, wf.<id>.minutes)
// so a Blueprint number traces back to the answer it came from. "Not sure" (NOT_SURE) counts as answered everywhere.
// An hours estimate is never inflated: a "Not sure" frequency or time counts as 0 hours, labelled "measure in week 1".
import {INDUSTRIES,INDUSTRY_BY_ID,SAFETY_CRITICAL,RETIRED_INDUSTRIES} from './intake-v2-industries.js';
export {INDUSTRIES,SAFETY_CRITICAL};
export const NOT_SURE='not_sure';
// The goals line's time-back clause, always last. The sponsor call cuts goals here (server/growth-parts.mjs sponsorInput):
// family and rest answers never reach a sponsor.
export const TIME_BACK_CLAUSE='. With 10 hours a week back they would: ';
export const MEASURE='measure in week 1';
export const INTAKE_VERSION=2;
export const MAX_WORKFLOWS=200; // abuse bound only; the buyer is never capped in practice (top 15 get full plans)
export const FULL_PLANS=15;
export const NOTE_HINT='Tell us anything; we’ll turn it into a plan or tell you what we’d do instead.';
// Counsel (P2e, 12 Dec 2026) extended the free-text reminder so a door code is never typed into a box.
export const NOTE_REMINDER='No real customer names or details. Use nicknames and made-up examples. Use first names or roles; no account numbers, passwords or door codes.';

export const BUYER_TYPES=Object.freeze([
 ['solo','Solopreneur','You run a business on your own, maybe with occasional help.'],
 ['owner','Business owner or CEO','You own or run a business with staff.'],
 ['multi_venture','Multi-venture operator','You run two or more businesses or ventures.'],
 ['functional','Department or functional leader','You lead one function, like finance, operations, sales or support.'],
 ['ai_leader','AI transformation leader','You own an AI mandate or a pilot across a company.'],
 ['technology','Technology or IT leader','You own systems, security and integrations.'],
 ['division','Division or regional head','You run a division, plant group or region inside a larger company.'],
 ['pe','PE operating partner','You drive value creation at a portfolio company.'],
 ['champion','Internal champion','You want to bring AI to your team and need a case for your boss.'],
 ['individual','Individual or household','This is for your personal life, not a business.'],
 ['combined','Personal and business together','You want one plan that covers your business and your personal life, kept separate.'],
 ['unknown','Something else','None of these fit; tell us your role.']
].map(([id,label,hint])=>Object.freeze({id,label,hint})));
const TYPE_IDS=BUYER_TYPES.map(t=>t.id);
export const SOLO_LIKE=Object.freeze(['solo','individual']); // no team questions
export const isTeamType=t=>!SOLO_LIKE.includes(t);
const SMALL=['individual','solo','combined','owner','multi_venture'];
const ANNUALISED=['pe','division','ai_leader'];
// Legacy scope for the v1 engine and the cockpit queue (assets/assessment-questions.js scopes).
export const TYPE_SCOPE=Object.freeze({individual:'personal',solo:'business',owner:'business',multi_venture:'multi_venture',combined:'combined',functional:'department',division:'division',ai_leader:'initiative',technology:'initiative',champion:'initiative',pe:'portfolio_company',unknown:'business'});

// The agent questions show only to a buyer who may get an agent, and a hidden one is never required.
// The sales line beside the agents choice; written for a business, so an individual is not shown it.
export const AGENT_PITCH=Object.freeze(['Already have an AI agent? Give it a job description.','Your $1,500 Blueprint plans up to 15 workflows. Want an agent? You also get its job, its limits and a seven-part test, written for your business.']);
const wantsAgent=v=>v.agents_pref==='agents'||v.agents_pref==='mix';
const askWhen=v=>wantsAgent(v)||v.agents_pref==='you_decide'||v.agents_pref==='not_sure';
const usesAgent=v=>wantsAgent(v)&&['keep','custom','both'].includes(v.agent_choice);
const o=(...pairs)=>pairs.map(([id,label])=>Object.freeze({id,label}));
const MOOD=o(['keen','Keen'],['mixed','Mixed'],['wary','Wary']);
const YESNO=o(['yes','Yes'],['no','No']);
const HEADCOUNT=o(['1','Just me'],['2_5','2-5'],['6_15','6-15'],['16_50','16-50'],['51_200','51-200'],['201_1000','201-1,000'],['1000_plus','1,000+']);
const LIFE=o(['household','Household'],['money','Money and bills'],['calendar','Family calendar'],['health','Health admin'],['home','Home upkeep'],['learning','Learning'],['side_project','Side project']);

const GOALS=[
 ['hours_back','Get hours back every week',null],
 ['faster_replies','Reply to customers faster',['solo','owner','multi_venture','combined','functional','division','pe','champion','unknown']],
 ['fewer_errors','Fewer mistakes and less redoing',null],
 ['more_without_hiring','Handle more work without hiring',['solo','owner','multi_venture','combined','functional','division','pe']],
 ['cut_tools','Cut software spend',null],
 ['never_miss','Never miss a deadline, bill or follow-up',null],
 ['calm_inbox','A calmer inbox',null],
 ['reporting','Reports that build themselves',['solo','owner','multi_venture','combined','functional','division','pe','ai_leader','technology','champion','unknown']],
 ['renewals','No missed renewals or client follow-ups',['solo','owner','multi_venture','combined','functional','division','pe','champion','unknown']],
 ['prove_value','Prove AI value to leadership',['functional','ai_leader','technology','division','pe','champion']],
 ['safe_use','Safe, approved AI use across the team',['functional','ai_leader','technology','division','champion','owner']],
 ['margin','Better margin',['pe','division','owner']],
 ['grow_revenue','Grow revenue / win more work',TYPE_IDS.filter(t=>t!=='individual')],
 ['separation','Keep each side or venture cleanly separate',['multi_venture','combined']],
 ['family_time','More time for family and life',['individual','combined','solo','owner']],
 ['learn_ai','Learn to use AI well myself',['individual','solo','combined','champion','unknown']],
 ['repeatable','A playbook to repeat across companies or units',['pe','multi_venture','division']],
 ['adoption','The team actually uses it',['functional','ai_leader','champion','division','owner','technology']]
];
export const goalOptions=t=>o(...GOALS.filter(([, ,ts])=>!ts||ts.includes(t)).map(([id,label])=>[id,label]));
const TIME_BACK_BIZ=[['grow','Grow the business',null],['serve','Serve customers better',null],['plan','Think and plan',null],['lead','Lead the team',TYPE_IDS.filter(t=>!['solo','individual'].includes(t))],['build','Build something new',null],['family','Family and life',null],['rest','Rest',null]];
const TIME_BACK_PERSONAL=o(['health','Health'],['family','Family'],['learning','Learning'],['career','My career'],['side_project','A side project'],['rest','Rest']);
// The ONE list of buyers who work inside a larger company (20 Dec 2026: five copies disagreed). Every file imports it.
export const INSIDE_COMPANY_TYPES=Object.freeze(['functional','ai_leader','technology','champion','division']);
export const insideCompany=v=>INSIDE_COMPANY_TYPES.includes(typeOf(v));
// What an inside buyer runs themselves (inside_owns). Owner questions in these areas show to an inside buyer only when
// they tick the area: a marketing lead owns the website and ads, a finance lead how customers pay, an IT lead phones,
// domains and mailboxes. Owners and everyone outside a company always see them. Insurance and tax status are owner-only.
export const OWN_AREAS=Object.freeze(['site_ads','payments','phones']);
export const ownsArea=(v,area)=>!insideCompany(v)||(Array.isArray(v?.inside_owns)&&v.inside_owns.includes(area));
const OWNER_ONLY=v=>!insideCompany(v);
export function timeBackOptions(t){if(t==='individual')return TIME_BACK_PERSONAL;return o(...TIME_BACK_BIZ.filter(([, ,ts])=>!ts||ts.includes(t)).map(([id,label])=>[id,id==='grow'&&INSIDE_COMPANY_TYPES.includes(t)?'Grow my area':label]));}
const SETUP=[['me','Me',null],['my_team','Someone on my team',['owner','functional','ai_leader','technology','division','pe','champion','multi_venture','combined','unknown']],['it','Our IT team',['owner','functional','ai_leader','technology','division','pe','champion','unknown']],['va','My assistant or VA',['solo','owner','multi_venture','combined']],['household','Someone in my household',['individual','combined']],['company_team','The company’s own team',['pe']],['hire','We’d hire outside help',null]];
export const setupOptions=t=>o(...SETUP.filter(([, ,ts])=>!ts||ts.includes(t)).map(([id,label])=>[id,label]));
const MONTHLY_SMALL=o(['zero','$0'],['m1','Up to $50'],['m2','$50-200'],['m3','$200-500'],['m4','$500-1,000'],['m5','$1,000+'],['payback_3m','Whatever pays back within 3 months']);
const MONTHLY_BIG=o(['zero','$0'],['m1','Up to $500'],['m2','$500-2,000'],['m3','$2,000-10,000'],['m4','$10,000-25,000'],['m5','$25,000+'],['payback_3m','Whatever pays back within 3 months']);
export const monthlyOptions=t=>SMALL.includes(t)?MONTHLY_SMALL:MONTHLY_BIG;
const ONCE_SMALL=o(['zero','$0'],['o1','Under $1,000'],['o2','$1,000-5,000'],['o3','$5,000-20,000'],['o4','$20,000+']);
const ONCE_BIG=o(['zero','$0'],['o1','Under $10,000'],['o2','$10,000-50,000'],['o3','$50,000-200,000'],['o4','$200,000+']);
export const onceOptions=t=>SMALL.includes(t)?ONCE_SMALL:ONCE_BIG;
export const HOURLY_BANDS=Object.freeze([['h1','Under $25',20],['h2','$25-40',32.5],['h3','$40-60',50],['h4','$60-100',80],['h5','$100-150',125],['h6','$150+',175]].map(([id,label,mid])=>Object.freeze({id,label,mid})));
// "Not sure" uses the US national median hourly wage for the role group (BLS Occupational Employment and Wage
// Statistics, May 2023, annual median / 2,080 hours), always labelled as the median in the plan and the cockpit.
export const ROLE_MEDIANS=Object.freeze({
 all:Object.freeze({usd:23.11,label:'US median hourly wage, all occupations (BLS OEWS May 2023)'}),
 business:Object.freeze({usd:38.00,label:'US median hourly wage, business and financial operations (BLS OEWS May 2023)'}),
 computer:Object.freeze({usd:50.20,label:'US median hourly wage, computer and mathematical occupations (BLS OEWS May 2023)'}),
 office:Object.freeze({usd:20.75,label:'US median hourly wage, office and administrative support (BLS OEWS May 2023)'})
});
const MEDIAN_FOR={solo:'business',owner:'office',multi_venture:'business',combined:'business',functional:'business',ai_leader:'business',technology:'computer',division:'all',pe:'all',champion:'business',unknown:'all'};

export const WF_FREQ_PER=o(['day','per day'],['week','per week'],['month','per month'],['project','per project'],['bid','per bid'],['seasonal','a few times a year / seasonal']);
export const WF_MINUTES=Object.freeze([['lt2','Under 2',1.5],['5','5',5],['15','15',15],['30','30',30],['60','60',60],['120plus','2h+',120],['half_day','Half a day',240],['full_day','A full day',480]].map(([id,label,min])=>Object.freeze({id,label,min})));
export const WF_STARTS=o(['email','An email'],['form','A form'],['pdf','A PDF or scan'],['call','A phone call'],['paper','Paper'],['spreadsheet','A spreadsheet'],['app_record','A record in an app'],['calendar','A date on the calendar'],['other','Something else']);
export const WF_ENDS=o(['message','An email or message'],['document','A document'],['sheet_row','A spreadsheet row'],['app_record','A record in an app'],['payment','A payment'],['calendar','A calendar entry'],['other','Something else']);

// Field spec. kind: pick | multi | line | text | number | date | rows | tags | order | bool.
// req: true, false, or a function of the buyer type. types: only these buyer types see it (absent = everyone).
// What the kit asks after the Blueprint, said at intake so the setup answers can stay short. Display text only.
export const SETUP_LATER_HINT='Your kit asks a few quick setup questions after your Blueprint arrives, so these can stay short.';
export const NEXT_LINE='What happens next: your Blueprint arrives, then your kit asks about 5 minutes of setup questions (which computer stays on, how fast replies must go out) and gives you your setup.';
function F(id,label,kind,x={}){return Object.freeze({id,label,kind,req:false,why:'',...x});}
const notIndividual=t=>t!=='individual';
const BIZ=TYPE_IDS.filter(t=>t!=='individual'); // ads and website are business questions
// Buyers who run or own the business (the same set asked how customers find them): not households, not inside-company IT or AI leads.
const CUSTOMER_TYPES=TYPE_IDS.filter(t=>!['individual','technology','ai_leader'].includes(t));
const siteOn=v=>v.site_has==='yes'||v.site_has==='want'||(Array.isArray(v.site_by_venture)&&v.site_by_venture.some(r=>r.has==='yes'||r.has==='want'));
const adsOn=v=>v.ads_run==='yes_me'||v.ads_run==='yes_team';
const hasAddress=v=>!!(v.site_url&&String(v.site_url).trim())||(Array.isArray(v.site_competitors)&&v.site_competitors.some(r=>r.url))||(Array.isArray(v.site_by_venture)&&v.site_by_venture.some(r=>r.url));
// ---- industry (C1b): one per buyer, or one per venture row for multi-venture; it loads the industry pack ----------
// Design v7 dashboard homes and devices (PD118, PD125, IF90, IF114, IF123, IF128, IF153, IF161, IF162).
const DASH_HOME_TYPES=['owner','solo','multi_venture','combined']; // owner, solo, multi-venture, combined business lane (IF123)
const REGULATED_REGIMES=['hipaa','tax_practice','legal_privilege','sec_adviser','state_adviser','broker_dealer','insurance']; // PD123
export const regulatedBuyer=v=>Array.isArray(v?.c7b)&&v.c7b.some(x=>REGULATED_REGIMES.includes(x));
export const healthSignal=v=>Array.isArray(v?.c7b)&&v.c7b.includes('hipaa');
/** The phone or tablet path (PD88, IF90): `device` is a tablet or phone, or the live `i2_computer` says no computer. */
export const phonePath=v=>v?.device==='tablet'||v?.device==='phone'||v?.i2_computer==='none';
export const hasSite=v=>v?.site_has==='yes'||(Array.isArray(v?.site_by_venture)&&v.site_by_venture.some(r=>isObj(r)&&r.has==='yes'));
/** Technical items ticked in C27 ("None of these yet" and "Not sure" count as none). */
export const techCount=v=>Array.isArray(v?.c27)?v.c27.filter(x=>x!=='none').length:0;
const ventureDomains=v=>(Array.isArray(v?.site_by_venture)?v.site_by_venture:[]).filter(r=>isObj(r)&&r.has==='yes'&&typeof r.venture==='string'&&r.venture.trim()).map(r=>r.venture.trim());
/** IF130: the multi-venture venture whose site the dashboard lives on, or null ("A new domain", blank, or not one of theirs). */
export const dashVenture=v=>{const n=typeof v?.mv_dash_domain==='string'?v.mv_dash_domain.trim():'';return n&&ventureDomains(v).includes(n)?n:null;};
/** Whether the dashboard home has a site to keep or move: a multi-venture buyer who named the dashboard's domain is read
 * from that pick (so "A new domain" means no site to keep), everyone else from their site answer. */
export const siteForDash=v=>typeOf(v)==='multi_venture'&&typeof v?.mv_dash_domain==='string'&&v.mv_dash_domain.trim()?!!dashVenture(v):hasSite(v);
/** IF110: the site-detail questions are asked about the one site the dashboard and its saving touch: an owner's, solo's or
 * combined buyer's own site, or a multi-venture buyer's dashboard venture (asked once, never per venture again). */
const siteDetails=v=>typeOf(v)==='multi_venture'?!!dashVenture(v):v.site_has==='yes';
const forSite=label=>v=>{const d=typeOf(v)==='multi_venture'?dashVenture(v):null;return d?`For ${d}’s site: ${label[0].toLowerCase()}${label.slice(1)}`:typeOf(v)==='combined'?`For your business: ${label[0].toLowerCase()}${label.slice(1)}`:null;};
/** PD118 home 2: never offered when the site has a store, bookings or scheduling, email campaigns, or a member area. */
export const MOVE_BLOCKERS=Object.freeze(['store','bookings','email_campaigns','members']);
export const moveSiteOffered=v=>siteForDash(v)&&v.site_platform!=='shopify'&&!(Array.isArray(v.site_features)&&v.site_features.some(x=>MOVE_BLOCKERS.includes(x)));
/** IF160: the page count the home-2 rebuild time uses; a blank, "Not sure" or 0 uses 8. */
export const SITE_PAGES_DEFAULT=8;
export function sitePages(v={}){const n=Number(v.site_pages);return v.site_pages!==NOT_SURE&&Number.isInteger(n)&&n>=1?{pages:n,source:'given'}:{pages:SITE_PAGES_DEFAULT,source:'default'};}
/** PD118's ordered `you_decide` rule for business dashboard homes, checked in this order. */
export function decideBusinessHome(v={}){
 if(phonePath(v))return {home:'email_only',reason:'We picked email only because you’ll set this up on a phone or tablet; you can choose a page instead.'};
 if(techCount(v)<=2)return {home:'email_only',reason:'We picked email only because you’re new to these tools; you can choose a page instead.'};
 if(siteForDash(v)&&v.domain_login==='me')return {home:'keep_site',reason:'We picked keeping your site and moving your domain’s DNS to Cloudflare, because you have a site and can sign in where your domain is registered.'};
 if(!siteForDash(v))return {home:'new_domain',reason:'We picked a new domain just for the dashboard, because you don’t have a website yet.'};
 return {home:'email_only',reason:'We picked email only because you didn’t tell us you can sign in where your domain is registered; you can choose a page once you have that login.'};
}
/** IF153's household rule: email only unless C27 ticks 4 or more (a higher bar on purpose: a household page is optional). */
export function decideHouseholdHome(v={}){
 return techCount(v)>=4?{home:'page',reason:'We picked the private page plus the morning email, because you already have most of the basics set up; you can choose email only instead.'}
  :{home:'email_only',reason:'We picked the morning email only, because a page is optional and the email needs no extra setup; you can choose the page instead.'};
}
/** A buyer unsure about a dashboard gets the page the expert rule picks (11 Dec 2026: every Blueprint ships one;
 *  her yes 27 Dec 2026). Unsure = the home says "Not sure", or it was left blank and the daily view is "Not sure".
 *  Null for every clear no, a phone or tablet, the health rule (practice software), a pick that is email only
 *  (nothing changes: the email is already the plan) and a new domain on a zero budget. */
export function unsurePick(v={}){
 const t=typeOf(v),field=DASH_HOME_TYPES.includes(t)?'dash_home':t==='individual'?'home_page':null;
 if(!field||phonePath(v)||healthSignal(v))return null;
 if(v[field]!==NOT_SURE&&!(v[field]===undefined&&v.daily_view===NOT_SURE))return null;
 const how=[].concat(v.daily_how||[]);
 if(how.length&&!how.some(x=>x==='own_site'||x==='you_decide'||x===NOT_SURE))return null; // they said how they want to see it
 const p=field==='dash_home'?decideBusinessHome(v):decideHouseholdHome(v);
 if(!UNSURE_DASH_LINES[p.home]||(p.home==='new_domain'&&v.c14==='zero'&&!v.c14_exact))return null;
 return {...p,field,decided:true};
}
/** The one Blueprint line for that buyer. No morning-email claim: it names only what the kit sets up. */
export const UNSURE_DASH_LINES=Object.freeze({
 keep_site:'You were not sure, so we picked a private page only you can open. Your domain’s DNS moves to Cloudflare; your site and email keep working. Steps are in your kit.',
 new_domain:'You were not sure, so we picked a private page only you can open, on a new web address (about $10 a year). Steps are in your kit.',
 page:'You were not sure, so we picked a private page only you can open. Steps are in your kit.',
});
/** The dashboard home the buyer will get, with the reason when we picked it ("You decide"), or null when not asked. */
export function homePick(v={}){
 const t=typeOf(v),unsure=unsurePick(v);
 if(unsure)return unsure;
 if(DASH_HOME_TYPES.includes(t)&&v.dash_home!==undefined&&v.dash_home!==NOT_SURE)return v.dash_home==='you_decide'?{...decideBusinessHome(v),field:'dash_home',decided:true}:{home:v.dash_home,field:'dash_home',decided:false};
 if(t==='individual'&&!phonePath(v)&&v.home_page!==undefined&&v.home_page!==NOT_SURE)return v.home_page==='you_decide'?{...decideHouseholdHome(v),field:'home_page',decided:true}:{home:v.home_page,field:'home_page',decided:false};
 return null;
}
export const ICLOUD_NOTE='On iCloud: a page shows counts and dates, and your items arrive by email. Unless your AI plan can send a scheduled email, your morning email sends when you tap “Send my morning email” on your phone (one tap, about 5 seconds); it can’t send by itself.';
export const OUTLOOK_NOTE='On Outlook.com: a page shows counts and dates, and your items arrive by email. If no automatic flow can update a page from a personal Outlook account, you get the morning email only.';
/** IF153 / PD125: the platform notes printed before the household pick and again before submit (from c9 and I5). */
export function householdNotes(v={}){
 if(typeOf(v)!=='individual'||phonePath(v))return [];
 const me=Array.isArray(v.i5)&&isObj(v.i5[0])?v.i5[0]:{},p=new Set([me.email,me.calendar]);
 const out=[];if(v.c9==='apple'||p.has('icloud'))out.push(ICLOUD_NOTE);if(p.has('outlook_com'))out.push(OUTLOOK_NOTE);return out;
}
/** IF123 / PD123: the practice-software home is pre-selected when the health signal fires and no home is picked yet. */
export function preselectHome(v={}){if(DASH_HOME_TYPES.includes(typeOf(v))&&v.dash_home===undefined&&healthSignal(v))v.dash_home='practice';return v;}
export const OWN_SITE_LABEL='A private page at founder.yourdomain.com behind an email-code login (free Cloudflare plan; needs your domain on Cloudflare, which we walk you through)';
export const PHONE_PATH_LINE='You’ll set this up on a phone or tablet, so your plan keeps to your phone’s own apps and a morning email, with nothing to host.';
export const DASH_COST_LINE='Free Cloudflare plan. Cloudflare may ask for a card to turn on the login, and charges only for a domain if you buy one (about $10 a year for a .com at cost, as of December 2026).';
// The domain questions (IF126, IF128, IF129) follow a home that keeps or moves the site.
const domainStep=v=>siteForDash(v)&&['keep_site','move_site','you_decide'].includes(v.dash_home);
const DASH_HOME_ALL=o(['practice','Inside my practice or firm software’s own dashboard and scheduled report (no new accounts)'],['keep_site','Keep my site, move my domain’s DNS to Cloudflare'],['move_site','Move my site to Cloudflare too'],['new_domain','A new domain just for the dashboard'],['email_only','Email only'],['you_decide','You decide (we’ll recommend one)']);
function dashHomeOptions(t,v){
 if(!v)return DASH_HOME_ALL;
 const rec=healthSignal(v)?'practice':'keep_site';
 return DASH_HOME_ALL.filter(x=>x.id==='practice'?regulatedBuyer(v):x.id==='keep_site'?siteForDash(v):x.id==='move_site'?moveSiteOffered(v):true)
  .map(x=>x.id===rec?Object.freeze({...x,label:x.label+' (recommended)'}):x);
}
const DASH_HOME_HINTS={practice:'Uses your software’s own reports. No new accounts, nothing to buy.',keep_site:'About 20 minutes of clicks: a free Cloudflare account and a nameserver change where you bought your domain. Your site and email keep working.',move_site:'Adds about 4 hours for a typical 8-page site with one form. It can save your site builder’s monthly fee; your plan shows the math.',new_domain:'About 10 minutes, and about $10 a year for a .com. Safest if your business email runs on your current domain and you’d rather not touch it.',email_only:'No accounts, no domain, no card. Your dashboard arrives as a morning email.',you_decide:'We pick from your answers and show you which one, and why, before you submit.'};
const HOME_PAGE_HINTS={page:'Free Cloudflare plan; a domain is about $10 a year for a .com. About 45 minutes of clicks, plus the domain.',email_only:'Nothing to set up beyond the email itself.',you_decide:'We pick the email only, unless you already have most of the basics set up.'};
const DAILY_HOW_PHONE=o(['morning_email','A morning email'],['app_view','My phone’s own apps (calendar, reminders and to-dos)'],['you_decide','You decide']);
export function industriesOf(v={}){const s=new Set();if(INDUSTRY_BY_ID.has(v.c1b)&&typeOf(v)!=='multi_venture')s.add(v.c1b);if(typeOf(v)==='multi_venture'&&Array.isArray(v.mv1))for(const r of v.mv1)if(isObj(r)&&INDUSTRY_BY_ID.has(r.industry))s.add(r.industry);return [...s];}
/** Safety-critical (home services, property management): after-hours coverage becomes required. Code sets it from the
 * industry; nothing the buyer types can switch it off. */
export function safetyCritical(v={}){return typeOf(v)!=='individual'&&industriesOf(v).some(i=>SAFETY_CRITICAL.includes(i));}
// What one more unit of work is worth (Grow-the-business panel, 11 Dec 2026): worded in the industry's unit; freight
// reuses its margin question. "Not sure" or blank is no value at all, never a default.
// PD90 unit words, per pack: each industry counts its own unit of work in its own words.
const UNIT_WORD={home_services:'booked call',property_mgmt:'door a month (your fee)',insurance:'policy',wealth:'client',accounting:'return or client',law_pi:'signed case (your fee, after case costs)',law_other:'matter',msp:'client',manufacturing:'job',construction:'project',distribution:'order',staffing:'placement',freight:'load',fitness:'client'};
// The words that follow the sub-type or lines written: accounting by sub (tax, CAS, mixed), a specialty sub's job, and
// insurance "account" when the agency writes commercial lines.
const UNIT_BY_SUB={accounting:{tax:'return',cas:'client',mixed:'return or client'},construction:{specialty:'job'}};
// Bid-driven packs (PD15): dollars from added bids need the buyer's own win rate.
export const BID_PACKS=Object.freeze(['construction','manufacturing','distribution']);
export function unitWord(v={}){const i=industriesOf(v);if(i.length!==1||!UNIT_WORD[i[0]])return 'job, client or sale';
 if(i[0]==='insurance')return Array.isArray(v.ins_lines)&&v.ins_lines.includes('commercial')?'account':'policy';
 return UNIT_BY_SUB[i[0]]?.[v.c1b_sub]||UNIT_WORD[i[0]];}
// PD90, PD15: up to 4 money rows {label, usd, kind} (owner, solo and multi-venture with several revenue lines; every
// other buyer gets one row), and each workflow card picks its row (`unit_row`, the row's own id, below).
// A row keeps its id when another row is removed, so a card's dollars never move to a different line (nightly check on
// #123). Rows saved before ids existed read as their 1-based position, which is what their cards stored.
// kind: gross_profit (what the question asks, so a blank kind) or sales; "not sure" is treated as sales, so a figure
// is never called profit unless the buyer said it was. An old single-number answer loads as one gross-profit row.
// A figure is computed from one row only: rows are never added together (server/capacity-dollars.mjs).
export const UNIT_KINDS=Object.freeze(['gross_profit','sales']);
const UNIT_WHY='Blank or “not sure” is fine: we never fill in a number for you, and with no figure the plan prints hours, not dollars. If you only know the sales figure, pick Sales and the plan says “in sales, before your costs”.';
export const UNIT_ROWS_MAX=4;
export const UNIT_ROW_TYPES=Object.freeze(['owner','solo','multi_venture']);
export const unitRowsList=raw=>typeof raw==='string'&&raw!==NOT_SURE?[{usd:raw}]:Array.isArray(raw)?raw:[];
const UNIT_ROW_IDS=Object.freeze(['1','2','3','4']);
/** Each row's id, by position: its own, else its position when free, else the lowest free id. */
export function unitRowIds(list){
 const rows=list.slice(0,UNIT_ROWS_MAX),ids=rows.map(r=>UNIT_ROW_IDS.includes(r?.id)?r.id:null),used=new Set(ids.filter(Boolean));
 const take=id=>{used.add(id);return id;};
 rows.forEach((_,i)=>{if(!ids[i]&&!used.has(String(i+1)))ids[i]=take(String(i+1));});
 return ids.map(id=>id||take(UNIT_ROW_IDS.find(x=>!used.has(x))));
}
/** Gives every row its id, in place, so it keeps it when the list changes. */
export function keepUnitRowIds(rows){const ids=unitRowIds(rows);rows.forEach((r,i)=>{if(ids[i])r.id=ids[i];});return rows;}
/** Removes row i, in place. A card that picked it is asked again; every other card keeps its own line. */
export function removeUnitRow(rows,i,cards=[]){keepUnitRowIds(rows);const [gone]=rows.splice(i,1);for(const c of cards)if(gone&&c.unit_row===gone.id)delete c.unit_row;return rows;}
export function unitRows(v={}){
 return unitRowsList(v.unit_value).slice(0,UNIT_ROWS_MAX).map((r,i)=>{
  if(!isObj(r))return null;const n=typeof r.usd==='string'&&r.usd!==NOT_SURE?Number(r.usd):NaN;if(!(n>0))return null;
  const label=typeof r.label==='string'&&r.label.trim()?r.label.trim():null;
  return {row:i+1,usd:n,kind:r.kind===undefined||r.kind==='gross_profit'?'gross_profit':'sales',label,unit:unitWord(v)};
 }).filter(Boolean);
}
/** The row one card's figure comes from: the only row, or the row the card picked; null when several rows and no pick. */
export function cardUnitRow(v,w){const rows=unitRows(v);if(rows.length===1)return rows[0];const ids=unitRowIds(unitRowsList(v.unit_value));return rows.find(r=>ids[r.row-1]===w?.unit_row)||null;}
export function unitRowOptions(v){const ids=v?unitRowIds(unitRowsList(v.unit_value)):[];return v?unitRows(v).map(r=>({id:ids[r.row-1],label:r.label||`Figure ${r.row}`})):o(['1','Figure 1'],['2','Figure 2'],['3','Figure 3'],['4','Figure 4']);}
export function industryTools(v={}){return [...new Set(industriesOf(v).flatMap(i=>INDUSTRY_BY_ID.get(i).tools))];}
const PRO_INDUSTRIES=INDUSTRIES.filter(x=>x.pro).map(x=>x.id);
const NOT_IND_MV=TYPE_IDS.filter(t=>t!=='individual'&&t!=='multi_venture');
const INDUSTRY_OPTS=o(...INDUSTRIES.map(x=>[x.id,x.label]));
const ALL_SUBS=(()=>{const m=new Map();for(const x of INDUSTRIES)for(const s of x.subs)if(!m.has(s.id))m.set(s.id,s);return [...m.values()];})();
const subsFor=id=>INDUSTRY_BY_ID.get(id)?.subs||[];
// C5 approvals split by recipient (design v3 A5): the industry names who "customers" are; everyone else gets customers and
// suppliers. "Changes to bank or payment details" is locked on: the server adds it back if a caller drops it.
const C5_REST=o(['spending','Spending over an amount'],['prices','Prices, discounts, refunds'],['publishing','Publishing'],['deleting','Deleting'],['access','Account or access changes'],['sharing','Sharing files outside'],['pay_change','Changes to bank or payment details (always on)']);
export const LOCKED_APPROVAL='pay_change';
const GENERIC_RECIPIENTS=o(['customer_messages','Messages to customers'],['msg_suppliers','Messages to suppliers and vendors']);
const PERSONAL_RECIPIENTS=o(['msg_personal','Messages sent in your name']);
function recipientsFor(v){
 if(typeOf(v)==='individual')return PERSONAL_RECIPIENTS;
 const cp=[];for(const i of industriesOf(v))for(const x of INDUSTRY_BY_ID.get(i).counterparties||[])if(!cp.some(y=>y.id===x.id))cp.push(x);
 if(!cp.length)return GENERIC_RECIPIENTS;if(!cp.some(x=>x.id==='msg_vendors'))cp.push(GENERIC_RECIPIENTS[1]);return cp;
}
const ALL_RECIPIENTS=(()=>{const m=new Map([...GENERIC_RECIPIENTS,...PERSONAL_RECIPIENTS].map(x=>[x.id,x]));for(const x of INDUSTRIES)for(const c of x.counterparties||[])if(!m.has(c.id))m.set(c.id,c);return [...m.values()];})();
/** After the industry is picked, a still-ticked generic "Messages to customers" becomes one approval per counterparty. */
export function retickRecipients(v={}){
 if(!Array.isArray(v.c5)||!v.c5.includes('customer_messages'))return v;
 const ids=recipientsFor(v).map(x=>x.id);if(ids.includes('customer_messages'))return v;
 v.c5=[...new Set([...v.c5.filter(x=>x!=='customer_messages'),...ids])];return v;
}
/** The approvals the plan uses: the buyer's ticks plus the locked payment-detail change, always. */
export function approvalsOf(v={}){return Array.isArray(v.c5)?[...new Set([...v.c5,LOCKED_APPROVAL])]:[LOCKED_APPROVAL];}
// C7a, the three-choice data rule (hostile group 1): each category is never / only approved tools under confidentiality
// terms / fine.
export const DATA_CHOICES=o(['never','Never'],['approved','Approved tools only'],['fine','Fine']);
const PERSONAL_CATS=['card_bank','id_numbers','passwords','health','children','access_codes','other'];
const dataCatsFor=t=>t==='individual'?DATA_CATS.filter(x=>PERSONAL_CATS.includes(x.id)):t==='pe'?DATA_CATS:DATA_CATS.filter(x=>x.id!=='fund_lp');
const DATA_CATS=o(['card_bank','Card or bank numbers'],['id_numbers','ID numbers'],['passwords','Passwords'],['health','Health details'],['children','Children’s details'],['employee_files','Employee files'],['customer_records','Customer records and contact details'],['client_contracts','Client contracts and pricing'],['customer_drawings','Customer drawings, CAD and specs'],['company_financials','Company financials and board materials'],['fund_lp','Fund or LP information'],['access_codes','Door, lockbox, gate and alarm codes'],['client_files','Client files (case files, tax returns, financial statements, policy files)'],['other','Other (say below)']);
// Row help under a data-rule row (P2e, IF54, IF75): these rows set a rule only; no code or file is ever collected.
export const DATA_HELP=Object.freeze({access_codes:'Codes stay with a person. We never ask for the codes themselves.',client_files:'Just the rule. Never paste or upload a client file into this form.'});
// IF54: the access-codes row starts at Never for every buyer, and an intake saved before the row existed gets it too.
export const ALWAYS_PREFILLED=Object.freeze({access_codes:'never'});
function dataPrefill(t){
 const m={card_bank:'never',id_numbers:'never',passwords:'never'}; // access_codes: applyPrefill adds ALWAYS_PREFILLED for every buyer
 // Children's details are never pre-answered (IF4): the buyer picks never, approved tools only or fine themselves.
 if(['individual','combined'].includes(t))m.health='never';
 if(['owner','functional','division','pe'].includes(t))m.employee_files='never';
 if(['solo','owner','pe','champion','functional','technology','multi_venture','division','ai_leader','combined','unknown'].includes(t)){m.client_contracts='approved';m.customer_records='approved';}
 if(['pe','division'].includes(t))m.company_financials='approved';
 if(t==='pe')m.fund_lp='never';
 return m;
}
const ARCHIVE_ON=['sec_adviser','state_adviser','broker_dealer','insurance','legal_privilege'];
const PERSONAL_PROVIDERS=['icloud','gmail','outlook_com','other'];
// ---- P2e: the v7 design fields the live intake lacked (copy: p2e-intake-copy-2026-12-12, counsel read 12 Dec 2026) ----
export const PE_INDUSTRY_HINT='Pick the company’s own industry. Private-equity work is covered by your role choice.';
export const INDUSTRY_UPDATED_NOTE='We’ve updated the industry list. Please pick the company’s own industry so your plan uses the right playbook.';
const INSIDE_LIMITS_TYPES=INSIDE_COMPANY_TYPES; // IF134, IF136 (technology added 20 Dec 2026: one inside list)
// PD124: one setup per tick; with several ticks the strongest wins, in this order (copy expert's reading, pinned in a test).
export const INSIDE_LIMITS_ORDER=Object.freeze(['flows','scheduled_reports','forms','shared_sheets']);
export function insideStack(v={}){const x=v.inside_limits;if(!Array.isArray(x))return null;return INSIDE_LIMITS_ORDER.find(id=>x.includes(id))||null;}
/** PD136: "Not sure" is planned as "with approval", the safer path; blank is unanswered (null). */
export function spendPath(v={}){return v.spend===NOT_SURE?'with_approval':['own_budget','with_approval','no_budget'].includes(v.spend)?v.spend:null;}
/** IF158: blank is "You decide", which recommends the web. */
export function aiMode(v={}){return ['browser','desktop_app','terminal','not_yet'].includes(v.ai_mode)?v.ai_mode:'you_decide';}
/** IF9, IF68: blank is the buyer's own estimate, the conservative reading ("estimate: confirm in Week 0"). */
export function numbersFrom(w={}){return ['management','report'].includes(w.numbers_from)?w.numbers_from:'estimate';}
/** IF150: a call script per picked bill unless the buyer said no thanks (prefilled Yes). */
export const billScripts=v=>v?.i_bills_script!=='no';
const regimeTicked=v=>Array.isArray(v.c7b)&&v.c7b.some(x=>x!=='none');
const billsPicked=v=>Array.isArray(v.i_bills)&&v.i_bills.length>0;
// Owner questions an inside buyer sees only for the areas they run (ownsArea); insurance and tax status never.
const GATE_PAY=['pay_methods','invoice_size','card_volume','card_rate','days_to_paid','invoice_tool'],GATE_PHONE=['phone_setup','phone_cost','domain_cost','paid_mailboxes'],GATE_OWNER=['org_status','insurance_renewal'];
export function gateOf(id){
 if(/^(ads_|content_)/.test(id)||(/^site_/.test(id)&&!['site_services','site_by_venture'].includes(id)))return v=>ownsArea(v,'site_ads');
 if(GATE_PAY.includes(id))return v=>ownsArea(v,'payments');
 if(GATE_PHONE.includes(id))return v=>ownsArea(v,'phones');
 if(GATE_OWNER.includes(id))return OWNER_ONLY;
 return null;
}
function gated(list){return list.map(f=>{const g=gateOf(f.id);if(!g)return f;const old=f.showIf;return Object.freeze({...f,showIf:old?v=>g(v)&&!!old(v):g});});}
export const CORE=Object.freeze(gated([
 F('c1','Which best describes you?','pick',{req:true,opts:()=>o(...BUYER_TYPES.map(b=>[b.id,b.label])),why:'It decides which questions you see and how the plan is written.'}),
 F('c1b','Your industry','pick',{req:true,types:NOT_IND_MV,labelFor:t=>t==='pe'?'The company’s industry':t==='combined'?'Your business’s industry':null,opts:()=>INDUSTRY_OPTS,why:'It loads the questions, tools and rules of your trade.',whyFor:t=>t==='pe'?PE_INDUSTRY_HINT:null}),
 F('c1b_sub','More specifically','pick',{types:NOT_IND_MV,showIf:v=>subsFor(v.c1b).length>0,opts:(t,v)=>v?subsFor(v.c1b):ALL_SUBS}),
 F('c1b_line','Your industry in your own words','line',{types:NOT_IND_MV,showIf:v=>!!v.c1b,reqIf:v=>v.c1b==='other',max:120}),
 F('c2','The name to print on your plan (a nickname is fine)','line',{req:true,max:80,why:'It goes on the cover. A nickname works.'}),
 F('c3_country','Country','pick',{req:true,opts:()=>o(['US','United States'],['CA','Canada'],['GB','United Kingdom'],['IE','Ireland'],['AU','Australia'],['NZ','New Zealand'],['DE','Germany'],['FR','France'],['NL','Netherlands'],['IN','India'],['MX','Mexico'],['OTHER','Somewhere else']),why:'Holidays, currency and which privacy law applies.'}),
 F('c3_region','State or province','line',{req:false,max:60,why:'Some privacy and employment rules are set by state.'}),
 F('c4_goals','What should be different 90 days from now? Pick up to 3','multi',{req:true,max:3,opts:goalOptions,why:'Your plan is ranked against these.'}),
 F('c4_line','The same, in your own words','line',{max:300,why:'Your words, so the plan sounds like your situation.'}),
 // Owner, 11 Dec 2026: "they want to use ai to do more faster and take stuff off their plate so they can do what really
 // matters". Optional; individuals get personal picks only.
 F('time_back','If AI took 10 hours a week off your plate, what would you do with them? Pick up to 2','multi',{max:2,opts:timeBackOptions,why:'The plan points the time it frees at what matters to you.'}),
 F('time_back_line','The same, in your own words','line',{max:300}),
 F('unit_value','What you keep from one more job, client or sale after direct costs (gross profit), roughly (US$)','rows',{types:TYPE_IDS.filter(t=>!['individual','ai_leader','technology'].includes(t)),rowIds:true,maxRows:UNIT_ROWS_MAX,maxRowsFor:t=>UNIT_ROW_TYPES.includes(t)?UNIT_ROWS_MAX:1,startRow:true,colsFor:t=>UNIT_ROW_TYPES.includes(t)?3:2,cols:[['usd','US$','number',12,true],['kind','Gross profit or sales','pick',o(['gross_profit','Gross profit (after direct costs)'],['sales','Sales (before your costs)']),false],['label','Which business or line','line',60,false]],labelForV:v=>`What you keep from one more ${unitWord(v)} after direct costs (gross profit), roughly (US$)${industriesOf(v).length===1&&industriesOf(v)[0]==='home_services'?': average across service calls and installs, after parts and labour':''}`,why:UNIT_WHY,whyFor:t=>UNIT_ROW_TYPES.includes(t)?UNIT_WHY+' Run more than one business or service line? Add up to 4 figures, one per line; each workflow then picks its line, and figures are never added together.':null}),
 F('hit_rate','Of the bids or quotes you send, how many do you win? (1 in __)','number',{types:TYPE_IDS.filter(t=>!['individual','ai_leader','technology'].includes(t)),showIf:v=>industriesOf(v).some(i=>BID_PACKS.includes(i)),minNum:1,maxNum:1000,why:'Blank or “not sure” is fine: with no win rate the plan prints no dollar figure for bids.'}),
 F('c5','Nothing happens without your OK on','multi',{req:true,labelFor:t=>t==='champion'?'What your company requires a yes on':null,opts:(t,v)=>[...(v?recipientsFor(v):t==='individual'?PERSONAL_RECIPIENTS:ALL_RECIPIENTS),...(t==='individual'?C5_REST.filter(x=>x.id!=='prices'):C5_REST)],locked:[LOCKED_APPROVAL],prefill:t=>t==='individual'?['msg_personal','spending','publishing','deleting','access','sharing',LOCKED_APPROVAL]:['customer_messages','msg_suppliers','spending','prices','publishing','deleting','access','sharing',LOCKED_APPROVAL],why:'Every step that touches these keeps a person approving it. A change to bank or payment details always needs a person: it is verified by phone to a number already on file.'}),
 F('c5_spend_over','Spending over (US$)','number',{why:'The amount above which a person must approve.'}),
 F('c6','How far should AI go?','pick',{req:true,opts:()=>o(['suggest','Suggest only'],['draft','Draft for me to send'],['act_small','Act on small, reversible things']),why:'It sets how far each workflow is automated.'}),
 // Owner, 11 Dec 2026: the old intake's security comfort question (v1 safety_comfort), restored as required. Balanced is
 // the default; "Not sure" is planned as Balanced, labelled (securityLevel).
 F('security_level','How strict should we be on security?','pick',{req:true,opts:()=>o(['strict','Strict / high-privacy'],['balanced','Balanced'],['convenience','Convenience-first']),hints:{strict:'A separate browser and accounts for AI, and the most approval steps.',balanced:'Practical guardrails without daily friction. The default.',convenience:'AI works in your everyday tools, but money, passwords, irreversible sends and deletes, and untrusted links always stay gated.'},prefill:()=>'balanced',why:'It sets how many guardrails and approval steps every workflow gets.'}),
 F('security_notes','Anything to turn up or tone down','line',{max:300}),
 F('c7a','What may go into an AI tool?','tri',{req:true,opts:t=>t?dataCatsFor(t):DATA_CATS,choices:DATA_CHOICES,prefill:dataPrefill,why:'For each kind of information: never; approved tools only (AI tools your business has approved, under confidentiality terms, with training off); or fine. The plan keeps each step inside these.'}),
 F('c7a_other','The “other” information, and its rule','line',{max:200}),
 F('c7b','Your work is regulated by','multi',{req:true,opts:()=>o(['hipaa','Health (HIPAA)'],['sec_adviser','Investment adviser, SEC-registered'],['state_adviser','Investment adviser, state-registered'],['broker_dealer','Broker-dealer (FINRA)'],['insurance','Insurance (state licensing)'],['legal_privilege','Legal privilege'],['tax_practice','Tax practice (IRS rules)'],['pci','Card payments (PCI)'],['employment','Hiring and employment decisions'],['housing','Housing and tenant screening (fair housing)'],['export_control','Export control or defense (ITAR, EAR, CUI, DFARS, CMMC)'],['ferpa_coppa','Education or children (FERPA/COPPA)'],['government','Government'],['none','None']),why:'It changes which tools and steps are allowed.'}),
 F('reg_lead','Before a new AI tool touches client data, who must approve?','multi',{types:TYPE_IDS.filter(notIndividual),showIf:regimeTicked,exclusive:['nobody'],opts:()=>o(['cco','Compliance officer or CCO'],['baa','A business associate agreement (BAA) with the vendor'],['carrier','Our E&O or malpractice carrier'],['consent','Client consent letters'],['nobody','Nobody']),why:'Steps that use client records wait until these approvals are in. Roles only, never names.'}),
 F('archive','Where your client communications are archived','pick',{types:TYPE_IDS.filter(notIndividual),showIf:v=>(Array.isArray(v.c7b)&&v.c7b.some(x=>ARCHIVE_ON.includes(x)))||industriesOf(v).some(i=>['wealth','insurance'].includes(i)),opts:()=>o(['smarsh','Smarsh'],['global_relay','Global Relay'],['practice_system','Our practice or case system'],['email_archive','Our email archive'],['none','Nowhere yet']),why:'AI-drafted messages are sent from the archived system, never around it.'}),
 F('c8','AI you already pay for or may use','multi',{req:true,opts:()=>o(['chatgpt_free','ChatGPT Free'],['chatgpt_plus','ChatGPT Plus'],['chatgpt_business','ChatGPT Business'],['chatgpt_enterprise','ChatGPT Enterprise'],['claude_pro','Claude Pro'],['claude_team','Claude Team'],['claude_enterprise','Claude Enterprise'],['gemini_workspace','Gemini in Workspace'],['copilot','Microsoft Copilot'],['none','None']),why:'The plan uses what you already have before anything new.'}),
 F('c9','Everyday suite','pick',{req:true,opts:()=>o(['google','Google Workspace'],['microsoft','Microsoft 365'],['apple','Apple'],['mixed','Mixed']),why:'Where your email, files and calendar live.'}),
 F('c10','Other software you use every day','rows',{req:true,cols:[['tool','Tool','line',60,true],['plan','Plan level (optional)','line',40,false],['usd','US$ a month, optional','number',12,false],['seats','Seats or users, optional','number',6,false]],why:'Each workflow’s plan starts from the tools you already pay for. Cost and seats let the plan spot overlaps and unused seats; blank is fine.'}),
 F('c27','What you have set up today','multi',{opts:()=>o(['ai_plan_work','An AI plan for work'],['password_manager','A password manager'],['two_factor','Two-factor login on email'],['separate_profile','A separate browser profile or computer login for AI'],['training_off','AI training switched off'],['facts_doc','A facts document the AI reads'],['task_board','A task board'],['handoff','A habit of handing off between sessions'],['backups','Backups'],['none','None of these yet']),why:'A beginner gets every setup step; you get only the gaps.'}),
 // Design v7 IF162 (every type) and IF161 (inside-company types).
 F('device','What will you set this up on?','pick',{opts:()=>o(['mac','Mac'],['windows','Windows PC'],['chromebook','Chromebook'],['tablet','iPad or tablet'],['phone','Phone only']),why:'Your setup steps are written for it. On a tablet or phone you get a simpler path that uses your phone’s own apps. '+SETUP_LATER_HINT}),
 F('it_modes','Which of these can you use on your work computer? Pick any','multi',{types:INSIDE_COMPANY_TYPES,opts:()=>o(['browser','An AI in your web browser'],['desktop_app','A desktop AI app'],['terminal','A terminal or code editor']),why:'Your setup uses only what your company lets you run. “Not sure” is fine: your IT request asks for you.'}),
 F('inside_owns','Which of these do you run yourself? Pick any','multi',{types:INSIDE_COMPANY_TYPES,exclusive:['none'],opts:()=>o(['site_ads','The website or paid ads'],['payments','How customers pay us and invoicing'],['phones','Phones, domains and mailboxes'],['none','None of these']),why:'We only ask about the parts you run. Ideas for the rest go in your plan as ideas to pass on.'}),
 F('ai_mode','How do you use AI today?','pick',{noNotSure:true,opts:()=>o(['browser','In my web browser'],['desktop_app','A desktop app'],['terminal','In a terminal or code editor'],['not_yet','Not yet'],['you_decide','You decide']),why:'We recommend the setup style that fits you. The other styles are still in your kit. '+SETUP_LATER_HINT}),
 F('inside_limits','What can you set up yourself in your company tools?','multi',{types:INSIDE_LIMITS_TYPES,exclusive:['none'],opts:()=>o(['flows','Scheduled flows (Power Automate, Apps Script)'],['forms','Forms that fill a sheet'],['shared_sheets','Shared sheets or workbooks'],['scheduled_reports','Scheduled reports from our main software'],['none','None of these']),prefill:()=>NOT_SURE,why:'Your daily page is built only from what you can already use. Not sure is fine: your IT request asks for you.'}),
 F('spend','Can you buy new tools for this?','pick',{req:t=>INSIDE_LIMITS_TYPES.includes(t)&&t!=='technology',/* optional for technology (added 20 Dec 2026), so a saved IT answer stays complete */types:INSIDE_LIMITS_TYPES,opts:()=>o(['own_budget','Yes, from my own budget'],['with_approval','Yes, with approval'],['no_budget','No budget']),why:'If not, every step starts on tools you already have, and any purchase becomes a request to your sponsor.'}),
 F('t_cf','Does your company already use Cloudflare?','pick',{types:['technology','ai_leader'],noNotSure:true,opts:()=>o(['yes','Yes'],['no','No'],['dont_know','Don’t know']),why:'If yes, IT can put your daily page on a company web address as a second option.'}),
 // Personal providers (design v3 E3/E6): devices, family accounts and each adult's email and calendar, for the
 // individual and the personal side of a combined buyer. Roles only, never names.
 F('i2_phone','Your phone','pick',{req:t=>t==='individual',types:['individual','combined'],opts:()=>o(['iphone','iPhone'],['android','Android'])}),
 F('i2_computer','Your computer','pick',{req:t=>t==='individual',types:['individual','combined'],opts:()=>o(['mac','Mac'],['pc','Windows PC'],['chromebook','Chromebook'],['none','No computer'])}),
 F('i4','Shared family accounts','pick',{types:['individual','combined'],opts:()=>o(['apple_family','Apple Family'],['google_family','Google Family'],['none','None'])}),
 F('i5','Personal email and calendar, for each adult (roles only)','rows',{req:true,types:['individual','combined'],cols:[['role','Role (me, partner, parent…)','line',60,true],['email','Personal email','pick',PERSONAL_PROVIDERS,false],['calendar','Personal calendar','pick',PERSONAL_PROVIDERS,false]],why:'Personal steps are written for the accounts you actually use.'}),
 F('i6_ai','AI you use for personal things','line',{types:['individual','combined'],max:200}),
 F('i_access','Anything that makes tools easier for you','multi',{types:['individual','combined'],opts:()=>o(['voice','Voice-first'],['large_text','Large text'],['none','Nothing needed'])}),
 // Business basics (hostile groups 1, 3, 4 and 6).
 F('channels','How customers find you','multi',{types:TYPE_IDS.filter(t=>!['individual','technology','ai_leader'].includes(t)),opts:()=>o(['referrals','Referrals and word of mouth'],['repeat','Repeat customers'],['search','Google search'],['maps','Google Maps or Business Profile'],['paid_ads','Paid ads'],['social','Social media'],['lead_sites','Lead sites and marketplaces'],['outbound','Outbound sales'],['partners','Partners or brokers'],['events','Events and trade shows'],['bids','RFPs and bids'],['other','Other']),why:'The plan puts effort where your work really comes from.'}),
 F('billing','How you charge','multi',{types:TYPE_IDS.filter(notIndividual),showIf:v=>['solo','owner','combined','multi_venture','unknown'].includes(typeOf(v))||industriesOf(v).some(i=>PRO_INDUSTRIES.includes(i)),opts:()=>o(['hourly','Hourly'],['fixed','Fixed fee'],['retainer','Retainer'],['contingency','Contingency'],['subscription','Subscription'],['per_job','Per job or unit'],['other','Other']),why:'Hourly work turns time saved into capacity; fixed fees turn it into margin.'}),
 // Her ruling 18 Dec 2026: the intake proves we understand the business (customers, offers, how the money comes in)
 // before the plan shows what we can build; asked of every business buyer, website or not. The Blueprint opens by
 // playing these back (server/understand-business.mjs). suggest: Alex offers a best-guess answer to a buyer who is not sure.
 F('biz_customers','Your best customers: who they are and why they pick you','line',{types:CUSTOMER_TYPES,max:300,suggest:true,why:'Your plan opens by playing this back, and growth ideas start from the customers you want more of.'}),
 F('site_services','Your main services or products, with a rough price if you like (up to 10)','rows',{types:BIZ,showIf:v=>siteOn(v)||CUSTOMER_TYPES.includes(typeOf(v)),reqIf:siteOn,maxRows:10,cols:[['item','Service or product','line',120,true],['price','Rough price','line',40,false]],why:'The plan opens with what you sell; a site plan builds a page for each one.'}),
 F('top_offer','Which one earns you the most, and which do you want to sell more of?','line',{types:CUSTOMER_TYPES,max:200,suggest:true,why:'Growth ideas start from the offer that earns the most.'}),
 F('ref_example','A link to an ad, page or offer you admire (yours or anyone\'s)','line',{types:CUSTOMER_TYPES,max:300,why:'Optional. Your kit uses it as the example to match when your AI writes your pages, ads and offers.'}),
 F('money_mix','Where most of your money comes from','pick',{types:CUSTOMER_TYPES,opts:()=>o(['new','New customers each time'],['repeat','Repeat customers'],['contracts','Ongoing contracts, retainers or subscriptions'],['few_big','A few big accounts']),why:'It decides whether growth means more new customers, more repeat work or bigger accounts.'}),
 F('o3','Busy and slow seasons','line',{types:TYPE_IDS.filter(notIndividual),max:200,why:'The plan never starts a change in your busiest weeks.'}),
 F('after_hours','Who answers after hours and on weekends?','pick',{types:TYPE_IDS.filter(notIndividual),showIf:v=>typeOf(v)==='owner'||safetyCritical(v),reqIf:v=>safetyCritical(v),opts:()=>o(['on_call','An on-call tech'],['answering_service','An answering service'],['owner_cell','The owner’s cell'],['nobody','Nobody']),why:'In a safety-critical trade, every after-hours message needs a number someone answers.'}),
 F('export_counts','Can your main software export counts or reports (for example, jobs or tickets a month)?','pick',{types:TYPE_IDS.filter(notIndividual),opts:()=>YESNO,why:'Week 1 baselines come from those reports, not a stopwatch.'}),
 F('lead_time','How long buying a new tool takes at your company','pick',{types:['functional','ai_leader','technology','division','pe','champion'],opts:()=>o(['lt30','Under 30 days'],['30_60','30-60 days'],['60_90','60-90 days'],['90_plus','Over 90 days']),why:'A tool that can’t be bought inside 30 days moves later in the plan.'}),
 // Owner's additions and the revised design (blueprint-design-v2, 11 Dec 2026): the Blueprint switches modules on from these.
 F('agents_pref','Team of agents, simple workflows, or a mix?','pick',{req:true,pitch:AGENT_PITCH,opts:()=>o(['agents','A team of agents'],['workflows','Simple workflows'],['mix','A mix'],['you_decide','You decide']),prefill:()=>'you_decide',help:'Workflows do the real work. An agent is optional: it can run a proven workflow when nobody is there. Not sure? Pick “You decide.”',why:'It decides whether the plan builds agents, plain workflows, or both. “You decide” is fine.'}),
 F('agent_for','What do you want the agent to do, and why do you need one for it?','text',{max:400,showIf:wantsAgent,help:'One job is enough. Example: sort new enquiries overnight, because we lose the ones that wait until morning. Leave out client names and passwords.',why:'Your words go into the agent’s job card in your kit.'}),
 F('agent_when','When should it work?','pick',{showIf:askWhen,reqIf:askWhen,opts:()=>o(['on_request','Only when I ask'],['in_tool','Inside a tool, when my team or clients ask it something'],['by_itself','By itself, when nobody is there']),why:'It decides whether you need an agent at all.'}),
 F('agent_choice','Do you already use a ready-made agent?','pick',{showIf:wantsAgent,reqIf:wantsAgent,opts:()=>o(['none','I don’t use one'],['keep','Yes, and I want to keep it'],['custom','Yes, but I want a custom one instead'],['both','Yes, and I want a custom one as well']),why:'So your kit builds on what you already use.'}),
 F('agents_keep','Agents you already use, if any','rows',{reqIf:usesAgent,cols:[['nick','Nickname','line',60,true],['does','What it does','line',120,false],['runs','Where it runs','line',80,false],['keep','Keep or change','pick',['must_keep','open_to_change'],false]],why:'The plan improves these instead of replacing them.'}),
 F('daily_view','What do you want to see every day?','multi',{req:true,opts:t=>t==='individual'?o(['today','Today’s calendar'],['bills_due','Bills due'],['family_todos','Family to-dos'],['reminders','Reminders']):o(['money','Money in and out'],['leads_sales','Leads and sales'],['open_jobs','Open jobs or tickets'],['replies_waiting','Customer replies waiting'],['workload','Team workload'],['ads','Ad spend and results'],['cash_bills','Cash and bills']),why:'“Not sure” is fine: we decide it for you.'}),
 F('daily_view_personal','Personal side: what do you want to see every day?','multi',{req:true,types:['combined'],opts:()=>o(['today','Today’s calendar'],['bills_due','Bills due'],['family_todos','Family to-dos'],['reminders','Reminders']),why:'Not sure is fine: we decide it for you.'}),
 F('daily_view_line','The same, in your own words','line',{max:300}),
 F('daily_where','Where do you look for that today?','pick',{opts:()=>o(['email','Email'],['texts','Texts'],['spreadsheet','A spreadsheet'],['dashboard','An app’s dashboard'],['nowhere','Nowhere'])}),
 // Owner, 11 Dec 2026: "we should have a bias toward building a dashboard for clients either in a daily email or somewhere
 // on their domain /founder ... maybe a section abut aesthetics ? how they want to reach their agent". Same ids for every
 // type; individuals get personal wording.
 // IF125: for non-company types the page question is asked once, by dash_home (business) or home_page (household), so
 // daily_how drops its own page option for them on the form; inside-company types and pe keep it in the new wording.
 // Validation still accepts every option (allOptionIds), so an earlier saved answer is never refused.
 F('daily_how','How would you like to see it? Pick any','multi',{opts:(t,v)=>t==='individual'&&v&&phonePath(v)?DAILY_HOW_PHONE:t==='individual'?o(...(v?[]:[['app_view',DAILY_HOW_PHONE[1].label]]),['morning_email','A morning email'],...(v?[]:[['own_site','A private page just for me (behind a login)']]),['tool_page','A page in an app I already use'],['you_decide','You decide']):o(['morning_email','A morning email'],...(v&&DASH_HOME_TYPES.includes(t)?[]:[['own_site',OWN_SITE_LABEL]]),['tool_page','A page in a tool I already use'],['you_decide','You decide']),prefill:()=>['you_decide']}),
 F('daily_how_personal','Personal side: how would you like to see it?','multi',{types:['combined'],noNotSure:true,opts:(t,v)=>v&&phonePath(v)?DAILY_HOW_PHONE:o(['morning_email','A morning email'],['own_site','A private page just for me (behind a login)'],['tool_page','A page in an app I already use'],['you_decide','You decide']),prefill:()=>['you_decide'],why:'Your personal page is kept apart from your business page and lives in your own account.'}),
 F('dash_who','Who should see your daily page?','pick',{types:['ai_leader','technology'],opts:()=>o(['me','Only me'],['managers','Me and my managers'],['team','My whole team']),why:'This sets who gets sign-in access. We ask for roles only, never names or emails.'}),
 F('dash_look','How should it look?','pick',{opts:t=>o(['calm','Calm and minimal'],['numbers','Lots of numbers'],['charts','Charts and visuals'],['brand',t==='individual'?'Match my style':'Match my brand'],['you_decide','You decide']),prefill:()=>'you_decide',why:'Brand colours and logo come from your website when you’ve given one.'}),
 F('dash_like','A dashboard or app you like the look of (name or link)','line',{max:200}),
 // IF153: households with a computer (no site, DNS or site-cost questions for them, IF152).
 F('home_page','Would you like a private web page as well as the morning email?','pick',{types:['individual'],showIf:v=>!phonePath(v),opts:()=>o(['page','A private web page, plus the morning email'],['email_only','The morning email only'],['you_decide','You decide']),hints:HOME_PAGE_HINTS,why:'Only you can sign in to the page. You can change this before you submit.'}),
 F('reach_ai','How do you want to reach your AI assistant or agents? Pick any','multi',{labelFor:t=>t==='individual'?'How do you want to reach your AI assistant? Pick any':null,opts:t=>o(['email','Email'],['text','Text message'],...(t==='individual'?[]:[['slack_teams','Slack or Teams']]),['voice','Voice on my phone (Siri, Google Assistant or an AI app’s voice mode)'],['phone_app','A phone app'],['dashboard',t==='individual'?'My private page':'A dashboard page'],['you_decide','You decide']),prefill:()=>['you_decide']}),
 F('site_has','Do you have a website?','pick',{req:true,types:BIZ.filter(t=>t!=='multi_venture'),opts:()=>o(['yes','Yes'],['want','No, I want one'],['no_need','No, don’t need one']),why:'If yes or wanted, the plan adds a website and search module.'}),
 F('site_by_venture','Website per venture','rows',{req:true,types:['multi_venture'],cols:[['venture','Venture','line',60,true],['has','Website','pick',['yes','want','no_need'],false],['url','Address','line',200,false]]}),
 F('site_url','Its address','line',{types:BIZ,showIf:v=>v.site_has==='yes',max:200}),
 // Her ruling 18 Dec 2026 ("if they dont have a website or not a good one"): a site that brings little work gets an improve-first plan.
 F('site_works','How well does it work for you today?','pick',{types:BIZ,showIf:v=>v.site_has==='yes',opts:()=>o(['brings_work','It brings in work'],['little_work','It looks fine but brings in little work'],['outdated','It is out of date or hard to change'],['avoid','I would rather not send people to it']),why:'A site that is not working gets a fix-first plan.'}),
 F('site_action','What should a visitor do?','pick',{req:true,types:BIZ,showIf:siteOn,opts:()=>o(['call','Call'],['book','Book'],['buy','Buy'],['form','Fill a form'],['visit','Visit'],['other','Other'])}),
 F('site_areas','Areas you serve (cities, regions, or “online, anywhere”)','line',{types:BIZ,showIf:siteOn,max:200}),
 // IF130 comes before the site details for multi-venture, so the site questions are asked once, about that venture.
 F('mv_dash_domain','Which domain should the dashboard live on?','line',{types:['multi_venture'],showIf:v=>hasSite(v),max:80,listFor:v=>[...ventureDomains(v),'A new domain'],why:'Pick one of your ventures with a website, or type “A new domain”.'}),
 F('site_platform','Your site is built on','pick',{types:BIZ,showIf:siteDetails,labelForV:forSite('Your site is built on'),opts:()=>o(['wordpress','WordPress'],['squarespace','Squarespace'],['wix','Wix'],['godaddy','GoDaddy'],['weebly','Weebly'],['google_sites','Google Sites'],['shopify','Shopify'],['webflow','Webflow'],['other_builder','Another site builder'],['custom','Custom'],['dont_know','Don’t know'])}),
 // IF110 (PD118 home 2 and the saving): business site only; never individuals or the personal lane (IF152).
 F('site_features','What does your site do? Pick any','multi',{types:DASH_HOME_TYPES,showIf:siteDetails,labelForV:forSite('What does your site do? Pick any'),opts:()=>o(['store','A store'],['bookings','Bookings or scheduling (Squarespace Scheduling, Acuity)'],['email_campaigns','Email campaigns'],['members','A member area or course'],['blog','A blog'],['forms_only','Forms only']),why:'It decides whether moving your site is offered: a store, bookings, email campaigns or a member area stay where they are.'}),
 F('site_plan_cost','What does your site plan cost a month, roughly (US$)?','number',{types:DASH_HOME_TYPES,showIf:siteDetails,labelForV:forSite('What does your site plan cost a month, roughly (US$)?'),maxNum:10000000,why:'A number only, never a statement or screenshot. Paid yearly? Divide by 12. Your plan shows any saving as the math.'}),
 F('site_renewal','Which month does your site plan renew?','pick',{types:DASH_HOME_TYPES,showIf:siteDetails,labelForV:forSite('Which month does your site plan renew?'),opts:()=>o(...['January','February','March','April','May','June','July','August','September','October','November','December'].map(m=>[m.slice(0,3).toLowerCase(),m])),why:'So any move can be timed before you pay again.'}),
 F('site_competitors','Up to 3 competitors you lose work to (website addresses)','rows',{types:BIZ,showIf:siteOn,maxRows:3,cols:[['url','Website address','line',200,true]]}),
 F('content_publish','What you publish now and how often','multi',{types:BIZ,showIf:siteOn,opts:()=>o(['blog','Blog'],['newsletter','Newsletter'],['social','Social'],['video','Video'],['none','None'])}),
 F('content_cadence','How often','line',{types:BIZ,showIf:siteOn,max:80}),
 F('site_publisher','Who can publish on your site','pick',{types:BIZ,showIf:siteOn,opts:()=>o(['me','Me'],['staff','Staff'],['agency','An agency or freelancer'],['nobody','Nobody yet'])}),
 F('site_read_consent','You may read the public pages of my site and the competitor sites I listed','bool',{req:true,types:BIZ,showIf:v=>hasAddress(v),why:'Only public pages, only to write your plan.'}),
 // IF123 / PD118: where the business dashboard page lives, each home with its time and cost; IF128 and IF130 feed it.
 F('dash_home','Where should your daily dashboard live?','pick',{types:DASH_HOME_TYPES,labelFor:t=>t==='combined'?'For your business: where should your daily dashboard live?':null,opts:dashHomeOptions,hints:DASH_HOME_HINTS,why:DASH_COST_LINE}),
 F('site_pages','About how many pages does your site have?','number',{types:DASH_HOME_TYPES,showIf:v=>v.dash_home==='move_site',maxNum:1000000,why:'Not sure is fine: we plan for 8. The rebuild time is 60 minutes plus 20 minutes a page.'}),
 F('dash_dns','Where did you buy your domain? (where you pay its yearly bill)','pick',{types:DASH_HOME_TYPES,showIf:domainStep,opts:()=>o(['squarespace','Squarespace'],['wix','Wix'],['godaddy','GoDaddy'],['google_squarespace','Google/Squarespace Domains'],['namecheap','Namecheap'],['cloudflare','Cloudflare'],['other','Another company'],['none','I don’t have one']),why:'Search your email for “domain renewal”. Not sure is fine: your plan starts with how to find it.'}),
 F('domain_login','Who can sign in where your domain is registered?','pick',{types:DASH_HOME_TYPES,showIf:domainStep,opts:()=>o(['me','I have the login'],['designer','My web designer or agency'],['former_staff','A former staff member'],['someone_else','Someone else']),why:'Never enter a password or account number here. If it isn’t you, your plan starts with getting that login.'}),
 F('domain_email','Does your business email use this domain?','pick',{types:DASH_HOME_TYPES,showIf:domainStep,opts:()=>o(['yes','Yes'],['no','No']),why:'Yes or not sure: your plan checks your email at each step, so it keeps working.'}),
 F('dash_people','Who else should see the dashboard?','rows',{types:DASH_HOME_TYPES,maxRows:8,cols:[['role','Role (bookkeeper, office manager…)','line',60,true],['count','How many','number',4,false]],why:'Roles and a count only, never names or email addresses. Each adds their own address when they turn on two-step sign-in.'}),
 F('ads_run','Do you run paid ads?','pick',{req:true,types:BIZ,opts:()=>o(['no','No'],['yes_me','Yes, I run them'],['yes_team','Yes, staff or an agency']),why:'If yes, the plan adds an ads module.'}),
 F('ads_platforms','Which platforms?','multi',{req:true,types:BIZ,showIf:adsOn,opts:()=>o(['google','Google'],['meta','Meta'],['linkedin','LinkedIn'],['tiktok','TikTok'],['microsoft','Microsoft'],['amazon','Amazon'],['other','Other'])}),
 F('ads_spend_band','Monthly ad spend','pick',{req:true,types:BIZ,showIf:adsOn,opts:()=>o(['a1','Under $1,000'],['a2','$1,000-5,000'],['a3','$5,000-20,000'],['a4','$20,000-100,000'],['a5','$100,000+'])}),
 F('ads_result','What counts as a result?','pick',{req:true,types:BIZ,showIf:adsOn,opts:()=>o(['call','A call'],['lead_form','A lead form'],['booking','A booking'],['sale','A sale'],['other','Other'])}),
 F('ads_margin','Rough gross margin','pick',{types:BIZ,showIf:adsOn,opts:()=>o(['m20','Under 20%'],['m40','20-40%'],['m60','40-60%'],['m60plus','Over 60%'])}),
 F('ads_sensitive','Do your ads fall in a sensitive category?','multi',{types:BIZ,showIf:adsOn,opts:()=>o(['health','Health'],['finance','Finance or credit'],['housing','Housing'],['employment','Employment'],['legal','Legal'],['alcohol_cannabis','Alcohol or cannabis'],['politics','Politics'],['none','None'])}),
 F('ads_computer','Which computer would you run the ads check on?','pick',{types:BIZ,showIf:adsOn,opts:()=>o(['mac_apple','Mac with Apple chip'],['mac_other','Other Mac'],['windows','Windows'])}),
 F('c11','Who will set this up?','pick',{req:true,labelFor:t=>t==='combined'?'Business side: who will set this up?':null,opts:setupOptions,why:'The steps are written for that person’s skills.'}),
 F('c11_personal','Personal side: who will set this up?','pick',{req:true,types:['combined'],opts:()=>o(['me','Me'],['household','Someone in my household'],['hire','We’ll hire outside help']),why:'The personal steps are written for that person. Your staff and IT never set up your personal side.'}),
 F('c11b','Who keeps it running after?','pick',{opts:()=>o(['same','The same person'],['other','Someone else']),why:'So the hand-off is written for the right person.'}),
 F('c11b_role','Their role','line',{max:80}),
 F('c12','Hours a week for the first 30 days','pick',{req:true,labelFor:t=>['technology','ai_leader','division'].includes(t)?'Team hours a week for the first 30 days':null,opts:()=>o(['1_2','1-2'],['3_5','3-5'],['6_10','6-10'],['10_plus','10+']),why:'The first 30 days are paced to fit this.'}),
 // Exact figures (trial hostile read 15 Dec 2026: buyers gave $110 an hour and a $2,000 budget in their notes while the plan
 // used the band's midpoint and top). Optional; when given, the exact figure is the one money source everywhere.
 F('c13','Average hourly cost of the people doing this work','pick',{req:notIndividual,types:TYPE_IDS.filter(notIndividual),labelFor:t=>t==='solo'?'Your hourly rate (or what an hour of your time is worth)':t==='owner'?'Average hourly cost of the staff doing this work (pay plus about 30%)':t==='combined'?'Business side only: average hourly cost of whoever does the work':t==='pe'?'At the company: average hourly cost of the people doing this work':null,opts:()=>o(...HOURLY_BANDS.map(b=>[b.id,b.label])),why:'It turns hours saved into a dollar value. “Not sure” uses the labelled national median for the role.'}),
 F('c13_exact','Exact hourly figure, if you know it (US$)','number',{types:TYPE_IDS.filter(notIndividual),maxNum:10000,why:'Optional. If you give it, the plan uses this figure instead of the band.'}),
 F('c14','New monthly spend you’d be comfortable with','pick',{req:notIndividual,opts:monthlyOptions,why:'Every tool the plan suggests fits inside this.'}),
 F('c14_exact','Exact monthly limit, if you have one (US$)','number',{types:TYPE_IDS.filter(notIndividual),maxNum:999999999,why:'Optional. If you give it, every tool the plan suggests fits inside this figure instead of the band.'}),
 F('c15','One-time budget','pick',{opts:onceOptions,why:'For setup help or a one-off build.'}),
 F('c15_exact','Exact one-time limit, if you have one (US$)','number',{types:TYPE_IDS.filter(notIndividual),maxNum:999999999,why:'Optional. If you give it, the plan uses this figure instead of the band.'}),
 F('c16_start','Start week','date',{why:'Blank means the Monday after delivery, labelled in the plan.'}),
 F('c16_off','Weeks that are off limits','line',{max:200,why:'Holidays, busy seasons or launches to plan around.'}),
 F('c17_date','Any deadline you’re working to?','date'),
 F('c17_who','Who set the deadline (role)','line',{max:80}),
 F('c18','Tried before and didn’t work?','line',{max:300,why:'So the plan doesn’t repeat it.'}),
 F('c19','Tools you’re considering or have been pitched','line',{max:300,why:'The plan says plainly whether each one fits.'}),
 F('c20','How you sound to customers','pick',{types:TYPE_IDS.filter(notIndividual),opts:()=>o(['formal','Formal'],['warm','Warm'],['direct','Straight to the point']),why:'Drafted messages match your voice.'}),
 // Owner, 11 Dec 2026: anything else, work or personal; each row can become a workflow card, or stay a one-line ask.
 F('extra_asks','Anything else you’d like AI to handle for you, work or personal? List as many as you like','rows',{maxRows:200,cols:[['item','What','line',200,true]],why:'One per row. Turn any into a workflow card, or leave it as a line: we read every one.'}),
 F('core_notes','Anything else about you or your goals?','text',{max:2000,note:true,why:NOTE_REMINDER})
]));
// PD140 (IF141 to IF151): the optional "Money and tools" screen, step 4. Every field optional with "Not sure"; money
// numbers are numbers only, never a statement or screenshot; no upload control. Business fields for business types;
// individuals (and combined buyers' personal side) get the household bills. Not asked, on purpose: bank names, balances,
// account numbers, statements, revenue beyond card volume, policy details.
export const MONEY_HELP='A number only, never a statement or screenshot.';
const MONTH_OPTS=o(...['January','February','March','April','May','June','July','August','September','October','November','December'].map(m=>[m,m]));
export const MONEY=Object.freeze(gated([
 F('c21','Tools you pay for now that you’d like to cut','rows',{labelFor:t=>t==='individual'?'Subscriptions and bills you’d like to cut or lower':null,cols:[['tool','Tool','line',60,true],['usd','$/month','number',12,false],['lane','Business or personal','pick',o(['business','Business'],['personal','Personal']),false]],colsFor:t=>t==='combined'?null:2,whyFor:t=>t==='combined'?'Savings the plan can count, kept per side. Blank counts as business.':null,why:'Savings the plan can count.'}),
 F('pay_methods','How customers pay you','multi',{types:BIZ,opts:()=>o(['card','Card'],['ach','Bank transfer (ACH)'],['check','Check'],['cash','Cash'],['app','A payment app'],['financing','A financing partner'])}),
 F('invoice_size','A typical invoice','pick',{types:BIZ,opts:()=>o(['u500','Under $500'],['500_2500','$500-2,500'],['2500_10k','$2,500-10,000'],['10k_plus','$10,000+'])}),
 F('card_volume','Card sales in a typical month (US$)','number',{types:BIZ,showIf:v=>Array.isArray(v.pay_methods)&&v.pay_methods.includes('card'),why:MONEY_HELP}),
 F('card_rate','Card fees as a % of card sales','number',{types:BIZ,showIf:v=>Array.isArray(v.pay_methods)&&v.pay_methods.includes('card'),maxNum:100,why:'Total fees ÷ total sales on your last statement. '+MONEY_HELP}),
 F('days_to_paid','How long until you are usually paid','pick',{types:BIZ,opts:()=>o(['same_day','Same day'],['7','Within 7 days'],['8_30','8-30 days'],['31_60','31-60 days'],['60_plus','Over 60 days'])}),
 F('invoice_tool','What you invoice with','line',{types:BIZ,max:80}),
 F('phone_setup','Your business phones','multi',{types:BIZ,opts:()=>o(['cell','Cell phones only'],['landline','A landline or multi-line carrier'],['voip','A VoIP phone app'],['answering','An answering service'],['tracking','Call tracking'])}),
 F('phone_cost','What phones cost a month (US$)','number',{types:BIZ,why:MONEY_HELP}),
 F('domain_cost','What your domain costs a year (US$)','number',{types:BIZ,why:MONEY_HELP}),
 F('paid_mailboxes','Paid mailboxes that only forward or are shared','number',{types:BIZ,maxNum:1000000,why:'Count mailboxes like info@ or billing@ that only forward or are shared.'}),
 F('org_status','Your organization is','pick',{types:BIZ,opts:()=>o(['for_profit','For-profit'],['nonprofit','Nonprofit (501(c)(3))'],['school','School or public body'])}),
 F('renewals','Contracts or tools that renew','rows',{types:BIZ,maxRows:20,cols:[['tool','Contract or tool','line',60,true],['month','Renewal month','pick',MONTH_OPTS,false],['auto','Auto-renews?','pick',o(['yes','Yes'],['no','No']),false],['notice','Notice days, optional','number',4,false]],why:'No contract files, just the month.'}),
 F('insurance_renewal','When your business insurance renews','pick',{types:BIZ,opts:()=>MONTH_OPTS}),
 F('i_bills','Household bills you’d like to lower','multi',{types:['individual','combined'],opts:()=>o(['internet','Internet'],['mobile','Mobile'],['insurance','Insurance'],['streaming','Streaming'],['memberships','Memberships'],['software','Software'],['utilities','Utilities'],['other','Other']),why:'Pick the kinds of bills only. No account numbers or logins.'}),
 F('i_bills_script','Want a short call script to ask for a better rate?','pick',{types:['individual','combined'],showIf:billsPicked,noNotSure:true,opts:()=>o(['yes','Yes, one for each bill I picked'],['no','No thanks']),prefill:()=>'yes',why:'You make the call; the script tells you what to ask for and what to say if they offer a deal.'}),
]));
// The closing box before the review screen (the panel's C22 "What else should we know?").
export const FINAL_NOTES=F('final_notes','Anything else we should know?','text',{max:2000,note:true,why:NOTE_REMINDER});

const P=(type,list)=>list.map(f=>Object.freeze({...f,types:[type]}));
export const PACKS=Object.freeze({
 solo:P('solo',[
  F('s1','What you sell and to whom (one line, no client names)','line',{req:true,max:200,why:'The plan is written for your kind of client.'}),
  F('s2','Active clients in a typical month','pick',{req:true,opts:()=>o(['1_5','1-5'],['6_15','6-15'],['16_30','16-30'],['30_plus','30+']),why:'Client count sets how much each workflow repeats.'}),
  F('s4','Occasional help','multi',{opts:()=>o(['va','A VA'],['bookkeeper','A bookkeeper'],['contractor','A contractor'],['none','None'])}),
  F('s5','Do client contracts limit how you can use AI on their work?','pick',{opts:()=>YESNO,why:'If yes, client material stays in approved tools only.'})]),
 multi_venture:P('multi_venture',[
  F('mv1','Your ventures, one row each','rows',{req:true,cols:[['nick','Nickname','line',60,true],['does','What it does','line',120,false],['runner','Who runs it day to day (role)','line',80,false],['industry','Industry','pick',INDUSTRY_OPTS,false],['regulated','Regulated work (if any)','line',120,false],['tools','Main tools','line',200,false],['voice','How it sounds to customers','pick',o(['formal','Formal'],['warm','Warm'],['direct','Straight to the point']),false],['partner','Outside partner or investor','pick',YESNO,false]],why:'Every workflow is tagged to a venture so nothing mixes; each venture’s industry loads its own questions and rules.'}),
  F('mv2','Priority order this quarter','order',{req:true,why:'The plan starts with the venture at the top.'}),
  F('mv3','Per venture, who signs off and whose card pays','rows',{cols:[['nick','Venture','line',60,true],['signoff','Who signs off','line',80,false],['card','Whose card pays','line',80,false]],why:'Default: you, for all.'}),
  F('mv4_separate','Keep separate across ventures','multi',{req:true,opts:()=>o(['logins','Logins'],['billing','Billing'],['customer_data','Customer data'],['brand_voice','Brand voice']),prefill:()=>['logins','billing','customer_data','brand_voice']}),
  F('mv4_shared','Shared across ventures','multi',{opts:()=>o(['bookkeeper','Bookkeeper'],['assistant','Assistant'],['tools','Tools']),prefill:()=>['bookkeeper','assistant','tools']}),
  F('mv5','Which days go to which venture','line',{max:200})]),
 functional:P('functional',[
  F('f1_function','Your function','line',{req:true,max:80,why:'Finance, support, operations, sales…'}),
  F('f1_size','Team size','pick',{req:true,opts:()=>HEADCOUNT}),
  F('f1_roles','Roles on the team','multi',{req:true,opts:()=>o(['analyst','Analysts'],['coordinator','Coordinators'],['specialist','Specialists'],['rep','Reps'],['admin','Admins'],['manager','Managers'],['other','Other']),why:'Workflow owners are picked from these.'}),
  F('f2','Who must say yes','multi',{req:true,opts:()=>o(['boss','My boss'],['it_security','IT or security'],['procurement','Procurement'],['legal','Legal'],['finance','Finance'],['nobody','Nobody else']),why:'The plan includes a ready request for each approver.'}),
  F('f3','What leadership measures you on (pick 1-2)','multi',{max:2,opts:()=>o(['cost','Cost'],['speed','Speed'],['quality','Quality'],['headcount','Capacity without hiring'],['satisfaction','Customer satisfaction'],['compliance','Compliance'])}),
  F('f4','Off limits (systems you can’t change, policy, union rules)','line',{max:300}),
  F('f6_policy','Does your company have an AI policy?','pick',{opts:()=>YESNO}),
  F('f6_customer_data','Does it allow customer data in AI tools?','pick',{opts:()=>YESNO}),
  F('f6_tools','Tools you’re allowed to use without asking','tags',{why:'The plan starts with tools already allowed.'}),
  F('f5','Team mood on AI','pick',{opts:()=>MOOD})]),
 ai_leader:P('ai_leader',[
  F('a1_mandate','Your mandate in one line','line',{req:true,max:200}),
  F('a1_sponsor','Your sponsor (role)','line',{req:true,max:80}),
  F('a2','Approved platforms, each with the data it’s approved for','rows',{req:true,cols:[['platform','Platform','line',60,true],['data_class','Approved for','pick',['public','internal','confidential'],false]],why:'Each workflow only uses a platform approved for its data.'}),
  F('a3','How you’ll prove it upward (pick 2)','multi',{req:true,max:2,opts:()=>o(['adoption','Adoption'],['hours','Hours saved'],['quality','Quality'],['cost','Cost'],['risk','Risk reduced']),why:'The plan reports in these terms.'}),
  F('a4','Governance in place today','multi',{opts:()=>o(['policy','A written AI use policy'],['use_cases','An approved use-case list'],['risk_tiers','Risk tiers for use cases'],['vendor_review','Vendor or model review'],['logging','Usage logging'],['training','Staff training'],['incidents','An incident process'],['human_review','Human-review rules'],['none','None yet'])}),
  F('a4_notes','Governance, in your own words','line',{max:300}),
  F('a8','Adoption target by day 90 (share of intended users using it weekly)','pick',{opts:()=>o(['25','25%'],['50','50%'],['75','75%'],['90','90%+'])}),
  F('a8_users','How many people should use AI weekly by day 90?','number',{int:true,minNum:1,maxNum:1000000,help:'A number only.',why:'This is the goal for your adoption number, which counts weekly users in your AI admin console.'}),
  F('a9','Frameworks you report against','multi',{opts:()=>o(['nist_rmf','NIST AI RMF'],['iso42001','ISO 42001'],['eu_ai_act','EU AI Act'],['soc2','SOC 2'],['internal','Our own internal standard'],['none','None'])}),
  F('a5','Labelled examples for testing','pick',{opts:()=>o(['none','None'],['lt50','Under 50'],['50_500','50-500'],['500_plus','500+'])}),
  F('a6','Automation platform already in use','line',{max:120}),
  F('a7','Team mood on AI','pick',{opts:()=>MOOD})]),
 owner:P('owner',[
  F('o1_does','What the business does (one line)','line',{req:true,max:200}),
  F('o1_size','Headcount','pick',{req:true,opts:()=>HEADCOUNT}),
  F('o2','Roles in the business','multi',{req:true,opts:()=>o(['office','Office or admin'],['sales','Sales'],['field','Field or techs'],['service','Customer service'],['bookkeeping','Bookkeeping'],['marketing','Marketing'],['managers','Managers'],['other','Other']),why:'Workflow owners are picked from these.'}),
  F('o4','Who runs this day to day once you sign off (role)','line',{max:80}),
  F('o6_locations','Locations or branches','pick',{opts:()=>o(['1','1'],['2_3','2-3'],['4_10','4-10'],['11_plus','11+'])})]),
 pe:P('pe',[
  F('p1_nick','Company nickname (no real name)','line',{req:true,max:60,why:'Use a nickname; never the real company name.'}),
  F('p1_sector','Sector group','pick',{req:true,opts:()=>o(['services','Business services'],['industrial','Industrial'],['healthcare','Healthcare'],['software','Software'],['consumer','Consumer'],['financial','Financial services'],['logistics','Logistics'],['other','Other'])}),
  F('p1_size','Headcount','pick',{req:true,opts:()=>HEADCOUNT}),
  F('p1_months','Months since close','pick',{req:true,opts:()=>o(['0_6','0-6'],['6_12','6-12'],['12_24','12-24'],['24_plus','24+'])}),
  F('p2','100-day priorities (up to 2)','multi',{req:true,max:2,opts:()=>o(['revenue','Revenue growth'],['margin','Margin'],['cash','Cash'],['integration','Integration'],['reporting','Reporting'],['talent','Talent'],['exit','Exit readiness'])}),
  F('p3','Sponsor and sign-off at the company','pick',{req:true,opts:()=>o(['ceo','CEO'],['coo','COO'],['cfo','CFO'],['other','Other'])}),
  F('p4_count','Repeat at other portfolio companies? How many','pick',{opts:()=>o(['0','None'],['1_2','1-2'],['3_5','3-5'],['6_plus','6+'])}),
  F('p4_similar','Similar systems there?','pick',{opts:()=>o(['yes','Yes'],['some','Some'],['no','No'])}),
  F('p4_rows','Each other company’s systems (nicknames only)','rows',{cols:[['nick','Company nickname','line',60,true],['erp','ERP or CRM','line',80,false],['ai','AI tool','line',80,false]],why:'The switch sheet marks each workflow copy as is, re-point, or not a fit.'}),
  F('p5','Board reporting cadence','pick',{req:true,opts:()=>o(['monthly','Monthly'],['quarterly','Quarterly'],['other','Other'])}),
  F('p5_next','Next board meeting','date',{why:'The board update is dated to it.'}),
  F('p7','Value creation levers this year (pick up to 2)','multi',{max:2,opts:()=>o(['revenue','Revenue growth'],['margin','Margin'],['working_capital','Working capital'],['cost_out','Lower operating costs'],['ma_integration','M&A integration'],['exit','Exit readiness'])}),
  F('p6','Management mood on AI','pick',{opts:()=>MOOD})]),
 champion:P('champion',[
  F('ch1_role','Your role','line',{req:true,max:80}),
  F('ch1_sponsor','The sponsor you’d take this to (role)','line',{req:true,max:80}),
  F('ch2_tools','Tools and seats you can use without asking','tags',{req:true,why:'The pilot starts with tools already allowed.'}),
  F('ch2_policy','Does your company have an AI policy?','pick',{req:true,opts:()=>YESNO}),
  F('ch2_customer_data','Does it allow customer data?','pick',{req:true,opts:()=>YESNO}),
  F('ch3','Who must say yes before anything goes live','multi',{req:true,opts:()=>o(['manager','My manager'],['it_security','IT or security'],['legal','Legal'],['procurement','Procurement'],['finance','Finance'],['exec','An executive'])}),
  F('ch4','What would make your sponsor say yes','line',{req:true,max:300,why:'The case for your boss is written to this.'}),
  F('ch6','Will you forward the plan to your sponsor?','pick',{opts:()=>o(['yes','Yes'],['maybe','Maybe'],['no','No'])}),
  F('ch5','Team mood on AI','pick',{opts:()=>MOOD})]),
 individual:P('individual',[
  F('i1','Parts of life to cover','multi',{req:true,opts:()=>LIFE,why:'Your plan only covers what you pick.'}),
  F('i3','Who else is involved (roles only, never names)','line',{req:true,max:200,why:'“Just me” is fine.'})]),
 combined:P('combined',[
  F('cb1_business','Your business in one line','line',{req:true,max:200}),
  F('cb1_personal','Personal areas to cover','multi',{req:true,opts:()=>LIFE}),
  F('cb2','Keep separate','multi',{req:true,opts:()=>o(['logins','Logins'],['billing','Billing'],['data','Data']),prefill:()=>['logins','billing','data']}),
  F('cb3','Which side first','pick',{req:true,opts:()=>o(['business','Business'],['personal','Personal'],['both','Both'])}),
  F('cb4','Someone who helps on both sides (role)','line',{max:80})]),
 division:P('division',[
  F('d1_nick','Division nickname','line',{req:true,max:60}),
  F('d1_units','Number of units, plants or regions','pick',{req:true,opts:()=>o(['1','1'],['2_3','2-3'],['4_10','4-10'],['11_plus','11+'])}),
  F('d1_unit_rows','Each unit (nicknames only)','rows',{cols:[['unit','Unit nickname','line',60,true],['hours','Setup hours a week there','number',6,false],['blackouts','Weeks that are off limits there','line',120,false]],why:'Each unit gets its own wave, capacity and blackout weeks.'}),
  F('d2','Approvers above and beside you','multi',{req:true,opts:()=>o(['cfo','Corporate CFO'],['cio','CIO'],['it_security','IT security'],['legal','Legal'],['none','None'])}),
  F('d3','Which unit goes first (“you pick” is fine)','line',{max:80}),
  F('d4','Corporate systems you can only read','line',{max:300}),
  // d5 "Do you control a tool budget?" retired 20 Dec 2026: the shared spend question asks it once.
  F('d9','What corporate measures your division on (pick 1-2)','multi',{max:2,opts:()=>o(['margin','Margin'],['volume','Volume or throughput'],['cost','Cost per unit'],['on_time','On-time delivery'],['quality','Quality or yield'],['safety','Safety'],['working_capital','Working capital or cash'],['satisfaction','Customer satisfaction'],['growth','Revenue growth']),why:'Every move in your plan is tied to one of these, in the words your reviews use.'}),
  F('d10','When you report up (for example a monthly ops review or quarterly business review)','line',{max:120,why:'Your first results are timed to land before the next review.'}),
  F('d6','Team mood on AI','pick',{opts:()=>MOOD}),
  F('d7','Union or works council rules apply?','pick',{opts:()=>YESNO}),
  F('d8_policy','Does the company have an AI policy?','pick',{opts:()=>YESNO}),
  F('d8_customer_data','Does it allow customer data in AI tools?','pick',{opts:()=>YESNO}),
  F('d8_tools','Tools you’re allowed to use without asking','tags')]),
 technology:P('technology',[
  F('t1','Where the real records live','multi',{req:true,opts:()=>o(['jira','Jira'],['servicenow','ServiceNow'],['salesforce','Salesforce'],['netsuite','NetSuite'],['sap','SAP'],['okta','Okta'],['workday','Workday'],['other','Other'])}),
  F('t2','Approved model platforms and region','rows',{req:true,cols:[['platform','Platform','line',60,true],['region','Region','line',40,false]]}),
  F('t3','Hard rules','multi',{req:true,opts:()=>o(['residency','Data residency'],['log_retention','Log retention'],['no_pii_prompts','No personal data in prompts'],['write_review','Write-access review'],['vendor_review','Vendor security review / SOC 2'],['sso','SSO required']),prefill:()=>['residency','log_retention','no_pii_prompts','write_review','vendor_review','sso']}),
  F('t4','Automation or integration platform in use','multi',{req:true,opts:()=>o(['power_automate','Power Automate'],['servicenow_flow','ServiceNow Flow'],['workato','Workato'],['zapier','Zapier'],['make','Make'],['n8n','n8n'],['none','None'])}),
  F('t5','Labelled history for testing','pick',{opts:()=>o(['none','None'],['lt50','Under 50'],['50_500','50-500'],['500_plus','500+'])}),
  F('t6_lean','Leaning','pick',{opts:()=>o(['buy','Buy'],['configure','Configure'],['build','Build'],['hybrid','Hybrid'])}),
  F('t6_why','What would change your mind','line',{max:200}),
  F('t7','Identity provider','pick',{req:true,opts:()=>o(['entra','Microsoft Entra ID'],['okta','Okta'],['google','Google'],['jumpcloud','JumpCloud'],['other','Other'],['none','None'])}),
  F('t8','Approved connectors and plug-ins','tags'),
  F('t9_policy','Is there a written AI use policy?','pick',{opts:()=>YESNO}),
  F('t9_use_cases','Is there an approved AI use-case list?','pick',{opts:()=>YESNO})]),
 unknown:P('unknown',[
  F('x1','Your role in one line','line',{req:true,max:120}),
  F('x2','Who must say yes','line',{req:true,max:120})])
});
// The industry packs' own questions (assets/intake-v2-industries.js), shown when the buyer or one of their ventures picks
// that industry; required only where the design marks it (manufacturing's export-control question).
// A question with `packs` shows for any of those industries; `subs` limits it to those sub-industries (shown while no
// sub is picked); `hideSubs` hides it for those.
const subOk=(q,v)=>{const sub=v.c1b_sub;if(q.hideSubs&&q.hideSubs.includes(sub))return false;return !q.subs||sub===undefined||sub===NOT_SURE||q.subs.includes(sub);};
export const INDUSTRY_FIELDS=Object.freeze(INDUSTRIES.flatMap(x=>x.questions.map(q=>{const packs=q.packs||[x.id];return F(q.id,q.label,q.kind,{types:TYPE_IDS.filter(notIndividual),industry:x.id,packs,showIf:v=>industriesOf(v).some(i=>packs.includes(i))&&subOk(q,v),...Object.fromEntries(['max','why','help','int','minNum','maxNum'].filter(k=>q[k]!==undefined).map(k=>[k,q[k]])),...(q.opts?{opts:()=>q.opts}:{}),...(q.req?{reqIf:v=>industriesOf(v).includes(x.id)}:{})});})));
// The optional closing box of every pack (same ID across types so a type change keeps it).
export const PACK_NOTES=F('pack_notes','Anything else about your situation?','text',{max:2000,note:true,why:NOTE_REMINDER});
export const NDA_LINE='Use the company nickname only. Don’t enter anything covered by an NDA, deal documents or company policy.';
export const PATIENT_LINE='Don’t enter patient information.';
export const HEALTH_CONSENT='I agree that the health-admin details I choose to describe here are used only to write my Blueprint.';
// Owner ruling, 11 Dec 2026 ("we need full disclaimers ... its ai not real professionals"): pinned word for word, on the
// first screen and inside the required submit confirmation. The stored acceptance records which text version was ticked.
export const AI_PLANNING_LINE='I understand the Blueprint is AI-generated planning, not advice from a lawyer, CPA, tax or financial adviser, and I’ll get professional review before acting on legal, tax or financial matters.';
export const SUBMIT_ACK='I confirm I haven’t entered real customer or third-party personal data, payment details, passwords, regulated records or confidential information I’m not allowed to share, and I’m responsible for what I entered under the Blueprint agreement. '+AI_PLANNING_LINE;
export const SUBMIT_ACK_VERSION='submit-ack-2026-12-11-ai-planning';
export const ADVICE_LINE='Your Blueprint is a plan, not legal, tax, financial, employment or security advice.';
export const FIRST_SCREEN_TIME='About 3 minutes per workflow, plus about 8 minutes for the rest. Saves as you go; come back anytime. Your answers describe your situation; nothing is connected or done on your behalf.';
// Fixed lines from design v3 (pinned word for word): the champion's pre-intake vendor notice (a notice, never a gate; the
// confirmation checkbox is unchanged), and the two personal-lane lines (E3, E4).
// The vendor notice's words live in server/line-sets.mjs (champion_pre_intake_line); the build writes them here.
export const CHAMPION_VENDOR_LINE='<!--@line:champion_pre_intake_line-->';
export const OTHER_ADULTS_LINE='Before an AI reads another adult’s email, calendar or accounts, get their OK; for a parent’s finances, use the access their bank offers (authorised user or power of attorney), never their password.';
export const EMPLOYER_AI_LINE='Don’t use an employer-provided AI (for example work Copilot) for family matters.';
export const FIRST_SCREEN_WARNING='Don’t enter real customer names, contact details, payment or bank details, passwords, health or patient information, or anything you’re under an NDA or company policy not to share. Use nicknames and made-up examples. You’re responsible for what you enter.';

// The workflow card: the SAME card for every workflow (owner override, 11 Dec 2026). Required minimum on every card;
// everything else optional and open.
// PD14, PD90: the pack's capacity roles plus the roles every business has; a card's freed hours count toward more
// work only when `who_role` is the pack's capacity role (server/blueprint-plan.mjs CAPACITY uses these ids).
export const PACK_ROLES=Object.freeze({home_services:o(['csr','Customer service rep (CSR)'],['dispatcher','Dispatcher or scheduler']),property_mgmt:o(['property_manager','Property manager']),construction:o(['estimator','Estimator'],['bid_coordinator','Bid coordinator'],['project_manager','Project manager']),distribution:o(['inside_sales','Inside sales'],['csr','Customer service rep (CSR)']),staffing:o(['recruiter','Recruiter']),health_practice:o(['front_desk','Front desk'],['treatment_coordinator','Treatment coordinator']),law_pi:o(['case_manager','Case manager']),law_other:o(['attorney','Attorney']),accounting:o(['preparer','Tax preparer'],['bookkeeper','Bookkeeper']),insurance:o(['account_manager','Account manager'],['csr','Customer service rep (CSR)']),wealth:o(['adviser','Adviser']),bail_bonds:o(['agent','Bail agent']),freight:o(['rep','Freight rep or broker']),msp:o(['tech','Technician']),manufacturing:o(['estimator','Estimator'],['inside_sales','Inside sales'])});
export const GENERAL_ROLES=o(['owner','Owner'],['office','Office or admin'],['sales','Sales'],['field','Field or techs'],['service','Customer service'],['bookkeeping','Bookkeeping'],['marketing','Marketing'],['managers','Managers']);
export function whoRoleOptions(v){const seen=new Set(),out=[];const packs=v?industriesOf(v):Object.keys(PACK_ROLES);for(const r of [...packs.flatMap(i=>PACK_ROLES[i]||[]),...GENERAL_ROLES,{id:'other',label:'Other'}])if(!seen.has(r.id)){seen.add(r.id);out.push(r);}return out;}
export const WF_FIELDS=Object.freeze([
 F('name','What you call it','line',{req:true,max:120}),
 F('freq_n','How often, in total across everyone','number',{req:(t,w)=>w?.freq_per!=='seasonal'&&w?.freq_per!==NOT_SURE,why:'Count it once for everyone, not per person. For seasonal work, times a year.'}),
 F('freq_per','per','pick',{req:true,opts:()=>WF_FREQ_PER}),
 F('per_month','Projects or bids a month','number',{showIfW:w=>w.freq_per==='project'||w.freq_per==='bid',why:'Hours count once this is given; until then, measure in week 1.'}),
 F('minutes','Minutes each time','pick',{req:true,opts:()=>o(...WF_MINUTES.map(m=>[m.id,m.label]))}),
 F('tool','Main tool','line',{req:true,max:80}),
 F('who_role','Who does it now','pick',{types:TYPE_IDS.filter(isTeamType),opts:(t,v)=>whoRoleOptions(v),why:'Freed hours count toward more work only for the role that does it.'}),
 F('who','Who does it now, in your words','line',{req:(t,w)=>isTeamType(t)&&!(w?.who_role&&w.who_role!=='other'&&w.who_role!==NOT_SURE),types:TYPE_IDS.filter(isTeamType),showIfW:w=>!(w.who_role&&w.who_role!=='other'&&w.who_role!==NOT_SURE)||(typeof w.who==='string'&&w.who!==''),max:80}),
 // PD131, IF149: stop or simplify first.
 F('needed','If this stopped tomorrow, would anyone notice?','pick',{opts:()=>o(['required','Yes, a law, client or contract requires it'],['used','Yes, we use the result'],['duplicates','It duplicates something else']),why:'Not sure is fine: the plan suggests a two-week test before automating it.'}),
 F('starts','It starts with','pick',{req:true,opts:()=>WF_STARTS}),
 F('ends','It ends up as','pick',{req:true,opts:()=>WF_ENDS}),
 F('people','People doing it','number',{req:isTeamType,types:TYPE_IDS.filter(isTeamType)}),
 F('numbers_from','Where do this card’s numbers come from?','pick',{types:['pe','division','champion'],noNotSure:true,opts:()=>o(['estimate','My own estimate'],['management','Management’s figures'],['report','A report']),why:'Estimates are marked for management to confirm before any number reaches a board or a sponsor.'}),
 F('venture','Which venture','line',{req:true,types:['multi_venture'],max:60}),
 F('unit_row','Which money figure this work earns','pick',{types:UNIT_ROW_TYPES,opts:(t,v)=>unitRowOptions(v),showIfW:(w,v)=>!v||unitRows(v).length>1,why:'Its dollars come from that figure only, never from your other lines.'}),
 // Owner, 11 Dec 2026: any buyer may add personal items; every card can be tagged personal (required only for the
 // combined type; blank means work). Personal-lane hours are time back, never dollars.
 F('lane','Work or personal','pick',{req:t=>t==='combined',opts:()=>o(['business','Work'],['personal','Personal'],['shared','Both (one inbox or calendar for both)'])}),
 F('biz_share','Business share of it (%)','number',{showIfW:w=>w.lane==='shared',why:'Only the business share is valued in dollars. Blank counts no dollars until you give it.'}),
 F('win','What would this win you','pick',{opts:()=>o(['win_work','Win more work'],['bill_more','Bill more'],['fewer_mistakes','Fewer mistakes'],['time_only','Time back only'])}),
 F('otherwise','If it doesn’t get faster, you’d need','pick',{opts:()=>o(['hire','A new hire'],['overtime','Overtime or temps'],['outside','An outside service'],['nothing','Nothing, we’d absorb it'])}),
 F('other_team','Needs another team to change (which)','line',{max:120,why:'Work that needs another team becomes a sponsor decision, not a week-1 task.'}),
 F('peak_weeks','If seasonal: the weeks it peaks','line',{max:120}),
 F('peak_runs','Times a week at the peak','number'),
 F('wrong','What goes wrong','multi',{opts:()=>o(['waiting','Waiting'],['retyping','Retyping'],['errors','Errors'],['chasing','Chasing people'],['slow_signoff','Slow sign-off'],['other','Other'])}),
 F('redo','How often it needs redoing','pick',{opts:()=>o(['rarely','Rarely'],['1in10','1 in 10'],['1in3','1 in 3'])}),
 F('mistake','A mistake here costs','pick',{opts:()=>o(['little','Little'],['customer','A customer'],['money','Money'],['legal','Legal trouble'])}),
 F('variation','Same way every time?','pick',{opts:()=>o(['mostly','Mostly'],['few','A few variations'],['different','Different every time'])}),
 F('good','A good result looks like','line',{max:300}),
 F('metric','The number you track today','line',{max:200}),
 F('checker','Who checks before it goes out','line',{max:80}),
 F('example','A made-up example of the input','text',{max:500}),
 F('pe_other','Also at other portfolio companies?','pick',{types:['pe'],opts:()=>YESNO}),
 F('ch_allowed','Tool already allowed?','pick',{req:true,types:['champion'],opts:()=>YESNO}),
 F('t_record','Where the record lives','line',{req:true,types:['technology'],max:80}),
 F('t_access','Read-only or write','pick',{req:true,types:['technology'],opts:()=>o(['read','Read-only'],['write','Write'])}),
 F('ai_facing','Customer-facing or internal','pick',{req:true,types:['ai_leader'],opts:()=>o(['customer','Customer-facing'],['internal','Internal'])}),
 F('ai_people','People affected','number',{types:['ai_leader']}),
 F('d_units','Which units (tag)','line',{types:['division'],max:120}),
 F('o_after_hours','Happens after hours?','pick',{types:['owner'],opts:()=>YESNO}),
 // Starter patterns (revised design): a card added from the briefing or calendar starter carries a pattern and its own
 // optional fields; the required minimum still applies.
 F('pattern','Pattern','pick',{opts:()=>o(['briefing','Briefing'],['calendar','Calendar']),hiddenField:true}),
 F('b_topics','Topics','line',{pattern:'briefing',max:200}),F('b_sources','Sources you trust','line',{pattern:'briefing',max:300}),F('b_when','Time and delivery','line',{pattern:'briefing',max:120}),F('b_length','Length','pick',{pattern:'briefing',opts:()=>o(['short','A few lines'],['page','About a page'],['long','Longer'])}),
 F('k_calendars','Which calendars','line',{pattern:'calendar',max:200}),F('k_who','Who else (roles only)','line',{pattern:'calendar',max:200}),F('k_purpose','What the view is for','line',{pattern:'calendar',max:200}),
 F('notes','Anything else about this workflow?','text',{max:2000,note:true,why:NOTE_REMINDER})
]);
export const BRIEFING_STARTER='Morning industry and market briefing',CALENDAR_STARTER='Work and personal calendar in one view';
export const WF_DETAIL_HINT='The more you add, the sharper this workflow’s plan.';
export const NOTE_FIELDS=Object.freeze(['core_notes','pack_notes','final_notes','wf.*.notes']);

// Starter library: one tap adds a card with the name filled in.
export const STARTERS=Object.freeze({
 solo:['Sending invoices','Chasing late payments','Client onboarding','Proposals and quotes','Booking calls','Weekly social posts','Answering enquiry emails','Bookkeeping and receipts','Client status updates','Meeting notes to action items','Newsletter','Contract renewals','Morning industry and market briefing','Work and personal calendar in one view'],
 owner:['Month-end invoicing','Customer follow-up','Quotes and estimates','Staff scheduling','New customer onboarding','Answering the phone and enquiries','Collecting reviews','Payroll prep','Ordering supplies','Weekly numbers report','Job handoffs to the field','After-hours messages','Morning industry and market briefing','Work and personal calendar in one view'],
 multi_venture:['Weekly numbers across ventures','Investor updates','Shared vendor bills','Hiring pipeline','Board or partner updates','Customer support inbox','Social posts per venture','Bookkeeping hand-off','Contract and legal reviews','Fundraising follow-ups','Cross-venture calendar','Expense approvals','Morning industry and market briefing','Work and personal calendar in one view'],
 functional:['Weekly status report','Vendor invoice approvals','New hire onboarding','Month-end close tasks','Ticket triage','Meeting notes to action items','Forecast updates','Policy questions from staff','Data pulls for leadership','Contract reviews','Escalation handling','Training material updates','Morning industry and market briefing','Work and personal calendar in one view'],
 ai_leader:['Use-case intake and triage','Pilot adoption reporting','Policy exception reviews','Vendor evaluations','Prompt library upkeep','Training sessions','Risk and compliance reviews','Executive updates','Benchmark testing','Access requests for AI tools','Usage cost tracking','Feedback collection','Morning industry and market briefing','Work and personal calendar in one view'],
 technology:['Access request approvals','Incident summaries','License renewals','Change requests','Vendor security reviews','Onboarding and offboarding accounts','Runbook updates','Service desk triage','Audit evidence collection','Release notes','Asset inventory','On-call hand-offs','Morning industry and market briefing','Work and personal calendar in one view'],
 division:['Monthly operating review','Escalation triage across units','Budget variance notes','Unit KPI roll-up','Capex requests','Safety or quality reports','Staffing plans','Customer complaints','Supplier issues','Leadership updates','Policy roll-outs','Audit prep','Morning industry and market briefing','Work and personal calendar in one view'],
 pe:['Monthly KPI pack','Board deck prep','100-day plan tracking','Lender reporting','Cash forecast','Pricing reviews','Customer churn review','Hiring pipeline','Add-on target screening','Management meeting notes','Vendor spend review','Integration checklists','Morning industry and market briefing','Work and personal calendar in one view'],
 champion:['Meeting notes to action items','Weekly team status report','Requests from other teams','Report formatting','Drafting standard replies','Research summaries','Onboarding new teammates','Data clean-up','Scheduling','Process documentation','Survey summaries','FAQ answers','Morning industry and market briefing','Work and personal calendar in one view'],
 individual:['Paying and tracking bills','Family calendar','Receipts for tax season','Meal planning','Booking appointments','Travel planning','Kids’ school emails','Home repairs and upkeep','Subscriptions check','Insurance paperwork','Gift and event planning','Learning something new','Morning industry and market briefing','Work and personal calendar in one view'],
 combined:['Paying personal bills','Client invoices','Receipts to the bookkeeper','Family calendar','Business inbox','Social posts','Travel planning','Tax paperwork','Client onboarding','Household admin','Weekly planning','Subscriptions check','Morning industry and market briefing','Work and personal calendar in one view'],
 unknown:['Weekly status report','Invoices','Scheduling','Answering common questions','Meeting notes','Reports','Onboarding','Data entry','Follow-ups','Document drafting','Approvals','Research','Morning industry and market briefing','Work and personal calendar in one view']
});

// ---- helpers -------------------------------------------------------------------------------------------------
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const CTRL=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
// Money in text the model reads always carries thousands commas (paid run 3e81cc9 printed "$25000").
const money=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
export function typeOf(v){return TYPE_IDS.includes(v?.c1)?v.c1:'unknown';}
export function visibleFor(f,t){return !f.types||f.types.includes(t);}
/** A follow-up question (e.g. ad platforms) is shown, and required, only when its trigger answer is given. */
export function shown(f,v={}){return !f.showIf||!!f.showIf(v);}
export function fieldLabel(f,t,v){return (v&&f.labelForV&&f.labelForV(v))||(f.labelFor&&f.labelFor(t))||f.label;}
export function optionsFor(f,t,v){return f.opts?f.opts(t,v):[];}
function isReq(f,t,w){return typeof f.req==='function'?!!f.req(t,w):!!f.req;}
/** Required for this buyer: by type, or by an earlier answer (reqIf: e.g. after-hours cover in a safety-critical trade). */
export function requiredFor(f,v){const t=typeOf(v);return isReq(f,t)||(!!f.reqIf&&!!f.reqIf(v));}
/** Fields shown to this buyer type, in order: core (minus the closing note), the type's pack, the pack note, final note. */
export function visibleFields(t){return [...CORE.filter(f=>visibleFor(f,t)),...(PACKS[t]||[]),...INDUSTRY_FIELDS.filter(f=>visibleFor(f,t)),PACK_NOTES,...MONEY.filter(f=>visibleFor(f,t)),FINAL_NOTES];}
export function packFieldIds(t){return (PACKS[t]||[]).map(f=>f.id);}
export const ALL_FIELDS=Object.freeze(new Map([...CORE,...MONEY,FINAL_NOTES,PACK_NOTES,...Object.values(PACKS).flat(),...INDUSTRY_FIELDS].map(f=>[f.id,f])));
/** Text questions Alex can draft an answer for; one he drafted and the buyer kept unedited is listed in `suggested`. */
export const SUGGEST_FIELDS=Object.freeze([...ALL_FIELDS.values()].filter(f=>f.kind==='line'||f.kind==='text').map(f=>f.id));
/** One answer as plain words (option labels, rows as "item at price"), or '' when not given, not sure, or not asked of this buyer. */
export function answerText(v={},id){
 const t=typeOf(v),f=ALL_FIELDS.get(id),x=v[id];if(!f||x===undefined||x===''||x===NOT_SURE||!visibleFor(f,t))return '';
 if(f.kind==='multi'){const opts=optionsFor(f,t,v);const l=(Array.isArray(x)?x:[]).map(i=>opts.find(o=>o.id===i)?.label).filter(Boolean);return l.join(', ');}
 if(f.kind==='pick')return optionsFor(f,t,v).find(o=>o.id===x)?.label||''; // an unknown or retired code prints nothing, never the raw id
 if(f.kind==='rows')return Array.isArray(x)?x.filter(isObj).map(r=>[r[f.cols[0][0]],...f.cols.slice(1).map(([c])=>r[c])].filter(y=>typeof y==='string'&&y.trim()).map(y=>y.trim()).join(' at ')).filter(Boolean).join('; '):'';
 return typeof x==='string'?x.trim():'';
}
/** What Alex may read to suggest an answer: the buyer's industry and business answers so far, labelled, bounded. Never
 * workflows, money figures, data rules or names beyond the plan name's absence (the plan name is left out). */
export function answerContext(v={}){
 const t=typeOf(v),parts=[];
 const say=id=>{const txt=answerText(v,id);if(txt)parts.push(`${fieldLabel(ALL_FIELDS.get(id),t)}: ${txt}`);};
 if(TYPE_IDS.includes(v.c1))parts.push(`Buyer: ${BUYER_TYPES.find(b=>b.id===t).label}`);
 for(const id of ['c1b','c1b_sub','c1b_line','c3_country','channels','billing','biz_customers','site_services','top_offer','money_mix','o3','site_has','site_works','c4_goals','c4_line'])say(id);
 return parts.join('. ').slice(0,6000);
}
export function wfFieldsFor(t,w,v){return WF_FIELDS.filter(f=>visibleFor(f,t)&&!f.hiddenField&&(!f.pattern||w?.pattern===f.pattern)&&(!f.showIfW||f.showIfW(w||{},v)));}
export function answered(f,v){
 if(v===NOT_SURE)return true;
 switch(f.kind){
  case 'multi':case 'tags':case 'order':return Array.isArray(v)&&v.length>0;
  case 'rows':return Array.isArray(v)&&v.some(r=>isObj(r)&&typeof r[f.cols[0][0]]==='string'&&r[f.cols[0][0]].trim());
  case 'tri':return isObj(v)&&Object.keys(v).length>0;
  case 'bool':return v===true;
  default:return typeof v==='string'&&v.trim().length>0;
 }
}
// A multi-pick counts as answered once the buyer has seen it (an explicit empty list, e.g. untick every approval box),
// except a goal or role pick, which needs at least one choice.
const NEEDS_ONE=new Set(['c4_goals','c7b','c8','f1_roles','f2','a3','o2','p2','ch3','i1','cb1_personal','d2','t1','t4','c1']);
function filled(f,v){if(f.kind==='multi'&&!NEEDS_ONE.has(f.id))return v===NOT_SURE||Array.isArray(v);return answered(f,v);}
export const workflowRef=(id,field)=>`wf.${id}.${field}`;

/** Required fields not yet answered: [[fieldRef, label]]. "Not sure" counts as answered; optional fields never block. */
export function missingIntakeV2(v={}){
 const t=typeOf(v),out=[];
 if(!TYPE_IDS.includes(v.c1))out.push(['c1','Which best describes you?']);
 for(const f of visibleFields(t))if(shown(f,v)&&requiredFor(f,v)&&!filled(f,v[f.id]))out.push([f.id,fieldLabel(f,t)]);
 if(['US','CA'].includes(v.c3_country)&&!filled(ALL_FIELDS.get('c3_region'),v.c3_region))out.push(['c3_region','State or province']);
 const wfs=Array.isArray(v.wf)?v.wf:[];
 if(!wfs.length)out.push(['wf','Add at least one workflow (three or more gives the strongest plan).']);
 for(const w of wfs)for(const f of wfFieldsFor(t,w,v))if(isReq(f,t,w)&&!filled(f,w[f.id]))out.push([workflowRef(w.id,f.id),`${w.name||'Workflow'}: ${fieldLabel(f,t)}`]);
 if(needsHealthConsent(v)&&v.health_consent!==true)out.push(['health_consent','Agree to the health-admin line, or untick health admin.']);
 return out;
}
export function needsHealthConsent(v={}){const t=typeOf(v);return (t==='individual'&&Array.isArray(v.i1)&&v.i1.includes('health'))||(t==='combined'&&Array.isArray(v.cb1_personal)&&v.cb1_personal.includes('health'));}
export function showsPatientLine(v={}){return (Array.isArray(v.c7b)&&v.c7b.includes('hipaa'))||(typeOf(v)==='pe'&&v.p1_sector==='healthcare');}
export function showsNdaLine(t){return t==='pe'||t==='champion';}

// ---- server-side normalisation: every caller is treated as lying --------------------------------------------
class IntakeError extends Error{constructor(field,message){super(message);this.field=field;this.status=400;}}
function cleanText(v,max,field){if(typeof v!=='string'||v.length>max||CTRL.test(v))throw new IntakeError(field,`${field}: text up to ${max} characters.`);return v;}
function cleanValue(f,v,ref,t){
 if(v===NOT_SURE)return NOT_SURE;
 switch(f.kind){
  case 'pick':{const ids=allOptionIds(f);if(typeof v!=='string'||!ids.has(v))throw new IntakeError(ref,`${ref}: not one of the choices.`);return v;}
  case 'multi':{const ids=allOptionIds(f);if(!Array.isArray(v)||v.length>ids.size||new Set(v).size!==v.length||!v.every(x=>typeof x==='string'&&ids.has(x)))throw new IntakeError(ref,`${ref}: not one of the choices.`);if(f.max&&v.length>f.max)throw new IntakeError(ref,`${ref}: pick up to ${f.max}.`);if(f.exclusive&&v.length>1&&v.some(x=>f.exclusive.includes(x)))throw new IntakeError(ref,`${ref}: “${f.exclusive.map(x=>optionsFor(f,'unknown').find(y=>y.id===x)?.label||x).join('” or “')}” can’t be picked with other choices.`);return [...v];}
  case 'line':return cleanText(v,f.max||300,ref);
  case 'text':return cleanText(v,f.max||2000,ref);
  case 'number':{if(typeof v==='string'&&/^\s*\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?\s*$/.test(v))v=v.replaceAll(',','');if(typeof v!=='string'||!/^\d{1,9}(?:\.\d{1,2})?$/.test(v.trim()))throw new IntakeError(ref,`${ref}: a number, or Not sure.`);if(f.int&&!/^\d{1,9}$/.test(v.trim()))throw new IntakeError(ref,`${ref}: a whole number, or Not sure.`);if(f.maxNum&&Number(v)>f.maxNum)throw new IntakeError(ref,`${ref}: up to ${f.maxNum}.`);if(f.minNum&&Number(v)<f.minNum)throw new IntakeError(ref,`${ref}: at least ${f.minNum}.`);return v.trim();}
  case 'date':{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw new IntakeError(ref,`${ref}: a date.`);return v;}
  case 'tri':{const ids=allOptionIds(f),ch=new Set(f.choices.map(x=>x.id));if(!isObj(v)||!Object.entries(v).every(([k,x])=>ids.has(k)&&(ch.has(x)||x===NOT_SURE)))throw new IntakeError(ref,`${ref}: never, approved tools only, or fine, for each listed kind of information.`);return {...v};}
  case 'bool':if(typeof v!=='boolean')throw new IntakeError(ref,`${ref}: yes or no.`);return v;
  case 'tags':case 'order':{if(!Array.isArray(v)||v.length>60)throw new IntakeError(ref,`${ref}: a list.`);return v.map((x,i)=>cleanText(x,80,`${ref}[${i}]`));}
  case 'rows':{const lim=f.maxRows||60;if(!Array.isArray(v)||v.length>lim)throw new IntakeError(ref,`${ref}: up to ${lim} rows.`);return v.map((r,i)=>{if(!isObj(r))throw new IntakeError(ref,`${ref}[${i}]: a row.`);const out={};if(f.rowIds&&r.id!==undefined){if(!UNIT_ROW_IDS.includes(r.id)||v.some((x,j)=>j<i&&x?.id===r.id))throw new IntakeError(ref,`${ref}[${i}].id: each row needs its own id.`);out.id=r.id;}for(const k of Object.keys(r))if(!(f.rowIds&&k==='id')&&!f.cols.some(([c])=>c===k))throw new IntakeError(ref,`${ref}[${i}].${k}: unknown column.`);for(const [c,,kind,lim] of f.cols){if(r[c]===undefined||r[c]==='')continue;if(kind==='pick'){if(!lim.map(x=>typeof x==='string'?x:x.id).includes(r[c])&&r[c]!==NOT_SURE)throw new IntakeError(ref,`${ref}[${i}].${c}: not one of the choices.`);out[c]=r[c];}else if(kind==='number'){if(typeof r[c]!=='string'||!/^\d{1,9}(?:\.\d{1,2})?$/.test(r[c]))throw new IntakeError(ref,`${ref}[${i}].${c}: a number.`);out[c]=r[c];}else out[c]=cleanText(r[c],lim,`${ref}[${i}].${c}`);}return out;});}
 }
 throw new IntakeError(ref,`${ref}: unknown field kind.`);
}
// Options for validation are the union across every buyer type, so a type change keeps earlier answers (decision 21).
function allOptionIds(f){const s=new Set();for(const t of TYPE_IDS)for(const x of optionsFor(f,t))s.add(x.id);return s;}
const D5_TO_SPEND={yes:'own_budget',need_corporate:'with_approval',not_sure:'not_sure'};
const TOP_KEYS=new Set(['wf','star','order','ack','health_consent','trade','suggested']);
const WF_BY_ID=new Map(WF_FIELDS.map(f=>[f.id,f]));
/** Strict whitelist of a submitted v2 object. Throws IntakeError (status 400) on any unknown key, kind or choice. */
/** checkTrade(trade, out): the server's check of the `trade` top key (server/intake-v2-save.mjs passes
 * validateTradeAnswers against the question sets stored for the order, PD45). Without it a `trade` value is refused:
 * trade answers are only ever stored after that server check. */
export function normalizeIntakeV2(raw,{checkTrade=null}={}){
 if(!isObj(raw))throw new IntakeError('v2','Invalid intake.');
 const out={},t=TYPE_IDS.includes(raw.c1)?raw.c1:'unknown';
 // An answer saved before money rows (PD90) was one number: it loads as one gross-profit row, checked like any row.
 if(typeof raw.unit_value==='string'&&raw.unit_value!==NOT_SURE&&raw.unit_value!=='')raw={...raw,unit_value:[{usd:raw.unit_value.trim()}]};
 raw=retireIndustries(raw).v;
 // Retired questions (retire, never kill): d5 "Do you control a tool budget?" (20 Dec 2026) loads into the shared spend
 // question when that is blank, then drops, so a saved division answer still opens and stays complete.
 if(raw.d5!==undefined){const {d5,...rest}=raw;raw=rest;if((rest.spend===undefined||rest.spend==='')&&D5_TO_SPEND[d5])raw={...rest,spend:D5_TO_SPEND[d5]};}
 for(const [k,v] of Object.entries(raw)){
  if(v===undefined||v===null||v==='')continue;
  if(ALL_FIELDS.has(k)){out[k]=cleanValue(ALL_FIELDS.get(k),v,k,t);continue;}
  if(!TOP_KEYS.has(k))throw new IntakeError(k,`${k}: unknown field.`);
 }
 if(out.c1b_sub!==undefined&&out.c1b_sub!==NOT_SURE&&!subsFor(out.c1b).some(x=>x.id===out.c1b_sub))throw new IntakeError('c1b_sub','c1b_sub: not part of the industry picked.');
 if(Array.isArray(out.dash_people)&&out.dash_people.some(r=>typeof r.role==='string'&&r.role.includes('@')))throw new IntakeError('dash_people','dash_people: roles only, never an email address.');
 if(Array.isArray(out.c5)&&!out.c5.includes(LOCKED_APPROVAL))out.c5.push(LOCKED_APPROVAL); // locked on: never droppable by a caller
 if(raw.wf!==undefined){
  if(!Array.isArray(raw.wf)||raw.wf.length>MAX_WORKFLOWS)throw new IntakeError('wf',`Up to ${MAX_WORKFLOWS} workflows.`);
  const ids=new Set();
  out.wf=raw.wf.map((w,i)=>{
   if(!isObj(w)||typeof w.id!=='string'||!/^w[a-z0-9]{1,12}$/.test(w.id)||ids.has(w.id))throw new IntakeError(`wf[${i}]`,`wf[${i}]: each workflow needs its own id.`);
   ids.add(w.id);const c={id:w.id};
   for(const [k,val] of Object.entries(w)){if(k==='id'||val===undefined||val===null||val==='')continue;const f=WF_BY_ID.get(k);if(!f)throw new IntakeError(workflowRef(w.id,k),`${workflowRef(w.id,k)}: unknown field.`);c[k]=cleanValue(f,val,workflowRef(w.id,k),t);}
   return c;
  });
 }
 const rowIds=new Set(unitRowOptions(out).map(r=>r.id));
 for(const w of out.wf||[])if(w.unit_row!==undefined&&w.unit_row!==NOT_SURE&&!rowIds.has(w.unit_row))throw new IntakeError(workflowRef(w.id,'unit_row'),`${workflowRef(w.id,'unit_row')}: not one of your money figures.`);
 const wfIds=new Set((out.wf||[]).map(w=>w.id));
 if(raw.star!==undefined&&raw.star!==null&&raw.star!==''){if(typeof raw.star!=='string'||!wfIds.has(raw.star))throw new IntakeError('star','The starred workflow must be one of yours.');out.star=raw.star;}
 if(raw.order!==undefined){if(!Array.isArray(raw.order)||new Set(raw.order).size!==raw.order.length||!raw.order.every(x=>wfIds.has(x)))throw new IntakeError('order','Order lists your own workflows once each.');if(raw.order.length)out.order=[...raw.order];}
 // The answers Alex suggested and the buyer kept as written (her ruling 18 Dec 2026): the plan marks them as our assumption.
 if(raw.suggested!==undefined){if(!Array.isArray(raw.suggested)||raw.suggested.length>SUGGEST_FIELDS.length||!raw.suggested.every(k=>SUGGEST_FIELDS.includes(k)))throw new IntakeError('suggested','suggested: only questions Alex can suggest for.');const kept=[...new Set(raw.suggested)].filter(k=>out[k]!==undefined&&out[k]!==NOT_SURE);if(kept.length)out.suggested=kept;}
 for(const k of ['ack','health_consent'])if(raw[k]!==undefined){if(typeof raw[k]!=='boolean')throw new IntakeError(k,`${k}: yes or no.`);out[k]=raw[k];}
 if(raw.trade!==undefined&&raw.trade!==null){
  if(typeof checkTrade!=='function')throw new IntakeError('trade','trade: checked on the server only.');
  const t=checkTrade(raw.trade,out);if(t!==undefined)out.trade=t;
 }
 return out;
}
export {IntakeError};
/** IF61: an answer saved with a retired industry (the PE-portfolio choice) loads as Other, with its old label kept in
 * the buyer's own words (c1b_line, or the venture's "what it does") so nothing is lost. `changed` says the industry
 * note should show once. Pure: returns a copy. */
export function retireIndustries(raw){
 if(!isObj(raw))return {v:raw,changed:false};let v=raw,changed=false;
 if(typeof v.c1b==='string'&&RETIRED_INDUSTRIES[v.c1b]){const old=RETIRED_INDUSTRIES[v.c1b];v={...v,c1b:'other'};delete v.c1b_sub;if(typeof v.c1b_line!=='string'||!v.c1b_line.trim())v.c1b_line=old;changed=true;}
 if(Array.isArray(v.mv1)&&v.mv1.some(r=>isObj(r)&&RETIRED_INDUSTRIES[r.industry])){v={...v,mv1:v.mv1.map(r=>isObj(r)&&RETIRED_INDUSTRIES[r.industry]?{...r,industry:'other',...(typeof r.does==='string'&&r.does.trim()?{}:{does:RETIRED_INDUSTRIES[r.industry]})}:r)};changed=true;}
 return {v,changed};
}

// ---- computed, never asked ---------------------------------------------------------------------------------
const MIN_BY_ID=new Map(WF_MINUTES.map(m=>[m.id,m.min]));
export const REWORK={rarely:1,'1in10':1.1,'1in3':1.33};
export function personalLane(t,w){return t==='individual'||w?.lane==='personal';}
const num=x=>typeof x==='string'&&x!==NOT_SURE&&Number(x)>0?Number(x):0;
/** Weekly hours for one card, with the assumptions it used (each tied to a field ref). Never inflated: a "Not sure" or
 * missing frequency, time, or projects-a-month counts as 0 hours, labelled "measure in week 1". Seasonal work counts its
 * times a year spread over 52 weeks. */
export function workflowHours(v,w){
 const t=typeOf(v),assumptions=[],n=num(w.freq_n);let perWeek=null;
 if(w.freq_per==='seasonal')perWeek=n?n/52:null;
 else if(n&&w.freq_per==='day')perWeek=n*(personalLane(t,w)?7:5);
 else if(n&&w.freq_per==='week')perWeek=n;
 else if(n&&w.freq_per==='month')perWeek=n*12/52;
 else if(n&&(w.freq_per==='project'||w.freq_per==='bid')){const pm=num(w.per_month);if(pm)perWeek=n*pm*12/52;else assumptions.push([workflowRef(w.id,'per_month'),MEASURE]);}
 if(perWeek===null&&!assumptions.length)assumptions.push([workflowRef(w.id,'freq_n'),MEASURE]);
 const min=MIN_BY_ID.get(w.minutes);if(!min)assumptions.push([workflowRef(w.id,'minutes'),MEASURE]);
 if(perWeek===null||!min)return {hours:0,assumptions,measure:true};
 return {hours:Math.round(perWeek*min/60*(REWORK[w.redo]||1)*100)/100,assumptions,measure:false};
}
/** The business share of a card's hours: all of a work card, none of a personal one, biz_share% of a shared one (blank or
 * "not sure" is 0: no dollars from a default). */
export function businessShare(t,w){if(personalLane(t,w))return 0;if(w?.lane==='shared'){const p=num(w.biz_share);return p?Math.min(p,100)/100:0;}return 1;}
/** The security level the plan uses: the buyer's pick, or Balanced (labelled) for "Not sure" or blank. */
export function securityLevel(v={}){return ['strict','balanced','convenience'].includes(v.security_level)?{level:v.security_level,source:'given'}:{level:'balanced',source:v.security_level===NOT_SURE?'not sure: planned as Balanced':'default: Balanced'};}
export function hourlyRate(v){
 const t=typeOf(v);if(t==='individual')return null;
 const exact=num(v.c13_exact);if(exact)return {usd:exact,source:'given',label:'Your exact figure',ref:'c13_exact'};
 const band=HOURLY_BANDS.find(b=>b.id===v.c13);
 if(band)return {usd:band.mid,source:'given',label:`Your band ${band.label} (midpoint)`,ref:'c13'};
 const m=ROLE_MEDIANS[MEDIAN_FOR[t]||'all'];return {usd:m.usd,source:'median',label:m.label,ref:'c13'};
}
/** Ranked list: the buyer's own order if they moved rows, else weekly hours; the star is always in the top 15. */
export function rankWorkflows(v={}){
 const wfs=Array.isArray(v.wf)?v.wf:[];const scored=wfs.map(w=>({w,...workflowHours(v,w)}));
 let list;
 if(Array.isArray(v.order)&&v.order.length){const pos=new Map(v.order.map((id,i)=>[id,i]));list=[...scored].sort((a,b)=>(pos.has(a.w.id)?pos.get(a.w.id):1e6+(-a.hours))-(pos.has(b.w.id)?pos.get(b.w.id):1e6+(-b.hours)));}
 else list=[...scored].sort((a,b)=>b.hours-a.hours);
 if(v.star){const i=list.findIndex(x=>x.w.id===v.star);if(i>=FULL_PLANS){const [s]=list.splice(i,1);list.splice(FULL_PLANS-1,0,s);}}
 const moved=Array.isArray(v.order)&&v.order.length>0;
 return list.map((x,i)=>({id:x.w.id,name:x.w.name||'',rank:i+1,hours:x.hours,plan:i<FULL_PLANS?'full':'ranked',starred:v.star===x.w.id,assumptions:x.assumptions,measure:x.measure,reason:v.star===x.w.id?'starred: most want gone':moved?'your order':x.measure?MEASURE:`${x.hours} h/week`}));
}
// The hours a week the buyer's answers give (free run of 18 Dec 2026: "About 0 hours a week" when every minutes answer
// was "Not sure", so the writer wrote that the answers gave "not enough figures to price that time" beside an exact $48
// an hour). A workflow whose minutes are not known is said to be estimated by the plan and measured in week 1, never 0.
export function hoursLine(tot,v={}){
 const n=tot.workflows??(v.wf||[]).length,unknown=tot.to_measure;
 if(!unknown)return `About ${tot.hours_week} hours a week across the listed workflows`;
 if(unknown>=n)return `Hours a week not known yet: they were not sure how long the tasks take, so the plan estimates the hours for each workflow and measures them in its first weeks`;
 return `About ${tot.hours_week} hours a week across the workflows whose minutes they gave, plus ${unknown} workflow${unknown===1?'':'s'} whose minutes they were not sure of, which the plan estimates and then measures in its first weeks`;
}
export function totals(v={}){
 const t=typeOf(v),rate=hourlyRate(v),ranked=rankWorkflows(v);let hours=0,bizHours=0;
 for(const r of ranked){const w=v.wf.find(x=>x.id===r.id);hours+=r.hours;bizHours+=r.hours*businessShare(t,w);}
 const weekly=rate?Math.round(bizHours*rate.usd):null;
 return {hours_week:Math.round(hours*10)/10,business_hours_week:Math.round(bizHours*10)/10,to_measure:ranked.filter(r=>r.measure).length,workflows:ranked.length,value_week_usd:weekly,value_year_usd:weekly===null?null:weekly*52,annualised:ANNUALISED.includes(t),rate};
}
/** Every "Not sure" answer, by field ref. */
export function notSureList(v={}){
 const out=[];for(const [k,x] of Object.entries(v))if(x===NOT_SURE)out.push(k);
 for(const w of (v.wf||[]))for(const [k,x] of Object.entries(w))if(x===NOT_SURE)out.push(workflowRef(w.id,k));
 return out;
}
/** Decision 19: if the top 5 carry more than 40% Not sure on their required fields, review asks once. */
export function topFiveNotSureShare(v={}){
 const t=typeOf(v),top=rankWorkflows(v).slice(0,5);let req=0,ns=0;
 for(const r of top){const w=v.wf.find(x=>x.id===r.id);for(const f of wfFieldsFor(t,w,v))if(isReq(f,t,w)){req++;if(w[f.id]===NOT_SURE)ns++;}}
 return req?ns/req:0;
}
export function detailScore(v,w){const t=typeOf(v),opt=wfFieldsFor(t,w,v).filter(f=>!isReq(f,t,w));const n=opt.filter(f=>answered(f,w[f.id])).length;return {filled:n,of:opt.length};}

// ---- founder cockpit ---------------------------------------------------------------------------------------
export const CONTRADICTIONS=Object.freeze({
 zero_budget_hire:'A $0 budget, but “we’d hire outside help” to set it up.',
 setup_hours_low:'1-2 setup hours a week against 15 or more workflows.',
 tech_no_platform:'A technology buyer with no approved model platform.',
 champion_tool_blocked:'The champion’s first workflow runs on a tool marked not allowed.',
 regime_unprotected:'A regulated regime whose matching information is marked fine (or left open) for AI.',
 safety_no_cover:'A safety-critical trade with nobody (or not sure) answering after hours.',
 codes_relaxed:'Door, lockbox, gate or alarm codes marked approved or fine for AI. No card relaxes: the pinned line (a person sends codes) still prints.'
});
// Each regime points at the data-rule rows it protects (IF75: the six client-record regimes point at client_files;
// legal privilege keeps client_contracts too).
export const REGIME_BOX=Object.freeze({hipaa:['health'],pci:['card_bank'],ferpa_coppa:['children'],legal_privilege:['client_contracts','client_files'],export_control:['customer_drawings'],employment:['employee_files'],tax_practice:['client_files'],sec_adviser:['client_files'],state_adviser:['client_files'],broker_dealer:['client_files'],insurance:['client_files']});
const guarded=(v,cat)=>isObj(v.c7a)&&(v.c7a[cat]==='never'||v.c7a[cat]==='approved');
/** Code-flagged contradictions for the founder: [{code,message,refs}]. */
export function contradictions(v={}){
 const t=typeOf(v),out=[],add=(code,refs)=>out.push({code,message:CONTRADICTIONS[code],refs});
 if(v.c11==='hire'&&(v.c14==='zero'||v.c15==='zero'))add('zero_budget_hire',['c11',v.c14==='zero'?'c14':'c15']);
 if(v.c12==='1_2'&&(v.wf||[]).length>=FULL_PLANS)add('setup_hours_low',['c12','wf']);
 if(t==='technology'&&!(Array.isArray(v.t2)&&v.t2.some(r=>r.platform&&r.platform.trim())))add('tech_no_platform',['t2']);
 if(t==='champion'){const first=rankWorkflows(v)[0];const w=first&&v.wf.find(x=>x.id===first.id);if(w&&w.ch_allowed==='no')add('champion_tool_blocked',[workflowRef(w.id,'ch_allowed')]);}
 if(Array.isArray(v.c7b)&&v.c7a!==NOT_SURE&&v.c7b.some(r=>REGIME_BOX[r]&&!REGIME_BOX[r].every(c=>guarded(v,c))))add('regime_unprotected',['c7b','c7a']);
 if(isObj(v.c7a)&&['approved','fine'].includes(v.c7a.access_codes))add('codes_relaxed',['c7a']);
 if(safetyCritical(v)&&(v.after_hours==='nobody'||v.after_hours===NOT_SURE||v.after_hours===undefined))add('safety_no_cover',['c1b','after_hours']);
 return out;
}
/** The three-choice data rule as lists: {never:[labels], approved:[labels], fine:[labels], open:[labels]}. */
export function dataRule(v={}){
 const out={never:[],approved:[],fine:[],open:[]};if(v.c7a===NOT_SURE){for(const c of dataCatsFor(typeOf(v)))(c.id in ALWAYS_PREFILLED?out[ALWAYS_PREFILLED[c.id]]:out.open).push(c.label);return out;}
 // IF54, counsel: door, lockbox, gate and alarm codes are always Never in the plan, whatever the buyer picked; a relaxed
 // answer only raises the founder flag (codes_relaxed) and never relaxes a card.
 for(const c of dataCatsFor(typeOf(v))){const x=c.id in ALWAYS_PREFILLED?ALWAYS_PREFILLED[c.id]:isObj(v.c7a)?v.c7a[c.id]:undefined;(out[x]&&x!=='open'?out[x]:out.open).push(c.label);}
 return out;
}
export function intakeVersion(answers={}){return answers&&answers.intake_version===INTAKE_VERSION&&isObj(answers.v2)?2:1;}
/** Each "Not sure" ref as a plain question name: "Hours a week saved", or "Invoicing: How often it runs", never a field id. */
export function notSureLabels(v={}){
 const t=typeOf(v);
 return notSureList(v).map(ref=>{
  const m=/^wf\.([^.]+)\.(.+)$/.exec(ref);
  if(m){const w=(v.wf||[]).find(x=>String(x.id)===m[1]),f=WF_BY_ID.get(m[2]);return `${w?.name||'A workflow'}: ${f?fieldLabel(f,t,v):m[2].replaceAll('_',' ')}`;}
  const f=ALL_FIELDS.get(ref);return f?fieldLabel(f,t,v):ref.replaceAll('_',' ');
 });
}
/** The figures the writer and the money section use are the top-level finance_* keys of the stored answers. When the buyer's
 *  typed totals are there they win over the per-workflow minutes (20 Dec 2026: the card said 0 h while the Blueprint said 95 h). */
export function typedFigures(answers={}){
 const total=Number(answers?.finance_total_hours_week),elig=Number(answers?.finance_eligible_hours_week),rate=Number(answers?.finance_hourly_value_usd);
 if(!(Number.isFinite(total)&&total>0))return null;
 return {total,elig:Number.isFinite(elig)&&elig>=0?elig:total,rate:Number.isFinite(rate)&&rate>0?rate:null,note:String(answers.finance_hourly_note||'')};
}
/** The read-only summary card on every draft. */
export function intakeSummary(answers={}){
 if(intakeVersion(answers)===1)return {version:1,buyer:answers?.buyer_family||null,note:'v1 intake (free-text answers, before 11 Dec 2026). The raw answers are in the evidence drawer.'};
 const raw=answers.v2,v=raw,t=typeOf(v),tot0=totals(v),typed=typedFigures(answers),ranked=rankWorkflows(v),label=id=>goalOptions(t).find(g=>g.id===id)?.label||id;
 const tot=typed?{...tot0,hours_week:typed.total,business_hours_week:typed.elig,to_measure:0,rate:typed.rate?{usd:typed.rate,source:'typed',label:typed.note}:tot0.rate,value_week_usd:typed.rate?Math.round(typed.elig*typed.rate):tot0.value_week_usd,value_year_usd:typed.rate?Math.round(typed.elig*typed.rate)*52:tot0.value_year_usd}:tot0;
 const pick=(f,id)=>id===NOT_SURE?'Not sure':optionsFor(ALL_FIELDS.get(f),t).find(x=>x.id===id)?.label||null;
 return {version:2,type:t,type_label:BUYER_TYPES.find(b=>b.id===t).label,alias:v.c2||'',country:[v.c3_country,regionWords(v.c3_region)].filter(Boolean).join(', '),
  goals:(Array.isArray(v.c4_goals)?v.c4_goals:[]).slice(0,3).map(label),goal_line:v.c4_line||'',
  time_back:v.time_back===NOT_SURE?['Not sure']:(Array.isArray(v.time_back)?v.time_back:[]).map(id=>pick('time_back',id)||id),time_back_line:v.time_back_line||'',
  figures_from:typed?'typed':'workflows',hours_week:tot.hours_week,value_week_usd:tot.value_week_usd,value_year_usd:tot.annualised?tot.value_year_usd:null,hourly:tot.rate?{usd:tot.rate.usd,source:tot.rate.source,label:tot.rate.label}:null,
  budget:{monthly:num(v.c14_exact)?`$${money(num(v.c14_exact))} a month (exact)`:pick('c14',v.c14),once:num(v.c15_exact)?`$${money(num(v.c15_exact))} (exact)`:pick('c15',v.c15)},setup:{who:pick('c11',v.c11),hours:pick('c12',v.c12)},
  workflow_count:ranked.length,top:ranked.slice(0,FULL_PLANS).map(r=>({rank:r.rank,name:r.name,hours:r.hours,reason:r.reason,starred:r.starred,ref:workflowRef(r.id,'name')})),
  industry:t==='multi_venture'?industriesOf(v).map(i=>INDUSTRY_BY_ID.get(i).label).join(', ')||null:v.c1b?[pick('c1b',v.c1b),v.c1b_sub?pick('c1b_sub',v.c1b_sub):null,v.c1b_line||null].filter(Boolean).join(' · '):null,
  safety_critical:safetyCritical(v),after_hours:v.after_hours===undefined?null:pick('after_hours',v.after_hours),
  data:dataRule(v),approvals:approvalsOf(v).map(id=>pick('c5',id)||id),to_measure:tot.to_measure,
  unit_values:unitRows(v),
  dashboard:{home:homePick(v),how:v.daily_how===undefined?'not given':many(ALL_FIELDS.get('daily_how'),t,v.daily_how),look:v.dash_look===undefined?null:pick('dash_look',v.dash_look),like:v.dash_like||null,reach:v.reach_ai===undefined?'not given':many(ALL_FIELDS.get('reach_ai'),t,v.reach_ai)},
  starred:ranked.find(r=>r.starred)?.name||null,security:securityLevel(v),modules:{agents:pick('agents_pref',v.agents_pref),ads:v.ads_run===undefined?null:pick('ads_run',v.ads_run),website:t==='multi_venture'?(Array.isArray(v.site_by_venture)?v.site_by_venture.map(r=>`${r.venture}: ${r.has||'?'}`).join(', '):null):v.site_has===undefined?null:pick('site_has',v.site_has)},not_sure:notSureList(raw),not_sure_labels:notSureLabels(raw),contradictions:contradictions(raw),ack:answers.ack_record||null,
  notes:Object.fromEntries([['core_notes',v.core_notes],['pack_notes',v.pack_notes],['final_notes',v.final_notes]].filter(([,x])=>x)),
  extra_asks:Array.isArray(v.extra_asks)?v.extra_asks.map(r=>r.item).filter(Boolean):[],
  workflow_notes:(v.wf||[]).filter(w=>w.notes).map(w=>({ref:workflowRef(w.id,'notes'),name:w.name||'',notes:w.notes}))};
}

// ---- v1 bridge ---------------------------------------------------------------------------------------------
const LEGACY_TYPE={individual:'individual',solo:'solo',multi_venture:'multi_venture',combined:'combined',owner:'owner',division:'division',functional:'functional',ai_leader:'ai_leader',technology:'technology',pe:'pe',champion:'champion',unknown:'unknown'};
let seq=0;export function newWorkflowId(){seq=(seq+1)%1e6;return 'w'+Date.now().toString(36).slice(-6)+seq.toString(36);}
/** Loads a saved v1 (free-text) intake into the v2 form without losing a word: the role, one card per workflow line,
 * goals into the goal line, everything else into the closing note. */
export function fromLegacy(answers={}){
 const v={};if(LEGACY_TYPE[answers.buyer_family])v.c1=LEGACY_TYPE[answers.buyer_family];
 const lines=typeof answers.workflows==='string'?answers.workflows.split(/\n+/).map(s=>s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/,'').trim()).filter(Boolean):[];
 v.wf=lines.slice(0,MAX_WORKFLOWS).map((name,i)=>({id:'wl'+(i+1).toString(36),name:name.slice(0,120),...(name.length>120?{notes:name.slice(0,2000)}:{})}));
 if(typeof answers.goals==='string'&&answers.goals.trim())v.c4_line=answers.goals.trim().slice(0,300);
 const rest=Object.entries(answers).filter(([k,x])=>typeof x==='string'&&x.trim()&&!['workflows','goals','buyer_family','automation_scope'].includes(k)).map(([k,x])=>`${k}: ${x.trim()}`).join('\n');
 if(rest)v.final_notes=('Earlier answers:\n'+rest).slice(0,2000);
 return v;
}
const lbl=(f,t,id)=>id===NOT_SURE?'not sure':optionsFor(f,t).find(x=>x.id===id)?.label||id;
const many=(f,t,ids)=>ids===NOT_SURE?'not sure':(Array.isArray(ids)?ids:[]).map(i=>lbl(f,t,i)).join(', ')||'none';
// The money section's inputs (the v1 finance_* answers), from the intake's own arithmetic: total and business hours a week
// (totals, when every workflow has its minutes), the hourly value (the buyer's band midpoint, or the labelled national median for "Not sure"), and each budget
// band's top as the ceiling the plan's own costs are checked against. A band with no top ("$1,000+", "pays back within 3
// months", "Not sure", unanswered) sets no ceiling, so no budget figure is ever quoted that the buyer did not pick. The v2
// intake does not ask for spending it could remove: 0 here, and the money section prints that line only when it is above 0.
const bandTop=(f,t,id)=>{if(id==='zero')return 0;const lab=(f.opts(t)||[]).find(x=>(x.id??x[0])===id);const s=lab&&(lab.label??lab[1]);
 if(!s||/\+$|pays back/i.test(s))return null;const nums=[...s.matchAll(/\$?([\d,]+)/g)].map(m=>Number(m[1].replace(/,/g,'')));return nums.length?Math.max(...nums):null;};
const dec=n=>String(Math.round(n*100)/100);
export function moneyInputs(v={}){
 const t=typeOf(v),tot=totals(v),out={};
 const personal=Math.max(0,tot.hours_week-tot.business_hours_week);
 // A workflow whose minutes are "Not sure" has no hours yet (the plan measures it in its first weeks), so the intake's total is then only a
 // floor: no total is set (no cap on the plan, as before) and the money section uses the plan's own hours, said as such.
 const known=tot.to_measure===0;
 if(known&&(t==='individual'||t==='combined')){out.personal_total_hours_week=dec(t==='individual'?tot.hours_week:personal);out.personal_eligible_hours_week=out.personal_total_hours_week;}
 // The marker that these figures came from the v2 intake, so the money section words them as bands and plan estimates and
 // never asks the buyer to "enter" a figure the v2 intake does not ask for.
 out.finance_v2='yes';
 if(t==='individual'||!tot.rate)return out;
 if(known){out.finance_total_hours_week=dec(tot.hours_week);out.finance_eligible_hours_week=dec(tot.business_hours_week);}else out.finance_hours_from_plan='yes';
 out.finance_hourly_value_usd=dec(tot.rate.usd);if(tot.rate.source==='median')out.finance_hourly_note=tot.rate.label;
 out.finance_avoidable_cash_month_usd='0';
 // An exact figure the buyer gave beats the band's top (one money source: the Blueprint, the money section and the kit
 // all read these keys); finance_budget_exact says which, so the wording says "the figure you gave", never "the band".
 const eo=num(v.c15_exact),em=num(v.c14_exact);
 const once=eo||bandTop(ALL_FIELDS.get('c15'),t,v.c15),monthly=em||bandTop(ALL_FIELDS.get('c14'),t,v.c14);
 if(once!==null)out.finance_setup_usd=dec(once);
 if(monthly!==null)out.finance_recurring_usd=dec(monthly);
 const ex=[eo&&'setup',em&&'monthly'].filter(Boolean);if(ex.length)out.finance_budget_exact=ex.length===2?'both':ex[0];
 return out;
}
// Who does a workflow, as the buyer gave it: their own words, else the role they picked. A "not_sure" stays as it is here,
// because the Blueprint quotes this text back as intake evidence; the handoff says it in words (assessment-llm-handoff.mjs).
const whoDoes=(w,t)=>{
 const who=w.who||(w.who_role&&w.who_role!=='other'&&w.who_role!==NOT_SURE?lbl(WF_BY_ID.get('who_role'),t,w.who_role):'');
 return who?`, done by ${who}`:'';
};
/** The v1 answer keys the current engine reads, written from the v2 intake. */
// A region left as "not sure" is said in words: the buyer's files quoted "United States not_sure" (hand read, 27 Dec 2026).
const regionWords=(r,lead='')=>!r?'':r==='not_sure'?lead+'(region not sure)':lead+r;
export function legacyProjection(raw={}){
 const v=raw,t=typeOf(v),F_=id=>ALL_FIELDS.get(id),g=id=>g0(id)+(Array.isArray(v.suggested)&&v.suggested.includes(id)?' (suggested by our AI, not confirmed by them)':''),g0=id=>v[id]===undefined||v[id]===''?'not given':typeof v[id]==='string'&&!F_(id).opts?v[id]:F_(id).kind==='multi'?many(F_(id),t,v[id]):F_(id).kind==='rows'?(v[id]===NOT_SURE?'not sure':v[id].map(r=>Object.values(r).join(' / ')).join('; ')):F_(id).kind==='tri'?(v[id]===NOT_SURE?'not sure':Object.entries(dataRule(v)).filter(([,l])=>l.length).map(([k,l])=>`${k}: ${l.join(', ')}`).join('; ')):F_(id).kind==='tags'||F_(id).kind==='order'?(v[id]===NOT_SURE?'not sure':v[id].join(', ')):lbl(F_(id),t,v[id]);
 const pack=[...(PACKS[t]||[]),...INDUSTRY_FIELDS.filter(f=>shown(f,v)&&v[f.id]!==undefined)].map(f=>`${f.label}: ${g(f.id)}`).join('. ');
 const shownCore=ids=>ids.map(id=>F_(id)).filter(f=>visibleFor(f,t)&&shown(f,v)&&v[f.id]!==undefined).map(f=>`${fieldLabel(f,t)}: ${g(f.id)}`).join('. ');
 const basics=shownCore(['c1b','c1b_sub','c1b_line','inside_owns','reg_lead','t_cf','dash_who','ref_example','phone_cost','channels','billing','biz_customers','site_services','top_offer','money_mix','o3','after_hours','export_counts','lead_time','archive','c27','device','it_modes','i2_phone','i2_computer','i4','i5','i6_ai','i_access','mv_dash_domain','site_platform','site_features','site_plan_cost','site_renewal','dash_home','site_pages','dash_dns','domain_login','domain_email','dash_people','home_page']);
 const hp=homePick(v),homeLine=(hp&&hp.decided?` Dashboard home (we picked): ${lbl(F_(hp.field),t,hp.home)}. ${hp.reason}`:'')+(hp?.home==='move_site'&&sitePages(v).source==='default'?` Site pages: ${SITE_PAGES_DEFAULT} assumed (not given).`:'');
 const tot=totals(v),ranked=rankWorkflows(v);
 const wfText=ranked.map(r=>{const w=v.wf.find(x=>x.id===r.id);return `${r.rank}. ${w.name||'Workflow'} [${r.plan==='full'?'full plan':'ranked'}]: ${w.freq_per==='seasonal'?'a few times a year':w.freq_per===NOT_SURE||w.freq_n===NOT_SURE||!w.freq_n?'frequency not sure':`${w.freq_n} ${lbl(WF_BY_ID.get('freq_per'),t,w.freq_per)}`} in total, ${w.minutes===NOT_SURE||!w.minutes?'minutes not sure':lbl(WF_BY_ID.get('minutes'),t,w.minutes)+' minutes each'}, in ${w.tool||'?'}${whoDoes(w,t)}${w.people?` (${w.people} people)`:''}; starts with ${lbl(WF_BY_ID.get('starts'),t,w.starts)}, ends as ${lbl(WF_BY_ID.get('ends'),t,w.ends)}${w.per_month?`; ${w.per_month} projects or bids a month`:''}${w.venture?`; venture ${w.venture}`:''}${w.lane?`; ${w.lane==='shared'?`both sides (business share ${w.biz_share&&w.biz_share!==NOT_SURE?w.biz_share+'%':'not given: no dollars'})`:w.lane+' side'}`:''}${w.win?`; would win: ${lbl(WF_BY_ID.get('win'),t,w.win)}`:''}${w.otherwise?`; otherwise needs: ${lbl(WF_BY_ID.get('otherwise'),t,w.otherwise)}`:''}${w.other_team?`; needs another team: ${w.other_team}`:''}${w.peak_weeks||w.peak_runs?`; peaks ${w.peak_runs?w.peak_runs+' a week':''} ${w.peak_weeks||''}`.trimEnd():''}${w.good?`; good result: ${w.good}`:''}${w.example?`; example: ${w.example}`:''}${w.notes?`; notes: ${w.notes}`:''}. ${r.measure?'Hours: '+MEASURE:(w.minutes==='120plus'?'At least ':'About ')+r.hours+' h/week'}.`;}).join('\n');
 const scope=TYPE_SCOPE[t];
 const out={intake_version:2,buyer_family:t,automation_scope:scope,tracks:t==='individual'?['personal']:t==='combined'?['business','personal']:['business'],
  profile:`${BUYER_TYPES.find(b=>b.id===t).label}, plan name ${g('c2')}, ${g('c3_country')}${regionWords(v.c3_region,' ')}.${basics?' '+basics+'.':''}${safetyCritical(v)?' Safety-critical trade.':''}${homeLine} ${pack}`,
  goals:`${many(F_('c4_goals'),t,v.c4_goals)}${v.c4_line?'. In their words: '+v.c4_line:''}${v.time_back!==undefined||v.time_back_line?TIME_BACK_CLAUSE:''}${v.time_back!==undefined?many(F_('time_back'),t,v.time_back):''}${v.time_back_line?' ('+v.time_back_line+')':''}`,
  tools:`AI: ${g('c8')}. Suite: ${g('c9')}. Daily software: ${g('c10')}. Considering: ${g('c19')}. Wants ${g('agents_pref')}; agents to keep: ${g('agents_keep')}. Daily view: ${g('daily_view')}${v.daily_view_line?' ('+v.daily_view_line+')':''}, looks today in ${g('daily_where')}, wants ${g('daily_how')}; look: ${g('dash_look')}${v.dash_like?' (likes '+v.dash_like+')':''}${v.dash_look==='brand'&&v.site_url?'; brand from '+v.site_url:''}. Reaches the AI by: ${g('reach_ai')}.${t==='individual'?'':` Paid ads: ${g('ads_run')}${adsOn(v)?` (${g('ads_platforms')}; spend ${g('ads_spend_band')}; result ${g('ads_result')}; margin ${g('ads_margin')}; sensitive ${g('ads_sensitive')}; computer ${g('ads_computer')})`:''}. Website: ${t==='multi_venture'?g('site_by_venture'):g('site_has')}${siteOn(v)?` (${g('site_url')}; how it works today: ${g('site_works')}; visitors should ${g('site_action')}; services ${g('site_services')}; areas ${g('site_areas')}; built on ${g('site_platform')}; competitors ${g('site_competitors')}; publishes ${g('content_publish')} ${v.content_cadence||''}; publisher ${g('site_publisher')}; may read public pages: ${v.site_read_consent===true?'yes':'no'})`:''}.`}`,
  data:(()=>{const d=dataRule(v);return `Never into AI: ${d.never.join(', ')||'none'}. Only in approved tools under confidentiality terms: ${d.approved.join(', ')||'none'}. Fine: ${d.fine.join(', ')||'none'}.${d.open.length?' Not chosen: '+d.open.join(', ')+'.':''}${v.c7a_other?' Other: '+v.c7a_other+'.':''} Regulated by: ${g('c7b')}.`;})(),
  friction:wfText||'not given',workflows:wfText||'not given',
  skills:`Setup by ${g('c11')}; kept running by ${g('c11b')}${v.c11b_role?' ('+v.c11b_role+')':''}; ${g('c12')} hours a week for 5 weeks. Tried before: ${g('c18')}.`,
  budget:`Monthly: ${num(v.c14_exact)?'US$'+money(num(v.c14_exact))+' (exact figure)':g('c14')}. One-time: ${num(v.c15_exact)?'US$'+money(num(v.c15_exact))+' (exact figure)':g('c15')}.${num(v.c13_exact)?' Exact hourly figure: US$'+money(num(v.c13_exact))+'.':''} Tools to cut: ${g('c21')}.`,
  security:`Security level: ${securityLevel(v).level}${securityLevel(v).source==='given'?'':' ('+securityLevel(v).source+')'}${v.security_notes?' ('+v.security_notes+')':''}. Needs a yes on: ${many(F_('c5'),t,approvalsOf(v))}${v.c5_spend_over?' (spending over $'+(Number.isFinite(Number(v.c5_spend_over))?money(v.c5_spend_over):v.c5_spend_over)+')':''}. AI may: ${g('c6')}.`,
  success:`${many(F_('c4_goals'),t,v.c4_goals)}. ${t==='ai_leader'?'Proof: '+g('a3')+'.':''}`.trim(),
  team:isTeamType(t)?`Roles: ${pack}`:'Works alone.',
  economics:`${unitRows(v).length?`Money figures they gave, each standing alone (never add them together): ${unitRows(v).map(r=>`$${r.usd} ${r.kind==='sales'?'in sales, before their costs,':'kept after direct costs (gross profit)'} from one more ${r.unit}${r.label?` (${r.label})`:''}`).join('; ')}. `:''}${hoursLine(tot,v)}${tot.rate?`; hourly value $${tot.rate.usd} (${tot.rate.source==='given'?'given':'labelled median: '+tot.rate.label})`:'; personal time, no dollar value'}.`,
  constraints:`Start: ${g('c16_start')}; off limits: ${g('c16_off')}; deadline ${g('c17_date')} set by ${g('c17_who')}. Voice: ${g('c20')}.`,
  ownership:`Kept running by ${g('c11b')}.`,
  scope_boundary:`The ${ranked.length} workflows listed; the top ${Math.min(FULL_PLANS,ranked.length)} get full plans.`,
  approval_boundary:`Needs a yes on: ${many(F_('c5'),t,approvalsOf(v))}.`,
  customer_notes:[v.core_notes,v.pack_notes,v.final_notes,Array.isArray(v.extra_asks)&&v.extra_asks.length?'Also wants AI to handle: '+v.extra_asks.map(r=>r.item).filter(Boolean).join('; '):''].filter(Boolean).join('\n\n')};
 for(const k of ['business','personal'])out[k]=k==='personal'?(t==='individual'||t==='combined'?`Parts of life: ${g(t==='individual'?'i1':'cb1_personal')}.`:undefined):(t!=='individual'?`${pack}`:undefined);
 const scoped={personal:['personal_priorities','personal_permissions'],business:['business_scope','business_authority'],department:['department_scope','corporate_approvals'],division:['division_scope','corporate_approvals'],initiative:['initiative_scope','corporate_approvals'],portfolio_company:['portfolio_scope','corporate_approvals'],multi_venture:['venture_inventory','venture_1','venture_2','venture_isolation'],combined:['personal_priorities','venture_inventory','venture_1','venture_isolation','personal_permissions']}[scope]||[];
 for(const k of scoped)out[k]=k.includes('approval')||k.includes('authority')||k.includes('permissions')?`Needs a yes on: ${g('c5')}. ${pack}`:k==='venture_isolation'?`Keep separate: ${g(t==='combined'?'cb2':'mv4_separate')}.`:k==='venture_2'?`${g('mv1')}`:`${pack}`;
 Object.assign(out,moneyInputs(v));
 for(const k of Object.keys(out))if(out[k]===undefined||out[k]==='')delete out[k];
 return out;
}
// The combined buyer's personal kit (PD87, PD88): only what an individual buyer would have been asked, with the personal
// side's own answers in the individual's places. Business-only fields (industry, billing, site, packs, budget bands set
// for the business, the business notes) never reach it, and only personal-lane workflows and bills carry over.
// Typed lines that describe the work side (goals in their words, daily software, what they tried) stay out too.
const PERSONAL_DROP=new Set(['c14','c15','core_notes','pack_notes','final_notes','extra_asks','c4_line','c10','c18','agent_for','agent_when','agent_choice']);
export function personalProjection(v={}){
 if(typeOf(v)!=='combined')return v;
 const asked=new Set([...CORE,...MONEY].filter(f=>visibleFor(f,'individual')&&!PERSONAL_DROP.has(f.id)).map(f=>f.id));
 const p={};
 for(const [k,x] of Object.entries(v))if(asked.has(k))p[k]=x;
 p.c1='individual';
 // A pick or multi keeps only the choices an individual is offered (no "Reply to customers faster", no customer messages).
 for(const k of Object.keys(p)){const f=ALL_FIELDS.get(k);if(!f?.opts||!['pick','multi'].includes(f.kind))continue;
  const ok=new Set(f.opts('individual',p).map(x=>x.id??x[0]));
  if(f.kind==='multi'&&Array.isArray(p[k]))p[k]=p[k].filter(x=>ok.has(x)||x===NOT_SURE);else if(f.kind==='pick'&&!ok.has(p[k])&&p[k]!==NOT_SURE)delete p[k];}
 if(v.cb1_personal!==undefined)p.i1=v.cb1_personal;
 if(v.cb4)p.i3=v.cb4;
 if(v.c11_personal!==undefined)p.c11=v.c11_personal;else delete p.c11;
 if(v.daily_view_personal!==undefined)p.daily_view=v.daily_view_personal;else delete p.daily_view;
 delete p.daily_view_line;
 // The personal side's "how would you like to see it" was asked and then dropped until 20 Dec 2026 (question audit).
 if(v.daily_how_personal!==undefined)p.daily_how=v.daily_how_personal;else delete p.daily_how;
 p.wf=(Array.isArray(v.wf)?v.wf:[]).filter(w=>w?.lane==='personal');
 const ids=new Set(p.wf.map(w=>w.id));
 if(Array.isArray(v.c21))p.c21=v.c21.filter(r=>r?.lane==='personal');
 if(ids.has(v.star))p.star=v.star;
 if(Array.isArray(v.order))p.order=v.order.filter(id=>ids.has(id));
 for(const k of ['ack','health_consent'])if(v[k]!==undefined)p[k]=v[k];
 return p;
}
