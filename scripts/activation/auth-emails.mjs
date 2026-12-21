// Supabase Auth emails for WKYS: the first-sign-in invite and the sign-in link, in WKYS words (supabase/auth-email/),
// plus the redirect settings those links need. Production had Supabase's defaults ("You've been invited") and
// site_url http://localhost:3000 with an empty redirect allow list, so a customer's link fell back to localhost.
//   node scripts/activation/auth-emails.mjs            read-only: prints MATCH/DIFF per field, exit 1 on any DIFF
//   node scripts/activation/auth-emails.mjs --apply    PATCHes only the fields below, reads them back, exit 1 unless all MATCH
// Needs SUPABASE_WKYS_ACCESS_TOKEN (vault:run). Prints field names only, never values of secrets.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const PROJECT='lbjpyzdeialdzookrcyy';
export const INVITE_SUBJECT='Your private We Keep You Spry workspace';
export const SIGN_IN_SUBJECT='Open your We Keep You Spry workspace';
export const LINK_SECONDS=3600; // the sign-in email says "expires in 1 hour"
const template=name=>readFileSync(new URL('../../supabase/auth-email/'+name,import.meta.url),'utf8');

export function desiredAuthConfig(){
 return {
  site_url:'https://wekeepyouspry.com',
  uri_allow_list:'https://wekeepyouspry.com/**',
  smtp_sender_name:'We Keep You Spry',
  mailer_subjects_invite:INVITE_SUBJECT,
  mailer_templates_invite_content:template('invite.html'),
  mailer_subjects_magic_link:SIGN_IN_SUBJECT,
  mailer_templates_magic_link_content:template('magic-link.html'),
 };
}

// What a customer sees, with Supabase's template variables filled in (TEST copies and screenshots only).
export function renderAuthEmail(kind,{email,url,redirectTo='https://wekeepyouspry.com/client'}){
 const c=desiredAuthConfig();const html=kind==='invite'?c.mailer_templates_invite_content:kind==='magic_link'?c.mailer_templates_magic_link_content:null;
 if(!html)throw Error('UNKNOWN_AUTH_EMAIL');
 return {subject:kind==='invite'?c.mailer_subjects_invite:c.mailer_subjects_magic_link,html:html.replaceAll('{{ .ConfirmationURL }}',url).replaceAll('{{ .RedirectTo }}',redirectTo).replaceAll('{{ .Email }}',email).replaceAll('{{ .Token }}','123456').replaceAll('{{ .TokenHash }}','TEST-SAMPLE-HASH')};
}

export function compare(live){
 const want=desiredAuthConfig();const rows=Object.keys(want).map(k=>[k,live?.[k]===want[k]?'MATCH':'DIFF']);
 rows.push(['mailer_otp_exp',live?.mailer_otp_exp===LINK_SECONDS?'MATCH':'DIFF']);
 return rows;
}

async function main(){
 const apply=process.argv.includes('--apply');const token=process.env.SUPABASE_WKYS_ACCESS_TOKEN;
 if(!token){console.error('NAMED STOP [SUPABASE_WKYS_ACCESS_TOKEN_MISSING]');process.exit(2);}
 const url='https://api.supabase.com/v1/projects/'+PROJECT+'/config/auth';const headers={authorization:'Bearer '+token,'content-type':'application/json'};
 const read=async()=>{const r=await fetch(url,{headers,signal:AbortSignal.timeout(20000)});if(r.status!==200){console.error('NAMED STOP [AUTH_CONFIG_READ_'+r.status+']');process.exit(1);}return r.json();};
 let live=await read();
 if(live.mailer_otp_exp!==LINK_SECONDS){console.error('NAMED STOP [LINK_EXPIRY_NOT_1_HOUR] the sign-in email would state a false expiry');process.exit(1);}
 if(apply){const r=await fetch(url,{method:'PATCH',headers,body:JSON.stringify(desiredAuthConfig()),signal:AbortSignal.timeout(20000)});if(r.status!==200){console.error('NAMED STOP [AUTH_CONFIG_PATCH_'+r.status+']');process.exit(1);}live=await read();}
 const rows=compare(live);for(const [k,v] of rows)console.log(v.padEnd(5),k);
 const diff=rows.filter(([,v])=>v!=='MATCH').length;console.log(JSON.stringify({mode:apply?'apply':'check',fields:rows.length,diff}));if(diff)process.exitCode=1;
}
if(process.argv[1]===fileURLToPath(import.meta.url))await main();
