// Server side of the v2 intake save (functions/api/funnel/[[path]].js, POST assessment). Every caller is treated as
// lying: the v2 object is whitelisted field by field, the v1 keys the current engine reads are rebuilt here from it
// (never taken from the client), and the submit acknowledgement is recorded with a server timestamp only when the
// buyer ticked it on a real submit. A client-sent ack_record is never kept.
import {need,HttpError} from './funnel.mjs';
import {storedPurchase} from './purchase-record.mjs';
import {validateTradeAnswers,pruneStaleTrade} from './trade-step.mjs';
import {normalizeIntakeV2,missingIntakeV2,legacyProjection,IntakeError,SUBMIT_ACK,SUBMIT_ACK_VERSION,INTAKE_VERSION} from '../assets/intake-v2.js';

export function isV2Body(answers){return !!answers&&typeof answers==='object'&&answers.intake_version===INTAKE_VERSION;}

/** True when the body carries trade answers, so the route loads the order's stored question sets first. */
export const hasTradeAnswers=body=>body?.answers?.v2?.trade!==undefined&&body.answers.v2.trade!==null;
/**
 * Returns the answers object to store. Throws HttpError 400 on any invalid field or an incomplete submit.
 * tradeSets: the question sets stored for this order (server/trade-route.mjs loadTradeSets); `trade` answers are
 * checked against them (PD45), so an unknown block, set, question or choice is a 400. No sets = only the fixed
 * questions can be answered.
 */
export function buildV2Answers(body,{now=()=>new Date(),prior=null,tradeSets={}}={}){
 const raw=body?.answers||{};
 for(const k of Object.keys(raw))need(k==='intake_version'||k==='v2',400,'Invalid answers.');
 let v2;
 const checkTrade=(trade,v)=>validateTradeAnswers(pruneStaleTrade(trade,v),{v,sets:tradeSets||{}});
 try{v2=normalizeIntakeV2(raw.v2??{},{checkTrade});}catch(e){if(e instanceof IntakeError)need(false,400,e.message);throw e;}
 need(body.submit===undefined||typeof body.submit==='boolean',400,'Invalid submit flag.');
 const answers={...legacyProjection(v2),intake_version:INTAKE_VERSION,v2};
 // The purchase record is server-owned: kept from the stored answers, never taken from the client.
 const kept=storedPurchase(prior);if(kept)answers.purchase=Object.fromEntries(Object.entries(kept).filter(([,x])=>x!==undefined));
 if(body.submit===true){
  const missing=missingIntakeV2(v2);
  need(!missing.length,400,'Complete: '+missing.map(([,q])=>q).join(' • '));
  need(v2.ack===true,400,'Tick the confirmation before submitting.');
  need(body.ai_consent===true,400,'Consent to AI processing before submitting.');
  answers.ack_record={accepted_at:now().toISOString(),text:SUBMIT_ACK,text_version:SUBMIT_ACK_VERSION};
  // This intake asked the agent questions. Only the server sets it (the answers above are rebuilt from v2, so a browser
  // cannot send it): an older order has no stamp and builds the kit it always did.
  answers.agent_quiz=1;
 }
 return answers;
}

// The database keeps at most this many bytes of answers (supabase/p0-fulfillment.sql, octet_length(p_answers::text)).
export const STORED_MAX=180000;
export const TOO_LONG_TO_SAVE='Your answers are too long to save. Shorten your longest notes, then click Save again.';
/** Bytes of a value as Postgres prints it: jsonb text puts a space after every comma and colon. */
export function storedBytes(x){
 const gaps=y=>Array.isArray(y)?Math.max(0,y.length-1)+y.reduce((n,z)=>n+gaps(z),0):y&&typeof y==='object'?(k=>Math.max(0,2*k.length-1)+k.reduce((n,z)=>n+gaps(y[z]),0))(Object.keys(y).filter(z=>y[z]!==undefined)):0;
 return new TextEncoder().encode(JSON.stringify(x)).length+gaps(x);
}
/**
 * The answers as they can be stored. The engine's copy of the answers repeats the buyer's text, so a long intake can
 * outgrow the database limit (nightly check on #106). A draft then keeps the buyer's own answers without that copy
 * (it is rebuilt on every save); a submit needs the copy, so the buyer is told to shorten, by how much.
 * Call it after the safety check, which reads the whole copy.
 */
export function fitForStorage(answers,{submit=false}={}){
 const size=storedBytes(answers);if(size<=STORED_MAX)return answers;
 if(submit)throw new HttpError(400,`Your answers are about ${(Math.ceil((size-STORED_MAX)/1000)*1000).toLocaleString('en-US')} characters too long to submit. Click Save to keep your draft, then shorten your longest notes and submit again.`);
 const keep=['intake_version','buyer_family','automation_scope','tracks','v2','purchase'];
 const draft=Object.fromEntries(keep.filter(k=>answers[k]!==undefined).map(k=>[k,answers[k]]));
 need(storedBytes(draft)<=STORED_MAX,413,TOO_LONG_TO_SAVE);
 return draft;
}
