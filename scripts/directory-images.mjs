// Renders the share image (1200x630 PNG) for the directory hub and every entry into assets/directory/.
// Run after adding or renaming an entry: node scripts/directory-images.mjs  (the build fails on a missing image).
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { ENTRIES, INDUSTRIES } from '../site/directory-data.mjs';

const ind = Object.fromEntries(INDUSTRIES);
const kind = { workflow: 'FREE AI WORKFLOW', stack: 'FREE AI STARTER STACK', tool: 'FREE PRIVATE AI SETUP' };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const card = (eyebrow, title, foot) => `<!doctype html><html><body style="margin:0;width:1200px;height:630px;background:#14251e;color:#f6f4eb;font-family:Arial,Helvetica,sans-serif;display:flex;flex-direction:column;justify-content:space-between;padding:64px 72px;box-sizing:border-box">
<div style="font-size:22px;font-weight:700;letter-spacing:4px;color:#d9fca0">${esc(eyebrow)}</div>
<div style="font-size:${title.length > 70 ? 56 : 66}px;line-height:1.06;letter-spacing:-2px;max-width:1040px">${esc(title)}</div>
<div style="display:flex;justify-content:space-between;align-items:flex-end;font-size:22px;color:#c1d2b9"><span>${esc(foot)}</span><span style="font-size:44px;font-weight:800;letter-spacing:-3px;color:#f6f4eb"><span style="font-size:20px;letter-spacing:0;font-weight:700;margin-right:6px">we keep you</span>spry<span style="color:#d9fca0">.</span></span></div></body></html>`;

await mkdir('assets/directory', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const shot = async (html, file) => { await page.setContent(html); await page.screenshot({ path: `assets/directory/${file}.png` }); };
await shot(card('FREE AI WORKFLOW DIRECTORY', 'Practical AI you can set up this week, by industry.', `${ENTRIES.length} plain-English one-pagers · wekeepyouspry.com/directory`), 'directory');
for (const e of ENTRIES) await shot(card(kind[e.kind], e.title, e.ind.filter(i => i !== 'any').map(i => ind[i]).slice(0, 2).join(' · ') || 'Any small business'), e.slug);
await browser.close();
console.log(`directory images: ${ENTRIES.length + 1} written`);
