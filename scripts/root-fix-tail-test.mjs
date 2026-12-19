// The five code passes #209 left unbuilt (root fix 19 Dec 2026; her ruling: "i dont want my entire blueprint held up by
// things like this"): legal words swapped, time saved labelled, one copy of each ready-to-send text, the writing points to
// the cost table, the editor told every place a fact lives, and an unlabelled refusal rides as a note with an alert.
import assert from 'node:assert/strict';
import {swapLegalWords,labelEstimates,oneCopyMessages,pointToCostTable,cleanSections} from '../server/decided-facts.mjs';
import {claimFindings} from '../server/assessment-qa.mjs';
import {factPlaces,withPlaces} from '../server/blueprint-editor.mjs';
import {refusalClass,waivable,unlabelled} from '../server/assessment-jobs.mjs';

// 1 Legal words: every promise the red check refuses is swapped into words it accepts; a negated one keeps its meaning.
for(const t of ['guaranteed savings','Guaranteed returns','guaranteed compliance','will guarantee profits','guarantees security','risk-free pilot','zero risk','fully compliant','automatically compliant','unhackable'])
 assert.deepEqual(claimFindings(swapLegalWords(t)).filter(x=>x==='a guarantee'),[],t+' still reads as a guarantee after the swap');
assert.equal(swapLegalWords('There are no guaranteed results.'),'There are no promised results.');
assert.equal(swapLegalWords("It doesn't guarantee results."),"It doesn't promise results.");
assert.equal(swapLegalWords('It is not risk-free.'),'It is not free of risk.');
assert.equal(swapLegalWords('We guarantee compliance; it guarantees results.'),'We support compliance; it aims for results.');
// Through the cleanup pass, outside sample text only.
{const s={'Executive summary':[{strategy:'A risk-free start.'}],'Finished work':[{workflow_id:'W1',prompt:'Never say risk-free.',deliverable:'A risk-free offer.'}]};cleanSections(s);
 assert.equal(s['Executive summary'][0].strategy,'A low-risk start.');assert.equal(s['Finished work'][0].prompt,'Never say risk-free.','sample text is the buyer\'s own');}

// 3a Time saved is labelled an estimate, unless it already says estimate or aim.
assert.equal(labelEstimates('This saves about 3 hours a week.'),'This saves about 3 hours a week (estimated).');
assert.equal(labelEstimates('Frees 2-3 hrs per week (estimated).'),'Frees 2-3 hrs per week (estimated).');
assert.equal(labelEstimates('The plan aims to free 4 hours a week.'),'The plan aims to free 4 hours a week.');
{const s={'Executive summary':[{strategy:'It saves 3 hours a week.'}]};cleanSections(s);assert.equal(s['Executive summary'][0].strategy,'It saves 3 hours a week (estimated).','labelled in the cleanup pass');}
{const s={'Cost assumptions':[{workflow_id:'W1',setup_cost:'$0',recurring_cost:'$0',assumption:'saves 3 hours a week'}]};cleanSections(s);assert.equal(s['Cost assumptions'][0].assumption,'saves 3 hours a week','cost sections are code-owned');}

// 4 One copy: the Finished work text replaces a drifted Build specifications copy; other texts are left as written.
{const s={'Finished work':[{workflow_id:'W1',deliverable:'Ready-to-send text "Lead reply" Hi, thanks for asking. Book here.'}],
  'Build specifications':[{workflow_id:'W1',messages:'Ready-to-send text "Lead reply" Hi there. Book. ¦ Ready-to-send text "Nudge" Still keen?'},{workflow_id:'W2',messages:'Ready-to-send text "Lead reply" W2 own text.'}]};
 oneCopyMessages(s);
 assert.equal(s['Build specifications'][0].messages,'Ready-to-send text "Lead reply" Hi, thanks for asking. Book here. ¦ Ready-to-send text "Nudge" Still keen?','the separator between texts is kept');
 assert.ok(!/[\u0000-\u001f]/.test(s['Build specifications'][0].messages),'never a control character: the field refuses one');
 {const t={'Finished work':[{workflow_id:'W1',deliverable:'Ready-to-send text "Lead reply" Line one\nLine two'}],'Build specifications':[{workflow_id:'W1',messages:'Ready-to-send text "Lead reply" Own.'}]};
  oneCopyMessages(t);assert.equal(t['Build specifications'][0].messages,'Ready-to-send text "Lead reply" Own.','a source the field would refuse is never copied');}
 assert.equal(s['Build specifications'][1].messages,'Ready-to-send text "Lead reply" W2 own text.','another workflow\'s text is its own');}

// 3b The writing points to the cost table after a figure that is a cost field, once per field.
{const s={'Cost assumptions':[{workflow_id:'W1',setup_cost:'$0',recurring_cost:'$20/month per seat'}],'Executive summary':[{strategy:'Use ChatGPT Plus at $20/month per seat to draft. $20 again.'}],'Workflow card':[{workflow_id:'W1',steps:'Pay $35 for the add-on.'}]};
 pointToCostTable(s);pointToCostTable(s);
 assert.equal(s['Executive summary'][0].strategy,'Use ChatGPT Plus at $20/month per seat (see Cost assumptions) to draft. $20 again.');
 assert.equal(s['Workflow card'][0].steps,'Pay $35 for the add-on.','a figure that is no cost field is left for the checks');}

// 2 Where a fact lives: code lists every record and field holding a quoted text, a dollar figure or an evidence product.
{const sections={'Executive summary':[{strategy:'Send the Lead reply via Zapier'}],'Cost assumptions':[{workflow_id:'W1',recurring_cost:'$20/month'}],Architecture:[{workflow_id:'W1',system:'Sheets only'}]};
 const f={section:'Global',issue:'The plan says "Lead reply" goes out at $20 via Zapier.'};
 assert.deepEqual(factPlaces(f,sections,[{product:'Zapier'}]),['Executive summary#1 strategy','Cost assumptions#1 recurring_cost']);
 assert.deepEqual(withPlaces([{section:'Architecture',issue:'Too vague.'}],sections,[]),[{section:'Architecture',issue:'Too vague.'}],'a finding naming no fact gets no list');}

// 5 Unlabelled: a fixed sentence of ours no table names is a waivable note marked unlabelled; faults stay unfinished.
assert.deepEqual(refusalClass('SOME_NEW_DRAFT_RULE'),{level:'note',owner:'writer',unlabelled:true});assert.ok(waivable('SOME_NEW_DRAFT_RULE'));
for(const c of ['PROCESSING_TYPEERROR','QUALITY_OR_PROCESSING_FAILURE','BACKEND_REJECTED_500','REVIEW_INVALID_JSON','PUBLICATION_CHECKS_FAILED','QA_FINANCIAL_BOUNDARY','QA_CREDENTIAL_PATTERN','QA_UNSAFE_TEXT'])
 assert.ok(!unlabelled(c)&&!refusalClass(c).unlabelled,c+' is never an unlabelled note');
assert.equal(refusalClass('QA_UNSAFE_TEXT').level,'unfinished','markup stays a hard stop');assert.equal(refusalClass('QA_CREDENTIAL_PATTERN').level,'secret');

console.log('ROOT_FIX_TAIL_PASS: legal words swapped, time saved labelled, one copy per text, cost-table pointers, fact places, unlabelled = note + alert.');
