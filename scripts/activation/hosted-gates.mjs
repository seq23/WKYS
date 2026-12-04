import assert from 'node:assert/strict';
const origin=process.argv[2]||'https://wekeepyouspry.com';
if(!/^https:\/\/(wekeepyouspry\.com|[a-z0-9-]+\.wkys-ejt\.pages\.dev)$/.test(origin))throw Error('WKYS_ORIGIN_REQUIRED');
const active=process.argv.includes('--runtime-enabled');
const get=(path,opts={})=>fetch(origin+path,{redirect:'manual',signal:AbortSignal.timeout(20000),...opts});
let count=0;async function expect(label,path,allowed,opts){const r=await get(path,opts);assert(allowed.includes(r.status),`${label}: HTTP ${r.status}; expected ${allowed.join('/')}`);count++;console.log(label+': PASS HTTP '+r.status);return r;}
await expect('Public website','/',[200]);await expect('Client login','/client',[200]);await expect('Founder login','/founder',[200]);await expect('Assessment start','/assessment-start',[200]);await expect('Marketing preferences','/marketing-preferences',[200]);
await expect('Inquiry wrong origin','/api/inquiry',[403],{method:'POST',headers:{Origin:'https://invalid.example','Content-Type':'application/json'},body:'{}'});
await expect('Founder endpoint without session','/api/funnel/admin/commercial/launch',active?[401,403]:[401,403,503]);
await expect('Private scheduler without token','/api/funnel/automation/tick',active?[403]:[403,503],{method:'POST'});
await expect('Private notification lane without token','/api/funnel/automation/notifications',active?[403]:[403,503],{method:'POST'});
await expect('Notification settings without session','/api/funnel/admin/assessment-exceptions/settings',active?[401,403]:[401,403,503]);
await expect('Unsigned Stripe event','/api/funnel/webhook',active?[400]:[400,503],{method:'POST',body:'{}'});
await expect('Unsigned email webhook','/api/funnel/email/webhook',active?[400]:[400,403,503],{method:'POST',body:'{}'});
const terms=await expect('Terms/checkout gate','/api/funnel/terms?kind=assessment',active?[200]:[200,503]);if(terms.status===200){const t=await terms.json();assert.equal(typeof t.checkout_enabled,'boolean');console.log('Checkout gate: '+(t.checkout_enabled?'OPEN (verify live release separately)':'CLOSED'));}
console.log(JSON.stringify({checks:count,origin,mode:'read-only',runtimeExpected:active,limitation:'No customer account, email delivery, real checkout, or hosted RLS proof.'}));
