import assert from 'node:assert/strict';
import {buyerProfiles,profileAnswers} from './activation/p0-quality-profiles.mjs';
import {researchEvidenceOk} from './e2e/research-evidence.mjs';
// Each buyer TEST profile carries the business name a real buyer types at checkout (cover and handoff show it).
for(const p of buyerProfiles){assert.ok(p.company&&p.company.length>2,p.id+' has a company');assert.doesNotMatch(p.company,/WKYS|acceptance|synthetic/i,p.id+' company reads like a real buyer');}
assert.equal(new Set(buyerProfiles.map(p=>p.company)).size,buyerProfiles.length,'one company per profile');
// The solo intake asks hours a week: eligible hours a week times 4 must not exceed the month-end hours the workflow states.
{const a=profileAnswers(buyerProfiles.find(p=>p.id==='buyer-solo'));const month=Number(/(\d+) hours every month-end/.exec(a.workflows)?.[1]);assert.ok(month>0,'solo workflow states its month-end hours');assert.ok(Number(a.finance_eligible_hours_week)*4<=month+1,'solo weekly eligible hours match the month-end hours');}
const list={provenance:{source_type:'dated_price_list'}},scraped={provenance:{source_type:'catalog_page'}};
assert.equal(researchEvidenceOk(0,[list]),true,'price-list evidence needs no scrape');
assert.equal(researchEvidenceOk(1,[list,scraped]),true);
assert.equal(researchEvidenceOk(0,[scraped]),false,'a scraped row needs a call');
assert.equal(researchEvidenceOk(1,[]),false,'no evidence is refused');
assert.equal(researchEvidenceOk(4,[scraped]),false,'more than 3 calls is refused');
console.log('PASS buyer profiles and research evidence');
