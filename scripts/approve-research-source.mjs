// Offline operator tool. Source documents and approval references must be independently verified before import.
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {corroborateApprovedSource,approvedRegistry} from '../server/assessment-research.mjs';
const [input,registry]=process.argv.slice(2);
if(!input||!registry||input===registry)throw Error('Usage: node scripts/approve-research-source.mjs source.json registry.json');
const row=await corroborateApprovedSource(JSON.parse(readFileSync(input,'utf8')));
if(!row)throw Error('Source corroboration failed; nothing written.');
const previous=existsSync(registry)?JSON.parse(readFileSync(registry,'utf8')):[];
if(!Array.isArray(previous))throw Error('Invalid existing registry');
const next=[...previous.filter(x=>x.product.toLowerCase()!==row.product.toLowerCase()),row];
const raw=JSON.stringify(next);
if((await approvedRegistry(raw)).length!==next.length)throw Error('Registry invalid, stale or conflicting; nothing written.');
const temp=registry+'.tmp';
writeFileSync(temp,raw,{mode:0o600,flag:'wx'});renameSync(temp,registry);
console.log('Registry updated. Configure SPRY_APPROVED_VENDOR_EVIDENCE through approved deployment settings; no remote changes made.');
