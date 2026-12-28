// One word for the person who gives the final yes (owner ruling 27 Dec 2026, docs/P1-DECISION-DELIVERABLES.md): every
// page, rule, sheet, slide and handoff line says "the Approver"; who that is stands in one list (card-parts approverList),
// near the front of the Blueprint and once in the kit's setup file. The person who does the work keeps their title. A
// business of one is "you" and has no list.
import {soloBuyer} from './buyer-voice.mjs';

export const APPROVER='the Approver';
// Printed where the buyer did not say who approves: a blank to fill in, never a guess and never the workflow's owner.
export const UNNAMED='you choose ______';
export const LIST_TITLE='Who says yes';
export const oneBuyer=(family,answers=null)=>family==='solo'||family==='personal'||soloBuyer(answers);
export const yesOf=(family,answers=null)=>oneBuyer(family,answers)?'your yes':"the Approver's yes";
export const approverWord=(family,answers=null)=>oneBuyer(family,answers)?'you':APPROVER;
export const startSentence=s=>s?s[0].toUpperCase()+s.slice(1):s;
