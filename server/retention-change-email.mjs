// The PD72 email to orders already told the old retention period (frozen v7 design PD72, ⭐8: contracts counsel,
// personal counsel last). Anyone told the Blueprint stays until they ask gets notice and at least 30 days to download
// before their files are deleted. Built from a date and a link only: no answer, Blueprint or business text is an input.
//
// HELD: nothing in the app calls this. Two ways out, both explicit:
// - mode 'test': one marked TEST email to env.WKYS_TEST_INBOX only (the owner's own inbox, set in the environment,
//   never in this public repo), with TEST in the subject and the first line. No order is read or changed.
// - mode 'send': real buyers, refused before any network call unless env.WKYS_RETENTION_NOTICE_SEND is exactly
//   'owner-approved' (her switch). The deletion of these orders' files on the date named is a separate, later build.
import {plainDate} from '../assets/blueprint-view.js';

const DAY=86400000;
export const RETENTION_NOTICE_SWITCH='WKYS_RETENTION_NOTICE_SEND';
export const RETENTION_NOTICE_SWITCH_ON='owner-approved';
export const RETENTION_CHANGE_SUBJECT='We now delete Blueprints: save your files by the date below';
export const TEST_FIRST_LINE='TEST: this is a test of the retention-change notice. No order is affected and no customer received it.';

// filesUntil: ISO date the files stay available until (at least 30 days after now). link: the private-workspace link.
export function retentionChangeEmail({filesUntil,link,now=Date.now()}={}){
 const until=typeof filesUntil==='string'?Date.parse(filesUntil):NaN;
 if(!Number.isFinite(until))throw Error('DATE_UNREADABLE');
 if(until-now<30*DAY)throw Error('NOTICE_UNDER_30_DAYS');
 if(typeof link!=='string'||!/^https:\/\/[^\s]+$/.test(link))throw Error('LINK_MISSING');
 const date=plainDate(new Date(until).toISOString());
 return {subject:RETENTION_CHANGE_SUBJECT,text:['Hello,','',
  `We've changed how long we keep Blueprints: we now delete them. Your files stay available until ${date}: ${link}. After that, we delete our copies and keep only a record of your order with no contents.`,
  '','How we handle data: https://wekeepyouspry.com/privacy'].join('\n')};
}

async function resend(env,request,{to,subject,text,key}){
 if(!env.SPRY_RESEND_KEY||!env.SPRY_EMAIL_FROM)throw Error('MAIL_NOT_CONFIGURED');
 const out=await request('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.SPRY_RESEND_KEY,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({from:env.SPRY_EMAIL_FROM,to:[to],subject,text})});
 if(typeof out?.id!=='string'||!out.id)throw Error('MAIL_NOT_CONFIRMED');
 return out.id;
}

// orders: [{id, email, filesUntil, link}]. Returns [{order, id}] for each confirmed send; throws on the first failure.
export async function sendRetentionChangeNotice({env={},mode,orders=[],request,now=Date.now()}={}){
 if(mode==='test'){
  const to=env.WKYS_TEST_INBOX;
  if(typeof to!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to))throw Error('TEST_INBOX_MISSING');
  const mail=retentionChangeEmail({filesUntil:new Date(now+30*DAY).toISOString(),link:'https://wekeepyouspry.com/client',now});
  const id=await resend(env,request,{to,subject:'TEST — '+mail.subject,text:TEST_FIRST_LINE+'\n\n'+mail.text,key:'wkys-retention-change-test-'+new Date(now).toISOString().slice(0,10)});
  return [{order:'TEST',id}];
 }
 if(mode!=='send')throw Error('MODE_UNKNOWN');
 if(env[RETENTION_NOTICE_SWITCH]!==RETENTION_NOTICE_SWITCH_ON)throw Error('OWNER_SWITCH_OFF');
 const mails=orders.map(o=>{if(typeof o?.id!=='string'||typeof o.email!=='string'||!o.email.includes('@'))throw Error('ORDER_UNREADABLE');return [o,retentionChangeEmail({filesUntil:o.filesUntil,link:o.link,now})];});
 const sent=[];
 for(const [o,mail] of mails)sent.push({order:o.id,id:await resend(env,request,{to:o.email,...mail,key:'wkys-retention-change-'+o.id})});
 return sent;
}
