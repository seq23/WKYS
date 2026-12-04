// Cal.com live TEST on the owner's real Cal account, leaving her calendar as it was.
// Creates ONE hidden event type (slug wkys-test) with its own webhook, books ONE TEST booking
// for a non-person attendee, proves Cal's signed webhook reaches our real verifier through a
// temporary tunnel, reads the booking back through our real reconcile code, then cancels the
// booking, deletes the event type and confirms by API read that both are gone and that every
// event type she had before is unchanged. Prints status codes and ids only; never the key.
// Run: CAL_API_KEY=<from vault> node scripts/e2e/cal-live-test.mjs <evidence-dir>
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {calEvent} from '../../server/cal-booking.mjs';
import {calReconcileTick} from '../../server/cal-reconcile.mjs';

export const SLUG='wkys-test';
export const ATTENDEE='delivered@resend.dev'; // Resend's delivery simulator: accepts mail, no person behind it
const API='https://api.cal.com/v2';
const V={eventTypes:'2024-06-14',slots:'2024-09-04',bookings:'2024-08-13'};

export function calClient(key,fetcher=fetch){
 assert.ok(/^cal_[A-Za-z0-9_-]{20,200}$/.test(key||''),'CAL_KEY_MISSING');
 return async(path,{method='GET',version,body}={})=>{
  const r=await fetcher(API+path,{method,headers:{Authorization:'Bearer '+key,...(version?{'cal-api-version':version}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  let data=null;try{data=await r.json();}catch{}
  return {status:r.status,data};
 };
}
// Only an event type this script made may ever be deleted.
export function ownTestEventType(et){return !!et&&et.slug===SLUG&&et.hidden===true&&/^TEST /.test(et.title||'');}

async function listEventTypes(cal){const r=await cal('/event-types',{version:V.eventTypes});assert.equal(r.status,200,'CAL_LIST_EVENT_TYPES_'+r.status);return r.data.data.map(e=>({id:e.id,slug:e.slug,hidden:e.hidden,title:e.title,length:e.lengthInMinutes}));}

function tunnel(port){return new Promise((ok,bad)=>{
 const p=spawn('cloudflared',['tunnel','--no-autoupdate','--url','http://127.0.0.1:'+port],{stdio:['ignore','ignore','pipe']});
 const t=setTimeout(()=>bad(new Error('TUNNEL_TIMEOUT')),45000);
 p.stderr.on('data',d=>{const m=/https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(String(d));if(m){clearTimeout(t);ok({url:m[0],stop:()=>p.kill('SIGTERM')});}});
 p.on('exit',c=>{clearTimeout(t);bad(new Error('TUNNEL_EXIT_'+c));});
});}

async function main(){
 const dir=process.argv[2];assert.ok(dir,'evidence dir required');
 const cal=calClient(process.env.CAL_API_KEY);
 const receipt={startedAt:new Date().toISOString(),created:[],deleted:[],steps:[]};
 const step=(name,extra={})=>{receipt.steps.push({name,...extra});console.log('PASS '+name);};
 const secret=randomBytes(32).toString('hex');const arrived=[];
 const env={SPRY_CAL_WEBHOOK_SECRET:secret,SPRY_CAL_STRATEGY_SLUG:SLUG,SPRY_CAL_PRESALES_SLUG:'wkys-test-unused'};
 // Our real verifier behind a local receiver: every Cal delivery is run through calEvent().
 const server=createServer(async(req,res)=>{const chunks=[];for await(const c of req)chunks.push(c);const raw=Buffer.concat(chunks);
  const request=new Request('http://local/api/scheduling',{method:'POST',headers:Object.fromEntries(Object.entries(req.headers).filter(([,v])=>typeof v==='string')),body:raw});
  let status=200,event=null;try{event=await calEvent(request,env);}catch(e){status=e?.status||500;}
  let trigger=null;try{trigger=JSON.parse(raw).triggerEvent;}catch{}
  arrived.push({trigger,status,event,raw,sig:req.headers['x-cal-signature-256']||''});res.writeHead(status).end();});
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 let tun=null,eventTypeId=null,bookingUid=null,before=null,failure=null;
 try{
  before=await listEventTypes(cal);
  receipt.before=before.map(e=>({id:e.id,slug:e.slug}));
  const stale=before.find(e=>e.slug===SLUG);
  assert.ok(!stale,'CAL_WKYS_TEST_ALREADY_EXISTS (id '+stale?.id+'): an earlier run did not clean up; nothing created');
  tun=await tunnel(server.address().port);
  // Wait until the quick tunnel answers before handing its address to Cal.
  for(let i=0;i<30;i++){try{const r=await fetch(tun.url+'/ping',{method:'POST',body:'{}'});if(r.status===401)break;}catch{}await delay(2000);}
  const made=await cal('/event-types',{method:'POST',version:V.eventTypes,body:{title:'TEST WKYS webhook check (auto-deleted)',slug:SLUG,lengthInMinutes:15,hidden:true,description:'Automated TEST. Deleted by the test within minutes.'}});
  assert.equal(made.status,201,'CAL_CREATE_EVENT_TYPE_'+made.status);eventTypeId=made.data.data.id;
  receipt.created.push({kind:'event_type',id:eventTypeId,slug:SLUG,hidden:made.data.data.hidden});
  assert.equal(made.data.data.hidden,true,'event type not hidden');
  step('hidden event type created',{id:eventTypeId});
  const hook=await cal('/event-types/'+eventTypeId+'/webhooks',{method:'POST',body:{active:true,subscriberUrl:tun.url+'/api/scheduling',triggers:['BOOKING_CREATED','BOOKING_CANCELLED'],secret}});
  assert.ok([200,201].includes(hook.status),'CAL_CREATE_WEBHOOK_'+hook.status);
  receipt.created.push({kind:'event_type_webhook',id:hook.data?.data?.id,eventTypeId});
  step('event-type webhook created (deleted with the event type)');
  const from=new Date(Date.now()+2*86400000),to=new Date(Date.now()+16*86400000);
  const slots=await cal('/slots?'+new URLSearchParams({eventTypeId:String(eventTypeId),start:from.toISOString(),end:to.toISOString(),timeZone:'America/Chicago'}),{version:V.slots});
  assert.equal(slots.status,200,'CAL_SLOTS_'+slots.status);
  const first=Object.values(slots.data.data||{}).flat()[0];assert.ok(first,'CAL_NO_SLOTS in the next 2 weeks');
  const start=first.start||first.time;
  const booked=await cal('/bookings',{method:'POST',version:V.bookings,body:{start,eventTypeId,attendee:{name:'TEST WKYS attendee',email:ATTENDEE,timeZone:'America/Chicago'},metadata:{wkys_test:'true'}}});
  assert.equal(booked.status,201,'CAL_BOOK_'+booked.status+' '+String(booked.data?.error?.message||booked.data?.message||'').replace(/[^A-Za-z0-9 .,:_-]/g,'').slice(0,200));bookingUid=booked.data.data.uid;
  receipt.created.push({kind:'booking',uid:bookingUid,start,attendee:ATTENDEE});
  step('TEST booking created',{uid:bookingUid,start});
  const waitFor=async trig=>{for(let i=0;i<45;i++){const a=arrived.find(x=>x.trigger===trig);if(a)return a;await delay(2000);}throw new Error('CAL_WEBHOOK_NOT_RECEIVED_'+trig);};
  const created=await waitFor('BOOKING_CREATED');
  assert.equal(created.status,200,'our verifier refused the real Cal delivery: '+created.status);
  assert.equal(created.event?.p_uid,bookingUid);assert.equal(created.event?.p_email,ATTENDEE);assert.equal(created.event?.p_state,'confirmed');assert.equal(created.event?.p_kind,'strategy');
  step('real Cal BOOKING_CREATED webhook: signature verified by calEvent(), booking uid and attendee match',{sha256:createHash('sha256').update(created.raw).digest('hex')});
  // The same bytes with one changed character, and the right bytes with a wrong signature, are refused.
  const replay=async(raw,sig)=>calEvent(new Request('http://local/',{method:'POST',headers:{'X-Cal-Signature-256':sig},body:raw}),env).then(()=>200,e=>e?.status||500);
  const tampered=Buffer.from(created.raw);tampered[tampered.indexOf('"')+1]^=1;
  assert.equal(await replay(tampered,created.sig),401);assert.equal(await replay(created.raw,'0'.repeat(64)),401);assert.equal(await replay(created.raw,created.sig),200);
  step('tampered body and wrong signature refused (401); the genuine delivery verifies');
  // Our real reconcile reader, with CAL_API_KEY = this account's key, reads the booking back.
  const recorded=[];let claimed=false;const call=async(path,method,body)=>{const name=path.split('/').pop();
   if(name==='spry_cal_reconcile_claim'){if(claimed)return {};claimed=true;return {lease:'test-lease',from:new Date(Date.now()-3600000).toISOString(),to:new Date(Date.now()+60000).toISOString(),cursor:null};}
   if(name==='spry_record_cal_booking'){recorded.push(body);return true;}if(name==='spry_cal_reconcile_finish')return true;throw new Error('unexpected rpc '+name);};
  const ids=env=>({SPRY_CAL_ENABLED:'true',SPRY_CAL_RECONCILE_ENABLED:'true',CAL_API_KEY:process.env.CAL_API_KEY,SPRY_CAL_STRATEGY_EVENT_ID:String(eventTypeId),SPRY_CAL_PRESALES_EVENT_ID:String(eventTypeId+1)});
  let rec=null;for(let i=0;i<10&&!rec;i++){recorded.length=0;claimed=false;await calReconcileTick(ids(),call);rec=recorded.find(r=>r.p_uid===bookingUid);if(!rec)await delay(3000);}
  assert.ok(rec,'CAL_RECONCILE_DID_NOT_READ_BOOKING');assert.equal(rec.p_state,'confirmed');assert.equal(rec.p_email,ATTENDEE);
  assert.ok(recorded.every(r=>r.p_email===ATTENDEE),'reconcile read a booking that is not the TEST one');
  step('calReconcileTick() with this account key read the TEST booking back (confirmed)');
  const cancel=await cal('/bookings/'+bookingUid+'/cancel',{method:'POST',version:V.bookings,body:{cancellationReason:'Automated TEST cleanup'}});
  assert.ok([200,201].includes(cancel.status),'CAL_CANCEL_'+cancel.status);
  receipt.deleted.push({kind:'booking',uid:bookingUid,how:'cancelled'});
  const cancelled=await waitFor('BOOKING_CANCELLED');
  assert.equal(cancelled.status,200);assert.equal(cancelled.event?.p_state,'cancelled');assert.equal(cancelled.event?.p_uid,bookingUid);
  step('TEST booking cancelled; real BOOKING_CANCELLED webhook verified');
 }catch(e){failure=e;}finally{
  // Cleanup touches only what this run made: the booking uid above and the event type id above.
  if(bookingUid&&!receipt.deleted.some(d=>d.uid===bookingUid)){const c=await cal('/bookings/'+bookingUid+'/cancel',{method:'POST',version:V.bookings,body:{cancellationReason:'Automated TEST cleanup'}}).catch(()=>({status:0}));if([200,201].includes(c.status))receipt.deleted.push({kind:'booking',uid:bookingUid,how:'cancelled'});else receipt.cleanupFailed=(receipt.cleanupFailed||[]).concat('booking '+bookingUid+' cancel '+c.status);}
  if(eventTypeId){const cur=await cal('/event-types/'+eventTypeId,{version:V.eventTypes}).catch(()=>null);
   if(ownTestEventType(cur?.data?.data)){const d=await cal('/event-types/'+eventTypeId,{method:'DELETE',version:V.eventTypes}).catch(()=>({status:0}));if(d.status===200)receipt.deleted.push({kind:'event_type',id:eventTypeId,with:'its webhook'});else receipt.cleanupFailed=(receipt.cleanupFailed||[]).concat('event type '+eventTypeId+' delete '+d.status);}
   else receipt.cleanupFailed=(receipt.cleanupFailed||[]).concat('event type '+eventTypeId+' not recognised as ours; left alone');}
  tun?.stop();server.close();server.closeAllConnections();
 }
 if(!before)throw failure;
 // Proof by API read (also after a failure): the booking is cancelled, the event type is gone, and her event types are exactly as before.
 const after=await listEventTypes(cal);
 assert.deepEqual(after.map(e=>e.id).sort(),before.map(e=>e.id).sort(),'event types differ from before');
 for(const b of before){const a=after.find(x=>x.id===b.id);assert.deepEqual(a,b,'her event type '+b.slug+' changed');}
 if(eventTypeId)assert.equal((await cal('/event-types/'+eventTypeId,{version:V.eventTypes})).status,404,'wkys-test still readable');
 if(bookingUid){const bk=await cal('/bookings/'+bookingUid,{version:V.bookings});assert.equal(bk.status,200);assert.equal(bk.data.data.status,'cancelled','TEST booking not cancelled');}
 assert.ok(!receipt.cleanupFailed,'cleanup failed: '+receipt.cleanupFailed);
 if(failure)throw failure;
 receipt.after={eventTypes:after.map(e=>({id:e.id,slug:e.slug})),wkysTest:404,booking:'cancelled'};
 step('API read: wkys-test 404, TEST booking cancelled, her '+before.length+' event types unchanged ('+before.map(e=>e.slug).join(', ')+')');
 receipt.finishedAt=new Date().toISOString();receipt.state='passed';
 writeFileSync(resolve(dir,'cal-live-'+Date.now()+'.json'),JSON.stringify(receipt,null,1),{mode:0o600});
}
if(import.meta.url==='file://'+process.argv[1])main().catch(e=>{console.error('FAILED '+String(e?.message||e).split('\n')[0].replace(/cal_[A-Za-z0-9_-]+/g,'cal_***').slice(0,240));process.exitCode=1;});
