import assert from 'node:assert/strict';
import {limits,assessmentResearch,selectedVendors,explicitPriceLines,explicitCapabilityLines,validateResearchCosts,researchAppendix} from '../server/assessment-research.mjs';
import {hash,catalog} from '../server/commercial.mjs';
import {structureFixture,answersFixture} from './assessment-structure-fixture.mjs';
const now=Date.parse('2026-11-30T00:00:00Z');const evidence='Public vendor pricing description. '.repeat(5)+'\nPlan USD 20 per month\n$30 per month\nUSD 40\n';const row={product:'Google Workspace',source_url:catalog['Google Workspace'],checked_at:new Date(now-1000).toISOString(),evidence,evidence_hash:await hash(evidence)};
assert.deepEqual(selectedVendors(answersFixture),['Google Workspace']);assert.deepEqual(selectedVendors({tools:'make a plan'}),[]);assert.deepEqual(explicitPriceLines(evidence),['Plan USD 20 per month','USD 30 per month']);let calls=0;const mock=async(path,method)=>{calls++;assert.equal(method,'GET');assert(!path.includes('Gmail'));return [row]};const e=await assessmentResearch(mock,answersFixture,now);assert.equal(calls,1);assert.equal(e[0].id,'E1');assert.deepEqual(e[0].price_lines,['Plan USD 20 per month','USD 30 per month']);assert.match(researchAppendix(e,{x:[{v:'E1: Plan USD 20 per month'}]}),/SHA-256/);
for(const bad of [{...row,source_url:'https://evil.example'},{...row,evidence_hash:'bad'},{...row,checked_at:new Date(now+1000).toISOString()},{...row,checked_at:new Date(now-8*86400000).toISOString()}])assert.deepEqual(await assessmentResearch(async()=>[bad],answersFixture,now),[]);
assert.deepEqual(await assessmentResearch(()=>{throw Error('no query expected')},{tools:'unknown'},now),[]);
const d=structureFixture();validateResearchCosts(d,e);d.sections['Cost assumptions'][0].recurring_cost='E1: Plan USD 20 per month';validateResearchCosts(d,e);d.sections['Cost assumptions'][0].recurring_cost='E1: Plan USD 21 per month';assert.throws(()=>validateResearchCosts(d,e),/Unsupported/);d.sections['Cost assumptions'][0].recurring_cost='Unknown but $500';assert.throws(()=>validateResearchCosts(d,e),/Unsupported/);console.log('A3 cache research tests passed: relevance, privacy, freshness, integrity, source allowlist, explicit USD units and unsupported cost rejection.');
const {discoveryPlan}=await import('../server/assessment-research.mjs');
const mixed=discoveryPlan({...answersFixture,workflows:'Invoice spreadsheet and newsletter email campaigns and application database hosting'});
assert(mixed.pool.includes('Resend'));assert(mixed.pool.includes('Supabase'));assert(mixed.candidates.length<=limits.vendors);assert(!mixed.query.includes('Gmail'));
// Broader approved vendor selection stays within the original call ceilings.
assert.deepEqual(selectedVendors({tools:'HubSpot CRM and Zendesk'}),['HubSpot','Zendesk']);
assert(discoveryPlan({workflows:'Customer support tickets'}).pool.includes('Zendesk'));
assert(discoveryPlan({workflows:'E-commerce online store and inventory'}).pool.includes('Shopify'));
assert(discoveryPlan({workflows:'Project management milestones'}).pool.includes('Asana'));
// The research model reads the buyer's words first. Only its own entry about a kind of software, with their sentence,
// may overrule a matched word; a list of products alone says nothing about it.
const worded={workflows:'We reconcile nothing. A volunteer counts inventory of donated coats by hand. We draft thank-you letters'};
const has=(plan,name)=>plan.pool.includes(name);
assert(has(discoveryPlan(worded),'Shopify'),'with no model the words still answer');
const unsaid=discoveryPlan(worded,['Airtable'],null,{byModel:true});
assert(has(unsaid,'Shopify')&&has(unsaid,'Airtable')&&unsaid.candidates.includes('Airtable'),'no entry about the group: the word decides, and the named product is priced too');
const store={group:'online store and inventory',quote:'A volunteer counts inventory of donated coats by hand'};
const books={group:'accounting and spreadsheets',quote:'We reconcile nothing.'};
const set=discoveryPlan(worded,['Airtable'],null,{byModel:true,aside:[store,books]});
assert(!has(set,'Shopify')&&!has(set,'QuickBooks Online')&&has(set,'Airtable')&&has(set,'ChatGPT Business'),'set aside with their sentence: no store software, the named product and the AI seats stay');
assert(has(discoveryPlan(worded,[],null,{aside:[{...store,quote:'We reconcile nothing.'}]}),'Shopify'),'a sentence without the word does not overrule it');
const {priceBasis,evidenceClaimMap}=await import('../server/assessment-research.mjs');
assert.equal(priceBasis('Plan USD 20 per month'),'recurring');assert.equal(priceBasis('Setup fee USD 50 one-time'),'setup');assert.equal(priceBasis('Setup fee USD 50 monthly'),null);
const claimDoc=structureFixture();claimDoc.sections['Cost assumptions'][0].setup_cost='E1: Plan USD 20 per month';assert.throws(()=>validateResearchCosts(claimDoc,e),/Unsupported/);
claimDoc.sections['Cost assumptions'][0].setup_cost='Unknown';claimDoc.sections['Cost assumptions'][0].recurring_cost='E1: Plan USD 20 per month';
assert.deepEqual(evidenceClaimMap(claimDoc,e),[{section:'Cost assumptions',workflow_id:'W1',field:'recurring_cost',evidence_id:'E1',product:'Google Workspace',fragment:'Plan USD 20 per month',source_url:row.source_url,evidence_hash:row.evidence_hash,checked_at:row.checked_at,basis:'recurring',basis_matches_field:true}]);
assert.throws(()=>evidenceClaimMap(claimDoc,[{...e[0],source_url:'https://evil.invalid'}]),/source identity/);
console.log('Expanded vendor intent selection, explicit pricing basis and evidence claim map tests passed.');

const {candidateFromURL}=await import('../server/assessment-research.mjs');
assert.equal(candidateFromURL(catalog['Google Workspace']),'Google Workspace');
for(const u of ['https://127.0.0.1','https://[::1]','https://169.254.169.254','https://workspace.google.com:443','https://workspace.google.com.evil.example','https://workspace.google.com@evil.example','https://workspace.google.com.','https://workspace.google.com\\\\evil.example','https://%77orkspace.google.com'])assert.equal(candidateFromURL(u),null);
assert(mixed.queries.length>1);

const {discoveryHints,validateEvidenceIndex}=await import('../server/assessment-research.mjs');
assert.deepEqual(discoveryHints([{url:'https://vendor-real.com/pricing'},{url:'https://vendor-real.com/docs'},{url:'https://127.0.0.1'},{url:'https://xn--fake.com'},{url:'https://service.internal'}]),[{origin:'https://vendor-real.com',product:null,verification:'approval_required'}]);
assert.throws(()=>validateEvidenceIndex([e[0],e[0]]),/duplicate/);
assert.throws(()=>validateEvidenceIndex([{...e[0],price_lines:['Unverified price']}]),/fragments/);

for(const line of ['USD 20 per month or USD 30 per month','USD 20 per month (EUR 18)','USD 20 per month excluding tax','USD 20 per month $30 setup','CA$29 per month','€29 per month','29,50 USD per month','Save $20 per month','$29/mo, 20% off','$29 per month free trial','Up to $500 per month','$29 off per month','$29 per user'+' a'.repeat(120)])assert.deepEqual(explicitPriceLines(line),[],line);
// 26 Dec 2026: the ways real pricing pages write a price are kept, in one plain form; a range or floor keeps the low end.
for(const [line,kept] of [
 ['$29/mo','USD 29 per month'],['US$29.50 /month','USD 29.50 per month'],['**$49**/mo per user','USD 49 per month per user'],['$49 per user/month','USD 49 per user per month'],
 ['$1,200 a year','USD 1200 per year'],['USD 1,000 per month','USD 1000 per month'],['From USD 20 per month','from USD 20 per month'],['Plans starting at $29/month','Plans from USD 29 per month'],
 ['USD 20–40 per month','from USD 20 per month'],['$29 - $49 per month','from USD 29 per month'],['$29 to $49/mo','from USD 29 per month'],
 ['$125/technician/month','USD 125 per technician per month'],['$39/mo, billed annually','USD 39 per month on the annual plan'],['$39/mo for up to 5 users','USD 39 per month for up to 5 users'],['$59/mo for 1-5 users','USD 59 per month for 1-5 users'],
 ['Core plan $69\n/month','Core plan USD 69 per month'],['Setup fee $500','Setup fee USD 500'],
]){assert.deepEqual(explicitPriceLines(line),[kept],line);assert.deepEqual(explicitPriceLines(kept),[kept],'second pass: '+kept);}
assert.deepEqual(explicitCapabilityLines('Supports up to 25 technicians and 2 locations'),['Supports up to 25 technicians and 2 locations']);
assert.deepEqual(explicitCapabilityLines('Includes reminders for USD 5 per text'),[]);
assert.equal(explicitPriceLines(Array.from({length:9},(_,i)=>'Plan '+i+' $'+(i+10)+'/mo').join('\n')).length,limits.priceLines);
assert.equal(limits.priceLines,6);assert.equal(limits.capabilityLines,6);
assert.deepEqual(explicitPriceLines('Standard plan USD 20 per month'),['Standard plan USD 20 per month']);
assert.deepEqual(await assessmentResearch(async()=>[{...row,evidence_hash:'bad'},row],answersFixture,now),e);

const {approvedRegistry,evidenceIdentity,officialURL}=await import('../server/assessment-research.mjs');
const vendorText='Synthetic Vendor pricing and product description. '.repeat(5)+'\\nStandard plan USD 20 per month';
const corroboration='Synthetic Vendor official documentation describes the product. '.repeat(4);
const approved={product:'Synthetic Vendor',source_url:'https://synthetic-vendor.com/pricing',checked_at:new Date(now-1000).toISOString(),evidence:vendorText,evidence_hash:await hash(vendorText),corroboration,provenance:{version:2,source_type:'owner_approved_official',origin:'https://synthetic-vendor.com',approval_ref:'fixture-approval',corroboration_url:'https://synthetic-vendor.com/docs',corroboration_hash:await hash(corroboration),corroborated_at:new Date(now-1000).toISOString()}};
assert.equal((await approvedRegistry(JSON.stringify([approved]),now)).length,1);
for(const bad of [{...approved,corroboration:'changed'},{...approved,provenance:{...approved.provenance,corroboration_url:'https://different-vendor.com/docs'}},{...approved,provenance:{...approved.provenance,corroboration_url:approved.source_url}}])assert.deepEqual(await approvedRegistry(JSON.stringify([bad]),now),[]);
assert.equal(evidenceIdentity(approved),true);
assert.equal(officialURL('https://127.0.0.1/pricing'),null);
assert.deepEqual(await approvedRegistry(JSON.stringify([approved,approved]),now),[]);

const {selectApprovedVendors}=await import('../server/assessment-research.mjs');
const registry=await approvedRegistry(JSON.stringify([approved]),now);
assert.equal(selectApprovedVendors(registry,'unrelated customer details',[{origin:'https://synthetic-vendor.com',verification:'approval_required'}])[0].product,'Synthetic Vendor');
assert.deepEqual(selectApprovedVendors(registry,'unrelated customer details',[{origin:'https://synthetic-vendor.com.evil.net',verification:'approval_required'}]),[]);
assert.equal(selectApprovedVendors(registry,'Synthetic Vendor',[]).length,1);
assert.deepEqual(explicitPriceLines('Plan USD 20 per month billed annually'),['Plan USD 20 per month on the annual plan']);
assert.deepEqual(explicitPriceLines('Plan USD 20 per year monthly billing'),[]);

const {corroborateApprovedSource:corroborate,explicitPriceLines:priceFragments}=await import('../server/assessment-research.mjs');
assert.deepEqual(priceFragments('USD 10 per month billed annually'),['USD 10 per month on the annual plan']);
assert.equal(await corroborate({product:'Vendor Name',source_url:'https://vendor.example/pricing',corroboration_url:'https://other.example/docs',evidence:'Vendor Name',corroboration:'Vendor Name'}),null);

assert.deepEqual(await corroborate({product:approved.product,source_url:approved.source_url,corroboration_url:approved.provenance.corroboration_url,evidence:approved.evidence,corroboration:approved.corroboration,checked_at:approved.checked_at,corroborated_at:approved.provenance.corroborated_at,approval_ref:approved.provenance.approval_ref},now),approved);

// Lean generation: discovery candidates are separate from verified evidence.
const {unverifiedCandidates,limits:leanLimits}=await import('../server/assessment-research.mjs');
const leanCandidates=unverifiedCandidates(discoveryHints([{url:'https://new-vendor.com/pricing'},{url:'https://new-vendor.com/docs'},{url:catalog['Google Workspace']},{url:'https://127.0.0.1'}]));
assert.deepEqual(leanCandidates,[{origin:'https://new-vendor.com',status:'unverified_candidate'}]);
assert.throws(()=>validateEvidenceIndex(leanCandidates),/identity/);
assert.equal(unverifiedCandidates(discoveryHints(['one','two','three','four'].map(x=>({url:`https://${x}-vendor.com/pricing`})))).length,leanLimits.live);

const {discoveredVendor,observedVendor}=await import('../server/assessment-research.mjs');
const candidate=discoveredVendor({url:'https://synthetic-vendor.com/pricing',title:'Pricing | Synthetic Vendor'});
assert.deepEqual(candidate,{product:'Synthetic Vendor',source_url:'https://synthetic-vendor.com/pricing'});
for(const url of ['https://127.0.0.1/pricing','https://synthetic-vendor.com.evil.net/pricing','https://synthetic-vendor.com/pricing?redirect=foo','https://synthetic-vendor.com/blog'])assert.equal(discoveredVendor({url,title:'Pricing | Synthetic Vendor'}),null);
const observationResponse={success:true,data:{markdown:vendorText,metadata:{sourceURL:candidate.source_url,title:'Synthetic Vendor pricing',statusCode:200}}};
const observation=await observedVendor(candidate,observationResponse,now);
assert.equal(observation.provenance.source_type,'public_vendor_observation');
assert.equal(evidenceIdentity(observation),true);
assert.equal(await observedVendor(candidate,{...observationResponse,data:{...observationResponse.data,metadata:{...observationResponse.data.metadata,sourceURL:'https://other.net/pricing'}}},now),null);
{ const {explicitCapabilityLines}=await import('../server/assessment-research.mjs');
  const got=explicitCapabilityLines('Price is per user/month and does not include tax\nStarter includes:\n**Free** includes:\nAll features mentioned, and:\nStandard sync integrations\nIncludes audit logs for every workspace admin');
  if(JSON.stringify(got)!==JSON.stringify(['Standard sync integrations','Includes audit logs for every workspace admin']))throw new Error('capability lines: '+JSON.stringify(got)); }

// sim:11, functional lead: naming a help desk or a document add-on does not push the general assistant seats off the top.
const helpDesk=discoveryPlan({tools:'Zendesk Copilot and Notion Business',workflows:'Customer support tickets with AI drafting replies'});
assert.deepEqual(helpDesk.candidates.slice(0,2),['ChatGPT Business','Claude Team'],'general assistants lead');
for(const v of ['Zendesk','Notion'])assert(helpDesk.candidates.includes(v),v+' the buyer named keeps a place');
{const {validateEvidenceIndex}=await import('../server/assessment-research.mjs'),{catalog}=await import('../server/commercial.mjs');
 const saved=line=>[{id:'E1',product:'Google Workspace',source_url:catalog['Google Workspace'],checked_at:'2026-12-05T00:00:00Z',evidence_hash:'a'.repeat(64),price_lines:[line],capability_lines:[]}];
 assert.doesNotThrow(()=>validateEvidenceIndex(saved('USD 20 a month per user')),'evidence saved with the older wording still publishes');
 assert.doesNotThrow(()=>validateEvidenceIndex(saved('USD 20 per user per month. Save with a yearly plan')),'a line saved before "save" was refused still publishes');
 assert.throws(()=>validateEvidenceIndex(saved('$20 a month per user')),/Invalid research evidence fragments/);
 const {explicitPriceLines}=await import('../server/assessment-research.mjs');
 for(const line of ['USD 20 per month if you pay yearly','USD 20 per month, 30% off','Save with USD 20 per month'])assert.deepEqual(explicitPriceLines(line),[],'a newly read page still refuses: '+line);
 console.log('Saved price lines in the older wording are still admitted.');}
