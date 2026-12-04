import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {contractLibrary} from '../server/contract-library.mjs';
const root=new URL('../',import.meta.url);
const entity='Redwood Reserve Holdings LLC';
for(const file of ['terms.html','privacy.html','refund-policy.html']){
 const html=readFileSync(new URL(file,root),'utf8');
 assert(html.includes(entity)&&html.includes('Spry Labs'),file+' must identify the true operating legal entity');
}
assert(contractLibrary.every(d=>d.body.includes('Redwood Reserve Holdings LLC d/b/a Spry Labs')),'all customer and subcontractor contract templates must identify the principal');
assert.equal(contractLibrary.length,21,'Preserve every historical contract type');
assert(contractLibrary.every(d=>!/[{][{]|[}][}]/.test(d.body)),'Contract library must have no template tokens or missing clauses');
assert(contractLibrary.every(d=>d.body.includes('State of Tennessee')&&d.body.includes('Shelby County')),'Every contract must set one chosen law and forum');
assert(contractLibrary.every(d=>d.body.length>=1000),'Every contract needs substantive, not placeholder, language');
assert(contractLibrary.filter(d=>d.kind.startsWith('agency-')).every(d=>d.body.includes('CYBERSECURITY')&&d.body.includes('AGENCY LIABILITY')),'Agency contracts need incident and liability clauses');
for(const kind of ['website-terms','assessment','customer-msa','implementation-sow','private-engagement-sow'])assert(contractLibrary.find(d=>d.kind===kind)?.body.includes('LIMITATION OF LIABILITY'),'Customer agreement missing liability clause: '+kind);
assert(contractLibrary.every(d=>d.draft_status==='COUNSEL_REVIEW_REQUIRED'),'No unreviewed agreement can claim legal signoff');
const shell=readFileSync(new URL('site/render.mjs',root),'utf8');
assert(shell.includes('Redwood Reserve Holdings LLC d/b/a Spry Labs'),'footer lacks legal identity');
console.log('P1.7 legal identity, Tennessee forum, complete unfilled-field-free contract library: PASS');
