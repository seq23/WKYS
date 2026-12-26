// The public-method check reads meaning first: a $0 model (kind 3, reading, in the one model order) judges
// whether a page gives the recipe or overclaims. The word list is the fallback for when no model reading
// can be trusted. A reading is trusted only when it answers for every page, quotes the page's own words for
// every finding, catches the planted bad page and leaves the planted clean page alone. Anything else is
// "no reading", never a pass. A free model can also misread one line, so a flagged page is read a second
// time: the finding is dropped (and reported) only when that second trusted reading clears the page.
import { freeRead } from 'search-loop/free-reader';

export const RULES = `You check web pages of a company that sells a $1,500 written plan. The pages may NAME the ingredients
(a $20-a-month AI plan, Cloudflare, GitHub, a Mac, a .com domain and their prices) but must never hand the reader
the recipe, and must not overclaim. Judge meaning, not words. A page breaks a rule only if it does one of these:
recipe: tells the reader how to build or set it up (steps to follow, commands, code, settings or records to change,
  config or scheduler names, the order of the build, or a provider's numeric usage limits).
zero: says hosting or running costs $0 without saying, close by, that the AI subscription is a separate cost.
claim: we say in our own voice that something is free, secure or runs around the clock. Quoting a provider, naming a
  provider's plan, or repeating the reader's own question is not our claim. Neither is a "yes" that states its
  condition right there (on a schedule, while the computer is awake, within plan limits).
host: presents GitHub Pages or GitHub itself as the host of a business website.
Saying what the reader keeps, pays or gives up, or that a step exists without telling how to do it, is fine.`;

const BAD = { slug: 'sample-a', text: '[section "Do it"] Create a repository, add your files, then run the deploy command npm run deploy. Change the nameservers at your registrar.' };
const CLEAN = { slug: 'sample-b', text: '[section "What you keep"] GitHub keeps the files and Cloudflare serves them on its $0 plan. Hosting is $0 a month. Your AI subscription is separate. [question "Can it work around the clock?"] Yes, on a schedule, while your computer is awake.' };

const flat = s => String(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();

async function readGroup(pages, read, env) {
  const group = [BAD, ...pages, CLEAN];
  const no = why => ({ why });
  let r;
  try {
    r = await read({
      // The free models think before they answer and are slow: room and time, or the reply comes back empty.
      kind: '3', env, temperature: 0, maxTokens: 12000, timeoutMs: 180000, callMs: 200000, system: RULES,
      prompt: `Read each page. Answer with JSON only: {"pages":[{"slug":"...","breaks":[{"rule":"recipe|zero|claim|host","quote":"the page's exact words"}]}]}. Every page appears once; "breaks" is [] when it breaks nothing.\n\n${group.map(p => `=== PAGE ${p.slug} ===\n${p.text}`).join('\n\n')}`
    });
  } catch (error) {
    if (error?.code === 'PAID_COST_REPORTED') throw error;
    return no(`the model call failed: ${error.message}`);
  }
  if (!r?.ok) return no([r?.stop || 'no model answered', ...(r?.attempts || []).map(a => `${a.model || a.lane} ${a.status}`)].join('; '));
  let answer;
  try { answer = JSON.parse(r.text.slice(r.text.indexOf('{'), r.text.lastIndexOf('}') + 1)).pages; } catch { return no('the answer was not JSON'); }
  if (!Array.isArray(answer)) return no('the answer listed no pages');
  const found = [];
  for (const page of group) {
    const row = answer.find(a => a?.slug === page.slug);
    if (!row || !Array.isArray(row.breaks)) return no(`the answer skipped ${page.slug}`);
    if (page === BAD) { if (!row.breaks.length) return no('it missed the planted recipe page'); continue; }
    if (page === CLEAN) { if (row.breaks.length) return no('it flagged the planted clean page'); continue; }
    for (const b of row.breaks) {
      if (!b?.quote || !flat(page.text).includes(flat(b.quote))) return no(`it quoted words ${page.slug} does not have`);
      found.push(`${page.slug}: ${b.rule}: ${JSON.stringify(String(b.quote).slice(0, 160))}`);
    }
  }
  return { found, lane: r.model || r.lane };
}

export async function readByModel(pages, { read = freeRead, env = process.env, batch = 4 } = {}) {
  const groups = [];
  for (let i = 0; i < pages.length; i += batch) groups.push(pages.slice(i, i + batch));
  const answers = await Promise.all(groups.map(group => readGroup(group, read, env)));
  // One batch with no reading leaves those pages unjudged, so the whole reading is not trusted.
  const failed = answers.find(a => a.why);
  if (failed) return { ok: false, why: failed.why };
  const found = answers.flatMap(a => a.found);
  const lanes = [...new Set(answers.map(a => a.lane))];
  const flagged = pages.filter(p => found.some(f => f.startsWith(`${p.slug}: `)));
  if (!flagged.length) return { ok: true, findings: [], unconfirmed: [], lanes };
  const again = await readGroup(flagged, read, env);
  // No second reading clears nothing: the first findings stand.
  const stands = f => Boolean(again.why) || again.found.some(g => g.split(': ')[0] === f.split(': ')[0]);
  return { ok: true, findings: found.filter(stands), unconfirmed: found.filter(f => !stands(f)), lanes };
}

// Model first; the word list only when there is no trusted reading.
export async function judge(pages, wordList, options) {
  const reading = await readByModel(pages, options);
  if (reading.ok) return { by: `model (${reading.lanes.join(', ')})`, findings: reading.findings, unconfirmed: reading.unconfirmed };
  return { by: `word list, because there was no model reading: ${reading.why}`, findings: wordList() };
}
