// The code-only simulation rows (scripts/sim-rows.mjs): one buyer's plan in, what was checked and what was missed out.
// A row counts every item it checked; a fact the buyer's plan does not hold is named, never counted as a pass.
import {rebuild,readParts} from './row-plan.mjs';
import {stripFills} from '../../server/decided-fills.mjs';
import {oneBuyer} from '../../server/approver.mjs';
import {accessAndHolds,editAccounting} from './edits.mjs';
import {finishedFiles} from './files.mjs';
import {seriousClashes,smallDifferences} from './planted.mjs';

const arr=v=>Array.isArray(v)?v:[],str=v=>typeof v==='string'?v.trim():'';
const count=(text,needle)=>text.toLowerCase().includes(needle.toLowerCase());
const inventory=sections=>arr(sections?.['Workflow inventory']);
// A workflow's counsel question, as the inventory holds it; the product prints its stop around it.
const gateRow=sections=>inventory(sections).find(r=>str(r.legal_check));

// One fact from each of the seven rows of table 4.1. find() gives the value on record (null: this plan holds none);
// set() writes the marker the way an editor's record change would: into the decided record, or the model's own field.
export const RECORD_FACTS=Object.freeze([
 {id:'approver',label:'who approves and records yes',marks:['Zzqapproverone','Zzqapprovertwo'],
  // A business of one is "you" on every page: no name is printed, so there is none to change.
  find:p=>oneBuyer(undefined,p.answers)?null:str(p.decided.decisions.workflows[0].approver)||null,set:(d,m)=>{d.decisions.workflows[0].approver=m;}},
 {id:'paste',label:'what AI may receive (paste rule)',marks:['Zzqkeepoutone','Zzqkeepouttwo'],
  find:p=>{const w=p.decided.decisions.workflows.find(w=>w.rows?.by==='ai');if(w)return arr(w.rows.never).join(', ')||'(no keep-out list)';const r=str(p.decided.decisions.redaction_rule);return r&&r!=='none'?r:null;},
  set:(d,m)=>{const w=d.decisions.workflows.find(w=>w.rows?.by==='ai');if(w)w.rows.never=[m];else d.decisions.redaction_rule=m;}},
 {id:'legal',label:'what waits for counsel',marks:['Zzqcounselone','Zzqcounseltwo'],
  find:p=>str(gateRow(p.sections)?.legal_check)||null,
  set:(d,m,prose)=>{gateRow(prose).legal_check=`May ${m} be used for this?`;}},
 {id:'columns',label:'sheet rules and columns',marks:['Zzqcolumnone','Zzqcolumntwo'],
  find:p=>arr(p.decided.decisions.workflows.find(w=>arr(w.rows?.columns).length)?.rows.columns).join(', ')||null,
  set:(d,m)=>{const w=d.decisions.workflows.find(w=>arr(w.rows?.columns).length);w.rows.columns=[m,...w.rows.columns.slice(1)];}},
 // The seat count, which code prints with the price and the total (a price itself must match its sourced price line, so a
 // made-up price is refused by the publication check). The marker is a count no plan would hold, inside the 1 to 1000
 // whole seats a sourced price line can carry (server/assessment-research.mjs, priceLineOf).
 {id:'seats',label:'seats, prices and total cost',marks:[739,847],
  find:p=>{const x=arr(p.decided.decisions.seats)[0];return x&&x.count>0&&(x.already_paid===true||str(x.evidence_id))?String(x.count):null;},
  set:(d,m)=>{d.decisions.seats[0].count=m;},says:m=>[String(m),m.toLocaleString('en-US')]},
 {id:'cutoff',label:'deadlines, start and check dates',marks:['Zzqcutoffone','Zzqcutofftwo'],
  find:p=>str(p.decided.decisions.workflows[0].cutoff)||null,set:(d,m)=>{d.decisions.workflows[0].cutoff=m;}},
 {id:'aim',label:'pass bar and number to watch',marks:['Zzqmetricone','Zzqmetrictwo'],
  find:p=>str(arr(p.decided.planned).find(x=>str(x.metric))?.metric)||str(p.decided.decisions.workflows.find(w=>str(w.aim?.metric))?.aim.metric)||null,
  set:(d,m)=>{const own=arr(d.planned).find(x=>str(x.metric));if(own)own.metric=m;else d.decisions.workflows.find(w=>str(w.aim?.metric)).aim.metric=m;}},
]);

// The old value as a whole word or number, never as part of a longer one.
const standsAlone=old=>new RegExp(`(?<![\\p{L}\\p{N}]|\\d[.,])${old.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?![\\p{L}\\p{N}]|[.,]\\d)`,'iu');
// Every word and number a record holds, one to a line.
const words=v=>v&&typeof v==='object'?Object.values(v).flatMap(words):typeof v==='string'||typeof v==='number'?[String(v)]:[];

// Change one fact, rebuild every file: each file that printed the fact prints the new value and no longer the old marker.
export async function recordChange(plan,{build=rebuild,facts=RECORD_FACTS}={}){
 const out={items:0,passed:0,misses:[],lacking:[],notes:[]};
 const own=stripFills(structuredClone(plan.sections),structuredClone(plan.decided),structuredClone(plan.sections));
 for(const f of facts){
  const old=f.find(plan);
  if(old===null){out.lacking.push(f.label);continue;}
  out.items++;
  const miss=why=>out.misses.push(`${f.label}: ${why}`);
  // A numeric mark counts only as a whole number: the same digits inside a file's checksum are no print of it.
  const [one,two]=f.marks,says=f.says||(m=>[m]),holds=(part,m)=>says(m).some(x=>typeof m==='number'?standsAlone(x).test(part.text):count(part.text,x));
  // The model's own words, as they read once the fact is changed, and the buyer's answers: an old value standing there
  // is a copy code did not print. The field the change rewrites is not one of them.
  const prose=structuredClone(own);f.set(structuredClone(plan.decided),one,prose);
  const written=words([prose,plan.answers]).join('\n');
  let a,b;
  try{
   a=readParts((await build(plan,{write:(prose,d)=>f.set(d,one,prose)})).files);
   b=readParts((await build(plan,{write:(prose,d)=>f.set(d,two,prose)})).files);
  }catch(e){miss('the files could not be rebuilt: '+String(e.message||e).slice(0,200));continue;}
  const printed=a.filter(p=>holds(p,one));
  if(!printed.length){miss('on the record, printed in no file');continue;}
  const stale=printed.filter(p=>{const now=b.find(x=>x.name===p.name);return !now||!holds(now,two)||holds(now,one);}).map(p=>p.name);
  if(stale.length){miss('not changed in '+stale.join(', '));continue;}
  const seen=standsAlone(old),left=a.filter(p=>seen.test(p.text)).map(p=>p.name);
  if(left.length){
   // A bare number also stands in dates and step numbers, and a value the plan's own words or the intake hold is theirs:
   // neither can be told from an old copy, so it is said and not counted as passed. Anything else is a copy nobody is told of.
   const why=/^[\d.,]+$/.test(old)?'a bare number cannot be told from a date or a step number':seen.test(written)?'the plan\'s own words or the intake hold it too':'';
   if(!why){miss(`the old value "${old.slice(0,80)}" is still printed in ${left.join(', ')} and nobody is told`);continue;}
   out.notes.push(`${f.label}: not checked for old copies: "${old.slice(0,80)}" still stands in ${left.join(', ')} (${why}). Not counted as passed.`);continue;
  }
  out.passed++;
 }
 return out;
}

export const CODE_ROWS=Object.freeze([
 {id:'record-change',title:'Record change reaches every file',run:recordChange},
 {id:'small-differences',title:'Small differences planted: the draft ships with a founder note',run:smallDifferences},
 {id:'serious-clashes',title:'Serious clashes planted: repaired or the founder is told',run:seriousClashes},
 {id:'edit-accounting',title:'Edit accounting on the saved edits: none dropped in silence',run:editAccounting},
 {id:'access-and-holds',title:'More access or a lifted counsel hold with no buyer answer is refused; a narrowed hold is noted',run:accessAndHolds},
 {id:'finished-files',title:'Finished files: formulas, placeholders, links, test text',run:finishedFiles},
]);

// Rows that need the model, or are built elsewhere. Each is reported NOT RUN, never passed.
export const NOT_RUN_ROWS=Object.freeze([
 {id:'finished-file-reader',title:'Finished-file reader on seeded and past defects',why:'the reader is built (server/finished-file-read.mjs; its code is tested by scripts/finished-file-read-test.mjs); what its model catches needs a model call, so a $0 run cannot score it'},
 {id:'fresh-reader',title:'A fresh reader as each buyer',why:'needs a model call; this command makes none'},
]);
