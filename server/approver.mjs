// One word for the person who gives the final yes (owner ruling 27 Dec 2026, docs/P1-DECISION-DELIVERABLES.md): every
// page, rule, sheet, slide and handoff line says "the Approver"; who that is stands in one list (card-parts approverList),
// near the front of the Blueprint and once in the kit's setup file. The person who does the work keeps their title. A
// business of one is "you" and has no list.
import {soloBuyer} from './buyer-voice.mjs';

export const APPROVER='the Approver';
// Printed where the buyer did not say who approves: a blank to fill in, never a guess and never the workflow's owner.
export const UNNAMED='you choose ______';
export const LIST_TITLE='Who says yes';
// The writer writes this where the intake names nobody for the yes; code then prints the blank, never a guess.
export const NOT_NAMED='not named';
export const namedApprover=x=>{const s=String(x??'').trim();return s.toLowerCase()===NOT_NAMED?'':s;};
// What the writer is told (shared and part calls, inside DECIDED_RULE).
export const APPROVER_RULE=' ONE WORD FOR THE YES: in every sentence, message, prompt, step and sheet heading you write, the person who gives the final yes is "the Approver", never a job title or a name ("Nothing is sent until the Approver says yes"; "Approver sign-off"). Only the yes is renamed: the person who does or checks the work keeps their title, and a title that is not giving a yes stays ("the finance lead reviews margins"). Who the Approver is stays in decisions, as before: c5_approver, each workflow\'s approver and each c5_approvals who carry the real role, and code prints them once, in one list near the front, so no section lists them. Where the intake does not say who gives a yes, write "not named" in that decisions field, never a guess and never the workflow\'s owner; prose still says "the Approver". A business of one writes "you" and "your yes", never "the Approver".';
export const oneBuyer=(family,answers=null)=>family==='solo'||family==='personal'||soloBuyer(answers);
export const yesOf=(family,answers=null)=>oneBuyer(family,answers)?'your yes':"the Approver's yes";
export const approverWord=(family,answers=null)=>oneBuyer(family,answers)?'you':APPROVER;
export const startSentence=s=>s?s[0].toUpperCase()+s.slice(1):s;
