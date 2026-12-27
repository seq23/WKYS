import assert from 'node:assert/strict';
// P6 (design v7 PD142): every published Blueprint carries its own random Blueprint ID, stored with the publication at
// first publication (supabase/unapplied/blueprint-id-v7.sql) and printed on page 1 and in notice 11 of the volume the
// buyer downloads. Only an order published before IDs existed says it has none; the founder preview says the ID comes at
// publication (p1-4a-completion-test).
import {readFileSync} from 'node:fs';
import {exportResponse,publicationExport} from '../server/assessment-exports.mjs';
import {shownText} from '../server/render-records.mjs';
import {newBlueprintId,BLUEPRINT_ID_RE} from '../server/plan-facts.mjs';
import {fixturePublication} from './render-fixture-data.mjs';
import {captureRender} from './volume-text.mjs';

const {pub,answers}=await fixturePublication();
const printed=async(p,format='blueprint-pdf')=>{const r=captureRender();await exportResponse(p,answers,format,{render:r});return shownText(r.html);};
// A published order prints its stored ID on page 1 and in notice 11, and never "none".
{const id=newBlueprintId();assert.match(id,BLUEPRINT_ID_RE);const t=await printed({...pub,blueprint_id:id});
 assert.ok(t.includes('Blueprint ID: '+id),'page 1 prints the stored Blueprint ID');assert.ok(t.includes('Blueprint ID '+id+'.'),'notice 11 prints the stored Blueprint ID');
 assert.doesNotMatch(t,/predates Blueprint IDs|assigned at publication/,'a published order with an ID never prints "none"');
 assert.ok((await printed({...pub,blueprint_id:id},'workbook-pdf')).includes(id),'the Workbook notices carry the same ID');
 assert.equal((await publicationExport({...pub,blueprint_id:id},answers)).blueprint_id,id,'the export data carries the ID (json, kit)');}
// A stored value that is not a PD142 ID is never printed; the order reads as one without an ID.
for(const bad of ['BP-0000-OOOO-1111','<b>BP</b>','',42]){const d=await publicationExport({...pub,blueprint_id:bad},answers);assert.equal(d.blueprint_id,undefined,'malformed ID dropped: '+bad);}
// An order with no stored ID never prints "none": the cover and page one leave the line out, notice 11 says none is assigned.
for(const format of ['blueprint-pdf','workbook-pdf']){const t=await printed(pub,format);
 assert.doesNotMatch(t,/Blueprint ID:? none|predates Blueprint IDs|Blueprint ID:/,format+': no ID never prints as none');
 assert.deepEqual(t.match(/Blueprint ID(?! and contact)[^.]*\./g),['Blueprint ID not assigned to this order.'],format+': outside notice 11 the ID is not mentioned');}
// A caller cannot mark a published download as a preview through the export.
assert.equal((await publicationExport({...pub},answers)).preview,undefined);

// The migration: unapplied (the coordinator applies it), minted by the database on insert only, kept on every update,
// copied into the proof record, with a schema_version row; CI applies it with its fixture on the disposable database.
{const sql=readFileSync('supabase/unapplied/blueprint-id-v7.sql','utf8');
 assert.match(sql,/add column if not exists blueprint_id text/);
 assert.match(sql,/extensions\.gen_random_bytes/,'minted from the CSPRNG');
 assert.match(sql,/tg_op='INSERT'[\s\S]*new\.blueprint_id:=spry_private\.new_blueprint_id\(\)[\s\S]*else\s+new\.blueprint_id:=old\.blueprint_id/,'insert mints, update keeps');
 assert.match(sql,/insert into public\.spry_proof_records as r\(order_id,client_id,blueprint_id,/,'proof record carries the ID');
 assert.match(sql,/blueprint_id=coalesce\(r\.blueprint_id,excluded\.blueprint_id\)/,'proof record keeps the first ID');
 assert.match(sql,/spry_schema_version\(migration\) values\('blueprint-id-v7'\)/);
 assert.doesNotMatch(readFileSync('scripts/activation/acceptance-inventory.mjs','utf8'),/blueprint-id-v7/,'the migration stays unapplied');
 const ci=readFileSync('.github/workflows/ci.yml','utf8');assert.match(ci,/unapplied\/blueprint-id-v7\.sql/);assert.match(ci,/unapplied\/blueprint-id-v7-smoke\.sql/,'CI runs the database fixture');}
console.log('BLUEPRINT_ID_TEST_PASS: a published order prints its stored random ID on page 1 and in notice 11 (never "none"); malformed IDs dropped; an order with no ID prints none on its cover or page one; the migration mints on insert, keeps on update and feeds the proof record');
