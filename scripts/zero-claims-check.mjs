#!/usr/bin/env node
// Monthly re-check of the two prices our "$0 a month" question pages rest on (site/pages/zero-questions.mjs):
// Cloudflare's $0 plan (and the paid plans those pages name beside it) and Claude Pro at about $20 a month.
// Each row's words must still be on the vendor's own page, read with the same matcher as the vendor library.
// Rule 0: a page that cannot be read is "unknown" and fails the run, never a pass; zero rows is a named stop.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {VENDOR_PRICES} from '../server/vendor-prices.mjs';
import {recheck} from './vendor-library.mjs';

const PLANS = 'https://www.cloudflare.com/plans/';
export const claimRows = (vendors = VENDOR_PRICES) => [
 {product: 'Cloudflare $0 plan', source_url: PLANS,
  page_words: ["free for personal or hobby projects that aren't business-critical. $0 /month"]},
 {product: 'Cloudflare paid plans', source_url: PLANS,
  page_words: ['$20 /mo billed annually, or $25/mo billed monthly', '$200 /mo billed annually, or $250/mo billed monthly']},
 // The Claude Pro row is the vendor library's own. If it is ever renamed or removed, the empty stand-in reads
 // "unknown" and fails the run, so the $20 claim is never silently dropped from the check.
 vendors.find(r => r.product === 'Claude Pro') || {product: 'Claude Pro', source_url: '', page_words: []}
];

export async function checkClaims(rows = claimRows(), opts = {}) {
 const results = rows.length ? await recheck(rows, opts) : [];
 const lines = [`OUTPUT ${results.length} price claims checked`];
 let code = 0;
 if (!results.length) {
  lines.push('NAMED STOP [ZERO_CLAIMS_EMPTY]: there is no claim row, so nothing was checked');
  code = 2;
 }
 for (const r of results) lines.push(`${r.status}: ${r.product} (${r.source_url})${r.missing.length ? ` page no longer shows: ${r.missing.join(' | ')}` : ''}${r.reason ? ` ${r.reason}` : ''}`);
 const drifted = results.filter(r => r.status === 'drifted');
 const unknown = results.filter(r => r.status !== 'drifted' && r.status !== 'confirmed');
 if (drifted.length) {
  lines.push(`NAMED STOP [ZERO_CLAIMS_DRIFTED]: ${drifted.map(r => r.product).join(', ')}. Read the vendor page, then fix the question pages and this row.`);
  code = code || 1;
 }
 if (unknown.length) {
  lines.push(`NAMED STOP [ZERO_CLAIMS_UNKNOWN]: ${unknown.map(r => r.product).join(', ')} could not be read, so the claim is not confirmed. Open the page by hand.`);
  code = code || 1;
 }
 return {code, lines};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
 const r = await checkClaims();
 console.log(r.lines.join('\n'));
 if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Price claims\n\n${r.lines.map(l => `- ${l}`).join('\n')}\n`);
 process.exitCode = r.code;
}
