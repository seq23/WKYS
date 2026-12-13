// Weekly entity watch (search-readiness k6): every sameAs profile in site/entity.json must still
// resolve (404/410/network error is dead; bot walls 403/429/999/5xx are noted, not dead), and the
// live homepage must carry the same sameAs and the Spry Labs parentOrganization. Read-only, no credentials.
import { readFileSync } from 'node:fs';
import { sameAsVerdict } from './lib/sameas-status.mjs';

const entity = JSON.parse(readFileSync(new URL('../site/entity.json', import.meta.url), 'utf8'));
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const stops = [];

if (!entity.sameAs?.length) stops.push('NAMED STOP [SAMEAS_EMPTY] site/entity.json lists no external profile');

let okCount = 0;
for (const u of entity.sameAs || []) {
  const r = await fetch(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) }).catch((e) => ({ status: 0, statusText: e.message }));
  console.log(`sameAs ${u} -> ${r.status}`);
  const v = sameAsVerdict(r.status);
  if (v === 'ok') okCount++;
  else if (v === 'dead') stops.push(`NAMED STOP [SAMEAS_DEAD] ${u} answers ${r.status || r.statusText}: remove it from site/entity.json`);
  else console.log(`note: ${u} answered ${r.status}; not proof it is gone, next week's run checks again`);
}
if (entity.sameAs?.length && okCount === 0) {
  console.log('note: all sameAs profiles returned bot-wall/non-2xx responses; none returned 404/410');
}

const homeRes = await fetch(entity.url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
if (!homeRes.ok) {
  stops.push(`NAMED STOP [HOME_UNREACHABLE] ${entity.url} answered ${homeRes.status}`);
} else {
  const html = await homeRes.text();
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const nodes = [];
  for (const m of blocks) {
    try {
      const parsed = JSON.parse(m[1]);
      if (Array.isArray(parsed['@graph'])) nodes.push(...parsed['@graph']);
      else nodes.push(parsed);
    } catch { /* ignore malformed block here; check-pages catches it */ }
  }
  const org = nodes.find((n) => n && n['@id'] === entity['@id']);
  if (!org) {
    stops.push(`NAMED STOP [ENTITY_NOT_LIVE] ${entity.url} has no Organization ${entity['@id']}`);
  } else {
    if (JSON.stringify(org.sameAs || []) !== JSON.stringify(entity.sameAs || [])) {
      stops.push(`NAMED STOP [SAMEAS_DRIFT] live sameAs ${JSON.stringify(org.sameAs)} differs from site/entity.json (deploy main)`);
    }
    if (org.parentOrganization?.['@id'] !== entity.parentOrganization?.['@id']) {
      stops.push('NAMED STOP [PARENT_MISSING] the live Organization does not name Spry Labs as parentOrganization');
    }
  }
}

console.log(`OUTPUT entity-watch profiles=${(entity.sameAs || []).length} ok=${okCount} pending=${(entity.profiles_pending || []).length} stops=${stops.length}`);
for (const s of stops) console.error(s);
process.exit(stops.length ? 1 : 0);
