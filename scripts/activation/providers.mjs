// WKYS-only provider activation. Run from the Boss OS vault; never print responses or values.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
const self=fileURLToPath(import.meta.url);
// The shared-project path supersedes the old separate staging requirement. Keep this file's
// original mail-only behavior for the already verified SMTP workflow.
if(!process.argv.includes('--mail-only')){
 const {dirname,join}=await import('node:path');const next=join(dirname(self),'shared-wkys.mjs');
 if(!existsSync(next)){console.error('Use scripts/activation/shared-wkys.mjs from the current WKYS repository ZIP.');process.exit(2);}
 const child=spawnSync(process.execPath,[next,...process.argv.slice(2)],{stdio:'inherit'});process.exit(child.status??1);
}

const boss=process.env.SPRY_BOSS_ROOT||`${homedir()}/GitHub/boss-os`;
if(process.env.SPRY_ACTIVATE_VAULTED!=='1'){
  if(!existsSync(`${boss}/scripts/vault/vault.mjs`)){console.error('NAMED STOP [VAULT_NOT_FOUND]');process.exit(1);}
  const child=spawnSync(process.execPath,[`${boss}/scripts/vault/vault.mjs`,'run','--',process.execPath,self,...process.argv.slice(2)],{cwd:boss,env:{...process.env,SPRY_ACTIVATE_VAULTED:'1'},stdio:'inherit'});
  process.exit(child.status??1);
}
const args=process.argv.slice(2),apply=args.includes('--apply'),check=args.includes('--check'),mailOnly=args.includes('--mail-only');
const testEmail=args.find(x=>x.startsWith('--test-email='))?.slice(13);
const steps=[];let changes=0,blocked=0;
const stop=(code)=>{throw new Error(code)};
const key=n=>process.env[n]||stop('MISSING_'+n);
const log=(name,state)=>{steps.push({name,state});console.log(`${name}: ${state}`);};
const run=async(name,fn)=>{try{await fn();}catch(e){blocked++;log(name,`BLOCKED ${/^[A-Z0-9_ -]+$/.test(e.message)?e.message:'UNEXPECTED_ERROR'}`);}};
async function api(base,path,token,method='GET',body,form=false){
 const r=await fetch(base+path,{method,redirect:'error',signal:AbortSignal.timeout(40000),headers:{Authorization:`Bearer ${token}`,...(body!==undefined?{'Content-Type':form?'application/x-www-form-urlencoded':'application/json'}:{})},...(body!==undefined?{body:form?body:JSON.stringify(body)}:{})});
 if(!r.ok)stop('HTTP_'+r.status);const raw=await r.text();return raw?JSON.parse(raw):null;
}
const SB='https://api.supabase.com/v1',CF='https://api.cloudflare.com/client/v4',RE='https://api.resend.com';
const sb=(p,m,b)=>api(SB,p,key('SUPABASE_WKYS_ACCESS_TOKEN'),m,b);
const cf=async(p,m,b)=>{const r=await api(CF,p,key('CLOUDFLARE_WKYS_API_TOKEN'),m,b);if(!r?.success)stop('CLOUDFLARE_REJECTED');return r.result;};
const re=(p,m,b)=>api(RE,p,key('RESEND_WKYS_API_KEY'),m,b);
let prod,domain,pages,cfpath,auth;
if(apply===check){console.error('Use exactly one of --check or --apply. Use --mail-only --test-email=ADDRESS');process.exit(2);}
if(testEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testEmail)){console.error('NAMED STOP [INVALID_TEST_EMAIL]');process.exit(2);}
await run('Supabase WKYS identity',async()=>{const p=await sb('/projects');const matches=p.filter(x=>x.name==='WKYS');if(matches.length!==1)stop('WKYS_PROJECT_NOT_UNIQUE');const candidate=matches[0];if(!/^[a-z0-9]{20}$/.test(candidate.id))stop('INVALID_PROJECT_REF');auth=await sb(`/projects/${candidate.id}/config/auth`);prod=candidate;log('Supabase WKYS identity','PASS');});
await run('Cloudflare Pages identity',async()=>{const id=key('CLOUDFLARE_ACCOUNT_ID');if(!/^[a-f0-9]{32}$/.test(id))stop('INVALID_ACCOUNT_ID');cfpath=`/accounts/${id}/pages/projects/wkys`;const candidate=await cf(cfpath);if(candidate.name!=='wkys'||candidate.subdomain!=='wkys-ejt.pages.dev'||candidate.production_branch!=='main')stop('PAGES_IDENTITY_MISMATCH');pages=candidate;log('Cloudflare Pages identity','PASS');});
await run('Resend domain',async()=>{const r=await re('/domains');const matches=r.data?.filter(x=>x.name==='wekeepyouspry.com')||[];if(matches.length!==1)stop('RESEND_DOMAIN_NOT_FOUND');const candidate=await re('/domains/'+matches[0].id);if(candidate.status!=='verified')stop('RESEND_DOMAIN_NOT_VERIFIED');domain=candidate;log('Resend domain','VERIFIED');});
await run('Production SMTP readiness',async()=>{if(!prod||!auth||!domain||!pages)stop('DEPENDENCY_FAILED');if(auth.smtp_host==='smtp.resend.com'&&auth.smtp_admin_email==='support@wekeepyouspry.com'){log('Production SMTP readiness','ALREADY_CONFIGURED');return;}if(!apply||!mailOnly){log('Production SMTP readiness','WOULD_CONFIGURE_VIA_MAIL_ONLY');return;}const name='WKYS Auth SMTP';const list=await re('/api-keys');if(list.has_more)stop('API_KEY_LIST_NEEDS_PAGINATION');if(list.data?.some(x=>x.name===name))stop('EXISTING_AUTH_KEY_REVIEW_REQUIRED');const created=await re('/api-keys','POST',{name,permission:'sending_access',domain_id:domain.id});if(!created.token)stop('RESEND_KEY_NOT_RETURNED');await sb(`/projects/${prod.id}/config/auth`,'PATCH',{smtp_host:'smtp.resend.com',smtp_port:'587',smtp_user:'resend',smtp_pass:created.token,smtp_admin_email:'support@wekeepyouspry.com',smtp_sender_name:'We Keep You Spry'});const verify=await sb(`/projects/${prod.id}/config/auth`);if(verify.smtp_host!=='smtp.resend.com'||verify.smtp_admin_email!=='support@wekeepyouspry.com')stop('SMTP_READBACK_FAILED');changes++;log('Production SMTP readiness','CONFIGURED DELIVERY_UNTESTED');});
await run('Resend owner test',async()=>{if(!testEmail){log('Resend owner test','SKIPPED NO_RECIPIENT');return;}if(!domain)stop('DEPENDENCY_FAILED');if(!apply){log('Resend owner test','WOULD_SEND_ONE_TEST');return;}const r=await re('/emails','POST',{from:'We Keep You Spry <concierge@wekeepyouspry.com>',to:[testEmail],subject:'SPRY provider activation test',text:'This is a test of SPRY outbound email. No customer campaign was activated.'});if(!r.id)stop('SEND_RECEIPT_MISSING');changes++;log('Resend owner test','ACCEPTED INBOX_CONFIRMATION_REQUIRED');});
console.log(JSON.stringify({mode:apply?'apply':'check',checks:steps.length,changes,blocked}));if(blocked||!steps.length)process.exitCode=1;
