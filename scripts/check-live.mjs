// Reads a deployed copy of the site (a branch preview or production) and fails unless it behaves:
// every sitemap URL answers 200 with no redirect and no hard-coded maintenance notice, the
// Blueprint checkout page wires the maintenance-notice switch to /api/funnel/terms?kind=assessment,
// the signed-in apps and the portal answer as before with their strict CSP, the inquiry API
// refuses bad requests, and the search files are served.
// It never sends a valid inquiry, so it never writes a row to the inquiry sheet.
// usage: node scripts/check-live.mjs <base url> [--compare <base url>]
const [base, flag, compareBase] = process.argv.slice(2).map(s => s && s.replace(/\/$/, ''));
if (!/^(https:\/\/|http:\/\/localhost:)/.test(base || '')) { console.error('usage: node scripts/check-live.mjs https://<host> [--compare https://<host>]'); process.exit(2); }
const fail = [];
const check = (ok, msg) => { if (!ok) fail.push(msg); };
// One slow answer is not a broken site: a read that times out or drops is tried up to 3 times
// (production's read-back after 8e559a6 failed on a single 20 s timeout, 16 Dec 2026). Only a
// thrown read is retried; any answer, right or wrong, is judged at once, and a read that fails
// all 3 tries still throws and fails the check.
const get = async (url, init = {}) => {
  for (let attempt = 1; ; attempt++) {
    try { return await fetch(url, { redirect: 'manual', ...init, signal: AbortSignal.timeout(20000) }); }
    catch (err) { if (attempt >= 3) throw err; }
  }
};

// A new branch preview can answer 404 for its first seconds after `pages deploy` returns (seen on
// #2 and #3, 28 Nov 2026). Wait, up to 120 s, until the copy is serving — its sitemap answers 200
// and the inquiry function answers GET with 405, and the portal function is no longer 404 (each function
// can come up on its own: #180's preview answered 404 there seconds after inquiry was serving, 16 Dec 2026)
// — before judging it. Never longer: a copy that is still not serving after that is judged as it is, so a
// broken deploy, or a portal route that is really missing, still fails.
const serving = async () => {
  try { return (await get(base + '/sitemap.xml')).status === 200 && (await get(base + '/api/inquiry')).status === 405 && (await get(base + '/api/portal/session')).status !== 404; } catch { return false; }
};
for (let waited = 0; waited < 120 && !(await serving()); waited += 5) await new Promise(r => setTimeout(r, 5000));

const sitemap = await (await get(base + '/sitemap.xml')).text();
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
check(locs.length >= 32, `sitemap lists ${locs.length} URLs; expected at least 32`);
let hardcodedNotice = 0;
for (const loc of locs) {
  const url = base + new URL(loc).pathname;
  const res = await get(url);
  check(res.status === 200, `${url} answered ${res.status}, not 200`);
  if (res.status === 200) {
    const html = await res.text();
    if (html.includes('maintenance-notice')) {
      hardcodedNotice++;
      check(false, `${url} hard-codes maintenance-notice in page HTML`);
    }
  }
}

// Maintenance-notice switch contract (PR #105): driven by /api/funnel/terms?kind=assessment
// checkout_enabled, shown only at the Blueprint checkout form, styled, and never hard-coded.
const readTerms = async origin => {
  const res = await get(origin + '/api/funnel/terms?kind=assessment');
  let body = null;
  try { body = JSON.parse(await res.text()); } catch {}
  return { status: res.status, body };
};
const isCompare = flag === '--compare' && Boolean(compareBase);
const terms = await readTerms(base);
let switchLabel = 'checkout_enabled=unknown';
if (terms.status === 200) {
  const enabled = terms.body?.checkout_enabled;
  check(typeof enabled === 'boolean', `/api/funnel/terms?kind=assessment checkout_enabled is ${typeof enabled}, expected boolean`);
  switchLabel = `checkout_enabled=${enabled}`;
} else if (isCompare && terms.status === 503 && typeof terms.body?.error === 'string') {
  // Branch previews intentionally leave SPRY_FUNNEL_ENABLED off so previews never touch production
  // Supabase; verify the compared production host still answers 200 with a boolean switch.
  const prodTerms = await readTerms(compareBase);
  check(prodTerms.status === 200, `${compareBase}/api/funnel/terms?kind=assessment answered ${prodTerms.status}, not 200`);
  const prodEnabled = prodTerms.body?.checkout_enabled;
  check(typeof prodEnabled === 'boolean', `${compareBase}/api/funnel/terms?kind=assessment checkout_enabled is ${typeof prodEnabled}, expected boolean`);
  switchLabel = `preview funnel off (503; ${compareBase} checkout_enabled=${prodEnabled})`;
} else {
  check(false, `/api/funnel/terms?kind=assessment answered ${terms.status}, not 200`);
}

const legacyCheckoutRes = await get(base + '/ai-opportunity-assessment');
const legacyLoc = legacyCheckoutRes.headers.get('location') || '';
check(legacyCheckoutRes.status === 301 && (legacyLoc === '/blueprint' || legacyLoc.endsWith('/blueprint')), `/ai-opportunity-assessment answered ${legacyCheckoutRes.status} (${legacyLoc || 'no location'}), expected 301 -> /blueprint`);

const checkoutRes = await get(base + '/blueprint');
check(checkoutRes.status === 200, `/blueprint answered ${checkoutRes.status}, not 200`);
if (checkoutRes.status === 200) {
  const checkoutHtml = await checkoutRes.text();
  for (const id of ['direct-purchase', 'purchase-terms', 'purchase-status']) {
    check(checkoutHtml.includes(`id="${id}"`), `/blueprint is missing id="${id}"`);
  }
  const jsMatch = checkoutHtml.match(/<script\b[^>]*\bsrc=["']([^"']*\/assets\/direct-checkout\.js(?:\?[^"']*)?)["']/i);
  const cssMatch = checkoutHtml.match(/<link\b[^>]*\bhref=["']([^"']*\/assets\/purchase\.css(?:\?[^"']*)?)["']/i);
  check(Boolean(jsMatch), '/blueprint does not load /assets/direct-checkout.js');
  check(Boolean(cssMatch), '/blueprint does not link /assets/purchase.css');
  if (jsMatch) {
    const jsUrl = new URL(jsMatch[1], base + '/');
    check(jsUrl.origin === new URL(base).origin, `checkout script ${jsMatch[1]} leaves ${base}`);
    const jsRes = await get(jsUrl.href);
    check(jsRes.status === 200, `${jsMatch[1]} answered ${jsRes.status}, not 200`);
    if (jsRes.status === 200) {
      const js = await jsRes.text();
      const closed = js.indexOf('if(!d.checkout_enabled)');
      const notice = js.indexOf("className='maintenance-notice'");
      const placed = js.indexOf('form.before(notice)');
      const open = js.indexOf('button.disabled=false;', closed);
      check(
        closed >= 0 && notice > closed && placed > notice && open > placed,
        `${jsMatch[1]} does not wire maintenance-notice inside if(!d.checkout_enabled) before button.disabled=false;`
      );
    }
  }
  if (cssMatch) {
    const cssUrl = new URL(cssMatch[1], base + '/');
    check(cssUrl.origin === new URL(base).origin, `checkout stylesheet ${cssMatch[1]} leaves ${base}`);
    const cssRes = await get(cssUrl.href);
    check(cssRes.status === 200, `${cssMatch[1]} answered ${cssRes.status}, not 200`);
    if (cssRes.status === 200) {
      const css = await cssRes.text();
      check(css.includes('.maintenance-notice{'), `${cssMatch[1]} is missing the .maintenance-notice{ rule`);
    }
  }
}

const csp = async path => (await get(base + path)).headers.get('content-security-policy') || '';
const homeCsp = await csp('/');
check(homeCsp.includes('https://www.clarity.ms') && homeCsp.includes('https://static.cloudflareinsights.com'), '/ CSP does not allow Clarity and Cloudflare Web Analytics');
for (const path of ['/founder', '/client', '/portal']) {
  const res = await get(base + path);
  check(res.status === 200, `${path} answered ${res.status}`);
  const c = res.headers.get('content-security-policy') || '';
  check(c && !c.includes('clarity') && c.includes("script-src 'self';"), `${path} CSP is not the strict policy: ${c}`);
}
check(/noindex/.test((await get(base + '/portal')).headers.get('x-robots-tag') || ''), '/portal has no X-Robots-Tag noindex');
const priv = await get(base + '/private');
check(priv.status === 302 && /\/#private$/.test(priv.headers.get('location') || ''), `/private answered ${priv.status} to ${priv.headers.get('location')}`);
for (const path of ['/robots.txt', '/llms.txt', '/BingSiteAuth.xml', '/assets/og.png', '/assets/clarity.js']) check((await get(base + path)).status === 200, `${path} not served`);

// A deploy must reach a browser that already has the page: the app scripts are revalidated on every
// load. The zone's Browser Cache TTL raised max-age=0 to 4 hours, so a founder kept running a fixed
// crash from cache (20 Dec 2026). It rewrote no-cache to max-age=14400 too; no-store is the header it keeps.
for (const path of ['/assets/founder.js', '/assets/client.css']) {
  const cc = (await get(base + path)).headers.get('cache-control') || '';
  check(/no-cache|no-store|max-age=0\b/.test(cc) && !/max-age=[1-9]/.test(cc), `${path} Cache-Control "${cc}" lets a browser skip a new deploy`);
}

// The API, without writing anything: method, origin and empty-body refusals.
const api = base + '/api/inquiry';
const statuses = {
  get: (await get(api)).status,
  badOrigin: (await get(api, { method: 'POST', headers: { Origin: 'https://example.com', 'Content-Type': 'application/json' }, body: '{}' })).status,
  emptyBody: (await get(api, { method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' }, body: '{}' })).status,
  portal: (await get(base + '/api/portal/session')).status,
};
check(statuses.get === 405, `GET /api/inquiry answered ${statuses.get}, not 405`);
check(statuses.badOrigin === 403, `POST /api/inquiry from another origin answered ${statuses.badOrigin}, not 403`);
check(statuses.emptyBody === 400, `empty POST /api/inquiry answered ${statuses.emptyBody}, not 400`);
check(statuses.portal < 500 || statuses.portal === 503, `/api/portal/session answered ${statuses.portal}`);
if (isCompare) {
  for (const path of ['/founder', '/client', '/portal', '/api/portal/session']) {
    const [a, b] = [(await get(base + path)).status, (await get(compareBase + path)).status];
    check(a === b, `${path}: ${a} here, ${b} on ${compareBase}`);
  }
}

if (fail.length) { console.error(`check-live ${base}: ${fail.length} problem(s)\n- ` + fail.join('\n- ')); process.exit(1); }
console.log(`check-live ${base}: ${locs.length} sitemap URLs 200, apps and portal strict, API refusals ${JSON.stringify(statuses)}, maintenance switch: ${switchLabel}, notice wired at the Blueprint checkout form, ${hardcodedNotice} of ${locs.length} pages hard-code it: pass`);
