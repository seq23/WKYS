import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sitewideCoverageNote } from './search-evidence-coverage.mjs';

const [engine = '.search-loop-engine/src/gsc.mjs', directory = 'data/search-loop'] = process.argv.slice(2);
const engineImport = name => import(pathToFileURL(join(dirname(engine), name)));
const [{ dateDaysAgo, gscToken, inspectUrl, searchAnalytics }, { currentCap, impressionWindows, nextCap },
  { ledger }, { buildReport, checkReport }, { cloudflareDay }, { centralDate }] = await Promise.all([
  engineImport('gsc.mjs'), engineImport('cap.mjs'), engineImport('ledger.mjs'), engineImport('report.mjs'),
  engineImport('analytics.mjs'), engineImport('util.mjs'),
]);
const config = JSON.parse(await readFile('search-loop.config.json', 'utf8'));
const property = config.gsc.site_url;
const origin = new URL(config.base_url).origin;
const now = new Date();
const collected_at = now.toISOString();
const startDate = dateDaysAgo(30, now);
const endDate = dateDaysAgo(3, now);
const readPrevious = async name => {
  try { return JSON.parse(await readFile(join(directory, name), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return {}; }
};
const save = (name, evidence) => writeFile(join(directory, name), JSON.stringify(evidence, null, 2) + '\n');
const publicPage = value => value.startsWith(origin + '/') && !/[?#]/.test(value);
async function readSitemap() {
  const response = await fetch(origin + '/sitemap.xml?search-evidence=' + now.getTime(),
    { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw Error(`Live sitemap returned HTTP ${response.status}`);
  return response.text();
}
let urls;
try {
  urls = [...new Set([...(await readSitemap()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]).filter(publicPage))];
  if (!urls.length) throw Error('no public URLs in the sitemap');
} catch (error) {
  console.error(`NAMED STOP [GSC_SITEMAP_FAILED] ${error.message}`);
  process.exit(1);
}
const publicUrls = new Set(urls);

async function query(dimension, keep) {
  const rows = [];
  const rowLimit = 25000;
  for (let startRow = 0; ; startRow += rowLimit) {
    const result = await searchAnalytics(property, { startDate, endDate, dimensions: [dimension], rowLimit, startRow });
    if (!result.ok) throw Error(result.reason);
    rows.push(...result.rows.filter(row => keep(row.keys[0])));
    if (result.rows.length < rowLimit) return rows;
  }
}

async function collectTruth() {
  const name = 'gsc_truth.json';
  const previous = await readPrevious(name);
  // This repository is public. Publish metrics only for queries already listed as public targets.
  const history = previous.query_history || [];
  const tracked = new Set([...config.topics, ...history.map(row => row.query)].map(topic => topic.toLowerCase()));
  const sitemapUrl = origin + '/sitemap.xml';
  const { ok, token, reason } = await gscToken();
  if (!ok) throw Error(reason);
  const sitemapStatus = fetch(
    `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/sitemaps/${encodeURIComponent(sitemapUrl)}`,
    { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) },
  ).then(async response => {
    if (response.status === 404) return { url: sitemapUrl, status: 'not submitted' };
    if (!response.ok) throw Error(`Search Console sitemap returned HTTP ${response.status}`);
    const { isPending, lastDownloaded, errors, warnings } = await response.json();
    return { url: sitemapUrl, status: isPending ? 'pending' : 'submitted', lastDownloaded, errors, warnings };
  });
  const [queries, pages, days, sitemap_status] = await Promise.all([
    query('query', value => tracked.has(value.toLowerCase())),
    query('page', value => publicUrls.has(value)),
    query('date', () => true),
    sitemapStatus,
  ]);
  const query_history = new Map(history.map(row => [row.query, row]));
  for (const row of queries) query_history.set(row.keys[0], { query: row.keys[0], last_observed_window_end: endDate, clicks: row.clicks, impressions: row.impressions });
  await save(name, { property, collected_at, startDate, endDate, queries, pages, days, sitemap_status, query_history: [...query_history.values()] });
  console.log(`Search Console export: ${queries.length} tracked queries and ${pages.length} public pages`);
}

function status(result) {
  if (result.indexed) return 'indexed';
  if (result.coverage === 'Crawled - currently not indexed') return 'crawled-not-indexed';
  if (result.coverage === 'Discovered - currently not indexed') return 'discovered';
  return 'unknown';
}

async function collectCoverage() {
  const name = 'index_coverage.json';
  const previous = await readPrevious(name);
  const rows = new Map(urls.map(url => [url, previous.pages?.[url] || { status: 'unknown' }]));
  const batch = [...urls].sort((a, b) => (rows.get(a).inspected_at || '').localeCompare(rows.get(b).inspected_at || '')).slice(0, 150);
  let successful = 0;
  for (let i = 0; i < batch.length; i += 8) {
    const slice = batch.slice(i, i + 8);
    const results = await Promise.all(slice.map(url => inspectUrl(property, url)));
    for (const [index, result] of results.entries()) {
      if (!result.ok) continue;
      successful++;
      rows.set(slice[index], { status: status(result), inspected_at: collected_at, verdict: result.verdict ?? null, coverage: result.coverage ?? null });
    }
  }
  if (!successful) throw Error('No URL Inspection request succeeded');
  const counts = {};
  for (const { status } of rows.values()) counts[status] = (counts[status] || 0) + 1;
  const snapshot = { property, collected_at, sitemap_total: urls.length, inspected: successful, failed: batch.length - successful, counts, pages: Object.fromEntries(rows) };
  await save(name, snapshot);
  console.log(`Search Console inspection: ${successful}/${batch.length} URLs inspected`);
  return snapshot;
}

async function collectAi() {
  const cfg = { ...config, root: process.cwd(), ledger_dir: relative(process.cwd(), directory) };
  const book = ledger(cfg);
  const today = centralDate(now);
  const daily = book.read('ai_daily', { schema: 'search-loop-ai-daily-v1', days: {} });
  const existing = daily.days[today];
  const partial = !existing || existing.not_read || existing.ai_visitors_not_read || existing.ai_bot_hits_not_read;
  if (partial) {
    if (cfg.analytics?.ai_referrals === 'cloudflare' || cfg.analytics?.ai_bot_hits === 'cloudflare') {
      const r = await cloudflareDay({ zoneName: cfg.analytics.zone || new URL(cfg.base_url).host, now });
      daily.days[today] = r.notRead ? { not_read: r.notRead } : {
        ...(r.ai_visitors ? { ai_visitors: r.ai_visitors } : { ai_visitors_not_read: r.visitorsNotRead }),
        ...(r.ai_bot_hits ? { ai_bot_hits: r.ai_bot_hits } : { ai_bot_hits_not_read: r.botsNotRead }),
      };
    } else {
      daily.days[today] = { not_read: 'no free analytics source configured for this site (analytics.ai_referrals)' };
    }
    const keep = Object.keys(daily.days).sort().slice(-120);
    daily.days = Object.fromEntries(keep.map(k => [k, daily.days[k]]));
    book.write('ai_daily', daily);
  }
  console.log(`Search Loop AI analytics (${today}): ${JSON.stringify(daily.days[today])}`);
}

async function collectCap(coverage) {
  await collectAi();
  const cfg = { ...config, root: process.cwd(), ledger_dir: relative(process.cwd(), directory) };
  const book = ledger(cfg);
  const windows = await impressionWindows(cfg, { now });
  if (windows.notRead) throw Error(windows.notRead);
  const result = nextCap(cfg, currentCap(cfg, book, book.pages()), windows, now);
  if (result.evaluated) book.write('cap', result.cap);
  const report = buildReport(cfg, {
    mode: process.env.WKYS_SEARCH_DISCOVERY_ACTIVE === 'true' ? config.mode : 'off',
    effectivePace: 0,
    now,
    notes: ['Search Console measurement run. No publishing, discovery, or indexing submissions ran.', sitewideCoverageNote(coverage)],
  });
  const problems = checkReport(report);
  if (problems.length) throw Error(problems.join('; '));
  await save('search-loop-week.json', report);
  console.log(`Search Loop cap: ${report.cap.why}`);
}

await mkdir(directory, { recursive: true });
const coverage = collectCoverage();
const collectors = { GSC_EXPORT: collectTruth(), GSC_INSPECTION: coverage, GSC_CAP: coverage.then(collectCap, () => collectCap(null)) };
const results = await Promise.allSettled(Object.values(collectors));
for (const [index, result] of results.entries()) {
  if (result.status !== 'rejected') continue;
  console.error(`NAMED STOP [${Object.keys(collectors)[index]}_FAILED] ${result.reason.message}`);
  process.exitCode = 1;
}
