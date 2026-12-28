// Buyer read of the five paid TEST Blueprints of 10 Dec 2026: all five "would not pay" $1,500, and the checker passed three.
// Each defect (W1-W7) is now a rule the WRITER receives and a finding the CHECKER must file (W8). A model reads the meaning;
// this test proves each rule reaches the exact messages the production path sends: the split writer's shared, part and
// finishing calls, the independent review and the repair that answers it (Claude and Gemini mocked; nothing leaves the machine).
import assert from 'node:assert/strict';
import {advancedDraft} from '../server/automation.mjs';
import {jobEnv,blueprintJob} from './blueprint-job-harness.mjs';
import {structureFixtureV3,writerReply,answersFixture,isEditorRepair,asEdits} from './assessment-structure-fixture.mjs';

const answers={...answersFixture,automation_scope:'business'};
const doc=structureFixtureV3(answersFixture),arch=structuredClone(doc.sections.Architecture);arch[0].data_flow+=' Route approved inputs through a restricted workspace.';
// The review files a cross-section contradiction the Global way; the repair answers it in every section it names (one
// rewritten, the other named as already agreeing, class A of 15 Dec 2026); the recheck passes.
const replies=[{version:1,verdict:'fail',findings:[{section:'Global',issue:'Architecture names two seats while Cost assumptions prices one.'}]},{version:1,sections:{Architecture:arch},kept:[{section:'Cost assumptions',why:'prices the one seat the repaired Architecture names'}]},{version:1,verdict:'pass',findings:[]}];
const original=globalThis.fetch,env=await jobEnv(),seen=[];
try{let next=0;
 const h=await blueprintJob(env,(messages,vendor)=>{const sys=messages.filter(m=>m.role==='system').map(m=>m.content).join('\n');seen.push({vendor,sys});const w=writerReply(doc,messages);if(w!==undefined)return w;const r=replies[next++];return r.sections?asEdits(doc,r):JSON.stringify(r);});
 const out=await advancedDraft(env,{answers},[],h.call,h.job);assert.equal(JSON.parse(out.review).repairs,1,'the Global contradiction was repaired once');
}finally{globalThis.fetch=original;}
const writer=seen.filter(c=>c.vendor==='anthropic'&&/SPLIT WRITING/.test(c.sys)),checker=seen.filter(c=>c.vendor==='gemini'),repair=seen.filter(c=>c.vendor==='anthropic'&&isEditorRepair(c.sys));
for(const kind of ['SHARED PART','WORKFLOW PART','FINISHING PART'])assert.ok(writer.some(c=>c.sys.includes('SPLIT WRITING, '+kind)),'writer call seen: '+kind);
assert.equal(checker.length,2,'review and recheck');assert.equal(repair.length,1,'one repair');
const every=(calls,re,why)=>{for(const c of calls)assert.match(c.sys,re,why);};

// W1 the AI earns its cost: recurring work each cycle, or plainly no AI purchase; no recurring seat for one-off work or for
// text the Blueprint already writes; weigh the AI already in their stack; a silent source is not a reason to skip; seat minimums.
for(const calls of [writer,repair]){
 every(calls,/recurring work inside the workflow every cycle/,'W1 writer: AI does recurring work each cycle');
 every(calls,/needs no AI purchase/,'W1 writer: say plainly no AI purchase is needed');
 every(calls,/Never price a recurring seat for work done once[^.]*or for drafting text this Blueprint already writes out/,'W1 writer: no seat for one-off work or text already written');
 every(calls,/expected_output is new work made from example_input, never the deliverable text again/,'W1 writer: finished prompt is recurring work, not a retype');
 every(calls,/weigh the AI already in the stack[^.]*Microsoft 365 Copilot Chat[^.]*Gemini in Google Workspace/,'W1 writer: weigh Copilot Chat / Gemini first');
 every(calls,/does not list a feature is a reason to verify it, never the reason to skip/,'W1 writer: a silent source never rules a tool out');
 every(calls,/seat minimum[^.]*cost risk/,'W1 writer: unknown seat minimum is a named cost risk');}
// W2 hours freed derived from the intake with the arithmetic shown.
every([...writer,...repair],/derive it from the eligible hours a week entered[^;]*share of it, and write the arithmetic[^;]*;[^;]*;[^;]*\), never a bare planning figure/,'W2 writer: hours derived, arithmetic stated');
// W3 the contradictions the checker missed, in the writer's own check.
every([...writer,...repair],/decision day, cycle count, seat count and setup-hours figure agrees \(.*who creates or types each thing.*how many live cycles have run by then\); that no stop rule fires during a planned parallel-run/,'W3 writer: decision day, cycles, setup hours, who types, stop rule');
every([...writer,...repair],/no option is recommended for a reason already used to reject another/,'W3 writer: no recommendation that contradicts a rejection');
every([...writer,...repair],/what the plan says happens to each seat after the pilot \(kept or cancelled\) matches how Cost assumptions prices it/,'W3 writer: seat end vs billed months');
// W4 and W6: no section pointers and no internal workflow codes in prose.
every([...writer,...repair],/never send the reader to another section by its heading[^;]*retitles and merges sections/,'W4 writer: no section pointers');
every([...writer,...repair],/name a workflow by its Workflow inventory name, never its code \(W1, W2\)/,'W6 writer: names, not codes');
// W5 the run date and the printed week dates, with holidays and closes planned around, in every writer call and the repair.
every([...writer,...repair],/CALENDAR: today is \d{4}-\d{2}-\d{2}\. The printed First five weeks run from the week of \w{3} \d{1,2} \w{3} \(week 1\) to the week of [^(]+\(week 5\)[^:]*: never put an approval, purchase, go-live or first live cycle in a week the approver is likely out or the books are closing/,'W5 writer: calendar with holidays and close');
// W7 a scope boundary or disclaimer is said once.
every([...writer,...repair],/Say each scope boundary or disclaimer[^.]*once, where it first matters; never repeat it/,'W7 writer: disclaimer once');

// W8 the checker (and recheck) fails each of W1-W7 as buyer-harming; contradictions go out as one Global finding by heading.
// Each is judged by what following it would do (her ruling 28 Dec 2026), never a blanket finding.
every(checker,/class each by what following it would do to this buyer/,'W8: judged by the harm');
every(checker,/items \(4\), \(5\) and \(7\) are class cleanup, and so is item \(10\) unless the two copies ask the AI for different work or give it different data/,'W8: wording items are notes, different data is not');
every(checker,/\(1\) AI that does no real recurring work: a seat or plan priced to draft text the Blueprint already writes out/,'W8/W1 checker: seat for text already written');
for(const re of [/a recurring seat for work done once/,/no model in the cycle while an AI purchase is still priced/,/never weighs the AI the buyer's stack already has \(Microsoft 365 Copilot Chat[^)]*Gemini in Google Workspace/,/a tool ruled out only because a source page does not list a feature/,/an unknown seat minimum not named as a cost risk/])every(checker,re,'W8/W1 checker');
every(checker,/\(2\) an hours-freed figure with no arithmetic from the eligible hours a week entered/,'W8/W2 checker');
every(checker,/\(3\) every contradiction between sections, including [^;]*who creates or types what, seat count, day number, decision day, how many live cycles have run by a day, setup hours, a stop rule that fires during the planned parallel run, an option recommended for a reason used to reject another[^;]*, or seats said to end on a day while their cost runs all year: ONE Global finding whose issue names every section involved by its exact heading/,'W8/W3 checker');
every(checker,/\(4\) text that sends the reader to another section by heading/,'W8/W4 checker');
every(checker,/\(5\) a workflow called by its code \(W1, W2\) in prose instead of its name/,'W8/W6 checker');
every(checker,/\(6\) an approval, purchase, go-live or first live cycle placed in a holiday or year-end-close week of the CALENDAR/,'W8/W5 checker');
every(checker,/CALENDAR: today is \d{4}-\d{2}-\d{2}\. The printed First five weeks run from/,'W8/W5 checker gets the run-date calendar');
every(checker,/\(7\) one disclaimer or scope boundary repeated in record after record instead of said once/,'W8/W7 checker');
// P1 the paid read of p1 (solo) and p9 (combined) on 0d713fa, 10 Dec 2026: day numbers, an assumed "she", a day-1 prompt
// worded two ways, hours counted as a cautious fraction with the goal unsized, personal hours pooled. Writer, repair and checker.
every([...writer,...repair],/When the intake counts days of its own cycle[^.]*give a plan day as its date[^.]*never as a bare day number beside them/,'P1 writer: plan days vs the buyer\'s close days');
every([...writer,...repair],/Never assume anyone's gender: address the buyer as you/,'P1 writer: no assumed gender');
every([...writer,...repair],/A prompt the buyer runs is printed in the same words everywhere it appears/,'P1 writer: one day-1 prompt');
every([...writer,...repair],/count every step of that workflow the plan changes[^:]*: Costs and capacity applies its own 25\/50\/75% realization to this number, so never discount it twice/,'P1 writer: hours not undersold');
every([...writer,...repair],/The buyer's stated goal[^.]*is sized once in Executive summary outcome in hours, from intake numbers only and with its arithmetic said in plain words, never symbols/,'P1 writer: goal sized from intake numbers, in words (free run 18 Dec 2026)');
every([...writer,...repair],/a personal-lane workflow writes its hours as a number plus the word personal \(2 personal\) and those hours stay out of every business figure/,'P9 writer: personal hours marked');
every(checker,/\(8\) a pronoun that gives the buyer or anyone else a gender the intake never stated/,'P1 checker: gender');
every(checker,/\(9\) one day carrying two numbers/,'P1 checker: day numbers');
every(checker,/\(10\) a prompt the buyer runs printed in different words in two places/,'P1 checker: prompt drift');
every(checker,/\(11\) value undersold: hours_week that counts one cautious step[^;]*stated goal[^;]*left unsized/,'P1 checker: value undersold');
every(checker,/\(12\) a combined buyer's personal-lane hours counted in business hours/,'P9 checker: personal hours pooled');
every(checker,/hard-fail ONLY on the red list given under class hold below/,'the calibration line the seven are named against is the one the checker reads');
// The repair answers the same bar, so a rewrite never reintroduces what the checker fails.
every(repair,/class each by what following it would do to this buyer/,'W8: the repair reads the same bar');
console.log(`Buyer worth (10 Dec 2026 buyer read): W1-W7 reach ${writer.length} writer calls and the repair; W8 reaches the review and recheck. Mocked models only.`);
