// SPRY AI Blueprint intake v2: the industry packs (blueprint-design-v3 Part B, 11 Dec 2026). C1b "Industry" loads a
// pack: its sub-industries, whether the work is safety-critical (home services and property management only), who the
// "customers" are for the approval question (Part A5), the software buyers in that trade run (offered as suggestions
// only; every vendor row stays "to confirm" until it carries a dated source), and the pack's own follow-up questions.
// Data only: assets/intake-v2.js turns `questions` into fields shown when the buyer (or one of their ventures) picks
// that industry. Every pack question is optional except where the design marks it required.
// Counts (P2e, design v7 IF11, IF50, IF55, IF73, IF76, IF77, IF138, PD90, PD94): whole numbers only, never a name; with
// no count the capacity line prints hours only. `packs` puts one question in several packs (law_matters, law_attorneys);
// `subs` limits it to those sub-industries (shown too while no sub is picked).
const o=(...pairs)=>pairs.map(([id,label])=>Object.freeze({id,label}));
const YN=o(['yes','Yes'],['no','No']);
const q=(id,label,kind,x={})=>({id,label,kind,...x});
const NUM='A number only.';
// ⭐ Volume today (design call 12 Dec 2026, finance + intake experts): optional counts in each pack's own unit, so the
// plan can count added work up to what the buyer handles now and never past it. Blank = hours only.
const VOLUME_WHY='Your plan never counts more added work than you handle today. Blank is fine: you get hours instead.';
const count=(id,label,why,x={})=>q(id,label,'number',{int:true,maxNum:1000000,why,...x,help:x.help?NUM+' '+x.help:NUM});

export const INDUSTRIES=Object.freeze([
 {id:'home_services',label:'Home services (HVAC, plumbing, electrical and other trades)',safety:true,
  subs:o(['hvac','HVAC'],['plumbing','Plumbing'],['electrical','Electrical'],['gas','Gas'],['roofing','Roofing'],['restoration','Restoration'],['other_trade','Other trade']),
  tools:['ServiceTitan','Housecall Pro','Jobber','FieldEdge','Successware','Service Fusion','Podium','CallRail','Google Business Profile','Local Services Ads','Angi','Thumbtack','Yelp'],
  questions:[
   q('hs_fsm','Field-service software and plan tier','line',{max:120}),
   q('hs_agreements','Active maintenance agreements','pick',{opts:o(['none','None'],['lt100','Under 100'],['100_500','100-500'],['500_2000','500-2,000'],['2000_plus','2,000+'])}),
   q('hs_signal','Phone signal where your techs work','pick',{opts:o(['good','Good'],['patchy','Patchy'],['poor','Often none'])}),
   count('hs_csrs','How many people answer phones and book jobs?','This turns hours saved into more calls each person can take.'),
   count('hs_calls','About how many calls do you book in a month?',VOLUME_WHY)]},
 {id:'property_mgmt',label:'Property management',safety:true,
  subs:o(['single_family','Single-family'],['multifamily','Multifamily'],['hoa','HOA'],['commercial','Commercial'],['student','Student'],['affordable','Affordable or subsidised']),
  counterparties:o(['msg_tenants','Messages to tenants'],['msg_owners','Messages to owners'],['msg_vendors','Messages to vendors']),
  tools:['AppFolio','Buildium','Yardi Breeze','Yardi Voyager','Entrata','Rent Manager','Propertyware','Rentvine'],
  questions:[
   q('pm_doors','Doors you manage','pick',{opts:o(['lt100','Under 100'],['100_500','100-500'],['500_2000','500-2,000'],['2000_plus','2,000+'])}),
   count('pm_managers','How many property managers are on your team?','This turns hours saved into more doors each manager can handle.',{hideSubs:['self_managed']}),
   q('pm_states','States you manage in','line',{max:120}),
   q('pm_system','Property management software, plan tier, and which of its AI features are on','line',{max:200}),
   q('pm_screening','Tenant screening provider','line',{max:80}),
   q('pm_owner_reports','How often owners get reports','pick',{opts:o(['monthly','Monthly'],['quarterly','Quarterly'],['other','Other'])}),
   q('pm_owner_limit','Owner approval limit for repairs (US$)','number'),
   q('pm_revenue_tool','Do you use a revenue-management (rent pricing) tool?','pick',{opts:YN}),
   q('pm_local_rules','Local rules that apply','multi',{opts:o(['rent_control','Rent control'],['source_of_income','Source-of-income protection'],['entry_notice','Entry notice rules'],['none','None that we know of'])})]},
 {id:'insurance',label:'Insurance agency',
  subs:o(['pc_personal','P&C personal lines'],['commercial','Commercial lines'],['benefits','Benefits'],['life_health','Life and health'],['medicare','Medicare']),
  counterparties:o(['msg_insureds','Messages to insureds'],['msg_carriers','Messages to carriers']),
  tools:['Applied Epic','AMS360','HawkSoft','EZLynx','QQCatalyst','NowCerts','PL Rating','Bold Penguin','IVANS'],
  questions:[
   q('ins_lines','Lines you write','multi',{opts:o(['pc_personal','P&C personal'],['commercial','Commercial'],['benefits','Benefits'],['life_health','Life and health'],['medicare','Medicare'])}),
   q('ins_ams','Agency management system','line',{max:80}),
   q('ins_rater','Comparative rater','line',{max:80}),
   q('ins_states','States you’re licensed in','line',{max:120}),
   q('ins_carriers','Carriers you’re appointed with','pick',{opts:o(['1_5','1-5'],['6_15','6-15'],['16_40','16-40'],['40_plus','40+'])}),
   q('ins_unlicensed','Do unlicensed CSRs talk to customers?','pick',{opts:YN}),
   q('ins_eo','What your E&O carrier asks about AI','line',{max:300}),
   count('ins_volume','About how many policies does your agency service?','This turns hours saved into more policies or accounts each person can service.',{help:'Commercial lines: count accounts, not policies.'})]},
 {id:'wealth',label:'Wealth management or RIA',
  subs:o(['ria_sec','RIA, SEC-registered'],['ria_state','RIA, state-registered'],['hybrid','Hybrid or dual registrant'],['bd','Broker-dealer']),
  counterparties:o(['customer_messages','Messages to clients']),
  tools:['Redtail','Wealthbox','Salesforce Financial Services Cloud','Orion','Black Diamond','Addepar','eMoney','MoneyGuidePro','RightCapital','Smarsh','Global Relay'],
  questions:[
   q('wm_cco','Who approves new vendors (role, e.g. CCO)','line',{max:80}),
   q('wm_custodians','Custodians','line',{max:120}),
   q('wm_recorded','Are client meetings recorded today? With what','line',{max:120}),
   count('wm_households','How many client households do you serve?','Together with your fee per household, this puts a value on hours saved.'),
   count('wm_advisers','How many advisers serve clients?','This shows how many more households each adviser could serve.')]},
 {id:'accounting',label:'Accounting or CPA firm',pro:true,
  subs:o(['tax','Tax'],['cas','Client accounting or bookkeeping'],['attest','Attest'],['advisory','Advisory'],['mixed','Mixed']),
  counterparties:o(['customer_messages','Messages to clients']),
  tools:['Karbon','Canopy','TaxDome','Financial Cents','CCH Axcess','UltraTax CS','Lacerte','ProConnect','Drake','SurePrep','QuickBooks Online Accountant','Xero','Liscio','SmartVault','Ignition'],
  questions:[
   q('acc_volume','Returns in a season','pick',{opts:o(['lt100','Under 100'],['100_500','100-500'],['500_1500','500-1,500'],['1500_plus','1,500+'])}),
   q('acc_software','Practice management, tax and ledger software','line',{max:200}),
   q('acc_offshore','Do you use offshore staff?','pick',{opts:YN}),
   q('acc_wisp','Do you have a written information security plan (WISP)?','pick',{opts:YN}),
   q('acc_attest','Do you have attest clients?','pick',{opts:YN}),
   count('acc_cas_clients','How many monthly bookkeeping or client accounting clients?','This shows how many more monthly clients your team could take on.',{subs:['cas','mixed']})]},
 {id:'law_pi',label:'Personal injury law',pro:true,
  counterparties:o(['msg_prospects','Messages to prospective clients'],['msg_clients','Messages to clients'],['msg_courts','Messages to courts and opposing counsel']),
  tools:['Filevine','Clio Manage','Clio Grow','CASEpeer','Litify','SmartAdvocate','Needles','MyCase','Lawmatics','Lead Docket','CallRail','Intaker','Smith.ai','Ruby'],
  questions:[
   q('pi_states','States you’re licensed in','line',{max:120}),
   q('pi_case_system','Case management system','line',{max:80}),
   q('pi_intake','How intake and after-hours calls are handled today','line',{max:200}),
   q('pi_leads','New leads a month (a number)','number'),
   q('pi_sign_rate','Share of leads you sign (rough %)','number'),
   q('pi_caseload','Cases per case manager','number'),
   q('pi_buys_leads','Do you buy leads or pay referral fees?','pick',{opts:YN}),
   q('pi_ai_now','Are lawyers at the firm already using AI?','pick',{opts:YN}),
   q('pi_carrier','What your malpractice carrier asks about AI','line',{max:300}),
   count('law_matters','About how many open matters right now?','This shows how many more matters each attorney could carry.',{help:'A count only, never client or matter names.',packs:['law_pi','law_other']}),
   count('law_attorneys','How many attorneys carry those matters?','This shows how many more matters each attorney could carry.',{help:'A count only, never names.',packs:['law_pi','law_other']})]},
 {id:'law_other',label:'Law firm (other practice)',pro:true,
  subs:o(['family','Family'],['estate','Estate'],['immigration','Immigration'],['business','Business'],['litigation','Litigation'],['criminal','Criminal'],['other','Other']),
  counterparties:o(['msg_prospects','Messages to prospective clients'],['msg_clients','Messages to clients'],['msg_courts','Messages to courts and opposing counsel']),
  tools:['Clio','MyCase','PracticePanther','Smokeball','Lawmatics','LEAP','NetDocuments','iManage'],
  questions:[
   q('law_states','States you’re licensed in','line',{max:120}),
   q('law_case_system','Case or practice management system','line',{max:80}),
   q('law_ai_now','Are lawyers at the firm already using AI?','pick',{opts:YN})]},
 {id:'msp',label:'MSP or IT services',pro:true,
  counterparties:o(['msg_end_users','Messages to client end users (ticket notes they can see count)']),
  tools:['ConnectWise PSA','ConnectWise Automate','Autotask','Datto RMM','HaloPSA','Syncro','NinjaOne','N-able','Kaseya VSA','IT Glue','Hudu','Passportal','Rewst','M365 Lighthouse'],
  questions:[
   q('msp_psa','PSA','line',{max:80}),q('msp_rmm','RMM','line',{max:80}),q('msp_docs','Documentation tool','line',{max:80}),
   q('msp_gdap','Do you use Microsoft 365 partner access (GDAP or Lighthouse)?','pick',{opts:YN}),
   q('msp_clients','Client organisations','pick',{opts:o(['lt10','Under 10'],['10_50','10-50'],['50_150','50-150'],['150_plus','150+'])}),
   q('msp_endpoints','Endpoints you manage','pick',{opts:o(['lt500','Under 500'],['500_2500','500-2,500'],['2500_10000','2,500-10,000'],['10000_plus','10,000+'])}),
   q('msp_compliance','Compliance you carry for clients','multi',{opts:o(['hipaa_baa','HIPAA BAAs'],['cmmc','CMMC'],['pci','PCI'],['soc2','SOC 2'],['none','None'])}),
   q('msp_contracts','Do client contracts restrict how you use AI with their data?','pick',{opts:YN}),
   q('msp_mass_change','Do you use tools that change many client systems at once?','pick',{opts:YN}),
   count('msp_tickets','About how many tickets do you close in a month?',VOLUME_WHY)]},
 {id:'manufacturing',label:'Manufacturing',
  subs:o(['job_shop','Job shop or contract machining'],['fabrication','Fabrication'],['process','Process or batch'],['assembly','Assembly or OEM'],['other','Other']),
  tools:['ProShop','JobBOSS²','E2 Shoptech','Epicor Kinetic','Global Shop','Plex','SYSPRO','Infor','Mastercam','Fusion','SolidWorks'],
  questions:[
   q('mf_erp','ERP or MRP, and where quality records live','line',{max:200}),
   q('mf_certs','Certifications','multi',{opts:o(['iso9001','ISO 9001'],['as9100','AS9100'],['iatf16949','IATF 16949'],['iso13485','ISO 13485'],['itar','ITAR registered'],['none','None'])}),
   q('mf_export','Do any drawings or orders carry export-control or CUI markings?','pick',{req:true,opts:YN,why:'If yes, those files stay out of AI tools that aren’t cleared for them.'}),
   q('mf_rfqs','RFQs a month','pick',{opts:o(['lt10','Under 10'],['10_50','10-50'],['50_200','50-200'],['200_plus','200+'])}),
   q('mf_quote_drawings','Do you quote from customer drawings?','pick',{opts:YN}),
   q('mf_defense','Defense or aerospace work?','pick',{opts:YN}),
   q('mf_cad','CAD and CAM tools','line',{max:120})]},
 {id:'construction',label:'Construction or general contracting',
  subs:o(['commercial_gc','Commercial GC'],['residential','Residential builder'],['specialty','Specialty subcontractor'],['design_build','Design-build']),
  counterparties:o(['msg_owners_architects','Contract notices and RFIs to owners and architects'],['msg_subs','Messages to subcontractors'],['msg_homeowners','Messages to homeowners']),
  tools:['Procore','Autodesk Construction Cloud','Buildertrend','Sage 300 CRE','Sage Intacct Construction','Viewpoint Vista','Spectrum','Foundation','Bluebeam','STACK','BuildingConnected','CompanyCam','Raken','SafetyCulture'],
  questions:[
   q('con_projects','Projects running at once','pick',{opts:o(['1_3','1-3'],['4_10','4-10'],['11_30','11-30'],['30_plus','30+'])}),
   q('con_bids','Bids a month','pick',{opts:o(['lt5','Under 5'],['5_20','5-20'],['20_50','20-50'],['50_plus','50+'])}),
   q('con_public','Public works projects?','pick',{opts:YN}),
   q('con_signal','Phone signal on site','pick',{opts:o(['good','Good'],['patchy','Patchy'],['poor','Often none'])}),
   q('con_accounting','Accounting system (and whether it runs on your own server)','line',{max:120}),
   count('con_bid_days','Typical days from bid invitation to submitting your bid','This sets the bid turnaround goal on page 1. Not sure is fine: you measure it in week 1.',{minNum:1,maxNum:365}),
   q('con_union','Are your field crews union?','pick',{opts:o(['yes','Yes'],['some','Some crews'],['no','No']),why:'Union agreements can set rules on new tools and tracking, and your plan marks where to check yours.'}),
   count('con_pm_hours','About how many hours does a PM spend on one project?','This shows how many more projects each project manager could run.',{minNum:1})]},
 {id:'distribution',label:'Wholesale distribution',
  subs:o(['industrial','Industrial or MRO'],['electrical','Electrical'],['plumbing_hvac','Plumbing or HVAC'],['building','Building products'],['foodservice','Foodservice'],['chemicals','Chemicals'],['medical','Medical, dental or pharma'],['auto','Auto parts'],['packaging','Packaging'],['other','Other']),
  tools:['Prophet 21','Epicor Eclipse','Infor SX.e','NetSuite','Acumatica','SAP Business One','DDI Inform','Spruce','Sage 100','Dynamics 365 Business Central','SPS Commerce','TrueCommerce','Cleo'],
  questions:[
   q('dist_erp','ERP','line',{max:80}),
   q('dist_edi','EDI trading partners','pick',{opts:o(['none','None'],['1_10','1-10'],['11_50','11-50'],['50_plus','50+'])}),
   q('dist_portal','Do customers order through a B2B portal?','pick',{opts:YN}),
   q('dist_regulated','Regulated items you carry','multi',{opts:o(['hazmat','Hazmat'],['controlled','Controlled substances'],['food_safety','Food safety'],['medical','Medical devices'],['none','None'])}),
   count('dist_csrs','How many people take orders or quotes?','Page 1 shows order lines per rep a day. If blank, you measure it in week 1.',{help:'Inside sales and customer service reps.'}),
   count('dist_lines','About how many order lines do you ship in a month?',VOLUME_WHY,{help:'Count each line on an order, not each order.'}),
   count('dist_quotes','About how many quotes do you send in a month?',VOLUME_WHY)]},
 {id:'freight',label:'Freight brokerage',
  subs:o(['non_asset','Non-asset'],['asset','Asset-based'],['both','Both']),
  counterparties:o(['msg_shippers','Messages to shippers'],['msg_carriers','Messages to carriers and drivers']),
  tools:['McLeod PowerBroker','Aljex','Turvo','Revenova','Tai','DAT','Truckstop','Highway','MyCarrierPackets','RMIS','Carrier Assure','MacroPoint','Trucker Tools','FourKites','project44'],
  questions:[
   q('fr_modes','Modes','multi',{opts:o(['ftl','Full truckload'],['ltl','LTL'],['reefer','Reefer'],['flatbed','Flatbed'],['intermodal','Intermodal'],['drayage','Drayage'],['other','Other'])}),
   q('fr_loads','Loads a day','pick',{opts:o(['lt10','Under 10'],['10_50','10-50'],['50_200','50-200'],['200_plus','200+'])}),
   q('fr_reps','How reps are split','pick',{opts:o(['split','Separate sales and carrier reps'],['full_cycle','Full-cycle reps'],['mixed','Mixed'])}),
   q('fr_tms','TMS','line',{max:80}),
   q('fr_tms_api','Does your TMS plan include API access?','pick',{opts:YN}),
   q('fr_boards','Load boards','multi',{opts:o(['dat','DAT'],['truckstop','Truckstop'],['other','Other'],['none','None'])}),
   q('fr_onboarding','Carrier onboarding tool','line',{max:80}),
   q('fr_visibility','Tracking or visibility tools','line',{max:120}),
   q('fr_edi','EDI with shippers?','pick',{opts:YN}),
   q('fr_factoring','Do you offer quick pay or use factoring?','pick',{opts:YN}),
   q('fr_fraud','Fraud or double-brokering incidents this year','line',{max:200}),
   q('fr_margin','Typical gross margin per load','pick',{opts:o(['m10','Under 10%'],['m15','10-15%'],['m20','15-20%'],['m20plus','Over 20%'])})]},
 {id:'staffing',label:'Recruiting or staffing',
  subs:o(['light_industrial','Light industrial'],['it','IT'],['healthcare','Healthcare or travel'],['professional','Professional'],['executive','Executive search']),
  counterparties:o(['msg_clients','Messages to clients'],['msg_candidates','Messages to candidates']),
  tools:['Bullhorn','JobAdder','Avionté','Crelate','Loxo','Beeline','SAP Fieldglass','LinkedIn Recruiter'],
  questions:[
   q('st_model','Contract or direct hire','pick',{opts:o(['contract','Contract'],['direct','Direct hire'],['both','Both'])}),
   q('st_locations','Where candidates and roles are (states or countries)','line',{max:120}),
   q('st_ats','ATS and VMS','line',{max:120}),
   q('st_ai_matching','Is your ATS’s built-in AI matching switched on?','pick',{opts:YN}),
   q('st_sourcing','Sourcing channels and LinkedIn seats','line',{max:200}),
   q('st_texting','Texting platform','line',{max:80}),
   q('st_background','Background-check vendor','line',{max:80}),
   q('st_recording','Are calls recorded?','pick',{opts:YN}),
   q('st_reqs','Open reqs per recruiter','number'),
   q('st_commission','Are recruiters paid commission?','pick',{opts:YN}),
   count('st_placements','About how many placements do you make in a month?',VOLUME_WHY)]},
 // Fitness has no coded pack yet: the trade step treats it as an unpacked trade (model questions and the volume count).
 {id:'fitness',label:'Fitness, coaching or wellness',
  subs:o(['fit_trainer','Solo trainer or coach'],['fit_studio','Gym or studio'],['fit_online','Online coaching']),
  tools:['Trainerize','TrueCoach','Everfit','Mindbody','Glofox','Calendly','Acuity Scheduling','Stripe','Square','Zoom','Google Business Profile','Instagram'],
  questions:[]},
 {id:'other',label:'Other',tools:[],questions:[]}
].map(x=>Object.freeze({subs:[],counterparties:null,tools:[],questions:[],safety:false,pro:false,...x})));
export const INDUSTRY_BY_ID=new Map(INDUSTRIES.map(x=>[x.id,x]));
// IF61 (PD95): private equity is a role (the PE operating partner tile), never an industry. An intake saved with the old
// choice reads as Other with the old label kept in the buyer's own words, until they pick the company's own industry.
export const RETIRED_INDUSTRIES=Object.freeze({pe_portfolio:'PE-backed portfolio company'});
/** Safety-critical industries: only these get the after-hours requirement (and, in the Blueprint, the gas/CO lines). */
export const SAFETY_CRITICAL=Object.freeze(INDUSTRIES.filter(x=>x.safety).map(x=>x.id));
