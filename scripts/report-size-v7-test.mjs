// Report storage for v7 Blueprints (frozen design PD21, R3): REPORT_MAX is sized from the largest case the engine can write
// (15 full cards at about 6,000 characters each, the 14 further workflows' plan sections at the measured 18,000, 80 ranked
// lines, 11 growth moves and the sponsor edition) plus a 25% margin, and the database check moves with it
// (supabase/blueprint-report-v7-limits.sql, written, applied by the coordinator).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {structureFixtureV3,listedAnswersFixture,sponsorFixture} from './assessment-structure-fixture.mjs';
import {renderStructure,DRAFT_MAX,WORKFLOW_MAX} from '../server/assessment-structure.mjs';
import {REPORT_MAX,EXPORT_MAX,MESSAGE_MAX,REPORT_MAX_V6} from '../server/blueprint-limits.mjs';
import {CARD} from '../server/card-parts.mjs';
import {GROWTH,SPONSOR} from '../server/growth-parts.mjs';

const fill=(t,n)=>{let s=t;while(s.length<n)s+=' The owner checks this step against the row it came from before anything goes out.';return s.slice(0,n);};
const UNPLANNED='Workflows we ranked but did not plan in detail',PRIORITY='Prioritized opportunities';
// The largest case, measured.
function largest(){
 const answers=listedAnswersFixture(WORKFLOW_MAX+80),doc=structureFixtureV3(answers,{n:WORKFLOW_MAX,listed:WORKFLOW_MAX+80}),s=doc.sections;
 assert.equal(s[UNPLANNED].length,80);assert.equal(s[CARD].length,WORKFLOW_MAX);
 // Cards: about 6,000 characters each (the brief's 4-6K, top of the range).
 for(const c of s[CARD])c.strategy=fill(c.strategy,6000-(JSON.stringify(c).length-c.strategy.length));
 // Growth: the most moves the schema allows (11), each card-sized; the sponsor edition at its realistic full length.
 const g=s[GROWTH][0];s[GROWTH]=Array.from({length:11},(_,i)=>({...g,move_id:g.move_id+i,strategy:fill(g.strategy,6000-(JSON.stringify(g).length-g.strategy.length))}));
 s[SPONSOR]=[{...sponsorFixture(answers),memo:fill('Memo.',6000),metric_case:fill('Metric.',2000)}];
 for(const r of s[UNPLANNED])r.why=fill(r.why||'',Math.max(String(r.why||'').length,300));
 // Finished work (v8 P7): one per workflow at the median real record size, 3,600 characters (82 records in the TEST
 // Blueprints of 10-16 Dec 2026; largest 7,500).
 assert.equal(s['Finished work'].length,WORKFLOW_MAX);
 for(const r of s['Finished work'])r.deliverable=fill(r.deliverable,Math.max(r.deliverable.length,3600-(JSON.stringify(r).length-r.deliverable.length)));
 // The plan sections: the real 5 Dec TEST size, 37,000 for the first workflow and 18,000 for each further one.
 const v3=t=>t.split('\n\n').filter(b=>![CARD,GROWTH,SPONSOR,UNPLANNED].includes(b.split('\n')[0])).join('\n\n').length;
 const short=37000+(WORKFLOW_MAX-1)*18000-v3(renderStructure(doc));
 if(short>0){const rows=s[PRIORITY],per=Math.ceil(short/rows.length);for(const r of rows){const k=Object.keys(r).filter(k=>typeof r[k]==='string'&&!['workflow_id','fact_key','fact_quote'].includes(k)).sort((a,b)=>r[b].length-r[a].length)[0];r[k]=fill(r[k],r[k].length+per);}}
 return doc;
}
const doc=largest(),text=renderStructure(doc),measured=text.length+10000; // + the financial block and research appendix room
console.log('largest v7 report',measured,'REPORT_MAX',REPORT_MAX);
assert.ok(measured>REPORT_MAX_V6,'the largest v7 case is past the old 340,000 cap, so the resize is real');
assert.ok(REPORT_MAX>=Math.ceil(measured*1.25),'REPORT_MAX carries a 25% margin over the largest case');
assert.ok(DRAFT_MAX>=measured,'the largest case is admitted, never refused as too long');
// The stored structured snapshot and the review message hold it too.
const exportBytes=Buffer.byteLength(JSON.stringify({version:1,sections:doc.sections}));
assert.ok(EXPORT_MAX>=Math.ceil(exportBytes*1.25),'the export cap holds the largest snapshot with a 25% margin');
assert.ok(MESSAGE_MAX>=text.length+JSON.stringify(doc.sections).length,'a review message with the report and its snapshot is accepted');
// A founder edit posts the sections of the largest case: the admin route takes it with a 25% margin.
const route=readFileSync(new URL('../functions/api/funnel/[[path]].js',import.meta.url),'utf8');
const adminMax=Number(/path\.startsWith\('admin\/blueprints\/'\)\?(\d+):/.exec(route)?.[1]);
assert.ok(adminMax>=Math.ceil(Buffer.byteLength(JSON.stringify({sections:doc.sections}))*1.25),'the founder edit route takes the largest sections with a 25% margin');
// The deploy re-applies supabase/blueprint-richer-limits.sql when its probe reads false, and that file raises when the
// 340,000 text is gone: the probe accepts the moved cap too, so a deploy after this migration never fails or undoes it.
const {schemaProbeSQL,additiveMigrations}=await import('./activation/acceptance-inventory.mjs');
assert.ok(schemaProbeSQL.includes(`position('100 and ${REPORT_MAX_V6}' in `)&&schemaProbeSQL.includes(`or position('100 and ${REPORT_MAX}' in `),'the richer-limits probe accepts the old and the moved cap');
// The coordinator applies the migration (like the other v7 files); the deploy never runs it on its own.
assert.ok(!additiveMigrations.some(([,f])=>f==='blueprint-report-v7-limits.sql'),'the v7 report migration is applied by hand, not by the deploy');
// The database moves with the code: the migration swaps the old cap for REPORT_MAX in every function and check.
const sql=readFileSync(new URL('../supabase/blueprint-report-v7-limits.sql',import.meta.url),'utf8');
assert.ok(sql.includes(`replace(pg_get_functiondef(f.oid),'between 100 and '||'${REPORT_MAX_V6}','between 100 and '||'${REPORT_MAX}')`),'every function guard moves from the old cap to REPORT_MAX');
assert.ok(sql.includes(`replace(c.d,'${REPORT_MAX_V6}','${REPORT_MAX}')`),'the revisions check moves to REPORT_MAX');
assert.match(sql,/pg_get_functiondef/);assert.match(sql,/spry_blueprint_revisions/);
assert.doesNotMatch(sql,/1000000|200000/,'the export cap (1,000,000 bytes, live) is not touched');
console.log('report-size-v7: ok');
