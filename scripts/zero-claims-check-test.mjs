// Offline test of the monthly price re-check: a moved price, an unreadable page and an empty list must all fail.
import assert from 'node:assert/strict';
import {checkClaims, claimRows} from './zero-claims-check.mjs';

// A fake vendor page that carries every quote of every row read from that address.
const rows = claimRows();
const pageFor = url => rows.filter(r => r.source_url === url).flatMap(r => r.page_words).map(w => `<p>${w}</p>`).join('\n');
const site = (change = t => t) => async url => ({ok: true, status: 200, text: async () => change(pageFor(url))});

let r = await checkClaims(rows, {fetchImpl: site()});
assert.equal(r.code, 0, r.lines.join('\n'));
assert.equal(r.lines[0], 'OUTPUT 3 price claims checked');

for (const [was, now] of [['$0 /month', '$5 /month'], ['$20 if billed monthly', '$30 if billed monthly'], ['$200 /mo', '$240 /mo']]) {
 r = await checkClaims(rows, {fetchImpl: site(t => t.replaceAll(was, now))});
 assert.equal(r.code, 1, `a moved price (${was}) must fail`);
 assert.match(r.lines.join('\n'), /NAMED STOP \[ZERO_CLAIMS_DRIFTED\]/);
}

for (const fetchImpl of [async () => ({ok: false, status: 500}), async () => { throw new Error('offline'); }]) {
 r = await checkClaims(rows, {fetchImpl});
 assert.equal(r.code, 1, 'an unreadable page is unknown, never confirmed');
 assert.match(r.lines.join('\n'), /NAMED STOP \[ZERO_CLAIMS_UNKNOWN\]: Cloudflare \$0 plan, Cloudflare paid plans, Claude Pro/);
}

r = await checkClaims([], {fetchImpl: site()});
assert.equal(r.code, 2);
assert.match(r.lines.join('\n'), /NAMED STOP \[ZERO_CLAIMS_EMPTY\]/);

r = await checkClaims(claimRows([]), {fetchImpl: site()});
assert.equal(r.code, 1, 'a missing Claude Pro row must fail');
assert.match(r.lines.join('\n'), /unknown: Claude Pro/);

console.log('zero-claims-check-test: ok');
