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

// Node's fetch rejects with a TypeError that has NO stack frames ("TypeError: fetch failed",
// a bad header, a bad URL), so a run that lost a network call recorded "unknown" (pe-portfolio-operations,
// 10 Dec 2026, upgrade phase). This wrapper re-stamps the rejection with the awaiting call path, so
// failureSite names the runner's own line. Behaviour is otherwise the given fetch, unchanged.
export function withCallSite(fetchImpl){
 const wrapped=async(...args)=>{try{return await fetchImpl(...args);}catch(e){if(e&&typeof e==='object'&&typeof Error.captureStackTrace==='function')Error.captureStackTrace(e,wrapped);throw e;}};
 return wrapped;
}

// The network reason under a failed fetch (ECONNRESET, UND_ERR_SOCKET, ENOTFOUND...): a code only, never a message or URL.
// A socket, child process or library error carries its code on itself (paid TEST p6 on 83f09d4: "Error at unknown" with
// no cause), so the error's own code is read when there is no cause code.
export function failureCause(error){
 const code=error?.cause?.code??(error?.code==='ERR_ASSERTION'?undefined:error?.code);
 return typeof code==='string'&&/^[A-Z][A-Z0-9_]{1,40}$/.test(code)?code:undefined;
}

// The package a failed import names (paid TEST p4 on b4cdbc9: "[ERR_MODULE_NOT_FOUND]" with the module hidden). Only a
// package name leaves this function (never a path, which can hold a user directory); a missing local file is "a local file".
export function missingModule(error){
 if(error?.code!=='ERR_MODULE_NOT_FOUND'&&error?.code!=='MODULE_NOT_FOUND')return undefined;
 const m=/Cannot find (?:package|module) '([^']{1,200})'/.exec(String(error?.message||''));if(!m)return 'unnamed';
 return /^(?:@[a-z0-9._-]{1,60}\/)?[a-z0-9._-]{1,80}$/.test(m[1])?m[1]:'a local file';
}
