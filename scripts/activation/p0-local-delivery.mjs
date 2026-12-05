// Test-only transport, never bundled into the Pages functions. Local sink, not Resend proof.
import assert from 'node:assert/strict';
import {createHmac,createHash,randomUUID} from 'node:crypto';
import {executeLanes} from '../../scheduler/worker.mjs';
export const sha256=b=>createHash('sha256').update(b).digest('hex');
export function localMailTransport({mailpit,buyer,from,key,fetcher}){
 const u=new URL(mailpit);assert.equal(u.protocol,'http:');assert.equal(u.hostname,'127.0.0.1');assert.equal(u.origin,mailpit);assert.ok(u.port&&!u.username&&!u.password);
 assert.match(buyer,/^buyer-[a-f0-9]{24}@example\.invalid$/);assert.equal(from,'acceptance@wekeepyouspry.com');assert.ok(key.startsWith('local-only-'));
 const sent=new Map();let calls=0;
 return {sent,get calls(){return calls;},async send(url,options){assert.equal(String(url),'https://api.resend.com/emails');assert.equal(options.method,'POST');const h=new Headers(options.headers);assert.equal(h.get('authorization'),'Bearer '+key);const id=h.get('idempotency-key');assert.match(id||'',/^[a-f0-9-]{36}$/);const payload=JSON.parse(options.body);assert.deepEqual(Object.keys(payload).sort(),['from','subject','text','to']);assert.equal(payload.from,from);assert.deepEqual(payload.to,[buyer]);assert.ok(typeof payload.subject==='string'&&payload.subject.length>0&&payload.subject.length<=200&&typeof payload.text==='string'&&payload.text.length<=10000);assert.ok(payload.text.includes('https://wekeepyouspry.com/client'));calls++;const digest=sha256(options.body);if(sent.has(id)){const prior=sent.get(id);assert.equal(prior.digest,digest);return Response.json({id:prior.messageId});}assert.equal(sent.size,0,'Only one ready notice allowed');const r=await fetcher(mailpit+'/api/v1/send',{method:'POST',headers:{'Content-Type':'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000),body:JSON.stringify({From:{Email:from},To:[{Email:buyer}],Subject:payload.subject,Text:payload.text})});assert.equal(r.status,200,'Mailpit Send API failed');const body=await r.json();const messageId=body.ID;assert.match(messageId||'',/^[A-Za-z0-9_-]+$/);sent.set(id,{messageId,digest,subject:payload.subject,text:payload.text});return Response.json({id:messageId});}};
}
export function signedEmailEvent({secret,messageId,buyer,from,eventId='msg_'+randomUUID(),type='email.delivered'}){
 const ts=String(Math.floor(Date.now()/1000));const raw=JSON.stringify({type,data:{email_id:messageId,from,to:[buyer]}});const sig=createHmac('sha256',Buffer.from(secret.slice(6),'base64')).update(eventId+'.'+ts+'.'+raw).digest('base64');return {raw,headers:{'svix-id':eventId,'svix-timestamp':ts,'svix-signature':'v1,'+sig},eventId};
}
export function signedBookingEvent({secret,buyer,slug,uid,previous=null,type='BOOKING_CREATED',at,start}){
 const raw=JSON.stringify({triggerEvent:type,createdAt:new Date(at).toISOString(),payload:{uid,type:slug,status:type==='BOOKING_CANCELLED'?'CANCELLED':'ACCEPTED',startTime:new Date(start).toISOString(),endTime:new Date(start+45*60000).toISOString(),attendees:[{email:buyer}],...(previous?{rescheduleUid:previous}:{})}});return {raw,headers:{'X-Cal-Signature-256':createHmac('sha256',secret).update(raw).digest('hex')}};
}
// Run the exact scheduler lane logic with a test-only transport. The hardcoded
// origin is used only for its allowlist check; no network request reaches it.
export async function localSchedulerTick({origin,token,fetcher}){
 assert.equal(origin,'http://127.0.0.1:8788');assert.ok(token.length>=32);
 return executeLanes({SPRY_AUTOMATION_ORIGIN:'https://wekeepyouspry.com',SPRY_AUTOMATION_TOKEN:token},(url,options)=>{const u=new URL(url);assert.equal(u.origin,'https://wekeepyouspry.com');assert.ok(['/api/funnel/automation/tick','/api/funnel/automation/notifications'].includes(u.pathname));assert.equal(options.method,'POST');return fetcher(origin+u.pathname+u.search,options);});
}
