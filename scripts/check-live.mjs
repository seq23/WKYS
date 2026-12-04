// Reads a deployed copy of the site (a branch preview or production) and fails unless it behaves:
// every sitemap URL answers 200 with no redirect, the signed-in apps and the portal answer as
// before with their strict CSP, the inquiry API refuses bad requests, and the search files are served.
// It never sends a valid inquiry, so it never writes a row to the inquiry sheet.
// usage: node scripts/check-live.mjs <base url> [--compare <base url>]
import { entity } from '../site/data.mjs';
import searchLoop from '../search-loop.config.json' with { type: 'json' };

const [base, flag, compareBase] = process.argv.slice(2).map(s => s && s.replace(/\/$/, ''));
if (!/^(https:\/\/|http:\/\/localhost:)/.test(base || '')) { console.error('usage: node scripts/check-live.mjs https://<host> [--compare https://<host>]'); process.exit(2); }
const fail = [];
const check = (ok, msg) => { if (!ok) fail.push(msg); };
const get = (url, init = {}) => fetch(url, { redirect: 'manual', ...init, signal: AbortSignal.timeout(20000) });

// Static assets and each Pages Function can become available at different times on a new
// preview. Require every probe to return its real status, with a shared propagation deadline.
const deadline = Date.now() + 120_000;
async function publishedRoute(url, init) {
  for (;;) {
    const response = await get(url, init);
    if (response.status !== 404 || Date.now() >= deadline) return response;
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}

const sitemapResponse = await publishedRoute(base + '/sitemap.xml');
check(sitemapResponse.status === 200, `sitemap.xml answered ${sitemapResponse.status}`);
const sitemap = await sitemapResponse.text();
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
check(locs.length >= 32, `sitemap lists ${locs.length} URLs; expected at least 32`);
for (const loc of locs) {
  const url = base + new URL(loc).pathname;
  const res = await publishedRoute(url);
  check(res.status === 200, `${url} answered ${res.status}, not 200`);
}
const home = await (await publishedRoute(base + '/')).text();
const graph = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] || '{}')['@graph'] || [];
const org = graph.find(node => node['@id'] === entity['@id']);
check(graph.some(node => node['@type'] === 'WebSite'), 'home JSON-LD is missing WebSite');
check(org?.sameAs?.includes(entity.sameAs[0]) && org?.parentOrganization?.['@id'] === entity.parentOrganization['@id'],
  'home JSON-LD is missing its external profile or parent organization');
const keyPath = new URL(searchLoop.indexnow.key_location).pathname;
const key = await publishedRoute(base + keyPath);
check(key.status === 200 && (await key.text()).trim() === searchLoop.indexnow.key, 'IndexNow key does not match config');

const csp = async path => (await get(base + path)).headers.get('content-security-policy') || '';
const homeCsp = await csp('/');
check(homeCsp.includes('https://www.clarity.ms') && homeCsp.includes('https://static.cloudflareinsights.com'), '/ CSP does not allow Clarity and Cloudflare Web Analytics');
for (const path of ['/founder', '/client', '/portal']) {
  const res = await publishedRoute(base + path);
  check(res.status === 200, `${path} answered ${res.status}`);
  const c = res.headers.get('content-security-policy') || '';
  check(c && !c.includes('clarity') && c.includes("script-src 'self';"), `${path} CSP is not the strict policy: ${c}`);
}
check(/noindex/.test((await get(base + '/portal')).headers.get('x-robots-tag') || ''), '/portal has no X-Robots-Tag noindex');
const priv = await get(base + '/private');
check(priv.status === 302 && /\/#private$/.test(priv.headers.get('location') || ''), `/private answered ${priv.status} to ${priv.headers.get('location')}`);
for (const path of ['/robots.txt', '/llms.txt', '/BingSiteAuth.xml', '/assets/og.png', '/assets/clarity.js', '/favicon.ico', '/apple-touch-icon.png', '/site.webmanifest']) {
  check((await publishedRoute(base + path)).status === 200, `${path} not served`);
}
check((await get(base + '/wkys-check-missing-page')).status === 404, 'unknown path did not return 404');

// The API, without writing anything: method, origin and empty-body refusals.
const api = base + '/api/inquiry';
const statuses = {
  get: (await publishedRoute(api)).status,
  badOrigin: (await publishedRoute(api, { method: 'POST', headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' }, body: '{}' })).status,
  emptyBody: (await publishedRoute(api, { method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' }, body: '{}' })).status,
  portal: (await publishedRoute(base + '/api/portal/session')).status,
};
check(statuses.get === 405, `GET /api/inquiry answered ${statuses.get}, not 405`);
check(statuses.badOrigin === 403, `POST /api/inquiry from another origin answered ${statuses.badOrigin}, not 403`);
check(statuses.emptyBody === 400, `empty POST /api/inquiry answered ${statuses.emptyBody}, not 400`);
check(statuses.portal < 500 || statuses.portal === 503, `/api/portal/session answered ${statuses.portal}`);
if (flag === '--compare' && compareBase) {
  for (const path of ['/founder', '/client', '/portal', '/api/portal/session']) {
    const [a, b] = [path === '/api/portal/session' ? statuses.portal : (await publishedRoute(base + path)).status, (await get(compareBase + path)).status];
    check(a === b, `${path}: ${a} here, ${b} on ${compareBase}`);
  }
}

if (fail.length) { console.error(`check-live ${base}: ${fail.length} problem(s)\n- ` + fail.join('\n- ')); process.exit(1); }
console.log(`check-live ${base}: ${locs.length} sitemap URLs 200, apps and portal strict, API refusals ${JSON.stringify(statuses)}: pass`);
