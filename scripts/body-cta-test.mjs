// Every public page gives the reader a way forward from inside the page itself:
// a link in <main> to /blueprint or the assessment form. Header, nav and footer
// links do not count. Runs on the built site, so generated pages are covered.
// Pages marked noindex (404, portal, thank-you, archived policy versions) are
// not public search pages and are skipped. Legal pages pass with one quiet line.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Parser } from 'htmlparser2';

const out = fileURLToPath(new URL('../public/', import.meta.url));
const SITE = 'https://wekeepyouspry.com';
const TARGET = /^(?:https:\/\/wekeepyouspry\.com)?\/(?:blueprint|ai-assessment)(?:\.html)?(?:[?#].*)?$/;

function scan(html) {
  const page = { noindex: false, cta: false };
  let main = 0;
  let chrome = 0;
  const parser = new Parser({
    onopentag(name, attrs) {
      if (name === 'meta' && attrs.name === 'robots' && /noindex/i.test(attrs.content || '')) page.noindex = true;
      if (name === 'main') main++;
      if (name === 'header' || name === 'nav' || name === 'footer') chrome++;
      if (name === 'a' && main > 0 && chrome === 0 && TARGET.test(attrs.href || '')) page.cta = true;
    },
    onclosetag(name) {
      if (name === 'main') main--;
      if (name === 'header' || name === 'nav' || name === 'footer') chrome--;
    }
  }, { decodeEntities: true });
  parser.end(html);
  return page;
}

const files = readdirSync(out, { recursive: true }).filter(f => f.endsWith('.html'));
const routes = new Map();
for (const file of files) {
  const path = '/' + relative(out, join(out, file)).split(sep).join('/').replace(/\.html$/, '').replace(/(^|\/)index$/, '');
  routes.set(path.length > 1 ? path.replace(/\/$/, '') : '/', scan(readFileSync(join(out, file), 'utf8')));
}

const failures = [];
const indexable = [...routes].filter(([, page]) => !page.noindex);
for (const [path, page] of indexable) {
  if (!page.cta) failures.push(`${path}: no link to /blueprint or /ai-assessment inside <main>`);
}

// The check cannot pass on an empty or half-built site: every sitemap URL must
// have been read and checked above.
const sitemap = [...readFileSync(join(out, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
if (!sitemap.length) failures.push('sitemap.xml has no URLs');
for (const url of sitemap) {
  const path = url.replace(SITE, '').replace(/\/$/, '') || '/';
  const page = routes.get(path);
  if (!page) failures.push(`${path}: in the sitemap but no built page was read`);
  else if (page.noindex) failures.push(`${path}: in the sitemap but noindex, so it was not checked`);
}

if (failures.length) {
  console.error(`body-cta-test: ${failures.length} failure(s)\n` + failures.join('\n'));
  process.exit(1);
}
console.log(`body-cta-test: ${indexable.length} public pages (${sitemap.length} in the sitemap) each link to /blueprint or the form inside the page`);
