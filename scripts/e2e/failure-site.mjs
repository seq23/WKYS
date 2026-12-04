// Where an acceptance run failed: the first stack frame inside this repository, as
// "path:line:column" (this runner packs many checks on one line). Only a path and a line number leave this function: never the message,
// the actual or expected values, or anything outside the repository (node internals).
import {fileURLToPath} from 'node:url';
import {resolve,dirname,relative,sep} from 'node:path';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..','..');

export function failureSite(error,root=repo){
 const stack=typeof error?.stack==='string'?error.stack.split('\n').slice(1):[];
 for(const line of stack){
  const m=/\(?((?:file:\/\/)?\/[^\s()]+?):(\d+):(\d+)\)?\s*$/.exec(line);if(!m)continue;
  let file=m[1];try{if(file.startsWith('file://'))file=fileURLToPath(file);}catch{continue;}
  const rel=relative(root,file);
  if(!rel||rel.startsWith('..')||rel.split(sep).includes('node_modules'))continue;
  if(!/^[A-Za-z0-9_./[\]-]{1,160}$/.test(rel))continue;
  return rel.split(sep).join('/')+':'+m[2]+':'+m[3];
 }
 return 'unknown';
}
