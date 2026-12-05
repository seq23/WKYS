// The Cal.com live TEST may delete only the hidden TEST event type it made; never her own event types.
import assert from 'node:assert/strict';
import {ownTestEventType,calClient,SLUG} from './e2e/cal-live-test.mjs';
assert.equal(ownTestEventType({slug:SLUG,hidden:true,title:'TEST WKYS webhook check (auto-deleted)'}),true);
for(const et of [{slug:'15min',hidden:false,title:'15 Min Meeting'},{slug:'secret',hidden:true,title:'Secret Meeting'},{slug:SLUG,hidden:false,title:'TEST WKYS'},{slug:SLUG,hidden:true,title:'Strategy call'},null,undefined])assert.equal(ownTestEventType(et),false,JSON.stringify(et));
assert.throws(()=>calClient(''),/CAL_KEY_MISSING/);assert.throws(()=>calClient('not-a-cal-key'),/CAL_KEY_MISSING/);
console.log('Cal live TEST guard: only its own hidden wkys-test event type can be deleted; no key = named stop');
