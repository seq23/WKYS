// Drives a real Stripe TEST-mode hosted Checkout page the way a customer does: no Stripe mocks.
// Only Stripe's published test cards are ever typed, and only on a cs_test_ session.
import {chromium} from 'playwright';

export const TEST_CARDS=Object.freeze({
 decline:'4000000000000002',       // generic decline
 threeDS:'4000002760003184',       // always asks for 3D Secure
 visa:'4242424242424242',          // succeeds
});

function assertTestCheckout(url){
 const u=new URL(url);
 if(u.origin!=='https://checkout.stripe.com'||!/\/cs_test_[A-Za-z0-9]+/.test(u.pathname))throw Error('Refusing: not a Stripe TEST Checkout URL');
}
async function findFrame(page,selector,ms=30000){
 const end=Date.now()+ms;
 while(Date.now()<end){
  for(const f of page.frames()){if(await f.locator(selector).count().catch(()=>0))return f;}
  await page.waitForTimeout(500);
 }
 throw Error('Stripe Checkout field not found: '+selector);
}
async function payButton(page){
 // The submit button lives on the Checkout page itself (or the Elements frame on newer layouts).
 for(const f of [page.mainFrame(),...page.frames()]){const b=f.locator('button[type=submit]:visible',{hasText:/^(Pay|Complete order|Subscribe)/});if(await b.count().catch(()=>0))return b.first();}
 throw Error('Stripe Checkout submit button not found');
}
async function chooseCard(page){
 for(const f of [page.mainFrame(),...page.frames()]){const r=f.getByText('Card',{exact:true});if(await r.count().catch(()=>0)){await r.first().click();return;}}
}
async function fillCard(page,number){
 await chooseCard(page);
 const f=await findFrame(page,'#payment-numberInput');
 await f.locator('#payment-numberInput').fill('');await f.locator('#payment-numberInput').pressSequentially(number,{delay:15});
 await f.locator('#payment-expiryInput').fill('');await f.locator('#payment-expiryInput').pressSequentially('12'+String((new Date().getUTCFullYear()+3)%100),{delay:15});
 await f.locator('#payment-cvcInput').fill('123');
 if(await f.locator('#payment-nameInput').count())await f.locator('#payment-nameInput').fill('TEST Synthetic Buyer');
 if(await f.locator('#payment-countryInput').count())await f.locator('#payment-countryInput').selectOption('US');
 if(await f.locator('#payment-postalCodeInput').count())await f.locator('#payment-postalCodeInput').fill('10001');
 const optIn=f.locator('#payment-linkOptInInput');if(await optIn.count()&&await optIn.isChecked().catch(()=>false))await optIn.uncheck().catch(()=>{});
}
async function threeDS(page,outcome){
 // Stripe's test 3DS page: nested frames with "Complete" / "Fail" buttons.
 const end=Date.now()+45000;
 while(Date.now()<end){
  for(const f of page.frames()){const b=f.getByRole('button',{name:outcome==='fail'?/^\s*fail\s*$/i:/^\s*complete\s*$/i}).filter({visible:true});if(await b.count().catch(()=>0)){await page.waitForTimeout(2500);await b.first().click({force:true});if(process.env.E2E_DEBUG)console.error('3DS click in',f.url().slice(0,70),'parent',f.parentFrame()?.url().slice(0,50));return;}}
  await page.waitForTimeout(500);
 }
 throw Error('Stripe 3D Secure test challenge did not appear');
}
// The outcome of each attempt is read from Stripe itself (TEST API), never from page wording.
function stripeReader(key,sessionId,fetcher=globalThis.fetch){
 if(!/^(sk|rk)_test_[A-Za-z0-9_]+$/.test(key||''))throw Error('Refusing: a Stripe TEST key is required');
 const get=async path=>{const r=await fetcher('https://api.stripe.com/v1'+path,{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(20000)});const j=await r.json();if(!r.ok)throw Error('Stripe TEST read failed: '+(j.error?.type||r.status));return j;};
 const intents=new Set(),since=Math.floor(Date.now()/1000)-60;
 return async()=>{
  const s=await get('/checkout/sessions/'+sessionId+'?expand[]=payment_intent');
  if(s.livemode!==false)throw Error('Refusing: live session');
  const pi=s.payment_intent;if(pi?.id)intents.add(pi.id);
  // A failed attempt can leave a new PaymentIntent on the session: count failures on every one seen.
  const failures=intents.size?(await get('/events?type=payment_intent.payment_failed&limit=50&created[gte]='+since)).data.filter(e=>intents.has(e.data?.object?.id)).length:0;
  return {paid:s.payment_status==='paid'||s.payment_status==='no_payment_required'&&s.status==='complete',failures,intent:pi?.id||null,status:s.status};
 };
}
async function attemptOutcome(page,read,before,ms=90000){
 const end=Date.now()+ms;
 while(Date.now()<end){
  const now=await read();
  if(now.paid)return {outcome:'paid',...now};
  if(now.failures>before.failures)return {outcome:'declined',...now};
  await page.waitForTimeout(1500);
 }
 throw Error('Stripe Checkout gave no outcome');
}

// attempts: [{card:'decline'},{card:'threeDS',auth:'fail'},{card:'visa'}]; the last must succeed.
export async function payTestCheckout(url,attempts,{key,screenshot,fetcher}={}){
 assertTestCheckout(url);
 const read=stripeReader(key,new URL(url).pathname.match(/cs_test_[A-Za-z0-9]+/)[0],fetcher);
 const browser=await chromium.launch();
 const outcomes=[];
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  if(screenshot)await (await findFrame(page,'#payment-numberInput').catch(()=>null),page.screenshot({path:screenshot,fullPage:true}));
  for(const a of attempts){
   await fillCard(page,TEST_CARDS[a.card]);
   const before=await read();
   await (await payButton(page)).click();
   if(a.card==='threeDS')await threeDS(page,a.auth||'complete');
   const r=await attemptOutcome(page,read,before);const out=r.outcome;
   outcomes.push({card:a.card,auth:a.auth||null,outcome:out,intent:r.intent});
   if(screenshot)await page.screenshot({path:screenshot.replace(/\.png$/,`-${outcomes.length}-${a.card}.png`),fullPage:true});
   if(out==='paid')break;
   await page.waitForTimeout(1500);
  }
  return {outcomes,finalUrl:page.url()};
 }catch(e){if(screenshot)await browser.contexts()[0]?.pages()[0]?.screenshot({path:screenshot.replace(/\.png$/,'-failed.png'),fullPage:true}).catch(()=>{});throw e;}
 finally{await browser.close();}
}

// A 100%-off session asks for no card: the customer only confirms.
export async function completeFreeCheckout(url,{key,screenshot,fetcher}={}){
 assertTestCheckout(url);
 const read=stripeReader(key,new URL(url).pathname.match(/cs_test_[A-Za-z0-9]+/)[0],fetcher);
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(3000);
  if(screenshot)await page.screenshot({path:screenshot,fullPage:true});
  const before=await read();
  await (await payButton(page)).click();
  return {...await attemptOutcome(page,read,before),finalUrl:page.url()};
 }finally{await browser.close();}
}
