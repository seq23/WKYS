#!/usr/bin/env node
// data/tool-index.json is data/tool-index/*.json joined: the Worker imports the joined file, builders edit the shards.
//   node scripts/tool-index-merge.mjs           write data/tool-index.json from the shards, then docs/tool-index.html
//   node scripts/tool-index-merge.mjs --check   exit 1 when the committed file differs from the shards
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {INDEX_FILE,SHARD_DIR,readShards,mergeShards,indexText} from './tool-index.mjs';
import {view} from './tool-index-view.mjs';

export function merge({dir=SHARD_DIR,file=INDEX_FILE,check=false,log=console.log}={}){
 let text,index;
 try{index=mergeShards(readShards(dir));text=indexText(index);}
 catch(e){log(e.message);return 1;}
 if(!check)fs.writeFileSync(file,text);
 else if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==text){
  log('NAMED STOP [INDEX_STALE] data/tool-index.json does not match the shards: run node scripts/tool-index-merge.mjs and commit both');return 1;
 }
 log(`OUTPUT ${index.rows.length} rows ${check?'match the shards':'written from the shards'}`);
 return 0;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const check=process.argv[2]==='--check';
 process.exitCode=merge({check})||(check?0:view());
}
