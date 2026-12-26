// Offline, with recorded model replies: when a reading can be trusted, when a flag fails, when it only warns,
// and when the word list judges instead.
import assert from 'node:assert/strict';
import { freeRead, planErrors, resetFreeReader } from 'search-loop/free-reader';
import { judge, without } from './public-method-read.mjs';

const pages = Array.from({ length: 7 }, (_, i) => ({ slug: `page-${i}`, text: `[h1] Question ${i}\n[section "A"] Plain answer number ${i}.` }));
const wordList = () => ['page-0: from the word list', 'page-6: from the word list'];
const fakePlan = {
  version: 1, cooldownMinutes: 1, geminiKeyPool: ['G_KEY'],
  lanes: { openrouter_free: { pay: 'free' }, gemini_free: { pay: 'free' } },
  models: { gemini_free: ['g/flash'], openrouter_free: ['a/one:free', 'b/two:free'], workers_ai: '@cf/x' },
  kinds: { 3: { name: 'reading', order: [{ lane: 'openrouter_free' }] } }
};
const plan = async () => fakePlan;
const sent = prompt => [...prompt.matchAll(/^=== PAGE (\S+) ===$/gm)].map(m => m[1]);
const planted = [{ rule: 'method', quote: 'our writer prompt' }];
const reply = (slugs, say) => JSON.stringify({ pages: slugs.map(slug => say[slug] === undefined ? { slug, breaks: slug === 'sample-a' ? planted : [] } : say[slug]).filter(Boolean) });
// A fake model: catches the planted bad page unless told otherwise; `say` overrides any page's row.
const model = (name, say = {}, seen = []) => async ({ prompt }) => {
  seen.push(sent(prompt));
  return { ok: true, lane: 'openrouter_free', model: name, text: reply(sent(prompt), say) };
};
const one = (say, seen) => model('a/one:free', say, seen);
const two = (say, seen) => model('b/two:free', say, seen);
const flags = (slug, rule, quote) => ({ [slug]: { slug, breaks: [{ rule, quote }] } });
// The second reading is the one handed a plan; the first reads the plan itself.
const then = (first, second) => args => args.plan ? second(args) : first(args);

// Every page is read once, between the two planted pages, and a clean reading asks for no second one.
const seen = [];
const clean = await judge(pages, () => assert.fail('the word list must not run over a trusted reading'), { read: one({}, seen), plan });
assert.equal(clean.by, 'model (a/one:free)');
assert.deepEqual(clean.findings, []);
assert.equal(seen.length, 2);
assert.deepEqual(seen.flat().filter(s => s.startsWith('page-')), pages.map(p => p.slug), 'every page is sent once');
assert.ok(seen.every(g => g[0] === 'sample-a' && g.at(-1) === 'sample-b'), 'every call carries both planted pages');

// A confirmed flag fails. The second model reads only the flagged page, on a plan without the first model.
const said = flags('page-6', 'claim', 'Plain answer number 6.');
const again = [];
let handed;
const confirmed = await judge(pages, () => assert.fail('a second reading was had'), { plan, read: then(one(said), args => { handed = args.plan; return two(said, again)(args); }) });
assert.deepEqual(confirmed.findings, ['page-6: claim: "Plain answer number 6."']);
assert.deepEqual(confirmed.unconfirmed, []);
assert.equal(confirmed.by, 'model (a/one:free, b/two:free)');
assert.deepEqual(again, [['sample-a', 'page-6', 'sample-b']]);
assert.deepEqual(handed.models.openrouter_free, ['b/two:free']);
// Agreeing on the rule, or on the words, is enough.
for (const [rule, quote] of [['claim', 'Question 6'], ['method', 'number 6']]) {
  const v = await judge(pages, wordList, { plan, read: then(one(said), two(flags('page-6', rule, quote))) });
  assert.deepEqual(v.findings, ['page-6: claim: "Plain answer number 6."'], `${rule} ${quote}`);
}
const other = await judge(pages, wordList, { plan, read: then(one(said), two(flags('page-6', 'host', 'Question 6'))) });
assert.deepEqual(other.findings, [], 'a different rule on different words confirms nothing');
assert.equal(other.unconfirmed.length, 1);

// The false flag that turned main red (26 Dec 2026): customer how-to read as the method. It warns.
const move = 'First, take stock of everything your Squarespace site does today. Second, add the domain to Cloudflare.';
const howTo = [{ slug: 'move-your-domain', text: `[section "The move"] ${move}` }];
const falseFlag = await judge(howTo, () => [], { plan, read: then(one(flags('move-your-domain', 'method', move)), two()) });
assert.deepEqual(falseFlag.findings, []);
assert.deepEqual(falseFlag.unconfirmed, [`move-your-domain: method: ${JSON.stringify(move)} (flagged by a/one:free, not confirmed by b/two:free)`]);

// No second model to trust: the flag is a warning and the word list judges that page, no other.
const alone = async (second, why, over = {}) => {
  const v = await judge(pages, wordList, { plan, read: then(one(said), second), ...over });
  assert.deepEqual(v.findings, ['page-6: from the word list'], String(why));
  assert.equal(v.by, 'model (a/one:free) and, for page-6, the word list');
  assert.equal(v.unconfirmed.length, 1);
  assert.match(v.unconfirmed[0], why);
  assert.match(v.unconfirmed[0], /flagged by a\/one:free only: .*the word list judged the page/);
};
await alone(async () => ({ ok: false, stop: 'NO_FREE_MODEL' }), /NO_FREE_MODEL/);
await alone(model('a/one', said), /no model other than a\/one:free answered/);
await alone(two({ 'sample-a': { slug: 'sample-a', breaks: [] } }), /missed the planted method page/);
await alone(two(), /the model plan could not be read: offline/, { plan: async () => { throw new Error('offline'); } });
const nameless = await judge(pages, wordList, { plan, read: async args => ({ ...await one(said)(args), model: undefined }) });
assert.deepEqual(nameless.findings, ['page-6: from the word list']);
assert.match(nameless.unconfirmed[0], /did not name its model/);

// No trusted first reading: the word list judges every page.
const fellBack = async (read, why) => {
  const v = await judge(pages, wordList, { read, plan });
  assert.match(v.by, /^word list, because there was no model reading/, `expected a fallback: ${why}`);
  assert.match(v.by, why);
  assert.deepEqual(v.findings, wordList());
};
await fellBack(async () => ({ ok: false, stop: 'FREE_MODEL_KEY_MISSING' }), /FREE_MODEL_KEY_MISSING/);
await fellBack(async () => { throw new Error('socket hang up'); }, /socket hang up/);
await fellBack(async () => ({ ok: true, lane: 'fake', text: 'All pages look fine.' }), /not JSON/);
await fellBack(one({ 'sample-a': { slug: 'sample-a', breaks: [] } }), /missed the planted method/);
await fellBack(one({ 'sample-a': { slug: 'sample-a', breaks: [{ rule: 'claim', quote: 'our writer prompt' }] } }), /missed the planted method/);
await fellBack(one(flags('sample-b', 'method', 'change the nameservers')), /flagged the planted clean/);
await fellBack(one({ 'page-3': null }), /skipped page-3/);
await fellBack(one(flags('page-2', 'method', 'words that are not there')), /quoted words page-2 does not have/);
// One bad batch spoils the reading, so no page goes unjudged.
let calls = 0;
await fellBack(async args => ++calls === 2 ? { ok: false, stop: 'NO_FREE_MODEL' } : one()(args), /NO_FREE_MODEL/);
const paid = async () => { throw Object.assign(new Error('paid'), { code: 'PAID_COST_REPORTED' }); };
await assert.rejects(judge(pages, wordList, { read: paid, plan }), /paid/);
await assert.rejects(judge(pages, wordList, { plan, read: then(one(said), paid) }), /paid/);

// The plan for a second reading keeps every other model, and drops a lane the flagging model was alone on.
assert.deepEqual(without(fakePlan, 'a/one').models.openrouter_free, ['b/two:free']);
const both = { ...fakePlan, kinds: { 3: { name: 'reading', order: [{ lane: 'gemini_free' }, { lane: 'openrouter_free' }, { lane: 'workers_ai_cf2' }] } } };
const lanesLeft = name => without(both, name).kinds['3'].order.map(s => s.lane);
assert.deepEqual(lanesLeft('g/flash'), ['openrouter_free', 'workers_ai_cf2']);
assert.deepEqual(lanesLeft('@cf/x'), ['gemini_free', 'openrouter_free']);
assert.deepEqual(lanesLeft('a/one:free'), ['gemini_free', 'openrouter_free', 'workers_ai_cf2']);
assert.deepEqual(planErrors(without({ ...both, lanes: { ...both.lanes, workers_ai_cf2: {} } }, 'g/flash')), []);

// The real reader, over a recorded OpenRouter: the second request goes to a different model.
resetFreeReader();
const asked = [];
const fetchImpl = async (url, options) => {
  const body = JSON.parse(options.body);
  const slugs = sent(body.messages.at(-1).content);
  asked.push({ model: body.model, slugs });
  const say = slugs.includes('page-6') && body.model === 'a/one:free' ? said : {};
  const payload = { model: body.model, choices: [{ message: { content: reply(slugs, say) } }], usage: { cost: 0 } };
  return { ok: true, status: 200, headers: { get: () => 'application/json' }, text: async () => JSON.stringify(payload) };
};
const real = await judge(pages, () => [], {
  plan, env: { OPENROUTER_API_KEY: 'x' },
  read: o => freeRead({ ...o, fetchImpl, plan: o.plan ?? fakePlan, log: () => {} })
});
assert.equal(real.by, 'model (a/one:free, b/two:free)');
assert.deepEqual(real.findings, []);
assert.equal(real.unconfirmed.length, 1);
assert.deepEqual(asked.map(a => a.model), ['a/one:free', 'a/one:free', 'b/two:free']);
assert.deepEqual(asked.at(-1).slugs, ['sample-a', 'page-6', 'sample-b']);

console.log('public-method-read-test: ok');
