// The real path of "Suggest a workflow" against a disposable local Supabase (CI database job): the server handler, the
// real PostgREST call and the real database function, then who can read the row. Never a hosted project.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createLocalAcceptanceEnvironment} from '../server/checkout-mode.mjs';
import {directorySuggest} from '../server/directory-suggest.mjs';

const {WKYS_ACCEPTANCE_API_URL:backend,WKYS_ACCEPTANCE_PUBLISHABLE_KEY:publishableKey,WKYS_ACCEPTANCE_SERVICE_KEY:serviceKey}=process.env;
assert.ok(backend&&publishableKey&&serviceKey,'local Supabase values are missing');
const origin='http://127.0.0.1:8788';
const env=createLocalAcceptanceEnvironment({backend,origin,publishableKey,serviceKey,stripeSecret:'sk_test_suggestfixture',webhookSecret:'whsec_suggestfixture',runId:randomBytes(12).toString('hex'),rateToken:randomBytes(32).toString('hex')});
const mark='TEST suggestion '+randomUUID();
const send=async(suggestion,id=randomUUID())=>{const r=await directorySuggest(new Request(origin+'/api/directory-suggest',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','CF-Connecting-IP':'203.0.113.7'},body:JSON.stringify({id,suggestion,email:''})}),env);return [r.status,(await r.json()).ok];};
const read=async key=>{const r=await fetch(backend+'/rest/v1/spry_directory_suggestions?'+new URLSearchParams({select:'suggestion,email,is_test,status',suggestion:'like.'+mark+'*',order:'status.desc,created_at.desc'}),{headers:{apikey:key,Authorization:'Bearer '+key}});return {status:r.status,rows:await r.json()};};

const first=randomUUID();
assert.deepEqual(await send(mark+' 1',first),[200,true]);
assert.deepEqual(await send(mark+' 1',first),[200,true],'a repeat is saved once');
for(let i=2;i<=5;i++)assert.deepEqual(await send(mark+' '+i),[200,true]);
assert.deepEqual(await send(mark+' 6'),[429,false],'the sixth in an hour is refused');
const stored=await read(serviceKey);
assert.equal(stored.status,200);
assert.equal(stored.rows.length,5);
assert.ok(stored.rows.every(x=>x.is_test===true&&x.status==='new'&&x.email===null));
const visitor=await read(publishableKey);
assert.ok(visitor.status>=400,'a visitor key cannot read the queue: '+visitor.status);
console.log('real path: 5 TEST suggestions saved through the handler and PostgREST, the 6th refused, visitor read refused ('+visitor.status+')');
