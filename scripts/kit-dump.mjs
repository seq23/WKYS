// Writes every fixture buyer's kit to <out>, as an order placed BEFORE the agent questions (no stamp, none of the new
// answers) unless --stamped is given. Usage: node scripts/kit-dump.mjs <out> [--stamped]
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {BUYER_FIXTURES,fixtureKits,asOldOrder} from './kit-fixture-kits.mjs';

const out=resolve(process.argv[2]||'kit-dump'),stamped=process.argv.includes('--stamped');
let n=0;
for(const buyer of BUYER_FIXTURES){
 const {kits}=await fixtureKits(buyer,stamped?{}:{amend:asOldOrder});
 for(const k of kits)for(const [name,body] of Object.entries(k.files)){
  const p=join(out,`${buyer}${k.lane?`-${k.lane}`:''}`,name);
  mkdirSync(dirname(p),{recursive:true});writeFileSync(p,body);n++;
 }
}
console.log('buyers',BUYER_FIXTURES.length,'files',n);
