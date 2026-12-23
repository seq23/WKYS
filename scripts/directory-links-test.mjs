// First directory refresh, fixes only (23 Dec 2026). Reads the BUILT pages (npm run build first, as ci.yml does) and checks
// that the vendor links the monthly check found moved now point at the real pages, that no built page still links the old
// address, and that the two statements we could not source (an FTC rule, "a few cents a message") are gone.
import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const fails = [];
const need = (ok, msg) => { if (!ok) fails.push(msg); };

async function pagesUnder(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const f of await readdir(dir, { withFileTypes: true })) {
    const p = `${dir}/${f.name}`;
    if (f.isDirectory()) await pagesUnder(p, out); else if (f.name.endsWith('.html')) out.push(p);
  }
  return out;
}
const pages = [...await pagesUnder('public/directory'), ...(existsSync('public/directory.html') ? ['public/directory.html'] : [])];
need(pages.length >= 45, `only ${pages.length} built directory pages found: was npm run build run?`);
const html = new Map();
for (const p of pages) html.set(p, await readFile(p, 'utf8'));
const hrefs = new Set();
for (const h of html.values()) for (const m of h.matchAll(/href="([^"]+)"/g)) hrefs.add(m[1].replace(/&amp;/g, '&'));

// old address -> the address the vendor serves now (each read and answered 200 on 23 Dec 2026)
const MOVED = {
  'https://www.anthropic.com/claude': 'https://claude.com/product/overview',
  'https://openai.com/chatgpt/': 'https://chatgpt.com/overview/',
  'https://help.calendly.com/hc/en-us': 'https://calendly.com/help',
  'https://fathom.video/': 'https://www.fathom.ai/',
  'https://business.google.com/': 'https://business.google.com/us/business-profile/',
  'https://www.canopytax.com/': 'https://www.getcanopy.com/',
  'https://www.appliedsystems.com/': 'https://www1.appliedsystems.com/en-us/',
  'https://www.fishbowlinventory.com/': 'https://www.fishbowl.ai/',
  'https://www.dealcloud.com/': 'https://www.intapp.com/dealcloud/',
  'https://support.google.com/a/answer/14130944': 'https://knowledge.workspace.google.com/admin/generative-ai/workspace-with-gemini/gemini-for-google-workspace-faq-business',
  'https://docs.anthropic.com/': 'https://platform.claude.com/docs/en/home',
};
for (const [oldUrl, newUrl] of Object.entries(MOVED)) {
  need(hrefs.has(newUrl), `no built directory page links ${newUrl}`);
  need(!hrefs.has(oldUrl), `a built directory page still links the old address ${oldUrl}`);
}
need(hrefs.has('https://support.google.com/business/answer/3474122'), 'the reviews page does not cite Google\'s review rules');

// the statements we removed or corrected
const all = [...html.values()].join('\n');
need(!/\bFTC\b/.test(all), 'a built directory page still names the FTC');
need(!/a few cents a message/i.test(all), 'a built directory page still says texting costs a few cents a message');
need(/about a cent a message/i.test(all), 'the texting price is not stated as about a cent a message');
need(/against Google's rules|against Google&#39;s rules/.test(all), 'the reviews page does not say rewards for reviews are against Google\'s rules');

if (fails.length) { console.error(fails.slice(0, 25).join('\n')); console.error(`NAMED STOP [DIRECTORY_LINKS_FAIL] ${fails.length} problems on ${pages.length} pages`); process.exit(1); }
console.log(`DIRECTORY_LINKS_PASS ${Object.keys(MOVED).length} moved links resolve on ${pages.length} built pages; FTC and "few cents" claims gone`);
