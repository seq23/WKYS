// A deploy asks Alex a real question only when the change touches his answer path; otherwise it reads his setup with no model call.
// Runs the real workflow steps (their run: blocks, under bash -eo pipefail like Actions) against stubs, so a wrong wiring goes red here.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,symlinkSync,chmodSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {decide,importClosure,ENTRY} from './alex-changed.mjs';
const REPO=resolve(new URL('..',import.meta.url).pathname);
const wf=f=>readFileSync(join(REPO,'.github/workflows',f),'utf8');
// the run: block of the step with this name (a literal block, indentation removed) and the step's text
const step=(text,name)=>{const lines=text.split('\n');const i=lines.findIndex(l=>l.includes('- name: '+name));assert.ok(i>=0,'step '+name);
 let end=lines.findIndex((l,k)=>k>i&&/^\s*- (name|uses):/.test(l));if(end<0)end=lines.length;const body=lines.slice(i,end);
 const r=body.findIndex(l=>/^\s*run: \|\s*$/.test(l));assert.ok(r>=0,'run block of '+name);const ind=body[r].match(/^\s*/)[0].length+2;
 return {run:body.slice(r+1).map(l=>l.slice(ind)).join('\n'),text:body.join('\n')};};
const sh=(script,{cwd,env={}})=>spawnSync('bash',['-eo','pipefail','-c',script],{cwd,env:{PATH:process.env.PATH,...env},encoding:'utf8'});

// 1. The matcher. Copy, pages and other products' code: setup. Anything on Alex's path, and anything unknown: ask.
for(const f of ['public/privacy/index.html','pages/about.html','assets/styles.css','docs/ALEX-TURN-ON.md','server/health.mjs','scripts/some-other-test.mjs','functions/api/funnel/inquiry.js'])assert.equal(decide([f]),'setup',f);
for(const f of ['functions/api/concierge.js','assets/offer-facts.js','assets/concierge-knowledge.js','assets/concierge-sales.js','assets/blueprint-contents.js','assets/alex-intelligence.js','assets/alex-widget.js','assets/alex-widget.css','assets/presales-concierge.js','server/concierge-budget.mjs','server/concierge-alert.mjs','server/prices.mjs','server/funnel.mjs','functions/_middleware.js','wrangler.toml','model-plan.allow.json'])assert.equal(decide([f]),'ask',f);
assert.equal(decide(['public/a.html','assets/offer-facts.js','docs/x.md']),'ask','one Alex file among many');
for(const none of [[],[''],['  ','\n']])assert.equal(decide(none),'ask','an empty or failed diff is unknown, never "nothing changed"');
// 2. Alex's set is computed, so a new import never slips out of it: every local file the route imports, however deep, is in it and exists.
const closure=importClosure();assert.ok(closure.has(ENTRY));
for(const must of ['server/concierge-budget.mjs','server/concierge-alert.mjs','assets/concierge-sales.js','assets/concierge-knowledge.js','assets/offer-facts.js','assets/blueprint-contents.js','assets/alex-intelligence.js','server/funnel.mjs'])assert.ok(closure.has(must),must);
{const src=readFileSync(join(REPO,ENTRY),'utf8');for(const m of src.matchAll(/from '(\.\.?\/[^']+)'/g)){const rel=join('functions/api',m[1]).replace(/^(functions\/api\/\.\.\/\.\.\/)/,'');assert.ok(closure.has(rel),'imported by the route but not in the set: '+rel);}}
for(const f of closure)assert.doesNotThrow(()=>readFileSync(join(REPO,f)),'an import that does not resolve: '+f);
// 3. The CLI: paths on stdin, one word out.
const cli=input=>spawnSync('node',[join(REPO,'scripts/alex-changed.mjs')],{input,encoding:'utf8'}).stdout.trim();
assert.equal(cli('public/x.html\n'),'setup');assert.equal(cli('server/concierge-budget.mjs\npublic/x.html\n'),'ask');assert.equal(cli(''),'ask');

// 4. The deploy workflow's "Did this deploy change Alex?" step, run for real against a throw-away git history.
const deploy=wf('deploy.yml');const decideStep=step(deploy,'Did this deploy change Alex?');
const repo=mkdtempSync(join(tmpdir(),'alex-deploy-'));mkdirSync(join(repo,'scripts'));symlinkSync(join(REPO,'scripts/alex-changed.mjs'),join(repo,'scripts/alex-changed.mjs'));
const git=(...a)=>{const r=spawnSync('git',['-c','user.email=t@example.test','-c','user.name=t',...a],{cwd:repo,encoding:'utf8'});assert.equal(r.status,0,a.join(' ')+' '+r.stderr);return r.stdout.trim();};
git('init','-q');mkdirSync(join(repo,'public'));mkdirSync(join(repo,'functions/api'),{recursive:true});writeFileSync(join(repo,'public/a.html'),'a');writeFileSync(join(repo,'functions/api/concierge.js'),'a');git('add','.');git('commit','-qm','base');
const base=git('rev-parse','HEAD');writeFileSync(join(repo,'public/a.html'),'b');git('commit','-qam','copy');const copy=git('rev-parse','HEAD');
writeFileSync(join(repo,'functions/api/concierge.js'),'b');git('commit','-qam','alex');const alexSha=git('rev-parse','HEAD');
const modeOf=(before,sha)=>{const out=join(tmpdir(),'o'+Math.random().toString(36).slice(2));writeFileSync(out,'');const r=sh(decideStep.run,{cwd:repo,env:{BEFORE:before,GITHUB_SHA:sha,RUNNER_TEMP:tmpdir(),GITHUB_OUTPUT:out,GITHUB_STEP_SUMMARY:'/dev/null'}});assert.equal(r.status,0,r.stderr);return readFileSync(out,'utf8').trim();};
assert.equal(modeOf(base,copy),'mode=setup','a copy-only deploy reads his setup only');
assert.equal(modeOf(copy,alexSha),'mode=ask','a deploy that changes his route asks');
assert.equal(modeOf(base,alexSha),'mode=ask','a push of several commits asks when any touches him');
assert.equal(modeOf('',copy),'mode=ask','a manual run (no earlier commit) asks');
assert.equal(modeOf('0000000000000000000000000000000000000000',copy),'mode=ask','a first push asks');
assert.equal(modeOf('1111111111111111111111111111111111111111',copy),'mode=ask','an earlier commit we cannot reach asks');
assert.match(deploy,/ref: \$\{\{ github\.sha \}\}\n\s+fetch-depth: 0/,'the production checkout has the history the diff needs');

// 5. The live step: setup mode passes --no-model, ask mode does not; both through the one script. A stub script records what it was called with.
const live=step(deploy,'Production endpoints answer for real');
const stubRepo=mkdtempSync(join(tmpdir(),'alex-live-'));mkdirSync(join(stubRepo,'scripts'));writeFileSync(join(stubRepo,'scripts/alex-live-run.sh'),'#!/usr/bin/env bash\necho "ARGS:$*"\n');chmodSync(join(stubRepo,'scripts/alex-live-run.sh'),0o755);
assert.match(sh(live.run,{cwd:stubRepo,env:{ALEX_MODE:'setup'}}).stdout,/ARGS:--no-model/);
assert.doesNotMatch(sh(live.run,{cwd:stubRepo,env:{ALEX_MODE:'ask'}}).stdout,/--no-model/);
assert.doesNotMatch(sh(live.run,{cwd:stubRepo,env:{}}).stdout,/--no-model/,'no mode at all asks');
assert.match(live.text,/ALEX_MODE: \$\{\{ steps\.alex\.outputs\.mode \}\}/);

// 6. The shared script under bash -eo pipefail (what Actions runs): a stub node exits 0 / 2 / 3. 0 stays 0, 2 stays red, 3 becomes a warning (exit 0), and rc is written.
const bin=mkdtempSync(join(tmpdir(),'alex-bin-'));
const runWith=(code,args=[])=>{writeFileSync(join(bin,'node'),`#!/usr/bin/env bash\necho "stub node $*"\nexit ${code}\n`);chmodSync(join(bin,'node'),0o755);
 const out=join(bin,'out'),summ=join(bin,'summ');writeFileSync(out,'');writeFileSync(summ,'');
 const r=spawnSync('bash',['-eo','pipefail',join(REPO,'scripts/alex-live-run.sh'),...args],{cwd:REPO,env:{PATH:bin+':'+process.env.PATH,GITHUB_OUTPUT:out,GITHUB_STEP_SUMMARY:summ,ALEX_LIVE_OUT:join(bin,'live')},encoding:'utf8'});
 return {status:r.status,out:readFileSync(out,'utf8').trim(),summary:readFileSync(summ,'utf8'),stdout:r.stdout};};
{const a=runWith(0);assert.equal(a.status,0);assert.equal(a.out,'rc=0');assert.match(a.summary,/stub node scripts\/live-endpoints-check\.mjs https:\/\/wekeepyouspry\.com/);}
{const b=runWith(2);assert.equal(b.status,2,'a real failure stays red');assert.equal(b.out,'rc=2');}
{const c=runWith(3);assert.equal(c.status,0,'NOT_TESTED is not red');assert.equal(c.out,'rc=3');assert.match(c.stdout,/::warning::ALEX_NOT_TESTED/);}
assert.match(runWith(0,['--no-model']).summary,/live-endpoints-check\.mjs https:\/\/wekeepyouspry\.com --no-model/);

// 7. The 6-hourly workflow keeps the proof only when the run printed ALEX_LIVE OK: the artifact step needs rc 0 and a grep of the output first.
const cron=wf('alex-live-check.yml');
assert.match(cron,/cron: '17 \*\/6 \* \* \*'/);assert.match(cron,/run: scripts\/alex-live-run\.sh\s*$/m);assert.doesNotMatch(cron,/--no-model/,'the 6-hourly check always asks a real question');
assert.match(cron,/if: steps\.live\.outputs\.rc == '0'\n\s+run: grep -q 'ALEX_LIVE OK' "\$RUNNER_TEMP\/alex-live-ok\.txt"/);
assert.match(cron,/- name: ALEX_LIVE_OK\n\s+if: steps\.live\.outputs\.rc == '0'\n\s+uses: actions\/upload-artifact@v4\n\s+with:\n\s+name: ALEX_LIVE_OK/);
assert.doesNotMatch(cron,/3-hourly|every 3 hours|40 a day/);
for(const f of readdirSync(join(REPO,'.github/workflows')))assert.doesNotMatch(wf(f),/live-endpoints-check\.mjs[^\n]*\|\s*tee[^\n]*;\s*rc=\$\{PIPESTATUS/,f+': a bare rc=${PIPESTATUS} after a failing pipeline never runs under bash -eo pipefail');
// 8. The read check: only after a deploy that asked Alex, never per commit; 0 green, a failed score red, NOT_TESTED a warning.
assert.match(deploy,/alex_mode: \$\{\{ steps\.alex\.outputs\.mode \}\}/);assert.match(deploy,/needs: production\n\s+if: needs\.production\.outputs\.alex_mode == 'ask'/);
for(const f of readdirSync(join(REPO,'.github/workflows')))if(f!=='deploy.yml')assert.doesNotMatch(wf(f),/alex-read-check\.mjs/,f+': the live score is never a per-commit or scheduled run');
{const read=step(deploy,'Real phrasings on the live model');
 const asked=code=>{writeFileSync(join(bin,'node'),`#!/usr/bin/env bash\necho "stub node $*"\nexit ${code}\n`);return sh(read.run,{cwd:REPO,env:{PATH:bin+':'+process.env.PATH,GITHUB_STEP_SUMMARY:join(bin,'summ')}});};
 assert.equal(asked(0).status,0);assert.match(asked(0).stdout,/alex-read-check\.mjs --site https:\/\/wekeepyouspry\.com/);
 assert.equal(asked(1).status,1,'a failed score is red');const nt=asked(3);assert.equal(nt.status,0);assert.match(nt.stdout,/::warning::ALEX_READ_NOT_TESTED/);}
console.log('alex-changed checks passed');
