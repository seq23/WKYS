import assert from 'node:assert/strict';
import {buyerProfiles,DEFERRED_BUYER_PROFILES} from './activation/p0-quality-profiles.mjs';
import {taxonomy} from '../server/targeting-taxonomy.mjs';
// Guard (seen 5 times on 6 Dec 2026): every customer-type blueprint (a buyer type in the taxonomy) needs one
// reader (a buyer TEST profile) with its own persona. A shorter reader list, an uncovered type, or two readers
// sharing a persona is refused. Reads data only; no provider call.
export function checkReaders(types,readers){
  const out=[];
  if(readers.length<types.length)out.push(`reader list (${readers.length}) is shorter than the blueprint list (${types.length})`);
  for(const t of types){const n=readers.filter(r=>r.buyer===t).length;if(n!==1)out.push(`customer type ${t} has ${n} readers, needs exactly 1`);}
  const seen=new Map();
  for(const r of readers){
    const persona=String(r.answers?.profile??'').trim().toLowerCase().replace(/\s+/g,' ');
    if(!persona){out.push(`${r.id} has no persona`);continue;}
    if(seen.has(persona))out.push(`${r.id} and ${seen.get(persona)} share a persona`);else seen.set(persona,r.id);
  }
  return out;
}
const types=Object.keys(taxonomy.buyers),readers=[...buyerProfiles,...DEFERRED_BUYER_PROFILES];
assert.deepEqual(checkReaders(types,readers),[],'one reader with a distinct persona per customer type');
// The check itself must bite.
assert.ok(checkReaders(types,readers.slice(1)).length>0,'a missing reader is refused');
assert.ok(checkReaders(types,[...readers.slice(1),{...readers[1],id:'dup',buyer:readers[0].buyer}]).some(m=>/share a persona/.test(m)),'a shared persona is refused');
console.log('PASS one reader with a distinct persona per customer type ('+types.length+')');
