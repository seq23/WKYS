import assert from 'node:assert/strict';
import {verifyStrategyAppointment} from '../server/strategy-calendar.mjs';
const env={SPRY_CALENDAR_VERIFY_ENABLED:'true',SPRY_STRATEGY_CALENDAR_ID:'strategy@example.invalid',SPRY_CALENDAR_READ_TOKEN:'fixture'};
const time='2027-01-03T15:00:00.000Z',email='buyer@example.invalid';
const event={id:'evt-fixture',status:'confirmed',start:{dateTime:time},end:{dateTime:'2027-01-03T16:00:00.000Z'},attendees:[{email,responseStatus:'accepted'}]};
const fake=items=>async()=>({ok:true,json:async()=>({items})});
assert.equal((await verifyStrategyAppointment(env,email,time,fake([event]))).event_id,event.id);
assert.equal(await verifyStrategyAppointment(env,email,time,fake([event,event])),null);
assert.equal(await verifyStrategyAppointment(env,'other@example.invalid',time,fake([event])),null);
assert.equal(await verifyStrategyAppointment(env,email,time,fake([{...event,status:'cancelled'}])),null);
assert.equal(await verifyStrategyAppointment(env,email,time,async()=>({ok:true,json:async()=>({items:[event],nextPageToken:'more'})})),null);

// Signed webhook fixture, distinct kickoff type and invalid signatures.
import {calEvent} from '../server/cal-booking.mjs';
import {createHmac,webcrypto} from 'node:crypto';
globalThis.crypto ||= webcrypto;
const calEnv={SPRY_CAL_WEBHOOK_SECRET:'fixture-secret-'.repeat(4),SPRY_CAL_STRATEGY_SLUG:'strategy',SPRY_CAL_PRESALES_SLUG:'presales',SPRY_CAL_KICKOFF_ENABLED:'true',SPRY_CAL_KICKOFF_SLUG:'kickoff'};
const raw=JSON.stringify({triggerEvent:'BOOKING_CREATED',createdAt:new Date().toISOString(),payload:{type:'kickoff',uid:'kickoff_fixture',status:'ACCEPTED',startTime:'2027-01-03T15:00:00Z',endTime:'2027-01-03T16:00:00Z',attendees:[{email}]}});
const signature=createHmac('sha256',calEnv.SPRY_CAL_WEBHOOK_SECRET).update(raw).digest('hex');
const req=(sig=signature)=>new Request('https://example.invalid',{method:'POST',body:raw,headers:{'X-Cal-Signature-256':sig}});
assert.equal((await calEvent(req(),calEnv)).p_kind,'kickoff');
assert.equal(await calEvent(req(),{...calEnv,SPRY_CAL_KICKOFF_ENABLED:'false'}),null);
await assert.rejects(()=>calEvent(req('0'.repeat(64)),calEnv));
await assert.rejects(()=>calEvent(req(),{...calEnv,SPRY_CAL_KICKOFF_SLUG:'strategy'}));
