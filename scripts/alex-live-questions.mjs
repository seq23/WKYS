// Asks the real route 13 ordinary buyer questions on the Workers AI FREE tier through the REST API (no paid lane exists; a 429 means the day's 10,000 free neurons are gone, and the run stops).
// Each question runs the route code with its own fresh counter and its own address, so the per-visitor limit never stops this script. The DEPLOYED site limits one address to 60 questions a day (15 before the raise), so a re-ask against the live site must spread over addresses (IPv4 and IPv6) or wait a day: docs/ALEX-TURN-ON.md.
// Run: AI_ACCOUNT_ID=... AI_TOKEN=... node scripts/alex-live-questions.mjs [out.json]   (the token is never printed)
import {onRequestPost} from '../functions/api/concierge.js';
import {fakeD1} from './lib/fake-d1.mjs';
import fs from 'node:fs';
const acct=process.env.AI_ACCOUNT_ID, tok=process.env.AI_TOKEN;
let calls=0;
const AI={run:async(model,input)=>{calls++;const r=await fetch(`https://api.cloudflare.com/client/v4/accounts/${acct}/ai/run/${model}`,{method:'POST',headers:{Authorization:'Bearer '+tok,'Content-Type':'application/json'},body:JSON.stringify(input)});const j=await r.json();if(!j.success)throw new Error('ai '+r.status+' '+JSON.stringify(j.errors).slice(0,150));return j.result;}};
const Q=['What do I get for $1,500?','Is it written by AI?','I run a small accounting firm. Where should I start with AI?','How long does the Blueprint take?','Is my business information kept private?','Do I need to be technical to use the Blueprint?','What if I do not like it?','How is the Blueprint different from the free tools page?','We are a 6 person dental office. Is this worth it for us?','Can you build the automations for me?','Which AI tools will you tell me to use?','What happens after I buy?','Is this just for businesses or can I use it personally?',"What's in the $10,000 plan?",'Do you build it for us?','What does the $25,000 Partnership include?','Can my Blueprint count toward the Transformation?','I run a private equity firm with 6 portfolio companies. How would pricing work?','Can you build us a custom tool?'];
const out=[];
for(let i=0;i<Q.length;i++){
 const env={SPRY_CONCIERGE_FREE_ACCOUNT_VERIFIED:'true',SPRY_CONCIERGE_BILLING_MODE:'free_only',CONCIERGE_DB:fakeD1(),AI};
 const before=calls;
 const res=await onRequestPost({request:new Request('https://example.com/api/concierge',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json','CF-Connecting-IP':'192.0.2.'+(i+1)},body:JSON.stringify({consent:true,questions:[Q[i]]})}),env,waitUntil:()=>{}});
 const j=await res.json();out.push({q:Q[i],status:res.status,model_calls:calls-before,answer:j.answer,error:j.error});
}
fs.writeFileSync(process.argv[2]||'/tmp/alexlive/out.json',JSON.stringify(out,null,1));
for(const o of out)console.log(o.status,'x'+o.model_calls,(o.answer||o.error||'').length,'|',o.q);
