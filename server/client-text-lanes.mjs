// The one door for client text (intake answers, coaching messages, Blueprint inputs and the tool names
// taken from them). private-data-routes: client text goes only to a model route that does not train on it;
// the route is judged by the provider's recorded data use, an unknown provider counts as training, and the
// door throws before any request is built. Every server call that sends client text awaits this first
// (scripts/client-text-lanes-test.mjs reads the source to hold that).
//
// Recorded data use, from each provider's own API terms (read Dec 2026):
//   anthropic   Anthropic API, commercial terms: inputs and outputs are not used to train models.
//   openai      OpenAI API: API data is not used to train models unless the account opts in.
//   cloudflare  Workers AI: Cloudflare does not use customer content to train models.
//   gemini      Gemini API: the free tier ("unpaid services") may be used to improve Google's products;
//               only a key on a billed project ("paid services") is not. The one billed key is WKYS's own,
//               vault GEMINI_WKYS_API_KEY; the activation (scripts/activation/shared-wkys.mjs) writes its
//               SHA-256 to the Pages secret SPRY_GEMINI_PAID_KEY_SHA256. Any Gemini key that does not match
//               it is refused, which keeps out the free-tier pool keys (GEMINI_API_KEY and the rest of the
//               model plan's geminiKeyPool).
import {HttpError} from './funnel.mjs';

export const DATA_USE=Object.freeze({anthropic:'no_training',openai:'no_training',cloudflare:'no_training',gemini:'billed_key_only'});
export const PAID_GEMINI_FINGERPRINT='SPRY_GEMINI_PAID_KEY_SHA256';
export const REFUSED='CLIENT_TEXT_ROUTE_REFUSED';

export async function keyFingerprint(key){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
 return [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

function refuse(){const e=new HttpError(503,'Private AI processing is unavailable right now.');e.code=REFUSED;return e;}

/** Resolves when `route` may carry client text; throws a 503 HttpError (code CLIENT_TEXT_ROUTE_REFUSED) otherwise. */
export async function assertClientTextRoute(route,env){
 const provider=route&&typeof route==='object'?route.provider:undefined;
 const use=typeof provider==='string'&&Object.hasOwn(DATA_USE,provider)?DATA_USE[provider]:'training';
 if(use==='no_training')return true;
 if(use==='billed_key_only'){
  const want=env&&typeof env[PAID_GEMINI_FINGERPRINT]==='string'?env[PAID_GEMINI_FINGERPRINT].trim().toLowerCase():'';
  const key=typeof route.key==='string'?route.key.trim():'';
  let got='';
  if(/^[0-9a-f]{64}$/.test(want)&&key){try{got=await keyFingerprint(key);}catch{got='';}}
  if(got&&got===want)return true;
 }
 throw refuse();
}
