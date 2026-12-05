// Reuse the existing order/signature reservation budget and private PDF archive.
// Return an internal checkout order only after exact signed archive and gated approval; activation is webhook-only.
import {need,uuid,emailOK,rest,rpc} from './funnel.mjs';
import {config,latestAgreement,hash} from './commercial.mjs';
import {partnershipQuoteEnabled} from './p4-partnership-quote.mjs';
import {allowed,cap,publicState,reserveAndSend,verifyImplementation} from './implementation-signing.mjs';
import {checkoutReady,checkoutLiveMode} from './checkout-mode.mjs';
import {signedArchiveResponse} from './signwell.mjs';
export const partnershipSigningEnabled=env=>partnershipQuoteEnabled(env)&&env.SPRY_P4_PARTNERSHIP_SIGNING_ENABLED==='true';
export const partnershipCheckoutEnabled=env=>partnershipSigningEnabled(env)&&env.SPRY_P4_PARTNERSHIP_CHECKOUT_ENABLED==='true'&&checkoutLiveMode(env)&&checkoutReady(env);
const eq=x=>'eq.'+x;
const one=async(c,t,q)=>(await rest(c,t,{...q,limit:'1'}))?.[0];
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const keys=['deliverables','dependencies','milestones','acceptance','exclusions','handover'];
export function partnershipAgreementHTML(o,a,t){
 const s=JSON.parse(a.proposal_snapshot);need(o.p4_partnership_request_id===s.request_id&&o.amount===s.amount_cents&&s.currency==='USD'&&digest(s.quote_hash)&&t.kind==='private-engagement-sow',409,'Partnership agreement mismatch.');
 const sections=keys.map(k=>'<h3>'+esc(k)+'</h3><pre style="white-space:pre-wrap">'+esc(s.scope[k])+'</pre>').join('');
 return '<!doctype html><html lang="en"><meta charset="utf-8"><title>SPRY Partnership agreement</title><body><h1>SPRY Partnership agreement</h1><p>Order: '+esc(o.id)+'<br>Proposal SHA-256: '+esc(s.quote_hash)+'<br>Organization: '+esc(s.company)+'<br>Authorized signer: '+esc(a.signer_name)+' ('+esc(a.signer_email)+')<br>Negotiated total: USD '+(o.amount/100).toFixed(2)+'<br>No Blueprint credit. Full payment required before implementation activation.</p><h2>Master services agreement v'+esc(s.msa_version)+' — '+esc(s.msa_hash)+'</h2><pre style="white-space:pre-wrap">'+esc(s.msa_body)+'</pre><h2>Private engagement SOW v'+esc(t.version)+' — '+esc(t.body_hash)+'</h2><pre style="white-space:pre-wrap">'+esc(t.body)+'</pre><h2>Agreed scope</h2>'+sections+'</body></html>';
}
const templateView=t=>({id:t.id,version:t.version,body:t.body,hash:t.body_hash});
export async function partnershipSigning(env,call,user,method,b){
 need(partnershipSigningEnabled(env),404,'Partnership signing unavailable.');
 need(uuid.test(user?.id||'')&&emailOK(user.email)&&user.email_confirmed_at&&user.is_anonymous!==true&&uuid.test(b.id||'')&&digest(b.hash),403,'Verified authorized signer and exact proposal required.');
 const email=user.email.toLowerCase();
 const r=await one(call,'spry_corporate_requests',{id:eq(b.id),user_id:eq(user.id),email:eq(email)});
 need(r?.offer==='partnership'&&r.purchase_role==='authorized_signer'&&r.p4_quote_state==='agreement_requested'&&r.p4_quote_hash===b.hash,404,'Partnership agreement unavailable.');
 let o=await one(call,'spry_orders',{p4_partnership_request_id:eq(r.id)});
 if(!o){
  need(r.p4_quote.valid_until>=new Date().toISOString().slice(0,10),409,'Proposal expired.');
  need((await config(call))?.checkout_terms_required===true,503,'Approved agreement required.');
  const [m,t]=await Promise.all([latestAgreement(call,'customer-msa'),latestAgreement(call,'private-engagement-sow')]);need(m&&t,503,'Current counsel-reviewed agreements unavailable.');
  if(method==='GET')return {state:'ready',amount_cents:r.p4_quote.amount_cents,msa:templateView(m),sow:templateView(t),checkout_enabled:false};
  need(method==='POST'&&b.action==='authorize'&&b.reviewed===true&&b.authority===true&&b.msa_id===m.id&&b.sow_id===t.id&&typeof b.signer==='string'&&b.signer.trim().length>=2&&b.signer.trim().length<=120,409,'Review both agreements and confirm signing authority.');
  const id=await rpc(call,'spry_p4_authorize_partnership_order',{p_request:r.id,p_hash:b.hash,p_actor:user.id,p_email:email,p_signer:b.signer.trim(),p_msa:m.id,p_sow:t.id});need(uuid.test(id||''),502,'Authorization requires reconciliation.');return {state:'authorized',order_id:id,checkout_enabled:false};
 }
 need(['pending','paid'].includes(o.status)&&o.kind==='implementation'&&o.amount===r.p4_quote.amount_cents&&o.proposal_revision===r.revision&&!o.blueprint_credit_order_id,409,'Order requires reconciliation.');
 const [a,c]=await Promise.all([one(call,'spry_agreement_acceptances',{order_id:eq(o.id),actor:eq(user.id)}),one(call,'spry_contacts',{id:eq(o.contact_id),email:eq(email)})]);
 need(a&&c&&(o.status==='paid'?!!c.client_id:!c.client_id)&&a.contact_id===c.id&&a.signer_email===email,403,'Exact owner agreement required.');
 const t=await one(call,'spry_agreement_templates',{id:eq(a.template_id)}),s=JSON.parse(a.proposal_snapshot);
 need(t?.kind==='private-engagement-sow'&&await hash(t.body)===t.body_hash&&await hash(s.msa_body)===s.msa_hash&&s.quote_hash===b.hash&&s.amount_cents===o.amount&&keys.every(k=>s.scope[k]===r.p4_quote.scope[k]),409,'Agreement integrity mismatch.');
 const source=await hash(partnershipAgreementHTML(o,a,t));let row=await one(call,'spry_external_signatures',{order_id:eq(o.id)});
 if(row)need(row.acceptance_id===a.id&&row.source_sha256===source&&row.contact_id===c.id&&row.signer_email===email,409,'Signature binding mismatch.');
 const checkoutEnabled=o.status==='pending'&&o.amount<=99999999&&(!!o.signed_checkout_attempt_at||r.p4_quote.valid_until>=new Date().toISOString().slice(0,10))&&row?.state==='completed'&&partnershipCheckoutEnabled(env)&&(await config(call))?.p4_partnership_checkout_enabled===true;
 if(method==='GET')return {...(row?publicState(row):{state:'authorized'}),order_id:o.id,amount_cents:o.amount,paid:o.status==='paid',checkout_enabled:checkoutEnabled};
 need(method==='POST'&&b.order_id===o.id,409,'Select exact order.');allowed(env);
 if(b.action==='checkout'){need(checkoutEnabled&&await rpc(call,'spry_p4_partnership_signature_ready',{p_order:o.id})===true,409,'Verified Partnership checkout unavailable.');await signedArchiveResponse(env,row);return {order:o,contact:c};}
 if(b.action==='start'){need(o.status==='pending'&&!o.stripe_session,409,'Checkout already initiated.');need(r.p4_quote.valid_until>=new Date().toISOString().slice(0,10),409,'Proposal expired.');return {...await reserveAndSend(env,call,o,c,user,a,t,cap(env),{render:partnershipAgreementHTML,reserve:'spry_p4_reserve_partnership_signature'}),checkout_enabled:false};}
 if(b.action==='archive')return signedArchiveResponse(env,row);
 need(b.action==='verify'&&row,409,'Start signing first.');if(row.state==='sent')row=await verifyImplementation(env,call,row);if(row.state==='completed')await signedArchiveResponse(env,row);return {...publicState(row),checkout_enabled:false};
}
