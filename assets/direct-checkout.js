import {spryAttribution,installAttribution} from './acquisition-attribution.js';
installAttribution();
import {checkoutRecoveryToken} from './checkout-recovery.js';
const form=document.querySelector('#direct-purchase'), status=document.querySelector('#purchase-status'), button=form.querySelector('button'), terms=document.querySelector('#purchase-terms');
let agreement=null, requestId=crypto.randomUUID();
async function load(){button.disabled=true;try{const r=await fetch('/api/funnel/terms?kind=assessment',{cache:'no-store'}), d=await r.json();if(!r.ok||!d.required||!d.terms||!d.checkout_enabled)throw Error('Online purchase is not open yet. Please contact SPRY.');agreement=d.terms;terms.textContent=agreement.body;button.disabled=false;}catch(e){status.textContent=e.message;}}
form.addEventListener('input',()=>{requestId=crypto.randomUUID();});
form.addEventListener('submit',async e=>{e.preventDefault();if(!agreement||button.disabled)return;button.disabled=true;status.textContent='Preparing secure payment…';try{const f=new FormData(form), attribution=spryAttribution();const r=await fetch('/api/funnel/direct-checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:requestId,checkout_recovery_token:checkoutRecoveryToken(),name:f.get('name'),email:f.get('email'),company:f.get('company'),consent:f.has('terms'),terms_accept:f.has('terms'),terms_id:agreement.id,marketing:f.has('marketing'),discount_code:(f.get('discount_code')||'').trim(),attribution})});const d=await r.json();if(!r.ok)throw Error(d.error||'Unable to prepare checkout');const url=new URL(d.url);if(url.origin!=='https://checkout.stripe.com')throw Error('Invalid checkout URL');location.assign(url.href);}catch(e){status.textContent=e.message;button.disabled=false;}});
load();
