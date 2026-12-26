// Offline: the model decides when its reading can be trusted; the word list decides otherwise.
import assert from 'node:assert/strict';
import { judge } from './public-method-read.mjs';

const pages = Array.from({length: 7}, (_, i) => ({slug: `page-${i}`, text: `[h1] Question ${i}\n[section "A"] Plain answer number ${i}.`}));
const wordList = () => ['page-0: from the word list'];
const sent = prompt => [...prompt.matchAll(/^=== PAGE (\S+) ===$/gm)].map(m => m[1]);
// A fake model: catches the planted bad page unless told otherwise; `say` overrides any page's row.
const model = (say = {}, seen = []) => async ({prompt}) => {
  seen.push(sent(prompt));
  const rows = sent(prompt).map(slug => ({slug, breaks: slug === 'sample-a' ? [{rule: 'recipe', quote: 'run the deploy command'}] : []}));
  return {ok: true, lane: 'fake', text: JSON.stringify({pages: rows.map(r => say[r.slug] === undefined ? r : say[r.slug]).filter(Boolean)})};
};
const fellBack = async (read, why) => {
  const v = await judge(pages, wordList, {read});
  assert.match(v.by, /^word list, because there was no model reading/, `expected a fallback: ${why}`);
  assert.match(v.by, why);
  assert.deepEqual(v.findings, wordList());
};

const seen = [];
const clean = await judge(pages, () => assert.fail('the word list must not run over a trusted reading'), {read: model({}, seen)});
assert.equal(clean.by, 'model (fake)');
assert.deepEqual(clean.findings, []);
assert.deepEqual(seen.flat().filter(s => s.startsWith('page-')), pages.map(p => p.slug), 'every page is sent once');
assert.ok(seen.every(g => g[0] === 'sample-a' && g.at(-1) === 'sample-b'), 'every call carries both planted pages');

const flagged = await judge(pages, wordList, {read: model({'page-6': {slug: 'page-6', breaks: [{rule: 'claim', quote: 'Plain answer number 6.'}]}})});
assert.deepEqual(flagged.findings, ['page-6: claim: "Plain answer number 6."']);

// One misreading does not fail the page: a second trusted reading of it has to agree.
const misread = {'page-6': {slug: 'page-6', breaks: [{rule: 'claim', quote: 'Plain answer number 6.'}]}};
// The second reading carries only the flagged page between the two planted ones.
const then = second => async args => sent(args.prompt).length === 3 ? second(args) : model(misread)(args);
const once = await judge(pages, wordList, {read: then(model({}))});
assert.deepEqual(once.findings, []);
assert.deepEqual(once.unconfirmed, ['page-6: claim: "Plain answer number 6."'], 'a dropped finding is still reported');
// A second reading that cannot be trusted clears nothing.
const unread = await judge(pages, wordList, {read: then(async () => ({ok: false, stop: 'NO_FREE_MODEL'}))});
assert.deepEqual(unread.findings, ['page-6: claim: "Plain answer number 6."']);

await fellBack(async () => ({ok: false, stop: 'FREE_MODEL_KEY_MISSING'}), /FREE_MODEL_KEY_MISSING/);
await fellBack(async () => { throw new Error('socket hang up'); }, /socket hang up/);
await fellBack(async () => ({ok: true, lane: 'fake', text: 'All pages look fine.'}), /not JSON/);
await fellBack(model({'sample-a': {slug: 'sample-a', breaks: []}}), /missed the planted recipe/);
await fellBack(model({'sample-b': {slug: 'sample-b', breaks: [{rule: 'zero', quote: 'Hosting is $0 a month.'}]}}), /flagged the planted clean/);
await fellBack(model({'page-3': null}), /skipped page-3/);
await fellBack(model({'page-2': {slug: 'page-2', breaks: [{rule: 'recipe', quote: 'words that are not there'}]}}), /quoted words page-2 does not have/);
// One bad batch spoils the reading, so no page goes unjudged.
let calls = 0;
await fellBack(async args => ++calls === 2 ? {ok: false, stop: 'NO_FREE_MODEL'} : model()(args), /NO_FREE_MODEL/);
await assert.rejects(judge(pages, wordList, {read: async () => { throw Object.assign(new Error('paid'), {code: 'PAID_COST_REPORTED'}); }}), /paid/);

console.log('public-method-read-test: ok');
