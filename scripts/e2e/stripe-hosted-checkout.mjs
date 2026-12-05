// Drives a real Stripe TEST-mode hosted Checkout page the way a customer does: no Stripe mocks.
// Only Stripe's published test cards are ever typed, and only on a cs_test_ session.
import {chromium} from 'playwright';
import {writeFileSync} from 'node:fs';

export const TEST_CARDS=Object.freeze({
 decline:'4000000000000002',       // generic decline
 threeDS:'4000002760003184',       // always asks for 3D Secure
 visa:'4242424242424242',          // succeeds
});

function assertTestCheckout(url){
 const u=new URL(url);
 if(u.origin!=='https://checkout.stripe.com'||!/\/cs_test_[A-Za-z0-9]+/.test(u.pathname))throw Error('Refusing: not a Stripe TEST Checkout URL');
}
// Every wait below is on page state (a field visible, a value kept, a box unchecked, Stripe's own record), never a sleep.
const STEP_MS=45000;
async function poll(what,fn,ms=STEP_MS){
 const end=Date.now()+ms;
 while(Date.now()<end){const v=await fn().catch(()=>null);if(v)return v;await new Promise(r=>setTimeout(r,250));}
 throw Error('Stripe Checkout never reached: '+what);
}
async function visibleFrame(page,selector){
 for(const f of page.frames()){if(await f.locator(selector).filter({visible:true}).count().catch(()=>0))return f;}
 return null;
}
async function payButton(page){
 // The submit button lives on the Checkout page itself (or the Elements frame on newer layouts).
 for(const f of [page.mainFrame(),...page.frames()]){const b=f.locator('button[type=submit]:visible',{hasText:/^(Pay|Complete order|Subscribe)/});if(await b.count().catch(()=>0))return b.first();}
 return null;
}
// Hydrated = the submit button is on screen and enabled (a half-loaded page shows neither).
export async function checkoutReady(page){
 await page.waitForLoadState('load');
 return poll('a visible, enabled Pay button',async()=>{const b=await payButton(page);return b&&await b.isEnabled()?b:null;});
}
// The card fields only exist once "Card" is chosen in the payment-method accordion.
async function cardFrame(page){
 return poll('visible card fields',async()=>{
  const f=await visibleFrame(page,'#payment-numberInput');if(f)return f;
  for(const fr of page.frames()){const r=fr.getByText('Card',{exact:true}).filter({visible:true});if(await r.count().catch(()=>0)){await r.first().click();break;}}
  return null;
 });
}
async function typeInto(f,selector,text){
 const el=f.locator(selector);
 await el.click();await el.fill('');await el.pressSequentially(text,{delay:15});
 // Stripe re-renders fields while it loads: prove the value stuck, or name the field.
 await poll('a kept value in '+selector,async()=>(await el.inputValue()).replace(/\D/g,'')===text.replace(/\D/g,'')||null,5000);
}
// Stripe Link's "save my info" box is CHECKED by default and then demands a phone number:
// left checked, Pay silently refuses the form and no attempt ever reaches Stripe.
async function linkOptOut(f){
 const box=f.locator('#payment-linkOptInInput');
 await poll('Link opt-in unchecked',async()=>{
  if(!await box.count())return true;
  if(!await box.isChecked())return true;
  await box.uncheck({force:true}).catch(()=>box.click({force:true}));
  return null;
 },10000);
}
export async function fillCard(page,number){
 const f=await cardFrame(page);
 await typeInto(f,'#payment-numberInput',number);
 await typeInto(f,'#payment-expiryInput','12'+String((new Date().getUTCFullYear()+3)%100));
 await typeInto(f,'#payment-cvcInput','123');
 if(await f.locator('#payment-nameInput').filter({visible:true}).count())await f.locator('#payment-nameInput').fill('TEST Synthetic Buyer');
 if(await f.locator('#payment-countryInput').filter({visible:true}).count())await f.locator('#payment-countryInput').selectOption('US');
 if(await f.locator('#payment-postalCodeInput').filter({visible:true}).count())await f.locator('#payment-postalCodeInput').fill('10001');
 await linkOptOut(f);
 return f;
}
// Fields Stripe marked invalid after Pay: the form was refused before any attempt reached Stripe.
async function refusedFields(page){
 const out=[];
 for(const f of page.frames()){const ids=await f.locator('input[aria-invalid=true]').filter({visible:true}).evaluateAll(els=>els.map(e=>e.id||e.name)).catch(()=>[]);out.push(...ids);}
 return out;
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
// What the page asked Stripe for (method, host, path shape + status only, never bodies), on every run, green or red,
// so a no-outcome Pay can be diffed against a paid one. Covers every Stripe host (api., m., r., merchant-ui-api., js.) and hCaptcha.
const WATCHED=/(^|\.)(stripe\.com|stripe\.network|hcaptcha\.com)$/;
const shape=p=>p.replace(/(cs|pi|pm|seti|src|ppage|pk)_(test|live)?_?[A-Za-z0-9]+/g,'$1_*').slice(0,90);
function recordStripeCalls(page){
 const calls=[];
 page.on('request',q=>{try{const u=new URL(q.url());if(WATCHED.test(u.hostname)&&q.resourceType()!=='image'&&q.resourceType()!=='font'&&q.resourceType()!=='stylesheet')calls.push({at:Date.now(),ev:'req',method:q.method(),host:u.hostname,path:shape(u.pathname)});}catch{}});
 page.on('response',r=>{try{const u=new URL(r.url());if(WATCHED.test(u.hostname)&&r.request().resourceType()!=='image')calls.push({at:Date.now(),ev:'res',host:u.hostname,path:shape(u.pathname),status:r.status()});}catch{}});
 page.on('requestfailed',q=>{try{const u=new URL(q.url());if(WATCHED.test(u.hostname))calls.push({at:Date.now(),ev:'failed',host:u.hostname,path:shape(u.pathname),status:q.failure()?.errorText||''});}catch{}});
 return calls;
}
// Card-field state, never the values: digit counts, the Link box, invalid flags. Taken just before Pay and when Pay gives nothing.
async function fieldState(page){
 const out={};
 for(const f of page.frames()){
  const st=await f.evaluate(()=>{const o={};for(const id of ['payment-numberInput','payment-expiryInput','payment-cvcInput','payment-postalCodeInput','email']){const e=document.getElementById(id);if(e)o[id]={digits:(e.value||'').replace(/\D/g,'').length,len:(e.value||'').length,invalid:e.getAttribute('aria-invalid')};}const l=document.getElementById('payment-linkOptInInput');if(l)o.linkOptIn=l.checked;o.events=(window.__e2eEvents||[]).slice(-6);return Object.keys(o).length>1||o.events.length?o:null;}).catch(()=>null);
  if(st)Object.assign(out,st);
 }
 return out;
}
// A challenge counts only when its frame is really shown: Stripe keeps a hidden 300x150 hCaptcha frame far off-page.
export async function challengeVisible(page){
 for(const f of page.frames()){if(!/hcaptcha\.com/.test(f.url()))continue;const el=await f.frameElement().catch(()=>null);if(!el||!await el.isVisible().catch(()=>false))continue;const box=await el.boundingBox().catch(()=>null);const shown=box&&box.width>100&&box.height>100&&box.y+box.height>0&&await el.evaluate(e=>{for(let n=e;n;n=n.parentElement){const c=getComputedStyle(n);if(c.visibility==='hidden'||c.display==='none'||Number(c.opacity)===0)return false;}return true;}).catch(()=>false);if(shown)return true;}
 return false;
}
// The page's own state when Pay produced nothing: focus, error text, button state.
async function pageState(page){
 const out={focus:[],errors:[],button:null};
 for(const f of page.frames()){
  const st=await f.evaluate(()=>{const a=document.activeElement;const errs=[...document.querySelectorAll('[role=alert],.p-FieldError,.Error,[class*=rror]')].filter(e=>e.offsetParent!==null&&e.innerText.trim()).map(e=>e.innerText.trim().replace(/\s+/g,' ').slice(0,80));return {focus:a&&a!==document.body?(a.id||a.tagName):null,errs};}).catch(()=>null);
  if(st?.focus)out.focus.push(st.focus);if(st?.errs?.length)out.errors.push(...st.errs);
 }
 const b=await payButton(page);if(b)out.button=await b.evaluate(e=>({disabled:e.disabled,busy:e.getAttribute('aria-busy'),text:e.innerText.trim().slice(0,30),cls:e.className.slice(0,80)})).catch(()=>null);
 out.errors=[...new Set(out.errors)].slice(0,5);return out;
}
async function noOutcomeWhy(page,calls,since){
 const after=calls.filter(c=>c.at>=since&&c.host);
 const confirms=after.filter(c=>c.ev==='res'&&/\/confirm$/.test(c.path||'')).map(c=>c.status);
 const st=await pageState(page);calls.push({at:Date.now(),ev:'no-outcome',state:st,fields:await fieldState(page),payClickedAt:new Date(since).toISOString()});
 return `confirm calls after Pay: ${confirms.join(',')||'none'}; Stripe/hCaptcha calls after Pay: ${after.length}; challenge shown: ${await challengeVisible(page)?'yes':'no'}; focus: ${st.focus.join('>')||'none'}; error: ${st.errors[0]||'none'}`;
}
async function attemptOutcome(page,read,before,ms=90000,calls=[]){
 const clickedAt=Date.now();
 const end=Date.now()+ms;let refusedSince=0;
 while(Date.now()<end){
  const now=await read();
  if(now.paid)return {outcome:'paid',...now};
  if(now.failures>before.failures)return {outcome:'declined',...now};
  const bad=await refusedFields(page);
  if(!bad.length)refusedSince=0;else if(!refusedSince)refusedSince=Date.now();
  else if(Date.now()-refusedSince>10000)throw Error('Stripe Checkout refused the form before any attempt: '+bad.join(','));
  await page.waitForTimeout(1500);
 }
 throw Error('Stripe Checkout gave no outcome ('+await noOutcomeWhy(page,calls,clickedAt)+')');
}

// attempts: [{card:'decline'},{card:'threeDS',auth:'fail'},{card:'visa'}]; the last must succeed.
export async function payTestCheckout(url,attempts,{key,screenshot,fetcher}={}){
 assertTestCheckout(url);
 const read=stripeReader(key,new URL(url).pathname.match(/cs_test_[A-Za-z0-9]+/)[0],fetcher);
 const browser=await chromium.launch();
 const outcomes=[];let calls=[];
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  calls=recordStripeCalls(page);
  await page.addInitScript(()=>{window.__e2eEvents=[];for(const t of ['click','submit'])document.addEventListener(t,e=>{const el=e.target;window.__e2eEvents.push({t,trusted:e.isTrusted,on:(el.tagName||'')+(el.type?':'+el.type:''),prevented:e.defaultPrevented,at:Date.now()});},true);});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await checkoutReady(page);
  if(screenshot)await page.screenshot({path:screenshot,fullPage:true});
  for(const a of attempts){
   await fillCard(page,TEST_CARDS[a.card]);
   const before=await read();
   calls.push({at:Date.now(),ev:'pay',card:a.card,fields:await fieldState(page)});
   await (await checkoutReady(page)).click();
   if(a.card==='threeDS')await threeDS(page,a.auth||'complete');
   const r=await attemptOutcome(page,read,before,90000,calls);const out=r.outcome;
   outcomes.push({card:a.card,auth:a.auth||null,outcome:out,intent:r.intent});calls.push({at:Date.now(),ev:'outcome',card:a.card,outcome:out});
   if(screenshot)await page.screenshot({path:screenshot.replace(/\.png$/,`-${outcomes.length}-${a.card}.png`),fullPage:true});
   if(out==='paid')break;
  }
  return {outcomes,finalUrl:page.url()};
 }catch(e){if(screenshot)await browser.contexts()[0]?.pages()[0]?.screenshot({path:screenshot.replace(/\.png$/,'-failed.png')}).catch(()=>{});throw e;}
 finally{
  // Written on green AND red runs: the after-Pay sequence of a paid run is the baseline a red one is diffed against.
  if(screenshot)writeFileSync(screenshot.replace(/\.png$/,'-stripe-calls.json'),JSON.stringify(calls.map(c=>({...c,at:new Date(c.at).toISOString()})),null,1));
  await browser.close();
 }
}

// A 100%-off session asks for no card: the customer only confirms.
export async function completeFreeCheckout(url,{key,screenshot,fetcher}={}){
 assertTestCheckout(url);
 const read=stripeReader(key,new URL(url).pathname.match(/cs_test_[A-Za-z0-9]+/)[0],fetcher);
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const pay=await checkoutReady(page);
  if(screenshot)await page.screenshot({path:screenshot,fullPage:true});
  const before=await read();
  await pay.click();
  return {...await attemptOutcome(page,read,before),finalUrl:page.url()};
 }finally{await browser.close();}
}
