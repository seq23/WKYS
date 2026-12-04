// Read-only adapter for the pinned shared Search Loop FIND output. Discovery is not admission.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {taxonomy} from '../server/targeting-taxonomy.mjs';
import {LANDING} from '../site/pages/index.mjs';
const key=s=>s.toLowerCase().replace(/[^a-z0-9 ]/g,' ').replace(/\s+/g,' ').trim();
const tokens=s=>new Set(key(s).split(' ').filter(w=>w.length>2&&!['how','the','for','and','with','your','what','from','can','does'].includes(w)));
const similar=(a,b)=>{const x=tokens(a),y=tokens(b);return [...x].filter(t=>y.has(t)).length/(new Set([...x,...y]).size||1);};
const safe=q=>typeof q==='string'&&q.length>=8&&q.length<=180&&/^[a-zA-Z0-9 ,?()'&-]+$/.test(q)&&!/(?:https?|www\.|\b\d{5,}\b|password|social security|api key)/i.test(q);
// Query wording is evidence of a topic, never evidence of a person's identity,
// budget, mandate, authority, company or actual demand. Preserve ambiguity.
export function queryContext(query){
 const q=' '+key(query)+' ', out={};
 for(const dim of ['roles','industries','functions','triggers','intent','scopes']){
  const hits=[];
  for(const [id,v] of Object.entries(taxonomy[dim])){
   const matches=[v.label,...v.aliases,id.replaceAll('_',' ')].map(key).filter(a=>a.length>=3&&q.includes(' '+a+' '));
   if(matches.length)hits.push({id,matched:[...new Set(matches)].sort()});
  }
  out[dim]={value:hits.length===1?hits[0].id:'unknown',matches:hits};
 }
 return {kind:'query_text_only',taxonomy:taxonomy.version,dimensions:out,confidence:'unverified_topic_hypothesis',buyer_authority:null,funding:null,company:null,fit_score:null};
}
function signalEvidence(t){
 const out={};if(t.priority===true)out.priority_topic=true;if(t.comparison===true)out.comparison_screen=true;
 const p=t.signals?.gsc_position;if(typeof p==='number'&&Number.isFinite(p)&&p>0&&p<=1000)out.gsc_position=p;
 return out;
}
// Bounded, persisted discovery queue. Older unresolved entries survive quota stops.
export function mergeDiscovery(prior,fresh,existing=[]){
 if(prior?.schema!==1||!Array.isArray(prior.items)||prior.items.length>150)throw Error('Invalid discovery checkpoint');
 const items=[],ids=new Set();
 for(const item of [...prior.items,...(fresh?.items||[])]){
  if(!safe(item.query)||item.id!==createHash('sha256').update(key(item.query)).digest('hex').slice(0,24)||!(/^[a-f0-9]{64}$/.test(item.source_sha256||'')))throw Error('Invalid queued discovery evidence');
  if(ids.has(item.id)||existing.some(q=>key(q)===key(item.query)||similar(q,item.query)>=.8)||items.some(x=>similar(x.query,item.query)>=.8))continue;
  if(items.length>=150)break;
  ids.add(item.id);items.push({id:item.id,query:item.query,state:'discovered_unqualified',source_sha256:item.source_sha256,context:queryContext(item.query),evidence:Object.fromEntries(Object.entries(item.evidence||{}).filter(([k,v])=>['priority_topic','comparison_screen'].includes(k)&&v===true||k==='gsc_position'&&typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=1000)),confidence:null,fit_score:null});
 }
 return {schema:1,items};
}
export function importDiscovery(raw,site,existing=[]){
 if(raw?.schema!=='search-loop-targets-v1'||raw.site!==site||!Array.isArray(raw.targets)||!Array.isArray(raw.strengthen)||raw.targets.length>1000)throw Error('Unexpected pinned FIND contract');
 const source_sha256=createHash('sha256').update(JSON.stringify(raw)).digest('hex');
 const seen=[],reasons={};const reject=r=>reasons[r]=(reasons[r]||0)+1;
 for(const t of raw.targets){const q=t?.query;if(!safe(q)){reject('unsafe_or_invalid_query');continue;}if(existing.some(x=>key(x)===key(q)||similar(x,q)>=.8)||seen.some(x=>key(x.query)===key(q)||similar(x.query,q)>=.8)){reject('existing_or_duplicate');continue;}if(seen.length>=150){reject('queue_ceiling');continue;}seen.push({id:createHash('sha256').update(key(q)).digest('hex').slice(0,24),query:q,state:'discovered_unqualified',source_sha256,context:queryContext(q),evidence:signalEvidence(t),confidence:null,fit_score:null});}
 return {schema:1,site,source_schema:raw.schema,source_sha256:createHash('sha256').update(JSON.stringify(raw)).digest('hex'),discovered:seen.length,rejected:raw.targets.length-seen.length,reasons,strengthen_count:raw.strengthen.length,items:seen};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [input,output]=process.argv.slice(2);if(!input||!output)throw Error('Usage: node scripts/p2-discovery-import.mjs INPUT OUTPUT');
 const cfg=JSON.parse(await readFile('search-loop.config.json','utf8')),pilot=JSON.parse(await readFile('data/acquisition/pilot-assets.json','utf8'));
 const report=importDiscovery(JSON.parse(await readFile(input,'utf8')),cfg.site,[...pilot.assets.flatMap(x=>[x.title,x.query]),...LANDING.map(x=>x.h1).filter(Boolean)]);
 await mkdir(dirname(output),{recursive:true});await writeFile(output,JSON.stringify(report,null,2)+'\n');console.log(`FIND import: ${report.discovered} discovered; ${report.rejected} rejected; no admission or publication`);
}
