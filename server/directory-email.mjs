// POST /api/directory-email: emails one directory one-pager to the address typed on its page.
// Reuses the site's own pieces, no new store: the contact is saved with spry_capture as kind 'directory_reader'
// (supabase/directory-reader.sql: its own stage, out of the Blueprint pipeline and inquiry emails; she gets a
// "SPRY founder: directory reader" notice for each one; attribution utm_source=directory), the per-IP limit is publicRate('capture'), the email goes through the
// site's Resend sender (commercial.mjs mail), and a ticked marketing box starts the existing double opt-in
// (optin -> confirm email -> /marketing-preferences unsubscribe). Nothing else is ever sent from this form.
import {optin,mail} from './commercial.mjs';
import {capture,db,enabled,boundedText,uuid,emailOK,HttpError,publicRate} from './funnel.mjs';
import {findEntry,entryText} from '../site/directory.mjs';
import {renderBrandedEmailHtml} from './referral-codes.mjs';

const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(status,message)=>new Response(JSON.stringify({ok:status===200,message}),{status,headers});
export const SENT='Sent. Check your inbox in a minute (and your spam folder, just in case).';
export const SENT_CONFIRM=SENT+' You will also get a separate email asking you to confirm the newsletter.';
export const UNAVAILABLE='Email is not available right now. Everything in the one-pager is on this page, so you can bookmark or print it.';

export async function directoryEmail(request,env,deps={capture,optin,mail,publicRate,db}){
  if(request.method!=='POST')return reply(405,'Method not allowed.');
  if(request.headers.get('Origin')!==new URL(request.url).origin)return reply(403,'Invalid request origin.');
  if(!request.headers.get('content-type')?.includes('application/json'))return reply(415,'Invalid request format.');
  let d;try{d=JSON.parse(await boundedText(request,4000));}catch(e){return reply(e instanceof HttpError?e.status:400,'Invalid request.');}
  if(!d||typeof d!=='object'||Array.isArray(d))return reply(400,'Invalid request.');
  // Honeypot: a filled hidden field looks like success to the bot and does nothing.
  if(d['bot-field'])return reply(200,SENT);
  const email=typeof d.email==='string'?d.email.trim().toLowerCase():'';
  if(!emailOK(email))return reply(400,'Please enter a valid email address.');
  const entry=typeof d.slug==='string'?findEntry(d.slug):null;
  if(!entry)return reply(400,'That one-pager was not found. Please reload the page.');
  if(typeof d.id!=='string'||!uuid.test(d.id))return reply(400,'Invalid request. Please reload the page.');
  if(!enabled(env)||env.SPRY_COMMERCIAL_ENABLED!=='true'||!env.SPRY_RESEND_KEY||!env.SPRY_EMAIL_FROM)return reply(503,UNAVAILABLE);
  const marketing=d.marketing===true;
  try{
    await deps.publicRate(env,request,'capture');
    const contact=await deps.capture(env,{id:d.id,email,name:'Directory reader',company:'',one_pager:entry.slug,consent:true,marketing,attribution:{utm_source:'directory',utm_medium:'one-pager',utm_campaign:entry.slug,landing:'/directory/'+entry.slug+'/'}},'directory_reader');
    const origin=new URL(request.url).origin;
    const body=entryText(entry,origin)+'\n\nYou asked for this on '+origin+'/directory/'+entry.slug+'/. We will not email you again unless you ticked the newsletter box and confirm it.\nQuestions: reply to this email.';
    const subject='Your AI one-pager: '+entry.title;
    // Her note 20 Dec 2026 ("neither are formatted emails"): the same branded layout as every other email, with a real
    // button to the page on the first screen. The plain text stays as the fallback.
    const html=renderBrandedEmailHtml({subject,bodyText:body,ctaUrl:origin+'/directory/'+entry.slug+'/',ctaLabel:'Open the one-pager →',ctaAfterBlocks:2});
    await deps.mail(env,email,subject,body,d.id,undefined,html);
    if(marketing)await deps.optin(env,deps.db(env),{id:contact});
    return reply(200,marketing?SENT_CONFIRM:SENT);
  }catch(e){
    if(e instanceof HttpError&&e.status===429)return reply(429,e.message);
    return reply(502,'That did not go through. Please try again in a minute; everything is also on this page.');
  }
}
