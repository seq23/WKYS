// Which owner authorization each activation flag needs (her ruling 5 Dec 2026: switch on payments,
// signing and transactional email now; the Blueprint-report and booking features keep the full P0 bundle).
//
// - rollback  (--disable-checkout, --disable-signing): no authorization. A rollback must always work.
// - launch    (payments, signing, sign-in, transactional email): her one line, naming the exact main
//             commit, which must be the commit checked out here and have a green CI run on GitHub.
// - blueprint (Blueprint reports and booking): the full P0 evidence bundle (eleven paid AI report runs, one per buyer type,
//             Cal.com test calendar, operator review) via requireActivationEvidence, unchanged.
//
// Every failure is a named stop. A failed read (network, rate limit, odd JSON) is UNVERIFIED, never a pass.
import {spawnSync} from 'node:child_process';

export const REPO='seq23/WKYS';
export const ROLLBACK_FLAGS=Object.freeze(['--disable-checkout','--disable-signing']);
export const BLUEPRINT_FLAGS=Object.freeze(['--enable-fulfillment','--configure-blueprint-models']);
export const LAUNCH_FLAGS=Object.freeze(['--migrate','--configure','--email-webhook','--configure-live-payments','--enable-runtime','--enable-checkout','--enable-signing','--db-smoke','--sandbox-checkout','--scheduler','--enforce-mfa','--publish-agreements','--publish-blueprint-agreement-v2','--deploy']);
export const ACTION_FLAGS=Object.freeze([...ROLLBACK_FLAGS,...BLUEPRINT_FLAGS,...LAUNCH_FLAGS]);
// The exact line she types into the vault. Scope words are fixed: a line for another scope never matches.
export const AUTHORIZATION=/^AUTHORIZE seq23\/WKYS@([0-9a-f]{40}) LIVE payments signing email$/;
export const authorizationLine=sha=>`AUTHORIZE ${REPO}@${sha} LIVE payments signing email`;

export class GateError extends Error{constructor(code){super(code);this.code=code;}}
const stop=code=>{throw new GateError(code);};

export function classify(args){
 const launch=args.filter(a=>LAUNCH_FLAGS.includes(a)||a.startsWith('--sandbox-receipt='));
 return {launch,blueprint:args.filter(a=>BLUEPRINT_FLAGS.includes(a)),rollback:args.filter(a=>ROLLBACK_FLAGS.includes(a))};
}

export function parseAuthorization(line){
 const m=typeof line==='string'?AUTHORIZATION.exec(line):null;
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
export async function verifyLaunchAuthorization({line,localHead,dirty,fetchImpl=globalThis.fetch}){
 const sha=parseAuthorization(line);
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
