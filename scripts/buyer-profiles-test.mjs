import assert from 'node:assert/strict';
import {buyerProfiles,profileAnswers} from './activation/p0-quality-profiles.mjs';
import {researchEvidenceOk} from './e2e/research-evidence.mjs';
// Each buyer TEST profile carries the business name a real buyer types at checkout (cover and handoff show it).
for(const p of buyerProfiles){assert.ok(p.company&&p.company.length>2,p.id+' has a company');assert.doesNotMatch(p.company,/WKYS|acceptance|synthetic/i,p.id+' company reads like a real buyer');}
assert.equal(new Set(buyerProfiles.map(p=>p.company)).size,buyerProfiles.length,'one company per profile');
// A solo buyer counts ALL recurring admin (her bar, 10 Dec 2026): the eligible hours a week equal the weekly hours of every
// admin workflow the intake names (month-end chasing, reconciliation and close, invoicing, client email), never one alone.
{const a=profileAnswers(buyerProfiles.find(p=>p.id==='buyer-solo'));const weekly=[...a.workflows.matchAll(/(\d+(?:\.\d+)?) hours? a week(?! in all)/g)].reduce((n,m)=>n+Number(m[1]),0);
 assert.ok(/reconcil/i.test(a.workflows)&&/invoic/i.test(a.workflows)&&/client email/i.test(a.workflows),'solo workflows cover all recurring admin');
 assert.equal(Number(a.finance_eligible_hours_week),weekly,'solo eligible hours a week are the sum of every admin workflow ('+weekly+')');}
const list={provenance:{source_type:'dated_price_list'}},scraped={provenance:{source_type:'catalog_page'}};
assert.equal(researchEvidenceOk(0,[list]),true,'price-list evidence needs no scrape');
assert.equal(researchEvidenceOk(1,[list,scraped]),true);
assert.equal(researchEvidenceOk(0,[scraped]),false,'a scraped row needs a call');
assert.equal(researchEvidenceOk(1,[]),false,'no evidence is refused');
assert.equal(researchEvidenceOk(4,[scraped]),false,'more than 3 calls is refused');
console.log('PASS buyer profiles and research evidence');
