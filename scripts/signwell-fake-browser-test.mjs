// In Chromium: the e2e signer (scripts/e2e/signwell-sign.mjs, unchanged) signs a stand-in document through the browser
// route, the stand-in then reports it completed, and the route refuses every request that is not a SignWell signing page.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {startSignwellFake,routeSigningToFake} from './e2e/signwell-fake.mjs';
import {signEmbedded} from './e2e/signwell-sign.mjs';
const key='standin-'+'e'.repeat(24);const fake=await startSignwellFake({key});const browser=await chromium.launch();
try{
 const api=(p,o={})=>fetch(fake.origin+'/api/v1'+p,{...o,headers:{'X-Api-Key':key,'Content-Type':'application/json'}}).then(r=>r.json());
 const doc=await api('/documents',{method:'POST',body:JSON.stringify({test_mode:true,name:'TEST — browser signing',files:[{name:'a.html',file_base64:Buffer.from('<p>TEST</p>').toString('base64')}],recipients:[{id:'1',name:'TEST Signer',email:'buyer@example.invalid'}],embedded_signing:true})});
 const context=await browser.newContext();await routeSigningToFake(context,fake.origin);
 const page=await context.newPage();const steps=[];
 assert.equal(await signEmbedded(page,doc.recipients[0].embedded_signing_url,{log:x=>steps.push(x)}),'complete');
 assert.deepEqual(steps.filter(s=>!/waiting/.test(s)),['continue','field','agree','complete'],'signer walked the notice, field and finish: '+steps.join(','));
 const after=await api('/documents/'+doc.id);assert.equal(after.status,'Completed');assert.deepEqual(after.recipients.map(r=>r.status),['completed']);
 for(const outside of ['https://www.signwell.com/api/v1/me','https://example.com/'])
  await assert.rejects(page.goto(outside,{timeout:10000}),/ERR_BLOCKED_BY_CLIENT|net::/,'browser reached '+outside);
}finally{await browser.close();await fake.close();}
console.log('SignWell stand-in signing page: the e2e signer completes it in Chromium; outside requests refused: PASS');
