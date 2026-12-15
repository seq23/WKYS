#!/usr/bin/env node
// Live parity gate: the owner's live site is the design and copy target ("the live site right now is
// how i want it", 4 Dec 2026). Compares every file in public/ with the pinned baseline deployment and
// fails on any byte change not listed in data/live-parity.json, and on any baseline sitemap URL the
// build no longer serves. A failed fetch is a failure (unknown is never a pass).
// Usage: npm run build && node scripts/live-parity.mjs [--baseline <url>]
import {readFile, readdir} from 'node:fs/promises';
import {join, relative} from 'node:path';

const cfg = JSON.parse(await readFile('data/live-parity.json', 'utf8'));
const i = process.argv.indexOf('--baseline');
const base = (i > 0 ? process.argv[i + 1] : cfg.baseline).replace(/\/$/, '');
const allowed = new Map(cfg.allowChanged.map(a => [a.path, a.why]));
const allowedNew = new Map(cfg.allowNew.map(a => [a.path, a.why]));
const allowedRedirected = new Map((cfg.allowRedirected || []).map(a => [a.path, a]));
for (const [p, why] of [...allowed, ...allowedNew]) if (!why || why.length < 10) throw Error(`allowlist entry ${p} needs a reason`);
for (const [p, entry] of allowedRedirected) if (!entry.to || !entry.why || entry.why.length < 10) throw Error(`allowRedirected entry ${p} needs to and a reason`);

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, {withFileTypes: true})) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p)); else out.push(p);
  }
  return out;
}
const toPath = f => {
  const p = '/' + relative('public', f).split('\\').join('/');
  if (p.endsWith('/index.html')) return p.slice(0, -'index.html'.length);
  return p.endsWith('.html') ? p.slice(0, -5) : p;
};
async function get(path) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch(base + path, {redirect: 'manual', signal: AbortSignal.timeout(15000)});
      return {status: r.status, body: Buffer.from(await r.arrayBuffer())};
    } catch (e) { if (attempt === 3) return {status: 'FETCH_FAILED ' + (e.cause?.code || e.name), body: null}; }
  }
}

const files = (await walk('public')).filter(f => !/\/_(headers|redirects|routes\.json)$/.test(f)).sort();
if (files.length < 50) throw Error(`only ${files.length} built files: run npm run build first`);
const fails = [], notes = [];
const queue = [...files];
await Promise.all(Array.from({length: 8}, async () => {
  for (let f; (f = queue.shift());) {
    const path = toPath(f), local = await readFile(f), live = await get(path);
    if (live.status === 404 && allowedNew.has(path)) { notes.push(`NEW ${path} (${allowedNew.get(path)})`); continue; }
    if (live.status !== 200) { fails.push(`${path}: baseline returned ${live.status}`); continue; }
    if (live.body.equals(local)) continue;
    if (allowed.has(path)) notes.push(`CHANGED ${path} (${allowed.get(path)})`);
    else fails.push(`${path}: differs from the live baseline (${live.body.length} vs ${local.length} bytes)`);
  }
}));
// Nothing live may disappear: every baseline sitemap URL must be built, or explicitly redirected to a built page.
const sm = await get('/sitemap.xml');
if (sm.status !== 200) fails.push(`baseline sitemap.xml returned ${sm.status}`);
else {
  const built = new Set(files.map(toPath));
  const redirects = new Map(
    (await readFile('public/_redirects', 'utf8')).split(/\r?\n/)
      .map(l => l.trim()).filter(l => l && !l.startsWith('#'))
      .map(l => l.split(/\s+/)).filter(p => p.length >= 2)
      .map(([from, to, code]) => [from, {to, code: Number(code || 301)}])
  );
  const urls = [...sm.body.toString().matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname);
  if (urls.length < 10) fails.push(`baseline sitemap lists only ${urls.length} URLs`);
  for (const u of urls) {
    if (built.has(u) || built.has(u.replace(/\/$/, '') || '/')) continue;
    const allow = allowedRedirected.get(u);
    const rule = redirects.get(u);
    if (allow && rule && rule.to === allow.to && built.has(rule.to)) {
      notes.push(`REDIRECTED ${u} -> ${rule.to} (${allow.why})`);
      continue;
    }
    fails.push(`${u}: live page missing from the build`);
  }
}
for (const n of notes.sort()) console.log(n);
if (fails.length) {
  console.error(`LIVE_PARITY_FAIL ${fails.length} of ${files.length} files vs ${base}`);
  for (const f of fails.sort().slice(0, 40)) console.error('  ' + f);
  process.exit(1);
}
console.log(`LIVE_PARITY_PASS ${files.length} files match ${base} (${notes.length} allowlisted)`);
