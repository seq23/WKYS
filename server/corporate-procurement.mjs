// P1.7 corporate procurement request — explicitly NOT an invoice, order, or eligibility approval.
import {need,uuid} from './funnel.mjs';
export const procurementEnabled=env=>env.SPRY_COMMERCIAL_ENABLED==='true'&&env.SPRY_CORPORATE_REQUESTS_ENABLED==='true';
export const procurementOffers=Object.freeze(['assessment','implementation','partnership']);
export const procurementScopes=Object.freeze(['personal','business','multi_venture','combined','department','division','initiative','portfolio_company']);
export const procurementRoles=Object.freeze(['authorized_signer','finance_procurement','internal_champion']);
export function validateProcurement(b,user){
 need(user?.id&&uuid.test(user.id)&&user.email_confirmed_at&&user.is_anonymous!==true,403,'A verified account is required for company procurement.');
 need(uuid.test(b.id||'')&&procurementOffers.includes(b.offer)&&procurementScopes.includes(b.scope)&&procurementRoles.includes(b.purchase_role),400,'Choose a valid offer, scope and purchasing role.');
 need(typeof b.company==='string'&&b.company.trim().length>=2&&b.company.length<=160,400,'Enter the organization requesting procurement.');
 need(typeof b.objective==='string'&&b.objective.trim().length>=20&&b.objective.length<=2000&&!/\b(?:api[_ -]?key|secret[_ -]?key|password)\s*[:=]/i.test(b.objective),400,'Describe the authorized business need without credentials.');
 need(b.no_purchase_ack===true&&b.privacy_ack===true,400,'Acknowledge privacy and that this is not a purchase or quote.');
 return {id:b.id,user_id:user.id,email:user.email.toLowerCase(),company:b.company.trim(),offer:b.offer,scope:b.scope,purchase_role:b.purchase_role,objective:b.objective.trim(),no_purchase_ack:true,privacy_ack:true};
}
export function validateProcurementDecision(b){
 need(uuid.test(b.id||'')&&Number.isSafeInteger(b.revision)&&b.revision>=1&&b.revision<=1000000,400,'Select an exact request revision.');
 need(['in_review','needs_information','declined','approved_for_discussion'].includes(b.status),400,'Invalid procurement review decision.');
 need(typeof b.note==='string'&&b.note.trim().length>=10&&b.note.length<=2000,400,'Record an actionable review explanation.');
 return {p_id:b.id,p_revision:b.revision,p_status:b.status,p_note:b.note.trim()};
}

// P4: an explicitly gated preliminary Partnership intake. Existing request and review records remain the authority.
export const partnershipIntakeEnabled=env=>procurementEnabled(env)&&env.SPRY_P4_PARTNERSHIP_INTAKE_ENABLED==='true';
export const partnershipFields=Object.freeze([['goals','Business goals and success measures'],['workflows','Priority workflows, volumes and current process'],['systems','Systems, integrations and access dependencies'],['constraints','Security, data, budget and delivery constraints'],['stakeholders','Departments, approvals and decision process']]);
export function partnershipObjective(b){
 need(b.intake&&typeof b.intake==='object'&&!Array.isArray(b.intake)&&Object.keys(b.intake).length===partnershipFields.length,400,'Complete the Partnership intake.');
 const lines=partnershipFields.map(([key,label])=>{const v=b.intake[key];need(typeof v==='string'&&v.trim().length>=20&&v.length<=350&&!/[\r\n]/.test(v)&&!/\b(?:api[_ -]?key|secret[_ -]?key|password|access[_ -]?token)\s*[:=]/i.test(v),400,'Complete '+label+' without credentials (20–350 characters).');return label+': '+v.trim();});
 need(b.discovery_ack===true,400,'Acknowledge the required discovery call.');
 return lines.join('\n');
}
export function partnershipReview(b,request,now=new Date()){
 const decision=validateProcurementDecision(b);
 if(request?.offer!=='partnership'||decision.p_status!=='approved_for_discussion')return decision;
 need(typeof request.objective==='string'&&partnershipFields.every(([,label])=>request.objective.split('\n').some(line=>line.startsWith(label+': ')&&line.length>=label.length+22)),409,'Structured Partnership intake required; request a new complete intake.');
 const date=b.discovery_date;
 need(b.discovery_completed===true&&typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date&&date<=now.toISOString().slice(0,10),400,'Record the completed discovery call date.');
 const note='Founder-attested discovery call completed '+date+'. Scope review only; no quote, agreement, charge or fulfillment authorization.\n'+decision.p_note;
 need(note.length<=2000,400,'Shorten discovery findings to fit the review record.');
 return {...decision,p_note:note};
}
