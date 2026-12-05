import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {materialize,runway} from './p2-runway.mjs';
import {cleanAttribution} from '../server/funnel.mjs';
const m=await materialize(true);assert(m.opportunities>=100000);assert.equal(m.raw,m.opportunities+m.rejected);assert.equal(m.admitted,0);assert.equal(m.published,0);const {shards}=runway();assert(shards.get('individual').every(r=>r[1]==='personal'));assert(shards.get('coo').every(r=>r[1]!=='personal'));assert(shards.get('coo').filter(r=>r[1]==='banking').every(r=>r[4]==='regulated_review'));
const c=JSON.parse(await readFile('search-loop.config.json','utf8'));assert(c.topics.length>=12);assert(!/fixed quote|Start with the Assessment/.test(JSON.stringify(c.product)+c.template.header_html+c.template.footer_html));assert(c.protected_paths.includes('server'));assert(c.protected_paths.includes('data/acquisition'));assert.equal(c.cap.max_live_pages,15);
const w=await readFile('.github/workflows/search-loop.yml','utf8');assert(w.includes("vars.SPRY_ACQUISITION_APPROVED == 'true'"));assert(w.includes("vars.SPRY_ACQUISITION_UPSTREAM_ACCEPTED == 'true'"));assert(w.includes("persist-credentials: false"));assert(w.includes("PUBLISH: 'false'"));assert(w.includes("find|report)"));assert(w.includes("node scripts/p2-discovery-import.mjs"));assert(!w.split("  persist-checkpoint:")[0].includes("contents: write"));assert(w.includes("--force-with-lease="));assert(w.includes("refs/heads/work/wkys-acquisition-checkpoint"));assert(w.includes("SPRY_ACQUISITION_PROMOTION_PR_APPROVED"));const d=await readFile('.github/workflows/deploy.yml','utf8');assert(d.includes('vars.SPRY_ACCEPTED_RELEASE_SHA == github.sha'));
assert.deepEqual(cleanAttribution({landing:'/questions/example/',utm_source:'search-loop',utm_campaign:'p2',email:'private@example.com',utm_term:'bad value'}),{landing:'/questions/example/',utm_source:'search-loop',utm_campaign:'p2'});console.log('P2 runway, commercial seed, release gate and attribution boundary checks passed.');

const pilot=JSON.parse(await readFile("data/acquisition/pilot.json","utf8"));assert.equal(pilot.publication_authorized,false);assert(pilot.assets.length<=pilot.pilot_ceiling);assert.equal(new Set(pilot.assets.map(x=>x.slug)).size,pilot.assets.length);for(const a of pilot.assets){assert(c.topics.some(x=>x.toLowerCase()===a.query.toLowerCase()));assert(a.workflow.length>80&&a.deliverable.length>80);assert(!/https?:/.test(a.workflow+a.deliverable));}

// Exercise actual staged admission and frozen publication, using an isolated fixture.
const {mkdtemp,mkdir,writeFile,rm,cp}=await import('node:fs/promises');
const {tmpdir}=await import('node:os');
const {join}=await import('node:path');
const {acceptedQuestions,digest}=await import('./p2-publication.mjs');
const {stage,accept,qualify,sourceRecords,policy}=await import('./p2-admission.mjs');
const {normalizeRole,assessFit}=await import('../server/targeting-taxonomy.mjs');
assert.equal(normalizeRole('Chief Financial Officer').role,'cfo');assert.equal(assessFit().score,0);assert.equal(assessFit({mandate:{kind:'inferred',value:1,evidenceRef:'hypothesis'}}).score,0);
const root=await mkdtemp(join(tmpdir(),'wkys-p2-'));
try{
 await mkdir(join(root,'data/acquisition'),{recursive:true});
 for(const f of ['pilot-assets.json','sources.json'])await cp(['pilot-assets.json','sources.json'].includes(f)?'scripts/fixtures/p2/'+f:'data/acquisition/'+f,join(root,'data/acquisition',f));
 const registry=join(root,'data/acquisition/accepted.json');await writeFile(registry,JSON.stringify({schema:1,pages:[]}));assert.deepEqual(await acceptedQuestions(root),[]);
 const manifest=await stage(root);assert.equal(manifest.admitted,12);assert.equal(manifest.rejected,0);
 const first=manifest.entries[0],sources=await sourceRecords(root),assets=JSON.parse(await readFile(join(root,'data/acquisition/pilot-assets.json'),'utf8')).assets;
 assert.equal(qualify({...assets[0],slug:'variant'},sources,[assets[0]]),'duplicate_topic');assert.equal(qualify({...assets[0],source_ids:['not-real']},sources),'missing_evidence');assert.equal(qualify({...assets[0],slug:'../evil'},sources),'invalid_candidate');
 const record={schema:1,policy,slug:first.slug,candidate_hash:first.candidate_hash,content_hash:first.content_hash,revision:first.revision,reviewed_at:'2026-12-01',reviewer:'SYNTHETIC TEST ONLY',reviewer_type:'independent_human',outcome:'pass',criteria:Object.fromEntries(['scope','distinctness','source_support','financial_consistency','privacy','safety','commercial_accuracy','usefulness'].map(k=>[k,'pass'])),source_checks:first.source_ids.map(id=>({id,outcome:'supported',evidence_hash:digest(JSON.stringify(sources.get(id))),reason:'Synthetic test fixture only; not a real review receipt.'}))};
 await assert.rejects(accept(root,{...record,outcome:'fail'}),/Independent review/);
 await assert.rejects(accept(root,{...record,candidate_hash:'bad'}),/Independent review/);
 const entry=await accept(root,record);assert.equal((await acceptedQuestions(root)).length,1);await assert.rejects(accept(root,record),/frozen topic/);
 const file=join(root,'questions',entry.slug,'index.html'),html=await readFile(file,'utf8');await writeFile(file,html+'tampered');await assert.rejects(acceptedQuestions(root),/Frozen question changed/);await writeFile(file,html);
 const receipt=join(root,entry.review_receipt),review=await readFile(receipt,'utf8');await writeFile(receipt,review+' ');await assert.rejects(acceptedQuestions(root),/Frozen review receipt changed/);await writeFile(receipt,review);
 await writeFile(registry,JSON.stringify({schema:2,pages:[{...entry,sources:[]}]}));await assert.rejects(acceptedQuestions(root),/Invalid acceptance record/);
}finally{await rm(root,{recursive:true,force:true});}
console.log('P2 admission, source evidence, independent receipt binding, publication isolation and frozen content hostile tests passed.');
