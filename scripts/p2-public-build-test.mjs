// Real build and link/attribution contracts in disposable source copy; no real acceptance.
import assert from 'node:assert/strict';
import {mkdtemp,cp,mkdir,writeFile,readFile,readdir,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {stage,accept,sourceRecords,digest,policy} from './p2-admission.mjs';
import {forwardAttribution,readAttribution} from '../assets/acquisition-attribution.js';
import {cleanAttribution} from '../server/funnel.mjs';
const root=await mkdtemp(join(tmpdir(),'wkys-p2-build-'));
const source=resolve('.');const run=file=>execFileSync(process.execPath,[join(source,'scripts',file)],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']});
const read=file=>readFile(join(root,file),'utf8');
try{
 for(const f of await readdir(source))if(f.endsWith('.html')||/^[a-f0-9]{32}\.txt$/.test(f)||['robots.txt','BingSiteAuth.xml','_headers','_redirects','_routes.json','assets','site'].includes(f))await cp(join(source,f),join(root,f),{recursive:true});
 const dir=join(root,'data/acquisition');await mkdir(dir,{recursive:true});for(const f of ['pilot-assets.json','sources.json'])await cp(join(source,'scripts/fixtures/p2',f),join(dir,f));await writeFile(join(dir,'accepted.json'),JSON.stringify({schema:1,pages:[]}));await cp(join(source,'data/sample-blueprint-manufacturing.json'),join(root,'data/sample-blueprint-manufacturing.json'));
 const m=await stage(root),s=await sourceRecords(root),criteria=['scope','distinctness','source_support','financial_consistency','privacy','safety','commercial_accuracy','usefulness'];
 const receipt=e=>({schema:1,policy,slug:e.slug,candidate_hash:e.candidate_hash,content_hash:e.content_hash,revision:e.revision,reviewed_at:'2026-12-02',reviewer:'SYNTHETIC FIXTURE ONLY',reviewer_type:'independent_human',outcome:'pass',criteria:Object.fromEntries(criteria.map(k=>[k,'pass'])),source_checks:e.source_ids.map(id=>({id,outcome:'supported',evidence_hash:digest(JSON.stringify(s.get(id))),reason:'Synthetic fixture, not a real review.'}))});
 run('build.mjs');assert(!existsSync(join(root,'public/questions')));for(const e of m.entries)await accept(root,receipt(e));
 const build=run('build.mjs'),pages=run('check-pages.mjs');const sitemap=await read('public/sitemap.xml'),llms=await read('public/llms.txt'),resources=await read('public/resources.html');
 for(const e of m.entries){const route='/questions/'+e.slug+'/',url='https://wekeepyouspry.com'+route;const html=await read('public'+route+'index.html');assert.equal(digest(html),e.content_hash);assert(html.includes(`rel="canonical" href="${url}"`));assert(sitemap.includes('<loc>'+url+'</loc>'));assert(llms.includes(']('+url+')'));assert(resources.includes(`href="${route}"`));assert(html.includes('/sample-blueprint')&&html.includes('/free-ai-tools')&&html.includes('/ai-opportunity-assessment'));}
 const route='/questions/'+m.entries[0].slug+'/',start='https://wekeepyouspry.com'+route+'?utm_source=google&utm_campaign=pilot';const checkout=forwardAttribution('/ai-opportunity-assessment',forwardAttribution('/sample-blueprint',forwardAttribution('/free-ai-tools',start)));assert.deepEqual(cleanAttribution(readAttribution(checkout)),{landing:route,utm_source:'google',utm_campaign:'pilot'});
 assert(!existsSync(join(root,'public/data'))&&!existsSync(join(root,'public/scripts'))&&!existsSync(join(root,'public/site')));const old=sitemap;run('build.mjs');assert.equal(await read('public/sitemap.xml'),old);console.log(build.trim());console.log(pages.trim());
}finally{await rm(root,{recursive:true,force:true});}
console.log('P2 real public-build fixture PASS: 12 synthetic accepted pages, exact content hashes, canonical links, sitemap, llms, resources, acquisition attribution and deterministic rebuild; no fixture data published.');
