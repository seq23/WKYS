#!/usr/bin/env node
// Did this deploy change Alex? Reads the changed file paths (one a line) on stdin and prints ONE word:
//   ask    a file in Alex's answer path changed (his route, the prompt, what he may say, his widget, his budget), or we cannot tell:
//          the post-deploy check asks him one real question (it costs neurons from the shared free allowance)
//   setup  nothing of Alex's changed: the post-deploy check only reads his setup (GET /api/health/alex), no model call
// Main had 7 to 56 deploys a day (22 Dec 2026); a real question on each used up the buyers' daily cap. The 6-hourly check still asks one.
// "Alex's answer path" is computed, not listed: every local file functions/api/concierge.js imports, however deep, plus his widget and page box.
import {readFileSync,existsSync,realpathSync} from 'node:fs';
import {dirname,resolve,relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
export const ENTRY='functions/api/concierge.js';
// Beyond the import chain: his widget, the page box, their style and the files that give the route its bindings and its model.
export const EXTRA=[/^assets\/alex-[^/]+$/,/^assets\/concierge-[^/]+$/,/^functions\/_middleware\.js$/,/^assets\/presales-concierge\.js$/,/^assets\/blueprint-contents\.js$/,/^server\/concierge-[^/]+$/,/^wrangler\.toml$/,/^model-plan[^/]*\.json$/,/^scripts\/alex-changed\.mjs$/,/^scripts\/live-endpoints-check\.mjs$/,/^scripts\/alex-live-run\.sh$/,/^\.github\/workflows\/alex-live-check\.yml$/];
export function importClosure(root=ROOT,entry=ENTRY){
 const seen=new Set(),todo=[entry];
 while(todo.length){
  const rel=todo.pop();if(seen.has(rel))continue;seen.add(rel);
  const file=resolve(root,rel);if(!existsSync(file))continue;
  const src=readFileSync(file,'utf8');
  for(const m of src.matchAll(/(?:^|[;\s}])(?:import|export)\b[^'"`;]*?\bfrom\s*['"](\.{1,2}\/[^'"]+)['"]|\bimport\s*\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)|^\s*import\s*['"](\.{1,2}\/[^'"]+)['"]/gm)){
   const spec=m[1]||m[2]||m[3];todo.push(relative(root,resolve(dirname(file),spec)));
  }
 }
 return seen;
}
export function decide(changed,{root=ROOT}={}){
 const files=changed.map(s=>s.trim()).filter(Boolean);
 if(!files.length)return 'ask';   // an empty or failed diff is unknown, never "nothing changed"
 const closure=importClosure(root);
 return files.some(f=>closure.has(f)||EXTRA.some(re=>re.test(f)))?'ask':'setup';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href){
 let text='';for await(const chunk of process.stdin)text+=chunk;
 console.log(decide(text.split('\n')));
}
