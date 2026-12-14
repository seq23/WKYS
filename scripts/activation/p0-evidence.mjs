// Acceptance evidence only. No provider calls and no release authorization.
import assert from 'node:assert/strict';
import {readFileSync,lstatSync,writeFileSync,realpathSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
export const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
export const sha=b=>createHash('sha256').update(b).digest('hex');
export const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function regular(path){const st=lstatSync(path);assert.ok(st.isFile()&&st.size<=64*1024*1024,'Expected bounded regular evidence file');return readFileSync(path);}
export const readJSON=path=>JSON.parse(regular(path));
export function writeJSON(path,value){writeFileSync(path,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});}
export function candidate(env=process.env,base=root){
 const sourceSha256=env.WKYS_ACCEPTANCE_SOURCE_SHA256;assert.ok(hex(sourceSha256),'Exact nested ZIP digest required');const zip=resolve(env.WKYS_ACCEPTANCE_SOURCE_ZIP);assert.equal(sha(regular(zip)),sourceSha256,'Nested candidate ZIP differs');
 const bytes=regular(env.WKYS_ACCEPTANCE_SOURCE_MANIFEST),manifest=JSON.parse(bytes);assert.ok(manifest&&typeof manifest==='object'&&!Array.isArray(manifest)&&Object.keys(manifest).length>=374&&Object.hasOwn(manifest,'scripts/p0-consolidated-acceptance.mjs'));
 base=realpathSync(base);
 for(const [name,digest] of Object.entries(manifest)){assert.ok(!name.startsWith('/')&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..')&&hex(digest),'Unsafe source manifest');const file=resolve(base,name);assert.ok(file.startsWith(base+'/'));assert.equal(realpathSync(file),file,'Symlinked source denied');assert.equal(sha(regular(file)),digest,'Source manifest mismatch: '+name);}
 // Python standard library is already needed for the browser acceptance lane.
 // Verify archive membership and bytes as well as the extracted tree, without extracting it.
 const check=spawnSync('python3',['-c',`import sys,json,zipfile,hashlib,stat
m=json.load(sys.stdin)
with zipfile.ZipFile(sys.argv[1]) as z:
 e=z.infolist(); names=[x.filename for x in e]
 assert len(names)==len(set(names)) and set(names)==set(m)
 assert sum(x.file_size for x in e)<=256*1024*1024
 for x in e:
  assert not x.is_dir() and not stat.S_ISLNK(x.external_attr>>16) and x.file_size<=64*1024*1024
  assert hashlib.sha256(z.read(x)).hexdigest()==m[x.filename]
`,zip],{input:bytes,encoding:'utf8',env:{PATH:process.env.PATH,HOME:process.env.HOME||''},timeout:30000,maxBuffer:65536});assert.equal(check.status,0,'Archive inventory/manifest verification failed');assert.ok(!check.error);

 return {repository:'seq23/WKYS',sourceSha256,sourceManifestSha256:sha(bytes),sourceFilesVerified:Object.keys(manifest).length};
}
export function sameCandidate(r,c){assert.equal(r.repository,c.repository);assert.equal(r.sourceSha256,c.sourceSha256);assert.equal(r.sourceManifestSha256,c.sourceManifestSha256);assert.equal(r.productionChanges,false);}
// The release buyer whose run also proves local delivery (Mailpit notice, signed synthetic booking).
export const DELIVERY_PROFILE='buyer-owner';
export function deliveryProof(r,c){
 sameCandidate(r,c);assert.equal(r.state,'passed');assert.equal(r.generation,'passed');assert.equal(r.profileId,DELIVERY_PROFILE);assert.equal(r.auth,'local_supabase_mailpit');
 const d=r.delivery;assert.ok(d);assert.equal(d.mode,'local_mailpit_signed_synthetic_callbacks');assert.equal(d.state,'passed');for(const k of ['realEmailProvider','realCalendarProvider','hostedCron'])assert.equal(d[k],false);
 const m=d.mail,b=d.booking;assert.ok(m&&b);assert.equal(m.sendCount,1);assert.match(m.jobId,/^[a-f0-9-]{36}$/);for(const k of ['mailpitId','invitationMailpitId'])assert.match(m[k],/^[A-Za-z0-9_-]+$/);assert.notEqual(m.mailpitId,m.invitationMailpitId);assert.ok(hex(m.payloadSha256)&&hex(m.syntheticEventSha256));assert.ok(Array.isArray(m.schedulerReceipts)&&m.schedulerReceipts.length>=3&&m.schedulerReceipts.length<=10&&m.schedulerReceipts.every(x=>x.failed===false&&x.lanes?.business&&x.lanes?.notifications));
 assert.equal(b.ownership,2);assert.equal(b.distinctEvents,3);assert.equal(b.realAppointment,false);assert.equal(b.uids.length,2);assert.equal(new Set(b.uids).size,2);assert.equal(b.callbackHashes.length,3);assert.equal(new Set(b.callbackHashes).size,3);assert.ok(b.callbackHashes.every(hex));assert.deepEqual(b.finalStates,['cancelled','superseded']);
 for(const name of ['local scheduler private lanes, pause/authorization, single Mailpit capture and signed synthetic email replay','signed synthetic consultation create, reschedule, cancel, replay and authenticated ownership'])assert.equal(r.steps.filter(s=>s.name===name&&s.status==='passed').length,1);
 return {runId:r.runId,mailpitId:m.mailpitId,schedulerTicks:m.schedulerReceipts.length,bookingUids:b.uids,mode:d.mode};
}
