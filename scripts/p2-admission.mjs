// Local acquisition lifecycle. No model, provider, git, or network side effects.
import {readFile,writeFile,mkdir,rename,rm,readdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {LANDING} from '../site/pages/index.mjs';
import {PAGES} from '../site/data.mjs';
import {head,header,footer,esc,jsonld} from '../site/render.mjs';
import {taxonomy} from '../server/targeting-taxonomy.mjs';
export const policy='p2-admission-v1';
export const digest=b=>createHash('sha256').update(b).digest('hex');
const slugOk=s=>typeof s==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)&&s.length<=100;
const dateOk=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s));
const validText=(s,min=20,max=2000)=>typeof s==='string'&&s.trim().length>=min&&s.length<=max&&!/[<>\u0000-\u001f]/.test(s);
const words=s=>new Set(String(s).toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w.length>2&&!['the','for','and','with','your','how','you','from','into'].includes(w)));
const similarity=(a,b)=>{const x=words(a),y=words(b);return [...x].filter(w=>y.has(w)).length/(new Set([...x,...y]).size||1);};
const paths=new Set([...PAGES.map(p=>p.path),...LANDING.map(p=>'/'+p.slug)].filter(Boolean));
const tools=new Set(['ai-readiness-assessment','ai-roi-calculator','ai-time-savings-audit','ai-ecosystem-builder','build-your-ai-team','industry-ai-opportunity-audit','discover']);
const required=['answer','example','inputs','owner','output','dependencies','acceptance','rollback'];
const criteria=['scope','distinctness','source_support','financial_consistency','privacy','safety','commercial_accuracy','usefulness'];
export function qualify(a,sources,seen=[]){
 if(!a||!slugOk(a.slug)||!slugOk(a.id)||!slugOk(a.topic_key)||!validText(a.title,20,110)||!validText(a.query,8,180)||!Object.hasOwn(taxonomy.roles,a.role)||!Object.hasOwn(taxonomy.intent,a.intent)||!tools.has(a.tool)||!paths.has(a.canonical_parent)||!Number.isInteger(a.revision)||a.revision<1||a.format!=='worksheet'||a.risk!=='bounded_advisory')return 'invalid_candidate';
 if(required.some(k=>!validText(a[k],30,2500))||!Array.isArray(a.worksheet)||a.worksheet.length<4||a.worksheet.length>12||a.worksheet.some(x=>!validText(x,5,150)))return 'incomplete_workflow';
 if(new Set(a.worksheet.map(x=>x.toLowerCase())).size!==a.worksheet.length)return 'duplicate_worksheet_fields';
 if(a.companions!==undefined&&(!Array.isArray(a.companions)||a.companions.length>2||a.companions.some(c=>!validText(c.title,8,120)||!validText(c.instructions,30,1500)||!Array.isArray(c.fields)||c.fields.length<4||c.fields.length>12||c.fields.some(f=>!validText(f,5,150))||new Set(c.fields.map(f=>f.toLowerCase())).size!==c.fields.length)))return 'invalid_companion';
 if(!Array.isArray(a.source_ids)||new Set(a.source_ids).size!==a.source_ids.length||a.source_ids.length<2||!a.source_ids.every(id=>sources.has(id)))return 'missing_evidence';
 if(seen.some(x=>x.id===a.id||x.slug===a.slug||x.topic_key===a.topic_key||similarity(x.title,a.title)>=0.80||similarity(x.example,a.example)>=0.85))return 'duplicate_topic';
 if(LANDING.some(x=>x.slug===a.slug||similarity(x.h1,a.title)>=0.85))return 'existing_canonical_topic';
 if(/guaranteed (?:roi|savings|results)|automatic (?:credit|loan|diagnosis)|send credentials|\$30,000|\$2,500/i.test([...required.map(k=>a[k]),...((a.companions||[]).flatMap(c=>[c.title,c.instructions,...c.fields]))].join(' ')))return 'unsafe_or_unsupported_claim';
 return null;
}
export async function sourceRecords(root='.'){
 const raw=JSON.parse(await readFile(join(root,'data/acquisition/sources.json'),'utf8'));
 if(raw.schema!==1||!Array.isArray(raw.sources))throw Error('Invalid evidence registry');
 const out=new Map(),urls=new Set();for(const s of raw.sources){let u;try{u=new URL(s.url)}catch{}if(!slugOk(s.id)||out.has(s.id)||!u||u.protocol!=='https:'||u.username||u.password||urls.has(s.url)||!dateOk(s.checked_at)||!['publisher','title','claim','evidence','review'].every(k=>validText(s[k],3,2000)))throw Error('Invalid or duplicate evidence');out.set(s.id,s);urls.add(s.url);}return out;
}
export function renderCandidate(a,sources){
 const path='/questions/'+a.slug+'/';const description=a.answer.length<=195?a.answer:a.answer.slice(0,190).replace(/\s+\S*$/,'')+'…';
 const row=(title,body)=>`<section><h2>${esc(title)}</h2><p>${esc(body)}</p></section>`;
 const companions=(a.companions||[]).map(c=>`<section class="growth-panel"><h2>${esc(c.title)}</h2><p>${esc(c.instructions)}</p><table><thead><tr><th scope="col">Field</th><th scope="col">Your evidence or decision</th></tr></thead><tbody>${c.fields.map(f=>`<tr><th scope="row">${esc(f)}</th><td>Record your own evidence</td></tr>`).join('')}</tbody></table></section>`).join('');
 const body=`<main id="main" class="growth-wrap"><section class="growth-hero"><p class="eyebrow">PRACTICAL AI WORKSHEET</p><h1>${esc(a.title)}</h1><p class="answer">${esc(a.answer)}</p><p>Read the <a href="${esc(a.canonical_parent)}">related guide</a> for the broader decision.</p></section><section class="growth-panel"><h2>Illustrative example (fictional)</h2><p>${esc(a.example)}</p>${row('Inputs',a.inputs)}${row('Responsible owner',a.owner)}${row('Expected output',a.output)}${row('Dependencies and boundaries',a.dependencies)}${row('Acceptance and failure cases',a.acceptance)}${row('Rollback',a.rollback)}</section><section class="growth-panel"><h2>Working worksheet</h2><p>Copy these fields into your own authorized work document. Fill in the actual baseline and record an accountable decision before spending or deploying.</p><table><thead><tr><th scope="col">Field</th><th scope="col">Your evidence or decision</th></tr></thead><tbody>${a.worksheet.map(w=>`<tr><th scope="row">${esc(w)}</th><td>Record your own evidence</td></tr>`).join('')}</tbody></table><p>These are planning suggestions, not a system audit, compliance certification, vendor capability claim or outcome guarantee.</p></section>${companions}<section class="growth-panel"><h2>Method and sources</h2><p>General risk-management reference material informs the suggested workflow boundaries; examples and worksheets are original planning guidance, not reported customer results.</p><ul>${a.source_ids.map(id=>{const s=sources.get(id);return `<li><a href="${esc(s.url)}" rel="noopener">${esc(s.publisher+' — '+s.title)}</a>: ${esc(s.claim)} (checked ${esc(s.checked_at)}).</li>`}).join('')}</ul></section><section class="growth-panel"><h2>Choose your next step</h2><p><a href="/${esc(a.tool)}">Use the related free diagnostic</a> or <a href="/free-ai-tools">browse all seven tools</a>. <a href="/sample-blueprint">Preview the Blueprint sections</a> to see how a personalized plan differs from this worksheet.</p><a class="button lime" href="/ai-opportunity-assessment">Get the $1,500 SPRY AI Blueprint</a><p>The Blueprint is a personalized plan, independently AI-reviewed and human-approved before delivery. Implement yourself or separately explore eligible done-for-you work.</p></section></main>`;
 return `<!doctype html><html lang="en"><head>${head({title:a.title+' | We Keep You Spry',description,path,type:'article',jsonld:jsonld({path,title:a.title,description,article:true,crumb:a.title,speakable:true,updated:'2026-12-01'})})}</head><body>${header({hasForm:false})}${body}${footer(LANDING)}</body></html>`;
}
async function atomic(file,value){await mkdir(resolve(file,'..'),{recursive:true});const tmp=file+'.'+randomUUID()+'.tmp';try{await writeFile(tmp,value,{flag:'wx'});await rename(tmp,file);}finally{await rm(tmp,{force:true});}}
export async function stage(root='.'){
 const sources=await sourceRecords(root),raw=JSON.parse(await readFile(join(root,'data/acquisition/pilot-assets.json'),'utf8'));
 if(raw.schema!==1||!Array.isArray(raw.assets)||raw.assets.length>30)throw Error('Invalid pilot candidate ceiling');
 const seen=[],entries=[];for(const a of raw.assets){const reason=qualify(a,sources,seen);if(reason){entries.push({id:a?.id??null,state:'rejected',reason,canonical:a?.canonical_parent??null});continue;}seen.push(a);const html=renderCandidate(a,sources);const candidate_hash=digest(JSON.stringify({policy,asset:a,sources:a.source_ids.map(id=>sources.get(id))}));const content_hash=digest(html);await atomic(join(root,'data/acquisition/staged',a.slug+'.html'),html);entries.push({id:a.id,slug:a.slug,topic_key:a.topic_key,state:'generated_pending_independent_review',canonical:a.canonical_parent,candidate_hash,content_hash,revision:a.revision,source_ids:a.source_ids});}
 const manifest={schema:1,policy,candidates:raw.assets.length,admitted:seen.length,rejected:raw.assets.length-seen.length,entries};await atomic(join(root,'data/acquisition/staged-manifest.json'),JSON.stringify(manifest,null,2)+'\n');return manifest;
}
export function validateReview(r,e,sources){
 if(!r||r.schema!==1||r.policy!==policy||r.slug!==e.slug||r.candidate_hash!==e.candidate_hash||r.content_hash!==e.content_hash||r.revision!==e.revision||!dateOk(r.reviewed_at)||!validText(r.reviewer,3,120)||!['independent_human','independent_model'].includes(r.reviewer_type)||r.outcome!=='pass'||!r.criteria||!criteria.every(k=>r.criteria[k]==='pass')||!Array.isArray(r.source_checks)||r.source_checks.length!==e.source_ids.length||new Set(r.source_checks.map(x=>x.id)).size!==e.source_ids.length||!e.source_ids.every(id=>r.source_checks.some(x=>x.id===id&&x.outcome==='supported'&&x.evidence_hash===digest(JSON.stringify(sources.get(id)))&&validText(x.reason,15,1500))))throw Error('Independent review missing, failed or not bound to candidate');return true;
}
// Reviews are produced by a separate reviewer, never generated by this script. Local source
// acceptance does not authorize deployment or assert a real provider ran.
async function withAcceptanceLock(root,fn){
 const lock=join(root,'data/acquisition/.accept-lock');await mkdir(lock);try{return await fn();}finally{await rm(lock,{recursive:true,force:true});}
}
export async function accept(root,review){return withAcceptanceLock(root,()=>acceptUnlocked(root,review));}
async function acceptUnlocked(root,review){
 const manifest=JSON.parse(await readFile(join(root,'data/acquisition/staged-manifest.json'),'utf8')),sources=await sourceRecords(root);
 const e=manifest.entries.find(x=>x.slug===review?.slug&&x.state==='generated_pending_independent_review');if(!e)throw Error('Candidate is not admitted');validateReview(review,e,sources);
 const raw=JSON.parse(await readFile(join(root,'data/acquisition/pilot-assets.json'),'utf8'));const a=raw.assets.find(x=>x.slug===e.slug);if(!a||digest(JSON.stringify({policy,asset:a,sources:a.source_ids.map(id=>sources.get(id))}))!==e.candidate_hash)throw Error('Candidate changed after staging');
 const html=await readFile(join(root,'data/acquisition/staged',e.slug+'.html'),'utf8');if(digest(html)!==e.content_hash||html!==renderCandidate(a,sources))throw Error('Staged content changed');
 const registryFile=join(root,'data/acquisition/accepted.json');const registry=JSON.parse(await readFile(registryFile,'utf8'));if(registry.pages.length>=15||registry.pages.some(p=>p.slug===e.slug||p.topic_key===e.topic_key))throw Error('Ceiling or frozen topic already accepted; explicit thaw required');
 if(e.revision!==1)throw Error('Initial acceptance requires revision 1');
 const receipt=JSON.stringify(review,null,2)+'\n';const receiptPath=`data/acquisition/reviews/${e.slug}-${e.revision}.json`;if(existsSync(join(root,receiptPath)))throw Error('Review revision already exists');
 await atomic(join(root,receiptPath),receipt);await atomic(join(root,'questions',e.slug,'index.html'),html);
 registry.schema=2;registry.pages.push({slug:e.slug,topic_key:e.topic_key,title:a.title,description:a.answer,canonical_parent:e.canonical,revision:e.revision,candidate_hash:e.candidate_hash,sha256:e.content_hash,accepted_at:review.reviewed_at,review_receipt:receiptPath,review_sha256:digest(receipt),sources:e.source_ids.map(id=>sources.get(id))});await atomic(registryFile,JSON.stringify(registry,null,2)+'\n');return registry.pages.at(-1);
}
// Exact-scope thaw: keep the current frozen page live while editing/reviewing a new
// revision. The new immutable content and receipt are written before the single
// registry-pointer commit. A failed pointer write leaves the previous version active.
export async function supersede(root,review,expectedHash,reason){return withAcceptanceLock(root,async()=>{
 if(!/^[a-f0-9]{64}$/.test(expectedHash||'')||!validText(reason,12,500))throw Error('Exact previous content hash and revision reason required');
 const registryFile=join(root,'data/acquisition/accepted.json'),registry=JSON.parse(await readFile(registryFile,'utf8'));
 const {acceptedQuestions}=await import('./p2-publication.mjs');await acceptedQuestions(root);
 const i=registry.pages.findIndex(p=>p.slug===review?.slug),previous=registry.pages[i];if(!previous||previous.sha256!==expectedHash)throw Error('Stale or missing frozen page');
 const manifest=JSON.parse(await readFile(join(root,'data/acquisition/staged-manifest.json'),'utf8')),sources=await sourceRecords(root);
 const e=manifest.entries.find(x=>x.slug===previous.slug&&x.state==='generated_pending_independent_review');if(!e||e.revision!==previous.revision+1||e.topic_key!==previous.topic_key||e.canonical!==previous.canonical_parent||e.content_hash===previous.sha256)throw Error('Revision must preserve route and topic and advance exactly one version');
 validateReview(review,e,sources);if(review.reviewed_at<previous.accepted_at)throw Error('Revision review predates accepted version');
 const raw=JSON.parse(await readFile(join(root,'data/acquisition/pilot-assets.json'),'utf8'));const a=raw.assets.find(x=>x.slug===e.slug);
 if(!a||digest(JSON.stringify({policy,asset:a,sources:a.source_ids.map(id=>sources.get(id))}))!==e.candidate_hash)throw Error('Candidate changed after staging');
 const html=await readFile(join(root,'data/acquisition/staged',e.slug+'.html'),'utf8');if(digest(html)!==e.content_hash||html!==renderCandidate(a,sources))throw Error('Staged content changed');
 // Verify distinctness against all other accepted routes, not just the staged pilot.
 if(registry.pages.some((p,n)=>n!==i&&(p.topic_key===e.topic_key||similarity(p.title,a.title)>=.8)))throw Error('Revision overlaps another accepted page');
 const receipt=JSON.stringify(review,null,2)+'\n',receiptPath=`data/acquisition/reviews/${e.slug}-${e.revision}.json`;
 const contentPath=`data/acquisition/frozen/${e.slug}-${e.revision}-${e.content_hash}.html`;
 const oldRecord=JSON.stringify(previous,null,2)+'\n',oldHash=digest(oldRecord),historyPath=`data/acquisition/history/${e.slug}-${previous.revision}-${oldHash}.json`;
 // Never overwrite immutable files, including an interrupted prior attempt. Exact
 // matching bytes can be reused to recover a pre-commit interruption.
 const immutable=async(path,bytes)=>{const f=join(root,path);await mkdir(resolve(f,'..'),{recursive:true});try{await writeFile(f,bytes,{flag:'wx'});}catch(err){if(err.code!=='EEXIST'||digest(await readFile(f))!==digest(bytes))throw err;}};
 await immutable(historyPath,oldRecord);await immutable(contentPath,html);await immutable(receiptPath,receipt);
 const next={slug:e.slug,topic_key:e.topic_key,title:a.title,description:a.answer,canonical_parent:e.canonical,revision:e.revision,candidate_hash:e.candidate_hash,sha256:e.content_hash,accepted_at:review.reviewed_at,review_receipt:receiptPath,review_sha256:digest(receipt),sources:e.source_ids.map(id=>sources.get(id)),content_path:contentPath,previous_record:historyPath,previous_sha256:oldHash,revision_reason:reason};
 registry.pages[i]=next;await atomic(registryFile,JSON.stringify(registry,null,2)+'\n');return next;
});}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [command,file,expected,reason]=process.argv.slice(2);if(command==='stage'){const m=await stage();console.log(JSON.stringify({admitted:m.admitted,rejected:m.rejected}));}else if(command==='accept'&&file){console.log(await accept('.',JSON.parse(await readFile(file,'utf8'))));await (await import('./p2-observations.mjs')).update('.');}else if(command==='supersede'&&file&&expected&&reason){console.log(await supersede('.',JSON.parse(await readFile(file,'utf8')),expected,reason));await (await import('./p2-observations.mjs')).update('.');}else throw Error('Usage: node scripts/p2-admission.mjs stage | accept <independent-review.json> | supersede <review.json> <current-sha256> <reason>');
}
