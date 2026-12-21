// The buyer's setup time (design v7 PD116, PD117, V22, PD156): the honest sum of the steps on the buyer's own path,
// worked out here and never typed by hand or by a model. Every printed setup figure comes from setupTime(); a render
// whose printed figure is below its own step sum is refused (setupTimeFindings).
// The step minutes are V22's ranges; the midpoint of each feeds the sum. PD116's coordinator read (12 Dec 2026): they
// are starting guesses until TEST timing replaces them, so every figure carries suspected:true until then.

// [low, high] minutes per step, click-only (web or desktop app) and terminal mode (V22).
export const STEP_MINUTES=Object.freeze({
 precheck:{click:[20,40],terminal:[20,40]},          // 0, only when the setter is not the owner (PD77)
 ai_plan:{click:[10,15],terminal:[10,15]},           // 0, only with no AI plan yet (PD132, PD157)
 safety_apps:{click:[10,15],terminal:[10,15]},       // 0b, every type except inside-company types
 clocks:{click:[15,15],terminal:[15,15]},            // 1, AI plan sign-in and the Cloudflare account; domain and submissions added below
 first_win:{click:[10,20],terminal:[10,20]},         // 2
 settings:{click:[30,50],terminal:[30,50]},          // 3, includes the §8b money clicks (at most 20 minutes, PD127)
 ai_system:{click:[40,60],terminal:[25,40]},         // 4
 shadow:{click:[15,15],terminal:[15,15]},            // 5
 dashboard:{click:[75,120],terminal:[35,60]},        // 6a to 6d
 tier2b:{click:[15,25],terminal:[15,25]},            // 6c', per desktop tool (PD122)
 approval:{click:[5,10],terminal:[5,10]},            // 8, per outside approval
 move_site:{click:[60,120],terminal:[45,90]},        // (opt) home 2
});
// Step 1's domain item by home (PD116): new domain 15, nameserver move 30 to 45, email only or inside a company 0.
export const DOMAIN_MINUTES=Object.freeze({new_domain:[15,15],nameserver:[30,45],email_only:[0,0],none:[0,0]});
// Step 1: 10 minutes per outside submission (10DLC, the IT request, BAA tier, vendor API review).
export const SUBMISSION_MINUTES=10;
// Each full card by complexity, click-only (V22 row 7); terminal mode is about two thirds of that.
export const CARD_MINUTES=Object.freeze({simple:8,standard:15,complex:25});
export const TERMINAL_CARD_SHARE=2/3;
// 1.5 on steps 0b to 4 when C27 ticks 2 or fewer items (PD116).
export const BEGINNER_MULTIPLIER=1.5;
export const BEGINNER_MAX_TICKS=2;
// Inside-company types skip step 0b (the company's sign-in covers it) and have no Cloudflare or domain item (PD117).
import {INSIDE_COMPANY_TYPES} from '../assets/intake-v2.js'; // the one inside list
export {INSIDE_COMPANY_TYPES};
// Two working days of work (PD116 coordinator read): past it, the plan is never trimmed; the line says so.
export const TWO_DAYS_MINUTES=16*60;
export const PAUSE_AFTER=Object.freeze([2,4,6]);

const mid=([lo,hi])=>(lo+hi)/2;
const count=v=>Number.isFinite(Number(v))&&Number(v)>0?Math.floor(Number(v)):0;

// input: {type, setter_not_owner, has_ai_plan, c27_ticks, home ('new_domain'|'nameserver'|'email_only'|'none'),
//  mode ('click'|'terminal'), cards:[{complexity}], outside_submissions, tier2b_tools, move_site}
// Returns every step with its minutes, the total and the printed line. Unknown complexity counts as standard and is
// listed in assumed, so the figure never rests on a silent guess.
export function setupTime(input={}){
 const mode=input.mode==='terminal'?'terminal':'click';
 const inside=INSIDE_COMPANY_TYPES.includes(input.type);
 const home=inside?'none':(Object.hasOwn(DOMAIN_MINUTES,input.home)?input.home:'nameserver');
 const beginner=Number.isFinite(Number(input.c27_ticks))&&Number(input.c27_ticks)<=BEGINNER_MAX_TICKS;
 const subs=count(input.outside_submissions),tier2b=count(input.tier2b_tools);
 const steps=[],assumed=[];
 const add=(step,what,minutes,{beginnerStep=false}={})=>{const m=beginnerStep&&beginner?minutes*BEGINNER_MULTIPLIER:minutes;steps.push({step,what,minutes:Math.round(m*10)/10});};
 const s=k=>mid(STEP_MINUTES[k][mode]);
 if(input.setter_not_owner===true)add('0','Owner or sponsor pre-check',s('precheck'));
 if(input.has_ai_plan!==true&&!inside)add('0','Choose and open your AI plan',s('ai_plan'));
 if(!inside)add('0b','Two safety apps: an authenticator and a password manager',s('safety_apps'),{beginnerStep:true});
 add('1','Start the clocks',s('clocks')+mid(DOMAIN_MINUTES[home])+subs*SUBMISSION_MINUTES,{beginnerStep:true});
 add('2','Finished work #1, used for real',s('first_win'),{beginnerStep:true});
 add('3','AI plan settings, two-step and the money clicks',s('settings'),{beginnerStep:true});
 add('4','Your AI system, from zero',s('ai_system'),{beginnerStep:true});
 add('5','Card 1 live in shadow mode',s('shadow'));
 add('6','The dashboard',s('dashboard'));
 if(tier2b)add("6c'",`Desktop-tool readers (${tier2b})`,tier2b*s('tier2b'));
 const cards=Array.isArray(input.cards)?input.cards:[];
 let cardMin=0;
 cards.forEach((c,i)=>{const k=Object.hasOwn(CARD_MINUTES,c?.complexity)?c.complexity:'standard';if(k!==c?.complexity)assumed.push(`card ${i+1}: complexity not given, counted as standard`);cardMin+=CARD_MINUTES[k]*(mode==='terminal'?TERMINAL_CARD_SHARE:1);});
 if(cards.length)add('7',`Every card configured and tested (${cards.length})`,cardMin);
 if(subs)add('8',`Outside approvals: switch-on actions (${subs})`,subs*s('approval'));
 if(input.move_site===true&&!inside)add('opt','Moving your site (home 2)',s('move_site'));
 const minutes=Math.round(steps.reduce((a,x)=>a+x.minutes,0)*10)/10;
 // Printed in whole hours, rounded up, so the printed figure can never sit below the step sum.
 const hours=Math.max(1,Math.ceil(minutes/60-1e-9));
 const days=minutes>TWO_DAYS_MINUTES?'2 to 3 days':'1 to 2 days';
 return {mode,home,beginner,steps,minutes,hours,days,pause_after:[...PAUSE_AFTER],assumed,suspected:true,line:setupLine({hours,days})};
}
export const setupLine=({hours,days})=>`Your setup: about ${hours} hours of work, across ${days}, with pause points after steps ${PAUSE_AFTER.slice(0,-1).join(', ')} and ${PAUSE_AFTER.at(-1)}.`;

// The heaviest buyer of a type (PD116 coordinator read): 15 complex cards, nameserver move, beginner, click-only.
export function heaviestSetup(type){
 return setupTime({type,setter_not_owner:false,has_ai_plan:false,c27_ticks:0,home:'nameserver',mode:'click',cards:Array.from({length:15},()=>({complexity:'complex'})),outside_submissions:0,tier2b_tools:0});
}

// A printed setup figure below its own step sum is refused. Reads every "about N hours of work" (and "N hours" beside
// "setup") in the text; a text that prints no figure where one is required is refused too.
const PRINTED=/\b(?:about|around|roughly|~)?\s*(\d+(?:\.\d+)?)\s*(?:to\s*(\d+(?:\.\d+)?)\s*)?hours?\s+of\s+(?:setup\s+)?work\b/gi;
export function setupTimeFindings(text,computed,{required=true}={}){
 const s=String(text??''),out=[];
 const found=[...s.matchAll(PRINTED)];
 if(!found.length){if(required)out.push({check:'setup_time',issue:'No setup time is printed; print the computed line: '+computed.line});return out;}
 for(const m of found){const low=Number(m[1]);if(low*60<computed.minutes-1e-9)out.push({check:'setup_time',issue:`Printed setup "${m[0].trim()}" is below its own step sum of ${computed.minutes} minutes (${computed.hours} hours): print "${computed.line}"`});}
 return out;
}
