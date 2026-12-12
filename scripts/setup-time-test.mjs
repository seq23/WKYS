// Setup time (design v7 PD116, PD117, V22): the printed figure is the honest sum of the buyer's own steps.
import assert from 'node:assert/strict';
import {setupTime,setupTimeFindings,heaviestSetup,INSIDE_COMPANY_TYPES,TWO_DAYS_MINUTES} from '../server/setup-time.mjs';

const solo=setupTime({type:'solo',has_ai_plan:false,c27_ticks:1,home:'nameserver',cards:Array.from({length:5},()=>({complexity:'standard'})),outside_submissions:1});
const order=solo.steps.map(s=>s.step);
// PD117 TEST: a Squarespace solo prints step 0b before step 1, finished work #1 at step 2 and the dashboard at step 6.
assert.ok(order.indexOf('0b')>=0&&order.indexOf('0b')<order.indexOf('1'),'step 0b comes before step 1');
assert.equal(solo.steps.find(s=>s.step==='2').what,'Finished work #1, used for real');
assert.equal(solo.steps.find(s=>s.step==='6').what,'The dashboard');
// The total is the sum of the steps; the printed hours never sit below it.
const sum=solo.steps.reduce((a,s)=>a+s.minutes,0);
assert.ok(Math.abs(solo.minutes-sum)<0.2,'total is the step sum');
assert.ok(solo.hours*60>=solo.minutes,'printed hours are at or above the step sum');
assert.deepEqual(setupTimeFindings(solo.line,solo),[],'the computed line passes its own check');
// The beginner multiplier lands on steps 0b to 4 only (C27 with 2 or fewer ticks).
const pro=setupTime({type:'solo',has_ai_plan:false,c27_ticks:5,home:'nameserver',cards:Array.from({length:5},()=>({complexity:'standard'})),outside_submissions:1});
assert.ok(solo.minutes>pro.minutes,'a beginner path takes longer');
assert.equal(solo.steps.find(s=>s.step==='6').minutes,pro.steps.find(s=>s.step==='6').minutes,'the dashboard step is not multiplied');
assert.equal(solo.steps.find(s=>s.step==='2').minutes,pro.steps.find(s=>s.step==='2').minutes*1.5,'step 2 is multiplied');

// MUTATION TARGET: a printed figure below its own step sum is refused.
const low=`Your setup: about ${solo.hours-2} hours of work, across 1 to 2 days.`;
assert.equal(setupTimeFindings(low,solo).length,1,'a printed setup time below its step sum is refused');
assert.match(setupTimeFindings(low,solo)[0].issue,/below its own step sum/);
assert.equal(setupTimeFindings('Your plan is ready.',solo).length,1,'no printed setup time at all is refused');
assert.deepEqual(setupTimeFindings(`about ${solo.hours+3} hours of work`,solo),[],'a higher figure passes');

// Inside-company types: no step 0b, no domain item, no AI plan pick (PD117 TEST, PD124).
for(const type of INSIDE_COMPANY_TYPES){const t=setupTime({type,has_ai_plan:false,c27_ticks:0,home:'nameserver',cards:[{complexity:'simple'}]});
 assert.ok(!t.steps.some(s=>s.step==='0b'),`${type}: no step 0b`);assert.equal(t.home,'none',`${type}: no domain step`);
 assert.ok(!t.steps.some(s=>/AI plan$/.test(s.what)),`${type}: no consumer AI plan step`);}
// Each tier 2b desktop tool adds its 15 to 25 minutes (6c').
const marina0=setupTime({type:'owner',has_ai_plan:true,c27_ticks:4,home:'new_domain',cards:[{complexity:'standard'}]});
const marina2=setupTime({type:'owner',has_ai_plan:true,c27_ticks:4,home:'new_domain',cards:[{complexity:'standard'}],tier2b_tools:2});
assert.equal(Math.round((marina2.minutes-marina0.minutes)*10)/10,40,'two tier 2b tools add 2 x 20 minutes');
// A missing complexity counts as standard and is listed, never silent.
const guess=setupTime({type:'owner',cards:[{}]});assert.equal(guess.assumed.length,1);
// Terminal mode is shorter on steps 4, 6 and 7; it is never longer.
const term=setupTime({type:'technology',mode:'terminal',cards:Array.from({length:12},()=>({complexity:'standard'}))});
const click=setupTime({type:'technology',mode:'click',cards:Array.from({length:12},()=>({complexity:'standard'}))});
assert.ok(term.minutes<click.minutes,'terminal mode is shorter');
// The heaviest owner (15 complex cards, nameserver move, beginner) runs past two working days: the line says so.
const heavy=heaviestSetup('owner');
assert.ok(heavy.minutes>TWO_DAYS_MINUTES?heavy.days==='2 to 3 days':heavy.days==='1 to 2 days','days follow the computed minutes');
assert.ok(heavy.line.includes(`${heavy.hours} hours of work`));
// Every figure is SUSPECTED until TEST timing replaces V22's starting guesses.
assert.equal(solo.suspected,true);
console.log('setup-time-test: ok');
