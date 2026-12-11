// Her ruling 11 Dec 2026 ("i make best effort to send before 72 hrs is up and no guarantees on that"; "yes aim"):
// no public page or customer email promises 72 hours firmly or calls it a guarantee, and live templates are swapped.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {additiveMigrations,schemaProbeSQL} from './activation/acceptance-inventory.mjs';
const root=new URL('../',import.meta.url);
const FIRM=/will be ready within 72 hours|delivered within 72 hours|in up to 72 hours|72-hour (delivery|Blueprint) clock|buyer guarantees|72-hour delivery</;
const pages=readdirSync(root).filter(f=>f.endsWith('.html')).concat(['assets/funnel-client.js']);
for(const f of pages)assert.doesNotMatch(readFileSync(new URL(f,root),'utf8'),FIRM,f+' promises 72 hours firmly');
for(const f of ['post-purchase-drip-referral.sql','blueprint-generous-urgent.sql'])assert.doesNotMatch(readFileSync(new URL('supabase/'+f,root),'utf8').replace(/^--.*$/gm,''),/will be ready within 72 hours of receiving your intake answers\.'|72-hour delivery clock|72-hour Blueprint clock/,f);
const sql=readFileSync(new URL('supabase/blueprint-72h-aim.sql',root),'utf8');
for(const k of ['body','subject'])assert.match(sql,new RegExp(`set updated_at=now\\(\\),${k}=replace\\(${k},`),'swaps '+k);
assert.equal((sql.match(/where position\(/g)||[]).length,(sql.match(/=replace\(/g)||[]).length,'every swap is guarded to where the old text is present');
assert.ok(additiveMigrations.some(([f,x])=>f==='blueprint_72h_aim'&&x==='blueprint-72h-aim.sql')&&schemaProbeSQL.includes(' as blueprint_72h_aim,'),'migration listed and probed');
console.log('72-hour aim: '+pages.length+' pages, 2 email files and the live swap ok');
