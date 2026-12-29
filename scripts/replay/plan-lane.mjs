// The $0 plan lane for the saved-draft replay: Claude through her Claude plan (claude -p with the vault's
// ANTHROPIC_CLAUDE_CODE_OAUTH_TOKEN), never the paid API and never a free or training model route (WKYS client text,
// even TEST personas, stays off those). The child gets a built environment, never the parent's: no ANTHROPIC_API_KEY or
// any other key can reach it, so a plan refusal can never fall through to paid API billing. A fresh config folder means
// none of the machine's hooks, settings, memory or MCP servers ride along; no tools are offered.
// Every failure is a NAMED STOP (Rule 0): the replay ends unsure, never "passed".
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync,readFileSync,existsSync,renameSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export const PLAN_MODEL='claude-opus-5-5';
export class PlanLaneStop extends Error{constructor(code,detail=''){super('NAMED STOP '+code+(detail?': '+detail:''));this.code=code;}}

// Only these names reach the child. The token must be a Claude Code OAuth token (sk-ant-oat...), never an API key.
export function planLaneEnv(src,configDir){
 const token=String(src.ANTHROPIC_CLAUDE_CODE_OAUTH_TOKEN||'');
 if(!/^sk-ant-oat/.test(token))throw new PlanLaneStop('PLAN_LANE_TOKEN_MISSING','run under vault:run (ANTHROPIC_CLAUDE_CODE_OAUTH_TOKEN)');
 return {PATH:src.PATH||'/usr/bin:/bin',HOME:src.HOME||'',CLAUDE_CONFIG_DIR:configDir,CLAUDE_CODE_OAUTH_TOKEN:token,CLAUDE_CODE_MAX_OUTPUT_TOKENS:'64000',DISABLE_TELEMETRY:'1'};
}
export function planLaneArgs(system,model=PLAN_MODEL){
 return ['-p','--model',model,'--system-prompt',system,'--tools','','--output-format','stream-json','--verbose','--no-session-persistence','--strict-mcp-config','--disable-slash-commands'];
}
// The CLI's stream: every assistant text block joined (a json result keeps only the LAST block, so a reply split across
// blocks came back cut), or a named stop (a plan limit, an API error, a reply cut at the output limit, an empty reply).
export function planLaneResult(stdout){
 const lines=String(stdout).split('\n').map(l=>l.trim()).filter(Boolean);const events=[];
 for(const l of lines){try{events.push(JSON.parse(l));}catch{}}
 if(!events.length)throw new PlanLaneStop('PLAN_LANE_UNREADABLE','the CLI did not return JSON');
 const fin=events.filter(e=>e.type==='result'||(!e.type&&'result' in e)).pop()||{};
 const finText=typeof fin.result==='string'?fin.result:'';
 if(fin.is_error){if(/limit/i.test(finText))throw new PlanLaneStop('PLAN_LANE_LIMIT',finText.slice(0,160));throw new PlanLaneStop('PLAN_LANE_FAILED',(fin.api_error_status||'')+' '+finText.slice(0,160));}
 const turns=events.filter(e=>e.type==='assistant'&&e.message);
 if(turns.some(e=>e.message.stop_reason==='max_tokens')||fin.stop_reason==='max_tokens')throw new PlanLaneStop('PLAN_LANE_CUT','the reply hit the output limit');
 const blocks=turns.flatMap(e=>(e.message.content||[]).filter(b=>b&&b.type==='text').map(b=>b.text));
 const text=blocks.length?blocks.join(''):finText;
 if(!text.trim())throw new PlanLaneStop('PLAN_LANE_EMPTY','no text returned');
 return text;
}
// WKYS_PLAN_LANE_CACHE=<dir>: a plan limit never costs finished work. Every reply that passed planLaneResult is kept,
// named by a fingerprint of exactly what was asked (model, system, user text); a rerun asking the same thing gets that
// reply back with no plan call, so only the calls that never finished go to Claude again. A stop (limit, cut, empty,
// failure) is never kept. TEST drafts only; the folder and files are private to her user.
export const laneKey=(model,system,user)=>createHash('sha256').update(JSON.stringify([model,system,user])).digest('hex');
// lane(messages,purpose) -> text. spawnImpl is injected for tests.
export function planLane({env=process.env,spawnImpl=spawn,model=PLAN_MODEL,timeoutMs=1500000,log=()=>{}}={}){
 return async(messages,purpose)=>{
  const system=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n\n');
  const user=messages.filter(m=>m.role!=='system').map(m=>m.content).join('\n\n');
  const cache=env.WKYS_PLAN_LANE_CACHE?join(env.WKYS_PLAN_LANE_CACHE,laneKey(model,system,user)+'.txt'):null;
  if(cache&&existsSync(cache)){log('plan lane: '+purpose+' (saved reply, no plan call)');return readFileSync(cache,'utf8');}
  const dir=mkdtempSync(join(tmpdir(),'wkys-plan-lane-'));
  try{
   const childEnv=planLaneEnv(env,dir);log('plan lane: '+purpose);
   const out=await new Promise((resolve,reject)=>{
    const c=spawnImpl('claude',planLaneArgs(system,model),{env:childEnv,stdio:['pipe','pipe','pipe']});let o='';
    const t=setTimeout(()=>{c.kill('SIGTERM');reject(new PlanLaneStop('PLAN_LANE_TIMEOUT',purpose));},timeoutMs);
    c.stdout.on('data',d=>o+=d);c.on('error',e=>{clearTimeout(t);reject(new PlanLaneStop('PLAN_LANE_FAILED',String(e.message||e)));});
    c.on('close',()=>{clearTimeout(t);resolve(o);});c.stdin.end(user);
   });
   const result=planLaneResult(out);
   if(cache){mkdirSync(env.WKYS_PLAN_LANE_CACHE,{recursive:true,mode:0o700});writeFileSync(cache+'.part',result,{mode:0o600});renameSync(cache+'.part',cache);}
   // WKYS_PLAN_LANE_DUMP=<dir>: keep each lane reply (TEST drafts only) so a refused check can be read in full.
   if(env.WKYS_PLAN_LANE_DUMP){mkdirSync(env.WKYS_PLAN_LANE_DUMP,{recursive:true,mode:0o700});writeFileSync(join(env.WKYS_PLAN_LANE_DUMP,`${Date.now()}-${purpose}.txt`),result,{mode:0o600});}
   return result;
  }finally{rmSync(dir,{recursive:true,force:true});}
 };
}
