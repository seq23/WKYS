import {spryAttribution,installAttribution} from './acquisition-attribution.js';
installAttribution();
import {checkoutRecoveryToken} from './checkout-recovery.js';
const form=document.querySelector('#direct-purchase'), status=document.querySelector('#purchase-status'), button=form.querySelector('button'), terms=document.querySelector('#purchase-terms');
{const ref=(new URLSearchParams(location.search).get('ref')||'').trim().toUpperCase();const disc=form?.querySelector('input[name="discount_code"]');if(ref&&/^[A-Z0-9_-]{4,32}$/.test(ref)&&disc&&!disc.value)disc.value=ref;}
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
      // One switch: the notice shows whenever online checkout is closed (checkout_enabled from the server), and goes
      // away by itself when checkout reopens. Nothing on any page is hard-coded (her words 11 Dec 2026: "easy to switch
      // on and off ... it needs to just be at the checkout form for the blueprint").
      const notice=document.createElement('p');notice.className='maintenance-notice';notice.setAttribute('role','status');
      notice.textContent='Down for maintenance: new SPRY AI Blueprint orders are paused while we make improvements. Questions? Email hello@wekeepyouspry.com.';
      form.before(notice);
      status.textContent='';
      return;
    }
    button.disabled=false;
  }catch(e){
    if(terms.textContent==='Loading agreement…')terms.textContent='Agreement unavailable right now. Please refresh or email hello@wekeepyouspry.com.';
    status.textContent=e.message;
  }
}
form.addEventListener('input',()=>{requestId=crypto.randomUUID();});
form.addEventListener('submit',async e=>{e.preventDefault();if(!agreement||button.disabled)return;button.disabled=true;status.textContent='Preparing secure payment…';try{const f=new FormData(form), attribution=spryAttribution();const r=await fetch('/api/funnel/direct-checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:requestId,checkout_recovery_token:checkoutRecoveryToken(),name:f.get('name'),email:f.get('email'),company:f.get('company'),consent:f.has('terms'),terms_accept:f.has('terms'),terms_id:agreement.id,marketing:f.has('marketing'),discount_code:(f.get('discount_code')||'').trim(),...buyingForBody(f),attribution})});const d=await r.json();if(!r.ok)throw Error(d.error||'Unable to prepare checkout');const url=new URL(d.url);if(url.origin!=='https://checkout.stripe.com')throw Error('Invalid checkout URL');location.assign(url.href);}catch(e){status.textContent=e.message;button.disabled=false;}});
// "Buying for" (PD97, IF31, IF56): three choices, "myself" by default; the company or portfolio-company choice needs
// the legal name and the authority tick (the server refuses it otherwise).
const bfDetail=document.querySelector('#buying-for-detail'),bfName=document.querySelector('#buying-for-name'),bfAuth=document.querySelector('#buying-for-authority');
function buyingForSync(){
  const v=form.querySelector('input[name="buying_for"]:checked')?.value||'myself',pe=v==='portfolio';
  if(!bfDetail)return;
  bfDetail.hidden=v==='myself';bfName.required=bfAuth.required=v!=='myself';
  document.querySelector('#buying-for-pe').hidden=!pe;document.querySelector('#buying-for-request').hidden=pe;
  document.querySelector('#buying-for-name-label').textContent=pe?'The portfolio company’s legal name':'Your company’s legal name';
  document.querySelector('#buying-for-authority-text').textContent=pe?'I’m authorised to approve this purchase for the portfolio company.':'I’m authorised to approve this purchase for my company.';
}
function buyingForBody(f){const v=f.get('buying_for')||'myself';return v==='myself'?{buying_for:'myself'}:{buying_for:v,legal_name:(f.get('legal_name')||'').trim(),authority:f.has('authority'),po:(f.get('po')||'').trim()};}
form.addEventListener('change',e=>{if(e.target?.name==='buying_for')buyingForSync();});
buyingForSync();
load();

// Progressive enhancement: 2-Step Micro-Commitment Checkout Card (#micro-checkout)
const microCard=document.querySelector('#micro-checkout');
if(microCard){
  const step1=microCard.querySelector('#micro-step-1');
  const step2=microCard.querySelector('#micro-step-2');
  const nameInput=microCard.querySelector('#micro-name');
  const emailInput=microCard.querySelector('#micro-email');
  const errorEl=microCard.querySelector('#micro-error');
  const nextBtn=microCard.querySelector('#micro-next');
  const backBtn=microCard.querySelector('#micro-back');
  const summaryEl=microCard.querySelector('#micro-summary');
  const proceedLink=microCard.querySelector('#micro-proceed');
  const directFillLink=microCard.querySelector('#micro-direct-fill');
  const pill1=microCard.querySelector('[data-micro-pill="1"]');
  const pill2=microCard.querySelector('[data-micro-pill="2"]');

  const setStep=step=>{
    const isTwo=step===2;
    step1.hidden=isTwo;
    step2.hidden=!isTwo;
    pill1?.classList.toggle('is-active',!isTwo);
    pill1?.classList.toggle('is-complete',isTwo);
    pill2?.classList.toggle('is-active',isTwo);
  };

  const advance=()=>{
    const name=(nameInput?.value||'').trim();
    const email=(emailInput?.value||'').trim();
    if(!name){errorEl.textContent='Please enter your full name.';nameInput?.focus();return;}
    if(!email||!emailInput?.checkValidity()){errorEl.textContent='Please enter a valid email address.';emailInput?.focus();return;}
    errorEl.textContent='';
    summaryEl.textContent=`${name} · ${email}`;
    const qs=new URLSearchParams({name,email});
    proceedLink.href=`/assessment-start?${qs.toString()}`;
    setStep(2);
    proceedLink.focus();
  };

  nextBtn?.addEventListener('click',advance);
  for(const inp of [nameInput,emailInput]){
    inp?.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();advance();}});
    inp?.addEventListener('input',()=>{if(errorEl.textContent)errorEl.textContent='';});
  }
  backBtn?.addEventListener('click',()=>{setStep(1);nameInput?.focus();});
  directFillLink?.addEventListener('click',()=>{
    const dn=form?.querySelector('input[name="name"]');
    const de=form?.querySelector('input[name="email"]');
    if(dn&&nameInput?.value.trim())dn.value=nameInput.value.trim();
    if(de&&emailInput?.value.trim())de.value=emailInput.value.trim();
    requestId=crypto.randomUUID();
  });
}
