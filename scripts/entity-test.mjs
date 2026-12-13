// Search Readiness items k1, k2, k4, k6: site/entity.json holds We Keep You Spry's identity,
// built pages emit its sameAs and Spry Labs parentOrganization in JSON-LD, sameAsVerdict classifies
// HTTP responses cleanly, and .github/workflows/entity-backlink-watch.yml is scheduled + dispatchable.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sameAsVerdict } from './lib/sameas-status.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(resolve(root, rel), 'utf8');

const entity = JSON.parse(read('site/entity.json'));
assert.equal(entity['@id'], 'https://wekeepyouspry.com/#org');
assert.equal(entity.name, 'We Keep You Spry');
assert.equal(entity.url, 'https://wekeepyouspry.com/');
assert.ok(Array.isArray(entity.sameAs) && entity.sameAs.length > 0, 'site/entity.json must list external sameAs profiles');
for (const u of entity.sameAs) {
  const host = new URL(u).hostname.replace(/^www\./, '').toLowerCase();
  assert.notEqual(host, 'wekeepyouspry.com', `sameAs must not point at own host: ${u}`);
}
assert.equal(
  entity.parentOrganization?.['@id'],
  'https://billionairehighperformancecoach.com/spry-labs#organization',
  'site/entity.json must name Spry Labs as parentOrganization',
);

// Built pages emit the exact sameAs and parentOrganization from site/entity.json.
for (const rel of ['public/index.html', 'public/about.html', 'public/faq.html']) {
  assert.ok(existsSync(resolve(root, rel)), `${rel} missing: run npm run build first`);
  const html = read(rel);
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(m, `${rel}: missing JSON-LD`);
  const graph = JSON.parse(m[1])['@graph'];
  const org = graph.find((n) => n['@id'] === entity['@id']);
  assert.ok(org, `${rel}: missing Organization ${entity['@id']}`);
  assert.deepEqual(org.sameAs, entity.sameAs, `${rel}: JSON-LD sameAs drifted from site/entity.json`);
  assert.deepEqual(org.parentOrganization, entity.parentOrganization, `${rel}: JSON-LD parentOrganization drifted from site/entity.json`);
}

// sameAs status classification.
assert.equal(sameAsVerdict(200), 'ok');
assert.equal(sameAsVerdict(301), 'ok');
assert.equal(sameAsVerdict(404), 'dead');
assert.equal(sameAsVerdict(410), 'dead');
assert.equal(sameAsVerdict(0), 'dead');
assert.equal(sameAsVerdict(403), 'unverified');
assert.equal(sameAsVerdict(429), 'unverified');
assert.equal(sameAsVerdict(999), 'unverified');
assert.equal(sameAsVerdict(503), 'unverified');

// Weekly watch workflow exists with schedule + workflow_dispatch and calls scripts/entity-watch.mjs.
const wf = read('.github/workflows/entity-backlink-watch.yml');
assert.match(wf, /schedule:/);
assert.match(wf, /cron:/);
assert.match(wf, /workflow_dispatch:/);
assert.ok(wf.includes('node scripts/entity-watch.mjs'));
assert.ok(existsSync(resolve(root, 'scripts/entity-watch.mjs')));

console.log('entity-test: site/entity.json, JSON-LD sameAs + Spry Labs parentOrganization, sameAsVerdict, and entity-backlink-watch workflow verified.');
