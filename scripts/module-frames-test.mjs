import {REQUIRED_FILES} from '../server/handoff-zip.mjs';
// The module frames (frozen design v7 Part G, F, E, I; P4 step 7 part 4): code decides every switch, path, label and
// fixed line from the buyer's answers; the export stores the frame; the renderer prints the security plan from it; a
// frame that is not exactly what code builds, or whose pinned words changed, is refused.
import assert from 'node:assert/strict';
import {moduleFrames,moduleFrameIssues,websiteFrame,securityFrame,individualFrame,modulesFrame,neverRelaxFor,PLAIN_OPTIONS,PLAIN_FIELDS} from '../server/module-frames.mjs';
import {line} from '../server/line-sets.mjs';
import {neverRelaxLines,noticeFindings,notices} from '../server/blueprint-notices.mjs';
import {laneData} from '../server/blueprint-lanes.mjs';
import {publicationExport} from '../server/assessment-exports.mjs';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {fixturePublication} from './render-fixture-data.mjs';

const base={c3_country:'US',security_level:'balanced',c7b:['none'],c8:['chatgpt_plus']};
const A=x=>({...base,...x});
const ids=list=>list.map(l=>l.id);
const row=(f,id)=>f.rows_b.find(r=>r.id===id);

// ---- Part G: the website kit ----------------------------------------------------------------------------------
{assert.equal(websiteFrame(A({c1:'individual',site_has:'no_need'})),null,'individuals are never told they need a site');
 const nn=websiteFrame(A({c1:'owner',c1b:'home_services',site_has:'no_need',channels:['maps','referrals']})).sites[0];
 assert.equal(nn.path,'build');assert.equal(nn.consultant_line.text,line('m2_consultant_line'),'"don\'t need one": the consultant line prints first');
 assert.equal(nn.no_site_option,true,'their choice (no site) stays an option');
 const want=websiteFrame(A({c1:'owner',c1b:'home_services',site_has:'want',channels:['maps']})).sites[0];
 assert.equal(want.path,'build');assert.equal(want.consultant_line,null,'"want one" gets no consultant line');
 const keep=websiteFrame(A({c1:'owner',c1b:'home_services',site_has:'yes',channels:['maps']})).sites[0];
 assert.equal(keep.path,'keep_and_grow');assert.equal(keep.scorecard,'self_check','no read consent: the 20-minute self-check');
 assert.equal(websiteFrame(A({c1:'owner',c1b:'home_services',site_has:'yes',site_read_consent:true})).sites[0].scorecard,'site_read');
 assert.ok(keep.gbp&&keep.page_types.includes('locations')&&keep.schema_types.includes('LocalBusiness'),'a Maps channel gets the GBP block, location pages and LocalBusiness');
 assert.ok(!keep.schema_types.includes('Speakable'),'V15: the schema list drops Speakable');}
// Inside-company types: one line, the kit in the Workbook appendix.
{const f=websiteFrame(A({c1:'functional',c1b:'distribution',site_has:'yes'}));
 assert.equal(f.mode,'marketing_team');assert.equal(f.marketing_team_line.text,line('m2_marketing_team_line'));assert.equal(f.kit_in,'workbook_appendix');
 const o=websiteFrame(A({c1:'owner',c1b:'distribution',site_has:'yes'}));assert.equal(o.mode,'kit');assert.equal(o.marketing_team_line,null);
 assert.ok(o.sites[0].page_types.includes('product data')&&o.sites[0].schema_types.includes('Product'),'distribution: product pages and Product schema');}
// Depth from channels; solos open with "do these 3 things"; the repurposing loop for solo publishers.
{const full=websiteFrame(A({c1:'owner',c1b:'home_services',site_has:'yes',channels:['search']}));
 assert.equal(full.depth,'full');assert.equal(full.opener_three_things,true);
 const half=websiteFrame(A({c1:'owner',c1b:'construction',site_has:'yes',channels:['bids']}));
 assert.equal(half.depth,'half_page');assert.equal(half.portfolio_page,true,'bid-driven: the capabilities page');assert.equal(half.opener_three_things,false);
 const solo=websiteFrame(A({c1:'solo',c1b:'pro_services',site_has:'yes',channels:['referrals'],content_publish:['newsletter']}));
 assert.equal(solo.opener_three_things,true,'solo: the half-page opener, no team steps up front');assert.equal(solo.repurposing_loop,true);
 assert.equal(websiteFrame(A({c1:'owner',c1b:'pro_services',site_has:'yes',content_publish:['newsletter']})).repurposing_loop,false,'the repurposing loop is for solos');}
// Comparisons and auto-publish where the industry forbids them.
{const law=websiteFrame(A({c1:'owner',c1b:'law_pi',site_has:'yes'})).sites[0],cpa=websiteFrame(A({c1:'owner',c1b:'accounting',site_has:'yes'})).sites[0],hvac=websiteFrame(A({c1:'owner',c1b:'home_services',site_has:'yes'})).sites[0];
 assert.equal(law.comparisons,false);assert.equal(law.auto_publish,false);assert.ok(!law.page_types.includes('comparisons'));
 assert.equal(cpa.comparisons,false,'accounting: comparisons off');assert.equal(cpa.auto_publish,true,'accounting keeps the auto-publish option');
 assert.equal(hvac.comparisons,true);assert.equal(hvac.auto_publish,true);assert.ok(hvac.page_types.includes('comparisons'));
 const ria=websiteFrame(A({c1:'owner',c1b:'other',site_has:'yes',c7b:['sec_adviser']})).sites[0];assert.equal(ria.auto_publish,false,'an SEC adviser in any industry: no auto-publish');}
// Multi-venture: one site frame per venture, each from its own industry, never blended.
{const mv=websiteFrame(A({c1:'multi_venture',mv1:[{nick:'Northside Bakery',industry:'other'},{nick:'Lakeview Law',industry:'law_other'}],site_by_venture:[{venture:'Northside Bakery',has:'yes'},{venture:'Lakeview Law',has:'want'}]}));
 assert.deepEqual(mv.sites.map(s=>[s.for,s.path,s.comparisons]),[['Northside Bakery','keep_and_grow',true],['Lakeview Law','build',false]]);}
// The V15 legal block word for word, and the Home 2 lines only on a site move.
{const f=websiteFrame(A({c1:'owner',c1b:'home_services',site_has:'yes',site_platform:'squarespace',dash_home:'move_site'}));
 assert.deepEqual(f.legal_lines.map(l=>l.text),['website_privacy_policy_line','website_tracking_consent_line','website_accessibility_line'].map(line));
 assert.deepEqual(ids(f.home2_lines),['licensed_assets_line','privacy_notice_update_line']);
 assert.deepEqual(websiteFrame(A({c1:'owner',c1b:'home_services',site_has:'yes',dash_home:'keep_site'})).home2_lines,[]);}

// ---- Part F: the security plan --------------------------------------------------------------------------------
// List A for everyone prints with the notices (and the R4 read-back requires it).
{assert.deepEqual(ids(neverRelaxLines()),['never_relax_1_pay_change','never_relax_messages_not_instructions','access_codes_line']);
 const all=notices({customer:'TEST Co',releaseDate:'12 December 2026',version:'v1',blueprintId:'BP-2222-2222-2222',contact:'help@example.com'});
 const text=all.map(n=>n.text).join('\n')+'\n'+neverRelaxLines().filter(l=>l.id!=='never_relax_1_pay_change').map(l=>l.text).join('\n');
 assert.ok(noticeFindings(text,all).some(f=>f.id==='never_relax_1_pay_change'),'a Blueprint without the money-move line is refused');}
// List A items that depend on the answers.
{assert.deepEqual(ids(neverRelaxFor(A({c1:'owner',c1b:'law_pi'}))),['never_relax_11_client_lane','never_relax_13_deadlines','never_relax_15_domain']);
 assert.ok(ids(neverRelaxFor(A({c1:'owner',c1b:'manufacturing',c7b:['export_control']}))).includes('never_relax_12_export'));
 assert.ok(ids(neverRelaxFor(A({c1:'owner',c1b:'msp'}))).includes('msp_rmm_never_relax'));
 assert.deepEqual(ids(neverRelaxFor(A({c1:'individual'}))),[],'a household with no page: no client, deadline or domain item');
 assert.deepEqual(ids(neverRelaxFor(A({c1:'individual',home_page:'page'}))),['never_relax_15_domain']);
 assert.ok(!ids(neverRelaxFor(A({c1:'owner',c1b:'home_services'}))).includes('never_relax_11_client_lane'),'not client-serving: no client lane item');
 for(const l of neverRelaxFor(A({c1:'owner',c1b:'law_pi'})))assert.equal(l.text,line(l.id));}
// §12 B: the cell the comfort level gets; a never-relaxing row stays strict; a company policy fills every relax cell.
{const conv=securityFrame(A({c1:'owner',c1b:'home_services',security_level:'convenience',dash_home:'keep_site'}));
 const pay=row(conv,'payment_identity_changes');assert.equal(pay.never_relaxes,true);assert.match(pay.applied,/^Phone-verify/,'payment changes never relax, even at convenience-first');
 assert.match(row(conv,'approvals').applied,/Spot-check 1 in 10/);
 assert.ok(row(conv,'cloudflare_account').applied.includes(line('cloudflare_account_protect'))&&row(conv,'cloudflare_account').applied.includes(line('cloudflare_never_give')),'the Cloudflare row carries both pinned lines');
 // Paid run 3e81cc9 (20 Dec 2026): the balanced cells set floors and defer to the plan, never a schedule of their own.
 {const bal=securityFrame(A({c1:'division',c1b:'manufacturing',security_level:'balanced'}));
  assert.doesNotMatch(row(bal,'customer_data').applied,/week \d/,'no week of its own for real data');assert.match(row(bal,'customer_data').applied,/your data rules/);assert.doesNotMatch(row(bal,'customer_data').applied,/data-use step|see First five weeks/i,'the row points at no step the plan does not have');
  assert.doesNotMatch(row(bal,'approvals').applied,/go without/,'never drops a check the plan names');}
 const strict=securityFrame(A({c1:'owner',c1b:'home_services',security_level:'strict'}));assert.match(row(strict,'approvals').applied,/every workflow/);
 assert.equal(row(strict,'cloudflare_account'),undefined,'no dashboard page: no Cloudflare row');
 const ch=securityFrame(A({c1:'champion',c1b:'distribution',ch2_policy:'yes',security_level:'balanced'}));
 assert.equal(row(ch,'approvals').applied,line('company_policy_relax_cell'),'company policy: every relax cell reads the policy line');
 assert.match(row(ch,'payment_identity_changes').applied,/^Phone-verify/,'a policy never relaxes a never-relax row');
 assert.ok(row(securityFrame(A({c1:'owner',c1b:'law_other'})),'clients_data'),'client-serving: the clients\' data row');
 assert.ok(row(securityFrame(A({c1:'division',c1b:'manufacturing',d6:'wary'})),'measuring_people'),'a wary team: team-level counts only');
 const kid=securityFrame(A({c1:'individual'}));assert.ok(row(kid,'childrens_details'),'children: a recommended §12 B row');
 assert.ok(!kid.never_relax.some(l=>/child/i.test(l.text)),'children are never a never-relax item');
 assert.ok(!row(kid,'customer_data'),'a household has no customer-data row');
 // The children's row follows the buyer's own answer (trial 14 Dec 2026): approved tools only never reads "fine in a consumer account".
 const kidA=row(securityFrame(A({c1:'individual',c7a:{children:'approved'}})),'childrens_details');
 assert.doesNotMatch(kidA.applied,/consumer/i,'approved-only children: no consumer-account cell');assert.match(kidA.applied,/approved/i);
 const kidN=row(securityFrame(A({c1:'individual',security_level:'convenience',c7a:{children:'never'}})),'childrens_details');
 assert.match(kidN.applied,/Don’t put children’s names/);assert.equal(kidN.never_relaxes,true,'never children: the row never relaxes');
 assert.match(row(securityFrame(A({c1:'individual',c7a:{children:'fine'}})),'childrens_details').applied,/family or consumer account/,'fine: as before');}
// §12 F, every buyer, word for word, plus the lost-phone step.
{for(const t of ['owner','individual','technology']){const f=securityFrame(A({c1:t}));
  assert.deepEqual(f.incident.map(l=>l.text),['f3_step_1','f3_step_2','f3_step_3',t==='individual'?'f3_step_4_household':'f3_step_4','f3_step_5','lost_phone_line'].map(line));}}
// M13 and §12 D switches.
{const ai=securityFrame(A({c1:'ai_leader',c1b:'other',c3_country:'DE'}));assert.ok(ai.m13&&ai.m13.org_rollout);assert.ok(ai.m13.frameworks.includes('EU AI Act'));
 assert.equal(securityFrame(A({c1:'owner',c1b:'home_services'})).m13,null,'an owner with no regime and no A4 answers: no M13');
 assert.ok(securityFrame(A({c1:'owner',c1b:'other',c7b:['broker_dealer']})).m13.compliance_pack);
 assert.ok(securityFrame(A({c1:'owner',c1b:'accounting',c7b:['tax_practice']})).m13.wisp_addendum);
 assert.ok(!securityFrame(A({c1:'ai_leader',c1b:'other'})).m13.frameworks.includes('EU AI Act'),'a US buyer: no EU AI Act column');
 assert.equal(securityFrame(A({c1:'technology',c1b:'other',c7b:['pci']})).section_d.ci_gates,'harness_choice','a technology buyer may pick the harness');
 assert.equal(securityFrame(A({c1:'owner',c1b:'msp'})).section_d.ci_gates,'checklist','MSP: §12 D whatever the buyer type');
 assert.equal(securityFrame(A({c1:'owner',c1b:'home_services'})).section_d,null);}

// ---- Part E: individuals and the personal lane ------------------------------------------------------------------
{const f=individualFrame(A({c1:'individual',c8:['chatgpt_plus','claude_pro']}));
 assert.deepEqual(Object.values(PLAIN_OPTIONS),['Use an app','Set up what you have','Build (rare)','Mix']);assert.equal(PLAIN_FIELDS.seat,'plan');
 assert.equal(f.c12_default,'1_2');for(const k of f.kit.files)assert.ok(REQUIRED_FILES.includes(k)||k==='workflows/'||REQUIRED_FILES.some(r=>r.startsWith(k)),`the frame names ${k}, which the real kit does not ship`);
 assert.deepEqual(f.lines.map(l=>l.text),[line('employer_ai_family_line'),line('other_adults_consent')]);
 assert.equal(f.combined,null);assert.equal(individualFrame(A({c1:'owner'})),null,'no Part E frame for an owner');
 const cb=individualFrame(A({c1:'combined',cb4:'Office manager'}));
 assert.equal(cb.combined.personal_events_box.text,line('personal_events_box'));assert.deepEqual(cb.combined.rules_files,['rules.md','rules-personal.md']);
 assert.equal(cb.combined.admin_row,'Office manager');assert.equal(cb.c12_default,null);}

// ---- Part I: section and module switches -----------------------------------------------------------------------
{assert.equal(modulesFrame(A({c1:'individual'})),null);
 assert.equal(modulesFrame(A({c1:'pe',c1b:'other'})).m10.memo,true,'PE: the M10 memo');
 const dv=modulesFrame(A({c1:'division',c1b:'manufacturing',d7:'yes'}));assert.ok(dv.m7&&dv.m7.union_line&&dv.cards.per_unit_tools);assert.equal(dv.dashboard.per_person_metrics,false);
 assert.ok(modulesFrame(A({c1:'owner',c1b:'home_services',o6_locations:'4_10'})).m7,'an owner with 4-10 locations gets M7');
 assert.equal(modulesFrame(A({c1:'owner',c1b:'home_services',o6_locations:'1'})).m7,null);
 const mv=modulesFrame(A({c1:'multi_venture',mv1:[{nick:'Northside Bakery',industry:'other'},{nick:'Lakeview Rentals',industry:'property_mgmt',partner:'yes'}]}));
 assert.deepEqual(mv.m6.separate_tenant,['Lakeview Rentals'],'a co-owned venture defaults to its own tenant');assert.equal(mv.dashboard.holdco_view,true);
 assert.equal(modulesFrame(A({c1:'owner',c1b:'law_pi'})).cards.review_minutes,2,'regulated cards subtract review time');
 assert.equal(modulesFrame(A({c1:'owner',c1b:'home_services'})).cards.review_minutes,0);
 assert.equal(modulesFrame(A({c1:'solo',c1b:'pro_services'})).finished_work.ai_use_paragraph,true);
 assert.deepEqual(modulesFrame(A({c1:'owner',c1b:'law_pi',billing:['hourly','contingency']})).costs.capacity_by_billing,['capacity_to_resell','files_per_case_manager']);
 assert.ok(modulesFrame(A({c1:'ai_leader',c1b:'other'})).handover_folders.includes('governance/'),'M13 on: governance/ in the handover');
 assert.ok(!modulesFrame(A({c1:'owner',c1b:'home_services'})).handover_folders.includes('governance/'));
 assert.equal(modulesFrame(A({c1:'champion',c1b:'other'})).m10.champion_pre_intake,true);}

// ---- Admission ------------------------------------------------------------------------------------------------
{const a=A({c1:'owner',c1b:'law_pi',site_has:'yes',dash_home:'keep_site'}),f=moduleFrames(a);
 assert.deepEqual(moduleFrameIssues(f,a),[],'code-built frames pass');
 const words=structuredClone(f);words.security.incident[1].text='Revoke its key.';
 assert.ok(moduleFrameIssues(words,a).some(x=>/f3_step_2 is not word for word/.test(x)),'a pinned line edited in the frame is refused');
 const flip=structuredClone(f);flip.website.sites[0].comparisons=true;
 assert.ok(moduleFrameIssues(flip,a).some(x=>/not what code builds/.test(x)),'comparisons switched on for a law firm is refused');
 assert.deepEqual(moduleFrameIssues({...f,version:0},a),['module frames: missing or wrong version']);
 assert.deepEqual(moduleFrameIssues(null,a),['module frames: missing or wrong version']);}
// The publication export keeps an admitted frame and drops a tampered one; lanes keep each part in its own lane.
{const {pub,answers}=await fixturePublication();
 const good=await publicationExport({...pub,export_json:{...pub.export_json,module_frames:moduleFrames(answers)}},answers);
 assert.deepEqual(good.module_frames,moduleFrames(answers),'the export stores the admitted frame');
 const bad=structuredClone(moduleFrames(answers));bad.security.level='convenience';
 assert.equal((await publicationExport({...pub,export_json:{...pub.export_json,module_frames:bad}},answers)).module_frames,undefined,'a frame code did not build is never exported');
 const cb=A({c1:'combined',c1b:'home_services',site_has:'yes'}),data={sections:{},module_frames:moduleFrames(cb)};
 const biz=laneData(data,'business'),per=laneData(data,'personal');
 assert.equal(biz.module_frames.individual,null);assert.ok(biz.module_frames.website);
 assert.equal(per.module_frames.website,null);assert.equal(per.module_frames.modules,null);assert.ok(per.module_frames.individual);}
// The renderer prints the security plan from the stored frame.
{const law=A({c1:'owner',c1b:'law_pi',site_has:'yes',dash_home:'keep_site'});
 const {data,answers}=await fixturePublication();
 const vols=blueprintVolumes({...data,module_frames:moduleFrames(law)},{answers,preparedFor:'TEST Co'});
 const h=vols.blueprint.html.replace(/&#39;/g,"'").replace(/&quot;/g,'"').replace(/&amp;/g,'&');
 assert.ok(h.includes('Your security plan'),'the Blueprint carries the security plan');
 for(const id of ['never_relax_11_client_lane','never_relax_13_deadlines','f3_step_1','f3_step_5','lost_phone_line'])assert.ok(h.includes(line(id)),'printed word for word: '+id);}
// A household's incident list names no business statute; a business keeps it (paid re-read 29 Dec 2026).
{const home=securityFrame(A({c1:'individual'})).incident.map(l=>l.text).join('\n'),biz=securityFrame(A({c1:'owner',c1b:'home_services'})).incident.map(l=>l.text).join('\n');
 assert.doesNotMatch(home,/HIPAA|GLBA|Reg S-P|customer, patient/,'no business statute for a household');
 assert.match(home,/state's breach law may apply; call your bank and your lawyer that day/,'the household still hears to call a lawyer');
 assert.ok(biz.includes(line('f3_step_4'))&&!biz.includes(line('f3_step_4_household')),'a business keeps its own step 4');}
console.log('Module frames: Part G, F, E and I built by code from the answers, admitted word for word, stored in the export, security plan printed.');

// 29 Dec 2026: nothing about children may be left in AI memory, on both rows that allow a tool to see it.
for(const children of ['approved','fine']){
 const said=JSON.stringify(row(securityFrame(A({c1:'individual',c7a:{children}})),'childrens_details'));
 assert.match(said,/nothing about children saved to AI memory \(turn memory off, or delete any note it saves\)/,children);
}
console.log('Children row: nothing saved to AI memory.');
