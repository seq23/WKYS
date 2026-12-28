// Design v7 intake and checkout pieces (frozen design 12 Dec 2026): IF162 device, IF123 dash_home with PD118's ordered
// "You decide" rule, IF128 domain_login, IF130 venture domain, IF153 household page with the iCloud and Outlook.com
// notes, IF161 it_modes, IF163 the c21 lane column, IF90/IF114 the phone path, and PD97/IF56 "Buying for": checkout
// metadata, the first-screen switch and a pe submit blocked under "myself". Real modules and the real route handler;
// only the network is faked.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as I from '../assets/intake-v2.js';
import * as B from '../assets/buying-for.js';
import {onRequest,checkoutRecoveryHash} from '../functions/api/funnel/[[path]].js';
import {encryptProviderKey} from '../server/ai-providers.mjs';
import {createHash} from 'node:crypto';
import {commercialContractLibrary} from '../server/contract-library.mjs';
import {hash} from '../server/commercial.mjs';
const agreementBody=commercialContractLibrary.find(d=>d.kind==='assessment').body,AGREEMENT={id:'55555555-5555-4555-8555-555555555555',kind:'assessment',version:3,body:agreementBody,body_hash:await hash(agreementBody),counsel_reference:'owner approval 5 Dec 2026'};

const TYPES=I.BUYER_TYPES.map(t=>t.id),F=id=>I.ALL_FIELDS.get(id),vis=(t,id)=>I.visibleFor(F(id),t);
const status=fn=>{try{fn();return 200;}catch(e){return e.status||500;}};
const opts=(id,t,v)=>I.optionsFor(F(id),t,v).map(x=>x.id);

// 1. Who sees what.
for(const t of TYPES){
 assert.ok(vis(t,'device'),t+' sees device');
 assert.equal(vis(t,'it_modes'),['functional','ai_leader','technology','champion','division'].includes(t),t+' it_modes');
 assert.equal(vis(t,'dash_home'),['owner','solo','multi_venture','combined'].includes(t),t+' dash_home');
 assert.equal(vis(t,'home_page'),t==='individual',t+' home_page');
}
assert.deepEqual(opts('device','solo'),['mac','windows','chromebook','tablet','phone']);
assert.deepEqual(opts('it_modes','technology'),['browser','desktop_app','terminal'],'all three setup modes offered');
for(const id of ['device','it_modes','dash_home','domain_login','mv_dash_domain','home_page'])assert.ok(!F(id).req&&!F(id).reqIf&&!F(id).prefill,id+' optional, never pre-answered');
assert.equal(F('c21').colsFor('combined'),null,'combined sees the lane column');assert.equal(F('c21').colsFor('owner'),2,'others do not');
assert.equal(I.normalizeIntakeV2({c1:'combined',c21:[{tool:'Zoom',usd:'15',lane:'personal'},{tool:'Canva'}]}).c21[1].lane,undefined,'blank lane stays blank (business)');
assert.equal(status(()=>I.normalizeIntakeV2({c1:'combined',c21:[{tool:'Zoom',lane:'family'}]})),400,'lane is business or personal');
assert.ok(!/personal/.test(I.legacyProjection({c1:'combined',c21:[{tool:'Canva',usd:'12'}]}).budget),'a blank lane is never printed as personal');

// 1b. The website questions (IF110, IF124 to IF126, IF129 to IF131, IF152, IF160): business site only, asked once.
const tech=n=>['ai_plan_work','password_manager','two_factor','separate_profile','training_off'].slice(0,n);
const DASH=['owner','solo','multi_venture','combined'];
for(const t of TYPES)for(const id of ['site_features','site_plan_cost','site_renewal','site_pages','dash_dns','domain_email','dash_people'])assert.equal(vis(t,id),DASH.includes(t),`${t} ${id}`);
for(const id of ['site_features','site_plan_cost','site_renewal','site_pages','dash_dns','domain_email','dash_people'])assert.ok(!F(id).req&&!F(id).prefill,id+' optional, never pre-answered');
assert.deepEqual(opts('site_platform','owner'),['wordpress','squarespace','wix','godaddy','weebly','google_sites','shopify','webflow','other_builder','custom','dont_know'],'IF124 builders');
assert.deepEqual(opts('site_features','owner'),['store','bookings','email_campaigns','members','blog','forms_only']);
assert.match(I.optionsFor(F('site_features'),'owner')[1].label,/Squarespace Scheduling, Acuity/);
assert.deepEqual(opts('dash_dns','owner'),['squarespace','wix','godaddy','google_squarespace','namecheap','cloudflare','other','none'],'IF126 registrar list');
assert.match(F('dash_dns').label,/where you pay its yearly bill/);assert.match(F('dash_dns').why,/domain renewal/);
assert.deepEqual(opts('domain_email','owner'),['yes','no'],'IF129 (Not sure is on every pick)');
assert.equal(opts('site_renewal','solo').length,12,'one choice per month');
{const ow={c1:'owner',site_has:'yes'};
 for(const id of ['site_platform','site_features','site_plan_cost','site_renewal'])assert.ok(I.shown(F(id),ow)&&!I.shown(F(id),{c1:'owner',site_has:'no_need'}),id+' only with a site');
 assert.equal(I.fieldLabel(F('site_plan_cost'),'combined',{c1:'combined',site_has:'yes'}).startsWith('For your business: '),true,'combined: business lane wording');
 assert.equal(I.shown(F('site_pages'),{...ow,dash_home:'keep_site'}),false,'IF160: page count only for home 2');assert.equal(I.shown(F('site_pages'),{...ow,dash_home:'move_site'}),true);
 for(const h of ['keep_site','move_site','you_decide'])for(const id of ['dash_dns','domain_login','domain_email'])assert.equal(I.shown(F(id),{...ow,dash_home:h}),true,id+' on '+h);
 for(const h of ['email_only','new_domain','practice',undefined])for(const id of ['dash_dns','domain_login','domain_email'])assert.equal(I.shown(F(id),{...ow,dash_home:h}),false,id+' never on '+h);
 // home 2 is never offered for a store, bookings, email campaigns or a member area (PD118), and is for a blog or forms.
 for(const f of I.MOVE_BLOCKERS)assert.ok(!opts('dash_home','owner',{...ow,site_platform:'squarespace',site_features:['blog',f]}).includes('move_site'),'no home 2 with '+f);
 assert.ok(opts('dash_home','owner',{...ow,site_platform:'squarespace',site_features:['blog','forms_only']}).includes('move_site'),'home 2 for a blog with forms');
 assert.ok(opts('dash_home','owner',{...ow,site_platform:'squarespace'}).includes('move_site'),'features unanswered: still offered');
 // IF160 default: blank, Not sure or 0 plans for 8; a given count is used; a forged huge count is refused.
 assert.deepEqual(I.sitePages({}),{pages:8,source:'default'});assert.deepEqual(I.sitePages({site_pages:I.NOT_SURE}),{pages:8,source:'default'});
 assert.deepEqual(I.sitePages({site_pages:'0'}),{pages:8,source:'default'});assert.deepEqual(I.sitePages({site_pages:'1'}),{pages:1,source:'given'});assert.deepEqual(I.sitePages({site_pages:'15'}),{pages:15,source:'given'});
 assert.equal(status(()=>I.normalizeIntakeV2({c1:'solo',site_pages:'1000001'})),400);assert.equal(status(()=>I.normalizeIntakeV2({c1:'solo',site_pages:'45000'})),200);
 assert.equal(status(()=>I.normalizeIntakeV2({c1:'solo',site_plan_cost:'10000001'})),400);
 // Any company size (her words 28 Dec 2026): a big company's real counts and budgets are answers, never errors.
 assert.equal(I.normalizeIntakeV2({c1:'owner',paid_mailboxes:'7,393'}).paid_mailboxes,'7393','a count typed with its comma is read');for(const v of ['7,39','73,9300',',393'])assert.equal(status(()=>I.normalizeIntakeV2({c1:'owner',paid_mailboxes:v})),400,v);
 for(const [k,v] of [['paid_mailboxes','7393'],['c14_exact','5000000'],['c15_exact','40000000'],['site_plan_cost','250000']])assert.equal(status(()=>I.normalizeIntakeV2({c1:'owner',[k]:v})),200,k+' '+v);
assert.equal(status(()=>I.normalizeIntakeV2({c1:'solo',domain_email:I.NOT_SURE})),200);
 assert.match(I.legacyProjection({c1:'solo',site_has:'yes',dash_home:'move_site'}).profile,/Site pages: 8 assumed/,'the default is labelled for the writer');
 // IF131: roles and a count only; an email address in a role is refused; no name or email column exists.
 assert.deepEqual(F('dash_people').cols.map(c=>c[0]),['role','count']);
 assert.equal(status(()=>I.normalizeIntakeV2({c1:'owner',dash_people:[{role:'pat@example.com',count:'1'}]})),400,'never an email address');
 const prof=I.legacyProjection(I.normalizeIntakeV2({c1:'owner',site_has:'yes',site_platform:'wix',site_features:['blog'],site_plan_cost:'29',site_renewal:'mar',dash_home:'keep_site',dash_dns:'godaddy',domain_email:'yes',dash_people:[{role:'Bookkeeper',count:'1'}]})).profile;
 for(const x of [/built on: Wix/,/A blog/,/cost a month, roughly \(US\$\)\?: 29/,/renew\?: March/,/Where did you buy your domain.*GoDaddy/,/email use this domain\?: Yes/,/Bookkeeper \/ 1/])assert.match(prof,x,'the writer sees '+x);}
// Multi-venture: the site questions are about the dashboard's venture, asked once; "A new domain" means no site to keep.
{const mv={c1:'multi_venture',site_by_venture:[{venture:'Bakery',has:'yes'},{venture:'Studio',has:'yes'}]};
 assert.ok(I.shown(F('mv_dash_domain'),mv)&&!I.shown(F('site_platform'),mv),'the venture is picked first');
 assert.equal(I.fieldLabel(F('site_platform'),'multi_venture',{...mv,mv_dash_domain:'Bakery'}),'For Bakery’s site: your site is built on');
 for(const id of ['site_platform','site_features','site_plan_cost','site_renewal'])assert.ok(I.shown(F(id),{...mv,mv_dash_domain:'Bakery'})&&!I.shown(F(id),{...mv,mv_dash_domain:'A new domain'}),id+' for the dashboard venture only');
 assert.ok(!opts('dash_home','multi_venture',{...mv,mv_dash_domain:'A new domain'}).includes('keep_site'),'a new domain: no keep-site home');
 assert.equal(I.homePick({...mv,mv_dash_domain:'A new domain',dash_home:'you_decide',c27:tech(4)}).home,'new_domain');
 assert.equal(I.homePick({...mv,mv_dash_domain:'Studio',dash_home:'you_decide',c27:tech(4),domain_login:'me'}).home,'keep_site');
 assert.equal(I.shown(F('dash_dns'),{...mv,mv_dash_domain:'A new domain',dash_home:'keep_site'}),false,'no domain questions without a venture site');}
// IF125: non-company types answer the page question once (dash_home or home_page); inside-company types keep it, reworded.
{assert.ok(!opts('daily_how','owner',{c1:'owner'}).includes('own_site'),'owner: dash_home asks it');assert.ok(!opts('daily_how','combined',{c1:'combined'}).includes('own_site'));
 for(const t of ['functional','ai_leader','technology','champion','division','pe'])assert.equal(I.optionsFor(F('daily_how'),t,{c1:t}).find(x=>x.id==='own_site')?.label,I.OWN_SITE_LABEL,t+' keeps the page, reworded');
 assert.match(I.OWN_SITE_LABEL,/founder\.yourdomain\.com.*email-code login.*free Cloudflare plan/);
 assert.equal(status(()=>I.normalizeIntakeV2({c1:'owner',daily_how:['own_site']})),200,'an earlier saved answer is still accepted');}

// 2. PD118's ordered "You decide" rule, one case per branch, and its boundaries.
const solo={c1:'solo',dash_home:'you_decide'};
assert.equal(I.homePick({...solo,c27:tech(2),site_has:'yes',domain_login:'me'}).home,'email_only','rule 1: two or fewer technical items');
assert.match(I.homePick({...solo,c27:tech(2)}).reason,/new to these tools/);
assert.equal(I.homePick({...solo,c27:['none']}).home,'email_only','"none of these yet" counts as none');
assert.equal(I.homePick({...solo,c27:tech(5),device:'phone',site_has:'yes',domain_login:'me'}).home,'email_only','rule 1: phone only');
assert.equal(I.homePick({...solo,c27:tech(5),device:'tablet'}).home,'email_only','rule 1: tablet');
assert.equal(I.homePick({...solo,c27:tech(3),site_has:'yes',domain_login:'me'}).home,'keep_site','rule 2: three items, a site and the login');
assert.equal(I.homePick({...solo,c27:tech(3),site_has:'no_need'}).home,'new_domain','rule 3: no site');
assert.equal(I.homePick({...solo,c27:tech(3),site_has:'yes',domain_login:'designer'}).home,'email_only','rule 4: a site without the login');
assert.equal(I.homePick({...solo,c27:tech(3),site_has:'yes'}).home,'email_only','rule 4: login unanswered');
assert.equal(I.homePick({c1:'multi_venture',dash_home:'you_decide',c27:tech(4),site_by_venture:[{venture:'Bakery',has:'yes'}],domain_login:'me'}).home,'keep_site','multi-venture site counts');
assert.notEqual(I.decideBusinessHome({c27:tech(5),site_has:'yes',domain_login:'me'}).home,'move_site','never home 2 unless picked');
assert.deepEqual(I.homePick({c1:'owner',dash_home:'new_domain'}),{home:'new_domain',field:'dash_home',decided:false},'a buyer pick is kept');
assert.equal(I.homePick({c1:'pe',dash_home:'you_decide'}),null,'inside-company and pe: no personal-account home');

// 3. dash_home options: regulated first option, recommended marker, pre-selection, Shopify and no-site filters.
const owner={c1:'owner',site_has:'yes',site_platform:'squarespace'};
assert.deepEqual(opts('dash_home','owner',owner),['keep_site','move_site','new_domain','email_only','you_decide']);
assert.match(I.optionsFor(F('dash_home'),'owner',owner)[0].label,/\(recommended\)$/);
assert.ok(!opts('dash_home','owner',{...owner,site_platform:'shopify'}).includes('move_site'),'never home 2 on Shopify');
assert.deepEqual(opts('dash_home','solo',{c1:'solo',site_has:'no_need'}),['new_domain','email_only','you_decide'],'no site: no DNS homes');
const cpa={...owner,c7b:['tax_practice']};assert.equal(opts('dash_home','owner',cpa)[0],'practice','regulated buyers get the practice option first');
assert.ok(!/recommended/.test(I.optionsFor(F('dash_home'),'owner',cpa)[0].label),'recommended only on the health signal');
const dental={...owner,c7b:['hipaa']};assert.match(I.optionsFor(F('dash_home'),'owner',dental)[0].label,/^Inside my practice or firm software’s own dashboard and scheduled report \(no new accounts\) \(recommended\)$/);
assert.equal(I.preselectHome({...dental}).dash_home,'practice','pre-selected on the health signal');
assert.equal(I.preselectHome({...dental,dash_home:'email_only'}).dash_home,'email_only','never overwrites a pick');
assert.equal(I.preselectHome({...cpa}).dash_home,undefined,'not pre-selected without the health signal');
assert.equal(I.shown(F('domain_login'),{...owner,dash_home:'email_only'}),false,'email only: no domain step');
assert.equal(I.shown(F('domain_login'),{...owner,dash_home:'you_decide'}),true);
assert.deepEqual(F('mv_dash_domain').listFor({site_by_venture:[{venture:'Bakery',has:'yes'},{venture:'Studio',has:'want'}]}),['Bakery','A new domain'],'venture domain choice');

// 4. Phone path (IF90, IF114) and the household page (IF153, PD125).
const ind={c1:'individual'};
assert.ok(I.phonePath({...ind,i2_computer:'none'}),'live i2_computer = none maps to the phone path');
assert.deepEqual(opts('daily_how','individual',{...ind,device:'phone'}),['morning_email','app_view','you_decide'],'phone path: app view and email');
assert.ok(!opts('daily_how','individual',{...ind,device:'mac'}).includes('own_site'),'household with a computer: home_page asks about the page, daily_how does not ask twice');
assert.equal(I.shown(F('home_page'),{...ind,device:'tablet'}),false,'no page question on the phone path');
assert.equal(I.homePick({...ind,home_page:'you_decide',c27:tech(3)}).home,'email_only','household: 3 items, email only');
assert.equal(I.homePick({...ind,home_page:'you_decide',c27:tech(4)}).home,'page','household: 4 items, the page');
assert.deepEqual(I.householdNotes({...ind,c9:'apple'}),[I.ICLOUD_NOTE]);
assert.deepEqual(I.householdNotes({...ind,i5:[{role:'me',email:'outlook_com',calendar:'outlook_com'}]}),[I.OUTLOOK_NOTE]);
assert.deepEqual(I.householdNotes({...ind,i5:[{role:'me',email:'gmail'}]}),[]);
assert.deepEqual(I.householdNotes({...ind,c9:'apple',device:'phone'}),[],'phone path hosts nothing');
const form=readFileSync(new URL('../assets/intake-v2-form.js',import.meta.url),'utf8');
assert.match(form,/householdNotes\(v\)\)sAbout\.append/,'notes printed before the pick');assert.match(form,/householdNotes\(v\)\)sReview\.append/,'and again before submit');
assert.match(form,/hp\.decided\)\{d\.append\(el\('p',hp\.reason\)\);d\.append\(fieldBox\(/,'review shows the reason and a one-tap change');

// 5. "Buying for" rules (PD97, IF31, IF56).
assert.deepEqual(B.BUYING_FOR.map(x=>x.id),['myself','company','portfolio']);
assert.deepEqual(B.cleanBuyingFor({}),{buying_for:'myself'},'default myself');
for(const bad of [{buying_for:'fund'},{buying_for:'company',authority:true},{buying_for:'company',legal_name:'Acme LLC'},{buying_for:'portfolio',legal_name:'Acme LLC',authority:'yes'},{buying_for:'company',legal_name:'Acme LLC',authority:true,po:'<script>'}])assert.equal(status(()=>B.cleanBuyingFor(bad)),400,JSON.stringify(bad));
assert.deepEqual(B.buyingForMetadata(B.cleanBuyingFor({buying_for:'portfolio',legal_name:'  Acme   Holdings LLC ',authority:true,po:'PO-7'})),{buying_for:'portfolio',bill_to:'Acme Holdings LLC',po_number:'PO-7'});
assert.equal(B.PE_LINE,'Bill to: the portfolio company. I’m authorised to approve this purchase for it.');
const page=readFileSync(new URL('../blueprint.html',import.meta.url),'utf8');
assert.match(page,/name="buying_for" value="myself" checked/);assert.ok(page.includes(B.PE_LINE),'PE line on the checkout page');
for(const row of [/An email you control/,/Your own ChatGPT, Claude or Gemini plan for each person/,/You pay that company directly, not us/,/A domain, about \$10 a year/,/tablet or phone works for the email-only path/,/One to two working days/,/Possibly paid tools you choose/])assert.match(page,row,'What you’ll need: '+row);

// 5b. "Buying for" reaches Stripe through the real routes (the checkout page's /direct-checkout and the assessment start
// page's /checkout), with only the network faked: the Stripe stub records the session form it is sent, returns a session,
// and the test reads the metadata from that form. The legal name goes only to payment metadata, never an invoice.
let startPageMeta;
{const prod='https://wekeepyouspry.com',ORDER='66666666-6666-4666-8666-666666666666';
 const env={SPRY_FUNNEL_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_CHECKOUT_ENABLED:'true',SPRY_STRIPE_SECRET:'sk_live_fixture',SPRY_SUPABASE_URL:'https://fixture.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'fixture',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',SPRY_AUTOMATION_ENABLED:'true',SPRY_STRIPE_WEBHOOK_SECRET:'whsec_fixture',SPRY_AUTOMATION_TOKEN:'a'.repeat(64),SPRY_PROVIDER_KEY_ENCRYPTION_SECRET:'b'.repeat(64)};
 const sealed=async key=>{const v=await encryptProviderKey(env,key);return {ciphertext:v.ciphertext,nonce:v.nonce,account_id:null};};
 const roles={blueprint_generation:{role:'blueprint_generation',provider:'anthropic',model:'claude-opus-5-5',enabled:true,input_rate:5,output_rate:20,version:1},independent_review:{role:'independent_review',provider:'gemini',model:'gemini-3.1-pro-preview',enabled:true,input_rate:4,output_rate:18,version:1}};
 const geminiKey='AIza'+'g'.repeat(35),keys={anthropic:await sealed('sk-ant-'+'f'.repeat(40)),gemini:await sealed(geminiKey)};env.SPRY_GEMINI_PAID_KEY_SHA256=createHash('sha256').update(geminiKey).digest('hex');
 const contact={id:'44444444-4444-4444-8444-444444444444',email:'test-buyer@example.invalid',name:'TEST buyer'};
 let forms,seen,existing,stripeDown,row;const sessions=new Map(),original=globalThis.fetch,originalError=console.error;
 const session=(id,f)=>{const metadata={};for(const [k,x] of f)if(k.startsWith('metadata['))metadata[k.slice(9,-1)]=x;return {id,object:'checkout.session',livemode:true,client_reference_id:f.get('client_reference_id'),metadata,currency:'usd',customer_email:f.get('customer_email'),amount_total:Number(f.get('line_items[0][price_data][unit_amount]')),status:'open',payment_status:'unpaid',payment_intent:null,url:'https://checkout.stripe.com/c/pay/'+id};};
 globalThis.fetch=async(url,o={})=>{const u=new URL(url),m=(o.method||'GET').toUpperCase(),p=u.pathname.replace('/rest/v1/','');seen.push(m+' '+p);
  if(u.hostname==='api.stripe.com'){if(stripeDown)return new Response('down',{status:503});
   if(m==='POST'&&p==='/v1/checkout/sessions'){const f=new URLSearchParams(o.body);forms.push(f);const id='cs_live_fixture'+forms.length;sessions.set(id,session(id,f));return Response.json(sessions.get(id));}
   if(m==='GET'&&p.startsWith('/v1/checkout/sessions/')&&sessions.has(p.split('/').pop()))return Response.json(sessions.get(p.split('/').pop()));
   throw Error('Unexpected Stripe call '+m+' '+p);}
  if(p==='spry_ai_budget')return Response.json([{daily_microusd:150000000,assessment_microusd:40000000}]);if(p==='spry_ai_operations')return Response.json([{paused:false}]);
  if(p==='spry_ai_model_roles'||p==='spry_ai_provider_keys'){const want=(u.searchParams.get('role')||u.searchParams.get('provider')||'').replace(/^eq\./,'');const row=p==='spry_ai_model_roles'?roles[want]:keys[want];return Response.json(row?[row]:[]);}
  if(p==='spry_commercial_settings')return Response.json([{id:true,checkout_terms_required:true}]);
  if(p==='spry_agreement_templates')return Response.json([AGREEMENT]);
  if(p==='rpc/spry_public_rate'||p==='rpc/spry_accept_agreement')return Response.json(true);
  if(p==='rpc/spry_capture')return Response.json(contact.id);
  if(p==='spry_contacts')return Response.json([contact]);
  if(p==='spry_orders'&&m==='GET')return Response.json(u.searchParams.get('id')?(row?[row]:[]):existing?[existing]:[]);
  if(p==='spry_orders'&&m==='POST'){row={id:ORDER,status:'pending',stripe_session:null,created_at:new Date().toISOString(),...JSON.parse(o.body)};return Response.json([row]);}
  if(p==='spry_orders'&&m==='PATCH'){row={...row,...JSON.parse(o.body)};return Response.json([row]);}
  return Response.json([]);};
 console.error=()=>{};
 const call=(path,extra)=>onRequest({request:new Request(prod+'/api/funnel/'+path,{method:'POST',headers:{Origin:prod,'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.9'},body:JSON.stringify({id:'77777777-7777-4777-8777-777777777777',name:'TEST buyer',email:contact.email,company:'',consent:true,marketing:false,terms_accept:true,terms_id:AGREEMENT.id,checkout_recovery_token:'c'.repeat(64),bill_country:'US',...(path==='checkout'?{goals:['Automate business workflows'],level:'beginner',duration:'30'}:{}),...extra})}),env,params:{path:[path]}});
 const run=async(path,extra)=>{forms=[];seen=[];existing=null;row=null;stripeDown=false;const r=await call(path,extra);return {status:r.status,body:await r.json(),form:forms[0]};};
 const metaOf=f=>Object.fromEntries([...f].filter(([k])=>/^metadata\[/.test(k)).map(([k,x])=>[k.slice(9,-1),x]));
 const piMetaOf=f=>Object.fromEntries([...f].filter(([k])=>/^payment_intent_data\[metadata\]\[/.test(k)).map(([k,x])=>[k.slice(30,-1),x]));
 try{
  for(const path of ['direct-checkout','checkout']){
   let r=await run(path,{buying_for:'company',legal_name:'  Acme   Supply LLC ',authority:true});
   assert.equal(r.status,200,path+' company: '+JSON.stringify(r.body));assert.equal(new URL(r.body.url).origin,'https://checkout.stripe.com');
   assert.equal(metaOf(r.form).buying_for,'company',path+': choice on the session');assert.equal(metaOf(r.form).bill_to,'Acme Supply LLC',path+': cleaned legal name on the session');
   assert.equal(piMetaOf(r.form).bill_to,'Acme Supply LLC',path+': and on the payment');assert.equal(piMetaOf(r.form).buying_for,'company');
   assert.ok(![...r.form.keys()].some(k=>k.startsWith('invoice_creation')),path+': never a Stripe invoice (no per-invoice fee)');
   assert.equal(r.form.get('billing_address_collection'),'required',path+': Stripe always collects a billing country (PD31)');assert.match(r.form.get('custom_text[submit][message]')||'',/US addresses only[\s\S]*refunded in full/,path+': US-only billing said above the pay button, before payment');
   assert.ok([...r.form].every(([k,x])=>!x.includes('Acme')||/metadata\]?\[(bill_to)\]$/.test(k)),path+': the legal name is only in payment metadata');
   r=await run(path,{buying_for:'portfolio',legal_name:'Acme Holdings LLC',authority:true,po:'PO-7'});
   assert.equal(r.status,200,path+' portfolio');assert.deepEqual([metaOf(r.form).buying_for,metaOf(r.form).bill_to,metaOf(r.form).po_number,piMetaOf(r.form).po_number],['portfolio','Acme Holdings LLC','PO-7','PO-7'],path+': portfolio and PO');
   r=await run(path,{});assert.equal(r.status,200,path+' default');assert.equal(metaOf(r.form).buying_for,'myself',path+': no choice sent = myself');assert.equal(metaOf(r.form).bill_to,undefined);
   if(path==='checkout')startPageMeta={buying_for:metaOf(r.form).buying_for};
   r=await run(path,{buying_for:'portfolio',legal_name:'Acme Holdings LLC'});assert.equal(r.status,400,path+': no authority tick, refused');assert.ok(!seen.includes('POST rpc/spry_capture')&&!r.form,path+': refused before any contact or session: '+seen.join());
   r=await run(path,{buying_for:'company',authority:true});assert.equal(r.status,400,path+': no legal name, refused');assert.ok(!r.form);
   r=await run(path,{buying_for:'fund',legal_name:'Acme Fund LP',authority:true});assert.equal(r.status,400,path+': no fund option');
   // An open session keeps its own choice: a second try with a different choice is refused, the same choice resumes.
   forms=[];seen=[];stripeDown=false;sessions.set('cs_live_open',{...session('cs_live_open',new URLSearchParams({client_reference_id:ORDER,customer_email:contact.email,'line_items[0][price_data][unit_amount]':'150000','metadata[order_id]':ORDER,'metadata[buying_for]':'myself'}))});
   existing={id:ORDER,contact_id:contact.id,kind:'assessment',amount:150000,status:'pending',stripe_session:'cs_live_open',created_at:new Date().toISOString(),checkout_recovery_hash:await checkoutRecoveryHash(contact,'c'.repeat(64))};row={...existing};
   let x=await call(path,{buying_for:'company',legal_name:'Acme Supply LLC',authority:true});assert.equal(x.status,409,path+': a different choice on an open session is refused');assert.equal(forms.length,0,'no new session');
   x=await call(path,{});assert.equal(x.status,200,path+': the same choice resumes');existing=null;row=null;
   // Stripe down: refused, never a checkout URL.
   forms=[];stripeDown=true;x=await call(path,{buying_for:'company',legal_name:'Acme Supply LLC',authority:true});assert.ok(x.status>=500,path+': Stripe down is refused');assert.ok(!(await x.json()).url);stripeDown=false;
  }
 }finally{globalThis.fetch=original;console.error=originalError;}
 assert.equal(startPageMeta?.buying_for,'myself');
}
// The start page offers the same choice as checkout: same default, PE line, legal name, authority tick and request link,
// wired by the one shared module (never a second copy of the logic).
{const start=readFileSync(new URL('../assessment-start.html',import.meta.url),'utf8'),js=readFileSync(new URL('../assets/assessment-start.js',import.meta.url),'utf8');
 const checkoutPage=readFileSync(new URL('../blueprint.html',import.meta.url),'utf8');
 const fieldset=h=>h.match(/<fieldset class="buying-for" id="buying-for">[\s\S]*?<\/fieldset>/)?.[0].replace(/\s+/g,' ').replace(/> </g,'><');
 assert.ok(fieldset(start),'Buying for on the start page');assert.equal(fieldset(start),fieldset(checkoutPage),'the same choice, wording and fields as checkout');
 assert.match(start,/name="buying_for" value="myself" checked/);assert.ok(start.includes(B.PE_LINE));
 assert.ok(start.indexOf('id="buying-for"')<start.indexOf('id="checkout"'),'asked before the purchase button');
 assert.match(js,/import \{wireBuyingFor,cleanBuyingFor[^}]*\} from '\.\/buying-for\.js'/);assert.match(js,/\.\.\.bf,/,'sent with the checkout request');
 assert.match(readFileSync(new URL('../assets/direct-checkout.js',import.meta.url),'utf8'),/wireBuyingFor\(form\)/,'checkout uses the same wiring');}

// 6. The real intake route: pe blocked under "myself" until switched; outage refused; the record is server-owned.
{const env={SPRY_FUNNEL_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SPRY_FUNNEL_SERVICE_KEY:'fixture-service-key',SPRY_STRIPE_SECRET:'sk_test_fixture'};
 const origin='https://wekeepyouspry.com',client='11111111-1111-4111-8111-111111111111',user='22222222-2222-4222-8222-222222222222',order='33333333-3333-4333-8333-333333333333';
 const pe=JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-pe-v2.json',import.meta.url),'utf8')).v2;
 let record,patches,meta,stripeDown,piWrites,piDown;const original=globalThis.fetch;
 const reset=m=>{record={client_id:client,answers:{intake_version:2,v2:pe},status:'intake',revision:0};patches=0;meta=m;stripeDown=false;piWrites=[];piDown=false;};
 globalThis.fetch=async(url,opts={})=>{const u=new URL(url),p=u.pathname,body=opts?.body&&typeof opts.body==='string'&&opts.body.startsWith('{')?JSON.parse(opts.body):null;
  if(u.hostname==='api.stripe.com'){if(stripeDown)return new Response('down',{status:503});
   if(p==='/v1/checkout/sessions/cs_test_paid')return Response.json({id:'cs_test_paid',payment_intent:'pi_test_1',metadata:{order_id:order,...meta}});
   if(p==='/v1/payment_intents/pi_test_1'&&opts.method==='POST'){if(piDown)return Response.json({error:{message:'fixture'}},{status:500});const f=new URLSearchParams(opts.body);piWrites.push(Object.fromEntries(f));return Response.json({id:'pi_test_1',metadata:{buying_for:f.get('metadata[buying_for]'),bill_to:f.get('metadata[bill_to]')}});}
   throw Error('Unexpected Stripe call '+p);}
  if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'fixture@example.com'});
  if(p.endsWith('/spry_founders'))return Response.json([]);
  if(p.endsWith('/spry_memberships'))return Response.json([{client_id:client,user_id:user}]);
  if(p.endsWith('/spry_clients'))return Response.json([{id:client,service_tier:'assessment'}]);
  if(p.endsWith('/spry_assessments'))return Response.json([record]);
  if(p.endsWith('/spry_assessment_publications'))return Response.json([]);
  if(p.endsWith('/spry_save_p0_intake')){patches++;record={...record,answers:body.p_answers,revision:record.revision+1,status:body.p_submit?'submitted':'intake'};return Response.json({revision:record.revision,status:record.status});}
  if(p.endsWith('/spry_contacts'))return Response.json([{id:'44444444-4444-4444-8444-444444444444',email:'fixture@example.com'}]);
  if(p.endsWith('/spry_orders'))return Response.json([{id:order,stripe_session:'cs_test_paid',amount:150000}]);
  if(p.endsWith('/spry_commercial_settings'))return Response.json([{id:true,checkout_terms_required:true}]);
  if(p.endsWith('/spry_agreement_templates'))return Response.json([AGREEMENT]);
  return Response.json([]);};
 const post=body=>onRequest({request:new Request(origin+'/api/funnel/assessment',{method:'POST',headers:{Authorization:'Bearer mock.jwt.value',Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({client_id:client,revision:record.revision,...body})}),env,params:{path:['assessment']}});
 const get=()=>onRequest({request:new Request(origin+'/api/funnel/assessment?client='+client,{headers:{Authorization:'Bearer mock.jwt.value',Origin:origin}}),env,params:{path:['assessment']}});
 const submit=()=>post({answers:{intake_version:2,v2:pe},submit:true,ai_consent:true});
 try{
  reset(startPageMeta);
  assert.equal((await (await get()).json()).purchase.buying_for,'myself','GET carries the start page’s checkout choice');
  let r=await submit();assert.equal(r.status,409,'pe under "myself" is blocked at submit');assert.equal((await r.json()).error,B.PE_BLOCK_MESSAGE);assert.equal(patches,0,'nothing saved');
  reset({});r=await submit();assert.equal(r.status,409,'an order paid before the choice existed counts as "myself"');
  reset({buying_for:'myself'});stripeDown=true;r=await submit();assert.equal(r.status,503,'billing record unreadable: refused, never submitted');assert.equal(patches,0);
  assert.equal((await (await get()).json()).purchase.buying_for,'unknown','GET says unknown on an outage');
  reset({buying_for:'myself'});assert.equal((await post({answers:{intake_version:2,v2:pe,purchase:{buying_for:'portfolio'}}})).status,400,'a client-sent purchase record is refused');
  assert.equal((await post({purchase_switch:{buying_for:'portfolio',legal_name:'Acme Holdings LLC'}})).status,400,'switch needs the authority tick');
  assert.equal((await post({purchase_switch:{buying_for:'company',legal_name:'Acme Holdings LLC',authority:true}})).status,400,'pe switches to the portfolio company');
  piDown=true;assert.equal((await post({purchase_switch:{buying_for:'portfolio',legal_name:'Acme Holdings LLC',authority:true}})).status,503,'switch refused when the billing-record write fails');assert.equal(patches,0);piDown=false;
  stripeDown=true;assert.equal((await post({purchase_switch:{buying_for:'portfolio',legal_name:'Acme Holdings LLC',authority:true}})).status,503,'switch refused when the billing record is unreachable');assert.equal(patches,0);stripeDown=false;
  r=await post({purchase_switch:{buying_for:'portfolio',legal_name:'Acme Holdings LLC',authority:true}});assert.equal(r.status,200);const d=await r.json();
  assert.equal(d.purchase.buying_for,'portfolio');assert.equal(piWrites[0]['metadata[bill_to]'],'Acme Holdings LLC','legal name goes to the billing record');assert.equal(piWrites[0]['metadata[terms_id]'],'55555555-5555-4555-8555-555555555555','acceptance re-recorded with the agreement version');
  assert.equal(record.answers.purchase.buying_for,'portfolio');assert.ok(!JSON.stringify(record.answers).includes('Acme Holdings'),'the legal name lives only on the billing record');
  assert.equal((await post({answers:{intake_version:2,v2:pe}})).status,200);assert.equal(record.answers.purchase.buying_for,'portfolio','an ordinary save keeps the server-owned record');
  r=await submit();assert.equal(r.status,200,'pe submits once recorded for the portfolio company');assert.equal(record.status,'submitted');
  reset({buying_for:'portfolio',bill_to:'Acme Holdings LLC'});r=await submit();assert.equal(r.status,200,'pe bought as a portfolio company submits');
  const owner=JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-owner-v2.json',import.meta.url),'utf8')).v2;
  reset({buying_for:'myself'});stripeDown=true;record.answers={intake_version:2,v2:owner};r=await post({answers:{intake_version:2,v2:owner},submit:true,ai_consent:true});assert.equal(r.status,200,'other types never wait on the billing record');
 }finally{globalThis.fetch=original;}}

// 7. Checkout: the real route writes the choice to the Stripe session; a bad choice is refused before anything is recorded.
{const prod='https://wekeepyouspry.com';
 const env={SPRY_FUNNEL_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_CHECKOUT_ENABLED:'true',SPRY_STRIPE_SECRET:'sk_live_fixture',SPRY_SUPABASE_URL:'https://fixture.supabase.co',SPRY_FUNNEL_SERVICE_KEY:'fixture',SPRY_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',SPRY_AUTOMATION_ENABLED:'true',SPRY_STRIPE_WEBHOOK_SECRET:'whsec_fixture',SPRY_AUTOMATION_TOKEN:'a'.repeat(64)};
 const agreement=AGREEMENT;
 const contact={id:'44444444-4444-4444-8444-444444444444',email:'test-buyer@example.invalid',name:'TEST buyer'};
 let seen,sessionForm;const original=globalThis.fetch;
 globalThis.fetch=async(url,o={})=>{const u=new URL(url),p=u.pathname.replace('/rest/v1/','');seen.push(p);
  if(u.hostname==='api.stripe.com'){if((o.method||'GET')==='POST')sessionForm=new URLSearchParams(o.body);return Response.json({error:{message:'fixture stop'}},{status:400});}
  if(p==='spry_commercial_settings')return Response.json([{id:true,checkout_terms_required:true}]);
  if(p==='spry_agreement_templates')return Response.json([agreement]);
  if(p==='rpc/spry_public_rate')return Response.json(true);
  if(p==='rpc/spry_capture')return Response.json(contact.id);
  if(p==='spry_contacts')return Response.json([contact]);
  return Response.json([]);};
 const buy=extra=>onRequest({request:new Request(prod+'/api/funnel/direct-checkout',{method:'POST',headers:{Origin:prod,'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.9'},body:JSON.stringify({id:'55555555-5555-4555-8555-555555555555',name:'TEST buyer',email:contact.email,company:'',consent:true,marketing:false,terms_accept:true,terms_id:agreement.id,checkout_recovery_token:'c'.repeat(64),...extra})}),env,params:{path:['direct-checkout']}});
 try{
  seen=[];const r=await buy({buying_for:'portfolio',authority:true});assert.equal(r.status,400,'portfolio without the legal name refused');assert.ok(!seen.includes('rpc/spry_capture'),'refused before any contact is recorded: '+seen.join());
  seen=[];assert.equal((await buy({buying_for:'fund'})).status,400,'no fund option');
 }finally{globalThis.fetch=original;}
}

// ---- P2e (12 Dec 2026): the 23 design fields the live intake lacked, IF61 and IF150. Real save route (buildV2Answers). ----
{const {buildV2Answers}=await import('../server/intake-v2-save.mjs'),{moneyKeep,INSURANCE_SCRIPT_LINE}=await import('../server/money-keep.mjs');
 const {applyPrefill,initialIntake}=await import('../assets/intake-v2-form.js');
 const save=v2=>status(()=>buildV2Answers({answers:{intake_version:2,v2}}));
 const show=(v,id)=>{const f=F(id);return I.visibleFor(f,I.typeOf(v))&&I.shown(f,v);};
 // 20 Dec 2026: one inside-company list (technology included); spend stays optional for technology (below).
 const INSIDE=I.INSIDE_COMPANY_TYPES;
 // Who sees each top-level field (types), exactly as the design names them.
 const who={inside_limits:INSIDE,spend:INSIDE,a8_users:['ai_leader'],t_cf:['technology','ai_leader'],dash_who:['ai_leader','technology'],ai_mode:TYPES,
  c11_personal:['combined'],daily_view_personal:['combined'],daily_how_personal:['combined'],reg_lead:TYPES.filter(t=>t!=='individual'),i_bills_script:['individual','combined']};
 for(const [id,ts] of Object.entries(who))for(const t of TYPES)assert.equal(vis(t,id),ts.includes(t),`${id} for ${t}: ${ts.includes(t)}`);
 for(const t of TYPES)assert.equal(I.visibleFor(I.WF_FIELDS.find(f=>f.id==='numbers_from'),t),['pe','division','champion'].includes(t),'numbers_from card chip for '+t);
 assert.equal(I.requiredFor(F('spend'),{c1:'ai_leader'}),true,'spend required for the four inside-company types');assert.equal(I.requiredFor(F('spend'),{c1:'technology'}),false);
 assert.equal(I.requiredFor(F('c11_personal'),{c1:'combined'}),true);assert.equal(I.fieldLabel(F('c11'),'combined'),'Business side: who will set this up?');
 // Pack counts: shown only to the trades the design names (and the sub-industries, where it says so).
 const packOf={hs_csrs:['home_services'],pm_managers:['property_mgmt'],wm_households:['wealth'],wm_advisers:['wealth'],ins_volume:['insurance'],acc_cas_clients:['accounting'],
  law_matters:['law_pi','law_other'],law_attorneys:['law_pi','law_other'],dist_csrs:['distribution'],con_bid_days:['construction'],con_union:['construction'],con_pm_hours:['construction']};
 for(const [id,ps] of Object.entries(packOf))for(const x of I.INDUSTRIES)assert.equal(show({c1:'owner',c1b:x.id},id),ps.includes(x.id),`${id} in ${x.id}`);
 assert.equal(show({c1:'owner',c1b:'accounting',c1b_sub:'tax'},'acc_cas_clients'),false,'CAS clients hidden for a tax-only firm');
 assert.equal(show({c1:'owner',c1b:'accounting',c1b_sub:'cas'},'acc_cas_clients'),true);assert.equal(show({c1:'owner',c1b:'accounting',c1b_sub:'mixed'},'acc_cas_clients'),true);
 assert.equal(show({c1:'individual'},'hs_csrs'),false,'an individual never sees a trade count');
 assert.equal(show({c1:'owner',c7b:['none']},'reg_lead'),false);assert.equal(show({c1:'owner',c7b:['tax_practice']},'reg_lead'),true,'reg_lead once a regime is ticked');
 assert.equal(show({c1:'individual',i_bills:['internet']},'i_bills_script'),true);assert.equal(show({c1:'individual'},'i_bills_script'),false,'the script question waits for a bill pick');
 assert.equal(I.fieldLabel(F('c1b'),'pe'),'The company’s industry');assert.equal(F('c1b').whyFor('pe'),I.PE_INDUSTRY_HINT);assert.equal(F('c1b').whyFor('owner'),null);
 // No new field collects a secret, a code, a file or free text: picks, numbers and rule rows only.
 const NEW=[...Object.keys(who),...Object.keys(packOf)];for(const id of NEW)assert.ok(['pick','multi','number'].includes(F(id).kind),id+' is a pick or a number, never free text');
 assert.ok(!NEW.some(id=>/upload|file|password|code/i.test(F(id).kind)),'no upload control');
 // Good values save through the real route.
 const good={c1:'ai_leader',inside_limits:['flows','forms'],spend:'with_approval',a8_users:'120',t_cf:'dont_know',dash_who:'managers',ai_mode:'desktop_app',reg_lead:['cco','carrier'],c7b:['sec_adviser']};
 assert.equal(save(good),200,'the inside-company fields save');assert.equal(save({c1:'ai_leader',inside_limits:I.NOT_SURE,spend:I.NOT_SURE}),200,'Not sure is an answer');
 const gc={c1:'owner',c1b:'construction',con_bid_days:'10',con_union:'some',con_pm_hours:'300'};assert.equal(save(gc),200);
 for(const [c1b,k,x] of [['home_services','hs_csrs','3'],['property_mgmt','pm_managers','4'],['wealth','wm_households','180'],['wealth','wm_advisers','2'],['insurance','ins_volume','2400'],['accounting','acc_cas_clients','40'],['law_pi','law_matters','150'],['law_other','law_attorneys','6'],['distribution','dist_csrs','5']])
  assert.equal(save({c1:'owner',c1b,[k]:x}),200,k);
 assert.equal(save({c1:'combined',c11_personal:'household',daily_view_personal:['bills_due'],daily_how_personal:['morning_email'],i_bills:['insurance'],i_bills_script:'no'}),200);
 assert.equal(save({c1:'pe',wf:[{id:'w1',name:'KPI pack',numbers_from:'management'}]}),200);
 // MUTATION TARGET: a bad value in any new field is refused by the server with 400, never stored.
 const bad=[['inside_limits',['flows','none']],['inside_limits',['ftp']],['spend','maybe'],['a8_users','0'],['a8_users','12.5'],['a8_users','2000000'],['t_cf','sometimes'],
  ['dash_who','alice@example.com'],['ai_mode','vim'],['reg_lead',['nobody','cco']],['reg_lead',['the cfo']],['c11_personal','nanny'],['daily_view_personal',['stocks']],
  ['daily_how_personal',['sms']],['hs_csrs','2.5'],['hs_csrs','three'],['con_bid_days','0'],['con_bid_days','400'],['con_union','maybe'],['con_pm_hours','0'],['wm_households','-4'],
  ['ins_volume','1,20'],['law_matters','Smith v Jones'],['dist_csrs','5 reps'],['i_bills_script','maybe'],['c7a',{access_codes:'1234'}],['c7a',{client_files:'upload'}]];
 for(const [k,x] of bad)assert.equal(save({c1:'owner',c1b:'construction',[k]:x}),400,`${k}=${JSON.stringify(x)} refused`);
 assert.equal(save({c1:'pe',wf:[{id:'w1',name:'KPI pack',numbers_from:'my gut'}]}),400,'numbers_from refused off its list');
 // Data-rule rows: access_codes for every type (individuals too), prefilled Never; client_files for business types only, never prefilled.
 for(const t of TYPES){const ids=opts('c7a',t);assert.ok(ids.includes('access_codes'),t+' sees the access-codes row');assert.equal(ids.includes('client_files'),t!=='individual',t+' client_files');
  const v={c1:t};applyPrefill(v);assert.equal(v.c7a.access_codes,'never',t+': access codes start at Never');assert.equal(v.c7a.client_files,undefined,t+': client files never pre-answered');}
 {const old={c1:'owner',c7a:{card_bank:'never'}};applyPrefill(old);assert.equal(old.c7a.access_codes,'never','an intake saved before the row gets Never');assert.equal(old.c7a.card_bank,'never');}
 // MUTATION TARGET: a relaxed access-codes answer raises the founder flag and changes no card (the plan's rule stays Never).
 for(const x of ['approved','fine']){const v={c1:'owner',c7a:{access_codes:x}};assert.ok(I.contradictions(v).some(c=>c.code==='codes_relaxed'),x+' raises codes_relaxed');
  const d=I.dataRule(v);assert.ok(d.never.includes('Door, lockbox, gate and alarm codes')&&!d[x].includes('Door, lockbox, gate and alarm codes'),x+': the plan still says never');}
 assert.ok(!I.contradictions({c1:'owner',c7a:{access_codes:'never'}}).some(c=>c.code==='codes_relaxed'));
 assert.ok(I.dataRule({c1:'owner',c7a:I.NOT_SURE}).never.includes('Door, lockbox, gate and alarm codes'),'Not sure on the grid keeps codes at never');
 // MUTATION TARGET: a regulated buyer whose client files are Fine (or left open) raises regime_unprotected.
 for(const r of ['tax_practice','sec_adviser','state_adviser','broker_dealer','insurance','legal_privilege']){
  const base={c1:'owner',c7b:[r],c7a:{client_contracts:'approved',client_files:'fine'}};assert.ok(I.contradictions(base).some(c=>c.code==='regime_unprotected'),r+': client files fine is flagged');
  assert.ok(!I.contradictions({...base,c7a:{client_contracts:'approved',client_files:'never'}}).some(c=>c.code==='regime_unprotected'),r+': client files never is fine');}
 assert.ok(I.contradictions({c1:'owner',c7b:['legal_privilege'],c7a:{client_files:'never',client_contracts:'fine'}}).some(c=>c.code==='regime_unprotected'),'legal privilege still guards client contracts');
 assert.match(I.NOTE_REMINDER,/door codes/,'the free-text reminder names door codes');
 // PD124 order: with several ticks the strongest setup wins (flows, scheduled reports, forms, shared sheets).
 assert.equal(I.insideStack({inside_limits:['shared_sheets','forms','scheduled_reports']}),'scheduled_reports');assert.equal(I.insideStack({inside_limits:['forms','flows']}),'flows');
 assert.equal(I.insideStack({inside_limits:I.NOT_SURE}),null);assert.equal(I.spendPath({spend:I.NOT_SURE}),'with_approval','PD136: not sure plans as with approval');
 assert.equal(I.aiMode({}),'you_decide');assert.equal(I.numbersFrom({}),'estimate','blank numbers_from is the conservative estimate');
 {const v={c1:'ai_leader'};applyPrefill(v);assert.equal(v.inside_limits,I.NOT_SURE,'inside_limits prefilled Not sure');}
 // IF61: the PE-portfolio industry is gone; a saved answer loads as Other with its label kept, and saves.
 assert.ok(!opts('c1b','owner').includes('pe_portfolio'),'no PE-portfolio industry choice');
 const oldPe={c1:'pe',c1b:'pe_portfolio'};assert.equal(save(oldPe),200,'an intake saved with the old choice still saves');
 const n=I.normalizeIntakeV2(oldPe);assert.equal(n.c1b,'other');assert.equal(n.c1b_line,'PE-backed portfolio company','the old label kept in their words');
 assert.equal(I.normalizeIntakeV2({c1:'pe',c1b:'pe_portfolio',c1b_line:'Dental roll-up'}).c1b_line,'Dental roll-up','their own words are never overwritten');
 assert.equal(I.normalizeIntakeV2({c1:'multi_venture',mv1:[{nick:'A',industry:'pe_portfolio'}]}).mv1[0].industry,'other');
 {const r=initialIntake({intake_version:2,v2:oldPe});assert.equal(r.industryUpdated,true,'the resume note shows');assert.equal(r.v.c1b,'other');
  assert.equal(initialIntake({intake_version:2,v2:{c1:'pe',c1b:'wealth'}}).industryUpdated,false,'no note for a current industry');}
 // IF150: the buyer chooses the call script; the insurance script carries counsel's line.
 const hh={c1:'individual',i_bills:['internet','insurance']};const rows=a=>moneyKeep({answers:a,pack:'household'}).rows.filter(r=>r.from==='i_bills');
 {const v={...hh};applyPrefill(v);assert.equal(v.i_bills_script,'yes','prefilled Yes');}
 assert.equal(rows(hh).length,2,'blank means Yes: one script per bill');assert.equal(rows({...hh,i_bills_script:'yes'}).length,2);
 assert.equal(rows({...hh,i_bills_script:'no'}).length,0,'No thanks: no scripts');
 assert.ok(rows(hh).find(r=>/insurance/.test(r.what)).what.includes(INSURANCE_SCRIPT_LINE),'the insurance script carries the fixed line');
 assert.match(INSURANCE_SCRIPT_LINE,/Don’t cancel or drop coverage until a new policy is in place\./);
 assert.ok(!rows(hh).find(r=>/internet/.test(r.what)).what.includes('coverage'),'only the insurance script carries it');
 assert.equal(F('i_bills').why,'Pick the kinds of bills only. No account numbers or logins.');
}
// A region left as "not sure" reaches the buyer's files in words, never as our code word (hand read, 27 Dec 2026).
assert.match(I.legacyProjection({c1:'solo',c3_country:'US',c3_region:'not_sure'}).profile,/United States \(region not sure\)/);
assert.match(I.legacyProjection({c1:'solo',c3_country:'US',c3_region:'Texas'}).profile,/United States Texas/);
console.log('intake-v7: device, dash_home + You decide (4 branches), domain login, venture domain, household page + platform notes, it_modes, c21 lane, phone path, Buying for (checkout refusal, metadata, switch, pe block, outage refused), P2e fields + IF61 + IF150: PASS');
