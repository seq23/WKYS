// The SignWell live TEST may delete only the test_mode document it made in this run; never a real agreement.
import assert from 'node:assert/strict';
import {ownTestDocument,PREFIX} from './e2e/signwell-live-test.mjs';
const run='11111111-1111-4111-8111-111111111111';
const own={test_mode:true,name:PREFIX+run,metadata:{wkys_test_run:run}};
assert.equal(ownTestDocument(own,run),true);
for(const doc of [{...own,test_mode:false},{...own,name:'SPRY implementation '+run},{...own,name:PREFIX+'22222222-2222-4222-8222-222222222222'},{...own,metadata:{wkys_order:run}},{...own,metadata:{wkys_test_run:'other'}},null,undefined])
 assert.equal(ownTestDocument(doc,run),false,JSON.stringify(doc));
console.log('SignWell live TEST guard: only its own test_mode document can be deleted');
