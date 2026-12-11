import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blueprintFounder} from '../server/blueprint-founder.mjs';
import {publicationExport,pdfExport} from '../server/assessment-exports.mjs';
import {execute} from '../scheduler/worker.mjs';
import {createInlineConfirmControl,createProposalTierToggle,COCKPIT_HELP_ENTRIES,filterCockpitHelp,sortBlueprintQueue,formatDiffValue,renderReadableDiff} from '../assets/blueprint-founder.js';

const client='11111111-1111-4111-8111-111111111111';
const sha='a'.repeat(64);
const calls=[];
const mockCandidate={
 client_id:client,client_name:'Acme Ops',revision:1,assessment_revision:0,
 state:'needs_qa',report:'x'.repeat(200),proposal:'',
 export_json:{version:1,report_sha256:sha,sections:{},financial_model:{},financial_inputs:{},evidence:[]},
 intake:{buyer_family:'owner',automation_scope:'business'},
 scheduled_release_at:null,paid_at:'2026-12-05T12:00:00Z',submitted_at:'2026-12-06T12:00:00Z',published_at:null,
 founder_override_reason:'',qa_findings:[{section:'Executive summary',issue:'Minor wording preference'}]
};
const ownerRpc=async(fn,args)=>{
 calls.push([fn,args]);
 if(fn==='spry_blueprint_owner_allowed')return true;
 if(fn==='spry_blueprint_get')return mockCandidate;
 if(fn==='spry_blueprint_root_fix_log')return [{id:'1',client_id:client,revision:1,buyer_family:'owner',findings:[],reason:'Petty phrasing flag',created_at:'2026-12-07T12:00:00Z'}];
 if(fn==='spry_blueprint_override_flag')return {overridden:true,state:'ready_for_founder_review'};
 if(fn==='spry_blueprint_schedule_release')return {scheduled:true,scheduled_release_at:args.p_release_at};
 if(fn==='spry_blueprint_cancel_schedule')return {canceled:true,state:'ready_for_founder_review'};
 if(fn==='spry_blueprint_note_save')return {saved:true,has_note:Boolean(args.p_note)};
 return null;
};

// 1. Root-fix log
const logRes=await blueprintFounder({path:'admin/blueprints/root-fix-log',method:'GET',body:{},query:new URLSearchParams(),ownerRpc});
assert.equal(logRes.entries.length,1);

// 2. Override flag: rejects short reason, accepts >= 12 chars
await assert.rejects(()=>blueprintFounder({path:'admin/blueprints/override-flag',method:'POST',body:{client_id:client,revision:1,report_sha256:sha,reason:'too short'},query:new URLSearchParams(),ownerRpc}),/12–500/);
const ov=await blueprintFounder({path:'admin/blueprints/override-flag',method:'POST',body:{client_id:client,revision:1,report_sha256:sha,reason:'Petty wording flag; report is completely buyer-ready.',log_root_fix:true},query:new URLSearchParams(),ownerRpc});
assert.equal(ov.override.overridden,true);

// 3. Schedule & cancel schedule
const releaseAt=new Date(Date.now()+24*3600000).toISOString();
const sc=await blueprintFounder({path:'admin/blueprints/schedule',method:'POST',body:{client_id:client,revision:1,report_sha256:sha,release_at:releaseAt,reason:'Push tomorrow 9am CT'},query:new URLSearchParams(),ownerRpc});
assert.equal(sc.schedule.scheduled,true);
const cc=await blueprintFounder({path:'admin/blueprints/cancel-schedule',method:'POST',body:{client_id:client,revision:1,reason:'Rescheduling'},query:new URLSearchParams(),ownerRpc});
assert.equal(cc.schedule.canceled,true);

// 4. 20,000-char owner note accepted, 20,001 rejected
const note20k='A'.repeat(20000);
const ns=await blueprintFounder({path:'admin/blueprints/owner-note',method:'POST',body:{client_id:client,revision:1,note:note20k},query:new URLSearchParams(),ownerRpc});
assert.equal(ns.note.saved,true);
await assert.rejects(()=>blueprintFounder({path:'admin/blueprints/owner-note',method:'POST',body:{client_id:client,revision:1,note:'A'.repeat(20001)},query:new URLSearchParams(),ownerRpc}),/20000/);

// 5. publicationExport accepts 20k owner_notes, rejects 20001
const pubOk=await publicationExport({report:'Legacy test report body.',published_at:'2026-12-07T12:00:00Z',owner_notes:note20k});
assert.equal(pubOk.owner_notes.length,20000);
await assert.rejects(()=>publicationExport({report:'Legacy test report body.',published_at:'2026-12-07T12:00:00Z',owner_notes:'A'.repeat(20001)}),/invalid/i);

// 6. PDF Welcome Card + multi-page 12,000-char Founder Memo
const longMemo=Array.from({length:120},(_,i)=>`Paragraph ${i+1}: Specific guidance for your first month rolling out the Blueprint across your team without disrupting daily operations.`).join('\n\n');
const pdfBytes=pdfExport({title:'SPRY AI Blueprint',report:'Executive summary\n1. Executive summary record\noutcome: Save 10 hours a week.\nIntake evidence (goals): Save time.\nUnknowns / assumptions: None.\n\nFirst five weeks\n1. First five weeks record\nweek: 1\nhours: 3\nfocus: Pilot workflow\nowner: Owner\ncheck at 30 days: Confirm time saved\nIntake evidence (goals): Save time.\nUnknowns / assumptions: None.\n\nWorkflow inventory\n1. Workflow inventory record\nworkflow id: W1\nname: Weekly triage\ntrigger: Monday 8am\ninputs: Inbox\noutputs: Checklist\ntools: Gmail\nbottleneck: Manual sorting\nfrequency: Weekly\nunknowns: None\nIntake evidence (goals): Save time.\nUnknowns / assumptions: None.',report_sha256:sha,published_at:'2026-12-07T12:00:00Z',owner_notes:longMemo},{preparedFor:'Acme Ops'});
const pdfText=new TextDecoder('latin1').decode(pdfBytes);
assert.ok(pdfText.includes('Thank you for trusting We Keep You Spry'), 'PDF missing Welcome Card');
assert.ok(pdfText.includes('The We Keep You Spry Team'), 'PDF missing Welcome Card signature');
assert.ok(pdfText.includes('A note from our team'), 'PDF missing Founder Memo heading');
assert.ok(pdfText.indexOf('First five weeks') < pdfText.indexOf('A note from our team'), 'Founder Memo should appear after First five weeks');
assert.ok(pdfText.indexOf('A note from our team') < pdfText.lastIndexOf('What happens next'), 'Founder Memo should appear before closing');
assert.ok(pdfText.indexOf('(First five weeks)') < pdfText.indexOf('(A note from our team)'), 'TOC should place Founder Memo after First five weeks');
assert.ok(pdfText.indexOf('(A note from our team)') < pdfText.indexOf('(How each workflow runs)'), 'TOC should place Founder Memo before deep workflow reference sections');

// 7. Scheduler worker fails closed on scheduled_release_state === 'failed'
await assert.rejects(()=>execute({SPRY_AUTOMATION_ORIGIN:'https://wekeepyouspry.com',SPRY_AUTOMATION_TOKEN:'t'.repeat(32)},async()=>Response.json({processed:false,scheduled_release_state:'failed'}),'business'),/SCHEDULER_JOB_FAILED/);

// 8. CSP headers & SQL structural checks
const headers=readFileSync('_headers','utf8');
assert.ok(headers.includes("frame-src 'self' blob:; object-src 'self' blob:"), '_headers missing blob frame/object CSP on /founder');
const sql=readFileSync('supabase/blueprint-founder-cockpit.sql','utf8');
for(const marker of ['spry_founder_flag_feedback','spry_blueprint_schedule_release','spry_blueprint_cancel_schedule','spry_blueprint_release_due','for update of r0 skip locked','ORDER_NOT_PAID_OR_SUSPENDED','spry_blueprint_override_flag','spry_blueprint_root_fix_log','paid_at','submitted_at','published_at','20000']){
 assert.ok(sql.includes(marker),'SQL missing: '+marker);
}

// 9. Phase 2 — Team & Access routes (list, grant existing & invite new, hard-refuse self-revoke, revoke teammate)
const selfUser='22222222-2222-4222-8222-222222222222';
const teammateUser='33333333-3333-4333-8333-333333333333';
const invitedUser='44444444-4444-4444-8444-444444444444';
const teamCalls=[];
const teamOwnerRpc=async(fn,args)=>{
 teamCalls.push([fn,args]);
 if(fn==='spry_blueprint_owner_allowed')return true;
 if(fn==='spry_founder_team_list')return [{user_id:selfUser,email:'owner@wekeepyouspry.com',is_founder:true,is_blueprint_owner:true,verified_mfa:true,is_self:true,created_at:'2026-12-01T00:00:00Z'}];
 if(fn==='spry_founder_team_grant')return {granted:true,user_id:args.p_user_id,is_founder:true,is_blueprint_owner:args.p_blueprint_owner};
 if(fn==='spry_founder_team_revoke')return {revoked:true,user_id:args.p_user_id};
 return null;
};
const teamEnv={SPRY_SUPABASE_URL:'https://mock.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'service-role-key',SPRY_CLIENT_RETURN_URL:'https://wekeepyouspry.com/client'};
const teamList=await blueprintFounder({path:'admin/blueprints/team',method:'GET',body:{},query:new URLSearchParams(),ownerRpc:teamOwnerRpc,env:teamEnv,user:{id:selfUser}});
assert.equal(teamList.team.length,1);
assert.equal(teamList.team[0].email,'owner@wekeepyouspry.com');

const origFetch=globalThis.fetch;
try{
 // 9a. Grant existing teammate found via Auth Admin API
 globalThis.fetch=async(url,opts)=>{
  if(String(url).includes('/auth/v1/admin/users'))return Response.json({users:[{id:teammateUser,email:'reviewer@wekeepyouspry.com'}]});
  throw Error('Unexpected fetch: '+url);
 };
 const grantedExisting=await blueprintFounder({path:'admin/blueprints/team/grant',method:'POST',body:{email:'reviewer@wekeepyouspry.com',blueprint_owner:true,reason:'Adding senior Blueprint reviewer.'},query:new URLSearchParams(),ownerRpc:teamOwnerRpc,env:teamEnv,user:{id:selfUser}});
 assert.equal(grantedExisting.ok,true);
 assert.equal(grantedExisting.invited,false);
 assert.equal(grantedExisting.user_id,teammateUser);
 assert.equal(grantedExisting.is_blueprint_owner,true);

 // 9b. Invite & grant new teammate not yet in auth.users
 let inviteCalled=false;
 globalThis.fetch=async(url,opts)=>{
  if(String(url).includes('/auth/v1/admin/users'))return Response.json({users:[]});
  if(String(url).includes('/auth/v1/invite')){inviteCalled=true;assert.equal(opts.method,'POST');return Response.json({id:invitedUser,email:'new@wekeepyouspry.com'});}
  throw Error('Unexpected fetch: '+url);
 };
 const grantedNew=await blueprintFounder({path:'admin/blueprints/team/grant',method:'POST',body:{email:'new@wekeepyouspry.com',blueprint_owner:false,reason:'Adding read/manage founder.'},query:new URLSearchParams(),ownerRpc:teamOwnerRpc,env:teamEnv,user:{id:selfUser}});
 assert.equal(inviteCalled,true);
 assert.equal(grantedNew.invited,true);
 assert.equal(grantedNew.user_id,invitedUser);
 assert.equal(grantedNew.is_blueprint_owner,false);
}finally{
 globalThis.fetch=origFetch;
}

// 9c. Hard-refuse self-revoke; allow revoking another teammate
await assert.rejects(()=>blueprintFounder({path:'admin/blueprints/team/revoke',method:'POST',body:{user_id:selfUser,reason:'Accidental self revoke attempt'},query:new URLSearchParams(),ownerRpc:teamOwnerRpc,env:teamEnv,user:{id:selfUser}}),/Cannot revoke your own founder access/);
const revoked=await blueprintFounder({path:'admin/blueprints/team/revoke',method:'POST',body:{user_id:teammateUser,reason:'Offboarding teammate cleanly.'},query:new URLSearchParams(),ownerRpc:teamOwnerRpc,env:teamEnv,user:{id:selfUser}});
assert.equal(revoked.ok,true);
assert.equal(revoked.revoked,true);

// 10. Phase 2 — Client Revision Assistant validation & auto-correction start on published Blueprint
await assert.rejects(()=>blueprintFounder({path:'admin/blueprints/client-revision',method:'POST',body:{client_id:client,revision:1,client_notes:'too short'},query:new URLSearchParams(),ownerRpc,user:{id:selfUser}}),/10–3,000/);
await assert.rejects(()=>blueprintFounder({path:'admin/blueprints/client-revision',method:'POST',body:{client_id:client,revision:1,client_notes:'A'.repeat(3001)},query:new URLSearchParams(),ownerRpc,user:{id:selfUser}}),/10–3,000/);
await assert.rejects(()=>blueprintFounder({path:'admin/blueprints/client-revision',method:'POST',body:{client_id:client,revision:1,client_notes:'Please update the roadmap.',sections:['Nonexistent Section']},query:new URLSearchParams(),ownerRpc,user:{id:selfUser}}),/Unknown Blueprint section/);

let correctionStarted=false;
const pubRevRpc=async(fn,args)=>{
 if(fn==='spry_blueprint_owner_allowed')return true;
 if(fn==='spry_blueprint_get'){
  return correctionStarted
   ?{...mockCandidate,revision:2,state:'needs_qa'}
   :{...mockCandidate,revision:1,state:'published'};
 }
 if(fn==='spry_blueprint_start_correction'){correctionStarted=true;return 2;}
 return null;
};
// Verify published Blueprint automatically calls spry_blueprint_start_correction before calling model
await assert.rejects(()=>blueprintFounder({
 path:'admin/blueprints/client-revision',
 method:'POST',
 body:{client_id:client,revision:1,client_notes:'Please emphasize our QuickBooks workflow in the Executive summary.',sections:['Executive summary']},
 query:new URLSearchParams(),
 ownerRpc:pubRevRpc,
 serviceRpc:async()=>{throw Error('MOCK_MODEL_REACHED');},
 env:{},
 user:{id:selfUser}
}),/MOCK_MODEL_REACHED|Provider|configured|unavailable/i);
assert.equal(correctionStarted,true,'Client revision on published Blueprint must auto-start a controlled correction draft');

// 11. Phase 2 — 2-Click Inline Confirmation control (no window.confirm)
const makeNode=(tag)=>{
 const node={tagName:tag.toUpperCase(),className:'',textContent:'',hidden:false,disabled:false,type:'',children:[],listeners:{},append(...kids){this.children.push(...kids);},addEventListener(ev,fn){(this.listeners[ev]||=[]).push(fn);},click(){for(const fn of this.listeners.click||[])fn();},closest(){return null;}};
 return node;
};
const prevDoc=globalThis.document;
try{
 globalThis.document={createElement:makeNode};
 let confirmedCount=0;
 const ctrl=createInlineConfirmControl({
  label:'Push Now',
  getConfirmText:()=>'Confirm: Deliver to Acme Ops now?',
  onConfirm:()=>{confirmedCount++;}
 });
 assert.equal(ctrl.bar.hidden,true);
 assert.equal(ctrl.button.hidden,false);
 // Click 1: opens inline confirmation bar, does NOT execute onConfirm
 ctrl.button.click();
 assert.equal(ctrl.bar.hidden,false);
 assert.equal(ctrl.button.hidden,true);
 assert.equal(confirmedCount,0);
 // Cancel resets without executing
 ctrl.cancelBtn.click();
 assert.equal(ctrl.bar.hidden,true);
 assert.equal(ctrl.button.hidden,false);
 assert.equal(confirmedCount,0);
 // Click 1 + Click 2 (Yes, Confirm): executes once and resets
 ctrl.button.click();
 ctrl.confirmBtn.click();
 await new Promise(r=>setTimeout(r,0));
 assert.equal(confirmedCount,1);
 assert.equal(ctrl.bar.hidden,true);
 assert.equal(ctrl.button.hidden,false);
}finally{
 globalThis.document=prevDoc;
}

// 12. Phase 2 — Offline Cockpit Help Box search & jump targets
assert.ok(COCKPIT_HELP_ENTRIES.length>=7);
for(const [q,expectedTarget] of [
 ['how do I delay delivery?','push'],
 ['what does the 24h clock mean?','clocks'],
 ['how do I fix a flag?','flags'],
 ['where are cost forms?','costs'],
 ['how do I handle a client revision?','client-revision'],
 ['how do I add a team member?','team'],
 ['how do I add a personal note?','memo']
]){
 const hits=filterCockpitHelp(q);
 assert.ok(hits.length>=1,`No help match for: ${q}`);
 assert.equal(hits[0].target,expectedTarget,`Wrong top help target for "${q}": got ${hits[0].target}`);
}

// 13. Phase 2 — SQL, CSP, zero-innerHTML, zero-confirm() & backup password login invariants
const teamSql=readFileSync('supabase/blueprint-founder-team-access.sql','utf8');
for(const marker of ['spry_founder_team_events','spry_founder_team_list','spry_founder_team_grant','spry_founder_team_revoke','Cannot revoke your own founder access','spry_private.spry_p4_code_email_allowed','spry_private.p4_code_session']){
 assert.ok(teamSql.includes(marker),'Team access SQL missing: '+marker);
}
const cockpitJs=readFileSync('assets/blueprint-founder.js','utf8');
assert.ok(!cockpitJs.includes('innerHTML'),'assets/blueprint-founder.js must not use innerHTML');
assert.ok(!/\bconfirm\s*\(/.test(cockpitJs),'assets/blueprint-founder.js must not call window.confirm()');
const loginJs=readFileSync('assets/private-code-login.js','utf8');
assert.ok(loginJs.includes('Backup password sign-in')&&loginJs.includes('founder-backup-login'),'private-code-login.js missing backup password sign-in toggle');
assert.ok(loginJs.includes('Sending login code…'),'private-code-login.js missing immediate Sending login code status');
assert.ok(!loginJs.includes("bForm.className='panel'"),'private-code-login.js must not nest double-bordered .panel inside backup details');
assert.ok(!loginJs.includes('innerHTML'),'assets/private-code-login.js must not use innerHTML');

// 14. P0/P1 Founder Cockpit UX fixes — urgency-first queue sorting, readable diffs & UI invariants
const now=Date.parse('2026-12-07T18:00:00Z');
const sorted=sortBlueprintQueue([
 {client_id:'pub',name:'Published Co',state:'published',published_at:'2026-12-07T10:00:00Z',submitted_at:'2026-12-04T10:00:00Z'},
 {client_id:'fresh',name:'Fresh Paid Co',state:'ready_for_founder_review',paid_at:'2026-12-07T12:00:00Z',submitted_at:'2026-12-07T13:00:00Z'},
 {client_id:'safe-later',name:'Safe Later Co',state:'ready_for_founder_review',paid_at:'2026-12-06T00:00:00Z',submitted_at:'2026-12-06T12:00:00Z'},
 {client_id:'safe-sooner',name:'Safe Sooner Co',state:'needs_qa',paid_at:'2026-12-05T12:00:00Z',submitted_at:'2026-12-05T14:00:00Z'},
 {client_id:'overdue',name:'Overdue Co',state:'ready_for_founder_review',paid_at:'2026-12-04T00:00:00Z',submitted_at:'2026-12-04T12:00:00Z'}
],now);
assert.deepEqual(sorted.map(x=>x.client_id),['overdue','safe-sooner','safe-later','fresh','pub'],'Queue must sort overdue -> safe by earliest 72h deadline -> other actionable -> published');

const diffText=formatDiffValue([{outcome:'Save 8 hours/week',owner:'Operations Lead'}]);
assert.ok(diffText.includes('Outcome: Save 8 hours/week')&&!diffText.includes('\\n'),'formatDiffValue must render clean human text without escaped JSON');
const prevDoc2=globalThis.document;
try{
 globalThis.document={createElement:makeNode};
 const diffEl=renderReadableDiff({section:'Executive summary',before:[{outcome:'Old text'}],after:[{outcome:'New text'}]});
 assert.equal(diffEl.tagName,'DETAILS');
 assert.equal(diffEl.open,true);
}finally{
 globalThis.document=prevDoc2;
}

const founderHtml=readFileSync('founder.html','utf8');
assert.ok(founderHtml.indexOf('id="notice"') < founderHtml.indexOf('id="login"'),'founder.html must place #notice above #login');
assert.ok(founderHtml.includes('<h1>Founder workspace.</h1>'),'founder.html heading should be Founder workspace.');
assert.ok(founderHtml.includes('data-area="blueprints" aria-pressed="true"'),'founder.html must default to Blueprints tab');
const cssText=readFileSync('assets/client.css','utf8');
assert.ok(cssText.includes('#blueprint-cockpit-panel,#funnel-panel,#team-access-panel{max-width:none}'),'client.css must remove 650px crush on cockpit/funnel/team panels');
assert.ok(cssText.includes('.cockpit-err{'),'client.css missing inline .cockpit-err style');
assert.ok(cockpitJs.includes('Override & Approve')&&!cockpitJs.includes('MFA Override & Approve'),'cockpit should use plain-English Override & Approve');
assert.ok(cockpitJs.includes('72-hour delivery promise')&&!cockpitJs.includes('72-hour delivery SLA'),'cockpit should use plain-English 72-hour delivery promise');
assert.ok(cockpitJs.includes('Open PDF in new tab'),'cockpit missing Open PDF in new tab link');
assert.ok(cockpitJs.includes('24h refund window is still open'),'cockpit missing refund-window confirmation warning');

// 15. 2-way $10K Transformation / $25K+ Custom Partnership proposal tier toggle & detail payload
const detailRpc=async(fn)=>{
 if(fn==='spry_blueprint_owner_allowed')return true;
 if(fn==='spry_blueprint_policy')return {version:1,margin_bps:6500,global_pause:false};
 if(fn==='spry_blueprint_queue')return [{client_id:client,name:'PE Rollup Co',buyer_family:'pe',workflow_count:6,state:'ready_for_founder_review'}];
 if(fn==='spry_blueprint_get')return {
  ...mockCandidate,
  buyer_family:'pe',
  intake:{buyer_family:'pe',automation_scope:'portfolio_company',business_authority:'I sign off on any spend over USD 500'},
  export_json:{
   ...mockCandidate.export_json,
   sections:{
    'Workflow inventory':Array.from({length:6},(_,i)=>({workflow_id:`W${i+1}`,name:`Workflow ${i+1}`})),
    'Build specifications':Array.from({length:6},(_,i)=>({workflow_id:`W${i+1}`,system:'ERP',steps:'Step 1',dependency:'None',owner:'Ops',failure_path:'Manual',rollback:'Revert'})),
    'Implementation options':Array.from({length:6},(_,i)=>({workflow_id:`W${i+1}`,approach:'HYBRID',tradeoff:'Balanced',exclusion:'None'})),
    'Technology alternatives':Array.from({length:6},(_,i)=>({workflow_id:`W${i+1}`,alternative:'Alt',verification:'Verify'})),
    'Security and permissions':Array.from({length:6},(_,i)=>({workflow_id:`W${i+1}`,permission:'Scoped',data_classification:'Internal',retention:'30d',escalation:'Owner'})),
    'Architecture':Array.from({length:6},(_,i)=>({workflow_id:`W${i+1}`,components:'API',access_boundary:'Least privilege'})),
    'AI workforce blueprint':Array.from({length:6},(_,i)=>({workflow_id:`W${i+1}`,role:'Ops Lead'})),
    'Automation inventory':Array.from({length:6},(_,i)=>({workflow_id:`W${i+1}`,human_gate:'Owner approval'})),
    'Acceptance and rollback':Array.from({length:6},(_,i)=>({workflow_id:`W${i+1}`,test:'Dry run',expected:'Pass',failure_action:'Pause',rollback:'Disable'})),
    'Cost assumptions':Array.from({length:6},(_,i)=>({workflow_id:`W${i+1}`,verification:'Check quotes'})),
    'Ownership transfer':[{asset:'Workflows',owner:'Client',transfer:'Handover',verification:'Sign-off',revocation:'Revoke'}],
    'Executive summary':[],'Prioritized opportunities':[],'30/60/90 roadmap':[],'Current technology':[],'Three quick wins':[],'Personalized prompt library':[],'Learning curriculum':[]
   }
  }
 };
 if(fn==='spry_blueprint_cost_list')return [];
 if(fn==='spry_blueprint_rate_list')return [];
 if(fn==='spry_blueprint_delivery_status')return {};
 if(fn==='spry_blueprint_note_get')return '';
 return null;
};
const qRes=await blueprintFounder({path:'admin/blueprints',method:'GET',body:{},query:new URLSearchParams(),ownerRpc:detailRpc});
assert.equal(qRes.queue[0].recommended_proposal_route,'PARTNERSHIP_REVIEW');
const dRes=await blueprintFounder({path:'admin/blueprints/detail',method:'GET',body:{},query:new URLSearchParams({client,revision:'1'}),ownerRpc:detailRpc});
assert.equal(dRes.recommended_proposal_route,'PARTNERSHIP_REVIEW');
assert.match(dRes.proposal_drafts.TRANSFORMATION,/\$10,000 30-day installation/);
assert.match(dRes.proposal_drafts.PARTNERSHIP_REVIEW,/Custom SPRY Partnership \(Starting at \$25,000\+\)/);
// Paid TEST p2 on b4cdbc9: the drafts carry the buyer's own approval limits from the intake, quoted as written.
for(const t of Object.values(dRes.proposal_drafts))assert.match(t,/Your own approval limits stay exactly as you wrote them \(\u201cI sign off on any spend over USD 500\u201d\)/);

const prevDoc3=globalThis.document;
try{
 globalThis.document={createElement:makeNode};
 const ta={value:''};
 const picks=[];
 const toggle=createProposalTierToggle({
  recommendedRoute:dRes.recommended_proposal_route,
  drafts:dRes.proposal_drafts,
  textarea:ta,
  onSelect:r=>picks.push(r)
 });
 assert.equal(toggle.getRoute(),'PARTNERSHIP_REVIEW');
 assert.equal(ta.value,'','never auto-fills or auto-quotes without founder click');
 toggle.buttons.PARTNERSHIP_REVIEW.click();
 assert.match(ta.value,/Custom SPRY Partnership \(Starting at \$25,000\+\)/);
 toggle.buttons.TRANSFORMATION.click();
 assert.match(ta.value,/\$10,000 30-day installation/);
 assert.deepEqual(picks,['PARTNERSHIP_REVIEW','TRANSFORMATION']);
}finally{
 globalThis.document=prevDoc3;
}

console.log('FOUNDER_COCKPIT_TEST_PASS routes, Client Revision Assistant, Team & Access, 2-click inline confirmations, Help Box, backup password login, 20k memo, Welcome Card, scheduler guard, CSP, SQL, P0/P1 UX & 2-way Proposal Tier toggle checks passed.');
