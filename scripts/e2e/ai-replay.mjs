// $0 replay of a saved paid run: answers Claude and Gemini requests from a fixture folder, with no network at all.
// claude-blueprint-v4.json (6 Dec 2026) is run 35's studio Blueprint brought to the version-3 contract and its depth floors
// (named roles, hours a week, the AI's own work, one row per workflow per section), then to version 4: cost fields in the
// one shape (None: the plan uses Google Sheets and Gmail the studio already pays for) and the elevation sections and
// fields written by elevate() in scripts/assessment-structure-fixture.mjs (fixture text, not run 35's). claude-blueprint.txt
// stays for the admission tests that read the old document.
// Used to reach a late stage (owner QA, release, the $8,500 upgrade) without paying again, and by CI so that stage
// is guarded on every push. The folder holds the visible answers a real run saved (claude-blueprint.txt from run 35,
// gemini-pass.json the reviewer's verdict; each Implementation options approach was given its closing
// 'RECOMMENDED: CONFIGURE' label by hand when that label became required, matching run 35's own Technology alternatives); usage numbers are run 35's real ones, so the database budget is exercised.
// Anything that is not a Claude or Gemini request is refused: a replay can never reach a real provider.
import {readFileSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {PART_SECTIONS} from '../../server/blueprint-writer.mjs';
import {askedVersion,fixturePlan,fixtureWeeks} from '../assessment-structure-fixture.mjs';
import {goalClauses} from '../../server/blueprint-plan.mjs';
const ANTHROPIC='https://api.anthropic.com',GEMINI='https://generativelanguage.googleapis.com';
export function replayFetcher(dir){
 if(typeof dir!=='string'||!isAbsolute(dir))throw Error('AI_REPLAY_DIR_INVALID: an absolute fixture folder is required');
 // Decide first (11 Dec 2026): the plan call gets the plan that document describes (its workflows, owners and owned tools,
 // weeks the run's calendar allows); the overview call and each workflow call get their own slice of one saved version-4
 // document (claude-blueprint-v4.json), so CI runs the same plan checks, prose checks and admission per call.
 const claude=readFileSync(join(dir,'claude-blueprint-v4.json'),'utf8'),gemini=readFileSync(join(dir,'gemini-pass.json'),'utf8');
 const doc=JSON.parse(claude);JSON.parse(gemini);
 const answer=body=>{let sys='',user='';try{const b=JSON.parse(body);sys=typeof b.system==='string'?b.system:(Array.isArray(b.system)?b.system.map(x=>x.text).join(''):JSON.stringify(b.messages?.[0]?.content??''));const u=b.messages?.find(m=>m.role==='user')?.content;user=typeof u==='string'?u:Array.isArray(u)?u.map(x=>x.text).join(''):'';}catch{}
  if(/^DECIDE THE PLAN/.test(sys)){let answers={};try{answers=JSON.parse(user).answers||{};}catch{}return JSON.stringify(fixturePlan(doc,goalClauses(answers),fixtureWeeks(sys)));}
  // A reply carries the version its call's own instruction names, as a model's does (askedVersion).
  const version=askedVersion(sys,doc.version);
  const slice=keep=>JSON.stringify({version,sections:Object.fromEntries(Object.entries(doc.sections).filter(([h,rows])=>keep(h)).map(([h,rows])=>[h,rows]))});
  if(sys.includes('OVERVIEW CALL:'))return slice(h=>!PART_SECTIONS.includes(h));
  const part=/WORKFLOW CALL: [\s\S]*?for only ((?:W\d+(?:, )?)+) of the/.exec(sys);
  if(part){const ids=part[1].split(', ');return JSON.stringify({version,sections:Object.fromEntries(PART_SECTIONS.map(h=>[h,(doc.sections[h]||[]).filter(r=>ids.includes(r.workflow_id))]))});}
  return claude;};
 const calls={anthropic:0,gemini:0};
 const reply=data=>new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
 const sse=events=>new Response(events.map(e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join(''),{status:200,headers:{'Content-Type':'text/event-stream'}});
 async function fetcher(input,options={}){
  const origin=new URL(typeof input==='string'||input instanceof URL?input:input.url).origin;
  // A streamed request (production streams the writer) gets Claude's event stream, so CI reads the same shape a paid run does.
  if(origin===ANTHROPIC){calls.anthropic++;let stream=false;try{stream=JSON.parse(options?.body).stream===true;}catch{}
   if(stream)return sse([{type:'message_start',message:{type:'message',role:'assistant',content:[],usage:{input_tokens:3431,output_tokens:1}}},{type:'content_block_start',index:0,content_block:{type:'text',text:''}},{type:'content_block_delta',index:0,delta:{type:'text_delta',text:answer(options?.body)}},{type:'content_block_stop',index:0},{type:'message_delta',delta:{stop_reason:'end_turn'},usage:{output_tokens:9226}},{type:'message_stop'}]);
   return reply({type:'message',role:'assistant',stop_reason:'end_turn',content:[{type:'text',text:answer(options?.body)}],usage:{input_tokens:3431,output_tokens:9226}});}
  if(origin===GEMINI){calls.gemini++;return reply({candidates:[{content:{role:'model',parts:[{text:gemini}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:12713,candidatesTokenCount:26,thoughtsTokenCount:1028}});}
  throw Error('AI_REPLAY_REFUSED: '+origin+' is not a replayed model provider');
 }
 fetcher.calls=calls;
 return fetcher;
}
