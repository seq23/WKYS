// Paid TEST batch on ab3ffb2 (11 Dec 2026, $11.62): the AI provider ran out of credit on buyer 3 and the batch ran 9 more
// paid buyers into the same refusal. A run that failed on an out-of-credit provider (the job's PROVIDER_CREDIT_EXHAUSTED
// code, or the owner routes' own refusal sentence) prints one NAMED STOP line and exits 4, so a batch stops at once.
// Adding credit is hers (money); the stop only names it.
import {CREDIT_EXHAUSTED} from '../../server/funnel.mjs';
export const CREDIT_STOP_EXIT=4;
export function providerStop(message){
 const text=String(message||'');
 return /\bPROVIDER_CREDIT_EXHAUSTED\b/.test(text)||text.includes(CREDIT_EXHAUSTED)
  ?{code:CREDIT_STOP_EXIT,line:'NAMED STOP PROVIDER_CREDIT_EXHAUSTED: the AI provider account is out of credit; no further paid run until credit is added.'}
  :null;
}
