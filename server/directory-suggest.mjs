// POST /api/directory-suggest: "Suggest a workflow" on /directory. The words go into the founder's review queue
// (supabase/directory-suggestions.sql) and nowhere else: nothing is published or emailed from here.
// Reuses the site's own pieces: the Origin check, bounded body and honeypot of /api/directory-email and the public
// spam guard (spry_public_rate, scope 'suggest', keyed by rateKey). "Thank you" is said only when the row is saved.
import {db,rpc,enabled,boundedText,uuid,emailOK,HttpError,rateKey} from './funnel.mjs';

const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(status,message)=>new Response(JSON.stringify({ok:status===200,message}),{status,headers});
export const TEXT_MIN=3,TEXT_MAX=600;
export const THANKS='Thank you. We read every suggestion before anything is added to the directory.';
export const NOT_SAVED='We could not confirm that was saved. Please try again later, or email hello@wekeepyouspry.com.';
export const LIMITED='Too many suggestions just now, so yours was not saved. Please try again in an hour.';
const LIVE_HOSTS=new Set(['wekeepyouspry.com','www.wekeepyouspry.com']);

export async function directorySuggest(request,env,deps={db}){
  if(request.method!=='POST')return reply(405,'Method not allowed.');
  if(request.headers.get('Origin')!==new URL(request.url).origin)return reply(403,'Invalid request origin.');
  if(!request.headers.get('content-type')?.includes('application/json'))return reply(415,'Invalid request format.');
  let d;try{d=JSON.parse(await boundedText(request,4000));}catch(e){return reply(e instanceof HttpError?e.status:400,'Invalid request.');}
  if(!d||typeof d!=='object'||Array.isArray(d))return reply(400,'Invalid request.');
  // Honeypot: a filled hidden field looks like success to the bot and does nothing.
  if(d['bot-field'])return reply(200,THANKS);
  // Control characters (not line breaks) are dropped; the text is stored as typed and only ever shown as plain text.
  const text=typeof d.suggestion==='string'?d.suggestion.replace(/\r\n?/g,'\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g,' ').trim():'';
  if(text.length<TEXT_MIN)return reply(400,'Please tell us the task, in a few words.');
  if(text.length>TEXT_MAX)return reply(400,'Please keep it under '+TEXT_MAX+' characters.');
  const email=typeof d.email==='string'?d.email.trim().toLowerCase():'';
  if(email&&!emailOK(email))return reply(400,'That email address does not look right. Fix it, or leave it empty.');
  if(typeof d.id!=='string'||!uuid.test(d.id))return reply(400,'Invalid request. Please reload the page.');
  if(!enabled(env)||env.SPRY_COMMERCIAL_ENABLED!=='true')return reply(503,NOT_SAVED);
  try{
    const saved=await rpc(deps.db(env),'spry_directory_suggest',{p_id:d.id,p_key:await rateKey(env,request),p_text:text,p_email:email,
      // Anything sent from a preview or a local copy is a test, never a real visitor's suggestion.
      p_is_test:!LIVE_HOSTS.has(new URL(request.url).hostname)});
    if(saved==='saved')return reply(200,THANKS);
    if(saved==='limited')return reply(429,LIMITED);
    return reply(502,NOT_SAVED);
  }catch(e){
    return reply(e instanceof HttpError&&e.status===503?503:502,NOT_SAVED);
  }
}
