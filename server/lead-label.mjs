import {offerFacts as F} from '../assets/offer-facts.js';
// Her founder alerts name the kind of lead (her words 18 Dec 2026: "u need to clearly distinguish between leads from
// directory, blue print, OR $10K or $25K"). Keys are the stored form values pinned by scripts/form-values-test.mjs;
// the words come from the approved offer facts, so a price change shows here too.
const K=n=>'$'+n/1000+'K';
const BY_BUDGET=Object.freeze({
 'Exploring options':'Blueprint ('+F.assessment.display+') inquiry',
 '$10K initial installation':K(F.install.price)+' Transformation inquiry',
 '$30K / 90-day private engagement':K(F.engagement.price)+' Partnership inquiry'
});
export const LEAD_LOOKUP=Object.freeze(['inquiry','directory_reader']);
// lead: {budget, source} read from the contact event (no contact details); null when it could not be read.
export function leadLabel(category,lead){
 if(category==='directory_reader'||lead?.source==='directory')return 'New lead: Directory reader (free one-pager)';
 if(category==='inquiry')return 'New lead: '+(BY_BUDGET[lead?.budget]||'inquiry (offer not picked)');
 if(category==='assessment_paid')return 'Paid: Blueprint ('+F.assessment.display+')';
 if(category==='implementation_paid')return 'Paid: '+F.install.name.replace('SPRY AI ','')+' ('+K(F.install.price)+')';
 return null;
}
