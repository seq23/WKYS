// The direct OpenAI writer gets the model timeout (minutes), not remote()'s 25 s database default:
// a 6,000-token answer was cut off at 25 s (acceptance run 26, 4 Dec 2026: AbortError, no Blueprint).
import assert from 'node:assert/strict';
import {model} from '../server/automation.mjs';
import {MODEL_TIMEOUT_MS} from '../server/ai-providers.mjs';
const delays=[],realTimeout=globalThis.setTimeout,realFetch=globalThis.fetch;
globalThis.setTimeout=(fn,ms,...a)=>{delays.push(ms);return realTimeout(()=>{},0);};
globalThis.fetch=async url=>{assert.equal(new URL(url).hostname,'api.openai.com');return Response.json({choices:[{message:{content:'{}'},finish_reason:'stop'}],usage:{prompt_tokens:1,completion_tokens:1}});};
try{await model({SPRY_AI_KEY:'sk-fixture',SPRY_AI_MODEL:'gpt-4.1-mini'},[{role:'user',content:'x'}]).catch(()=>{});}
finally{globalThis.setTimeout=realTimeout;globalThis.fetch=realFetch;}
assert.ok(MODEL_TIMEOUT_MS>=120000);assert.ok(delays.includes(MODEL_TIMEOUT_MS),'OpenAI writer timeout was '+JSON.stringify(delays));
console.log('Legacy OpenAI writer waits the model timeout ('+MODEL_TIMEOUT_MS/1000+' s), not 25 s');
