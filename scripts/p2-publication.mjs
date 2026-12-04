// Only reviewed, frozen pages can enter the public build. Unreviewed engine output stays private.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {policy,validateReview} from './p2-admission.mjs';
export const digest=b=>createHash('sha256').update(b).digest('hex');
const slugOk=s=>typeof s==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)&&s.length<=100;
export async function acceptedQuestions(root='.'){
 const registry=JSON.parse(await readFile(join(root,'data/acquisition/accepted.json'),'utf8'));
 if(!Array.isArray(registry.pages)||registry.pages.length>15||!(registry.schema===2||(registry.schema===1&&registry.pages.length===0)))throw Error('Invalid acquisition acceptance registry');
 const seen=new Set(),topics=new Set(),out=[];
 for(const p of registry.pages){
  if(!slugOk(p.slug)||seen.has(p.slug)||!slugOk(p.topic_key)||topics.has(p.topic_key)||!Number.isInteger(p.revision)||p.revision<1||!/^\d{4}-\d{2}-\d{2}$/.test(p.accepted_at)||!Array.isArray(p.sources)||new Set(p.sources.map(s=>s.url)).size<2||new Set(p.sources.map(s=>s.id)).size!==p.sources.length||!p.sources.every(s=>slugOk(s.id)&&typeof s.url==='string'&&s.url.startsWith('https://')&&typeof s.claim==='string'&&s.claim.trim()&&/^\d{4}-\d{2}-\d{2}$/.test(s.checked_at))||p.review_receipt!==`data/acquisition/reviews/${p.slug}-${p.revision}.json`||typeof p.title!=='string'||typeof p.description!=='string')throw Error('Invalid acceptance record');
  seen.add(p.slug);topics.add(p.topic_key);
  const receipt=await readFile(join(root,p.review_receipt));if(digest(receipt)!==p.review_sha256)throw Error('Frozen review receipt changed: '+p.slug);
  const review=JSON.parse(receipt),sources=new Map(p.sources.map(s=>[s.id,s]));validateReview(review,{slug:p.slug,revision:p.revision,candidate_hash:p.candidate_hash,content_hash:p.sha256,source_ids:[...sources.keys()]},sources);if(review.reviewed_at!==p.accepted_at)throw Error('Review date mismatch');
  if(p.content_path!==undefined){
   if(p.revision<2||p.content_path!==`data/acquisition/frozen/${p.slug}-${p.revision}-${p.sha256}.html`||typeof p.revision_reason!=='string'||p.revision_reason.trim().length<12)throw Error('Invalid frozen revision pointer');
   let current=p;for(let depth=0;current.content_path!==undefined;depth++){
    if(depth>=100||!(/^[a-f0-9]{64}$/.test(current.previous_sha256||''))||current.previous_record!==`data/acquisition/history/${p.slug}-${current.revision-1}-${current.previous_sha256}.json`)throw Error('Invalid frozen revision chain');
    const history=await readFile(join(root,current.previous_record));if(digest(history)!==current.previous_sha256)throw Error('Frozen revision history changed');
    const old=JSON.parse(history);if(old.slug!==p.slug||old.topic_key!==p.topic_key||old.canonical_parent!==p.canonical_parent||old.revision!==current.revision-1||old.sha256===current.sha256||old.accepted_at>current.accepted_at)throw Error('Invalid frozen revision ancestry');
    const oldPath=old.content_path??`questions/${p.slug}/index.html`;if(old.content_path!==undefined&&oldPath!==`data/acquisition/frozen/${p.slug}-${old.revision}-${old.sha256}.html`)throw Error('Invalid historical content pointer');
    if(digest(await readFile(join(root,oldPath)))!==old.sha256)throw Error('Frozen historical content changed');
    if(old.review_receipt!==`data/acquisition/reviews/${p.slug}-${old.revision}.json`||digest(await readFile(join(root,old.review_receipt)))!==old.review_sha256)throw Error('Frozen historical review changed');
    current=old;
   }
  }else if(p.previous_record!==undefined||p.previous_sha256!==undefined)throw Error('Unexpected revision history pointer');
  const bytes=await readFile(join(root,p.content_path??`questions/${p.slug}/index.html`));if(digest(bytes)!==p.sha256)throw Error(`Frozen question changed: ${p.slug}`);const html=bytes.toString();
  if(!html.includes(`<link rel="canonical" href="https://wekeepyouspry.com/questions/${p.slug}/">`)||!html.includes('/ai-opportunity-assessment')||!html.includes('/free-ai-tools')||!html.includes('/sample-blueprint'))throw Error(`Missing canonical or conversion links: ${p.slug}`);
  out.push({slug:p.slug,html,modified:p.accepted_at,title:p.title,description:p.description,canonical_parent:p.canonical_parent});
 }
 return out;
}
