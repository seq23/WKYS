// Design v7 intake and checkout pieces (frozen design 12 Dec 2026): IF162 device, IF123 dash_home with PD118's ordered
// "You decide" rule, IF128 domain_login, IF130 venture domain, IF153 household page with the iCloud and Outlook.com
// notes, IF161 it_modes, IF163 the c21 lane column, IF90/IF114 the phone path, and PD97/IF56 "Buying for": checkout
// metadata, the first-screen switch and a pe submit blocked under "myself". Real modules and the real route handler;
// only the network is faked.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as I from '../assets/intake-v2.js';
import * as B from '../assets/buying-for.js';
import {onRequest} from '../functions/api/funnel/[[path]].js';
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
 assert.equal(status(()=>I.normalizeIntakeV2({c1:'solo',site_pages:'2001'})),400);assert.equal(status(()=>I.normalizeIntakeV2({c1:'solo',site_pages:'2000'})),200);
 assert.equal(status(()=>I.normalizeIntakeV2({c1:'solo',site_plan_cost:'100001'})),400);assert.equal(status(()=>I.normalizeIntakeV2({c1:'solo',domain_email:I.NOT_SURE})),200);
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
const page=readFileSync(new URL('../ai-opportunity-assessment.html',import.meta.url),'utf8');
assert.match(page,/name="buying_for" value="myself" checked/);assert.ok(page.includes(B.PE_LINE),'PE line on the checkout page');
for(const row of [/An email you control/,/paid AI plan for each person/,/A domain, about \$10 a year/,/tablet or phone works for the email-only path/,/One to two working days/,/Possibly paid tools you choose/])assert.match(page,row,'What you’ll need: '+row);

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
  reset({buying_for:'myself'});
  assert.equal((await (await get()).json()).purchase.buying_for,'myself','GET carries the checkout choice');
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
 const fn=readFileSync(new URL('../functions/api/funnel/[[path]].js',import.meta.url),'utf8');
 assert.match(fn,/if\(order\.kind==='assessment'&&purchaser\)for\(const \[k,x\] of Object\.entries\(buyingForMetadata\(purchaser\)\)\)\{f\.set\(`metadata\[\$\{k\}\]`,x\);f\.set\(`payment_intent_data\[metadata\]\[\$\{k\}\]`,x\);\}/,'every Blueprint session carries the choice in its metadata');
 assert.match(fn,/need\(samePurchaser\(s\.metadata,purchaser\),409/,'an open session keeps its own choice');
}
console.log('intake-v7: device, dash_home + You decide (4 branches), domain login, venture domain, household page + platform notes, it_modes, c21 lane, phone path, Buying for (checkout refusal, metadata, switch, pe block, outage refused): PASS');
