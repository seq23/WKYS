import {taxonomy as t} from '../server/targeting-taxonomy.mjs';
import {mkdir,writeFile,readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
// Shards are compared and hashed by their JSONL content, never by gzip bytes: gzip output differs by platform
// (header OS byte and deflate build; Linux CI vs macOS), so a byte check reported drift on unchanged rows.
const dir='data/acquisition';
const hash=x=>createHash('sha256').update(x).digest('hex');
const ids=x=>Object.keys(x).sort();
const personalTriggers=new Set(['life_admin','chief_of_staff','handoff','planning','productivity','unused_licenses']);
const soloTriggers=new Set(['solo_capacity','launch','handoff','planning','productivity','growth','stalled','unused_licenses','integration','vendor']);
const ventureTriggers=new Set(['venture_overload','chief_of_staff','launch','handoff','planning','productivity','growth','acquisition','integration','vendor','stalled','unused_licenses']);
const special=new Set(['life_admin','chief_of_staff','solo_capacity','venture_overload','launch']);
const portfolio=new Set(['pe_backed','holding','search_fund','rollup','franchise','multi_industry']);
function allowed(role,industry,trigger){
 const b=t.roles[role].buyer;
 if(b==='individual')return industry==='personal'&&personalTriggers.has(trigger);
 if(industry==='personal')return false;
 if(b==='solo')return !portfolio.has(industry)&&soloTriggers.has(trigger);
 if(b==='combined'||b==='multi_venture')return ventureTriggers.has(trigger);
 if(industry==='multi_industry'&&b!=='pe')return false;
 if(b==='pe'&&!portfolio.has(industry))return false;
 if(special.has(trigger))return false;
 if(trigger==='support_backlog'&&!['cx','coo','gm','department_head','owner','ceo','shared_services','ai_lead','caio','process','transformation'].includes(role))return false;
 return true;
}
export function runway(){const shards=new Map();let raw=0,rejected=0;const seen=new Set();for(const role of ids(t.roles))for(const industry of ids(t.industries))for(const trigger of ids(t.triggers))for(const intent of ids(t.intent)){raw++;if(!allowed(role,industry,trigger)){rejected++;continue;}const key=[role,industry,trigger,intent].join(':');if(seen.has(key))throw Error('duplicate '+key);seen.add(key);const risk=t.industries[industry].risk==='regulated'?'regulated_review': ['combined','multi_venture'].includes(t.roles[role].buyer)?'cross_boundary_review':'ordinary';const row=[role,industry,trigger,intent,risk];if(!shards.has(role))shards.set(role,[]);shards.get(role).push(row);}return {shards,raw,rejected,count:seen.size};}
export async function materialize(check=false){const {shards,raw,rejected,count}=runway();const manifest={schema:1,taxonomy:t.version,columns:['role','industry','trigger','intent','risk'],state:'planning_opportunity_only',raw,rejected,opportunities:count,admitted:0,published:0,indexed:null,verified_citations:null,shards:[]};if(!check)await mkdir(dir,{recursive:true});for(const [role,rows] of shards){const jsonl=rows.map(r=>JSON.stringify(r)).join('\n')+'\n';const file=`${role}.jsonl.gz`;manifest.shards.push({file,count:rows.length,jsonl_sha256:hash(jsonl)});const stored=await readFile(`${dir}/${file}`).then(b=>hash(gunzipSync(b)),()=>null);if(check){if(stored!==hash(jsonl))throw Error('shard drift '+file);}else if(stored!==hash(jsonl))await writeFile(`${dir}/${file}`,gzipSync(jsonl,{level:9}));}const output=JSON.stringify(manifest,null,2)+'\n';if(check){if(await readFile(`${dir}/manifest.json`,'utf8')!==output)throw Error('manifest drift');const files=(await readdir(dir)).filter(x=>x.endsWith('.jsonl.gz')).sort();if(JSON.stringify(files)!==JSON.stringify(manifest.shards.map(x=>x.file).sort()))throw Error('unexpected shards');}else await writeFile(`${dir}/manifest.json`,output);return manifest;}
if(process.argv[1]&&import.meta.url===new URL(process.argv[1],'file:').href){const m=await materialize(process.argv.includes('--check'));console.log(JSON.stringify({raw:m.raw,rejected:m.rejected,opportunities:m.opportunities,shards:m.shards.length}));}
