// Which owner authorization each activation flag needs (her ruling 5 Dec 2026: switch on payments,
// signing and transactional email now; the Blueprint-report and booking features keep the full P0 bundle).
//
// - rollback  (--disable-checkout, --disable-signing): no authorization. A rollback must always work.
// - launch    (payments, signing, sign-in, transactional email): her one line, naming the exact main
//             commit, which must be the commit checked out here and have a green CI run on GitHub.
// - blueprint (Blueprint reports and booking): her Blueprint line naming the exact main commit (checked out here, green CI),
//             the all-11 buyer simulation passed on that commit, and at least 5 buyer types with a real-model Blueprint
//             that passed (her words 19 Dec 2026: "change the gate"; replaces the legacy P0 bundle, which stays in the repo).
//
// Every failure is a named stop. A failed read (network, rate limit, odd JSON) is UNVERIFIED, never a pass.
import {spawnSync} from 'node:child_process';

export const REPO='seq23/WKYS';
export const ROLLBACK_FLAGS=Object.freeze(['--disable-checkout','--disable-signing']);
export const BLUEPRINT_FLAGS=Object.freeze(['--enable-fulfillment','--configure-blueprint-models']);
export const LAUNCH_FLAGS=Object.freeze(['--migrate','--configure','--email-webhook','--configure-live-payments','--enable-runtime','--enable-checkout','--enable-signing','--db-smoke','--sandbox-checkout','--scheduler','--enforce-mfa','--publish-agreements','--publish-blueprint-agreement','--deploy']);
export const ACTION_FLAGS=Object.freeze([...ROLLBACK_FLAGS,...BLUEPRINT_FLAGS,...LAUNCH_FLAGS]);
// The exact line she types into the vault. Scope words are fixed: a line for another scope never matches.
export const AUTHORIZATION=/^AUTHORIZE seq23\/WKYS@([0-9a-f]{40}) LIVE payments signing email$/;
export const authorizationLine=sha=>`AUTHORIZE ${REPO}@${sha} LIVE payments signing email`;

export const BLUEPRINT_AUTHORIZATION=/^AUTHORIZE seq23\/WKYS@([0-9a-f]{40}) BLUEPRINT reports$/;
export const blueprintAuthorizationLine=sha=>`AUTHORIZE ${REPO}@${sha} BLUEPRINT reports`;
export const REAL_BLUEPRINTS_MIN=5;

export class GateError extends Error{constructor(code){super(code);this.code=code;}}
const stop=code=>{throw new GateError(code);};

export function classify(args){
 const launch=args.filter(a=>LAUNCH_FLAGS.includes(a)||a.startsWith('--sandbox-receipt='));
 return {launch,blueprint:args.filter(a=>BLUEPRINT_FLAGS.includes(a)),rollback:args.filter(a=>ROLLBACK_FLAGS.includes(a))};
}

export function parseAuthorization(line,pattern=AUTHORIZATION){
 const m=typeof line==='string'?pattern.exec(line):null;
 if(!m)stop('OWNER_AUTHORIZATION_LINE_MISSING_OR_MALFORMED');
 return m[1];
}

async function github(fetchImpl,path){
 let r;
 try{r=await fetchImpl('https://api.github.com/repos/'+REPO+path,{headers:{Accept:'application/vnd.github+json','User-Agent':'wkys-activation'},redirect:'manual',signal:AbortSignal.timeout(20000)});}
 catch{stop('AUTHORIZATION_UNVERIFIED_GITHUB_UNREACHABLE');}
 if(!r.ok)stop('AUTHORIZATION_UNVERIFIED_GITHUB_HTTP_'+r.status);
 try{return await r.json();}catch{stop('AUTHORIZATION_UNVERIFIED_GITHUB_BAD_JSON');}
}

// The newest CI run for the commit decides. Pending, cancelled, failed or absent is not green.
export function ciGreen(runs,sha){
 const list=Array.isArray(runs?.workflow_runs)?runs.workflow_runs.filter(r=>r?.head_sha===sha&&r?.path==='.github/workflows/ci.yml'):[];
 if(!list.length)return false;
 const newest=[...list].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||b.run_attempt-a.run_attempt)[0];
 return newest.status==='completed'&&newest.conclusion==='success';
}

// line: SPRY_P0_RELEASE_AUTHORIZATION from the vault; localHead/dirty: the checkout running this script.
export async function verifyLaunchAuthorization({line,localHead,dirty,fetchImpl=globalThis.fetch,pattern=AUTHORIZATION}){
 const sha=parseAuthorization(line,pattern);
 if(localHead!==sha)stop('AUTHORIZED_COMMIT_NOT_CHECKED_OUT');
 if(dirty!==false)stop('CHECKOUT_HAS_UNCOMMITTED_CHANGES');
 const main=await github(fetchImpl,'/commits/main');
 if(typeof main?.sha!=='string')stop('AUTHORIZATION_UNVERIFIED_GITHUB_BAD_JSON');
 if(main.sha!==sha)stop('AUTHORIZATION_NOT_FOR_CURRENT_MAIN');
 const runs=await github(fetchImpl,'/actions/workflows/ci.yml/runs?head_sha='+sha+'&per_page=20');
 if(!ciGreen(runs,sha))stop('CI_NOT_GREEN_ON_AUTHORIZED_COMMIT');
 return {sha};
}

export function localCheckout(root){
 const head=spawnSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'});
 const status=spawnSync('git',['status','--porcelain','--untracked-files=no'],{cwd:root,encoding:'utf8'});
 return {localHead:head.status===0?head.stdout.trim():null,dirty:status.status===0?status.stdout.trim().length>0:true};
}

// GitHub CLI on her Mac (signed in). SPRY_GH_BIN lets the tests stand in a fake.
export function gh(args,env=process.env){
 const r=spawnSync(env.SPRY_GH_BIN||'gh',args,{encoding:'utf8',env,stdio:['ignore','pipe','pipe'],timeout:60000});
 if(r.status!==0)throw new GateError('GITHUB_CLI_FAILED');
 return r.stdout.trim();
}

// Sets the deploy workflow's accepted commit to her authorized one, then starts the production deploy.
export function acceptAndDeploy(sha,env=process.env){
 if(!/^[0-9a-f]{40}$/.test(sha))stop('BAD_RELEASE_SHA');
 gh(['variable','set','SPRY_ACCEPTED_RELEASE_SHA','-R',REPO,'--body',sha],env);
 gh(['variable','set','SPRY_FUNNEL_RELEASE_APPROVED','-R',REPO,'--body','true'],env);
 gh(['variable','set','SPRY_RELEASE_SCOPE','-R',REPO,'--body','launch'],env);
 gh(['workflow','run','deploy.yml','-R',REPO,'--ref','main'],env);
 return sha;
}

// A rollback redeploys the commit she already accepted; it never accepts a new one.
export async function redeployAccepted(env=process.env,fetchImpl=globalThis.fetch,dispatch=true){
 const accepted=gh(['variable','get','SPRY_ACCEPTED_RELEASE_SHA','-R',REPO],env);
 const approved=gh(['variable','get','SPRY_FUNNEL_RELEASE_APPROVED','-R',REPO],env);
 const main=await github(fetchImpl,'/commits/main');
 if(approved!=='true'||!/^[0-9a-f]{40}$/.test(accepted)||main?.sha!==accepted)stop('REDEPLOY_NEEDS_ACCEPTED_MAIN');
 if(dispatch)gh(['workflow','run','deploy.yml','-R',REPO,'--ref','main'],env);
 return accepted;
}

// The Blueprint proof, read from files on her Mac before any secret or network call. sim: the all-11 simulation record
// (sim11-pass.json: wkys_sha, passed, gaps: the checks it did not make, which must be an empty list); real: one {buyer,status,pdf} per real-model run read (a recorded-reply replay never
// counts). Passes only for the commit checked out here, every release buyer type in the simulation and at least
// REAL_BLUEPRINTS_MIN buyer types with a real Blueprint that passed and printed.
export function verifyBlueprintProof({head,sim,real,profiles}){
 if(!sim||typeof sim!=='object')stop('SIM11_RECORD_MISSING');
 if(sim.wkys_sha!==head)stop('SIM11_NOT_FOR_CHECKED_OUT_COMMIT');
 if(!Array.isArray(sim.gaps)||sim.gaps.length)stop('SIM11_CHECK_SKIPPED');
 const passed=Array.isArray(sim.passed)?sim.passed:[];
 if(!profiles.length||profiles.some(p=>!passed.includes(p)))stop('SIM11_NOT_ALL_BUYER_TYPES');
 const ok=[...new Set((Array.isArray(real)?real:[]).filter(r=>r&&r.status==='pass'&&r.pdf===true&&profiles.includes(r.buyer)).map(r=>r.buyer))].sort();
 if(ok.length<REAL_BLUEPRINTS_MIN)stop('REAL_BLUEPRINTS_TOO_FEW');
 return {head,simulated:profiles.length,real:ok};
}
// --sim-evidence=<sim11-pass.json> and one --real-evidence=<run folder> per run (each holds buyer-*/result.json).
// A folder holding a replay report (recorded replies) is refused, never counted.
export function readBlueprintProof(args,fs){
 const one=p=>args.filter(a=>a.startsWith(p)).map(a=>a.slice(p.length));
 const simPath=one('--sim-evidence='),dirs=one('--real-evidence=');
 if(simPath.length!==1||!dirs.length)stop('BLUEPRINT_PROOF_ARGS_MISSING');
 let sim;try{sim=JSON.parse(fs.readFileSync(simPath[0],'utf8'));}catch{stop('SIM11_RECORD_MISSING');}
 const real=[];
 for(const d of dirs){
  if(fs.existsSync(d+'/replay-report.json'))stop('REPLAY_IS_NOT_REAL_EVIDENCE');
  for(const b of fs.readdirSync(d).filter(n=>n.startsWith('buyer-'))){
   let r;try{r=JSON.parse(fs.readFileSync(`${d}/${b}/result.json`,'utf8'));}catch{continue;}
   real.push({buyer:r.buyer,status:r.status,pdf:fs.existsSync(`${d}/${b}/SPRY-AI-Blueprint.pdf`)});
  }
 }
 return {sim,real};
}
