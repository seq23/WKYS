// The one-page note to the person who says yes: a functional lead, a technology leader and an AI leader each get it in
// the kit, built the way the download route builds kits (scripts/kit-fixture-kits.mjs); nobody else does. No model call.
import assert from 'node:assert/strict';
import {fixtureKits,BUYER_FIXTURES} from './kit-fixture-kits.mjs';
import {BOSS_NOTE_FILE,bossNote} from '../server/boss-note.mjs';
import {typeOf} from '../assets/intake-v2.js';

const HOURS='HOURS-ESTIMATE-MARKER';
// The plan's outcome and baseline fields carry the hours estimates: mark them, and the composed note must not print them.
const marked=doc=>({...doc,sections:{...doc.sections,
 'Prioritized opportunities':doc.sections['Prioritized opportunities'].map(r=>({...r,outcome:`${HOURS} ${r.outcome}`,baseline:`${HOURS} ${r.baseline}`}))}});

// Her panel's list (D4), written out here so a change to the code's own list is caught.
const WITH_NOTE=['ai_leader','functional','technology'];
// The other two company roles already carry their note as a sponsor file; the department page promises one to all five.
const SPONSOR_FILE={champion:'ready-to-send/pitch-to-your-sponsor.md',division:'ready-to-send/executive-sponsor-memo.md'};
const seen=new Set();
for(const buyer of BUYER_FIXTURES){
 const {answers,doc,kits}=await fixtureKits(buyer,{change:marked});
 const type=typeOf(answers.v2);
 for(const {files} of kits){
  const note=files[BOSS_NOTE_FILE];
  if(SPONSOR_FILE[type]){seen.add(type);assert.ok(files[SPONSOR_FILE[type]],`${buyer}: no sponsor note in the kit`);}
  if(!WITH_NOTE.includes(type)){assert.equal(note,undefined,`${buyer} (${type}) must get no note`);continue;}
  seen.add(type);
  assert.ok(note,`${buyer}: no note in the kit`);
  assert.match(files['START-HERE.md'],/ready-to-send\//,`${buyer}: START-HERE does not point to ready-to-send`);
  assert.ok(note.includes('send it with your Blueprint PDF'),buyer);
  assert.ok(note.includes('Not legal, tax')&&note.includes('may not rely on this copy'),`${buyer}: the two cover lines are missing`);
  if(type==='functional'){
   const [memo]=doc.sections['Sponsor memo'];
   assert.ok(note.includes(memo.memo.split(/\s*¶\s*|\n+/)[0].trim()),`${buyer}: the sponsor memo is not the note`);
   assert.ok(!note.includes('¶'),`${buyer}: a paragraph mark is printed`);
  }else{
   assert.ok(!note.includes(HOURS),`${buyer}: an hours field reached the note`);
   for(const row of doc.sections['Workflow inventory'])assert.ok(note.includes(row.name),`${buyer}: ${row.workflow_id} is missing`);
   for(const row of doc.sections['Automation inventory'])assert.ok(note.includes(row.human_gate),`${buyer}: the human check of ${row.workflow_id} is missing`);
   for(const row of doc.sections['Cost assumptions'])if(row.recurring_cost)assert.ok(note.includes(`- Running cost: ${String(row.recurring_cost).replace(/^None:\s*(.)/,(m,c)=>'None. '+c.toUpperCase())}`),`${buyer}: the running cost of ${row.workflow_id} is not as the plan has it`);
  }
 }
}
assert.deepEqual([...seen].sort(),[...WITH_NOTE,...Object.keys(SPONSOR_FILE)].sort(),'all five company roles have a test buyer');

// A functional plan published without a sponsor memo, or a plan with no owned work, gets no note rather than an empty one.
const none={order:[],names:{},acceptance:{},start:'',company:'Test Co'};
const {answers:functional}=await fixtureKits('buyer-functional'),{answers:technology}=await fixtureKits('buyer-technology');
assert.equal(bossNote(functional,{},none),null,'no memo, no note');
assert.equal(bossNote(technology,{},none),null,'no owned work, no note');
// The plan writes a nil cost as "None: why"; after a label that reads as two colons.
const nil=bossNote(technology,{'Cost assumptions':[{workflow_id:'W1',setup_cost:'None: nothing one-time is bought.',recurring_cost:'USD 640 a month.'}]},
 {...none,order:['W1'],names:{W1:'First piece'},acceptance:{W1:{owner:'Sam'}},start:'W1'});
assert.ok(nil.includes('- Owner: Sam\n- One-time cost: None. Nothing one-time is bought.\n- Running cost: USD 640 a month.'),'the costs are not as the plan has them');
assert.ok(!nil.includes('The others follow'),'one piece of work has no others');
// The stored memo marks its paragraphs with ¶.
const memo=bossNote(functional,{'Sponsor memo':[{memo:'The first paragraph. ¶ The second.'}]},none);
assert.ok(memo.includes('The first paragraph.\n\nThe second.')&&memo.includes('your approval to start this plan for Test Co.'),'the memo is not laid out');
// The page promises one page: a plan of twelve pieces shows the first whole, names six more and counts the other five.
const ids=Array.from({length:12},(_,i)=>'W'+(i+1));
const long=bossNote(technology,{'Automation inventory':ids.map(id=>({workflow_id:id,human_gate:`Check of ${id}.`}))},
 {...none,order:ids,names:Object.fromEntries(ids.map(id=>[id,`Piece ${id}`])),acceptance:Object.fromEntries(ids.map(id=>[id,{owner:'Sam'}])),start:'W1'});
assert.ok(long.includes('- 7. Piece W7 (owner: Sam)')&&!long.includes('Piece W8')&&long.includes('- And 5 more.'),'a long plan is not cut to one page');
assert.ok(long.includes('Check of W1.')&&!long.includes('Check of W2.'),'only the first piece of a long plan is shown whole');
console.log('boss note: ok');
