// The SignWell API base can point at the e2e stand-in only inside the in-process local acceptance capability built with
// {upgrade}, and only at a loopback http origin. Production, a copied env, test mode off and every other override reach
// the real API (https://www.signwell.com/api/v1).
import assert from 'node:assert/strict';
import {createLocalAcceptanceEnvironment,signwellApiBase,acceptanceSignwellTestMode} from '../server/checkout-mode.mjs';
import {provider,completedPdf} from '../server/signwell.mjs';
const REAL='https://www.signwell.com/api/v1',STANDIN='http://127.0.0.1:24399';
const id='00000000-0000-4000-8000-000000000001',run='a'.repeat(24);
const args={backend:'http://127.0.0.1:24321',origin:'http://127.0.0.1:8788',publishableKey:'pk-fixture',serviceKey:'sk-fixture',stripeSecret:'sk_test_fixture',webhookSecret:'whsec_fixture',runId:run,rateToken:'r'.repeat(32)};
const upgrade={bucket:'wkys-acceptance-'+run,signwellKey:'fixture-standin-key-0001'};
const seen=[];const original=globalThis.fetch;
globalThis.fetch=async(url,opts)=>{seen.push(String(url));return String(url).includes('completed_pdf')?new Response(new Uint8Array([...new TextEncoder().encode('%PDF-1.4\n'),...new Uint8Array(120)])):Response.json({id});};
const reached=async env=>{seen.length=0;await provider(env,'/documents/'+id);await completedPdf(env,id);assert.equal(seen.length,2);const bases=new Set(seen.map(u=>u.slice(0,u.indexOf('/documents/'))));assert.equal(bases.size,1,'provider and completed PDF use one base');return [...bases][0];};
try{
 // Production: a deploy env carrying the override still reaches the real API.
 const prod={SIGNWELL_WKYS_ENABLED:'true',SIGNWELL_WKYS_API_KEY:'fixture-production-key',SIGNWELL_WKYS_API_BASE:STANDIN,WKYS_ACCEPTANCE_UPGRADE:true,SIGNWELL_WKYS_TEST_MODE:'true'};
 assert.equal(signwellApiBase(prod),REAL);assert.equal(await reached(prod),REAL,'production must reach the real SignWell API');
 // The acceptance capability with the stand-in: the loopback base.
 const local=createLocalAcceptanceEnvironment({...args,upgrade:{...upgrade,signwellBase:STANDIN}});
 assert.equal(acceptanceSignwellTestMode(local),true);assert.equal(await reached(local),STANDIN+'/api/v1');
 // A copy of that env is production: real API.
 assert.equal(await reached({...local}),REAL,'a copied acceptance env must reach the real API');
 // Acceptance with upgrade but no stand-in: real API (the Mac recorded run).
 assert.equal(await reached(createLocalAcceptanceEnvironment({...args,upgrade})),REAL);
 // Test mode off (no upgrade capability): real API, and no base is carried.
 assert.equal(signwellApiBase(createLocalAcceptanceEnvironment(args)),REAL);
 // Any override that is not a loopback http origin with a port is refused at construction.
 for(const bad of ['https://www.signwell.com','https://evil.example','http://10.0.0.5:8080','http://127.0.0.1','http://127.0.0.1:24399/api/v1','http://user:pw@127.0.0.1:24399','https://127.0.0.1:24399','http://127.0.0.1.evil.example:80',''])
  assert.throws(()=>createLocalAcceptanceEnvironment({...args,upgrade:{...upgrade,signwellBase:bad}}),/Unsafe isolated upgrade/,'override accepted: '+bad);
}finally{globalThis.fetch=original;}
console.log('SignWell base: production, copied env, test mode off and non-loopback overrides reach the real API; only the local stand-in is overridable: PASS');
