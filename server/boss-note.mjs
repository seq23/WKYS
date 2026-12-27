// The one-page note to the person who says yes (panel D4, 27 Dec 2026). No model call and no new words about the plan:
//  - a functional lead's note is the sponsor memo the Blueprint already carries;
//  - a technology or AI leader has no sponsor memo, so code lays out the approved plan's own rows: the order, the owners,
//    what a person still decides, the costs, and for the first piece of work what comes out, how it is judged and the way
//    back. The outcome and baseline fields, which carry the hours estimates, are never read here.
// Who says yes is the sender's to name: the intake of these two types does not ask it.
import {line} from './line-sets.mjs';
import {typeOf} from '../assets/intake-v2.js';

export const BOSS_NOTE_FILE='ready-to-send/a-note-to-the-person-who-says-yes.md';
export const BOSS_NOTE_TYPES=Object.freeze(['functional','technology','ai_leader']);
const str=v=>typeof v==='string'?v.trim():'';
// The plan's long fields mark their paragraphs with ¶.
const blocks=v=>String(v||'').split(/\s*¶\s*|\n+/).map(t=>t.trim()).filter(Boolean).join('\n\n');
const HEAD=['# A note to the person who says yes','To: [their name]. Check it, then send it with your Blueprint PDF.'];

function memoNote(sections,company){
 const memo=(sections['Sponsor memo']||[])[0];
 if(!str(memo?.memo))return null;
 return [...HEAD,blocks(memo.memo),...(str(memo.metric_case)?[blocks(memo.metric_case)]:[]),
  `**The yes I am asking for:** your approval to start this plan${company?` for ${company}`:''}.`];
}

// One page: the first piece of work is shown whole, each later one by its owner, its human check and its cost.
function planNote(sections,{order,names,acceptance,start}){
 const rows=name=>id=>(sections[name]||[]).find(r=>r.workflow_id===id)||{};
 const flow=rows('Workflow inventory'),gate=rows('Automation inventory'),pick=rows('Prioritized opportunities'),cost=rows('Cost assumptions');
 const listed=order.filter(id=>str(names[id])&&str(acceptance[id]?.owner));
 if(!listed.length)return null;
 const first=listed.includes(start)?start:listed[0],rest=listed.filter(id=>id!==first);
 const list=fields=>fields.filter(([,v])=>str(v)).map(([k,v])=>`- ${k}: ${blocks(v)}`).join('\n');
 // The plan writes "None: why"; after the label that reads as two colons.
 const money=v=>str(v).replace(/^None:\s*(.)/,(m,c)=>'None. '+c.toUpperCase());
 const costs=id=>[['One-time cost',money(cost(id).setup_cost)],['Running cost',money(cost(id).recurring_cost)]];
 const piece=(id,i,fields)=>`### ${i}. ${names[id]}\n\n${list([['Owner',acceptance[id].owner],...fields,...costs(id)])}`;
 // One page, whatever the size of the plan: up to two later pieces keep their human check and costs; a longer plan lists
 // each later piece by name and owner, and counts those past the sixth.
 const later=rest.length<=2?rest.map((id,i)=>piece(id,i+2,[['What a person still decides',gate(id).human_gate]]))
  :['### Then, in this order',
   [...rest.slice(0,6).map((id,i)=>`- ${i+2}. ${names[id]} (owner: ${str(acceptance[id].owner)})`),...(rest.length>6?[`- And ${rest.length-6} more.`]:[])].join('\n'),
   'The Blueprint shows the costs, and what a person still decides.'];
 return [...HEAD,`**The yes I am asking for:** your approval to start the first piece of work below${rest.length?'. The others follow in the order shown':''}. The lines come from the plan written for me, so "you" in them means me.`,
  piece(first,1,[['What comes out',flow(first).outputs],['What a person still decides',gate(first).human_gate],['How we judge it',pick(first).acceptance],['If it does not work',pick(first).fallback]]),
  ...later];
}

/** The note's markdown, or null when this buyer gets none. `plan` is the kit's own order, names, owners and start. */
export function bossNote(answers,sections={},plan){
 const type=typeOf(answers?.v2&&typeof answers.v2==='object'?answers.v2:(answers||{}));
 if(!BOSS_NOTE_TYPES.includes(type))return null;
 const parts=type==='functional'?memoNote(sections,str(plan.company)):planNote(sections,plan);
 // The two cover lines the PDF prints above its sponsor memo.
 return parts&&[...parts,'---',line('r4b_cover_line'),line('sponsor_cover_line').replaceAll('{customer}',str(plan.company)||'your company')].join('\n\n')+'\n';
}
