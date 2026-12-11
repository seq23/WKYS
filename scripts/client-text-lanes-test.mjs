// private-data-routes: client text never reaches a model route that may train on it (server/client-text-lanes.mjs).
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {assertClientTextRoute,keyFingerprint,DATA_USE,REFUSED,PAID_GEMINI_FINGERPRINT} from '../server/client-text-lanes.mjs';

const root=new URL('..',import.meta.url).pathname;
const refused=e=>e?.status===503&&e?.code===REFUSED;
const PAID='AIza'+'p'.repeat(35),FREE='AIza'+'f'.repeat(35);
const env={[PAID_GEMINI_FINGERPRINT]:await keyFingerprint(PAID)};

// 1. Non-training provider APIs pass; an unknown or missing provider counts as training and is refused.
for(const provider of ['anthropic','openai','cloudflare'])assert.equal(await assertClientTextRoute({provider,key:'k'.repeat(20)},env),true,provider);
for(const route of [{provider:'openrouter',key:'k'.repeat(20)},{provider:'gemini_free',key:PAID},{provider:'toString',key:PAID},{key:PAID},null,undefined,'gemini'])
 await assert.rejects(assertClientTextRoute(route,env),refused,JSON.stringify(route));
assert.deepEqual(Object.keys(DATA_USE).sort(),['anthropic','cloudflare','gemini','openai']);

// 2. Gemini only on WKYS's billed key: the fingerprint must be recorded and match; anything else is refused.
assert.equal(await assertClientTextRoute({provider:'gemini',key:PAID},env),true);
assert.equal(await assertClientTextRoute({provider:'gemini',key:' '+PAID+' '},{[PAID_GEMINI_FINGERPRINT]:env[PAID_GEMINI_FINGERPRINT].toUpperCase()}),true,'case and spacing do not matter');
for(const [route,e] of [
 [{provider:'gemini',key:FREE},env],                                   // a free-tier pool key
 [{provider:'gemini',key:PAID},{}],                                    // no fingerprint recorded
 [{provider:'gemini',key:PAID},undefined],                             // no env at all
 [{provider:'gemini',key:PAID},{[PAID_GEMINI_FINGERPRINT]:'not-hex'}], // a malformed fingerprint
 [{provider:'gemini',key:''},{[PAID_GEMINI_FINGERPRINT]:await keyFingerprint('')}], // an empty key, even if its hash is recorded
 [{provider:'gemini'},env],                                            // no key
])await assert.rejects(assertClientTextRoute(route,e),refused,JSON.stringify([route.key?.slice(-4),e]));

// 3. The activation's fingerprint (Node createHash) is the runtime's (Web Crypto) for the same key.
assert.equal(createHash('sha256').update(PAID).digest('hex'),await keyFingerprint(PAID));

// 4. Source: every server file that sends to a model provider passes the door first.
const files=dir=>readdirSync(join(root,dir)).flatMap(n=>{const p=join(dir,n);return statSync(join(root,p)).isDirectory()?files(p):/\.m?js$/.test(n)?[p]:[];});
const src=p=>readFileSync(join(root,p),'utf8');
const PROVIDER_HOST=/api\.anthropic\.com|generativelanguage\.googleapis\.com|api\.openai\.com|\/ai\/run\/|openrouter\.ai/;
const NOT_CLIENT_TEXT={
 'server/ai-providers.mjs':'builds request objects only; every caller of modelRequest is checked below',
 'server/health.mjs':'one GET of the writer model record (no body, no prompt, no client text); the route itself passes the door in blueprintWriterReady first',
 'functions/api/concierge.js':'public site visitors\' questions on the Workers AI binding, not client text; private questions are refused before the model',
};
const senders=[...files('server'),...files('functions')].filter(p=>PROVIDER_HOST.test(src(p))||/\benv\.AI\.run\(/.test(src(p)));
assert.ok(senders.length>=4,'the scan found the provider callers');
for(const p of senders){
 if(Object.hasOwn(NOT_CLIENT_TEXT,p))continue;
 assert.match(src(p),/await assertClientTextRoute\(/,p+' sends to a model provider without the client-text door');
}
const builders=[...files('server'),...files('functions')].filter(p=>p!=='server/ai-providers.mjs'&&/\bmodelRequest\(/.test(src(p)));
assert.deepEqual(builders,['server/assessment-metering.mjs']);
const metering=src('server/assessment-metering.mjs');
assert.ok(metering.indexOf('await assertClientTextRoute(selected,env)')>-1&&metering.indexOf('await assertClientTextRoute(selected,env)')<metering.indexOf('modelRequest(selected,messages)'),'the door runs before the Blueprint request is built');
const coach=src('server/intake-coach.mjs');
assert.ok(coach.indexOf('await assertClientTextRoute(route,env)')>-1&&coach.indexOf('await assertClientTextRoute(route,env)')<coach.indexOf('await callCoachProvider(route,'),'the door runs before the coach call');
for(const p of Object.keys(NOT_CLIENT_TEXT))assert.ok(senders.includes(p)||builders.includes(p)||p==='server/ai-providers.mjs',p+' is still a provider caller');

// 5. No client-text code reads the model plan's free lanes (search-loop's free reader runs only free, training-permitting lanes).
for(const p of [...files('server'),...files('functions')])assert.doesNotMatch(src(p),/search-loop|free-reader|freeRead\(/,p);

// 6. The activation records the billed Gemini key's fingerprint from the checker's own vault key.
const act=src('scripts/activation/shared-wkys.mjs');
assert.match(act,/const paidGemini=createHash\('sha256'\)\.update\(key\(CHECKER\.vault\)\.trim\(\)\)\.digest\('hex'\)/);
assert.match(act,/SPRY_GEMINI_PAID_KEY_SHA256:paidGemini/);
assert.match(act,/CHECKER=\{provider:'gemini',[^}]*vault:'GEMINI_WKYS_API_KEY'\}/,'the checker key is WKYS\'s own Gemini key');

console.log('Client text lanes: non-training providers only, Gemini only on the billed WKYS key, every sender passes the door first');
