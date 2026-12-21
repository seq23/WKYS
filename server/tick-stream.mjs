// The scheduler (scheduler/worker.mjs) reaches the tick through the public hostname, so the request passes Cloudflare's
// proxy, which cuts a request that sends no byte for about 100 s (HTTP 524). On 19 Dec 2026 that killed her live
// Blueprint writer call: the scheduler run died at 125 s (Workers analytics: scriptThrewException, the only run over
// 30 s in three days), the Pages request went with it, no WRITER_RESUME was saved and the job failed when its lease
// expired 30 minutes later. So the tick answers at once and sends a space every 15 s while it works; JSON allows
// leading whitespace, so the scheduler's r.json() reads the same receipt. A thrown error becomes a failed receipt,
// which the scheduler still reports as SCHEDULER_JOB_FAILED.
export const HEARTBEAT_MS=15000;
export function heartbeat(run,{every=HEARTBEAT_MS,log=console.error}={}){
 const enc=new TextEncoder(),{readable,writable}=new TransformStream(),w=writable.getWriter();
 const send=s=>w.write(enc.encode(s)).catch(()=>{});
 void (async()=>{
  void send(' ');const timer=setInterval(()=>void send(' '),every);let out;
  try{const r=await run();const text=await r.text();out=r.ok?text:JSON.stringify({processed:false,state:'failed',error:'Tick replied '+r.status+'.'});}
  catch(e){log('WKYS_TICK_FAILED',String(e?.code||e?.message||'').slice(0,80));out=JSON.stringify({processed:false,state:'failed',error:String(e?.message||'Tick failed.').slice(0,200)});}
  finally{clearInterval(timer);}
  await send(out);await w.close().catch(()=>{});
 })();
 return new Response(readable,{status:200,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
}
// The founder's long calls (two quality reviews, or a rewrite, 85 s and up each) pass the same proxy and met the same cut on
// 21 Dec 2026: the page read the cut as "Assessment service unavailable." while the review ran on or died with the request.
// Same cure, but the page has to see a refusal as a refusal: the status line is already sent, so a refusal carries its status
// in the body as stream_status, and funnelRequest (assets/funnel-client.js) throws it like any other refused call.
export const FOUNDER_LONG_CALLS=Object.freeze(['admin/blueprints/qa','admin/blueprints/regenerate','admin/blueprints/client-revision']);
export function longReply(run,{every=HEARTBEAT_MS,refusal}={}){
 return heartbeat(async()=>{try{return Response.json(await run());}catch(e){const r=refusal(e);return Response.json({error:r.error,stream_status:r.status});}},{every});
}
// A $0 proof that a long tick survives the proxy: hold N seconds (at most 300) with no model call and no data touched.
// plain=1 holds without the heartbeat, to show the cut it prevents. Token-gated like the tick itself.
export const probeHold=(seconds)=>new Promise(r=>setTimeout(r,Math.min(300,Math.max(1,Number(seconds)||1))*1000));
