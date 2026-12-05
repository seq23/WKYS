import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// The reusable workflow also runs setup in credential-free PR validation.
if (process.env.GITHUB_EVENT_NAME === 'pull_request') {
  console.log('Search Console collection runs on the default branch.');
  process.exit(0);
}

const [engine = '.search-loop-engine/src/gsc.mjs', directory = 'data/search-loop', sitemap] = process.argv.slice(2);
const { dateDaysAgo, gscToken, inspectUrl, searchAnalytics } = await import(pathToFileURL(engine));
const config = JSON.parse(await readFile('search-loop.config.json', 'utf8'));
const property = config.gsc.site_url;
const origin = new URL(config.publisher.url).origin;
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
  if (sitemap) return readFile(sitemap, 'utf8');
  const response = await fetch(origin + '/sitemap.xml?search-evidence=' + now.getTime(),
    { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw Error(`Live sitemap returned HTTP ${response.status}`);
  return response.text();
}
let urls;
try {
  urls = [...new Set([...(await readSitemap()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]).filter(publicPage))];
  if (!urls.length) throw Error('no public URLs in the sitemap');
} catch (error) {
  console.error(`::warning::GSC_SITEMAP_FAILED: ${error.message}`);
  process.exit(process.env.GITHUB_ACTIONS ? 0 : 1);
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
  const tracked = new Set(config.topics.map(topic => topic.toLowerCase()));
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
  const query_history = new Map((previous.query_history || []).map(row => [row.query, row]));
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
      rows.set(slice[index], { status: status(result), inspected_at: collected_at });
    }
    if (!successful && results.every(result => !result.ok)) throw Error(results[0].reason);
  }
  await save(name, { property, collected_at, inspected: successful, failed: batch.length - successful, pages: Object.fromEntries(rows) });
  console.log(`Search Console inspection: ${successful}/${batch.length} URLs inspected`);
}

await mkdir(directory, { recursive: true });
const results = await Promise.allSettled([collectTruth(), collectCoverage()]);
for (const [index, result] of results.entries()) {
  if (result.status !== 'rejected') continue;
  console.error(`::warning::GSC_${index === 0 ? 'EXPORT' : 'INSPECTION'}_FAILED: ${result.reason.message}`);
  // Preserve the prior evidence and allow the unrelated Search Loop stages to run on schedule.
  if (!process.env.GITHUB_ACTIONS) process.exitCode = 1;
}
