// Declared, consented acquisition context. No inferred identity, browsing beacon,
// anonymous tracking, freehand notes, private diagnostic data or payment authority.
import {scopes,buyers} from '../assets/assessment-questions.js';
import {HttpError} from './funnel.mjs';
const cases=new Set(['overview','solo-consultant','personal-planning','multi-startup-operator','combined-executive']);
export const sampleEngagementEnabled=env=>env.SPRY_FUNNEL_ENABLED==='true'&&env.SPRY_COMMERCIAL_ENABLED==='true'&&env.SPRY_ACQUISITION_ENGAGEMENT_ENABLED==='true';
export function cleanAcquisitionContext(value){
 if(value==null)return null;
 if(!value||typeof value!=='object'||Array.isArray(value)||!Object.hasOwn(scopes,value.scope)||!Object.hasOwn(buyers,value.buyer))throw new HttpError(400,'Choose a valid scope and role.');
 return {scope:value.scope,buyer:value.buyer};
}
export function cleanSampleRequest(b){
 if(b?.marketing!==true||b?.consent!==true||!cases.has(b.sample_case))throw new HttpError(400,'Choose a preview and explicitly request email follow-up.');
 return {kind:'requested_preview_followup',case:b.sample_case};
}
