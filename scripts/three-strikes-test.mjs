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
// 5. A reply cut off at its output cap (paid TEST 19 Dec 2026: a part used 81,744 of 96,000 tokens; the cap cannot grow
// inside the 850 s run) costs one strike and is asked again, told it was cut off; past its strikes it still stops.
{const {HttpError}=await import('../server/funnel.mjs');const cut=()=>new HttpError(502,'Claude reply incomplete or truncated.','MODEL_CUT_OFF');
 let n=0;const told=[];
 const out=await writeBlueprint(async(m,p)=>{if(/WORKFLOW PART/.test(sys(m))){if(n++===0)throw cut();if(/cut off before it finished/.test(sys(m)))told.push(p);}return writerReply(good,m);},' RULES',input,{left:WRITER_REWRITES_MAX});
 assert.equal(told.length,1,'the cut-off part is asked once more, told why');assert.equal(told[0],'repair','as a metered rewrite');assert.equal(out.repairs,1,'one strike spent');
 const tries={};await assert.rejects(writeBlueprint(async m=>{const id=/for only ([^ ]+(?:, W\d+)*) of/.exec(sys(m))?.[1];if(id){tries[id]=(tries[id]||0)+1;throw cut();}return writerReply(good,m);},' RULES',input,{left:WRITER_REWRITES_MAX}),e=>e.code==='MODEL_CUT_OFF');
 assert.ok(Object.keys(tries).length>=1&&Object.values(tries).every(t=>t===1+WRITER_CALL_REWRITES),'each part: a first write and two rewrites, then it stops: '+JSON.stringify(tries));
 const none={};await assert.rejects(writeBlueprint(async m=>{const id=/for only ([^ ]+(?:, W\d+)*) of/.exec(sys(m))?.[1];if(id){none[id]=(none[id]||0)+1;throw cut();}return writerReply(good,m);},' RULES',input,{left:0}),e=>e.code==='MODEL_CUT_OFF');
 assert.ok(Object.values(none).every(t=>t===1),'no rewrite left in the pool: each part stops at its first cut: '+JSON.stringify(none));
 const {readModelResponse}=await import('../server/ai-providers.mjs');
 assert.throws(()=>readModelResponse('anthropic',{content:[{type:'text',text:'{"a'}],stop_reason:'max_tokens'}),e=>e.code==='MODEL_CUT_OFF');
 assert.throws(()=>readModelResponse('anthropic',{content:[{type:'text',text:'no'}],stop_reason:'refusal'}),e=>e.code!=='MODEL_CUT_OFF','a refusal is never retried as a cut-off');}
console.log('THREE_STRIKES_PASS two rewrites a call, each told why; soft slips held with a flag; hard rules stop; publishing strict');

// K11 (trial run 2, 15 Dec 2026): a growth move whose steps said "[paste the returns policy text]" passed admission and the
// whole Blueprint was refused at publication (TEMPLATE_PLACEHOLDER). The card and growth calls now refuse a bracketed
// slot at admission, hard (never held: publication would refuse it anyway), so the call rewrites it inside its strikes.
{const {cardIssue}=await import('../server/card-parts.mjs');
 const {growthIssue,growthContext}=await import('../server/growth-parts.mjs');
 const {cardFixture,growthFixture,answersFixture}=await import('./assessment-structure-fixture.mjs');
 const slot='Support lead: opens the macro and adds [paste the current returns policy text] before sending';
 const g=growthFixture(answersFixture),ctx=growthContext(answersFixture);
 assert.equal(growthIssue(g,ctx),null,'the clean growth fixture is admitted');
 const bad=structuredClone(g);bad[0].steps=[slot,'AI: drafts the reply','Support lead: approves and sends it'];
 const soft=[];
 assert.match(growthIssue(bad,ctx,soft)||'',/steps holds a bracketed fill-in slot \[paste the current returns policy text\]/,'growth refuses the slot');
 assert.equal(soft.length,0,'a slot is never held soft');
 const card=cardFixture('W1',answersFixture);card.steps=[slot,'AI: drafts the reply','Support lead: approves and sends it'];
 assert.match(cardIssue([card],answersFixture)||'',/bracketed fill-in slot/,'the card call refuses it too');
 for(const ok of['Support lead: pastes the current returns policy into the reply','Owner: checks cell [B4] totals']){const c=structuredClone(g);c[0].steps=[ok,'AI: drafts the reply','Support lead: approves and sends it'];assert.equal(growthIssue(c,ctx),null,`plain words are admitted: ${ok}`);}
 const {GROWTH_RULE}=await import('../server/growth-parts.mjs'),{CARD_RULE}=await import('../server/card-parts.mjs');
 for(const r of[GROWTH_RULE,CARD_RULE])assert.match(r,/Never write a bracketed fill-in slot/,'both prompts say so up front');
}
console.log('three-strikes-test: slot refusal ok');

// A paid reply is kept the moment it arrives (paid TEST 20 Dec 2026: four parts received for $5.73, then every rewrite cut
// at the run's end): a run that ends during the rewrite resumes from the reply already paid for, never writes it again,
// and the rewrite it already spent still counts.
{const store=new Map(),steps={get:k=>store.get(k),put:async(k,v)=>{store.set(k,v);}};
 const cut=Object.assign(new Error('The operation was aborted.'),{name:'AbortError'});
 await assert.rejects(writeBlueprint(async(m,p)=>{if(p==='repair')throw cut;return writerReply(four,m);},' RULES',input,{left:WRITER_REWRITES_MAX},{steps}),/aborted/);
 const kept=store.get('finish');assert.ok(kept&&!('value' in kept)&&typeof kept.raw==='string','the finishing reply is kept, unfinished, before its rewrite');
 const paid=[];const out=await writeBlueprint(async(m,p)=>{paid.push(/FINISHING PART/.test(sys(m))?p:'other');return writerReply(good,m);},' RULES',input,{left:WRITER_REWRITES_MAX},{steps});
 assert.deepEqual(paid,['repair'],'only the cut rewrite is paid again: no step, and not the finishing write, is written twice');
 assert.equal(out.repairs,1);assert.ok('value' in store.get('finish'),'the finished step replaces the kept reply');}
{const {startNeeds,WRITER_START_MS}=await import('../server/writer-steps.mjs'),{MODEL_TIMEOUT_MS}=await import('../server/ai-providers.mjs');
 assert.equal(startNeeds('repair',true),WRITER_START_MS,'a writer rewrite returns a whole part, so it starts only with a writer-sized window left');
 assert.equal(startNeeds('repair'),MODEL_TIMEOUT_MS,'a review repair is a short edit and keeps the model timeout');
 const seen=[];await writeBlueprint(async(m,p,o)=>{if(p==='repair')seen.push(o?.whole);return /FINISHING PART/.test(sys(m))&&p!=='repair'?writerReply(four,m):writerReply(good,m);},' RULES',input,{left:WRITER_REWRITES_MAX});
 assert.ok(seen.length&&seen.every(w=>w===true),'every writer rewrite asks for the writer window');}
console.log('three-strikes-test: kept replies ok');
