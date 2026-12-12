// Server side of the v2 intake save (functions/api/funnel/[[path]].js, POST assessment). Every caller is treated as
// lying: the v2 object is whitelisted field by field, the v1 keys the current engine reads are rebuilt here from it
// (never taken from the client), and the submit acknowledgement is recorded with a server timestamp only when the
// buyer ticked it on a real submit. A client-sent ack_record is never kept.
import {need} from './funnel.mjs';
import {storedPurchase} from './purchase-record.mjs';
import {normalizeIntakeV2,missingIntakeV2,legacyProjection,IntakeError,SUBMIT_ACK,SUBMIT_ACK_VERSION,INTAKE_VERSION} from '../assets/intake-v2.js';

export function isV2Body(answers){return !!answers&&typeof answers==='object'&&answers.intake_version===INTAKE_VERSION;}

/** Returns the answers object to store. Throws HttpError 400 on any invalid field or an incomplete submit. */
export function buildV2Answers(body,{now=()=>new Date(),prior=null}={}){
 const raw=body?.answers||{};
 for(const k of Object.keys(raw))need(k==='intake_version'||k==='v2',400,'Invalid answers.');
 let v2;
 try{v2=normalizeIntakeV2(raw.v2??{});}catch(e){if(e instanceof IntakeError)need(false,400,e.message);throw e;}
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
 }
 return answers;
}
