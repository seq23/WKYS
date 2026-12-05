// Local tool scratch never ships in this public repo: the Supabase CLI writes supabase/.temp/ (a version cache)
// on every run, and one copy was committed (review note, 5 Dec 2026). Nothing under it may be tracked, and git
// must ignore it so the next run cannot add it back.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const all=execFileSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
assert.ok(all.length>100,'git listed too few files to judge ('+all.length+')');
assert.deepEqual(all.filter(f=>f.startsWith('supabase/.temp/')),[],'supabase/.temp/ must not be committed');
assert.equal(spawnSync('git',['check-ignore','-q','--no-index','supabase/.temp/cli-latest'],{cwd:root}).status,0,'.gitignore must ignore supabase/.temp/');
console.log('Repo hygiene: no Supabase CLI scratch tracked, and supabase/.temp/ is ignored.');
