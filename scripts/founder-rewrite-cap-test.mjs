// Founder-asked rewrites have no call-count cap (her words 20 Dec 2026: "i dont want cost to block a blueprint").
// No psql here, so the migration's own pattern is run in JS (same syntax in PostgreSQL ARE for these constructs) against the
// newest live definition of the reservation function; the SQL itself is proven by the smoke file in CI.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {REWRITE_LIMIT_NOTE} from '../assets/founder-plain-words.js';
const mig=readFileSync(new URL('../supabase/blueprint-founder-rewrite-cap.sql',import.meta.url),'utf8');
const live=readFileSync(new URL('../supabase/blueprint-generous-urgent.sql',import.meta.url),'utf8');
const pat=mig.match(/pat text:=\$q\$(.+?)\$q\$;/s)?.[1];
assert.ok(pat,'the migration carries its pattern');
const re=new RegExp(pat,'g');
const stripped=live.replace(re,'');
assert.notEqual(stripped,live,'the pattern finds the cap in the live function (else the migration would do nothing)');
assert.ok(!/purpose='editorial_regeneration'\)>=12/.test(stripped),'the 12-per-workspace count is gone');
assert.ok(!/purpose='editorial_regeneration' and assessment_revision=rev\)>=2/.test(stripped),'the 2-per-version count is gone');
assert.ok(/purpose='publication_review'\)>=32/.test(stripped)&&/purpose='publication_review' and assessment_revision=rev\)>=6/.test(stripped),'this migration alone leaves the check count (blueprint-founder-no-budget-refusal.sql removes it)');
assert.ok(/r\.state in \('needs_qa','ready_for_founder_review','held','rejected'\)/.test(stripped),'a rewrite still needs a private unpublished revision');
assert.ok(/spry_ai_budget/.test(stripped),'the dollar budget still stops a runaway');
assert.equal(stripped.replace(re,''),stripped,'running it again changes nothing');
const loose=mig.match(/loose text:=\$q\$(.+?)\$q\$;/s)?.[1];
assert.ok(new RegExp(loose).test(live)&&!new RegExp(loose).test(stripped),'the leftover check sees the cap before and not after');
assert.ok(!/\b(2|12|two|twelve)\b/i.test(REWRITE_LIMIT_NOTE),'the founder is not told about a limit that no longer exists');
assert.ok(/no limit/i.test(REWRITE_LIMIT_NOTE)&&/cost never stops/i.test(REWRITE_LIMIT_NOTE),'the note says cost never stops one');
console.log('founder rewrite cap test passed');
