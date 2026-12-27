// Public-method check for the $0 question pages: a page never reveals how WKYS makes a Blueprint and never
// overclaims ("$0" with no subscription line, "free"/"24/7"/"secure" as our claim, GitHub Pages named as a
// business host). How-to steps a customer can follow are help, not a break. A model reads the pages for
// meaning first (public-method-read.mjs). The word list below is the older, stricter fallback, used only
// where no model reading can be trusted: it also refuses setup steps, commands, config names and limit numbers, and knows only
// the plainest wording of a method reveal ("we ... prompt/model/pipeline/research steps").
import assert from 'node:assert/strict';
import PAGES from '../site/pages/zero-questions.mjs';
import { judge } from './public-method-read.mjs';

const strings = value => typeof value === 'string' ? [value] : Array.isArray(value) ? value.flatMap(strings) : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];
// Link targets are sources, not page words.
const words = text => text.replace(/\]\([^)]*\)/g, ']');

// A block is what a reader sees together: the search result, the top of the page, one section, one FAQ pair.
const blocks = page => [
  {at: 'search result', text: [page.title, page.description]},
  {at: 'top of page', text: [page.h1, page.answer]},
  {at: 'offer line', text: [page.blueprintLine]},
  ...(page.sections || []).map(s => ({at: `section "${s.h2}"`, text: strings(s), section: s})),
  ...(page.faq || []).map(f => ({at: `question "${strings(f)[0]}"`, text: strings(f), faq: true, ours: words(strings(f).slice(1).join(' '))}))
].map(b => ({...b, text: words(b.text.filter(Boolean).join(' \n '))}));

const RECIPE = [
  // The one thing that is private, kept here too so a run with no model reading still refuses it.
  ['how we make a Blueprint', /\b(we|our)\b[^.?!\n]*\b(prompts?|pipeline|research steps?|(first|second|another|AI) models?)\b/i],
  ['a command', /`|```|\b(npm|npx|yarn|pnpm|sudo|brew|pip|curl|ssh|wrangler)\b|\bgit (clone|push|commit|init|pull)\b|(^|\s)--[a-z]{2,}/i],
  ['a scheduler or config name', /\b(cron|crontab|launchd|launchctl|systemd|task scheduler|github actions|cron triggers)\b|[\w-]+\.(toml|ya?ml|plist|json|env)\b|(^|\s)\.env\b/i],
  ['a setting', /\b(go to|open) (the )?[\w ]{0,20}(settings|dashboard)\b|\bclick (on |the )|\bnameservers?\b|\b(CNAME|TXT|MX|AAAA?) records?\b|\bbuild (command|output directory)\b/],
  ['a numbered setup step', /\bstep \d\b|(^|\n)\s*\d\.\s+[A-Z]/i],
  ['a limit number', /(?<![$\d,.])\b\d[\d,.]*\s*(k |thousand |million )?(requests?|builds?|[GMK]i?B|neurons|invocations|deployments|files|rows|minutes (a|per) month)\b/i]
];
const STEP_VERB = /^(install|run|click|configure|deploy|clone|paste|type|enable|push|commit|select|sign up|log in|go to|open|create|add|set)\b/i;
const HOST_CLAIM = /\b(on|with|to|use) GitHub Pages\b|\bGitHub Pages (hosts?|serves?)\b|\bhosted (on|by) GitHub\b|\bGitHub (hosts|serves) (your|the|a) /i;
const NOT_A_CLAIM = /\?\s*$|\b(not|no|never|isn't|is not|does not|do not|forbids?|instead)\b/i;

export function findings(page) {
  const out = [];
  const say = (at, what, text) => out.push(`${page.slug}: ${at}: ${what}: ${JSON.stringify(text.slice(0, 90))}`);
  let planLabels = 0;
  for (const b of blocks(page)) {
    for (const [what, rx] of RECIPE) { const m = b.text.match(rx); if (m) say(b.at, what, b.text.slice(Math.max(0, m.index - 30))); }
    const steps = (b.section?.list?.items || []).filter(item => STEP_VERB.test(strings(item).join(' ').trim()));
    if (steps.length >= 2) say(b.at, 'a list of setup steps', strings(steps[0]).join(' '));
    if (/\$0\b/.test(b.text) && !/subscription/i.test(b.text)) say(b.at, '"$0" with no subscription line in the same block', b.text);
    if (/24\/7|\bsecure(ly)?\b/i.test((b.faq ? b.ours : b.text).replace(/“[^”]*”/g, ''))) say(b.at, '"24/7" or "secure" as our claim', b.text);
    // "free" only as a provider's own plan label, once a page, or inside the searcher's own question.
    // A quoted rule of a provider is their words, not our claim.
    for (const sentence of b.text.replace(/“[^”]*”/g, '“”').split(/(?<=[.!?])\s+|\n/)) {
      if (/\bfree\b/i.test(sentence) && !(b.faq && /\?\s*$/.test(sentence))) {
        const label = /\bFree (plan|tier)\b/.test(sentence) && !/\bfree\b/.test(sentence);
        if (!label || ++planLabels > 1) say(b.at, '"free" as our claim', sentence);
      }
      if (HOST_CLAIM.test(sentence) && !NOT_A_CLAIM.test(sentence)) say(b.at, 'GitHub named as the host of a business site', sentence);
    }
  }
  if (/\bfree\b/i.test(`${page.title} ${page.h1}`)) say('title or H1', '"free" in the title or H1', `${page.title} ${page.h1}`);
  return out;
}

// The check must be able to fail: one bad page per rule, and a clean page that passes.
const clean = {slug: 'fixture', title: 'Host a site', description: 'Your site on your accounts.', h1: 'Host a site', answer: 'It costs $0 a month. Your AI subscription is separate.', blueprintLine: 'The Blueprint plans it.',
  sections: [{h2: 'What you keep', p: ['GitHub keeps the files and Cloudflare serves them.'], list: {items: ['Export your content before you cancel.', 'Move your email records with the domain.']}}], faq: [{q: 'Is it free?', a: 'You pay for the domain.'}]};
const bad = extra => ({...clean, sections: [{h2: 'Bad', ...extra}]});
assert.deepEqual(findings(clean), [], 'the clean fixture passes');
for (const [name, page, expect] of [
  ['how we make it', bad({p: ['We make your Blueprint by running our writer prompt on one AI model.']}), 'how we make a Blueprint'],
  ['setup steps', bad({list: {items: ['Create a repository.', 'Add your files.', 'Deploy the site.']}}), 'a list of setup steps'],
  ['a numbered step', bad({p: ['Step 1 is the account.']}), 'a numbered setup step'],
  ['a command', bad({p: ['Then npm install it.']}), 'a command'],
  ['a config name', bad({p: ['Put it in wrangler.toml for later.']}), 'a scheduler or config name'],
  ['a setting', bad({p: ['Change the nameservers at your registrar.']}), 'a setting'],
  ['a limit number', bad({p: ['You get 500 builds a month.']}), 'a limit number'],
  ['$0 alone', bad({p: ['Hosting is $0 a month.']}), 'no subscription line'],
  ['free as our claim', bad({p: ['Your site runs free.']}), '"free" as our claim'],
  ['secure as our claim', bad({p: ['A secure site of your own.']}), '"24/7" or "secure"'],
  ['GitHub as host', bad({p: ['Put your business site on GitHub Pages.']}), 'host of a business site'],
  ['a recipe in a FAQ answer', {...clean, faq: [{q: 'How?', a: 'Then npm install it.'}]}, 'a command'],
  ['secure in a FAQ answer', {...clean, faq: [{q: 'Is it mine?', a: 'A secure site of your own.'}]}, '"24/7" or "secure"']
]) assert.ok(findings(page).some(f => f.includes(expect)), `the check must fail on ${name}`);

assert.ok(PAGES.length >= 17, `expected the 17 $0 pages, read ${PAGES.length}`);
const texts = PAGES.map(p => ({slug: p.slug, text: blocks(p).map(b => `[${b.at}] ${b.text}`).join('\n')}));
const verdict = await judge(texts, () => PAGES.flatMap(findings));
for (const line of verdict.unconfirmed || []) console.warn(`::warning::public-method: flagged but not confirmed: ${line}`);
assert.equal(verdict.findings.length, 0, `public-method check failed, judged by ${verdict.by}:\n${verdict.findings.join('\n')}`);
console.log(`public-method: ${PAGES.length} pages read, 13 bad fixtures refused by the word list, judged by ${verdict.by}; no Blueprint-method reveal or overclaim`);
