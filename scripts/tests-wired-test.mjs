// Every test script under scripts/ is run by CI. A test nobody runs rots unseen: six did, three of them
// failing on main. Reached = named by `npm test`, by an npm script or node command in a workflow, or
// imported by a script that is.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

const at=(path)=>new URL(`../${path}`,import.meta.url);
const npmScripts=JSON.parse(readFileSync(at('package.json'),'utf8')).scripts;
const workflows=readdirSync(at('.github/workflows')).map(f=>readFileSync(at(`.github/workflows/${f}`),'utf8')).join('\n');
const run=new Set(['test',...[...workflows.matchAll(/npm run (?:-s )?([a-z0-9:-]+)/g)].map(m=>m[1])]);
const commands=[workflows,...[...run].map(name=>npmScripts[name]||'')];

const files=readdirSync(at('scripts')).filter(f=>f.endsWith('.mjs'));
const reached=new Set(files.filter(f=>commands.some(text=>text.includes(`scripts/${f}`))));
for(const file of reached){ // a Set grows while it is walked, so imports of imports are followed
 const source=readFileSync(at(`scripts/${file}`),'utf8');
 for(const other of files)if(source.includes(`./${other}'`)||source.includes(`scripts/${other}'`))reached.add(other);
}

const tests=files.filter(f=>f.includes('test'));
assert.ok(tests.includes('tests-wired-test.mjs'),'the test list could not be read');
assert.deepEqual(tests.filter(f=>!reached.has(f)),[],'these tests are in no npm test chain and no workflow, so nothing runs them');
console.log(`TESTS_WIRED_PASS ${tests.length} test scripts, every one run by CI`);
