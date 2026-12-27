// The agency-vs-Blueprint grid (her yes, 27 Dec 2026) is one set of rows shown in three places: the
// landing page, the home page and the marketing email. Proves on a real build that no row differs
// between them, that the team row shows on both pages (and leaves both when its switch is off; the
// email's six rows never include it), that its two questions are the ones the kit writes, that the Blueprint price comes from the price list, and that both pages have their way to buy.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { OFFERS } from '../site/data.mjs';
import { GRID_SLUG, gridRows } from '../site/comparison-grid.mjs';
import { comparisonEmail } from '../server/comparison-email.mjs';
import { teamMessageText } from '../server/team-message.mjs';
import zeroQuestions from '../site/pages/zero-questions.mjs';

const SWITCH = 'WKYS_FLAG_TEAM_INTERVIEW_KIT';
const TEAM = 'Your team’s input';
const TEN = ['opportunities', 'first', 'handed', 'build', 'prompts', 'tools', 'growth', 'team', 'time', 'price'];
const NINE = TEN.filter(id => id !== 'team');
const EMAIL_SIX = ['AI opportunities', 'What to set up first', 'How it gets built', 'Prompts and templates', 'Your time', 'Price'];

const build = team => execFileSync(process.execPath, ['scripts/build.mjs'], { env: { ...process.env, [SWITCH]: team }, stdio: 'pipe' });
const read = f => readFileSync(`public/${f}`, 'utf8');
const plain = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const pageRows = html => [...html.matchAll(/<tr[^>]*data-row="([^"]+)"[^>]*>([\s\S]*?)<\/tr>/g)].map(([, id, cells]) => {
  const [label, agency, blueprint] = [...cells.matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/g)].map(m => plain(m[2]));
  return { id, label, agency, blueprint };
});
const mailRows = text => [...text.matchAll(/^(.+):\n- Typical agency assessment: (.+)\n- SPRY AI Blueprint: (.+)$/gm)].map(([, label, agency, blueprint]) => ({ label, agency, blueprint }));
const price = OFFERS.find(o => o.id === 'assessment').display;

function check(team, ids) {
  build(team);
  process.env[SWITCH] = team;
  const landing = read(`${GRID_SLUG}.html`), home = read('index.html'), mail = comparisonEmail();
  const rows = pageRows(landing);
  assert.deepEqual(rows.map(r => r.id), ids, `switch "${team}": the landing page rows, in order`);
  assert.deepEqual(pageRows(home), rows, `switch "${team}": the home page shows the landing page's rows word for word`);
  assert.deepEqual(rows.map(r => r.label), gridRows().map(r => r.label), 'the pages show the shared rows');
  for (const r of rows) assert.ok(r.label && r.agency && r.blueprint, `row ${r.id} has all three cells`);
  assert.equal(rows.at(-1).blueprint, `${price}, once`, 'the Blueprint price is the price list price');
  const sent = mailRows(mail.text);
  assert.deepEqual(sent.map(r => r.label), EMAIL_SIX, 'the email has its six rows');
  // The email is a grid too: a three-column table with the same cells, price last.
  const ids6 = rows.filter(r => EMAIL_SIX.includes(r.label));
  assert.deepEqual(pageRows(mail.html), ids6, 'the email HTML is a table of the six rows, in the pages’ order');
  assert.equal((mail.html.match(/<th scope="col"/g) || []).length, 3, 'email: three column headers');
  assert.equal((mail.html.match(/<td[^>]*bgcolor="#14251e"/g) || []).length, EMAIL_SIX.length, 'email: the Blueprint column is dark on every row');
  assert.ok(!mail.html.includes('<ul') && !mail.html.includes('#0f172a'), 'email: no bullet list and the site’s colours');
  for (const m of sent) {
    const r = rows.find(x => x.label === m.label);
    assert.deepEqual(m, { label: r.label, agency: r.agency, blueprint: r.blueprint }, `email row "${m.label}" matches the pages`);
    for (const cell of [m.label, m.agency, m.blueprint]) assert.ok(plain(mail.html).includes(cell), `email HTML carries "${cell}"`);
  }
  return { landing, home, mail };
}

try {
  const { landing, home, mail } = check('', TEN);
  for (const [name, t] of [['landing', landing], ['home', home]]) assert.ok(t.includes(TEAM), `as committed: the team row is on ${name}`);
  assert.ok(!(mail.html + mail.text).includes(TEAM), 'the email keeps its six rows, without the team row');
  // The grid says "two questions" and "suggested plan changes": hold it to the message the kit really writes.
  const questions = teamMessageText(['Quote follow-up'], 'owner', 'customer names').match(/^\d\. .+\?/gm) || [];
  assert.equal(questions.length, 2, 'the kit writes the two questions the grid promises');
  const team = pageRows(landing).find(r => r.id === 'team').blueprint;
  assert.ok(/two questions/i.test(team) && /suggested plan changes/i.test(team), 'team cell: the message and the suggested changes');
  assert.ok(!/interview|repl(y|ies) rate|\bwe\b|guarantee/i.test(team), 'team cell: no claim that we interview staff or that anyone answers');

  // The table keeps its headers, so a screen reader can name the column it is reading.
  for (const t of [landing, home]) {
    assert.equal((t.match(/<th scope="col"/g) || []).length >= 3, true, 'the grid has column headers');
    assert.equal((t.match(/<th scope="row"/g) || []).length >= NINE.length, true, 'each row has its header');
  }
  // Phone cards carry the short column names; the headers keep the full ones for screen readers.
  for (const t of [landing, home]) {
    assert.deepEqual([...new Set([...t.matchAll(/<td role="cell" data-label="([^"]+)"/g)].map(m => m[1]))], ['Agency', 'Blueprint'], 'phone cards: short labels');
    assert.ok(t.includes('<th scope="col" role="columnheader">Typical agency assessment</th>') && t.includes('<th scope="col" role="columnheader">SPRY AI Blueprint</th>'), 'full column names stay in the headers');
  }
  // Other priced pages say the price under the first button, not shop talk; the comparison page says its own note.
  const priced = read(`${zeroQuestions[0].slug}.html`);
  assert.ok(priced.includes('$1,500 once · No call needed') && !priced.includes('hero offer · No call needed'), 'priced pages: the line under the first button is for the buyer');

  // Buy button above and below the grid on the landing page; a button and the full-comparison link on the home page.
  const table = landing.indexOf('<table class="agency-grid"'), end = landing.indexOf('</table>', table);
  const buttonAt = position => landing.search(new RegExp(`data-blueprint-cta="${position}"><a [^>]*href="/blueprint#buy"`));
  assert.ok(buttonAt('top') > -1 && buttonAt('top') < table, 'landing: a buy button above the grid');
  assert.ok(buttonAt('grid') > end, 'landing: a buy button right below the grid');
  const section = home.match(/<section[^>]*id="agency-compare"[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.match(section, /data-blueprint-cta="grid-home"><a [^>]*href="\/blueprint#buy"/, 'home: a buy button in the section');
  assert.ok(section.includes(`href="/${GRID_SLUG}"`), 'home: link to the full comparison');
  assert.ok(home.indexOf('id="process"') > -1 && home.indexOf('id="agency-compare"') > home.indexOf('id="process"'), 'home: the grid comes after the Blueprint is explained');
  assert.ok(read('blueprint.html').includes(`href="/${GRID_SLUG}"`), '/blueprint links the comparison');
  assert.ok(read('sitemap.xml').includes(`/${GRID_SLUG}</loc>`) && read('llms.txt').includes(`/${GRID_SLUG})`), 'the landing page is in the search files');

  // The agency cells and price are the ones the sources support (independent review, 27 Dec 2026).
  const agencyCell = id => pageRows(landing).find(r => r.id === id).agency;
  assert.equal(agencyCell('first'), 'A roadmap, often with a readiness score');
  assert.equal(agencyCell('tools'), 'Advice on what to buy or build');
  assert.equal(agencyCell('price'), '$10,000–$35,000');
  for (const [name, t] of [['landing', landing], ['home', home], ['email', mail.html + mail.text]]) {
    assert.ok(t.includes('consultant-led, multi-week AI assessments'), `${name}: the price is described as consultant-led`);
    assert.ok(!t.includes('50,000'), `${name}: no strategy-work ceiling`);
  }
  assert.ok(!landing.includes('best-ai-consulting-services-for-mid-market'), 'landing: no strategy-pricing source');

  // The first screen: one button to the buy section and one note. No repeated price line, no other exits.
  const hero = landing.match(/<section class="lp-hero dark">[\s\S]*?<\/section>/)[0];
  assert.ok(hero.includes('<p>Answer online. No call needed. Our aim: 72 hours.</p>'), 'hero: the note under the button');
  assert.ok(!hero.includes('class="micro"') && !hero.includes('lp-more') && !hero.includes('/free-ai-tools'), 'hero: no second price line or exits');
  assert.equal((landing.match(/href="\/blueprint"[^>]*>Start the/g) || []).length, 0, 'landing: every buy button goes to the buy section');
  assert.ok(read('blueprint.html').includes('id="buy"'), 'the buy section the buttons point at exists');
  const under = landing.slice(landing.indexOf('data-blueprint-cta="grid"'));
  assert.ok(under.slice(0, 500).includes('<a href="/sample-blueprint">See a sample Blueprint</a>'), 'landing: a sample under the grid button');
  assert.ok(read('sample-blueprint.html').length > 0, 'the sample page exists');
  assert.ok(landing.includes('Buying for a portfolio company? Choose it at checkout and the company is billed.') && !landing.includes('run diligence on a company'), 'landing: a portfolio buyer is not sent away');
  assert.ok(landing.includes('eligible buyers receive the full $1,500 as a credit toward a separately approved $10,000 Transformation'), 'landing: the credit is said');
  const crumbs = [...landing.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])['@graph']).find(n => n['@type'] === 'BreadcrumbList');
  assert.equal(crumbs.itemListElement.at(-1).name, 'Agency AI Assessment vs AI Blueprint', 'breadcrumb names the page');

  // The email: one button to the landing page, and a way out in both versions.
  assert.equal((mail.html.match(/>See the full comparison<\/a>/g) || []).length, 1, 'email: one button');
  assert.ok(mail.html.includes(`href="https://wekeepyouspry.com/${GRID_SLUG}"`), 'email: the button goes to the landing page');
  for (const part of [mail.html, mail.text]) assert.ok(part.includes('marketing-preferences?unsubscribe=') && part.includes('Lombard St'), 'email: unsubscribe and postal address');

  // The price is never typed into a row: another price list changes the pages' rows and the email.
  const other = [{ id: 'assessment', display: '$9,999' }];
  assert.equal(gridRows(other).at(-1).blueprint, '$9,999, once', 'the price row reads the price list');
  assert.ok(comparisonEmail({ offers: other }).text.includes('$9,999, once'), 'the email reads the price list');
  assert.ok(!comparisonEmail({ offers: other }).text.includes(price), 'the email holds no typed price');

  // Switched off, the row leaves both pages. The email's six rows never include it.
  const off = check('off', NINE);
  for (const [name, t] of [['landing', off.landing], ['home', off.home]]) assert.ok(!t.includes(TEAM), `switch off: no team row on ${name}`);
} finally {
  delete process.env[SWITCH];
  build(''); // leave public/ as the committed build
}
console.log('comparison grid test passed: one set of rows on the landing page, home page and email; team row on the pages; price from the price list');
