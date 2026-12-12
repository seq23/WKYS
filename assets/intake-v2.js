// SPRY AI Blueprint intake v2 (the expert panel's final intake, 11 Dec 2026, with the owner's two overrides of that day:
// every workflow gets the SAME card with one required minimum and everything else optional and open, and optional
// free-writing boxes on every card and at the end of every section; and no PII scanning: clear warnings put the
// burden on the buyer, matching the Blueprint agreement). One pure module shared by the page, the server and the
// founder cockpit: the field spec, validation, ranking, contradiction flags, the cockpit summary, and the bridge to
// and from v1 (free-text) intakes.
//
// Answers are stored as answers.v2 with answers.intake_version=2. Every field has a stable ID (c13, s2, wf.<id>.minutes)
// so a Blueprint number traces back to the answer it came from. "Not sure" (NOT_SURE) counts as answered everywhere and
// becomes a labelled assumption.
export const NOT_SURE='not_sure';
export const INTAKE_VERSION=2;
export const MAX_WORKFLOWS=200; // abuse bound only; the buyer is never capped in practice (top 15 get full plans)
export const FULL_PLANS=15;
export const NOTE_HINT='Tell us anything; we’ll turn it into a plan or tell you what we’d do instead.';
export const NOTE_REMINDER='No real customer names or details. Use nicknames and made-up examples.';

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
 ['margin','Better margin (EBITDA)',['pe','division','owner']],
 ['separation','Keep each side or venture cleanly separate',['multi_venture','combined']],
 ['family_time','More time for family and life',['individual','combined','solo','owner']],
 ['learn_ai','Learn to use AI well myself',['individual','solo','combined','champion','unknown']],
 ['repeatable','A playbook to repeat across companies or units',['pe','multi_venture','division']],
 ['adoption','The team actually uses it',['functional','ai_leader','champion','division','owner','technology']]
];
export const goalOptions=t=>o(...GOALS.filter(([, ,ts])=>!ts||ts.includes(t)).map(([id,label])=>[id,label]));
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

export const WF_FREQ_PER=o(['day','per day'],['week','per week'],['month','per month'],['seasonal','a few times a year / seasonal']);
export const WF_MINUTES=Object.freeze([['lt2','Under 2',1.5],['5','5',5],['15','15',15],['30','30',30],['60','60',60],['120plus','2h+',120]].map(([id,label,min])=>Object.freeze({id,label,min})));
export const WF_STARTS=o(['email','An email'],['form','A form'],['pdf','A PDF or scan'],['call','A phone call'],['paper','Paper'],['spreadsheet','A spreadsheet'],['app_record','A record in an app'],['calendar','A date on the calendar'],['other','Something else']);
export const WF_ENDS=o(['message','An email or message'],['document','A document'],['sheet_row','A spreadsheet row'],['app_record','A record in an app'],['payment','A payment'],['calendar','A calendar entry'],['other','Something else']);

// Field spec. kind: pick | multi | line | text | number | date | rows | tags | order | bool.
// req: true, false, or a function of the buyer type. types: only these buyer types see it (absent = everyone).
function F(id,label,kind,x={}){return Object.freeze({id,label,kind,req:false,why:'',...x});}
const notIndividual=t=>t!=='individual';
const BIZ=TYPE_IDS.filter(t=>t!=='individual'); // ads and website are business questions
export const FLAGS=Object.freeze({SITE_QUOTE:false}); // W10: off until the owner sets the service price
const siteOn=v=>v.site_has==='yes'||v.site_has==='want'||(Array.isArray(v.site_by_venture)&&v.site_by_venture.some(r=>r.has==='yes'||r.has==='want'));
const adsOn=v=>v.ads_run==='yes_me'||v.ads_run==='yes_team';
const hasAddress=v=>!!(v.site_url&&String(v.site_url).trim())||(Array.isArray(v.site_competitors)&&v.site_competitors.some(r=>r.url))||(Array.isArray(v.site_by_venture)&&v.site_by_venture.some(r=>r.url));
export const CORE=Object.freeze([
 F('c1','Which best describes you?','pick',{req:true,opts:()=>o(...BUYER_TYPES.map(b=>[b.id,b.label])),why:'It decides which questions you see and how the plan is written.'}),
 F('c2','The name to print on your plan (a nickname is fine)','line',{req:true,max:80,why:'It goes on the cover. A nickname works.'}),
 F('c3_country','Country','pick',{req:true,opts:()=>o(['US','United States'],['CA','Canada'],['GB','United Kingdom'],['IE','Ireland'],['AU','Australia'],['NZ','New Zealand'],['DE','Germany'],['FR','France'],['NL','Netherlands'],['IN','India'],['MX','Mexico'],['OTHER','Somewhere else']),why:'Holidays, currency and which privacy law applies.'}),
 F('c3_region','State or province','line',{req:false,max:60,why:'Some privacy and employment rules are set by state.'}),
 F('c4_goals','What should be different 90 days from now? Pick up to 3','multi',{req:true,max:3,opts:goalOptions,why:'Your plan is ranked against these.'}),
 F('c4_line','The same, in your own words','line',{max:300,why:'Your words, so the plan sounds like your situation.'}),
 F('c5','Nothing happens without your OK on','multi',{req:true,labelFor:t=>t==='champion'?'What your company requires a yes on':null,opts:()=>o(['customer_messages','Messages to customers'],['spending','Spending over an amount'],['prices','Prices, discounts, refunds'],['publishing','Publishing'],['deleting','Deleting'],['access','Account or access changes'],['sharing','Sharing files outside']),prefill:()=>['customer_messages','spending','prices','publishing','deleting','access','sharing'],why:'Every step that touches these keeps a person approving it.'}),
 F('c5_spend_over','Spending over (US$)','number',{why:'The amount above which a person must approve.'}),
 F('c6','How far should AI go?','pick',{req:true,opts:()=>o(['suggest','Suggest only'],['draft','Draft for me to send'],['act_small','Act on small, reversible things']),why:'It sets how far each workflow is automated.'}),
 // Owner, 11 Dec 2026: the old intake's security comfort question (v1 safety_comfort), restored as required. Balanced is
 // the default; "Not sure" is planned as Balanced, labelled (securityLevel).
 F('security_level','How strict should we be on security?','pick',{req:true,opts:()=>o(['strict','Strict / high-privacy'],['balanced','Balanced'],['convenience','Convenience-first']),hints:{strict:'A separate browser and accounts for AI, and the most approval steps.',balanced:'Practical guardrails without daily friction. The default.',convenience:'AI works in your everyday tools, but money, passwords, irreversible sends and deletes, and untrusted links always stay gated.'},prefill:()=>'balanced',why:'It sets how many guardrails and approval steps every workflow gets.'}),
 F('security_notes','Anything to turn up or tone down','line',{max:300}),
 F('c7a','Never goes into an AI tool','multi',{req:true,opts:()=>o(['card_bank','Card or bank numbers'],['id_numbers','ID numbers'],['passwords','Passwords'],['health','Health details'],['children','Children’s details'],['employee_files','Employee files'],['client_contracts','Client contracts and pricing'],['other','Other']),prefill:t=>['card_bank','id_numbers','passwords',...(['individual','combined'].includes(t)?['health','children']:[]),...(['owner','functional','division','pe'].includes(t)?['employee_files']:[]),...(['solo','owner','pe','champion','functional','technology','multi_venture'].includes(t)?['client_contracts']:[])],why:'The plan keeps these out of every AI step.'}),
 F('c7a_other','Other things that never go into AI','line',{max:200}),
 F('c7b','Your work is regulated by','multi',{req:true,opts:()=>o(['hipaa','Health (HIPAA)'],['sec_finra','Finance (SEC/FINRA)'],['legal_privilege','Legal privilege'],['pci','Card payments (PCI)'],['ferpa_coppa','Education or children (FERPA/COPPA)'],['government','Government'],['none','None']),why:'It changes which tools and steps are allowed.'}),
 F('c8','AI you already pay for or may use','multi',{req:true,opts:()=>o(['chatgpt_free','ChatGPT Free'],['chatgpt_plus','ChatGPT Plus'],['chatgpt_business','ChatGPT Business'],['chatgpt_enterprise','ChatGPT Enterprise'],['claude_pro','Claude Pro'],['claude_team','Claude Team'],['claude_enterprise','Claude Enterprise'],['gemini_workspace','Gemini in Workspace'],['copilot','Microsoft Copilot'],['none','None']),why:'The plan uses what you already have before anything new.'}),
 F('c9','Everyday suite','pick',{req:true,opts:()=>o(['google','Google Workspace'],['microsoft','Microsoft 365'],['apple','Apple'],['mixed','Mixed']),why:'Where your email, files and calendar live.'}),
 F('c10','Other software you use every day','rows',{req:true,cols:[['tool','Tool','line',60,true],['plan','Plan level (optional)','line',40,false]],why:'Each workflow’s plan starts from the tools you already pay for.'}),
 // Owner's additions and the revised design (blueprint-design-v2, 11 Dec 2026): the Blueprint switches modules on from these.
 F('agents_pref','Team of agents, simple workflows, or a mix?','pick',{req:true,opts:()=>o(['agents','A team of agents'],['workflows','Simple workflows'],['mix','A mix'],['you_decide','You decide']),prefill:()=>'you_decide',why:'It decides whether the plan builds agents, plain workflows, or both. “You decide” is fine.'}),
 F('agents_keep','Agents you already have and want to keep','rows',{cols:[['nick','Nickname','line',60,true],['does','What it does','line',120,false],['runs','Where it runs','line',80,false],['keep','Keep or change','pick',['must_keep','open_to_change'],false]],why:'The plan improves these instead of replacing them.'}),
 F('daily_view','What do you want to see every day?','multi',{req:true,opts:t=>t==='individual'?o(['today','Today’s calendar'],['bills_due','Bills due'],['family_todos','Family to-dos'],['reminders','Reminders']):o(['money','Money in and out'],['leads_sales','Leads and sales'],['open_jobs','Open jobs or tickets'],['replies_waiting','Customer replies waiting'],['workload','Team workload'],['ads','Ad spend and results'],['cash_bills','Cash and bills']),why:'“Not sure” is fine: we decide it for you.'}),
 F('daily_view_line','The same, in your own words','line',{max:300}),
 F('daily_where','Where do you look for that today?','pick',{opts:()=>o(['email','Email'],['texts','Texts'],['spreadsheet','A spreadsheet'],['dashboard','An app’s dashboard'],['nowhere','Nowhere'])}),
 F('daily_how','How would you like to see it?','pick',{opts:()=>o(['page','A page I open'],['morning','A morning email or message'],['either','Either'])}),
 F('site_has','Do you have a website?','pick',{req:true,types:BIZ.filter(t=>t!=='multi_venture'),opts:()=>o(['yes','Yes'],['want','No, I want one'],['no_need','No, don’t need one']),why:'If yes or wanted, the plan adds a website and search module.'}),
 F('site_by_venture','Website per venture','rows',{req:true,types:['multi_venture'],cols:[['venture','Venture','line',60,true],['has','Website','pick',['yes','want','no_need'],false],['url','Address','line',200,false]]}),
 F('site_url','Its address','line',{types:BIZ,showIf:v=>v.site_has==='yes',max:200}),
 F('site_action','What should a visitor do?','pick',{req:true,types:BIZ,showIf:siteOn,opts:()=>o(['call','Call'],['book','Book'],['buy','Buy'],['form','Fill a form'],['visit','Visit'],['other','Other'])}),
 F('site_services','Your main services or products (up to 10)','rows',{req:true,types:BIZ,showIf:siteOn,maxRows:10,cols:[['item','Service or product','line',120,true]]}),
 F('site_areas','Areas you serve (cities, regions, or “online, anywhere”)','line',{types:BIZ,showIf:siteOn,max:200}),
 F('site_platform','Your site is built on','pick',{types:BIZ,showIf:v=>v.site_has==='yes',opts:()=>o(['wordpress','WordPress'],['squarespace','Squarespace'],['wix','Wix'],['shopify','Shopify'],['webflow','Webflow'],['custom','Custom'],['dont_know','Don’t know'])}),
 F('site_competitors','Up to 3 competitors you lose work to (website addresses)','rows',{types:BIZ,showIf:siteOn,maxRows:3,cols:[['url','Website address','line',200,true]]}),
 F('content_publish','What you publish now and how often','multi',{types:BIZ,showIf:siteOn,opts:()=>o(['blog','Blog'],['newsletter','Newsletter'],['social','Social'],['video','Video'],['none','None'])}),
 F('content_cadence','How often','line',{types:BIZ,showIf:siteOn,max:80}),
 F('site_publisher','Who can publish on your site','pick',{types:BIZ,showIf:siteOn,opts:()=>o(['me','Me'],['staff','Staff'],['agency','An agency or freelancer'],['nobody','Nobody yet'])}),
 F('site_read_consent','You may read the public pages of my site and the competitor sites I listed','bool',{req:true,types:BIZ,showIf:v=>hasAddress(v),why:'Only public pages, only to write your plan.'}),
 // W10 stays hidden until the owner sets the service price (FLAGS.SITE_QUOTE).
 F('site_quote','Would you like a quote for us to build your search pages?','pick',{types:BIZ,flag:'SITE_QUOTE',showIf:siteOn,opts:()=>o(['yes','Yes'],['not_now','Not now'])}),
 F('ads_run','Do you run paid ads?','pick',{req:true,types:BIZ,opts:()=>o(['no','No'],['yes_me','Yes, I run them'],['yes_team','Yes, staff or an agency']),why:'If yes, the plan adds an ads module.'}),
 F('ads_platforms','Which platforms?','multi',{req:true,types:BIZ,showIf:adsOn,opts:()=>o(['google','Google'],['meta','Meta'],['linkedin','LinkedIn'],['tiktok','TikTok'],['microsoft','Microsoft'],['amazon','Amazon'],['other','Other'])}),
 F('ads_spend_band','Monthly ad spend','pick',{req:true,types:BIZ,showIf:adsOn,opts:()=>o(['a1','Under $1,000'],['a2','$1,000-5,000'],['a3','$5,000-20,000'],['a4','$20,000-100,000'],['a5','$100,000+'])}),
 F('ads_result','What counts as a result?','pick',{req:true,types:BIZ,showIf:adsOn,opts:()=>o(['call','A call'],['lead_form','A lead form'],['booking','A booking'],['sale','A sale'],['other','Other'])}),
 F('ads_margin','Rough gross margin','pick',{types:BIZ,showIf:adsOn,opts:()=>o(['m20','Under 20%'],['m40','20-40%'],['m60','40-60%'],['m60plus','Over 60%'])}),
 F('ads_sensitive','Do your ads fall in a sensitive category?','multi',{types:BIZ,showIf:adsOn,opts:()=>o(['health','Health'],['finance','Finance or credit'],['housing','Housing'],['employment','Employment'],['legal','Legal'],['alcohol_cannabis','Alcohol or cannabis'],['politics','Politics'],['none','None'])}),
 F('ads_computer','Which computer would you run the ads check on?','pick',{types:BIZ,showIf:adsOn,opts:()=>o(['mac_apple','Mac with Apple chip'],['mac_other','Other Mac'],['windows','Windows'])}),
 F('c11','Who will set this up?','pick',{req:true,opts:setupOptions,why:'The steps are written for that person’s skills.'}),
 F('c11b','Who keeps it running after?','pick',{opts:()=>o(['same','The same person'],['other','Someone else']),why:'So the hand-off is written for the right person.'}),
 F('c11b_role','Their role','line',{max:80}),
 F('c12','Hours a week for the first 30 days','pick',{req:true,labelFor:t=>['technology','ai_leader','division'].includes(t)?'Team hours a week for the first 30 days':null,opts:()=>o(['1_2','1-2'],['3_5','3-5'],['6_10','6-10'],['10_plus','10+']),why:'The first 30 days are paced to fit this.'}),
 F('c13','Average hourly cost of the people doing this work','pick',{req:notIndividual,types:TYPE_IDS.filter(notIndividual),labelFor:t=>t==='solo'?'Your hourly rate (or what an hour of your time is worth)':t==='owner'?'Average hourly cost of the staff doing this work (pay plus about 30%)':t==='combined'?'Business side only: average hourly cost of whoever does the work':t==='pe'?'At the company: average hourly cost of the people doing this work':null,opts:()=>o(...HOURLY_BANDS.map(b=>[b.id,b.label])),why:'It turns hours saved into a dollar value. “Not sure” uses the labelled national median for the role.'}),
 F('c14','New monthly spend you’d be comfortable with','pick',{req:notIndividual,opts:monthlyOptions,why:'Every tool the plan suggests fits inside this.'}),
 F('c15','One-time budget','pick',{opts:onceOptions,why:'For setup help or a one-off build.'}),
 F('c16_start','Start week','date',{why:'Blank means the Monday after delivery, labelled in the plan.'}),
 F('c16_off','Weeks that are off limits','line',{max:200,why:'Holidays, busy seasons or launches to plan around.'}),
 F('c17_date','Any deadline you’re working to?','date'),
 F('c17_who','Who set the deadline (role)','line',{max:80}),
 F('c18','Tried before and didn’t work?','line',{max:300,why:'So the plan doesn’t repeat it.'}),
 F('c19','Tools you’re considering or have been pitched','line',{max:300,why:'The plan says plainly whether each one fits.'}),
 F('c20','How you sound to customers','pick',{types:TYPE_IDS.filter(notIndividual),opts:()=>o(['formal','Formal'],['warm','Warm'],['direct','Straight to the point']),why:'Drafted messages match your voice.'}),
 F('c21','Tools you pay for now that you’d like to cut','rows',{cols:[['tool','Tool','line',60,true],['usd','$/month','number',12,false]],why:'Savings the plan can count.'}),
 // Owner, 11 Dec 2026: anything else, work or personal; each row can become a workflow card, or stay a one-line ask.
 F('extra_asks','Anything else you’d like AI to handle for you, work or personal? List as many as you like','rows',{maxRows:200,cols:[['item','What','line',200,true]],why:'One per row. Turn any into a workflow card, or leave it as a line: we read every one.'}),
 F('core_notes','Anything else about you or your goals?','text',{max:2000,note:true,why:NOTE_REMINDER})
]);
// The closing box before the review screen (the panel's C22 "What else should we know?").
export const FINAL_NOTES=F('final_notes','Anything else we should know?','text',{max:2000,note:true,why:NOTE_REMINDER});

const P=(type,list)=>list.map(f=>Object.freeze({...f,types:[type]}));
export const PACKS=Object.freeze({
 solo:P('solo',[
  F('s1','What you sell and to whom (one line, no client names)','line',{req:true,max:200,why:'The plan is written for your kind of client.'}),
  F('s2','Active clients in a typical month','pick',{req:true,opts:()=>o(['1_5','1-5'],['6_15','6-15'],['16_30','16-30'],['30_plus','30+']),why:'Client count sets how much each workflow repeats.'}),
  F('s3','Crunch times','line',{max:200}),
  F('s4','Occasional help','multi',{opts:()=>o(['va','A VA'],['bookkeeper','A bookkeeper'],['contractor','A contractor'],['none','None'])})]),
 multi_venture:P('multi_venture',[
  F('mv1','Your ventures, one row each','rows',{req:true,cols:[['nick','Nickname','line',60,true],['does','What it does','line',120,false],['runner','Who runs it day to day (role)','line',80,false]],why:'Every workflow is tagged to a venture so nothing mixes.'}),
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
  F('f3','What leadership measures you on (pick 1-2)','multi',{max:2,opts:()=>o(['cost','Cost'],['speed','Speed'],['quality','Quality'],['headcount','Headcount'],['satisfaction','Customer satisfaction'],['compliance','Compliance'])}),
  F('f4','Off limits (systems you can’t change, policy, union rules)','line',{max:300}),
  F('f5','Team mood on AI','pick',{opts:()=>MOOD})]),
 ai_leader:P('ai_leader',[
  F('a1_mandate','Your mandate in one line','line',{req:true,max:200}),
  F('a1_sponsor','Your sponsor (role)','line',{req:true,max:80}),
  F('a2','Approved platforms, each with the data it’s approved for','rows',{req:true,cols:[['platform','Platform','line',60,true],['data_class','Approved for','pick',['public','internal','confidential'],false]],why:'Each workflow only uses a platform approved for its data.'}),
  F('a3','How you’ll prove it upward (pick 2)','multi',{req:true,max:2,opts:()=>o(['adoption','Adoption'],['hours','Hours saved'],['quality','Quality'],['cost','Cost'],['risk','Risk reduced']),why:'The plan reports in these terms.'}),
  F('a4','Governance in place','line',{max:300}),
  F('a5','Labelled examples for testing','pick',{opts:()=>o(['none','None'],['lt50','Under 50'],['50_500','50-500'],['500_plus','500+'])}),
  F('a6','Automation platform already in use','line',{max:120}),
  F('a7','Team mood on AI','pick',{opts:()=>MOOD})]),
 owner:P('owner',[
  F('o1_does','What the business does (one line)','line',{req:true,max:200}),
  F('o1_size','Headcount','pick',{req:true,opts:()=>HEADCOUNT}),
  F('o2','Roles in the business','multi',{req:true,opts:()=>o(['office','Office or admin'],['sales','Sales'],['field','Field or techs'],['service','Customer service'],['bookkeeping','Bookkeeping'],['marketing','Marketing'],['managers','Managers'],['other','Other']),why:'Workflow owners are picked from these.'}),
  F('o3','Busy and slow seasons','line',{max:200}),
  F('o4','Who runs this day to day once you sign off (role)','line',{max:80}),
  F('o5','Anyone covering after hours or weekends?','pick',{opts:()=>YESNO})]),
 pe:P('pe',[
  F('p1_nick','Company nickname (no real name)','line',{req:true,max:60,why:'Use a nickname; never the real company name.'}),
  F('p1_sector','Sector group','pick',{req:true,opts:()=>o(['services','Business services'],['industrial','Industrial'],['healthcare','Healthcare'],['software','Software'],['consumer','Consumer'],['financial','Financial services'],['logistics','Logistics'],['other','Other'])}),
  F('p1_size','Headcount','pick',{req:true,opts:()=>HEADCOUNT}),
  F('p1_months','Months since close','pick',{req:true,opts:()=>o(['0_6','0-6'],['6_12','6-12'],['12_24','12-24'],['24_plus','24+'])}),
  F('p2','100-day priorities (up to 2)','multi',{req:true,max:2,opts:()=>o(['revenue','Revenue growth'],['margin','Margin'],['cash','Cash'],['integration','Integration'],['reporting','Reporting'],['talent','Talent'],['exit','Exit readiness'])}),
  F('p3','Sponsor and sign-off at the company','pick',{req:true,opts:()=>o(['ceo','CEO'],['coo','COO'],['cfo','CFO'],['other','Other'])}),
  F('p4_count','Repeat at other portfolio companies? How many','pick',{opts:()=>o(['0','None'],['1_2','1-2'],['3_5','3-5'],['6_plus','6+'])}),
  F('p4_similar','Similar systems there?','pick',{opts:()=>o(['yes','Yes'],['some','Some'],['no','No'])}),
  F('p5','Board reporting cadence','pick',{opts:()=>o(['monthly','Monthly'],['quarterly','Quarterly'])}),
  F('p6','Management mood on AI','pick',{opts:()=>MOOD})]),
 champion:P('champion',[
  F('ch1_role','Your role','line',{req:true,max:80}),
  F('ch1_sponsor','The sponsor you’d take this to (role)','line',{req:true,max:80}),
  F('ch2_tools','Tools and seats you can use without asking','tags',{req:true,why:'The pilot starts with tools already allowed.'}),
  F('ch2_policy','Does your company have an AI policy?','pick',{req:true,opts:()=>YESNO}),
  F('ch2_customer_data','Does it allow customer data?','pick',{req:true,opts:()=>YESNO}),
  F('ch3','Who must say yes before anything goes live','multi',{req:true,opts:()=>o(['manager','My manager'],['it_security','IT or security'],['legal','Legal'],['procurement','Procurement'],['finance','Finance'],['exec','An executive'])}),
  F('ch4','What would make your sponsor say yes','line',{max:300}),
  F('ch5','Team mood on AI','pick',{opts:()=>MOOD})]),
 individual:P('individual',[
  F('i1','Parts of life to cover','multi',{req:true,opts:()=>LIFE,why:'Your plan only covers what you pick.'}),
  F('i2_phone','Your phone','pick',{req:true,opts:()=>o(['iphone','iPhone'],['android','Android'])}),
  F('i2_computer','Your computer','pick',{req:true,opts:()=>o(['mac','Mac'],['pc','Windows PC'],['chromebook','Chromebook'],['none','No computer'])}),
  F('i3','Who else is involved (roles only, never names)','line',{max:200}),
  F('i4','Shared family accounts','pick',{opts:()=>o(['apple_family','Apple Family'],['google_family','Google Family'],['none','None'])})]),
 combined:P('combined',[
  F('cb1_business','Your business in one line','line',{req:true,max:200}),
  F('cb1_personal','Personal areas to cover','multi',{req:true,opts:()=>LIFE}),
  F('cb2','Keep separate','multi',{req:true,opts:()=>o(['logins','Logins'],['billing','Billing'],['data','Data']),prefill:()=>['logins','billing','data']}),
  F('cb3','Which side first','pick',{req:true,opts:()=>o(['business','Business'],['personal','Personal'],['both','Both'])}),
  F('cb4','Someone who helps on both sides (role)','line',{max:80})]),
 division:P('division',[
  F('d1_nick','Division nickname','line',{req:true,max:60}),
  F('d1_units','Number of units, plants or regions','pick',{req:true,opts:()=>o(['1','1'],['2_3','2-3'],['4_10','4-10'],['11_plus','11+'])}),
  F('d1_unit_nicks','Unit nicknames','line',{max:300}),
  F('d2','Approvers above and beside you','multi',{req:true,opts:()=>o(['cfo','Corporate CFO'],['cio','CIO'],['it_security','IT security'],['legal','Legal'],['none','None'])}),
  F('d3','Which unit goes first (“you pick” is fine)','line',{max:80}),
  F('d4','Corporate systems you can only read','line',{max:300}),
  F('d5','Do you control a tool budget?','pick',{opts:()=>o(['yes','Yes'],['need_corporate','Need corporate'])}),
  F('d6','Team mood on AI','pick',{opts:()=>MOOD})]),
 technology:P('technology',[
  F('t1','Where the real records live','multi',{req:true,opts:()=>o(['jira','Jira'],['servicenow','ServiceNow'],['salesforce','Salesforce'],['netsuite','NetSuite'],['sap','SAP'],['okta','Okta'],['workday','Workday'],['other','Other'])}),
  F('t2','Approved model platforms and region','rows',{req:true,cols:[['platform','Platform','line',60,true],['region','Region','line',40,false]]}),
  F('t3','Hard rules','multi',{req:true,opts:()=>o(['residency','Data residency'],['log_retention','Log retention'],['no_pii_prompts','No personal data in prompts'],['write_review','Write-access review'],['vendor_review','Vendor security review / SOC 2'],['sso','SSO required']),prefill:()=>['residency','log_retention','no_pii_prompts','write_review','vendor_review','sso']}),
  F('t4','Automation or integration platform in use','multi',{req:true,opts:()=>o(['power_automate','Power Automate'],['servicenow_flow','ServiceNow Flow'],['workato','Workato'],['zapier','Zapier'],['make','Make'],['n8n','n8n'],['none','None'])}),
  F('t5','Labelled history for testing','pick',{opts:()=>o(['none','None'],['lt50','Under 50'],['50_500','50-500'],['500_plus','500+'])}),
  F('t6_lean','Leaning','pick',{opts:()=>o(['buy','Buy'],['configure','Configure'],['build','Build'],['hybrid','Hybrid'])}),
  F('t6_why','What would change your mind','line',{max:200})]),
 unknown:P('unknown',[
  F('x1','Your role in one line','line',{req:true,max:120}),
  F('x2','Who must say yes','line',{req:true,max:120})])
});
// The optional closing box of every pack (same ID across types so a type change keeps it).
export const PACK_NOTES=F('pack_notes','Anything else about your situation?','text',{max:2000,note:true,why:NOTE_REMINDER});
export const NDA_LINE='Use the company nickname only. Don’t enter anything covered by an NDA, deal documents or company policy.';
export const PATIENT_LINE='Don’t enter patient information.';
export const HEALTH_CONSENT='I agree that the health-admin details I choose to describe here are used only to write my Blueprint.';
export const SUBMIT_ACK='I confirm I haven’t entered real customer or third-party personal data, payment details, passwords, regulated records or confidential information I’m not allowed to share, and I’m responsible for what I entered under the Blueprint agreement.';
export const ADVICE_LINE='Your Blueprint is a plan, not legal, tax, financial, employment or security advice.';
export const FIRST_SCREEN_TIME='About 3 minutes per workflow, plus about 8 minutes for the rest. Saves as you go; come back anytime. Your answers describe your situation; nothing is connected or done on your behalf.';
export const FIRST_SCREEN_WARNING='Don’t enter real customer names, contact details, payment or bank details, passwords, health or patient information, or anything you’re under an NDA or company policy not to share. Use nicknames and made-up examples. You’re responsible for what you enter.';

// The workflow card: the SAME card for every workflow (owner override, 11 Dec 2026). Required minimum on every card;
// everything else optional and open.
export const WF_FIELDS=Object.freeze([
 F('name','What you call it','line',{req:true,max:120}),
 F('freq_n','How often, in total across everyone','number',{req:(t,w)=>w?.freq_per!=='seasonal'&&w?.freq_per!==NOT_SURE,why:'Count it once for everyone, not per person.'}),
 F('freq_per','per','pick',{req:true,opts:()=>WF_FREQ_PER}),
 F('minutes','Minutes each time','pick',{req:true,opts:()=>o(...WF_MINUTES.map(m=>[m.id,m.label]))}),
 F('tool','Main tool','line',{req:true,max:80}),
 F('who','Who does it now (role)','line',{req:isTeamType,types:TYPE_IDS.filter(isTeamType),max:80}),
 F('starts','It starts with','pick',{req:true,opts:()=>WF_STARTS}),
 F('ends','It ends up as','pick',{req:true,opts:()=>WF_ENDS}),
 F('people','People doing it','number',{req:isTeamType,types:TYPE_IDS.filter(isTeamType)}),
 F('venture','Which venture','line',{req:true,types:['multi_venture'],max:60}),
 // Owner, 11 Dec 2026: any buyer may add personal items; every card can be tagged personal (required only for the
 // combined type; blank means work). Personal-lane hours are time back, never dollars.
 F('lane','Work or personal','pick',{req:t=>t==='combined',opts:()=>o(['business','Work'],['personal','Personal'])}),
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
 F('d_units','Which units','line',{types:['division'],max:120}),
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
export function typeOf(v){return TYPE_IDS.includes(v?.c1)?v.c1:'unknown';}
export function visibleFor(f,t){return (!f.types||f.types.includes(t))&&(!f.flag||FLAGS[f.flag]===true);}
/** A follow-up question (e.g. ad platforms) is shown, and required, only when its trigger answer is given. */
export function shown(f,v={}){return !f.showIf||!!f.showIf(v);}
export function fieldLabel(f,t){return (f.labelFor&&f.labelFor(t))||f.label;}
export function optionsFor(f,t){return f.opts?f.opts(t):[];}
function isReq(f,t,w){return typeof f.req==='function'?!!f.req(t,w):!!f.req;}
/** Fields shown to this buyer type, in order: core (minus the closing note), the type's pack, the pack note, final note. */
export function visibleFields(t){return [...CORE.filter(f=>visibleFor(f,t)),...(PACKS[t]||[]),PACK_NOTES,FINAL_NOTES];}
export function packFieldIds(t){return (PACKS[t]||[]).map(f=>f.id);}
export const ALL_FIELDS=Object.freeze(new Map([...CORE,FINAL_NOTES,PACK_NOTES,...Object.values(PACKS).flat()].map(f=>[f.id,f])));
export function wfFieldsFor(t,w){return WF_FIELDS.filter(f=>visibleFor(f,t)&&!f.hiddenField&&(!f.pattern||w?.pattern===f.pattern));}
export function answered(f,v){
 if(v===NOT_SURE)return true;
 switch(f.kind){
  case 'multi':case 'tags':case 'order':return Array.isArray(v)&&v.length>0;
  case 'rows':return Array.isArray(v)&&v.some(r=>isObj(r)&&typeof r[f.cols[0][0]]==='string'&&r[f.cols[0][0]].trim());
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
 for(const f of visibleFields(t))if(shown(f,v)&&isReq(f,t)&&!filled(f,v[f.id]))out.push([f.id,fieldLabel(f,t)]);
 if(['US','CA'].includes(v.c3_country)&&!filled(ALL_FIELDS.get('c3_region'),v.c3_region))out.push(['c3_region','State or province']);
 const wfs=Array.isArray(v.wf)?v.wf:[];
 if(!wfs.length)out.push(['wf','Add at least one workflow (three or more gives the strongest plan).']);
 for(const w of wfs)for(const f of wfFieldsFor(t,w))if(isReq(f,t,w)&&!filled(f,w[f.id]))out.push([workflowRef(w.id,f.id),`${w.name||'Workflow'}: ${fieldLabel(f,t)}`]);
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
  case 'multi':{const ids=allOptionIds(f);if(!Array.isArray(v)||v.length>ids.size||new Set(v).size!==v.length||!v.every(x=>typeof x==='string'&&ids.has(x)))throw new IntakeError(ref,`${ref}: not one of the choices.`);if(f.max&&v.length>f.max)throw new IntakeError(ref,`${ref}: pick up to ${f.max}.`);return [...v];}
  case 'line':return cleanText(v,f.max||300,ref);
  case 'text':return cleanText(v,f.max||2000,ref);
  case 'number':{if(typeof v!=='string'||!/^\d{1,9}(?:\.\d{1,2})?$/.test(v.trim()))throw new IntakeError(ref,`${ref}: a number, or Not sure.`);return v.trim();}
  case 'date':{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)throw new IntakeError(ref,`${ref}: a date.`);return v;}
  case 'bool':if(typeof v!=='boolean')throw new IntakeError(ref,`${ref}: yes or no.`);return v;
  case 'tags':case 'order':{if(!Array.isArray(v)||v.length>60)throw new IntakeError(ref,`${ref}: a list.`);return v.map((x,i)=>cleanText(x,80,`${ref}[${i}]`));}
  case 'rows':{const lim=f.maxRows||60;if(!Array.isArray(v)||v.length>lim)throw new IntakeError(ref,`${ref}: up to ${lim} rows.`);return v.map((r,i)=>{if(!isObj(r))throw new IntakeError(ref,`${ref}[${i}]: a row.`);const out={};for(const k of Object.keys(r))if(!f.cols.some(([c])=>c===k))throw new IntakeError(ref,`${ref}[${i}].${k}: unknown column.`);for(const [c,,kind,lim] of f.cols){if(r[c]===undefined||r[c]==='')continue;if(kind==='pick'){if(!lim.includes(r[c])&&r[c]!==NOT_SURE)throw new IntakeError(ref,`${ref}[${i}].${c}: not one of the choices.`);out[c]=r[c];}else if(kind==='number'){if(typeof r[c]!=='string'||!/^\d{1,9}(?:\.\d{1,2})?$/.test(r[c]))throw new IntakeError(ref,`${ref}[${i}].${c}: a number.`);out[c]=r[c];}else out[c]=cleanText(r[c],lim,`${ref}[${i}].${c}`);}return out;});}
 }
 throw new IntakeError(ref,`${ref}: unknown field kind.`);
}
// Options for validation are the union across every buyer type, so a type change keeps earlier answers (decision 21).
function allOptionIds(f){const s=new Set();for(const t of TYPE_IDS)for(const x of optionsFor(f,t))s.add(x.id);return s;}
const TOP_KEYS=new Set(['wf','star','order','ack','health_consent']);
const WF_BY_ID=new Map(WF_FIELDS.map(f=>[f.id,f]));
/** Strict whitelist of a submitted v2 object. Throws IntakeError (status 400) on any unknown key, kind or choice. */
export function normalizeIntakeV2(raw){
 if(!isObj(raw))throw new IntakeError('v2','Invalid intake.');
 const out={},t=TYPE_IDS.includes(raw.c1)?raw.c1:'unknown';
 for(const [k,v] of Object.entries(raw)){
  if(v===undefined||v===null||v==='')continue;
  if(ALL_FIELDS.has(k)){out[k]=cleanValue(ALL_FIELDS.get(k),v,k,t);continue;}
  if(!TOP_KEYS.has(k))throw new IntakeError(k,`${k}: unknown field.`);
 }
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
 const wfIds=new Set((out.wf||[]).map(w=>w.id));
 if(raw.star!==undefined&&raw.star!==null&&raw.star!==''){if(typeof raw.star!=='string'||!wfIds.has(raw.star))throw new IntakeError('star','The starred workflow must be one of yours.');out.star=raw.star;}
 if(raw.order!==undefined){if(!Array.isArray(raw.order)||new Set(raw.order).size!==raw.order.length||!raw.order.every(x=>wfIds.has(x)))throw new IntakeError('order','Order lists your own workflows once each.');if(raw.order.length)out.order=[...raw.order];}
 for(const k of ['ack','health_consent'])if(raw[k]!==undefined){if(typeof raw[k]!=='boolean')throw new IntakeError(k,`${k}: yes or no.`);out[k]=raw[k];}
 return out;
}
export {IntakeError};

// ---- computed, never asked ---------------------------------------------------------------------------------
const MIN_BY_ID=new Map(WF_MINUTES.map(m=>[m.id,m.min]));
const REWORK={rarely:1,'1in10':1.1,'1in3':1.33};
export const ASSUME=Object.freeze({minutes:15,perWeek:1,seasonalPerYear:4});
function personalLane(t,w){return t==='individual'||w?.lane==='personal';}
/** Weekly hours for one card, with the assumptions it used (each tied to a field ref). */
export function workflowHours(v,w){
 const t=typeOf(v),assumptions=[];let perWeek;
 if(w.freq_per==='seasonal')perWeek=ASSUME.seasonalPerYear/52;
 else if(w.freq_per===NOT_SURE||w.freq_n===NOT_SURE||!w.freq_per||!Number(w.freq_n)){perWeek=ASSUME.perWeek;assumptions.push([workflowRef(w.id,'freq_n'),'about once a week']);}
 else{const n=Number(w.freq_n);perWeek=w.freq_per==='day'?n*(personalLane(t,w)?7:5):w.freq_per==='week'?n:n*12/52;}
 let min=MIN_BY_ID.get(w.minutes);if(!min){min=ASSUME.minutes;assumptions.push([workflowRef(w.id,'minutes'),`${ASSUME.minutes} minutes each time`]);}
 const rework=REWORK[w.redo]||1;
 return {hours:Math.round(perWeek*min/60*rework*100)/100,assumptions};
}
/** The security level the plan uses: the buyer's pick, or Balanced (labelled) for "Not sure" or blank. */
export function securityLevel(v={}){return ['strict','balanced','convenience'].includes(v.security_level)?{level:v.security_level,source:'given'}:{level:'balanced',source:v.security_level===NOT_SURE?'not sure: planned as Balanced':'default: Balanced'};}
export function hourlyRate(v){
 const t=typeOf(v);if(t==='individual')return null;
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
 return list.map((x,i)=>({id:x.w.id,name:x.w.name||'',rank:i+1,hours:x.hours,plan:i<FULL_PLANS?'full':'ranked',starred:v.star===x.w.id,assumptions:x.assumptions,reason:v.star===x.w.id?'starred: most want gone':moved?'your order':`${x.hours} h/week`}));
}
export function totals(v={}){
 const t=typeOf(v),rate=hourlyRate(v),ranked=rankWorkflows(v);let hours=0,bizHours=0;
 for(const r of ranked){const w=v.wf.find(x=>x.id===r.id);hours+=r.hours;if(!personalLane(t,w))bizHours+=r.hours;}
 const weekly=rate?Math.round(bizHours*rate.usd):null;
 return {hours_week:Math.round(hours*10)/10,business_hours_week:Math.round(bizHours*10)/10,value_week_usd:weekly,value_year_usd:weekly===null?null:weekly*52,annualised:ANNUALISED.includes(t),rate};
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
 for(const r of top){const w=v.wf.find(x=>x.id===r.id);for(const f of wfFieldsFor(t,w))if(isReq(f,t,w)){req++;if(w[f.id]===NOT_SURE)ns++;}}
 return req?ns/req:0;
}
export function detailScore(v,w){const t=typeOf(v),opt=wfFieldsFor(t,w).filter(f=>!isReq(f,t,w));const n=opt.filter(f=>answered(f,w[f.id])).length;return {filled:n,of:opt.length};}

// ---- founder cockpit ---------------------------------------------------------------------------------------
export const CONTRADICTIONS=Object.freeze({
 zero_budget_hire:'A $0 budget, but “we’d hire outside help” to set it up.',
 setup_hours_low:'1-2 setup hours a week against 15 or more workflows.',
 tech_no_platform:'A technology buyer with no approved model platform.',
 champion_tool_blocked:'The champion’s first workflow runs on a tool marked not allowed.',
 regime_unprotected:'A regulated regime with no matching “never goes into AI” box.'
});
const REGIME_BOX={hipaa:'health',pci:'card_bank',ferpa_coppa:'children',legal_privilege:'client_contracts'};
/** Code-flagged contradictions for the founder: [{code,message,refs}]. */
export function contradictions(v={}){
 const t=typeOf(v),out=[],add=(code,refs)=>out.push({code,message:CONTRADICTIONS[code],refs});
 if(v.c11==='hire'&&(v.c14==='zero'||v.c15==='zero'))add('zero_budget_hire',['c11',v.c14==='zero'?'c14':'c15']);
 if(v.c12==='1_2'&&(v.wf||[]).length>=FULL_PLANS)add('setup_hours_low',['c12','wf']);
 if(t==='technology'&&!(Array.isArray(v.t2)&&v.t2.some(r=>r.platform&&r.platform.trim())))add('tech_no_platform',['t2']);
 if(t==='champion'){const first=rankWorkflows(v)[0];const w=first&&v.wf.find(x=>x.id===first.id);if(w&&w.ch_allowed==='no')add('champion_tool_blocked',[workflowRef(w.id,'ch_allowed')]);}
 if(Array.isArray(v.c7b)){const boxes=Array.isArray(v.c7a)?v.c7a:[];const miss=v.c7b.filter(r=>REGIME_BOX[r]&&!boxes.includes(REGIME_BOX[r]));if(miss.length)add('regime_unprotected',['c7b','c7a']);}
 return out;
}
export function intakeVersion(answers={}){return answers&&answers.intake_version===INTAKE_VERSION&&isObj(answers.v2)?2:1;}
/** The read-only summary card on every draft. */
export function intakeSummary(answers={}){
 if(intakeVersion(answers)===1)return {version:1,buyer:answers?.buyer_family||null,note:'v1 intake (free-text answers, before 11 Dec 2026). The raw answers are in the evidence drawer.'};
 const raw=answers.v2,v=raw,t=typeOf(v),tot=totals(v),ranked=rankWorkflows(v),label=id=>goalOptions(t).find(g=>g.id===id)?.label||id;
 const pick=(f,id)=>id===NOT_SURE?'Not sure':optionsFor(ALL_FIELDS.get(f),t).find(x=>x.id===id)?.label||null;
 return {version:2,type:t,type_label:BUYER_TYPES.find(b=>b.id===t).label,alias:v.c2||'',country:[v.c3_country,v.c3_region].filter(Boolean).join(', '),
  goals:(Array.isArray(v.c4_goals)?v.c4_goals:[]).slice(0,3).map(label),goal_line:v.c4_line||'',
  hours_week:tot.hours_week,value_week_usd:tot.value_week_usd,value_year_usd:tot.annualised?tot.value_year_usd:null,hourly:tot.rate?{usd:tot.rate.usd,source:tot.rate.source,label:tot.rate.label}:null,
  budget:{monthly:pick('c14',v.c14),once:pick('c15',v.c15)},setup:{who:pick('c11',v.c11),hours:pick('c12',v.c12)},
  workflow_count:ranked.length,top:ranked.slice(0,FULL_PLANS).map(r=>({rank:r.rank,name:r.name,hours:r.hours,reason:r.reason,starred:r.starred,ref:workflowRef(r.id,'name')})),
  starred:ranked.find(r=>r.starred)?.name||null,security:securityLevel(v),modules:{agents:pick('agents_pref',v.agents_pref),ads:v.ads_run===undefined?null:pick('ads_run',v.ads_run),website:t==='multi_venture'?(Array.isArray(v.site_by_venture)?v.site_by_venture.map(r=>`${r.venture}: ${r.has||'?'}`).join(', '):null):v.site_has===undefined?null:pick('site_has',v.site_has)},not_sure:notSureList(raw),contradictions:contradictions(raw),ack:answers.ack_record||null,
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
/** The v1 answer keys the current engine reads, written from the v2 intake. */
export function legacyProjection(raw={}){
 const v=raw,t=typeOf(v),F_=id=>ALL_FIELDS.get(id),g=id=>v[id]===undefined||v[id]===''?'not given':typeof v[id]==='string'&&!F_(id).opts?v[id]:F_(id).kind==='multi'?many(F_(id),t,v[id]):F_(id).kind==='rows'?(v[id]===NOT_SURE?'not sure':v[id].map(r=>Object.values(r).join(' / ')).join('; ')):F_(id).kind==='tags'||F_(id).kind==='order'?(v[id]===NOT_SURE?'not sure':v[id].join(', ')):lbl(F_(id),t,v[id]);
 const pack=(PACKS[t]||[]).map(f=>`${f.label}: ${g(f.id)}`).join('. ');
 const tot=totals(v),ranked=rankWorkflows(v);
 const wfText=ranked.map(r=>{const w=v.wf.find(x=>x.id===r.id);return `${r.rank}. ${w.name||'Workflow'} [${r.plan==='full'?'full plan':'ranked'}]: ${w.freq_per==='seasonal'?'a few times a year':w.freq_per===NOT_SURE||w.freq_n===NOT_SURE||!w.freq_n?'frequency not sure':`${w.freq_n} ${lbl(WF_FIELDS[2],t,w.freq_per)}`} in total, ${w.minutes===NOT_SURE||!w.minutes?'minutes not sure':lbl(WF_FIELDS[3],t,w.minutes)+' minutes each'}, in ${w.tool||'?'}${w.who?`, done by ${w.who}`:''}${w.people?` (${w.people} people)`:''}; starts with ${lbl(WF_FIELDS[6],t,w.starts)}, ends as ${lbl(WF_FIELDS[7],t,w.ends)}${w.venture?`; venture ${w.venture}`:''}${w.lane?`; ${w.lane} side`:''}${w.good?`; good result: ${w.good}`:''}${w.example?`; example: ${w.example}`:''}${w.notes?`; notes: ${w.notes}`:''}. About ${r.hours} h/week.`;}).join('\n');
 const scope=TYPE_SCOPE[t];
 const out={intake_version:2,buyer_family:t,automation_scope:scope,tracks:t==='individual'?['personal']:t==='combined'?['business','personal']:['business'],
  profile:`${BUYER_TYPES.find(b=>b.id===t).label}, plan name ${g('c2')}, ${g('c3_country')}${v.c3_region?' '+v.c3_region:''}. ${pack}`,
  goals:`${many(F_('c4_goals'),t,v.c4_goals)}${v.c4_line?'. In their words: '+v.c4_line:''}`,
  tools:`AI: ${g('c8')}. Suite: ${g('c9')}. Daily software: ${g('c10')}. Considering: ${g('c19')}. Wants ${g('agents_pref')}; agents to keep: ${g('agents_keep')}. Daily view: ${g('daily_view')}${v.daily_view_line?' ('+v.daily_view_line+')':''}, looks today in ${g('daily_where')}, wants ${g('daily_how')}.${t==='individual'?'':` Paid ads: ${g('ads_run')}${adsOn(v)?` (${g('ads_platforms')}; spend ${g('ads_spend_band')}; result ${g('ads_result')}; margin ${g('ads_margin')}; sensitive ${g('ads_sensitive')}; computer ${g('ads_computer')})`:''}. Website: ${t==='multi_venture'?g('site_by_venture'):g('site_has')}${siteOn(v)?` (${g('site_url')}; visitors should ${g('site_action')}; services ${g('site_services')}; areas ${g('site_areas')}; built on ${g('site_platform')}; competitors ${g('site_competitors')}; publishes ${g('content_publish')} ${v.content_cadence||''}; publisher ${g('site_publisher')}; may read public pages: ${v.site_read_consent===true?'yes':'no'})`:''}.`}`,
  data:`Never into AI: ${g('c7a')}${v.c7a_other?' ('+v.c7a_other+')':''}. Regulated by: ${g('c7b')}.`,
  friction:wfText||'not given',workflows:wfText||'not given',
  skills:`Setup by ${g('c11')}; kept running by ${g('c11b')}${v.c11b_role?' ('+v.c11b_role+')':''}; ${g('c12')} hours a week for 5 weeks. Tried before: ${g('c18')}.`,
  budget:`Monthly: ${g('c14')}. One-time: ${g('c15')}. Tools to cut: ${g('c21')}.`,
  security:`Security level: ${securityLevel(v).level}${securityLevel(v).source==='given'?'':' ('+securityLevel(v).source+')'}${v.security_notes?' ('+v.security_notes+')':''}. Needs a yes on: ${g('c5')}${v.c5_spend_over?' (spending over $'+v.c5_spend_over+')':''}. AI may: ${g('c6')}.`,
  success:`${many(F_('c4_goals'),t,v.c4_goals)}. ${t==='ai_leader'?'Proof: '+g('a3')+'.':''}`.trim(),
  team:isTeamType(t)?`Roles: ${pack}`:'Works alone.',
  economics:`About ${tot.hours_week} hours a week across the listed workflows${tot.rate?`; hourly value $${tot.rate.usd} (${tot.rate.source==='given'?'given':'labelled median: '+tot.rate.label})`:'; personal time, no dollar value'}.`,
  constraints:`Start: ${g('c16_start')}; off limits: ${g('c16_off')}; deadline ${g('c17_date')} set by ${g('c17_who')}. Voice: ${g('c20')}.`,
  ownership:`Kept running by ${g('c11b')}.`,
  scope_boundary:`The ${ranked.length} workflows listed; the top ${Math.min(FULL_PLANS,ranked.length)} get full plans.`,
  approval_boundary:`Needs a yes on: ${g('c5')}.`,
  customer_notes:[v.core_notes,v.pack_notes,v.final_notes,Array.isArray(v.extra_asks)&&v.extra_asks.length?'Also wants AI to handle: '+v.extra_asks.map(r=>r.item).filter(Boolean).join('; '):''].filter(Boolean).join('\n\n')};
 for(const k of ['business','personal'])out[k]=k==='personal'?(t==='individual'||t==='combined'?`Parts of life: ${g(t==='individual'?'i1':'cb1_personal')}.`:undefined):(t!=='individual'?`${pack}`:undefined);
 const scoped={personal:['personal_priorities','personal_permissions'],business:['business_scope','business_authority'],department:['department_scope','corporate_approvals'],division:['division_scope','corporate_approvals'],initiative:['initiative_scope','corporate_approvals'],portfolio_company:['portfolio_scope','corporate_approvals'],multi_venture:['venture_inventory','venture_1','venture_2','venture_isolation'],combined:['personal_priorities','venture_inventory','venture_1','venture_isolation','personal_permissions']}[scope]||[];
 for(const k of scoped)out[k]=k.includes('approval')||k.includes('authority')||k.includes('permissions')?`Needs a yes on: ${g('c5')}. ${pack}`:k==='venture_isolation'?`Keep separate: ${g(t==='combined'?'cb2':'mv4_separate')}.`:k==='venture_2'?`${g('mv1')}`:`${pack}`;
 for(const k of Object.keys(out))if(out[k]===undefined||out[k]==='')delete out[k];
 return out;
}
