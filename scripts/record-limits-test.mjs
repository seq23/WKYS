// Record counts and the coach's context (26 Dec 2026): a list that runs a little long is kept, not refused and repaired;
// shape counts still refuse; the coach is handed the buyer's answers in full.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseStructure,rowRange,rowAccept,LONG_LISTS,ROADMAP} from '../server/assessment-structure.mjs';
import {structureFixtureV3,multiAnswersFixture as answers} from './assessment-structure-fixture.mjs';
import {checkFinish,FINISH_SECTIONS} from '../server/blueprint-writer.mjs';

const base=structureFixtureV3(answers,{n:4});
const parse=doc=>parseStructure(JSON.stringify(doc),answers,{version:5});
parse(structuredClone(base));
// `count` records of a section, each a copy with its own words (two identical prompts are refused for another reason).
const grown=(heading,count)=>{const d=structuredClone(base),rows=d.sections[heading],first=rows.length;
 for(let i=first;i<count;i++){const r=structuredClone(rows[i%first]);for(const k of ['prompt','action'])if(typeof r[k]==='string')r[k]+=' Variant '+i+'.';rows.push(r);}
 rows.length=count;return d;};
let checked=0;
for(const heading of LONG_LISTS){if(!base.sections[heading])continue;const [,asked]=rowRange(heading,4),[,top]=rowAccept(heading,4);
 assert.equal(top,asked*2,heading);
 assert.equal(parse(grown(heading,asked+1)).sections[heading].length,asked+1,heading+' one over the asked range is kept');
 assert.throws(()=>parse(grown(heading,top+1)),new RegExp('Depth floor: '+heading+' needs'),heading+' a runaway list is refused');checked++;}
assert.ok(checked>=4,'long lists exercised ('+checked+')');
// Shape counts still refuse one over.
for(const heading of ['Three quick wins',ROADMAP,'Executive summary'])assert.throws(()=>parse(grown(heading,rowRange(heading,4)[1]+1)),/Depth floor/,heading);

// Team roles: 13 roles is a real business, 31 is a runaway.
const roles=n=>{const d=structuredClone(base),s=d.sections['Executive summary'][0],have=s.team_roles.split(';').map(x=>x.trim()).filter(Boolean);
 s.team_roles=[...have,...Array.from({length:n-have.length},(_,i)=>'Site lead '+(i+1))].join('; ');return d;};
parse(roles(13));
assert.throws(()=>parse(roles(31)),/team_roles must list 1 to 30/);

// The coach's context is cut at 6,000 characters in all three places, never back at 1,500.
for(const f of ['assets/intake-v2.js','assets/intake-coach.js','server/intake-coach.mjs']){const src=readFileSync(new URL('../'+f,import.meta.url),'utf8');
 assert.ok(!/(answerContext|answer_context|getAnswerContext|parts\.join)[^;\n]*slice\(0,1500\)/.test(src),f);}
const {answerContext}=await import('../assets/intake-v2.js');
const long=answerContext({c1:'solo',c1b:'x',c4_line:'y'.repeat(2000),c4_goals:['grow'],biz_customers:'z'.repeat(900)});
assert.ok(long.length>1500,'the long answers reach the coach ('+long.length+')');
// The writer's own finishing-section check takes the same ceiling: one over is kept, twice the range and one more is refused.
{const SKIP='What we would skip',ids=base.sections['Workflow inventory'].map(r=>r.workflow_id);
 const finish=count=>{const rows=grown(SKIP,count).sections[SKIP];return JSON.stringify({version:5,sections:{...Object.fromEntries(FINISH_SECTIONS.map(h=>[h,structuredClone(base.sections[h])])),[SKIP]:rows}});};
 const [,asked]=rowRange(SKIP,ids.length),[,top]=rowAccept(SKIP,ids.length),check=n=>checkFinish(finish(n),ids,answers,base.sections['Prioritized opportunities']);
 assert.equal(check(asked+1).sections[SKIP].length,asked+1,'the writer keeps a skip list one over');
 assert.throws(()=>check(top+1),/Depth floor: What we would skip needs/,'the writer refuses a runaway skip list');}
console.log('record-limits test: PASS');
