// The module frames (frozen design v7 Part G, Part F, Part E and Part I): what code decides for each buyer before any
// model writes, stored in the publication export as `module_frames` (like the growth frames) so the renderer prints the
// same decisions the checks admitted. Every switch, path, depth, label and fixed line comes from the buyer's own answers
// and the pack; the model never picks them. Pinned words come from server/line-sets.mjs by id, never copied here.
//  - Part G (M2 website kit): on for every business buyer, never individuals; the path (build / keep and grow), the
//    consultant line first for "don't need one", the depth from `channels`, the inside-company one-liner, comparisons and
//    auto-publish off where the industry forbids them, the V15 legal block, and the Home 2 lines. Multi-venture: one site
//    frame per venture, never blended.
//  - Part F (§12 security): list A picked per buyer (F1, V13), the §12 B rows with the cell their comfort level gets
//    (a never-relaxing row stays strict; a company policy turns every relax cell into the policy line), §12 F, M13 and
//    §12 D switches.
//  - Part E (individuals and the personal lane): the plain labels, the children's row (recommended, never a rule), the
//    fixed personal lines, the household kit and, for combined buyers, the lane split.
//  - Part I (other sections): the per-section and module switches.
// moduleFrameIssues() is the admission: a stored frame is used only when it is exactly what code builds from the same
// answers, and every pinned line in it is word for word.
import {line} from './line-sets.mjs';
import {getPack} from './packs.mjs';
import {unsurePick,typeOf,industriesOf,INSIDE_COMPANY_TYPES,regulatedBuyer,hasSite,moveSiteOffered} from '../assets/intake-v2.js';

export const MODULE_FRAMES_VERSION=1;
const str=v=>typeof v==='string'?v.trim():'';
const arr=v=>Array.isArray(v)?v:[];
const raw=a=>a&&typeof a.v2==='object'&&a.v2?a.v2:(a||{});
const L=id=>Object.freeze({id,text:line(id)});
const has=(list,...xs)=>arr(list).some(x=>xs.includes(x));

// Industry groups the design names (F1, F2, Part G item 2 and item 7). Pack ids are the B1-B18 ids.
export const CLIENT_SERVING_PACKS=Object.freeze(['pro_services','law_pi','law_other','accounting','wealth','insurance','staffing','msp','property_mgmt']);
const DEADLINE_PACKS=Object.freeze(['law_pi','law_other','accounting','construction']);
// "Auto-publish is never offered to law, RIA, broker-dealer, insurance or housing"; comparisons are off for those and accounting.
const NO_AUTOPUBLISH_PACKS=Object.freeze(['law_pi','law_other','wealth','insurance','property_mgmt']);
const NO_AUTOPUBLISH_REGIMES=Object.freeze(['legal_privilege','sec_adviser','state_adviser','broker_dealer','insurance','housing']);
const NO_COMPARISON_PACKS=Object.freeze([...NO_AUTOPUBLISH_PACKS,'accounting']);
const NO_COMPARISON_REGIMES=Object.freeze([...NO_AUTOPUBLISH_REGIMES,'tax_practice']);
const COMPLIANCE_PACK_REGIMES=Object.freeze(['sec_adviser','state_adviser','broker_dealer','insurance']);
const EU=Object.freeze(['DE','FR','NL','IE']);
const DASH_HOME_TYPES=Object.freeze(['owner','solo','multi_venture','combined']);
const PAGE_HOMES=Object.freeze(['keep_site','move_site','new_domain','you_decide']);
const MOOD_FIELDS=Object.freeze(['f5','a7','p6','ch5','d6']);
const POLICY_FIELDS=Object.freeze(['ch2_policy','f6_policy','d8_policy']);
const A4_ITEMS=Object.freeze(['policy','use_cases','risk_tiers','vendor_review','logging','training','incidents','human_review']);

const regimes=v=>arr(v.c7b).filter(x=>typeof x==='string'&&x!=='none');
const packsOf=v=>{const t=typeOf(v);if(t==='individual')return ['household'];const ids=industriesOf(v).map(i=>getPack(i).id);return ids.length?ids:[getPack(v.c1b).id];};
const m1On=v=>['agents','mix'].includes(str(v.agents_pref));
const unionOrWary=v=>v.d7==='yes'||MOOD_FIELDS.some(k=>v[k]==='wary');
const companyPolicy=v=>POLICY_FIELDS.some(k=>v[k]==='yes');
// Exported: the kit carries dashboard/ only for a buyer whose answers ask for a page (server/handoff-zip.mjs dashboardFiles).
export const dashboardPage=v=>arr(v.daily_how).includes('own_site')||!!unsurePick(v)||(typeOf(v)==='individual'?v.home_page==='page':DASH_HOME_TYPES.includes(typeOf(v))&&PAGE_HOMES.includes(str(v.dash_home)));
const hasDomain=v=>dashboardPage(v)||(typeOf(v)!=='individual'&&(DASH_HOME_TYPES.includes(typeOf(v))||hasSite(v)));
const clientServing=v=>packsOf(v).some(p=>CLIENT_SERVING_PACKS.includes(p));

// ---- Part G: M2 website search and content ---------------------------------------------------------------------
const pageTypes=(packId,comparisons,local)=>packId==='manufacturing'?['capabilities','materials','certifications','equipment']
 :packId==='distribution'?['product data','categories','applications']
 :['services',...(local?['locations']:[]),'customer questions',...(comparisons?['comparisons']:[])];
function siteFrame(v,{venture=null,packId,siteHas}){
 const rg=regimes(v),local=has(v.channels,'maps');
 const comparisons=!NO_COMPARISON_PACKS.includes(packId)&&!has(rg,...NO_COMPARISON_REGIMES);
 const autoPublish=!NO_AUTOPUBLISH_PACKS.includes(packId)&&!has(rg,...NO_AUTOPUBLISH_REGIMES);
 const keep=siteHas==='yes';
 return {for:venture,site_has:siteHas||null,path:keep?'keep_and_grow':'build',
  // The consultant line prints first, then the Build path in full, then "no site" with its tradeoff.
  consultant_line:siteHas==='no_need'?L('m2_consultant_line'):null,no_site_option:siteHas==='no_need',
  // Keep and grow: the 8-expert scorecard from the consented site read (the overhaul switches on when it finds weak
  // spots), or the same scorecard as a 20-minute self-check with no read consent.
  scorecard:keep?(v.site_read_consent===true?'site_read':'self_check'):null,
  comparisons,auto_publish:autoPublish,page_types:pageTypes(packId,comparisons,local),
  schema_types:[local?'LocalBusiness':'Organization','WebSite','BreadcrumbList','Service','FAQPage',...(packId==='distribution'?['Product']:[])],
  gbp:local};
}
export function websiteFrame(answers={}){
 const v=raw(answers),t=typeOf(v);
 if(t==='individual'||t==='unknown')return null; // individuals are never told they need a site
 const inside=INSIDE_COMPANY_TYPES.includes(t);
 const depth=has(v.channels,'search','maps')?'full':'half_page';
 let sites;
 if(t==='multi_venture'){
  const ind=new Map(arr(v.mv1).map(r=>[str(r?.nick),r?.industry]));
  sites=arr(v.site_by_venture).filter(r=>str(r?.venture)).map(r=>siteFrame(v,{venture:str(r.venture).slice(0,60),packId:getPack(ind.get(str(r.venture))).id,siteHas:str(r.has)}));
 }else sites=[siteFrame(v,{packId:packsOf(v)[0],siteHas:str(v.site_has)})];
 return {mode:inside?'marketing_team':'kit',
  // Inside-company types: M2, the three paths and the channels table as one line; the full kit in the Workbook appendix.
  marketing_team_line:inside?L('m2_marketing_team_line'):null,kit_in:inside?'workbook_appendix':'blueprint',
  depth,portfolio_page:depth==='half_page'&&(has(v.channels,'bids','referrals','partners')||packsOf(v).includes('pro_services')),
  // Solos, and any full kit (which passes 4 pages), open with the half-page "do these 3 things".
  opener_three_things:t==='solo'||depth==='full',
  repurposing_loop:t==='solo'&&has(v.content_publish,'social','newsletter'),
  channels_table:true,content_engine_minutes:90,
  llms_txt_label:'optional, cheap, unproven', // Part G item 3 (a label, not a V25 pinned line)
  legal_lines:['website_privacy_policy_line','website_tracking_consent_line','website_accessibility_line'].map(L),
  home2_lines:v.dash_home==='move_site'&&moveSiteOffered(v)?['licensed_assets_line','privacy_notice_update_line'].map(L):[],
  sites};
}

// ---- Part F: §12 security plan --------------------------------------------------------------------------------
// §12 B rows: [id, risk, strict, balanced, convenience]; null = "—" or "Not offered: never relaxes" (the row stays strict).
// Cells are the F2 words; a cell F2 marks "unchanged" carries the earlier design's words (v2 §12 B), with v7's changes.
const ROW=(id,risk,strict,balanced,convenience)=>Object.freeze({id,risk,strict,balanced,convenience});
// The row follows the buyer's own c7a answer for children (trial 14 Dec 2026: a fixed "fine in a family or consumer
// account" cell contradicted a buyer who allowed children's details only in approved tools): never → the strict cell
// and it never relaxes; approved → only the approved tools, at every level below strict; fine or unanswered → as before.
const CHILD_STRICT='Don’t put children’s names, photos or schools into saved instructions or AI memory; roles in anything shared outside the family.';
const CHILD_APPROVED='Only in the AI tools you approved, with training off, nothing about children saved to AI memory (turn memory off, or delete any note it saves), and no third-party add-ons.';
function childRow(v){
 const a=v.c7a&&typeof v.c7a==='object'?v.c7a.children:undefined;
 if(a==='never')return ROW('childrens_details','Children’s details',CHILD_STRICT,null,null);
 if(a==='approved')return ROW('childrens_details','Children’s details',CHILD_STRICT,CHILD_APPROVED,CHILD_APPROVED);
 return ROW('childrens_details','Children’s details',CHILD_STRICT,
  'Fine in a family or consumer account with training off, nothing about children saved to AI memory (turn memory off, or delete any note it saves), and no third-party add-ons.',
  'Names in memory. Tradeoff: they can surface in later answers and in any shared history.');
}
function rowsB(v){
 const t=typeOf(v),business=t!=='individual',rows=[
  ROW('browser_agents','Browser agents','A separate computer login (OS user) or a dedicated VM / cloud browser, with no email, banking, payroll or admin sessions.','A separate browser profile with no email or banking.','Main browser with approval on every submit. Tradeoff: a malicious page can steer the agent toward anything you are signed into.'),
  ROW('agent_identity','Agent identity and licenses','Each agent gets its own non-human identity (service principal, app registration or scoped API token), set up within the vendor’s terms. A named seat only where the vendor requires one, and then its license cost is in §8.','If anything runs on its own, one separate account for your automations, with only the access each job needs.','Agents act through your login. Tradeoff: its log mixes with yours and you can’t revoke it alone.'),
 ];
 if(arr(v.t8).length)rows.push(ROW('connectors','Connectors and plug-ins','Only first-party connectors or ones your admin approved, read-only scopes, version pinned, reviewed quarterly.','Known publisher, read scopes, removed when unused.','Any listed connector. Tradeoff: a connector holds a live key to your data, and its publisher can change it.'));
 rows.push(ROW('payment_identity_changes','Payment and identity changes','Phone-verify to a number on file; no AI writes the change.',null,null));
 if(clientServing(v))rows.push(ROW('clients_data','Your clients’ data','One workspace or Project per client; client data only on tools your contracts and any BAA allow.','One workspace with per-client folders; no prompt pulls more than one client.',null));
 if(dashboardPage(v))rows.push(ROW('cloudflare_account','Your Cloudflare account and any deploy token',`${line('cloudflare_account_protect')} Two-step with an authenticator app or security key, never SMS; recovery codes in the password manager; a second admin only by full address; no Global API Key is ever created; a deploy token, if the technology path needs one, is scoped to exactly Workers Scripts edit, Workers Routes edit on that one zone, D1 edit and Workers KV edit, with no DNS, Access, registrar or account-settings permission; kept in the tool’s secret store, never pasted in chat; deleted by you at the end of step 6. ${line('cloudflare_never_give')}`,null,null));
 // The comfort table sets floors and never states its own schedule or drops a check the plan names (paid run 3e81cc9,
 // 20 Dec 2026: 'Real data from week 2' and 'internal drafts go without' contradicted a plan that waits for IT and Legal and
 // has a named person sign every output).
 if(business)rows.push(ROW('customer_data','Customer data in AI','Approved-only categories use only the tools you approved under confidentiality terms (the vertical tool inside its security boundary, or an enterprise tier with training off), with made-up examples while testing.','Real data only in the tools you approved, and only what your data rules allow; anything they keep out comes out first.','“Never” categories are not offered. Export-controlled data never goes into a commercial tier.'));
 // Part E2 / F1: children leave list A and become a recommended row, never a hard rule.
 if(['individual','combined'].includes(t)||(v.c7a&&typeof v.c7a==='object'&&Object.hasOwn(v.c7a,'children')))rows.push(childRow(v));
 rows.push(ROW('approvals','Approvals','An approval step on every workflow that sends, posts or changes a record.',business?'Your approval on customer-facing and money workflows; every check or sign-off the plan names for a person still applies.':'Your approval on anything that sends a message or moves money; every check the plan names still applies.','Spot-check 1 in 10. Tradeoff: on average about 10 runs pass before a check catches a repeating error, and sometimes many more.'));
 if(business&&unionOrWary(v))rows.push(ROW('measuring_people','Measuring people','Team-level, anonymous counts only; agree any measurement of individual work with labour representatives first.',null,null));
 const level=['strict','balanced','convenience'].includes(v.security_level)?v.security_level:'balanced',policy=companyPolicy(v);
 return rows.map(r=>{const cell=r[level],never=r.balanced===null&&r.convenience===null;
  const applied=level==='strict'||never?r.strict:policy?line('company_policy_relax_cell'):cell??r.strict;
  return {id:r.id,risk:r.risk,level,applied,never_relaxes:never||(cell===null&&level!=='strict')};});
}
/** F1 list A for this buyer, beyond the lines every buyer gets (blueprint-notices.mjs NEVER_RELAX_EVERY). */
export function neverRelaxFor(answers={}){
 const v=raw(answers),out=[];
 if(clientServing(v)||(v.c7a&&typeof v.c7a==='object'&&Object.hasOwn(v.c7a,'client_files')&&v.c7a.client_files!=='fine'))out.push('never_relax_11_client_lane');
 if(regimes(v).includes('export_control'))out.push('never_relax_12_export');
 if(packsOf(v).some(p=>DEADLINE_PACKS.includes(p)))out.push('never_relax_13_deadlines');
 if(hasDomain(v))out.push('never_relax_15_domain');
 if(packsOf(v).includes('msp'))out.push('msp_rmm_never_relax');
 return out.map(L);
}
export function securityFrame(answers={}){
 const v=raw(answers),t=typeOf(v),rg=regimes(v),packs=packsOf(v);
 const a4=arr(v.a4),m13=['ai_leader','technology','division','pe'].includes(t)||(a4.length>0&&A4_ITEMS.some(x=>!a4.includes(x)))||rg.length>0;
 const sectionD=packs.includes('msp')||rg.length>0;
 return {level:['strict','balanced','convenience'].includes(v.security_level)?v.security_level:'balanced',
  never_relax:neverRelaxFor(v),rows_b:rowsB(v),
  // §12 F "When something goes wrong", every buyer, plus the V13 lost-phone step.
  // A household reads its own step 4: HIPAA, GLBA and Reg S-P are business statutes.
  incident:['f3_step_1','f3_step_2','f3_step_3',t==='individual'?'f3_step_4_household':'f3_step_4','f3_step_5','lost_phone_line'].map(L),
  household:t==='individual'?{agent_accounts:m1On(v)}:null,
  m13:m13?{folder:'governance/',parts:['acceptable_use_policy','use_case_register','new_use_case_form','incident_path','adoption'],
   frameworks:['NIST AI RMF','ISO 42001',...(EU.includes(v.c3_country)?['EU AI Act']:[])],vendor_model_inventory:true,identity_register:true,
   org_rollout:['ai_leader','technology','division'].includes(t),
   compliance_pack:has(rg,...COMPLIANCE_PACK_REGIMES)||packs.some(p=>['wealth','insurance'].includes(p)),
   wisp_addendum:packs.includes('accounting')||rg.includes('tax_practice')}:null,
  section_d:sectionD?{integration_table:true,ci_gates:t==='technology'?'harness_choice':'checklist',misuse_eval_rows:2,eval_rows_per_card:5}:null};
}

// ---- Part E: individuals and the personal lane ----------------------------------------------------------------
export const PLAIN_OPTIONS=Object.freeze({buy:'Use an app',configure:'Set up what you have',build:'Build (rare)',hybrid:'Mix'});
export const PLAIN_FIELDS=Object.freeze({owner:'Who does it',stop_rule:'When to stop using it',checked_by:'Who double-checks',seat:'plan'});
export function individualFrame(answers={}){
 const v=raw(answers),t=typeOf(v);
 if(t!=='individual'&&t!=='combined')return null;
 const tools=arr(v.c8).filter(x=>typeof x==='string'&&x!=='none');
 return {options:PLAIN_OPTIONS,fields:PLAIN_FIELDS,build_only_when_needed:true,agent_explainer:m1On(v),
  children_row:'recommended',lines:['employer_ai_family_line','other_adults_consent'].map(L),
  c12_default:t==='individual'?'1_2':null,money_cards:'buy_first',
  // The kit's real top level (handoff-zip.mjs REQUIRED_FILES and its workflows/ folder; a test ties them), never a
  // separate list: an old list here (README.md, my-ai-rules.txt) told the checker the workflows folder did not exist.
  kit:{files:['START-HERE.md','your-ai-system/','workflows/','governance/rules.md'],no_env_example:true,no_git_pipeline:true},
  combined:t==='combined'?{lanes:['business','personal','shared'],shared_split_step:true,personal_events_box:L('personal_events_box'),
   admin_row:str(v.cb4)||(v.c11b==='other'?str(v.c11b_role)||'someone else':'you'),staff_errands_note:true,rules_files:['rules.md','rules-personal.md']}:null};
}

// ---- Part I: the other section and module switches --------------------------------------------------------------
const CAPACITY_BY_BILLING=Object.freeze({fixed:'margin',hourly:'capacity_to_resell',contingency:'files_per_case_manager'});
export function modulesFrame(answers={}){
 const v=raw(answers),t=typeOf(v),packs=packsOf(v),rg=regimes(v);
 if(t==='individual')return null;
 const regulated=regulatedBuyer(v)||packs.some(p=>['law_pi','law_other','accounting','wealth','insurance','health_practice'].includes(p));
 const units=t==='division'||(t==='owner'&&['2_3','4_10','11_plus'].includes(str(v.o6_locations)));
 return {finished_work:{ai_use_paragraph:t==='solo'&&packs.includes('pro_services'),wisp_addendum:packs.includes('accounting'),insurance_coverage_line:packs.includes('insurance')},
  cards:{review_minutes:regulated?2:0,per_unit_tools:t==='division'},
  dashboard:{holdco_view:t==='multi_venture',per_person_metrics:!unionOrWary(v),shop_floor_board_option:packs.includes('manufacturing')},
  costs:{capacity_by_billing:arr(v.billing).map(b=>CAPACITY_BY_BILLING[b]).filter(Boolean),solo_client_line:t==='solo',business_share_only:t==='combined'},
  m6:t==='multi_venture'?{stack_across_companies:true,shared_half_page:true,
   separate_tenant:arr(v.mv1).filter(r=>str(r?.nick)&&(str(r?.regulated)||str(r?.partner))).map(r=>str(r.nick).slice(0,60))}:null,
  m7:units?{wave_table:true,unit_lead_brief:true,per_unit_capacity:true,union_line:v.d7==='yes'}:null,
  m10:{memo:t==='pe',it_precheck:['champion','functional','division','ai_leader'].includes(t),compliance_pack:has(rg,...COMPLIANCE_PACK_REGIMES)||packs.some(p=>['wealth','insurance'].includes(p)),champion_pre_intake:t==='champion'},
  m11:packs.includes('msp')||rg.length>0,
  handover_folders:['your-ai-system/','your-ai-system/skills/','dashboard/','website/','grow/','workflows/','templates/','ready-to-send/',...(securityFrame(v).m13?['governance/']:[])]};
}

export function moduleFrames(answers={}){
 return {version:MODULE_FRAMES_VERSION,website:websiteFrame(answers),security:securityFrame(answers),individual:individualFrame(answers),modules:modulesFrame(answers)};
}

// Admission: the stored frame must be exactly what code builds from these answers, and every {id,text} in it must be
// the pinned line word for word. Returns findings; an empty list is the only pass.
export function moduleFrameIssues(frames,answers={}){
 const out=[];
 if(!frames||typeof frames!=='object'||frames.version!==MODULE_FRAMES_VERSION)return ['module frames: missing or wrong version'];
 const walk=(x,at)=>{if(Array.isArray(x))x.forEach((y,i)=>walk(y,`${at}[${i}]`));else if(x&&typeof x==='object'){
  if(typeof x.id==='string'&&typeof x.text==='string'){let want=null;try{want=line(x.id);}catch{out.push(`${at}: unknown pinned line ${x.id}`);return;}if(x.text!==want)out.push(`${at}: pinned line ${x.id} is not word for word`);}
  for(const [k,y] of Object.entries(x))walk(y,`${at}.${k}`);}};
 walk(frames,'module_frames');
 if(JSON.stringify(frames)!==JSON.stringify(moduleFrames(answers)))out.push('module frames: not what code builds from these answers');
 return out;
}
