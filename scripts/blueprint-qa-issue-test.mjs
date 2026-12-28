// Founder QA must record both independent reviews AS an issued proposal when the revision carries one,
// or owner release publishes it unapproved and the $8,500 credited upgrade can never be bought
// (supabase/upgrade-after-release.sql). A revision with no proposal stays unissued.
// Run: node --experimental-test-module-mocks scripts/blueprint-qa-issue-test.mjs
import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
import {renderStructure} from '../server/assessment-structure.mjs';
import {attachFinancialModel,financialInputSnapshot} from '../server/assessment-financial.mjs';
import {calculateFinancialModel} from '../assets/assessment-financial.js';
import {hash} from '../server/commercial.mjs';

const seen=[];
let fileRead={};
let proposalVerdict={version:1,verdict:'pass',findings:[]};
const real=await import('../server/assessment-review.mjs');
mock.module(new URL('../server/assessment-review.mjs',import.meta.url).href,{namedExports:{...real,durableReview:async(env,call,answers,report,evidence,context,proposal,approved)=>{seen.push({focus:context.focus,proposal,approved,files:context.finished_files});return {...(context.focus==='report'?fileRead:{}),verdict:context.focus==='proposal'?proposalVerdict:{version:1,verdict:'pass',findings:[]},receipt:seen.length===1?'00000000-0000-4000-8000-000000000001':'00000000-0000-4000-8000-000000000002'};}}});
const {blueprintFounder}=await import('../server/blueprint-founder.mjs');

const client='00000000-0000-4000-8000-0000000000aa';
const blueprint=structureFixture(answersFixture),report=attachFinancialModel(renderStructure(blueprint),answersFixture,{draft:true});
const exportJson={version:1,report_sha256:await hash(report),sections:blueprint.sections,financial_model:calculateFinancialModel(answersFixture),financial_inputs:financialInputSnapshot(answersFixture),evidence:[]};
async function qa(proposal,{expectOk=true}={}){
 seen.length=0;const bound=[];
 const candidate={client_id:client,revision:3,assessment_revision:2,state:'needs_qa',report,export_json:exportJson,intake:answersFixture,proposal,research_snapshot_id:null};
 const ownerRpc=async(name,args)=>{if(name==='spry_blueprint_owner_allowed')return true;if(name==='spry_blueprint_get')return candidate;if(name==='spry_blueprint_bind_review'){bound.push(args);return true;}throw Error('unexpected owner RPC '+name);};
 const out=await blueprintFounder({path:'admin/blueprints/qa',method:'POST',ownerRpc,serviceRpc:async()=>{throw Error('model must not be reached');},env:{},user:{id:'00000000-0000-4000-8000-0000000000bb'},body:{client_id:client,revision:3},query:new URLSearchParams()});
 if(expectOk){assert.equal(out.ok,true);assert.equal(bound.length,1);return seen.map(s=>s.approved);}
 assert.equal(bound.length,0);
 return out;
}
assert.deepEqual(await qa('Install: one bounded intake assistant, 30 days, $10,000 less the $1,500 Blueprint credit.'),[true,true],'a revision with a proposal must be reviewed as issued (report and proposal reviews)');
assert.deepEqual(await qa(''),[false,false],'a revision with no proposal must never be reviewed as issued');
assert.deepEqual(await qa('   '),[false,false],'a blank proposal must never be reviewed as issued');
proposalVerdict={version:1,verdict:'fail',findings:[{section:'Implementation proposal',issue:'Customer owner placeholder must be replaced before issuing.'}]};
const flagged=await qa('Install: one bounded intake assistant, 30 days, $10,000 less the $1,500 Blueprint credit.',{expectOk:false});
assert.deepEqual(flagged,{ok:false,report_passed:true,proposal_flagged:true,findings:proposalVerdict.findings,review_id:'00000000-0000-4000-8000-000000000001',proposal_review_id:'00000000-0000-4000-8000-000000000002'});
// A founder revision is read as its files too: only the report review gets them, and what it finds reaches the founder.
proposalVerdict={version:1,verdict:'pass',findings:[]};
assert.deepEqual(await qa(''),[false,false]);
assert.ok(seen[0].files.files.some(([name])=>name==='Blueprint'),'the report review reads the finished files');assert.equal(seen[1].files,undefined);
fileRead={serious:[{section:'Architecture',issue:'TEST two files disagree.',harm:'workflow_broken',step:'TEST step 1'}],files_unread:['Plan tracker']};
{let out;const bound=[];const candidate={client_id:client,revision:3,assessment_revision:2,state:'needs_qa',report,export_json:exportJson,intake:answersFixture,proposal:'',research_snapshot_id:null};
 const ownerRpc=async(name,args)=>{if(name==='spry_blueprint_owner_allowed')return true;if(name==='spry_blueprint_get')return candidate;if(name==='spry_blueprint_bind_review'){bound.push(args);return true;}throw Error('unexpected owner RPC '+name);};
 seen.length=0;out=await blueprintFounder({path:'admin/blueprints/qa',method:'POST',ownerRpc,serviceRpc:async()=>{throw Error('model must not be reached');},env:{},user:{id:'00000000-0000-4000-8000-0000000000bb'},body:{client_id:client,revision:3},query:new URLSearchParams()});
 assert.equal(out.ok,true);
 assert.deepEqual(out.flagged.map(f=>f.issue),['Serious (workflow broken; at: TEST step 1): TEST two files disagree.','Finished files the check did not read: Plan tracker. Open them before relying on them.']);}
// The notes are read back from the two receipts after a reload. A read that fails or comes back short is said, never "no notes".
{const {receiptNotes}=await import('../server/blueprint-founder.mjs');
 const r1='00000000-0000-4000-8000-000000000001',r2='00000000-0000-4000-8000-000000000002',note={section:'Architecture',issue:'TEST note.'},other={section:'Global',issue:'TEST second note.'};
 const d={client_id:client,review_id:r1,proposal_review_id:r2};let asked='';
 const rows=(list)=>async path=>{asked=decodeURIComponent(path);return list;};
 assert.deepEqual(await receiptNotes(rows([{id:r1,verdict:{flagged:[note]}},{id:r2,verdict:{flagged:[note,other]}}]),d),{qa_flags:[note,other]});
 assert.ok(asked.includes('client_id=eq.'+client)&&asked.includes(r1)&&asked.includes(r2),'only this client\u2019s two receipts: '+asked);
 assert.deepEqual(await receiptNotes(rows([{id:r1,verdict:{flagged:[note]}}]),d),{qa_flags:[],qa_flags_unread:true},'a missing receipt is unread');
 assert.deepEqual(await receiptNotes(async()=>{throw Error('TEST database down');},d),{qa_flags:[],qa_flags_unread:true});
 assert.deepEqual(await receiptNotes(async()=>{throw Error('not reached');},{client_id:client}),{qa_flags:[]},'never reviewed: nothing to read');}
console.log('Blueprint QA issue flag PASS: proposal -> both reviews issued; empty or blank -> neither; report-pass + proposal-fail -> report_passed:true, proposal_flagged:true.');
