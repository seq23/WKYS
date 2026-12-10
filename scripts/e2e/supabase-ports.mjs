// Moves the disposable CI Supabase's host ports from 5432x to 2432x, below the runner's ephemeral range (32768-60999).
// Why (run 48075926902, 8 Dec 2026): a socket the runner's own agent opened at boot held 54324, so Docker could not bind it.
// Usage: node scripts/e2e/supabase-ports.mjs <supabase/config.jsonc>. Any port left at 32768 or above is a named stop.
import {readFileSync,writeFileSync} from 'node:fs';
export const LOW_OFFSET=30000,EPHEMERAL_START=32768;
export function lowerPorts(config){
 const moved=[],high=[];
 const walk=(node,path)=>{for(const [k,v] of Object.entries(node)){const at=path?path+'.'+k:k;
  if(v&&typeof v==='object')walk(v,at);
  else if(/port$/.test(k)&&Number.isInteger(v)){if(v>=54320&&v<=54329){node[k]=v-LOW_OFFSET;moved.push(at+'='+node[k]);}if(node[k]>=EPHEMERAL_START)high.push(at+'='+node[k]);}}};
 walk(config,'');
 return {config,moved,high};
}
if(import.meta.url===`file://${process.argv[1]}`){
 const file=process.argv[2];if(!file){console.error('NAMED STOP SUPABASE_CONFIG_MISSING: pass the config.jsonc path');process.exit(2);}
 const text=readFileSync(file,'utf8').replace(/^\s*\/\/.*$/gm,'').replace(/,(\s*[}\]])/g,'$1');
 const {config,moved,high}=lowerPorts(JSON.parse(text));
 if(!moved.some(m=>m.startsWith('db.port='))){console.error('NAMED STOP SUPABASE_DB_PORT_NOT_MOVED: no db.port in 54320-54329 in '+file);process.exit(1);}
 if(high.length){console.error('NAMED STOP SUPABASE_PORT_IN_EPHEMERAL_RANGE: '+high.join(', '));process.exit(1);}
 writeFileSync(file,JSON.stringify(config,null,2));console.log('Supabase ports moved: '+moved.join(', '));
}
