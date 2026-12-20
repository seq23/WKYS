// The one-press "Open your Blueprint" link (founder walk item 34): safe by construction, and every failure ends at the sign-in page.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {lifecycleTick} from '../server/launch.mjs';
import {newToken,tokenHash,mintOpenLink,redeemOpenLink,TOKEN_RE,openLinkURL} from '../server/open-link.mjs';
const id='11111111-1111-4111-8111-111111111111',email='Buyer@Example.invalid';
const logged=[];for(const k of ['log','error','warn','info','debug'])console[k]=(...a)=>logged.push(a.map(String).join(' '));
// ---- token + hash
const t=newToken();assert.match(t,TOKEN_RE);assert.notEqual(t,newToken(),'tokens repeat');
assert.match(await tokenHash(t),/^[0-9a-f]{64}$/);assert.equal(await tokenHash('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad','sha256 wrong');
// ---- redeem: the database says the state, the provider makes the session
const env={SPRY_SUPABASE_URL:'https://x.supabase.invalid/',SPRY_FUNNEL_SERVICE_KEY:'service-secret',SPRY_SUPABASE_PUBLISHABLE_KEY:'pub-key'};
let dbState={state:'ok',email},hits=[],fetchPlan;
const call=async(p,m,b)=>{assert(p.endsWith('/rest/v1/rpc/spry_open_link_redeem')||p.endsWith('/rest/v1/rpc/spry_open_link_mint'));hits.push({p,b});if(dbState==='boom')throw new Error('db down');return p.endsWith('redeem')?dbState:dbState.mint;};
const fetcher=async(u,o)=>{hits.push({u,o});return fetchPlan(u,o);};
const goodPlan=u=>u.endsWith('/auth/v1/admin/generate_link')?{hashed_token:'h'.repeat(40)}:{access_token:'access.jwt-1',refresh_token:'REFRESH-SECRET',expires_in:3600,user:{email}};
const run=(tok=t,opts={})=>redeemOpenLink(env,call,tok,{fetcher,...opts});
fetchPlan=goodPlan;
let r=await run();assert.deepEqual(r,{state:'ok',access_token:'access.jwt-1',expires_in:3600},'ok must return only the access token');
assert(!JSON.stringify(r).includes('REFRESH-SECRET'),'refresh token leaked');
const redeemArg=hits.find(h=>h.p?.endsWith('redeem')).b;assert.deepEqual(redeemArg,{p_hash:await tokenHash(t)},'redeem sent something other than the hash');assert(!JSON.stringify(hits).includes('"'+t+'"'),'raw token sent to the database');
const gen=hits.find(h=>h.u?.endsWith('generate_link'));assert.equal(JSON.parse(gen.o.body).email,'buyer@example.invalid');assert.equal(gen.o.headers.Authorization,'Bearer service-secret');
const ver=hits.find(h=>h.u?.endsWith('/auth/v1/verify'));assert.equal(ver.o.headers.apikey,'pub-key','session must be traded with the publishable key');assert(!ver.o.headers.Authorization,'service key sent to verify');
// reused / expired: the address only, never a session, the provider never called
for(const st of ['used','expired']){hits=[];dbState={state:st,email};r=await run();assert.deepEqual(r,{state:st,email:'buyer@example.invalid'});assert(!hits.some(h=>h.u),st+' link reached the provider');}
// forged, malformed, wrong length
for(const bad of [undefined,null,'',123,{},'short','a'.repeat(44),'a'.repeat(42)+'!',t+'x',' '+t]){hits=[];r=await redeemOpenLink(env,call,bad,{fetcher});assert.deepEqual(r,{state:'unknown'});assert.equal(hits.length,0,'a malformed token reached the database: '+String(bad));}
dbState={state:'unknown'};r=await run();assert.deepEqual(r,{state:'unknown'});assert(!('email' in r),'a forged token learned an address');
dbState={state:'unknown',email};r=await run();assert(!('email' in r),'unknown must never carry an address');
// outage: database down, provider down, provider returns junk -> never a session
hits=[];dbState='boom';r=await run();assert.deepEqual(r,{state:'error'});
dbState={state:'ok',email};
for(const [name,plan] of Object.entries({
 generate_link_fails:u=>{throw new Error('provider 500');},
 no_hashed_token:u=>({}),
 verify_fails:u=>{if(u.endsWith('generate_link'))return {hashed_token:'x'.repeat(30)};throw new Error('provider 400');},
 verify_no_access_token:u=>u.endsWith('generate_link')?{hashed_token:'x'.repeat(30)}:{error:'bad'}})){
 fetchPlan=plan;r=await run();assert.equal(r.state,'error',name);assert(!r.access_token,name+' signed in');assert.equal(r.email,'buyer@example.invalid',name+': the sign-in page needs the address');}
fetchPlan=goodPlan;
// unconfigured keys and an out-of-scope address (isolated acceptance) never sign in
for(const e2 of [{...env,SPRY_FUNNEL_SERVICE_KEY:''},{...env,SPRY_SUPABASE_PUBLISHABLE_KEY:undefined}]){r=await redeemOpenLink(e2,call,t,{fetcher});assert.equal(r.state,'error');assert(!r.access_token);}
r=await run(t,{acceptable:()=>false});assert.deepEqual(r,{state:'error'},'out-of-scope address got a session or was revealed');
dbState={state:'expired',email};r=await run(t,{acceptable:()=>false});assert.deepEqual(r,{state:'expired'});dbState={state:'ok',email};
// signup type from the provider is passed through to verify
fetchPlan=u=>u.endsWith('generate_link')?{hashed_token:'x'.repeat(30),verification_type:'signup'}:{access_token:'a.b-c',expires_in:'oops'};hits=[];r=await run();assert.equal(JSON.parse(hits.find(h=>h.u?.endsWith('verify')).o.body).type,'signup');assert.equal(r.expires_in,3600);fetchPlan=goodPlan;
// ---- mint: stored hash only; a refused store means no link
hits=[];dbState={mint:true};const minted=await mintOpenLink(call,id);assert.match(minted,TOKEN_RE);assert.equal(hits[0].b.p_hash,await tokenHash(minted));assert.equal(hits[0].b.p_hours,24);assert(!JSON.stringify(hits).includes(minted),'raw token sent to the database on mint');
dbState={mint:false};assert.equal(await mintOpenLink(call,id),null);dbState='boom';assert.equal(await mintOpenLink(call,id),null);
// ---- the email: button signs in, secret in the fragment only, minted only for blueprint_ready
let minting='ok',mints=[],bound,finished,job={id,contact_id:id,lease_id:id,kind:'blueprint_ready',dedupe_key:'k',attempts:1};
const lcall=async(p,m,b)=>{if(p.endsWith('spry_lifecycle_claim'))return [job];if(p.endsWith('spry_open_link_mint')){mints.push(b);if(minting==='throw')throw new Error('db');return minting==='ok';}if(p.endsWith('spry_bind_lifecycle_payload')){bound=b.p_payload;return true;}if(p.includes('spry_lifecycle_eligible?'))return [{}];if(p.includes('spry_campaign_templates?'))return [{enabled:true,marketing:false,subject:'Your Blueprint is ready',body:'Your SPRY AI Blueprint is ready. It is waiting in your private workspace.\n\nWhat is waiting inside\n- The Blueprint and the Workbook\n- Your AI system kit\n\nFor your privacy, we do not attach your Blueprint to email.\n\n{{REFERRAL_BLOCK}}'}];if(p.includes('spry_marketing_preferences?'))return [{confirmed_at:null,unsubscribe_token:id}];if(p.includes('spry_orders?'))return [];if(p.includes('spry_contacts?'))return [{email:'example@example.invalid'}];if(p.includes('spry_launch_settings?'))return [{campaigns_enabled:true}];if(p.includes('spry_commercial_settings?'))return [{marketing_enabled:true,mailing_address:'Approved business address'}];if(p.includes('spry_automation_settings?'))return [{paused:false,email_enabled:true}];if(p.includes('spry_lifecycle_jobs?')){finished=b;return [b];}throw Error(p);};
globalThis.fetch=async(u,o)=>{assert.equal(u,'https://api.resend.com/emails');return new Response(JSON.stringify({id:'receipt'}),{status:200});};
const lenv={SPRY_RESEND_WEBHOOK_SECRET:'mock',SPRY_RESEND_KEY:'mock',SPRY_EMAIL_FROM:'concierge@wekeepyouspry.com'};
const first=await lifecycleTick(lenv,lcall);assert.equal(first.state,'done');
let mail=JSON.parse(bound);assert.equal(mints.length,1);
const tok=mail.text.match(/https:\/\/wekeepyouspry\.com\/client#open=([A-Za-z0-9_-]{43})\n/)?.[1];assert(tok,'text link carries the one-press token in the fragment');
assert.equal(mints[0].p_hash,await tokenHash(tok),'the stored hash is not the hash of the emailed token');assert.equal(mints[0].p_contact,id);assert(!JSON.stringify(mints).includes(tok),'raw token stored by the database call');
assert(mail.html.includes('href="https://wekeepyouspry.com/client#open='+tok+'"'),'the button does not carry the one-press link');assert.match(mail.html,/Open your Blueprint/);assert.match(mail.text,/Open your Blueprint \(one press, good for 24 hours\): https:/);
assert(!/[?&][^\s"]*open=/.test(mail.text+mail.html),'the token must never ride in a query string');
assert(!logged.join('\n').includes(tok),'the token reached a log');
// a re-sent Blueprint shares its subject; the line above the button carries the day it was finished so Gmail does not fold the button under '...'
{job={...job,kind:'blueprint_ready',due_at:'2026-12-20T18:00:00Z'};minting='ok';await lifecycleTick(lenv,lcall);const m=JSON.parse(bound);
 assert.match(m.text,/Finished December 20, 2026\.\n\nOpen your Blueprint \(one press/,'text: the finished day sits right above the link');
 assert(m.html.indexOf('Finished December 20, 2026.')>0&&m.html.indexOf('Finished December 20, 2026.')<m.html.indexOf('href="https://wekeepyouspry.com/client#open='),'html: the finished day sits above the button');
 {const before=m.html.slice(0,m.html.indexOf('href="https://wekeepyouspry.com/client#open=')),blocks=(before.match(/<(p|ul) style="margin:0 0 16px/g)||[]).length;assert(blocks<=2,'html: the button sits under the opening sentence and the finished day, on a phone\'s first screen (founder walk 34); '+blocks+' paragraphs come before it');}
 assert.match(m.html,/Or copy this link[\s\S]*?<\/p>/);assert(/<p style="margin:8px 0 20px;[^"]*">Or copy this link/.test(m.html),'html: a gap separates the copy-link line from the paragraph under the button');
 job={...job,due_at:'2026-12-21T18:00:00Z'};await lifecycleTick(lenv,lcall);assert.notEqual(JSON.parse(bound).text,m.text,'two revisions must not send the same text');
 job={...job,due_at:undefined};await lifecycleTick(lenv,lcall);assert.doesNotMatch(JSON.parse(bound).text,/Finished/,'no due date: no invented date');
 job={id,contact_id:id,lease_id:id,kind:'blueprint_ready',dedupe_key:'k',attempts:1};}
// a store failure falls back to the plain workspace link, the email still goes
for(const m of ['no','throw']){minting=m;mints=[];assert.equal((await lifecycleTick(lenv,lcall)).state,'done');mail=JSON.parse(bound);assert(!/#open=/.test(mail.text+mail.html),m+': a half-made link was emailed');assert.match(mail.text,/Your private workspace: https:\/\/wekeepyouspry\.com\/client\n/);}
// no other email kind mints a sign-in link
minting='ok';mints=[];for(const kind of ['blueprint_momentum_check','assessment_welcome','files_reminder_daily']){job={...job,kind};await lifecycleTick(lenv,lcall).catch(()=>{});}assert.equal(mints.length,0,'a link was minted for another email kind');
// ---- the page and the route
const client=await readFile(new URL('../assets/client.js',import.meta.url),'utf8');
const iOpen=client.indexOf("fragment.get('open')");assert(iOpen>0,'client.js never reads the open link');
const seg=client.slice(iOpen,iOpen+2200);
assert(seg.indexOf('history.replaceState')>0&&seg.indexOf('history.replaceState')<seg.indexOf("'open-link'"),'the fragment is not stripped before the exchange');
assert(/elements\.email/.test(seg)&&/input\.value=email/.test(seg),'an expired link must fill in the email');
assert(!/localStorage|sessionStorage|console\./.test(seg),'the token or session is stored or logged');
const route=await readFile(new URL('../functions/api/funnel/[[path]].js',import.meta.url),'utf8');
const iR=route.indexOf("path==='open-link'");assert(iR>0&&/method==='POST'/.test(route.slice(iR,iR+60)),'open-link must be POST only');
const routeLine=route.slice(iR,route.indexOf('\n',iR));assert(!/refresh_token|console\./.test(routeLine),'route echoes a refresh token or logs');
assert(/access_token:out\.access_token,expires_in:out\.expires_in/.test(routeLine),'route returns more than the access token');
assert.equal(openLinkURL('https://a.b','T'),'https://a.b/client#open=T');
const sql=await readFile(new URL('../supabase/buyer-open-link.sql',import.meta.url),'utf8');
for(const need of [/token_hash text primary key check\(token_hash ~ '\^\[0-9a-f\]\{64\}\$'\)/,/enable row level security/,/revoke all on public\.spry_open_links from public,anon,authenticated/,/update public\.spry_open_links set used_at=now\(\) where token_hash=p_hash and used_at is null and expires_at>now\(\)/,/p_hours not between 1 and 24/,/grant execute on function public\.spry_open_link_redeem\(text\) to service_role/,/values\('buyer-open-link'\) on conflict do nothing/])assert(need.test(sql),'SQL missing '+need);
assert(!/grant[^;]*to (anon|authenticated|public)/i.test(sql),'SQL grants to a signed-in role');
process.stdout.write('open-link ok\n');
