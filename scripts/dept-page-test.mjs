// The department heads page (/for-department-heads): the one invoice request email, the copy buttons, where the
// home page puts "Inside a company?", and the links in. Reads the built public/ folder: run after the build.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {INVOICE_URL} from '../assets/buying-for.js';

const page = name => readFileSync(new URL(`../public/${name}`, import.meta.url), 'utf8');
const unescape = s => s.replace(/&amp;/g, '&');
const PAGE_LINK = 'href="/for-department-heads';

// 1. One invoice email everywhere: same address, subject and lines, on every page and in the intake.
const LINES = [
  'Company name and billing address:',
  'Who the invoice goes to (name and email):',
  'PO number, if you have one:',
  'Who will answer the questions about the department:',
  'When you need it:',
];
const url = new URL(INVOICE_URL);
assert.equal(url.pathname, 'hello@wekeepyouspry.com');
assert.equal(url.searchParams.get('subject'), 'Invoice request: SPRY AI Blueprint');
assert.deepEqual(url.searchParams.get('body').trim().split('\r\n'), LINES, 'the pre-filled email asks for these lines');
const seen = new Map();
for (const name of readdirSync(new URL('../public/', import.meta.url)).filter(n => n.endsWith('.html'))) {
  for (const [, href] of page(name).matchAll(/href="(mailto:[^"]*subject=Invoice[^"]*)"/g)) {
    assert.equal(unescape(href), INVOICE_URL, `${name}: the invoice email is the same one the intake opens`);
    seen.set(name, (seen.get(name) || 0) + 1);
  }
}
assert.ok(seen.get('for-department-heads.html') >= 1, 'the department heads page has the invoice email');
assert.equal(seen.get('blueprint.html'), 2, 'both company purchase spots on the Blueprint page open it');
const dept = page('for-department-heads.html');
const copyable = dept.match(/id="invoice-lines">([\s\S]*?)<\/div>/)?.[1] || '';
assert.deepEqual(copyable.split('\n').filter(Boolean),
  ['To: hello@wekeepyouspry.com', 'Subject: Invoice request: SPRY AI Blueprint', ...LINES],
  'the lines to copy match the pre-filled email');

// 2. The invoice offer never sends a buyer to sign-in.
assert.doesNotMatch(dept, /href="\/client|Welcome back/i, 'the department heads page never links to the sign-in page');

// 3. Home still leads with owners: method and role cards first, then Inside a company?, then the private tiers.
const home = page('index.html');
const at = id => { const i = home.indexOf(`id="${id}"`); assert.ok(i > -1, `home has #${id}`); return i; };
assert.ok(at('approach') < at('audiences') && at('audiences') < at('trust-company') && at('trust-company') < at('private'),
  'home order: method, role cards, Inside a company?, private tiers');
assert.match(home.slice(at('trust-company'), at('private')), /href="\/for-department-heads">See how it works for department heads</,
  'the Inside a company? button opens the new page');

// 4. Links in: every guide a department head lands on, the role cards, the IT page, pricing, FAQ and the footer.
for (const name of ['how-to-write-an-ai-business-case-for-cfo', 'ai-for-customer-support-leaders',
  'ai-transformation-roadmap-for-a-department', 'ai-for-transformation-leaders', 'ai-for-operations-directors',
  'ai-for-finance-directors', 'ai-for-it-leaders', 'ai-for-hr-people-operations']) {
  assert.match(page(`${name}.html`), /<p class="lp-dept-link"><a href="\/for-department-heads">/, `${name}: links to the page`);
}
for (const name of ['solutions.html', 'experiences.html']) {
  assert.equal(page(name).split('AI plan and slides for department heads →').length - 1, 5, `${name}: the five company role cards link`);
}
for (const name of ['for-your-it-and-security-team.html', 'faq.html', 'pricing.html', 'index.html']) {
  const body = page(name).split('class="foot-links"')[0];
  assert.ok(body.includes(PAGE_LINK), `${name}: links to the page above the footer`);
}
assert.ok(page('about.html').includes(PAGE_LINK), 'the footer links to the page');
for (const file of ['sitemap.xml', 'llms.txt']) assert.ok(page(file).includes('/for-department-heads'), `${file} lists the page`);
assert.match(dept, /clarity/i, 'the page carries Clarity');

// The sample slide ships with the page, opens full size and is labelled as from a fictional company.
const slide = dept.match(/<figure class="dept-slide"><a href="([^"]+)"><img src="([^"]+)"/);
assert.ok(slide, 'the sample slide is on the page');
assert.equal(slide[1], slide[2], 'tapping the slide opens the same picture');
assert.ok(statSync(new URL(`../public${slide[2]}`, import.meta.url), {throwIfNoEntry: false})?.size > 0, 'the slide picture ships');
assert.match(dept, /Brightwell Home Goods is a fictional company\./, 'the slide is labelled fictional');

// 5. A copy button says "Copied" only when something was copied.
async function press({clipboard, command}) {
  const status = {textContent: ''};
  let selected = null, click;
  const button = {dataset: {copy: 'note'}, addEventListener: (_, fn) => { click = fn; }};
  globalThis.document = {
    querySelectorAll: () => [button],
    getElementById: () => ({textContent: 'the note'}),
    querySelector: () => status,
    createRange: () => ({selectNodeContents: node => { selected = node.textContent; }}),
    execCommand: () => command,
  };
  globalThis.getSelection = () => ({removeAllRanges() {}, addRange() {}});
  let written = null;
  Object.defineProperty(globalThis, 'navigator', {configurable: true, value: {clipboard: {
    writeText: async text => { if (!clipboard) throw new Error('refused'); written = text; },
  }}});
  await import(`../assets/copy-text.js?case=${clipboard}-${command}`);
  await click();
  return {said: status.textContent, written, selected};
}
assert.deepEqual(await press({clipboard: true, command: false}), {said: 'Copied', written: 'the note', selected: null});
assert.deepEqual(await press({clipboard: false, command: true}), {said: 'Copied', written: null, selected: 'the note'});
const failed = await press({clipboard: false, command: false});
assert.doesNotMatch(failed.said, /copied/i, 'both copy routes refused: never says Copied');
assert.match(failed.said, /Could not copy/);
assert.equal(failed.selected, 'the note', 'the text is left selected to copy by hand');

console.log(`dept page: ok (invoice email on ${seen.size} built pages)`);
