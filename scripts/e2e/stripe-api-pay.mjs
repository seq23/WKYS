// CI payment driver (no browser): pays the app's own real cs_test Checkout Session through
// Stripe's payment_pages confirm API, the same calls the official Stripe CLI fixture
// `stripe trigger checkout.session.completed` makes (pkg/fixtures/triggers/checkout.session.completed.json).
// Stripe then sends the real signed webhooks through `stripe listen`. The hosted page with a typed
// card is the Mac recorded proof (docs/E2E.md), because Stripe's bot layer stalls it on CI runners.
// TEST keys and cs_test sessions only; anything else is refused before a request is made.
const TOKENS={decline:'tok_chargeDeclined',visa:'tok_visa'};
export async function payTestSessionByAPI(sessionId,cards,{key,fetcher,email,expectedAmount,afterEach=null}){
 if(!/^(sk|rk)_test_[A-Za-z0-9_]+$/.test(key||''))throw Error('Stripe TEST key required');
 if(!/^cs_test_[A-Za-z0-9]+$/.test(sessionId||''))throw Error('cs_test session required');
 if(!Number.isSafeInteger(expectedAmount)||expectedAmount<=0)throw Error('expected amount required');
 const call=async(path,body)=>{const r=await fetcher('https://api.stripe.com/v1'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+key,'Content-Type':'application/x-www-form-urlencoded'},body:body?new URLSearchParams(body):undefined,signal:AbortSignal.timeout(30000)});return {status:r.status,body:await r.json().catch(()=>null)};};
 const page=await call('/payment_pages/'+sessionId);
 if(page.status!==200)throw Error('Stripe payment page read refused: '+page.status);
 const outcomes=[];
 for(const {card} of cards){
  const token=TOKENS[card];if(!token)throw Error('Unknown test card '+card);
  const pm=await call('/payment_methods',{type:'card','card[token]':token,'billing_details[email]':email,'billing_details[name]':'TEST Synthetic Buyer','billing_details[address][line1]':'1 Test Street','billing_details[address][postal_code]':'94103','billing_details[address][city]':'San Francisco','billing_details[address][state]':'CA','billing_details[address][country]':'US'});
  if(pm.status!==200||!/^pm_/.test(pm.body?.id||''))throw Error('Stripe test payment method refused: '+pm.status);
  const r=await call('/payment_pages/'+sessionId+'/confirm',{payment_method:pm.body.id,expected_amount:String(expectedAmount)});
  // Outcome is Stripe's answer, never assumed: 402 card_declined = declined, 200 + complete = paid, anything else is an error.
  const outcome=r.status===402&&r.body?.error?.code==='card_declined'?'declined':r.status===200&&r.body?.status==='complete'?'paid':null;
  if(!outcome)throw Error('Stripe confirm gave no clear outcome for '+card+': '+r.status+' '+String(r.body?.error?.code||r.body?.status||'').slice(0,40));
  outcomes.push({card,outcome});
  // The harness proves each card's webhook arrived before the next card is tried (decline strictly before paid).
  if(afterEach)await afterEach({card,outcome});
 }
 return {outcomes};
}
