import {need,remote,rpc} from './funnel.mjs';
import {booker} from './cal-booking.mjs';
const uid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(x);
export async function normalizeCalObservation(b,env){
 const strategy=Number(env.SPRY_CAL_STRATEGY_EVENT_ID),presales=Number(env.SPRY_CAL_PRESALES_EVENT_ID);
 need(Number.isSafeInteger(strategy)&&strategy>0&&Number.isSafeInteger(presales)&&presales>0&&strategy!==presales,503,'Cal event IDs required.');
 const kickoff=env.SPRY_CAL_KICKOFF_ENABLED==='true'?Number(env.SPRY_CAL_KICKOFF_EVENT_ID):null;
 if(kickoff!==null)need(Number.isSafeInteger(kickoff)&&kickoff>0&&kickoff!==strategy&&kickoff!==presales,503,'Kickoff event ID required.');
 const kind=b.eventTypeId===strategy?'strategy':b.eventTypeId===presales?'presales':kickoff!==null&&b.eventTypeId===kickoff?'kickoff':null;
 if(!kind||!['accepted','cancelled'].includes(b.status))return null;
 const at=Date.parse(b.updatedAt||b.createdAt),start=Date.parse(b.start),end=Date.parse(b.end);
 need(uid(b.uid)&&Number.isFinite(at)&&at<=Date.now()+300000&&Number.isFinite(start)&&Number.isFinite(end)&&end>start&&end-start<=86400000,502,'Invalid Cal booking.');
 const email=booker(b.attendees,b.guests||b.bookingFieldsResponses?.guests);need(email,502,'Invalid Cal attendee.');
 const previous=b.status==='accepted'?(b.rescheduledFromUid||null):null;
 need(previous===null||(uid(previous)&&previous!==b.uid),502,'Invalid Cal predecessor.');
 const row={p_uid:b.uid,p_previous:previous,p_kind:kind,p_email:email,p_state:b.status==='accepted'?'confirmed':'cancelled',p_at:new Date(at).toISOString(),p_start:new Date(start).toISOString(),p_end:new Date(end).toISOString()};
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('cal-readback:'+JSON.stringify(row)));
 return {...row,p_hash:Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')};
}
export async function calReconcileTick(env,call,provider=remote){
 if(env.SPRY_CAL_ENABLED!=='true'||env.SPRY_CAL_RECONCILE_ENABLED!=='true')return;
 need(/^cal_[A-Za-z0-9_-]{20,200}$/.test(env.CAL_API_KEY||''),503,'Cal API key missing.');
 const ids=[env.SPRY_CAL_STRATEGY_EVENT_ID,env.SPRY_CAL_PRESALES_EVENT_ID];
 if(env.SPRY_CAL_KICKOFF_ENABLED==='true')ids.push(env.SPRY_CAL_KICKOFF_EVENT_ID);
 need(ids.every(x=>/^[1-9][0-9]{0,14}$/.test(x||''))&&new Set(ids).size===ids.length,503,'Cal event IDs required.');
 const job=await rpc(call,'spry_cal_reconcile_claim',{});
 if(!job?.lease)return;
 const params=new URLSearchParams({eventTypeIds:ids.join(','),afterUpdatedAt:job.from,beforeUpdatedAt:job.to,limit:'50',sortUpdatedAt:'asc'});
 if(job.cursor)params.set('cursor',job.cursor);
 const page=await provider('https://api.cal.com/v2/bookings?'+params,{headers:{Authorization:'Bearer '+env.CAL_API_KEY,'cal-api-version':'2026-05-01'}});
 need(page?.status==='success'&&Array.isArray(page.data)&&page.data.length<=50&&typeof page.pagination?.hasMore==='boolean',502,'Invalid Cal page.');
 const next=page.pagination.hasMore?page.pagination.nextCursor:null;
 need(next===null&&!page.pagination.hasMore||typeof next==='string'&&next.length>0&&next.length<=4096&&next!==job.cursor,502,'Invalid Cal cursor.');
 // One booking nobody can read (502 from the check above) or the database's own rule refuses (400) is skipped and logged,
 // so it never holds back the others for good. An outage (any other failure) stops the tick: the window is read again.
 let skipped=0;
 for(const b of page.data){
  try{const row=await normalizeCalObservation(b,env);if(row)await rpc(call,'spry_record_cal_booking',row);}
  catch(e){if(!(e.status===502&&/^Invalid Cal |\(400\)\.$/.test(e.message)))throw e;skipped++;}
 }
 if(skipped)console.error('CAL_BOOKING_SKIPPED',skipped);
 need(await rpc(call,'spry_cal_reconcile_finish',{p_lease:job.lease,p_cursor:next})===true,409,'Cal reconciliation lease expired.');
}
