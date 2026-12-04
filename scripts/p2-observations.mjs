// Evidence-bound acquisition observations. Reuse the pinned Search Loop connectors;
// observation and submission are different operations. Nothing calls providers by default.
import {readFile,writeFile,rename,rm,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {acceptedQuestions,digest} from './p2-publication.mjs';
const pin='ccddf601b85517f275b83f7a7160ffa6d32309bb',base='https://wekeepyouspry.com';
const path='data/acquisition/observation-ledger.json',modulePath='server/acquisition-observations.mjs';
const readJson=async p=>JSON.parse(await readFile(p,'utf8'));
const dateOk=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const hashOk=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const plain=(s,max)=>typeof s==='string'&&s.length>0&&s.length<=max&&!/[<>\u0000-\u001f]/.test(s)&&!/(?:\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|\b\d{5,}\b|password|api key)/i.test(s);
const urlOk=u=>typeof u==='string'&&/^https:\/\/wekeepyouspry\.com\/questions\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(u);
const counts=x=>Number.isInteger(x)&&x>=0;
async function atomic(p,bytes){await mkdir(resolve(p,'..'),{recursive:true});const t=p+'.'+randomUUID()+'.tmp';try{await writeFile(t,bytes,{flag:'wx'});await rename(t,p);}finally{await rm(t,{force:true});}}
function safeSource(u){try{const x=new URL(u);return x.protocol==='https:'&&!x.username&&!x.password&&!x.search&&!x.hash&&x.hostname.includes('.')&&!/^(?:localhost|\d|\[)/.test(x.hostname)&&u.length<=500;}catch{return false;}}
export async function acceptedRoutes(root){return (await acceptedQuestions(root)).map(p=>({url:base+'/questions/'+p.slug+'/',sha256:digest(p.html)}));}
export async function observe(root,{inspectUrl,searchAnalytics,readPublic,site,now=new Date(),limit=15}={}){
 if(!['sc-domain:wekeepyouspry.com','https://wekeepyouspry.com/'].includes(site)||typeof inspectUrl!=='function'||typeof searchAnalytics!=='function'||typeof readPublic!=='function'||!Number.isInteger(limit)||limit<1||limit>15)throw Error('Exact read-only Search Console property and bounded adapters required');
 const routes=(await acceptedRoutes(root)).slice(0,limit),start=new Date(now-31*86400000).toISOString().slice(0,10),end=new Date(now-3*86400000).toISOString().slice(0,10);
 const receipt={schema:1,kind:'search_observation',provider:'google_search_console',engine_ref:pin,property:site,observed_at:now.toISOString(),window:{start,end},routes:[],analytics_status:'unavailable'};
 if(!routes.length){receipt.analytics_status='no_accepted_routes';return receipt;}
 // Only measure current accepted bytes. A provider error or stale hosted file is not a zero or a deployment.
 for(const p of routes){const row={...p,deployment:'unverified',index_status:'unknown',clicks:null,impressions:null,position:null};let live;try{live=await readPublic(p.url);}catch{}if(live?.status===200&&typeof live.body==='string'&&digest(live.body)===p.sha256){row.deployment='exact_bytes_observed';row.deployment_evidence_sha256=digest(live.body);let result;try{result=await inspectUrl(site,p.url);}catch{}if(result?.ok&&['PASS','FAIL','NEUTRAL'].includes(result.verdict)){row.index_status=result.verdict==='PASS'?'indexed':'not_confirmed_indexed';row.inspection_evidence={verdict:result.verdict,coverage:typeof result.coverage==='string'?result.coverage.slice(0,200):null};}}receipt.routes.push(row);}
 const deployed=receipt.routes.filter(r=>r.deployment==='exact_bytes_observed');if(!deployed.length){receipt.analytics_status='no_exact_deployment';return receipt;}
 let analytics;try{analytics=await searchAnalytics(site,{startDate:start,endDate:end,dimensions:['page'],rowLimit:25000});}catch{}
 if(!analytics?.ok||!Array.isArray(analytics.rows)||analytics.rows.length>25000)return receipt;
 receipt.analytics_status=analytics.rows.length===25000?'possibly_truncated':'available';
 for(const row of deployed){const matches=analytics.rows.filter(x=>x.keys?.length===1&&x.keys[0]===row.url);if(matches.length!==1)continue;const r=matches[0];if(counts(r.clicks)&&counts(r.impressions)&&r.clicks<=r.impressions&&typeof r.position==='number'&&Number.isFinite(r.position)&&r.position>=0){row.clicks=r.clicks;row.impressions=r.impressions;row.position=r.position;}}
 return receipt;
}
// Submission is a separate provider mutation, explicitly authorized and bound to exact live bytes.
export async function submit(root,{submitIndexNow,cfg,readPublic,approved=false,now=new Date()}={}){
 if(approved!==true||typeof submitIndexNow!=='function'||cfg?.base_url!==base||typeof readPublic!=='function')throw Error('Explicit indexing submission authorization required');
 const routes=await acceptedRoutes(root),ledger=await readJson(join(root,path));summarize(ledger,routes);const submitted=new Set(ledger.receipts.filter(r=>r.kind==='index_submission'&&r.submitted>0).flatMap(r=>r.routes.map(x=>x.url+'|'+x.sha256)));const attemptedRecently=new Set(ledger.receipts.filter(r=>r.kind==='index_submission'&&r.submitted===null&&now.getTime()-Date.parse(r.observed_at)>=0&&now.getTime()-Date.parse(r.observed_at)<24*3600000).flatMap(r=>r.routes.map(x=>x.url+'|'+x.sha256)));const verified=[];for(const p of routes){if(submitted.has(p.url+'|'+p.sha256)||attemptedRecently.has(p.url+'|'+p.sha256))continue;let r;try{r=await readPublic(p.url);}catch{}if(r?.status===200&&typeof r.body==='string'&&digest(r.body)===p.sha256)verified.push(p);}
 if(!verified.length)return {schema:1,kind:'index_submission',provider:'indexnow',engine_ref:pin,observed_at:now.toISOString(),routes:[],status:{},submitted:0};
 const result=await submitIndexNow(cfg,verified.map(x=>x.url));const status={};for(const host of ['api.indexnow.org','www.bing.com'])if(Number.isInteger(result?.status?.[host])&&result.status[host]>=100&&result.status[host]<=599)status[host]=result.status[host];
 return {schema:1,kind:'index_submission',provider:'indexnow',engine_ref:pin,observed_at:now.toISOString(),routes:verified,status,submitted:Object.values(status).some(s=>s===200||s===202)?verified.length:null};
}
export function citationRecord(input,routeSet){
 // Explicit operator-reviewed public evidence, never a self-reported potential citation or AI miss.
 if(!input||!['google_ai_overview','bing_copilot','chatgpt','perplexity','gemini','other_public_source'].includes(input.provider)||!dateOk(input.observed_at)||!plain(input.query,180)||!urlOk(input.url)||!routeSet.has(input.url)||!safeSource(input.evidence_url)||!plain(input.reviewed_by,120)||!plain(input.excerpt,8000)||!input.excerpt.includes(input.url)||input.confirmed_external!==true)throw Error('Citation requires reviewed public evidence with exact accepted URL');
 return {schema:1,kind:'reviewed_citation',provider:input.provider,observed_at:input.observed_at,query:input.query,url:input.url,sha256:routeSet.get(input.url),evidence_url:input.evidence_url,excerpt:input.excerpt,reviewed_by:input.reviewed_by,evidence_sha256:digest(JSON.stringify({provider:input.provider,observed_at:input.observed_at,query:input.query,url:input.url,evidence_url:input.evidence_url,excerpt:input.excerpt}))};
}
function validateReceipt(r){
 if(r?.schema!==1||!dateOk(r.observed_at))throw Error('Invalid observation receipt');
 if(r.kind==='reviewed_citation'){const expected=citationRecord({...r,confirmed_external:true},new Map([[r.url,r.sha256]]));if(!hashOk(r.sha256)||JSON.stringify(expected)!==JSON.stringify(r))throw Error('Invalid citation evidence');return;}
 if(r.engine_ref!==pin||!Array.isArray(r.routes)||r.routes.length>15||new Set(r.routes.map(x=>x.url)).size!==r.routes.length||r.routes.some(x=>!urlOk(x.url)||!hashOk(x.sha256)))throw Error('Invalid provider route evidence');
 if(r.kind==='search_observation'){
  if(r.provider!=='google_search_console'||!['sc-domain:wekeepyouspry.com','https://wekeepyouspry.com/'].includes(r.property)||!['unavailable','available','possibly_truncated','no_accepted_routes','no_exact_deployment'].includes(r.analytics_status)||!/^\d{4}-\d{2}-\d{2}$/.test(r.window?.start)||!/^\d{4}-\d{2}-\d{2}$/.test(r.window?.end)||r.window.start>r.window.end)throw Error('Invalid search observation');
  for(const x of r.routes){if(!['unverified','exact_bytes_observed'].includes(x.deployment)||!['unknown','indexed','not_confirmed_indexed'].includes(x.index_status)||x.deployment==='unverified'&&(x.index_status!=='unknown'||x.clicks!==null||x.impressions!==null||x.position!==null)||x.deployment==='exact_bytes_observed'&&x.deployment_evidence_sha256!==x.sha256||x.index_status==='indexed'&&x.inspection_evidence?.verdict!=='PASS'||x.index_status==='not_confirmed_indexed'&&!['FAIL','NEUTRAL'].includes(x.inspection_evidence?.verdict)||!(x.clicks===null&&x.impressions===null&&x.position===null||counts(x.clicks)&&counts(x.impressions)&&x.clicks<=x.impressions&&Number.isFinite(x.position)&&x.position>=0))throw Error('Invalid search metric evidence');}
 }else if(r.kind==='index_submission'){if(r.provider!=='indexnow'||!r.status||Object.entries(r.status).some(([k,v])=>!['api.indexnow.org','www.bing.com'].includes(k)||!Number.isInteger(v)||v<100||v>599)||r.submitted!==(r.routes.length===0?0:Object.values(r.status).some(s=>s===200||s===202)?r.routes.length:null))throw Error('Invalid submission receipt');}else throw Error('Unknown observation kind');
}
export function summarize(ledger,routes){
 if(ledger?.schema!==1||!Array.isArray(ledger.receipts)||ledger.receipts.length>2000)throw Error('Invalid observation ledger');const seen=new Set();for(const r of ledger.receipts){validateReceipt(r);const key=digest(JSON.stringify(r));if(seen.has(key))throw Error('Duplicate observation receipt');seen.add(key);}
 const current=new Map(routes.map(x=>[x.url,x.sha256]));const valid=(x)=>current.get(x.url)===x.sha256;
 const latest=ledger.receipts.filter(r=>r.kind==='search_observation').sort((a,b)=>b.observed_at.localeCompare(a.observed_at))[0];const rows=latest?.routes.filter(valid)||[];const measured=rows.filter(x=>x.clicks!==null);const cited=new Set(ledger.receipts.filter(r=>r.kind==='reviewed_citation'&&valid(r)).map(r=>[r.provider,r.observed_at.slice(0,10),r.query.toLowerCase().trim(),r.url].join('|')));
 const submitted=new Set(ledger.receipts.filter(r=>r.kind==='index_submission'&&r.submitted>0).flatMap(r=>r.routes.filter(valid).map(x=>x.url)));
 return {schema:1,accepted_routes:routes.length,observed_at:latest?.observed_at??null,search_window:latest?.window??null,exact_deployed:latest?rows.filter(x=>x.deployment==='exact_bytes_observed').length:null,indexed_confirmed:latest?rows.filter(x=>x.index_status==='indexed').length:null,index_unknown:latest?routes.length-rows.filter(x=>x.index_status!=='unknown').length:null,measured_routes:latest?measured.length:null,observed_clicks:measured.length?measured.reduce((n,x)=>n+x.clicks,0):null,observed_impressions:measured.length?measured.reduce((n,x)=>n+x.impressions,0):null,analytics_status:latest?.analytics_status??'not_read',submitted_routes:submitted.size,reviewed_citation_observations:cited.size,citation_coverage:'manual_reviewed_evidence_only',qualified_visits:null,causal_conversion_rate:null};
}
const render=s=>'// Generated from private acquisition observation ledger; no raw evidence or credentials.\nexport const acquisitionObservations = '+JSON.stringify(s,null,2)+';\n';
export async function update(root,receipt,{check=false}={}){
 const routes=await acceptedRoutes(root),ledger=await readJson(join(root,path));if(receipt){validateReceipt(receipt);if(!ledger.receipts.some(r=>digest(JSON.stringify(r))===digest(JSON.stringify(receipt))))ledger.receipts.push(receipt);}
 const summary=summarize(ledger,routes),module=render(summary);
 if(check){if(await readFile(join(root,modulePath),'utf8')!==module)throw Error('Acquisition observation summary is stale');}
 else{await atomic(join(root,path),JSON.stringify(ledger,null,2)+'\n');await atomic(join(root,modulePath),module);}return summary;
}
async function publicRead(url){const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{accept:'text/html'}});if(r.status!==200)return {status:r.status};const type=r.headers.get('content-type')||'';if(!type.includes('text/html'))return {status:r.status};const reader=r.body.getReader();let size=0,chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>500000)throw Error('Hosted content exceeds bound');chunks.push(value);}return {status:r.status,body:Buffer.concat(chunks).toString('utf8')};}finally{await reader.cancel().catch(()=>{});}}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [command,engineOrFile]=process.argv.slice(2),root=resolve('.');
 if(command==='refresh'||command==='check')console.log(await update(root,null,{check:command==='check'}));
 else if(command==='citation'&&engineOrFile){const routes=new Map((await acceptedRoutes(root)).map(x=>[x.url,x.sha256]));console.log(await update(root,citationRecord(await readJson(engineOrFile),routes)));}
 else if(['observe','submit'].includes(command)&&engineOrFile){if(process.env.SPRY_ACQUISITION_OBSERVATION_APPROVED!=='true')throw Error('Observation not authorized');if(command==='submit'&&process.env.SPRY_ACQUISITION_INDEX_SUBMIT_APPROVED!=='true')throw Error('Submission not authorized');const engine=resolve(engineOrFile),{execFileSync}=await import('node:child_process');if(execFileSync('git',['-C',engine,'rev-parse','HEAD'],{encoding:'utf8'}).trim()!==pin)throw Error('Unexpected shared engine revision');const cfg=await readJson(join(root,'search-loop.config.json'));let receipt;if(command==='observe'){const {inspectUrl,searchAnalytics}=await import(pathToFileURL(join(engine,'src/gsc.mjs')).href);receipt=await observe(root,{inspectUrl,searchAnalytics,readPublic:publicRead,site:process.env.GSC_SITE_URL});}else{const {submitIndexNow}=await import(pathToFileURL(join(engine,'src/check.mjs')).href);receipt=await submit(root,{submitIndexNow,cfg,readPublic:publicRead,approved:true});}console.log(await update(root,receipt));}
 else throw Error('Usage: p2-observations.mjs refresh|check|citation FILE|observe ENGINE|submit ENGINE');
}
