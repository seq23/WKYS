// A saved plan keeps the sentences it was written with. Where the kit around it has since changed, or a saved sentence
// contradicts the plan it sits in, it is corrected here at render and export time. Nothing saved is ever rewritten.
// Every swap is an exact phrase the writer produced, applied only where the saved facts make the new words true.
import {buyerFamily} from './assessment-structure.mjs';
import {oneBuyer} from './approver.mjs';

const walk=(v,f)=>typeof v==='string'?f(v):Array.isArray(v)?v.map(x=>walk(x,f)):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,walk(x,f)])):v;

// The approval names the plan itself recorded (decisions.c5_approver and each c5_approvals row).
function approvers(v,out=[]){
 if(!v||typeof v!=='object')return out;
 for(const [k,x] of Object.entries(v)){
  if(k==='c5_approver'&&typeof x==='string')out.push(x);
  else if(k==='c5_approvals'&&Array.isArray(x))for(const r of x){if(typeof r?.who==='string')out.push(r.who);}
  else approvers(x,out);
 }
 return out;
}
// A real publication records them beside the sections, in export_json.decisions, so both places are read.
// Exact values only: "You" is the buyer in any kit, "Owner" only where the buyer is that owner.
function buyerApproves(recorded,answers,family,owns){
 if(oneBuyer(family,answers))return true;
 const named=approvers(recorded).map(s=>s.trim().toLowerCase()).filter(s=>s&&s!=='not named');
 return named.length>0&&named.every(s=>s==='you'||(owns&&s==='owner'));
}

export function savedWording(sections,answers={},decisions){
 if(!sections||typeof sections!=='object')return sections;
 const family=buyerFamily(answers),owns=family==='owner'||family==='combined';
 const swaps=[
  // The kit's one text file is everything-in-one.txt; no file is called a setup text file. "file" stays, so
  // "the studio setup text file" still reads as a sentence.
  [/\bsetup text file(s?)\b/g,'everything-in-one.txt file$1'],
 ];
 if(owns)swaps.push([/\b(seats?) for Owner\b/g,'$1 for you']);
 if(buyerApproves([sections,decisions],answers,family,owns))swaps.push([/\bowner: the Approver\b/g,'owner: you']);
 // With no avoidable cash entered, the money figures carry none, so no sentence may say they do.
 if(!Number(answers?.finance_avoidable_cash_month_usd||0))swaps.push([/\bavoidable ((?:[a-z]+ )?cost) you entered is carried in Costs and capacity\b/g,'avoidable $1 you entered is not counted in the Costs and capacity money figures']);
 // A plan that says it cannot reach the 2-hour target cannot also require that target to pass, continue or be revisited.
 let short=false;walk(sections,s=>{if(/does not meet (?:your|the) (?:under-)?2-hour goal/.test(s))short=true;return s;});
 if(short)swaps.push(
  [/,? and personal admin (?:stays )?under 2 hours that week/g,''],
  [/ and each week's Other admin plus Sunday planning rows stay under 2 hours/g,''],
  [/\bclimbs back over 2 hours\b/g,'is still over 2 hours'],
  [/; without them the 2-hour part of the bar cannot be read\b/g,''],
 );
 return walk(sections,s=>swaps.reduce((t,[from,to])=>t.replace(from,to),s));
}
