import {need,uuid,rpc,rest} from './funnel.mjs';
import {hash} from './commercial.mjs';
import {goals as allowedGoals} from '../assets/growth-engine.js';

const proof=/^[0-9a-f]{64}$/;
const levels=new Set(['beginner','intermediate','advanced']);
const eligibleTools=new Set(['discover','ai-readiness-assessment','ai-ecosystem-builder','industry-ai-opportunity-audit','ai-roi-calculator','ai-time-savings-audit','build-your-ai-team']);
const selectedGoals=value=>Array.isArray(value)&&value.length>0&&value.length<=allowedGoals.length&&new Set(value).size===value.length&&value.every(v=>allowedGoals.includes(v));
export function diagnosticReuseEnabled(env){return env.SPRY_DIAGNOSTIC_REUSE_ENABLED==='true'&&env.SPRY_COMMERCIAL_ENABLED==='true';}
export async function prepareDiagnosticReuse(env,b){
 if(b.diagnostic_reuse===undefined||b.diagnostic_reuse===null)return null;
 need(diagnosticReuseEnabled(env),503,'Diagnostic reuse is not enabled.');
 const r=b.diagnostic_reuse;
 need(r&&r.consent===true&&proof.test(r.token||'')&&uuid.test(b.id||'')&&eligibleTools.has(b.diagnostic?.tool)&&selectedGoals(b.goals)&&levels.has(b.level),400,'Invalid diagnostic reuse request.');
 // Only explicitly selected, allowlisted priorities and experience level are
 // saved. No arbitrary report content, calculated values, or private task text.
 return {version:1,proof_hash:await hash(r.token),snapshot:{version:1,tool:b.diagnostic.tool,goals:[...b.goals],level:b.level}};
}
export async function importDiagnosticReuse(env,call,user,client,body){
 need(diagnosticReuseEnabled(env),404,'Diagnostic reuse unavailable.');
 need(body.consent===true&&typeof body.code==='string'&&body.code.length===101&&Number.isInteger(body.revision)&&body.revision>=0,400,'Enter your reuse code and consent.');
 const [source,token,...extra]=body.code.trim().split('.');
 need(!extra.length&&uuid.test(source||'')&&proof.test(token||''),400,'Invalid reuse code.');
 // A token is a second ownership proof, not a replacement for a verified paid
 // account. The transactional RPC repeats the account, payment and membership checks.
 const proofHash=await hash(token);
 const rows=await rest(call,'spry_contact_events',{id:'eq.'+source,kind:'eq.profile',select:'id,payload',limit:'1'});
 const reuse=rows?.[0]?.payload?.diagnostic_reuse;
 need(reuse?.version===1&&reuse.proof_hash===proofHash&&reuse.snapshot?.version===1&&eligibleTools.has(reuse.snapshot.tool)&&selectedGoals(reuse.snapshot.goals)&&levels.has(reuse.snapshot.level),404,'Diagnostic reuse unavailable.');
 const snapshot={version:1,tool:reuse.snapshot.tool,goals:[...reuse.snapshot.goals],level:reuse.snapshot.level};
 let result;
 try{result=await rpc(call,'spry_reuse_diagnostic',{p_client:client,p_user:user.id,p_source:source,p_proof_hash:proofHash,p_snapshot:snapshot,p_snapshot_sha256:await hash(JSON.stringify(snapshot)),p_revision:body.revision});}
 catch{need(false,409,'Diagnostic unavailable, already used, or intake changed. Reload and try again.');}
 need(result&&Number.isInteger(result.revision)&&typeof result.answers==='object',409,'Diagnostic reuse could not be confirmed.');
 return result;
}

export async function revokeDiagnosticCode(env,call,body){
 need(diagnosticReuseEnabled(env)&&env.SPRY_DIAGNOSTIC_REVOCATION_ENABLED==='true',404,'Diagnostic revocation unavailable.');
 need(typeof body.code==='string'&&body.code.length===101,400,'Enter a private reuse code.');
 const [source,token,...extra]=body.code.split('.');
 need(!extra.length&&uuid.test(source||'')&&proof.test(token||''),400,'Invalid reuse code.');
 // Uniform response: do not reveal existence, ownership, or import status.
 await rpc(call,'spry_revoke_diagnostic_code',{p_source:source,p_proof_hash:await hash(token)});
 return {ok:true};
}
