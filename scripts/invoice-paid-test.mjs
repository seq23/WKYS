// "Invoice paid" (server/invoice-order.mjs) through the real funnel route, with Stripe and the database recorded here.
// No network, no key, no live call. The database function itself is run by supabase/invoice-paid-smoke.sql in CI.
import assert from 'node:assert/strict';
import {onRequest} from '../functions/api/funnel/[[path]].js';
import {INVOICE_API_VERSION} from '../server/invoice-order.mjs';
import {orderMode} from '../server/founder-mail.mjs';
import {billToLines} from '../server/launch.mjs';
import {checkoutBuyingFor} from '../server/purchase-record.mjs';
import {invoiceForm} from '../assets/commercial-founder.js';

const origin='https://wekeepyouspry.com',user='22222222-2222-4222-8222-222222222222',contactId='11111111-1111-4111-8111-111111111111',
 workspace='33333333-3333-4333-8333-333333333333',orderId='55555555-5555-4555-8555-555555555555',terms='66666666-6666-4666-8666-666666666666';
const env={SPRY_FUNNEL_ENABLED:'true',SPRY_AUTOMATION_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_INVOICE_PAID_ENABLED:'true',SPRY_SUPABASE_URL:'https://test.supabase.co',
 SPRY_FUNNEL_SERVICE_KEY:'fake',SPRY_SUPABASE_PUBLISHABLE_KEY:'fixture-public',SPRY_STRIPE_SECRET:'sk_live_fixture',SPRY_CLIENT_RETURN_URL:origin+'/client'};
const good={invoice_id:'in_1Fixture',email:'head@acme.example',buying_for:'company',po:'PO-4471'};
let world;
const invoice=()=>({object:'invoice',id:'in_1Fixture',livemode:true,status:'paid',currency:'usd',total:150000,amount_due:150000,amount_paid:150000,amount_remaining:0,
 pre_payment_credit_notes_amount:0,post_payment_credit_notes_amount:0,customer_name:'Acme Holdings, Inc.',customer_email:'ap@acme.example',customer_address:{country:'US'},number:'ACME-0001',
 lines:{data:[{description:'SPRY AI Blueprint'}]},payments:{has_more:false,data:[{status:'paid',amount_paid:150000,payment:{type:'payment_intent',payment_intent:'pi_Fixture1'}}]}});
const intent=()=>({id:'pi_Fixture1',livemode:true,status:'succeeded',currency:'usd',amount:150000,amount_received:150000,
 latest_charge:{status:'succeeded',paid:true,amount_captured:150000,refunded:false,amount_refunded:0,disputed:false}});
const session=(status,payment_status='unpaid')=>({id:'cs_live_Held1',livemode:true,client_reference_id:orderId,metadata:{order_id:orderId},currency:'usd',customer_email:good.email,amount_total:150000,status,payment_status});
function reset(){world={founder:true,mfa:true,config:{id:true,founder_mfa_required:true,checkout_terms_required:false},invoice:invoice(),intent:intent(),session:session('open'),
 contact:null,pending:null,rpc:{order:orderId,workspace,status:'paid',opened:true},rpcBody:null,stripe:[],invites:[],down:'',inviteFails:false,template:true};}
const original=globalThis.fetch;
globalThis.fetch=async(url,o={})=>{const u=new URL(url),p=u.pathname,method=o.method||'GET';
 if(u.host==='api.stripe.com'){
  world.stripe.push({path:p+u.search,method,version:o.headers?.['Stripe-Version']});
  if(world.down&&p.includes(world.down))throw new TypeError('network down');
  if(p.startsWith('/v1/invoices/'))return p.endsWith('/'+world.invoice.id)?Response.json(world.invoice):Response.json({error:{}},{status:404});
  if(p.startsWith('/v1/payment_intents/'))return Response.json(world.intent);
  if(p.endsWith('/expire')){world.session={...world.session,status:'expired'};return Response.json(world.session);}
  if(p.startsWith('/v1/checkout/sessions/'))return Response.json(world.session);
  throw Error('Unexpected Stripe '+p);}
 if(p.endsWith('/auth/v1/user'))return Response.json({id:user,email:'founder@example.invalid'});
 if(p.endsWith('/auth/v1/invite')){if(world.inviteFails)return new Response('boom',{status:500});world.invites.push(JSON.parse(o.body).email);return Response.json({});}
 if(p.endsWith('/spry_founders'))return Response.json(world.founder?[{user_id:user}]:[]);
 if(p.endsWith('/spry_founder_session_allowed'))return Response.json(world.mfa);
 if(p.endsWith('/spry_commercial_settings'))return Response.json([world.config]);
 if(p.endsWith('/spry_agreement_templates')){if(!world.template)return Response.json([]);
  const body='The purchase agreement text. '.repeat(40),{hash}=await import('../server/commercial.mjs');
  return Response.json([{id:terms,kind:'assessment',version:7,body,body_hash:await hash(body),counsel_reference:'counsel-1'}]);}
 if(p.endsWith('/spry_contacts')){
  if(method==='PATCH')return Response.json([{id:contactId,invite_updated_at:'2026-12-27T00:00:00Z'}]);
  if(u.searchParams.has('client_id'))return Response.json([{id:contactId,client_id:workspace,email:good.email,invite_status:'not_sent',stage:'assessment_paid'}]);
  return Response.json(world.contact?[world.contact]:[]);}
 if(p.endsWith('/spry_orders'))return Response.json(u.searchParams.get('status')==='eq.pending'?(world.pending?[world.pending]:[]):[{id:orderId,status:'paid'}]);
 if(p.endsWith('/spry_clients'))return Response.json([{id:workspace,service_tier:'assessment'}]);
 if(p.endsWith('/spry_invitation_access_evidence'))return Response.json([]);
 if(p.endsWith('/rpc/spry_apply_invoice_payment')){world.rpcBody=JSON.parse(o.body);return Response.json(world.rpc);}
 if(p.endsWith('/spry_contact_events'))return Response.json([]);
 throw Error('Unexpected '+method+' '+p);};
const call=async(body,cfg=env,auth=true)=>{const r=await onRequest({request:new Request(origin+'/api/funnel/admin/invoice-paid',{method:'POST',headers:{...(auth?{Authorization:'Bearer test.token'}:{}),Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),env:cfg,params:{path:['admin','invoice-paid']}});return {status:r.status,data:await r.json()};};
const open=(extra={},cfg=env)=>call({...good,confirm:true,...extra},cfg);
const refused=async(label,pattern,set,extra={},status=409)=>{reset();set?.();const r=await open(extra);assert.equal(r.status,status,label+': '+JSON.stringify(r.data));assert.match(r.data.error,pattern,label);
 assert.equal(world.rpcBody,null,label+': an order was opened');assert.equal(world.invites.length,0,label+': an email was sent');};

try{
 // Gates. Nothing is read from Stripe for a caller who may not act.
 reset();assert.equal((await open({},{...env,SPRY_INVOICE_PAID_ENABLED:undefined})).status,404,'off by default');
 assert.equal((await open({},{...env,SPRY_INVOICE_PAID_ENABLED:'false'})).status,404);
 assert.equal((await call({...good,confirm:true},env,false)).status,401);
 world.founder=false;assert.equal((await open()).status,403,'not a founder');world.founder=true;
 world.mfa=false;assert.equal((await open()).status,403,'no second factor');world.mfa=true;
 world.config.founder_mfa_required=false;assert.equal((await open()).status,403,'founder MFA not enforced');
 assert.equal(world.stripe.length,0);assert.equal(world.rpcBody,null);

 // The first press reads and shows; it opens nothing.
 reset();let r=await call(good);
 assert.equal(r.status,200,JSON.stringify(r.data));
 assert.deepEqual(r.data.check,{invoice_id:'in_1Fixture',invoice_number:'ACME-0001',company:'Acme Holdings, Inc.',billed_to:'ap@acme.example',description:'SPRY AI Blueprint',country:'US',buyer_email:good.email,buying_for:'company',po:'PO-4471',terms:null});
 assert.equal(world.rpcBody,null);assert.equal(world.invites.length,0);

 // Confirmed: recorded as paid with Stripe's amount and company, never the page's, then the card path's invite.
 reset();r=await open({amount:1,p_amount:1,company:'Someone Else Ltd',legal_name:'Someone Else Ltd'});
 assert.equal(r.status,200,JSON.stringify(r.data));
 assert.deepEqual(r.data,{order:orderId,workspace,opened:true,invite:'sent'});
 assert.equal(world.rpcBody.p_amount,150000);assert.equal(world.rpcBody.p_intent,'pi_Fixture1');assert.equal(world.rpcBody.p_invoice,'in_1Fixture');assert.equal(world.rpcBody.p_email,good.email);assert.equal(world.rpcBody.p_replaced_session,null);
 assert.equal(world.rpcBody.p_record.buying_for,'company');assert.equal(world.rpcBody.p_record.bill_to,'Acme Holdings, Inc.');assert.equal(world.rpcBody.p_record.po_number,'PO-4471');assert.equal(world.rpcBody.p_record.actor,user);
 assert.deepEqual(world.invites,[good.email]);
 assert.ok(world.stripe.every(s=>s.method==='GET'&&s.version===INVOICE_API_VERSION),'the invoice action only reads Stripe');

 // Every invoice that must not open an order. Each leaves the database and the buyer untouched.
 await refused('forged id',/no invoice or payment with that ID/,null,{invoice_id:'in_Forged999'},404);
 await refused('not an invoice id',/starts with in_/,null,{invoice_id:'pi_Fixture1'},400);
 await refused('path in id',/starts with in_/,null,{invoice_id:'in_1Fixture/../../charges'},400);
 for(const status of ['draft','open','void','uncollectible'])await refused(status,new RegExp('"'+status+'"'),()=>{world.invoice.status=status;});
 await refused('partly paid',/not exactly \$1,500/,()=>{Object.assign(world.invoice,{amount_paid:100000,amount_remaining:50000});});
 await refused('wrong price',/not exactly \$1,500/,()=>{Object.assign(world.invoice,{total:100000,amount_due:100000,amount_paid:100000});});
 await refused('tax added',/not exactly \$1,500/,()=>{Object.assign(world.invoice,{total:162000,amount_due:162000,amount_paid:162000});});
 await refused('credit balance used',/not exactly \$1,500/,()=>{Object.assign(world.invoice,{amount_due:100000,amount_paid:100000});});
 await refused('wrong currency',/US dollars/,()=>{world.invoice.currency='cad';});
 await refused('credit note after payment',/credit note/,()=>{world.invoice.post_payment_credit_notes_amount=150000;});
 await refused('credit note before payment',/credit note/,()=>{world.invoice.pre_payment_credit_notes_amount=1;});
 await refused('paid out of band',/marked paid outside Stripe/,()=>{world.invoice.payments.data=[];});
 await refused('payment record, not a Stripe payment',/marked paid outside Stripe/,()=>{world.invoice.payments.data[0].payment={type:'payment_record',payment_record:'pr_1'};});
 await refused('two part payments',/paid in parts/,()=>{const p=world.invoice.payments.data[0];world.invoice.payments.data=[{...p,amount_paid:75000},{...p,amount_paid:75000}];});
 await refused('payment list cut off',/paid in parts/,()=>{world.invoice.payments.has_more=true;});
 await refused('intent not succeeded',/not show this payment as received/,()=>{world.intent.status='processing';});
 await refused('intent short',/not show this payment as received/,()=>{world.intent.amount_received=100000;});
 await refused('no charge',/not show this payment as received/,()=>{world.intent.latest_charge=null;});
 await refused('refunded',/refunded or disputed/,()=>{Object.assign(world.intent.latest_charge,{refunded:true,amount_refunded:150000});});
 await refused('part refunded',/refunded or disputed/,()=>{world.intent.latest_charge.amount_refunded=100;});
 await refused('disputed',/refunded or disputed/,()=>{world.intent.latest_charge.disputed=true;});
 await refused('test-mode invoice on the live switch',/test-mode invoice/,()=>{world.invoice.livemode=false;});
 await refused('test-mode payment',/not show this payment as received/,()=>{world.intent.livemode=false;});
 await refused('billed outside the US',/outside the United States/,()=>{world.invoice.customer_address={country:'CA'};});
 await refused('no company name',/no company name/,()=>{world.invoice.customer_name=null;});
 await refused('Stripe down on the invoice',/Could not check Stripe/,()=>{world.down='/invoices/';},{},502);
 await refused('Stripe down on the payment',/Could not check Stripe/,()=>{world.down='/payment_intents/';},{},502);
 reset();assert.equal((await open({},{...env,SPRY_STRIPE_SECRET:'sk_test_fixture'})).status,503);assert.equal(world.stripe.length,0);
 await refused('myself',/company or portfolio/,null,{buying_for:'myself'},400);
 await refused('bad email',/buyer’s email/,null,{email:'not-an-email'},400);
 await refused('bad PO',/PO number/,null,{po:'<script>'},400);

 // No billing country on the invoice: the founder has to say so.
 await refused('no country, not confirmed',/United States/,()=>{world.invoice.customer_address=null;});
 reset();world.invoice.customer_address=null;assert.equal((await call(good)).data.check.country,null);
 assert.equal((await open({us_confirmed:true})).status,200);assert.equal(world.rpcBody.p_record.country,'founder_confirmed_us');

 // Terms required: the founder records which published agreement went with the invoice.
 const needTerms=()=>{world.config.checkout_terms_required=true;};
 await refused('terms not confirmed',/purchase agreement went with this invoice/,needTerms);
 await refused('old terms confirmed',/purchase agreement went with this invoice/,needTerms,{terms_id:orderId});
 await refused('no published terms',/agreement required/,()=>{needTerms();world.template=false;},{terms_id:terms},503);
 reset();needTerms();assert.deepEqual((await call(good)).data.check.terms,{id:terms,version:7});
 assert.equal((await open({terms_id:terms})).status,200);assert.deepEqual(world.rpcBody.p_record.agreement,{id:terms,version:7});

 // The same person already started a card checkout: it is closed first, or nothing opens.
 const held=(extra={})=>{world.contact={id:contactId,email:good.email,stage:'new'};world.pending={id:orderId,contact_id:contactId,kind:'assessment',amount:150000,status:'pending',stripe_session:'cs_live_Held1',...extra};};
 reset();held();r=await open();assert.equal(r.status,200,JSON.stringify(r.data));
 assert.ok(world.stripe.some(s=>s.method==='POST'&&s.path.endsWith('/cs_live_Held1/expire')));assert.equal(world.rpcBody.p_replaced_session,'cs_live_Held1');
 await refused('card already paid',/already taken/,()=>{held();world.session=session('complete','paid');});
 await refused('bank debit still clearing',/already taken/,()=>{held();world.session=session('complete','unpaid');});
 await refused('checkout unreadable',/.+/,()=>{held();world.down='/checkout/sessions/';},{},502);
 await refused('discounted checkout',/discounted checkout/,()=>{held({amount:100000});});
 assert.ok(!world.stripe.some(s=>s.path.includes('/checkout/sessions/')),'a checkout that cannot be replaced is left alone');
 await refused('closed record',/record is closed/,()=>{held();world.contact.stage='closed';});
 assert.ok(!world.stripe.some(s=>s.path.includes('/checkout/sessions/')));

 // What the database says is what the founder is told.
 for(const [code,text] of [['INVOICE_OTHER_EMAIL',/different email/],['INVOICE_PAYMENT_USED',/another order/],['INVOICE_ALREADY_HOLDS',/already has a Blueprint order/],['INVOICE_CHECKOUT_CHANGED',/Try again/],['INVOICE_INPUT',/not opened/]]){
  reset();world.rpc={refused:code};r=await open();assert.equal(r.status,409,code);assert.match(r.data.error,text,code);assert.equal(world.invites.length,0);}
 reset();world.rpc={order:orderId,workspace,status:'refunded',opened:false};r=await open();assert.equal(r.status,409);assert.match(r.data.error,/now refunded/);assert.equal(world.invites.length,0);
 reset();world.rpc=null;r=await open();assert.equal(r.status,502,'an unconfirmed write is never reported open');assert.equal(world.invites.length,0);
 // A second press returns the same order and says it was already open.
 reset();world.rpc={order:orderId,workspace,status:'paid',opened:false};r=await open();assert.equal(r.status,200);assert.equal(r.data.order,orderId);assert.equal(r.data.opened,false);
 // A failed invitation does not undo or hide the paid order.
 reset();world.inviteFails=true;r=await open();assert.equal(r.status,200);assert.equal(r.data.opened,true);assert.notEqual(r.data.invite,'sent');

 // The rest of the system reads an invoice order as paid money, and its "bought for" from the order itself.
 const row={id:orderId,kind:'assessment',amount:150000,status:'paid',stripe_session:null,stripe_invoice:'in_1Fixture',stripe_payment_intent:'pi_Fixture1',invoice_record:{buying_for:'company',bill_to:'Acme Holdings, Inc.',po_number:'PO-4471'}};
 assert.equal(orderMode(env,row,{email:good.email}),'live');
 assert.equal(orderMode(env,{...row,status:'refunded'},{email:good.email}),'live');
 assert.equal(orderMode(env,{...row,status:'pending'},{email:good.email}),'unknown');
 assert.equal(orderMode(env,{...row,stripe_invoice:null},{email:good.email}),'unknown');
 const noStripe=async()=>{throw Error('no session exists to read');};
 assert.equal(await billToLines(row,env,noStripe),'\nBought for: Acme Holdings, Inc. (your company)\nPO number: PO-4471');
 const one=async(_c,table)=>table==='spry_contacts'?{id:contactId}:row;
 assert.equal(await checkoutBuyingFor({one,call:null,clientId:workspace,stripeGet:noStripe}),'company');

 // The founder's form: one question before opening, nothing opened on "no", and the server's answer on screen.
 const node=tag=>({tag,children:[],listeners:{},value:'',textContent:'',append(...c){this.children.push(...c);},setAttribute(){},addEventListener(k,f){this.listeners[k]=f;}});
 globalThis.document={createElement:node};
 const all=n=>[n,...n.children.flatMap(all)];
 for(const answer of [false,true]){
  const sent=[],asked=[];
  const box=invoiceForm('token',async(_t,path,body)=>{sent.push({path,body});return body.confirm?{opened:true,invite:'sent'}:{check:{invoice_id:'in_1Fixture',company:'Acme Holdings, Inc.',buyer_email:good.email,country:null,terms:{id:terms,version:7}}};},text=>{asked.push(text);return answer;});
  const form=all(box).find(n=>n.tag==='form');await form.listeners.submit({preventDefault(){}});
  assert.equal(asked.length,1);assert.match(asked[0],/Acme Holdings/);assert.match(asked[0],/agreement version 7/);assert.match(asked[0],/United States/);
  assert.equal(sent.length,answer?2:1);
  const shown=all(box).filter(n=>n.tag==='p').map(n=>n.textContent).join(' ');
  if(answer){assert.equal(sent[1].body.confirm,true);assert.equal(sent[1].body.terms_id,terms);assert.equal(sent[1].body.us_confirmed,true);assert.match(shown,/Order opened and recorded as paid/);}
  else assert.match(shown,/Nothing was opened/);
 }
 delete globalThis.document;
}finally{globalThis.fetch=original;}
console.log('invoice paid: gates, every refusal, one confirmed open, pending card checkout, order rows and founder form OK');
