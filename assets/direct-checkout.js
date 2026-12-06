import {spryAttribution,installAttribution} from './acquisition-attribution.js';
installAttribution();
import {checkoutRecoveryToken} from './checkout-recovery.js';
const form=document.querySelector('#direct-purchase'), status=document.querySelector('#purchase-status'), button=form.querySelector('button'), terms=document.querySelector('#purchase-terms');
let agreement=null, requestId=crypto.randomUUID();
async function load(){
  button.disabled=true;
  try{
    const r=await fetch('/api/funnel/terms?kind=assessment',{cache:'no-store'}), d=await r.json();
    if(r.ok&&d.terms?.body){
      agreement=d.terms;
      terms.textContent=agreement.body;
    }else{
      terms.textContent='Agreement unavailable right now. Please refresh or email hello@wekeepyouspry.com.';
    }
    if(!r.ok||!d.required||!d.terms?.body){
      throw Error('Online checkout is temporarily unavailable. Please email hello@wekeepyouspry.com.');
    }
    if(!d.checkout_enabled){
      status.textContent='Online checkout opens shortly. You can review the full Blueprint agreement above or email hello@wekeepyouspry.com.';
      return;
    }
    button.disabled=false;
  }catch(e){
    if(terms.textContent==='Loading agreement…')terms.textContent='Agreement unavailable right now. Please refresh or email hello@wekeepyouspry.com.';
    status.textContent=e.message;
  }
}
form.addEventListener('input',()=>{requestId=crypto.randomUUID();});
form.addEventListener('submit',async e=>{e.preventDefault();if(!agreement||button.disabled)return;button.disabled=true;status.textContent='Preparing secure payment…';try{const f=new FormData(form), attribution=spryAttribution();const r=await fetch('/api/funnel/direct-checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:requestId,checkout_recovery_token:checkoutRecoveryToken(),name:f.get('name'),email:f.get('email'),company:f.get('company'),consent:f.has('terms'),terms_accept:f.has('terms'),terms_id:agreement.id,marketing:f.has('marketing'),discount_code:(f.get('discount_code')||'').trim(),attribution})});const d=await r.json();if(!r.ok)throw Error(d.error||'Unable to prepare checkout');const url=new URL(d.url);if(url.origin!=='https://checkout.stripe.com')throw Error('Invalid checkout URL');location.assign(url.href);}catch(e){status.textContent=e.message;button.disabled=false;}});
load();
