import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {blueprintFounder} from '../server/blueprint-founder.mjs';
import {publicationExport,pdfExport} from '../server/assessment-exports.mjs';
import {execute} from '../scheduler/worker.mjs';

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

console.log('FOUNDER_COCKPIT_TEST_PASS routes, 20k memo, Welcome Card, Spot 1 memo, scheduler guard, CSP & SQL checks passed.');
