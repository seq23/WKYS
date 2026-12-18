// Her rulings 18 Dec 2026 (WKYS brain): (1) the intake proves we understand the business before showing what we build:
// customers, offers and how the money comes in are asked of every business buyer, website or not, and the Blueprint opens
// by playing them back; (2) a buyer who does not know gets a suggestion from Alex, marked as ours until they edit it.
import assert from 'node:assert/strict';
import {ALL_FIELDS,visibleFields,shown,requiredFor,normalizeIntakeV2,legacyProjection,answerContext,SUGGEST_FIELDS,missingIntakeV2} from '../assets/intake-v2.js';
import {understandBusiness,UNDERSTAND_TITLE,SUGGESTED_MARK} from '../server/understand-business.mjs';
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {questionCatalogForContext,buildCoachPrompt} from '../server/intake-coach.mjs';
import {fixturePublication,fixtureAnswers} from './render-fixture-data.mjs';

const BUSINESS=['owner','solo','champion','division','pe','combined','multi_venture','functional'];
const ids=t=>visibleFields(t).map(f=>f.id);
// 1. Every business buyer is asked the three understanding questions; a household and the inside-company IT/AI leads are not.
for(const t of BUSINESS.filter(t=>ids(t).includes('channels')))for(const id of ['biz_customers','site_services','top_offer','money_mix'])
 assert.ok(ids(t).includes(id),`${t} is asked ${id}`);
for(const id of ['biz_customers','top_offer','money_mix'])assert.ok(!ids('individual').includes(id),'a household is not asked '+id);
// 2. "What you sell" no longer waits on a website: shown with no site, required only when there is a site.
const svc=ALL_FIELDS.get('site_services');
for(const site_has of ['no_need','want','yes',undefined])assert.ok(shown(svc,{c1:'owner',site_has}),'services shown when site_has='+site_has);
assert.equal(requiredFor(svc,{c1:'owner',site_has:'no_need'}),false);assert.equal(requiredFor(svc,{c1:'owner',site_has:'yes'}),true);
assert.ok(!missingIntakeV2({c1:'owner',site_has:'no_need'}).some(([k])=>k==='site_services'),'optional with no site');
assert.deepEqual(svc.cols.map(c=>c[0]),['item','price'],'each offer can carry a rough price');

// 3. suggested: only text questions Alex can draft, only kept while answered; anything else is refused.
const base={c1:'owner',c1b:'home_services',biz_customers:'Homeowners in older houses who want it fixed today',top_offer:'Maintenance plans'};
assert.deepEqual(normalizeIntakeV2({...base,suggested:['top_offer','biz_customers']}).suggested,['top_offer','biz_customers']);
assert.deepEqual(normalizeIntakeV2({...base,top_offer:undefined,suggested:['top_offer','biz_customers']}).suggested,['biz_customers'],'an emptied answer drops its mark');
assert.equal(normalizeIntakeV2({...base,suggested:['top_offer']}).suggested.length,1);
assert.throws(()=>normalizeIntakeV2({...base,suggested:['money_mix']}),/suggested/,'a pick is never an Alex draft');
assert.throws(()=>normalizeIntakeV2({...base,suggested:'top_offer'}),/suggested/);
assert.ok(SUGGEST_FIELDS.includes('biz_customers')&&SUGGEST_FIELDS.includes('c4_line')&&!SUGGEST_FIELDS.includes('c1'));

// 4. The writer reads the answers, and reads a suggested one as not confirmed.
const proj=legacyProjection(normalizeIntakeV2({...base,money_mix:'repeat',site_services:[{item:'AC repair',price:'$350'}],suggested:['top_offer']}));
assert.match(proj.profile,/best customers: who they are and why they pick you: Homeowners in older houses/i);
assert.match(proj.profile,/AC repair \/ \$350/);assert.match(proj.profile,/Maintenance plans \(suggested by our AI, not confirmed by them\)/);
assert.doesNotMatch(proj.profile,/Homeowners in older houses who want it fixed today \(suggested/,'only the suggested answer is marked');

// 5. The playback: their words, in order, marked where we suggested, nothing invented; a household gets none.
const u=understandBusiness({...base,c1b_sub:'hvac',money_mix:'repeat',site_services:[{item:'AC repair',price:'$350'},{item:'Tune-ups'}],suggested:['top_offer']});
assert.deepEqual(u.rows.map(r=>r.label),['Your business','Your best customers','What you sell','What earns the most','Where the money comes from']);
assert.equal(u.rows[2].text,'AC repair at $350; Tune-ups');assert.equal(u.rows.find(r=>r.suggested).label,'What earns the most');
assert.deepEqual(u.missing,[]);
assert.equal(understandBusiness({c1:'individual'}),null);
assert.deepEqual(understandBusiness({c1:'owner',c1b:'home_services'}).missing,['Your best customers','What you sell'],'a gap is named, never filled');
assert.deepEqual(understandBusiness({c1:'owner',biz_customers:'not_sure'}).rows,[],'"not sure" prints nothing');

// 6. The Blueprint opens with it, before the executive summary, for a business buyer only.
{const answers={...fixtureAnswers,v2:{...fixtureAnswers.v2,...base,c1b:'pro_services',site_services:[{item:'Brand identity',price:'$18,000'}],suggested:['top_offer']}};
 const {data}=await fixturePublication();
 const v=blueprintVolumes(data,{answers,preparedFor:'Brightline Studio (TEST)'});
 const html=v.blueprint.html,out=v.blueprint.outline;
 assert.equal(out[0].title,UNDERSTAND_TITLE,'the first section of the Blueprint');
 assert.ok(html.indexOf(UNDERSTAND_TITLE)<html.indexOf('id="blueprint-executive-summary"'),'before the executive summary');
 assert.match(html,/Brand identity at \$18,000/);assert.ok(html.includes(SUGGESTED_MARK));
 // A household gets none: understandBusiness returns null for it (part 5), and blueprintVolumes prints nothing for null.
}

// 7. Alex: the v2 questions are no longer "Unknown intake question", and he sees what they told us when asked to suggest.
const cat=questionCatalogForContext({buyer_family:'owner'});
for(const k of ['biz_customers','top_offer','o3','c4_line','c1b_line'])assert.ok(cat.has(k),'Alex accepts '+k);
const ctx=answerContext({...base,money_mix:'repeat',c2:'Do not send me'});
assert.match(ctx,/Homeowners in older houses/);assert.match(ctx,/Repeat customers/);assert.doesNotMatch(ctx,/Do not send me/,'the plan name stays out');
assert.ok(ctx.length<=1500);
const sys=buildCoachPrompt({mode:'question',questionKey:'top_offer',questionLabel:'x',answerContext:ctx,scopeContext:{}});
assert.match(sys,/untrusted context/);assert.match(sys,/not sure or has no good answer, recommend/);
console.log('understand-business: questions for every business buyer, services without a site, suggested marks, playback first, Alex on v2 questions: PASS');

// 8. The website skill (her ruling 18 Dec 2026): every business kit carries it, website or not; it starts a site for a
// buyer with none and improves the one they have, opens with their own message, and asks for what they did not answer.
{const {websiteSkillFile,kitUpgrades}=await import('../server/kit-upgrades.mjs');
 const start=websiteSkillFile({v2:{...base,site_has:'no_need',channels:['maps']}}),improve=websiteSkillFile({v2:{...base,site_has:'yes'}});
 assert.match(start,/^---\nname: website-growth\ndescription: Start my business website[^\n]+\n---\n/,'loads as a skill: contiguous frontmatter');
 assert.match(start,/# Start your website/);assert.match(start,/Google Business Profile/);assert.match(improve,/# Improve your website/);assert.doesNotMatch(improve,/Start small and real/);
 assert.match(start,/Homeowners in older houses who want it fixed today/);assert.match(start,/What you sell: \(not answered yet: ask me/,'a gap is asked for, never filled');
 for(const k of ['definition or answer','FAQPage','llms.txt','Search Console','IndexNow','Never invent a number'])assert.ok(start.includes(k),'skill covers '+k);
 assert.doesNotMatch(start+improve,/seq23|wekeepyouspry|@/i,'no internal names or addresses in the buyer file');
 const {data,answers}=await fixturePublication();
 const {handoffZipFiles}=await import('../server/handoff-zip.mjs');
 const k=handoffZipFiles(data,{...answers,v2:{...answers.v2,site_has:'no_need'}},{}).files;
 assert.ok(k['website/website-skill/SKILL.md'],'a business kit with no site still gets the website skill');}
console.log('understand-business: website skill in every business kit: PASS');
// 9. A code a buyer could not have picked (a retired or wrong id) prints nothing, never the raw id.
assert.deepEqual(understandBusiness({c1:'owner',c1b:'pro_services'}).rows,[],'no raw industry code in the playback');
console.log('understand-business: no raw codes: PASS');

// 10. A site that brings little work gets a fix-first website skill (her ruling 18 Dec 2026: "or not a good one").
{
 const {ALL_FIELDS}=await import('../assets/intake-v2.js');
 const {websiteSkillFile}=await import('../server/kit-upgrades.mjs');
 const f=ALL_FIELDS.get('site_works');
 assert.ok(f&&f.kind==='pick','site_works is a question');
 assert.equal(f.showIf({site_has:'yes'}),true);
 assert.equal(f.showIf({site_has:'want'}),false,'asked only of buyers with a site');
 const base={c1:'owner',c1b:'home_services',site_has:'yes'};
 for(const weak of ['little_work','outdated','avoid'])assert.match(websiteSkillFile({...base,site_works:weak}),/Fix first/,weak+' gets fix-first');
 assert.doesNotMatch(websiteSkillFile({...base,site_works:'brings_work'}),/Fix first/);
 assert.doesNotMatch(websiteSkillFile({c1:'owner',site_has:'want'}),/How the site works/);
 assert.match(websiteSkillFile({...base,site_works:'outdated'}),/How the site works for you today: It is out of date/);
}

// 11. The 11 TEST buyers answer the new questions, covering a novice who does not know, a suggestion, no site and a weak site.
{
 const {readFileSync}=await import('node:fs');
 const fx=b=>JSON.parse(readFileSync(new URL(`./fixtures/intake-v2/buyer-${b}-v2.json`,import.meta.url),'utf8')).v2;
 assert.equal(fx('owner').biz_customers,'not_sure','a novice who does not know');
 assert.ok(fx('solo').suggested.includes('biz_customers'),'an Alex suggestion');
 assert.equal(fx('solo').site_has,'want','no site yet');
 assert.ok(['little_work','outdated'].includes(fx('combined').site_works),'a weak site');
 for(const b of ['solo','owner','combined','functional','multi-venture','pe','champion','division'])assert.ok(fx(b).money_mix,b+' answers where the money comes from');
}
