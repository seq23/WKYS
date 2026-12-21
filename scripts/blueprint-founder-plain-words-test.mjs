// Plain-words helpers for the founder approval screen: every flag, status and figure reads as a sentence, never a code.
import assert from 'node:assert/strict';
import {plainFlag,ackLine,deliverySentence,economicsSentence,customerRevisionNote,callsLine,previewFailure,pushReadiness,legalLineRows} from '../assets/founder-plain-words.js';
import {intakeSummary,notSureLabels} from '../assets/intake-v2.js';
import {readFileSync} from 'node:fs';

const RAW=/\b[A-Z]{3,}_[A-Z_]{2,}\b|\bc\d+\b|\{"|\d{4}-\d{2}-\d{2}T/;
const flag=plainFlag({kind:'flag',text:'MAIN_READ_LONG: c8, c12',where:'Executive summary'});
assert.ok(flag.what&&flag.fix&&flag.where==='Executive summary');
for(const v of [flag.what,flag.fix])assert.ok(!RAW.test(v),`raw code in "${v}"`);
const unknown=plainFlag({kind:'flag',text:'SOME_NEW_CODE: c3',where:'Plan'});
assert.ok(unknown.what&&unknown.fix,'an unknown flag still gets a what and a what-to-do');
assert.ok(plainFlag({kind:'red_flag',text:'PRIVACY_LEAK: x'}).fix.length>10);

assert.equal(ackLine({accepted_at:'2026-12-20T04:38:00Z',text_version:'submit-ack-2026-12-11-ai-planning'}),'Ticked 19 Dec, 10:38 PM CT (terms of 11 Dec)');
assert.equal(ackLine(null),'Not yet ticked');

const nq=deliverySentence({state:'not_queued'});assert.equal(nq.canRetry,true);assert.match(nq.text,/no delivery email was ever queued/);
{const at=Date.parse('2026-12-21T18:30:44Z'),dv={state:'not_queued',published_at:'2026-12-21T18:30:44Z'};const w=deliverySentence(dv,at+60000);assert.equal(w.canRetry,false,'just published: no second copy is offered');assert.match(w.text,/within a few minutes/);assert.equal(deliverySentence(dv,at+11*60000).canRetry,true,'ten minutes on, a missing email is said and can be sent');}
const np=deliverySentence({state:'not_published_or_correction_pending'});assert.equal(np.canRetry,false);
const failed=deliverySentence({state:'failed',attempts:3});assert.match(failed.text,/after 3 tries/);
assert.equal(deliverySentence(null).canRetry,false,'an unreadable status never offers a resend');
for(const s of [nq,np,failed])assert.ok(!RAW.test(s.text),s.text);

assert.match(economicsSentence({route:'COST_EVIDENCE_MISSING'}),/does not stop approval/);
assert.match(economicsSentence(null),/does not stop approval/);

assert.equal(customerRevisionNote({assessment_revision:23}),null,'23 draft attempts is not a customer revision');
assert.match(customerRevisionNote({change_note:'Client revision requested: shorter'}),/^Client revision requested/);
assert.match(customerRevisionNote({history:[{change_note:'x'},{change_note:'Client revision requested: y'}]}),/y$/);
assert.equal(customerRevisionNote(null),null);

assert.match(callsLine({used:12,limit:null,left:null}),/used 12 AI calls/);assert.doesNotMatch(callsLine({used:12}),/\bof\b/);
assert.match(callsLine({used:null}),/not recorded/);

assert.match(previewFailure(502,{error:'Preview failed (Renderer said: slide 3 missing)'}),/Renderer said: slide 3 missing/);
assert.match(previewFailure(500,null),/500/);

assert.match(pushReadiness({digest:{blocking:[1,2]}},'ready_for_founder_review').text,/Approve is locked: 2 flags to clear/);
assert.match(pushReadiness({error:'x'},'ready_for_founder_review').text,/locked/,'a failed digest read keeps Approve locked');
assert.deepEqual(legalLineRows({fired:{money:2,none:0}},{money:'Money'}),[{id:'money',label:'Money',count:2}]);

// Intake summary: the buyer's typed figures, never 0 h from "Not sure" workflows.
const fx=JSON.parse(readFileSync(new URL('./fixtures/intake-v2/buyer-solo-v2.json',import.meta.url),'utf8'));
const answers={intake_version:2,v2:fx.v2,finance_total_hours_week:'95',finance_eligible_hours_week:'39.5',finance_hourly_value_usd:'21'};
const sum=intakeSummary(answers);
assert.equal(sum.figures_from,'typed');assert.equal(sum.hours_week,95);assert.equal(sum.value_week_usd,830);
assert.ok(!sum.not_sure_labels.some(l=>RAW.test(l)),'Not-sure labels are plain words');
assert.ok(Array.isArray(notSureLabels({})));
console.log('BLUEPRINT_FOUNDER_PLAIN_WORDS_UNIT_PASS');
