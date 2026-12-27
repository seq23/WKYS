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
import {ALL_FIELDS,LOCKED_APPROVAL,approvalsOf,optionsFor,typeOf,INSIDE_COMPANY_TYPES} from '../assets/intake-v2.js';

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
// Who signs off: the buyer for a solo or personal plan; otherwise the approver the plan decided once (decided-facts.mjs).
// With no decision (a draft from before it existed) the line names no role: who checks an AI's daily work (the AI
// workforce blueprint supervisor) is not who holds the buyer's approvals, so it is never read as the approver.
export function approverFor(family,approver=''){
 if(family==='solo'||family==='personal')return 'You';
 return str(approver)||(family==='multi_venture'?'The founder':family==='owner'?'The owner':'The designated approver');
}
// A multi-venture buyer's own sign-off answer for each venture (intake mv3 "Per venture, who signs off"), in their words.
// Multi-venture free run of 15 Dec 2026: every growth move printed the plan-wide "Founder and COO approves", while the
// buyer had answered that the COO approves only what goes to Loop Labs investors and they alone approve Fieldnote's
// sponsor replies and prices. ventures: one name, or the in-scope ventures for a move shared by all of them.
export function ventureSignoffs(answers,ventures=[]){
 const v=raw(answers);if(typeOf(v)!=='multi_venture')return [];
 const want=[].concat(ventures).map(x=>str(x).toLowerCase()).filter(Boolean);
 return arr(v.mv3).filter(r=>str(r?.signoff)&&want.includes(str(r?.nick).toLowerCase())).map(r=>({venture:str(r.nick),signoff:str(r.signoff)}));
}
// Who approves each kind of item (free run of 18 Dec 2026: one approver per workflow printed the Team lead for customer
// messages, spending over $5,000 and refunds, while the buyer had said the COO owns wording and spend and Team leads
// only refunds over USD 100). approvals: decisions.c5_approvals, each group {who, touches:[labels]}; it is used only when
// its groups cover every label of the buyer's approvals answer exactly once, else the single approver line prints.
export function approvalGroups(answers,approvals){
 const labels=approvalLabels(answers),groups=arr(approvals).filter(g=>str(g?.who)&&arr(g?.touches).length);
 const used=groups.flatMap(g=>arr(g.touches).map(str));
 return groups.length&&used.length===labels.length&&labels.every(l=>used.includes(l))?groups.map(g=>({who:str(g.who),touches:arr(g.touches).map(str)})):null;
}
export function approvalPoint(answers,{family,approver,venture=null,approvals=null}={}){
 const labels=approvalLabels(answers),spend=Number(raw(answers).c5_spend_over);
 // With no amount answered, the line says who sets the limit: "Spending over an amount" read as a blank left in.
 const shown=(l,by)=>l!=='Spending over an amount'?l:Number.isFinite(spend)&&spend>0?`spending over $${spend.toLocaleString('en-US')}`:`spending over a limit ${/^you$/i.test(by)?'you set':`set by ${by}`}`;
 // Multi-venture: the C5 answer is the buyer's own OK; each venture's own answer says who else signs off, and for what.
 // Code prints that answer word for word and never the plan-wide approver in its place.
 const own=family==='multi_venture'&&venture?ventureSignoffs(answers,venture):[];
 const who=own.length?'You':approverFor(family,approver);
 const groups=!own.length&&family!=='solo'&&family!=='personal'?approvalGroups(answers,approvals):null;
 // "must" takes no verb ending, so one sentence is right for one person and for "Team leads" (free run 27 Dec 2026).
 // Published reports keep their stored frames, so only newly made Blueprints read this.
 const verb=w=>/^you$/i.test(w)?'approve':'must approve';
 if(groups&&groups.length>1)return {who:groups.map(g=>g.who).join('; '),line:groups.map(g=>`${g.who} ${verb(g.who)} before any step goes ahead that touches: ${g.touches.map(t=>shown(t,g.who)).join('; ')}.`).join(' '),acts:actLines(answers),locked:LOCKED_APPROVAL};
 const one=groups?.[0]?.who||who;
 return {who:one,line:`${one} ${verb(one)} before any step goes ahead that touches: ${labels.map(l=>shown(l,one)).join('; ')}.`+own.map(o=>` For ${o.venture} you answered: "${o.signoff}".`).join(''),acts:actLines(answers),locked:LOCKED_APPROVAL};
}

// The stop line the buyer's own picks on this card's intake row give (null when they say nothing, so the check question stands).
export function rowStop(card,answers={}){
 const wfId=str(card?.intake_workflow),row=wfId&&wfId!==NO_INTAKE_WORKFLOW?arr(raw(answers).wf).find(w=>w?.id===wfId):null;
 return row?cardStop({needed:row.needed,needed_other:row.needed_other,starts:row.starts,ends:row.ends,o_after_hours:row.o_after_hours}):null;
}
// One card's code parts. card: the model's Workflow card record; name: the workflow's name in Workflow inventory;
// approver: who the plan decided signs off for this workflow; family: buyerFamily(answers).
export function cardFrame(card,answers={},{name='',approver='',family='owner',approvals=null}={}){
 const packId=cardPackId(answers),kind=str(card?.expert_kind);
 if(!cardKinds(packId).includes(kind))throw new Error(`Workflow card ${str(card?.workflow_id)} names expert_kind "${kind.slice(0,60)}", not one of this pack's kinds`);
 const role=expertRole(packId,kind,{inside:INSIDE_COMPANY_TYPES.includes(typeOf(raw(answers)))});
 if(!role)throw new Error('No expert for kind '+kind);
 const wfId=str(card?.intake_workflow),row=wfId&&wfId!==NO_INTAKE_WORKFLOW?arr(raw(answers).wf).find(w=>w?.id===wfId):null;
 const stop=rowStop(card,answers);
 const areas=cardAreas(packId,kind);
 return {workflow_id:str(card?.workflow_id),pack:packId,expert_kind:kind,
  lens:expertLens(role.role,role.process_only),
  stop:stop||ROW_TEXT.stop_ask(str(name)),
  approval:approvalPoint(answers,{family,approver,approvals,venture:str(row?.venture)||null}),
  areas,per_card_line:perCardLine(areas)};
}
// Every card of a written document, in rank order. sections: the merged document's sections; decisions: the plan's one
// record of shared facts, whose approver for each workflow is the one its card prints.
export function cardFrames(sections={},answers={},family='owner',decisions=null){
 const inv=arr(sections['Workflow inventory']),decided=arr(decisions?.workflows);
 return arr(sections[CARD]).map(c=>cardFrame(c,answers,{family,name:inv.find(r=>r?.workflow_id===c?.workflow_id)?.name,approver:decided.find(w=>w?.workflow_id===c?.workflow_id)?.approver||decisions?.c5_approver,approvals:decisions?.c5_approvals}));
}
// The text the card frames render to, for the checks (notices and banned claims read the whole deliverable).
export const cardFramesText=frames=>frames.map(f=>[f.lens,f.stop,f.approval.line,...f.approval.acts,f.per_card_line].filter(Boolean).join('\n')).join('\n');

// ---- the card's model fields (admission) ----
// The writer returns each list as a JSON array of strings, so a step may hold a pipe table or a formula (trial 15 Dec 2026,
// K8: a step quoting "| a | b |" was split into fake steps and the card refused). Code stores the list in one plain-text
// field joined by LIST_SEP, a mark the writer never types (any inside an item is turned into "|" first). Lists stored
// before then were joined by " | " and still read. Code numbers the steps.
export const LIST_SEP=' ¦ ';
export const LIST_FIELDS=Object.freeze(['mistakes','steps','recommendations']);
export const CARD_LISTS=Object.freeze({mistakes:[2,3],steps:[3,12],recommendations:[3,5]});
// v8 (panel D-N2, 16 Dec 2026): a step comes back as {who, action} and code writes "Who: action", so no step can lose its
// opener (4 buyers' runs were refused on a step that did not open with who does it, 15 Dec 2026).
const stepText=x=>x&&typeof x==='object'&&!Array.isArray(x)?(str(x.who)?`${str(x.who).replace(/[:\s]+$/,'')}: ${str(x.action)}`:str(x.action)):str(x);
export const listItems=v=>(Array.isArray(v)?v.map(stepText):str(v).includes('¦')?str(v).split('¦'):str(v).split(/\s+\|\s+/)).map(s=>s.trim()).filter(Boolean);
export const joinList=v=>listItems(Array.isArray(v)?v.map(x=>stepText(x).replace(/¦/g,'|')):v).join(LIST_SEP);
const items=listItems;
// A step opens with who does it: "AI:" or a named role ("Office manager:"), then the action (R4c).
const WHO=/^[A-Z][\w'’&/ -]{0,40}:\s+\S/;
// A bare fill-in slot ("[paste the returns policy text]", "[...]", "{{name}}"): the published Blueprint never carries
// one outside the paste-each-run prompt templates (assessment-qa TEMPLATE_PLACEHOLDER). The card and growth calls refuse
// it at admission so the writer rewrites it inside its own three strikes (K11, trial run 2, 15 Dec 2026).
export const BARE_SLOT=/\[\s*(?:\.{3}|\u2026)\s*\]|\[\s*(?:insert|paste|add|tbd|todo|fill in)\b[^\]]{0,60}\]|\{\{[^}]{1,60}\}\}/i;
export const NO_SLOTS='Never write a bracketed fill-in slot such as [paste the policy text] or [...] or {{name}}: say it in plain words (for example "paste the current returns policy into the reply").';
export function slotIssue(label,r){
 for(const [k,v] of Object.entries(r||{})){const vals=Array.isArray(v)?v:[v];
  const hit=vals.find(x=>typeof x==='string'&&BARE_SLOT.test(x));
  if(hit)return `${label} ${k} holds a bracketed fill-in slot ${hit.match(BARE_SLOT)[0]}; write it in plain words with no brackets`;}
 return null;
}
export const CARD_RULE=`${CARD}: one record per workflow. expert_kind is exactly one of card_context.kinds (code prints the named expert from it; "reviews and reputation" means public reviews and ratings only, so a claim, dispute or damage file is never that kind); intake_workflow is the id of the buyer's own workflow row (card_context.workflows) this card plans, or "${NO_INTAKE_WORKFLOW}" for a card none of their rows names. strategy: what good looks like, in words (a figure only from a cited evidence row), and how a top operator runs this work, from that expert's point of view. mistakes: the ${CARD_LISTS.mistakes.join(' to ')} mistakes most businesses make here, as a JSON array of strings, one item each. steps: ${CARD_LISTS.steps.join(' to ')} steps as a JSON array of objects {"who":"<AI or a role named in team_roles>","action":"<what they do and the hand-off>"}, one per step, from what starts it to what it ends up as (code writes each as who, a colon, then the action); never number them (code numbers them). exceptions: what happens on an exception and when the AI is unsure. rhythm: who looks at what and when, day to day. one_number: the one number to watch. recommendations: ${CARD_LISTS.recommendations.join(' to ')} changes to how the work itself is done, beyond the tool, each saying what it wins, as a JSON array of strings, one item each. Never write the expert lens, a stop line, the approval point or a disclaimer: code adds them.`+' '+NO_SLOTS;
// What the writer's part calls receive and admit against: the closed kind list and the buyer's own workflow rows
// (id and name only).
export function cardContext(answers={}){
 return {kinds:cardKinds(cardPackId(answers)),workflows:arr(raw(answers).wf).filter(w=>str(w?.id)).map(w=>({id:str(w.id),name:str(w.name).slice(0,80)}))};
}
// The first refusal for one document's cards, or null. ctx: cardContext(answers), or the stored answers themselves.
// soft (her ruling 15 Dec 2026, three strikes): when given an array, a list-count or who-does-it slip is pushed there as
// {section,issue} and the check goes on, so a draft past its rewrites is held with a founder flag, never failed.
export function cardIssue(rows,ctx={},soft=null){
 const c=Array.isArray(ctx?.kinds)&&Array.isArray(ctx?.workflows)?ctx:cardContext(ctx);
 const kinds=c.kinds,ids=new Set(c.workflows.map(w=>w.id));
 for(const r of arr(rows)){const w=str(r?.workflow_id);
  if(!kinds.includes(str(r?.expert_kind)))return `${CARD} ${w} expert_kind must be one of card_context.kinds`;
  const wf=str(r?.intake_workflow);if(wf!==NO_INTAKE_WORKFLOW&&!ids.has(wf))return `${CARD} ${w} intake_workflow must be one of the buyer's workflow row ids or ${NO_INTAKE_WORKFLOW}`;
  const slot=slotIssue(`${CARD} ${w}`,r);if(slot)return slot;
  const lists=listIssue(`${CARD} ${w}`,r);if(lists){if(soft){soft.push({section:CARD,issue:lists});continue;}return lists;}
 }
 return null;
}
// The list counts and "who does it" of one card-shaped record (a Workflow card or a full growth move), or null.
export function listIssue(label,r){
 for(const [k,[lo,hi]] of Object.entries(CARD_LISTS)){const n=items(r?.[k]).length;if(n<lo||n>hi)return `${label} ${k} needs ${lo} to ${hi} items (a JSON array, one item each), got ${n}`;}
 if(items(r?.steps).some(s=>!WHO.test(s)))return `${label} steps must each give who does it: {"who":"AI or a team role","action":"..."}`;
 return null;
}
// The steps numbered by code, for the renderer.
export const numberedSteps=card=>items(card?.steps).map((s,i)=>`${i+1}. ${s}`);
