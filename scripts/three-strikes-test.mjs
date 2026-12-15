// Three strikes (her ruling 15 Dec 2026: "why cant each call get 2 retries---like 3 strikes or you are out?"): each writer
// call gets its first write and two rewrites, each told the rules it missed. A call out of strikes whose misses are soft
// (a record count) is held for the founder with a flag, never failed; a hard miss still stops; publishing stays strict.
import assert from 'node:assert/strict';
import {writeBlueprint} from '../server/blueprint-writer.mjs';
import {FIRST_WEEKS,parseStructure,CURRENT_VERSION} from '../server/assessment-structure.mjs';
import {CARD} from '../server/card-parts.mjs';
import {validateAssessmentQuality} from '../server/assessment-qa.mjs';
import {WRITER_CALL_REWRITES,WRITER_REWRITES_MAX} from '../server/blueprint-limits.mjs';
import {multiAnswersFixture,structureFixtureV3,writerReply} from './assessment-structure-fixture.mjs';

const a=multiAnswersFixture,good=structureFixtureV3(a,{n:3}),input=JSON.stringify({answers:a});
const sys=m=>m.filter(x=>x.role==='system').map(x=>x.content).join('\n');
const four=structuredClone(good);four.sections[FIRST_WEEKS]=four.sections[FIRST_WEEKS].slice(0,4);

// 1. A count slip the rewrites never fix: three finishing calls (rewrite 1 of 2, rewrite 2 of 2), then held with a flag.
{const finish=[];const run=async m=>{if(/FINISHING PART/.test(sys(m)))finish.push(sys(m));return writerReply(four,m);};
 const out=await writeBlueprint(run,' RULES',input,{left:WRITER_REWRITES_MAX});
 assert.equal(finish.length,1+WRITER_CALL_REWRITES,'a first write and two rewrites, never a fourth');
 assert.match(finish[1],/failed structure admission: [^.]*First five weeks[^.]*\. This is rewrite 1 of 2\./,'each rewrite is told the reason');
 assert.match(finish[2],/This is rewrite 2 of 2\./);
 assert.equal(out.repairs,2);
 assert.ok(out.flags.length&&out.flags.every(f=>f.call==='finish'&&f.section===FIRST_WEEKS),'held with a flag naming the call and section');
 assert.match(out.flags[0].issue,/First five weeks/);
 // The draft is admitted with the slip held; the publication gate (no soft) still refuses it, so nothing held is published.
 const soft=[];validateAssessmentQuality(parseStructure(out.raw,a,{version:CURRENT_VERSION,soft}),a,[],502,{soft});
 assert.ok(soft.some(f=>f.section===FIRST_WEEKS),'admission carries the slip to the founder');
 assert.throws(()=>validateAssessmentQuality(parseStructure(out.raw,a,{version:CURRENT_VERSION}),a,[]),/First five weeks/,'publishing stays strict');
 // Saved steps bring their flags back on a resumed attempt, paid for once.
 const store=new Map(),steps={get:k=>store.get(k),put:async(k,v)=>{store.set(k,v);}};
 await writeBlueprint(run,' RULES',input,{left:WRITER_REWRITES_MAX},{steps});
 const again=await writeBlueprint(async()=>{throw Error('a saved step is never paid for again');},' RULES',input,{left:WRITER_REWRITES_MAX},{steps});
 assert.deepEqual(again.flags,out.flags);assert.equal(again.repairs,2);}

// 2. A rewrite that fixes it clears the strike: no flag.
{let n=0;const out=await writeBlueprint(async m=>/FINISHING PART/.test(sys(m))&&n++<2?writerReply(four,m):writerReply(good,m),' RULES',input,{left:WRITER_REWRITES_MAX});
 assert.equal(out.flags.length,0);assert.equal(out.repairs,2);}

// 3. Out of rewrites in the whole writer's pool: held at once, no rewrite spent.
{let calls=0;const out=await writeBlueprint(async m=>{if(/FINISHING PART/.test(sys(m)))calls++;return writerReply(four,m);},' RULES',input,{left:0});
 assert.equal(calls,1);assert.equal(out.repairs,0);assert.ok(out.flags.length>=1);}

// 4. A hard miss (a card kind outside the buyer's pack) still stops after three tries: never held.
{const bad=structuredClone(good);bad.sections[CARD][1].expert_kind='astrologer';let parts=0;
 await assert.rejects(writeBlueprint(async m=>{if(/failed structure admission: [^.]*expert_kind/.test(sys(m)))parts++;return writerReply(bad,m);},' RULES',input,{left:WRITER_REWRITES_MAX}),/expert_kind must be one of/);
 assert.equal(parts,WRITER_CALL_REWRITES,'a first write and exactly two rewrites, then it stops');}
console.log('THREE_STRIKES_PASS two rewrites a call, each told why; soft slips held with a flag; hard rules stop; publishing strict');
