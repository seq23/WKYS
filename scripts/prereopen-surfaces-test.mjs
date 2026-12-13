// Pre-reopen surfaces (frozen v7 design PD72 list; PD31, PD52, PD91, PD110, PD145; counsel panel, personal counsel
// last). Reads the BUILT pages (npm run build first) and the real webhook route. Pins:
// 1. US-only billing: said before payment on every surface a buyer reads; refused after payment on the real webhook
//    (refunded in full, never applied), with a missing country and a failed refund refused too;
// 2. the privacy page names each AI provider with its kept period, its flagged-content period and a check date, and
//    the PD52 research line; one "what we keep" table; the "only copy" line matches the portal;
// 3. the BAA clause (PD91) in the agreement, with matching lines on the privacy page and the terms;
// 4. the PD72 existing-orders email is held: no send without the owner switch, TEST goes only to the TEST inbox.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {createHmac} from 'node:crypto';

const read=p=>readFileSync(p,'utf8');
const text=h=>h.replace(/<script[\s\S]*?<\/script>/g,' ').replace(/<[^>]+>/g,' ').replace(/&amp;/g,'&').replace(/&#39;|&rsquo;|’/g,"'").replace(/&[a-z]+;/g,' ').replace(/\s+/g,' ');
const {US_BILLING_LINE,usBillingCheckoutFields,billingCountryAllowed}=await import('../server/billing-country.mjs');
const {contractLibrary,BAA_CLAUSE,US_BILLING_CLAUSE,POLICY_VERSION}=await import('../server/contract-library.mjs');
const agreement=contractLibrary.find(d=>d.kind==='assessment').body;
const privacyRaw=read('public/privacy.html'),privacy=text(privacyRaw),terms=text(read('public/terms.html')),refund=text(read('public/refund-policy.html'));

// ---- 1. US-only billing ----
const f=usBillingCheckoutFields();
assert.equal(f.billing_address_collection,'required','Stripe always collects the billing address');
assert.equal(f['custom_text[submit][message]'],US_BILLING_LINE,'Stripe shows the US-only line above its pay button');
assert.ok(US_BILLING_LINE.length<=1200,'within Stripe custom_text limit (1,200 characters)');
for(const [s,ok] of [[{customer_details:{address:{country:'US'}}},true],[{customer_details:{address:{country:'CA'}}},false],[{customer_details:{address:{country:'us'}}},false],[{customer_details:{address:{}}},false],[{customer_details:{}},false],[null,false]])
 assert.equal(billingCountryAllowed(s),ok,JSON.stringify(s));
// Before payment, on every surface: both checkouts (above the pay button), the agreement, terms, refund policy, privacy.
for(const [p,button] of [['ai-opportunity-assessment','purchase-submit'],['assessment-start','id="checkout"']]){
 const html=read(`public/${p}.html`),at=html.indexOf('id="checkout-acceptance"'),end=html.indexOf('</div>',at);
 assert.ok(at>0&&html.indexOf(button,at)>end,`${p}: acceptance block above the pay button`);
 assert.ok(text(html.slice(at,end)).includes(text(US_BILLING_LINE)),`${p}: US-only billing line at checkout, before payment`);
}
const usMeaning=/US billing addresses only[^.]*outside the United States is refunded in full, and no Blueprint is made/;
for(const [name,body] of [['agreement',agreement],['terms',terms],['refund policy',refund],['privacy',privacy]])assert.match(body,usMeaning,name+': US-only billing and the refusal');
assert.ok(agreement.includes(US_BILLING_CLAUSE)&&agreement.includes('POLICY '+POLICY_VERSION),'agreement carries the billing clause in the current version');

// The real webhook route: a paid $1,500 session whose fresh Stripe copy has a non-US (or no) billing country.
const {onRequest}=await import('../functions/api/funnel/[[path]].js');
const id='11111111-1111-4111-8111-111111111111',email='buyer@example.invalid',prod='https://wekeepyouspry.com';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_AUTOMATION_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_CHECKOUT_ENABLED:'true',SPRY_STRIPE_SECRET:'sk_live_fixture',SPRY_STRIPE_WEBHOOK_SECRET:'whsec_fixture',SPRY_RESEND_KEY:'re_fixture',SPRY_EMAIL_FROM:'Spry <hello@example.invalid>',SPRY_SUPABASE_URL:'https://fixture.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'fixture',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture'};
const session=address=>({id:'cs_live_fixture',livemode:true,mode:'payment',status:'complete',payment_status:'paid',currency:'usd',amount_total:150000,client_reference_id:id,metadata:{order_id:id},customer_details:{email,...(address===undefined?{}:{address})},customer_email:email,payment_intent:'pi_fixture'});
const sign=raw=>{const ts=Math.floor(Date.now()/1000);return `t=${ts},v1=${createHmac('sha256','whsec_fixture').update(ts+'.'+raw).digest('hex')}`;};
const original=globalThis.fetch;
async function deliver({event,fresh,refund=()=>Response.json({id:'re_fixture'}),mail=()=>Response.json({id:'em_fixture'})}){
 const calls=[];
 globalThis.fetch=async(url,o={})=>{const u=new URL(url);calls.push({path:u.pathname,method:o.method||'GET',headers:o.headers||{},body:o.body?String(o.body):''});
  if(u.pathname==='/v1/refunds')return refund();
  if(u.hostname==='api.resend.com')return mail();
  if(u.pathname.startsWith('/v1/checkout/sessions/'))return Response.json(fresh);
  if(u.pathname.includes('/rpc/'))return Response.json({state:'applied',workspace:'22222222-2222-4222-8222-222222222222'});
  if(u.pathname.endsWith('/spry_contacts'))return Response.json([]);
  throw Error('Unexpected fetch '+u.pathname);};
 try{const raw=JSON.stringify({id:'evt_fixture',type:'checkout.session.completed',livemode:true,data:{object:event}});
  const r=await onRequest({request:new Request(prod+'/api/funnel/webhook',{method:'POST',headers:{'Stripe-Signature':sign(raw)},body:raw}),env,params:{path:['webhook']}});
  return {status:r.status,calls,applied:calls.some(c=>c.path.includes('/rpc/spry_apply')),refunds:calls.filter(c=>c.path==='/v1/refunds'),mails:calls.filter(c=>c.path==='/emails')};}
 finally{globalThis.fetch=original;}
}
{ // US: applied, no refund.
 const r=await deliver({event:session({country:'US'}),fresh:session({country:'US'})});
 assert.equal(r.status,200);assert.ok(r.applied,'US billing: payment applied');assert.equal(r.refunds.length,0,'US billing: no refund');assert.equal(r.mails.length,0,'US billing: no refund email');
}
for(const [why,address] of [['Canada',{country:'CA'}],['no country',{}],['no address',undefined]]){
 const r=await deliver({event:session({country:'US'}),fresh:session(address)});
 assert.equal(r.status,200,why+': handled');assert.equal(r.applied,false,why+': never applied (no workspace, intake or Blueprint)');
 assert.equal(r.refunds.length,1,why+': refunded once');
 const b=new URLSearchParams(r.refunds[0].body);assert.equal(b.get('payment_intent'),'pi_fixture');assert.equal(b.get('amount'),null,why+': full refund (no partial amount)');
 assert.equal(b.get('metadata[refund_kind]'),'billing_outside_us');assert.equal(r.refunds[0].headers['Idempotency-Key'],'wkys-billing-outside-us-cs_live_fixture',why+': one refund per session, even on a retried webhook');
 // The backstop email (her yes 12 Dec 2026): the buyer is told why, once per session, after the refund.
 assert.equal(r.mails.length,1,why+': one refund email');const m=JSON.parse(r.mails[0].body);
 assert.deepEqual(m.to,[email],why+': to the email Stripe recorded');assert.match(m.text,/refunded/i);assert.match(m.text,/outside the United States/);assert.match(m.text,/\$1,500/);
 assert.equal(r.mails[0].headers['Idempotency-Key'],'wkys-non-us-refund-notice-cs_live_fixture',why+': one email per session');
 assert.ok(r.calls.findIndex(c=>c.path==='/v1/refunds')<r.calls.findIndex(c=>c.path==='/emails'),why+': the email follows a confirmed refund');
}
{ // A mail outage fails the webhook so Stripe retries; the payment is still never applied.
 const r=await deliver({event:session({country:'US'}),fresh:session({country:'FR'}),mail:()=>new Response('down',{status:503})});
 assert.notEqual(r.status,200,'mail down: the webhook fails, so Stripe retries it');assert.equal(r.applied,false,'mail down: still never applied');
}
{ // The event body says US but Stripe's own copy says otherwise: Stripe's copy wins (the event body is never trusted).
 const r=await deliver({event:session({country:'US'}),fresh:session({country:'GB'})});
 assert.equal(r.applied,false,'forged US in the event body is not believed');assert.equal(r.refunds.length,1);
}
for(const [why,refund] of [['Stripe down',()=>new Response('down',{status:503})],['no refund id',()=>Response.json({object:'refund'})]]){
 const r=await deliver({event:session({country:'US'}),fresh:session({country:'MX'}),refund});
 assert.notEqual(r.status,200,why+': the webhook fails, so Stripe retries it');assert.equal(r.applied,false,why+': still never applied');
}

// ---- 2. The privacy page ----
const providers=[...privacyRaw.matchAll(/<li><strong>(Anthropic|OpenAI|Google|Cloudflare)<\/strong>([\s\S]*?)<\/li>/g)].map(m=>[m[1],text(m[2])]);
assert.deepEqual(providers.map(p=>p[0]),['Anthropic','OpenAI','Google','Cloudflare'],'each AI provider named in its own row');
for(const [name,row] of providers){
 assert.match(row,/\b(\d+ days|keeps no inputs)/,name+': the period its terms state');
 assert.match(row,/flag/i,name+': its flagged-content period, or that none is published (PD145)');
 assert.match(row,/Checked \d{1,2} [A-Z][a-z]+ 20\d\d\./,name+': dated');
}
assert.match(privacy,/AI research of public sources about your industry: [^.]*searches the public web[^.]*\. The searches carry only your industry and your state, county or city, never your own words/,'PD52 research line, with what leaves');
assert.match(privacy,/Brave Search and Firecrawl; they receive nothing from your answers/,'every search service that receives anything is named');
const table=privacyRaw.slice(privacyRaw.indexOf('<table class="retention-table">'),privacyRaw.indexOf('</table>',privacyRaw.indexOf('retention-table')));
assert.ok(table.length>100,'one "what we keep, for how long" table');
for(const re of [/intake answers[\s\S]*7 days after delivery/i,/14 days after the latest delivery/,/record of your order, with no intake answers/,/Stripe/,/Backups/,/AI providers/])assert.match(text(table),re,'table row: '+re);
const {filesDeletedNotice}=await import('../assets/blueprint-view.js');
const portalOnlyCopy=filesDeletedNotice('2026-12-12T12:00:00Z').deleted.match(/The copy you saved is the only copy we can give you\./)?.[0];
assert.ok(portalOnlyCopy,'the portal carries the only-copy sentence');
assert.ok(privacy.includes(portalOnlyCopy),'privacy: the only-copy line matches the portal word for word');
assert.doesNotMatch(privacy,/The copy you save is the only copy after that/,'privacy: the old only-copy line is gone');
// Policy 2026-12-12-v8: the Backups row says only what the backup and restore-drill runs prove (WKYS Actions runs
// 49060867181 first encrypted backup, 49061047297 restore drill with deletions re-applied; docs/DB-BACKUP.md).
{
 const row=text(table).match(/Backups (.*?)(?= Our AI providers)/)?.[1]??'';
 assert.ok(row.length>80,'privacy: the Backups row is read');
 assert.match(row,/encrypt/i,'backups row: encrypted');
 assert.match(row,/\bour (own )?(private )?(storage|bucket)/i,'backups row: kept in our own storage, not a provider schedule');
 assert.match(row,/(about a week|within (7|seven) days)/i,'backups row: each backup gone in about a week');
 assert.match(row,/month[^.]*restore|restore[^.]*month/i,'backups row: a monthly restore test');
 assert.match(row,/(already deleted|deleted)[^.]*(erased|deleted|removed)[^.]*again|re-?(erase|appl)/i,'backups row: a restored copy re-applies deletions before use');
 assert.doesNotMatch(row,/provider.s (routine )?(backups|schedule)/i,'backups row: the old provider-schedule sentence is gone');
}

// ---- 3. The BAA clause (PD91) ----
assert.ok(agreement.includes(BAA_CLAUSE),'agreement: the PD91 clause word for word');
{const {line}=await import('../server/line-sets.mjs');assert.ok(BAA_CLAUSE.length>100&&BAA_CLAUSE===line('health_ba_clause'),'PD91 clause is the pinned line-sets text');}
for(const [name,body] of [['privacy',privacy],['terms',terms]])assert.match(body,/not (act as )?a HIPAA business associate and do not sign business associate agreements.{0,120}?(patient|protected health information)/,name+': BAA line with what never to enter');

// ---- 4. The PD72 existing-orders email is held ----
{
 const {sendRetentionChangeNotice,retentionChangeEmail,RETENTION_NOTICE_SWITCH,RETENTION_NOTICE_SWITCH_ON,TEST_FIRST_LINE}=await import('../server/retention-change-email.mjs');
 const now=Date.parse('2026-12-12T15:00:00Z'),DAY=86400000,orders=[{id:'o1',email:'buyer@example.invalid',filesUntil:new Date(now+31*DAY).toISOString(),link:'https://wekeepyouspry.com/client'}];
 const mail={SPRY_RESEND_KEY:'re_fixture',SPRY_EMAIL_FROM:'Spry <hello@example.invalid>'};
 let calls=[];const request=async(url,o)=>{calls.push({url,body:JSON.parse(o.body),key:o.headers['Idempotency-Key']});return {id:'em_'+calls.length};};
 for(const sw of [undefined,'','on','true','yes','owner-approved ','OWNER-APPROVED']){
  calls=[];await assert.rejects(sendRetentionChangeNotice({env:{...mail,...(sw===undefined?{}:{[RETENTION_NOTICE_SWITCH]:sw})},mode:'send',orders,request,now}),/OWNER_SWITCH_OFF/,'switch '+JSON.stringify(sw)+' refuses');
  assert.equal(calls.length,0,'no network call without the exact owner switch');
 }
 calls=[];await assert.rejects(sendRetentionChangeNotice({env:mail,orders,request,now}),/MODE_UNKNOWN/);assert.equal(calls.length,0,'no mode, no send');
 calls=[];await assert.rejects(sendRetentionChangeNotice({env:mail,mode:'test',orders,request,now}),/TEST_INBOX_MISSING/);assert.equal(calls.length,0,'TEST needs the TEST inbox');
 calls=[];const t=await sendRetentionChangeNotice({env:{...mail,WKYS_TEST_INBOX:'owner-test@example.invalid'},mode:'test',orders,request,now});
 assert.equal(calls.length,1,'TEST sends exactly one');assert.deepEqual(calls[0].body.to,['owner-test@example.invalid'],'TEST goes only to the TEST inbox, never an order address');
 assert.match(calls[0].body.subject,/^TEST — /);assert.ok(calls[0].body.text.startsWith(TEST_FIRST_LINE),'TEST marked in the first line');assert.equal(t[0].order,'TEST');
 calls=[];const sent=await sendRetentionChangeNotice({env:{...mail,[RETENTION_NOTICE_SWITCH]:RETENTION_NOTICE_SWITCH_ON},mode:'send',orders,request,now});
 assert.equal(sent.length,1);assert.equal(calls[0].key,'wkys-retention-change-o1','one email per order, even if re-run');
 const m=retentionChangeEmail({filesUntil:orders[0].filesUntil,link:orders[0].link,now});
 assert.match(m.text,/We've changed how long we keep Blueprints: we now delete them\. Your files stay available until [A-Z][a-z]+ \d{1,2}, 20\d\d: https:\/\/wekeepyouspry\.com\/client\. After that, we delete our copies and keep only a record of your order with no contents\./,'PD72 wording');
 assert.throws(()=>retentionChangeEmail({filesUntil:new Date(now+29*DAY).toISOString(),link:orders[0].link,now}),/NOTICE_UNDER_30_DAYS/,'at least 30 days notice');
 assert.throws(()=>retentionChangeEmail({filesUntil:'soon',link:orders[0].link,now}),/DATE_UNREADABLE/);
 assert.throws(()=>retentionChangeEmail({filesUntil:orders[0].filesUntil,link:'',now}),/LINK_MISSING/);
 // Nothing in the app imports it: the only ways out are the explicit calls above.
 const walk=d=>readdirSync(d).flatMap(x=>{const q=join(d,x);return statSync(q).isDirectory()?walk(q):/\.(m?js)$/.test(q)?[q]:[];});
 const importers=[...walk('functions'),...walk('server'),...walk('assets')].filter(p=>p!=='server/retention-change-email.mjs'&&read(p).includes('retention-change-email'));
 assert.deepEqual(importers,[],'no app path imports the held email');
}
console.log(`PREREOPEN_SURFACES_PASS US-only billing on 6 surfaces + refused on the real webhook (3 non-US shapes, forged body, 2 refund failures); ${providers.length} providers dated with flagged periods + PD52 line; table; only-copy matches portal; BAA clause; existing-orders email held behind the owner switch`);
