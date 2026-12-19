// Code-computable text (root fix 19 Dec 2026): rank labels and the roadmap order are written by code from the workflow
// list, so a draft is never refused for a mistyped rank or a shuffled roadmap. A set that does not match is left alone.
import assert from 'node:assert/strict';
import {applyOrder,applyFills} from '../server/decided-fills.mjs';
const inv=n=>Array.from({length:n},(_,i)=>({workflow_id:'W'+(i+1)}));
{const x={'Workflow inventory':inv(2),'Prioritized opportunities':[{workflow_id:'W2',priority:'Rank 1 of 3. Second'},{workflow_id:'W1',priority:'First, biggest impact'}],
 'Workflows we ranked but did not plan in detail':[{rank:'rank three'}],'Suggested next workflows':[{rank:'x'}],
 '30/60/90 roadmap':[{window:'60',workflow_id:'W1'},{window:'30',workflow_id:'W2'},{window:'30',workflow_id:'W1'},{window:'90',workflow_id:'W2'},{window:'60',workflow_id:'W2'},{window:'90',workflow_id:'W1'}]};
 applyOrder(x);
 assert.deepEqual(x['Prioritized opportunities'].map(r=>r.priority),['Rank 1 of 3. First, biggest impact','Rank 2 of 3. Second']);
 assert.equal(x['Workflows we ranked but did not plan in detail'][0].rank,'Rank 3 of 3');
 assert.equal(x['Suggested next workflows'][0].rank,'Suggested from your answers, rank 3');
 assert.deepEqual(x['30/60/90 roadmap'].map(r=>r.window+r.workflow_id),['30W1','30W2','60W1','60W2','90W1','90W2']);}
// A roadmap missing a record is not reordered or padded: the structure check still names it.
{const road=[{window:'60',workflow_id:'W1'},{window:'30',workflow_id:'W1'}];const x={'Workflow inventory':inv(2),'30/60/90 roadmap':road};
 applyOrder(x);assert.deepEqual(road.map(r=>r.window),['60','30']);}
// Applying twice changes nothing.
{const x={'Workflow inventory':inv(1),'Prioritized opportunities':[{workflow_id:'W1',priority:'Rank 9 of 9 top'}]};applyOrder(x);const once=JSON.stringify(x);applyOrder(x);assert.equal(JSON.stringify(x),once);assert.equal(x['Prioritized opportunities'][0].priority,'Rank 1 of 1 top');}
// applyFills (run on every merged and repaired draft) writes them too, with or without decisions.
{const x={'Workflow inventory':inv(1),'Prioritized opportunities':[{workflow_id:'W1',priority:'Rank 2 of 1 top'}]};applyFills(x,null);assert.equal(x['Prioritized opportunities'][0].priority,'Rank 1 of 1 top');}
console.log('Code order: ranks and roadmap order written by code; mismatched sets left for the structure check.');
