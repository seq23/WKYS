// The disposable CI Supabase must bind only ports below the runner's ephemeral range (scripts/e2e/supabase-ports.mjs).
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {lowerPorts,EPHEMERAL_START} from './e2e/supabase-ports.mjs';
// The port keys of `supabase init` (CLI 3.5.0, pinned in ci.yml), with its comments and trailing commas.
const init=`{
  // Port to use for the API URL.
  "api": {"enabled": true, "port": 54321,},
  "db": {"port": 54322, "shadow_port": 54320, "pooler": {"enabled": false, "port": 54329,},},
  "studio": {"enabled": true, "port": 54323,},
  "local_smtp": {"enabled": true, "port": 54324,
    // "smtp_port": 54325,
  },
  "edge_runtime": {"inspector_port": 8083,},
  "analytics": {"enabled": true, "port": 54327,},
}`;
const dir=mkdtempSync(join(tmpdir(),'wkys-ports-')),file=join(dir,'config.jsonc');writeFileSync(file,init);
const run=f=>{try{return {code:0,out:execFileSync('node',['scripts/e2e/supabase-ports.mjs',f],{encoding:'utf8',stdio:'pipe'})};}catch(e){return {code:e.status,out:String(e.stderr)};}};
let r=run(file);assert.equal(r.code,0,r.out);
const c=JSON.parse(readFileSync(file,'utf8'));
assert.equal(c.db.port,24322,'CI DB URL in ci.yml uses 24322');
assert.deepEqual([c.api.port,c.db.shadow_port,c.db.pooler.port,c.studio.port,c.local_smtp.port,c.analytics.port],[24321,24320,24329,24323,24324,24327]);
assert.equal(c.edge_runtime.inspector_port,8083,'ports outside 5432x are left alone');
const ports=[];JSON.stringify(c,(k,v)=>{if(/port$/.test(k))ports.push(v);return v;});assert.ok(ports.length===8&&ports.every(p=>p<EPHEMERAL_START),ports.join());
// A port that cannot be moved, or a config with no database port, stops the job.
writeFileSync(file,init.replace('"inspector_port": 8083','"inspector_port": 40000'));r=run(file);assert.equal(r.code,1);assert.match(r.out,/SUPABASE_PORT_IN_EPHEMERAL_RANGE: edge_runtime\.inspector_port=40000/);
writeFileSync(file,'{"api":{"port":54321}}');r=run(file);assert.equal(r.code,1);assert.match(r.out,/SUPABASE_DB_PORT_NOT_MOVED/);
assert.equal(run(join(dir,'missing.jsonc')).code!==0,true);
// ci.yml points both Supabase jobs at the moved ports and no longer narrows the ephemeral range.
const ci=readFileSync('.github/workflows/ci.yml','utf8');
assert.equal((ci.match(/supabase-ports\.mjs" supabase\/config\.jsonc\n\s+supabase start/g)||[]).length,2,'both jobs move ports right before supabase start');
assert.doesNotMatch(ci,/:5432[0-9]|ip_local_port_range/);
assert.equal((ci.match(/127\.0\.0\.1:24322\/postgres/g)||[]).length,4);
assert.deepEqual(lowerPorts({db:{port:54322}}).moved,['db.port=24322']);
console.log('Supabase CI ports: every host port below '+EPHEMERAL_START+'; a port left high or a missing db port stops the job.');
