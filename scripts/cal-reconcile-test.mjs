import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {normalizeCalObservation,calReconcileTick} from '../server/cal-reconcile.mjs';
import {HttpError} from '../server/funnel.mjs';
globalThis.crypto ||= webcrypto;
const env={SPRY_CAL_ENABLED:'true',SPRY_CAL_RECONCILE_ENABLED:'true',CAL_API_KEY:'cal_'+'x'.repeat(32),SPRY_CAL_STRATEGY_EVENT_ID:'1',SPRY_CAL_PRESALES_EVENT_ID:'2'};
const b={uid:'private_booking',eventTypeId:1,status:'accepted',updatedAt:'2026-01-01T00:00:00Z',start:'2026-01-02T00:00:00Z',end:'2026-01-02T01:00:00Z',attendees:[{email:'buyer@example.com'}]};
assert.equal((await normalizeCalObservation(b,env)).p_kind,'strategy');
assert.equal(await normalizeCalObservation({...b,eventTypeId:3},env),null);
assert.equal((await normalizeCalObservation({...b,status:'cancelled'},env)).p_state,'cancelled');
assert.equal((await normalizeCalObservation(b,env)).p_hash,(await normalizeCalObservation(b,env)).p_hash);
await assert.rejects(()=>normalizeCalObservation({...b,attendees:[]},env));
const calls=[];const call=async(path,method,data)=>{calls.push(path);if(path.endsWith('claim'))return {lease:'lease',from:'2026-01-01T00:00:00Z',to:'2026-01-03T00:00:00Z'};return true;};
await calReconcileTick(env,call,async(url,opts)=>{assert.equal(new URL(url).origin,'https://api.cal.com');assert.equal(opts.headers['cal-api-version'],'2026-05-01');return {status:'success',data:[b],pagination:{hasMore:false}};});
assert.ok(calls.at(-1).endsWith('finish'));
calls.length=0;await assert.rejects(()=>calReconcileTick(env,call,async()=>{throw Error('outage');}));assert.equal(calls.length,1);

assert.equal((await normalizeCalObservation({...b,uid:"new_booking",rescheduledFromUid:b.uid},env)).p_previous,b.uid);
await assert.rejects(()=>normalizeCalObservation({...b,rescheduledFromUid:b.uid},env));
assert.equal((await normalizeCalObservation({...b,status:"cancelled",rescheduledFromUid:"old_booking"},env)).p_previous,null);

const kickoffEnv={...env,SPRY_CAL_KICKOFF_ENABLED:'true',SPRY_CAL_KICKOFF_EVENT_ID:'3'};
assert.equal((await normalizeCalObservation({...b,eventTypeId:3},kickoffEnv)).p_kind,'kickoff');
await assert.rejects(()=>normalizeCalObservation(b,{...kickoffEnv,SPRY_CAL_KICKOFF_EVENT_ID:'1'}));
await calReconcileTick(kickoffEnv,call,async(url)=>{assert.equal(new URL(url).searchParams.get('eventTypeIds'),'1,2,3');return {status:'success',data:[{...b,eventTypeId:3}],pagination:{hasMore:false}};});

// A guest on the call: Cal lists guest and booker as attendees and names the guest; the booker is recorded.
const guested={...b,attendees:[{email:'Colleague@example.invalid'},{email:'buyer@example.com'}],guests:['colleague@example.invalid']};
assert.equal((await normalizeCalObservation(guested,env)).p_email,'buyer@example.com');
assert.equal((await normalizeCalObservation({...guested,guests:undefined,bookingFieldsResponses:{guests:guested.guests}},env)).p_email,'buyer@example.com');
await assert.rejects(()=>normalizeCalObservation({...guested,guests:undefined},env));
// One unreadable booking and one the database refuses never hold back the next one; an outage does stop the tick.
const page=data=>async()=>({status:'success',data,pagination:{hasMore:false}});
const recorded=[],refusing=status=>async(path,method,data)=>{calls.push(path);if(path.endsWith('claim'))return {lease:'lease',from:'2026-01-01T00:00:00Z',to:'2026-01-03T00:00:00Z'};if(path.endsWith('spry_record_cal_booking')){if(data.p_uid==='refused')throw new HttpError(502,'Provider request failed ('+status+').');recorded.push(data.p_uid);}return true;};
const three=page([{...b,uid:'two_bookers',attendees:[{email:'a@example.invalid'},{email:'b@example.invalid'}]},{...b,uid:'refused'},{...b,uid:'good'}]);
calls.length=0;await calReconcileTick(env,refusing(400),three);assert.deepEqual(recorded,['good']);assert.ok(calls.at(-1).endsWith('finish'));
for(const status of [500,503]){recorded.length=0;calls.length=0;await assert.rejects(()=>calReconcileTick(env,refusing(status),three));assert.deepEqual(recorded,[]);assert.ok(!calls.some(x=>x.endsWith('finish')));}
