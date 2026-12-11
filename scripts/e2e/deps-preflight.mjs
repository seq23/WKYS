// Before a paid run spends anything: every package the acceptance harness imports must resolve from the checkout it
// runs in. Paid TEST p4 on b4cdbc9 (11 Dec 2026): the batch checkout had no node_modules, so the run paid for a whole
// Blueprint and then failed at upgrade_signing on import('playwright') (ERR_MODULE_NOT_FOUND, module not named).
// The list is read from the harness's own import lines, so a new import is checked without editing this file.
// CLI: node scripts/e2e/deps-preflight.mjs [root] -> prints the missing names and exits 2, or exits 0 silently.
import {readFileSync,readdirSync,realpathSync} from 'node:fs';
import {createRequire,builtinModules} from 'node:module';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const here=resolve(dirname(fileURLToPath(import.meta.url)),'..','..');
export function harnessPackages(root=here){
 const files=['scripts/p0-local-payment-acceptance.mjs',...readdirSync(join(root,'scripts/e2e')).filter(f=>f.endsWith('.mjs')).map(f=>'scripts/e2e/'+f),...readdirSync(join(root,'server')).filter(f=>f.endsWith('.mjs')).map(f=>'server/'+f)];
 const pkg=JSON.parse(readFileSync(join(root,'package.json'),'utf8')),declared=new Set(Object.keys({...pkg.dependencies,...pkg.devDependencies}));
 const names=new Set();
 for(const f of files){const src=readFileSync(join(root,f),'utf8');
  for(const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)['"]([^'"./][^'"]*)['"]/g)){const spec=m[1];if(spec.startsWith('node:')||builtinModules.includes(spec))continue;
   const name=spec.startsWith('@')?spec.split('/').slice(0,2).join('/'):spec.split('/')[0];if(declared.has(name))names.add(name);}}
 return [...names].sort();
}
export function missingPackages(root=here){
 const req=createRequire(join(root,'package.json'));
 return harnessPackages(root).filter(name=>{try{req.resolve(name);return false;}catch{try{req.resolve(name+'/package.json');return false;}catch{return true;}}});
}
// Run as a script (a symlinked path such as macOS /var -> /private/var still counts).
if(process.argv[1]&&realpathSync(resolve(process.argv[1]))===realpathSync(fileURLToPath(import.meta.url))){
 const missing=missingPackages(process.argv[2]?resolve(process.argv[2]):here);
 if(missing.length){console.log(missing.join(' '));process.exit(2);}
}
