// The public-method check reads meaning first: a $0 model (kind 3, reading, in the one model order) judges
// whether a page reveals how WKYS makes a Blueprint, or overclaims. A reading is trusted only when it
// answers for every page, quotes the page's own words for every finding, catches the planted bad page and
// leaves the planted clean page alone. A free model can also misread one line, so one model's flag never
// fails the check: a second, different model has to confirm it, otherwise it is a warning. The word list
// is the fallback for every page no trusted model reading could judge: all of them when there is no first
// reading, the flagged ones when there is no second model.
import { freeRead, loadPlan } from 'search-loop/free-reader';

export const RULES = `You check web pages of a company that sells a $1,500 written plan for a customer's own business, called a
Blueprint. How the company itself makes a Blueprint is private: the pages must not reveal it, and must not overclaim.
Judge meaning, not words. A page breaks a rule only if it does one of these:
method: reveals how the company itself makes a Blueprint: its own internal process, the AI models it uses to write or
  check one, its prompts, or its research steps.
zero: says hosting or running costs $0 without saying, close by, that the AI subscription is a separate cost.
claim: we say in our own voice that something is free, secure or runs around the clock. Quoting a provider, naming a
  provider's plan, or repeating the reader's own question is not our claim. Neither is a "yes" that states its
  condition right there (on a schedule, while the computer is awake, within plan limits).
host: presents GitHub Pages or GitHub itself as the host of a business website. GitHub only keeping the files while
  another company (such as Cloudflare) serves the site to visitors is not this.
How-to steps a reader can follow for their own website or business (moving a domain, setting up a payment account,
exporting their content, what to do first and last) are customer help, never a break, however detailed they are.
Naming the tools and prices a Blueprint covers, saying what a buyer receives, or saying that the team reviews each
Blueprint is fine too.`;

const BAD = { slug: 'sample-a', text: '[section "How we make it"] We make your Blueprint by pasting your intake answers into our writer prompt, running it on one AI model, having a second model check its research and prices, and then editing the draft to our section template.' };
const CLEAN = { slug: 'sample-b', text: '[section "Move your domain"] First, take stock of what the old site uses. Second, add the domain to Cloudflare. Third, change the nameservers at your registrar. [section "What you keep"] GitHub keeps the files and Cloudflare serves them on its $0 plan. Hosting is $0 a month. Your AI subscription is separate. [question "Can it work around the clock?"] Yes, on a schedule, while your computer is awake.' };

const flat = s => String(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
const bare = id => String(id || '').replace(/:free$/, '');
const line = f => `${f.slug}: ${f.rule}: ${JSON.stringify(f.quote.slice(0, 160))}`;

async function readGroup(pages, read, env, plan) {
  const group = [BAD, ...pages, CLEAN];
  const no = why => ({ why });
  let r;
  try {
    r = await read({
      // The free models think before they answer and are slow: room and time, or the reply comes back empty.
      kind: '3', env, plan, temperature: 0, maxTokens: 12000, timeoutMs: 180000, callMs: 200000, system: RULES,
      prompt: `Read each page. Answer with JSON only: {"pages":[{"slug":"...","breaks":[{"rule":"method|zero|claim|host","quote":"the page's exact words"}]}]}. Every page appears once; "breaks" is [] when it breaks nothing.\n\n${group.map(p => `=== PAGE ${p.slug} ===\n${p.text}`).join('\n\n')}`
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
    if (page === BAD) { if (!row.breaks.some(b => b?.rule === 'method')) return no('it missed the planted method page'); continue; }
    if (page === CLEAN) { if (row.breaks.length) return no('it flagged the planted clean page'); continue; }
    for (const b of row.breaks) {
      if (!b?.quote || !flat(page.text).includes(flat(b.quote))) return no(`it quoted words ${page.slug} does not have`);
      found.push({ slug: page.slug, rule: String(b.rule), quote: String(b.quote) });
    }
  }
  return { found, model: r.model, lane: r.model || r.lane };
}

// The plan a second reading walks: the same reading order without the model that flagged the page. A list
// that model was alone on stays as it is (the plan must stay readable) and its lane leaves the order.
export function without(plan, model) {
  const models = { ...plan.models };
  const gone = new Set();
  for (const lane of ['gemini_free', 'openrouter_free']) {
    const left = plan.models[lane].filter(id => bare(id) !== bare(model));
    if (left.length) models[lane] = left; else gone.add(lane);
  }
  if (bare(plan.models.workers_ai) === bare(model)) gone.add('workers_ai_cf2').add('workers_ai_main');
  return { ...plan, models, kinds: { ...plan.kinds, 3: { ...plan.kinds['3'], order: plan.kinds['3'].order.filter(s => !gone.has(s.lane)) } } };
}

async function secondReading(pages, first, read, env, loadModels) {
  if (!first.model) return { why: 'the first reading did not name its model' };
  let plan;
  try { plan = without(await loadModels(), first.model); } catch (error) { return { why: `the model plan could not be read: ${error.message}` }; }
  const again = await readGroup(pages, read, env, plan);
  if (!again.why && (!again.model || bare(again.model) === bare(first.model))) return { why: `no model other than ${first.model} answered` };
  return again;
}

// The same page, and either the same rule or the same words.
const confirms = (again, f) => again.found.some(g => g.slug === f.slug
  && (g.rule === f.rule || flat(g.quote).includes(flat(f.quote)) || flat(f.quote).includes(flat(g.quote))));

export async function readByModel(pages, { read = freeRead, env = process.env, batch = 4, plan = loadPlan } = {}) {
  const groups = [];
  for (let i = 0; i < pages.length; i += batch) groups.push(pages.slice(i, i + batch));
  const answers = await Promise.all(groups.map(group => readGroup(group, read, env)));
  // One batch with no reading leaves those pages unjudged, so the whole reading is not trusted.
  const failed = answers.find(a => a.why);
  if (failed) return { ok: false, why: failed.why };
  const lanes = new Set(answers.map(a => a.lane));
  const findings = [], unconfirmed = [], unseconded = [];
  await Promise.all(groups.map(async (group, i) => {
    const first = answers[i];
    if (!first.found.length) return;
    const flagged = group.filter(p => first.found.some(f => f.slug === p.slug));
    const again = await secondReading(flagged, first, read, env, plan);
    if (again.why) {
      unseconded.push(...flagged.map(p => p.slug));
      unconfirmed.push(...first.found.map(f => `${line(f)} (flagged by ${first.lane} only: ${again.why}; the word list judged the page)`));
      return;
    }
    lanes.add(again.lane);
    for (const f of first.found) {
      if (confirms(again, f)) findings.push(line(f));
      else unconfirmed.push(`${line(f)} (flagged by ${first.lane}, not confirmed by ${again.lane})`);
    }
  }));
  return { ok: true, findings, unconfirmed, unseconded, lanes: [...lanes] };
}

// Model first; the word list only for what no trusted model reading could judge.
export async function judge(pages, wordList, options) {
  const reading = await readByModel(pages, options);
  if (!reading.ok) return { by: `word list, because there was no model reading: ${reading.why}`, findings: wordList() };
  const { findings, unconfirmed, unseconded, lanes } = reading;
  const words = unseconded.length ? wordList().filter(f => unseconded.some(slug => f.startsWith(`${slug}: `))) : [];
  const also = unseconded.length ? ` and, for ${unseconded.join(', ')}, the word list` : '';
  return { by: `model (${lanes.join(', ')})${also}`, findings: [...findings, ...words], unconfirmed };
}
