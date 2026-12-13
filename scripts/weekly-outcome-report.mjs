import { readFile, writeFile } from 'node:fs/promises';

const directory = new URL('../data/search-loop/', import.meta.url);
const read = name => readFile(new URL(name, directory), 'utf8').then(JSON.parse);
const [truth, coverage] = await Promise.all([read('gsc_truth.json'), read('index_coverage.json')]);
const [output] = process.argv.slice(2);
const day = 86_400_000;
const end = Date.parse(truth.endDate);
const date = time => new Date(time).toISOString().slice(0, 10);
const hasWindows = Array.isArray(truth.days) && Number.isFinite(end) && end - Date.parse(truth.startDate) >= 13 * day;
const fresh = Number.isFinite(end) && Date.now() - end < 7 * day;
const summarize = endTime => {
  const start = date(endTime - 6 * day);
  const through = date(endTime);
  return truth.days.filter(({ keys: [d] }) => d >= start && d <= through)
    .reduce((week, row) => ({
      ...week, clicks: week.clicks + row.clicks, impressions: week.impressions + row.impressions,
    }), { start, end: through, clicks: 0, impressions: 0 });
};
const previous = hasWindows ? summarize(end - 7 * day) : null;
const current = hasWindows ? summarize(end) : null;
const pages = Object.values(coverage.pages || {});
const reasons = [];
if (!hasWindows || !fresh) {
  reasons.push('Fresh Search Console evidence for two complete weeks is unavailable.');
} else {
  for (const metric of ['impressions', 'clicks']) {
    if (previous[metric] > 0 && current[metric] < previous[metric] / 2) {
      reasons.push(`${metric} fell by more than half (${previous[metric]} to ${current[metric]}).`);
    }
  }
  if (current.impressions < pages.length / 10) reasons.push('Fewer than one impression per ten sitemap pages.');
}

const indexed = pages.filter(page => page.status === 'indexed').length;
const verdict = reasons.length ? 'red' : 'green';
const lines = [
  '## Weekly outcome for wekeepyouspry.com',
  '',
  `**${verdict.toUpperCase()}**`,
  '',
  ...reasons.map(reason => `- ${reason}`),
  '',
  ...(current ? [
    '| Window | Impressions | Clicks |',
    '| --- | ---: | ---: |',
    ...[previous, current].map(week => `| ${week.start} to ${week.end} | ${week.impressions} | ${week.clicks} |`),
  ] : []),
  '',
  `${indexed} of ${pages.length} sitemap URLs last observed indexed.`,
];
const summary = lines.join('\n');
if (output) await writeFile(output, JSON.stringify({ verdict, previous, current, indexed, reasons, summary }, null, 2) + '\n');
console.log(summary);
