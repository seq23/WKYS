// The code parts of every full workflow card (frozen design v7 R4c, PD2, PD108, PD131, R4b, C5). The model writes a
// card's strategy, mistakes, steps, rhythm, one number and recommendations (assessment-structure.mjs 'Workflow card');
// code writes the four parts below, never the model:
//  - EXPERT LENS: the pack's expert table by the card's expert_kind (a closed list the model picks from), PD2/PD108;
//  - STOP OR SIMPLIFY FIRST?: the buyer's own wf.<id>.needed pick (PD131), or the fixed check question;
//  - the APPROVAL POINT: the buyer's C5 picks (pay_change always on), their spend limit, the trade's person-only acts
//    (PD80) and who signs off;
//  - the R4b per-card line, for cards in legal, tax, accounting, money, investment, insurance, HR, health or safety areas,
//    with the bracket picked by code.
import {line,expertLens} from './line-sets.mjs';
import {PACKS,SHARED_EXPERTS,SAFETY_CRITICAL_PACKS,getPack,expertRole} from './packs.mjs';
import {ROW_TEXT,cardStop} from './money-keep.mjs';
import {ALL_FIELDS,LOCKED_APPROVAL,approvalsOf,optionsFor} from '../assets/intake-v2.js';

export const CARD='Workflow card';
// A card that plans none of the buyer's listed workflows (a suggested or curveball card) names this instead of a wf id.
export const NO_INTAKE_WORKFLOW='added';
const str=v=>typeof v==='string'?v.trim():'';
const arr=v=>Array.isArray(v)?v:[];
// Stored answers carry the raw v2 intake under .v2 beside the flat legacy projection (server/intake-v2-save.mjs); the
// card reads the raw v2 answers (c1, c1b, c5, wf, trade). A bare v2 object is read as it is.
const raw=a=>a&&typeof a.v2==='object'&&a.v2?a.v2:(a||{});

// The buyer's industry pack for cards: a multi-venture card reads its own venture's pack (Part E9) when the shared
// sections tag it; otherwise c1b (PE reads the portfolio company's own pack, B14). Individuals read the household pack.
export function cardPackId(answers={}){
 const v=raw(answers);
 if(v.c1==='individual')return 'household';
 return getPack(v.c1b).id;
}
// The kinds a card may name: the pack's own expert table, then the shared kinds every pack inherits (G2.3a).
export function cardKinds(packId){
 const pack=Object.hasOwn(PACKS,packId)?PACKS[packId]:PACKS.other;
 return [...new Set([...Object.keys(pack.expert_table||{}),...Object.keys(SHARED_EXPERTS)])];
}

// R4b: the areas whose cards carry the per-card line, in the pinned bracket's own order.
export const CARD_AREAS=Object.freeze(['legal','tax','accounting','financial','investment','insurance','employment','health','safety']);
const AREA_BY_PACK=Object.freeze({law_pi:['legal'],law_other:['legal'],bail_bonds:['legal'],accounting:['tax','accounting'],wealth:['financial','investment'],insurance:['insurance'],health_practice:['health'],staffing:['employment']});
const AREA_BY_KIND=Object.freeze({'cash and AR':['financial'],'pricing realisation':['financial'],'team capacity and training':['employment'],'governance':['legal']});
export function cardAreas(packId,kind){
 const set=new Set([...(AREA_BY_PACK[packId]||[]),...(AREA_BY_KIND[kind]||[]),...(SAFETY_CRITICAL_PACKS.includes(packId)?['safety']:[])]);
 return CARD_AREAS.filter(a=>set.has(a));
}
// The pinned line with its bracket replaced by the areas code picked; null when the card is in none of them.
export function perCardLine(areas){
 if(!areas.length)return null;
 const pinned=line('r4b_per_card_line'),bracket=/\[[^\]]+\]/;
 if(!bracket.test(pinned))throw new Error('r4b_per_card_line lost its bracket');
 return pinned.replace(bracket,areas.join(' / '));
}

// C5: the labels of what the buyer said needs their yes, read from the intake's own option lists (never re-typed here).
export function approvalLabels(answers={}){
 const v=raw(answers),field=ALL_FIELDS.get('c5'),opts=optionsFor(field,v.c1,v);
 return approvalsOf(v).map(id=>str(opts.find(o=>o.id===id)?.label).replace(/\s*\(always on\)$/,'')).filter(Boolean);
}
// The PD80 person-only acts the trade step wrote into answers.trade.regulated_acts, each in counsel's fixed wording.
export function actLines(answers={}){
 return arr(raw(answers).trade?.regulated_acts).map(id=>{try{return line('act_'+id);}catch{return null;}}).filter(Boolean);
}
// Who signs off on C5 spend/customer/contract approvals: the buyer for a solo/personal plan; an explicit True North
// c5Approver when supplied; for multi_venture, the Founder (never a junior venture editor); otherwise a non-junior
// supervisor or the owner/designated approver so an analyst or editor is never stamped as approving spend over $X.
const JUNIOR_ROLE=/\b(analyst|editor|assistant|coordinator|clerk|specialist|rep|intern|associate)\b/i;
export function approverFor(family,supervisor,c5Approver=''){
 if(family==='solo'||family==='personal')return 'You';
 if(str(c5Approver))return str(c5Approver);
 if(family==='multi_venture')return 'The founder';
 const sup=str(supervisor);
 if(sup&&!JUNIOR_ROLE.test(sup))return sup;
 return family==='owner'?'The owner':'The designated approver';
}
export function approvalPoint(answers,{family,supervisor,c5Approver}={}){
 const labels=approvalLabels(answers),spend=Number(raw(answers).c5_spend_over);
 const touches=labels.map(l=>l==='Spending over an amount'&&Number.isFinite(spend)&&spend>0?`spending over $${spend.toLocaleString('en-US')}`:l);
 const who=approverFor(family,supervisor,c5Approver);
 return {who,line:`${who} ${who==='You'?'approve':'approves'} before any step goes ahead that touches: ${touches.join('; ')}.`,acts:actLines(answers),locked:LOCKED_APPROVAL};
}

// One card's code parts. card: the model's Workflow card record; name: the workflow's name in Workflow inventory;
// supervisor: its AI workforce blueprint supervisor; family: buyerFamily(answers).
export function cardFrame(card,answers={},{name='',supervisor='',c5Approver='',family='owner'}={}){
 const packId=cardPackId(answers),kind=str(card?.expert_kind);
 if(!cardKinds(packId).includes(kind))throw new Error(`Workflow card ${str(card?.workflow_id)} names expert_kind "${kind.slice(0,60)}", not one of this pack's kinds`);
 const role=expertRole(packId,kind,{});
 if(!role)throw new Error('No expert for kind '+kind);
 const wfId=str(card?.intake_workflow),row=wfId&&wfId!==NO_INTAKE_WORKFLOW?arr(raw(answers).wf).find(w=>w?.id===wfId):null;
 const stop=row?cardStop({needed:row.needed,needed_other:row.needed_other}):null;
 const areas=cardAreas(packId,kind);
 return {workflow_id:str(card?.workflow_id),pack:packId,expert_kind:kind,
  lens:expertLens(role.role,role.process_only),
  stop:stop||ROW_TEXT.stop_ask(str(name)),
  approval:approvalPoint(answers,{family,supervisor,c5Approver}),
  areas,per_card_line:perCardLine(areas)};
}
// Every card of a written document, in rank order. sections: the merged document's sections.
export function cardFrames(sections={},answers={},family='owner',c5Approver=''){
 const inv=arr(sections['Workflow inventory']),ai=arr(sections['AI workforce blueprint']);
 return arr(sections[CARD]).map(c=>cardFrame(c,answers,{family,c5Approver,name:inv.find(r=>r?.workflow_id===c?.workflow_id)?.name,supervisor:ai.find(r=>r?.workflow_id===c?.workflow_id)?.supervisor}));
}
// The text the card frames render to, for the checks (notices and banned claims read the whole deliverable).
export const cardFramesText=frames=>frames.map(f=>[f.lens,f.stop,f.approval.line,...f.approval.acts,f.per_card_line].filter(Boolean).join('\n')).join('\n');

// ---- the card's model fields (admission) ----
// Lists inside one plain-text field are separated by " | " (fields carry no line breaks). Code numbers the steps.
export const SEP=' | ';
export const CARD_LISTS=Object.freeze({mistakes:[2,3],steps:[3,12],recommendations:[3,5]});
const items=v=>str(v).split(/\s+\|\s+/).map(s=>s.trim()).filter(Boolean);
// A step opens with who does it: "AI:" or a named role ("Office manager:"), then the action (R4c).
const WHO=/^[A-Z][\w'’&/ -]{0,40}:\s+\S/;
export const CARD_RULE=`${CARD}: one record per workflow. expert_kind is exactly one of card_context.kinds (code prints the named expert from it); intake_workflow is the id of the buyer's own workflow row (card_context.workflows) this card plans, or "${NO_INTAKE_WORKFLOW}" for a card none of their rows names. strategy: what good looks like, in words (a figure only from a cited evidence row), and how a top operator runs this work, from that expert's point of view. mistakes: the ${CARD_LISTS.mistakes.join(' to ')} mistakes most businesses make here, separated by "${SEP}". steps: ${CARD_LISTS.steps.join(' to ')} steps separated by "${SEP}", from what starts it to what it ends up as; each step opens with who does it ("AI:" or a role named in team_roles, then a colon) and names the hand-off; never number them (code numbers them). exceptions: what happens on an exception and when the AI is unsure. rhythm: who looks at what and when, day to day. one_number: the one number to watch. recommendations: ${CARD_LISTS.recommendations.join(' to ')} changes to how the work itself is done, beyond the tool, each saying what it wins, separated by "${SEP}". Never write the expert lens, a stop line, the approval point or a disclaimer: code adds them.`;
// What the writer's part calls receive and admit against: the closed kind list and the buyer's own workflow rows
// (id and name only).
export function cardContext(answers={}){
 return {kinds:cardKinds(cardPackId(answers)),workflows:arr(raw(answers).wf).filter(w=>str(w?.id)).map(w=>({id:str(w.id),name:str(w.name).slice(0,80)}))};
}
// The first refusal for one document's cards, or null. ctx: cardContext(answers), or the stored answers themselves.
export function cardIssue(rows,ctx={}){
 const c=Array.isArray(ctx?.kinds)&&Array.isArray(ctx?.workflows)?ctx:cardContext(ctx);
 const kinds=c.kinds,ids=new Set(c.workflows.map(w=>w.id));
 for(const r of arr(rows)){const w=str(r?.workflow_id);
  if(!kinds.includes(str(r?.expert_kind)))return `${CARD} ${w} expert_kind must be one of card_context.kinds`;
  const wf=str(r?.intake_workflow);if(wf!==NO_INTAKE_WORKFLOW&&!ids.has(wf))return `${CARD} ${w} intake_workflow must be one of the buyer's workflow row ids or ${NO_INTAKE_WORKFLOW}`;
  const lists=listIssue(`${CARD} ${w}`,r);if(lists)return lists;
 }
 return null;
}
// The list counts and "who does it" of one card-shaped record (a Workflow card or a full growth move), or null.
export function listIssue(label,r){
 for(const [k,[lo,hi]] of Object.entries(CARD_LISTS)){const n=items(r?.[k]).length;if(n<lo||n>hi)return `${label} ${k} needs ${lo} to ${hi} items separated by a vertical bar, got ${n}`;}
 if(items(r?.steps).some(s=>!WHO.test(s)))return `${label} steps must each open with who does it and a colon`;
 return null;
}
// The steps numbered by code, for the renderer.
export const numberedSteps=card=>items(card?.steps).map((s,i)=>`${i+1}. ${s}`);
