// Every limit we put on an AI is listed in docs/AI-LIMITS.md with its reason.
// FAILS on a cap, ban or cut the ledger does not list, and on a new word-list that reads
// meaning with no model reading first. WARNS (never fails) on stale rows and pending ones.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appFiles, scanSource } from './ai-limits-scan.mjs';

export const patternId = (file, pattern) => createHash('sha256').update(`${file}|${pattern}`).digest('hex').slice(0, 16);

const cells = line => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
const bare = cell => cell.replace(/^`|`$/g, '');

export function parseLedger(text) {
  const out = { bans: [], skip: [], regexes: [], cuts: [], watched: new Set(), noWhy: new Set() };
  let why = false;
  let section = '';
  let holder = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) { section = line.slice(3).trim(); holder = null; continue; }
    if (section === 'Prompt caps and bans') {
      const head = /^### `([^`]+)` · (.+)$/.exec(line);
      if (head) { holder = { file: head[1], holder: head[2].trim() }; why = false; out.watched.add(holder.file); continue; }
      if (/^why: \S/.test(line)) why = true;
      if (holder && line.startsWith('- ') && !why) out.noWhy.add(`${holder.file} · ${holder.holder}`);
      if (holder && line.startsWith('- ')) out.bans.push({ ...holder, text: line.slice(2).replace(/ \[not sent to a model\]$/, '').trim() });
      continue;
    }
    if (!line.startsWith('| `')) continue;
    const row = cells(line);
    const file = bare(row[0]);
    if (section === 'Not a prompt') out.skip.push({ file, holder: row[1] });
    if (section === 'Word-list regexes') out.regexes.push({ file, holder: row[1], count: Number(row[2]), modelFirst: row[4], kind: row[5], verdict: row[6] });
    if (section === 'Code trims') out.cuts.push({ file, holder: row[1], size: row[2] });
  }
  return out;
}

const NUMBERS = /\b(?:\d+(?:[.,]\d+)*|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi;
const numbers = text => (text.match(NUMBERS) || []).map(n => n.toLowerCase()).sort().join();
const words = text => new Set(text.toLowerCase().match(/[a-z0-9']+/g) || []);
function likeness(a, b) {
  const x = words(a), y = words(b);
  const shared = [...x].filter(w => y.has(w)).length;
  return shared / (x.size + y.size - shared || 1);
}

export function checkLedger({ scans, ledger, baseline, readFile }) {
  const fails = [], warns = [];
  const listed = parseLedger(ledger);
  const skipped = (file, holder) => listed.skip.some(s => s.file === file && (s.holder === '*' || s.holder === holder));
  const inScope = scan => scan.prompt || listed.watched.has(scan.file);
  if (!scans.length || !scans.some(s => s.prompt && s.bans.length)) fails.push('The scan found no prompt with a cap or ban, so it checked nothing.');

  for (const where of listed.noWhy) fails.push(`NO REASON for ${where} in docs/AI-LIMITS.md -- add a "why: ... | decided: ... | verdict: ..." line.`);

  // Caps and bans in prompts.
  const rows = listed.bans.map(row => ({ ...row, used: false }));
  const loose = [];
  for (const scan of scans.filter(inScope)) {
    for (const ban of scan.bans) {
      if (skipped(scan.file, ban.holder)) continue;
      const same = rows.filter(r => r.file === scan.file && r.text === ban.text);
      const here = same.find(r => r.holder === ban.holder);
      if (here) { here.used = true; continue; }
      if (same.length) { same[0].used = true; warns.push(`moved: ${scan.file} ${same[0].holder} -> ${ban.holder}: ${ban.text.slice(0, 80)}`); continue; }
      loose.push({ file: scan.file, ...ban });
    }
  }
  for (const ban of loose) {
    const near = rows.find(r => !r.used && r.file === ban.file && numbers(r.text) === numbers(ban.text) && likeness(r.text, ban.text) >= 0.7);
    if (near) { near.used = true; warns.push(`reworded: ${ban.file} ${ban.holder}: ${ban.text.slice(0, 100)}`); }
    else fails.push(`UNLISTED cap or ban in ${ban.file} (${ban.holder}): "${ban.text}" -- add it to docs/AI-LIMITS.md with why, decided date and keep/loosen.`);
  }
  for (const row of rows.filter(r => !r.used)) warns.push(`stale ban row: ${row.file} ${row.holder}: ${row.text.slice(0, 80)}`);

  // Code that cuts AI text or lists.
  const cutSeen = new Set();
  for (const scan of scans.filter(inScope)) {
    for (const cut of scan.cuts) {
      if (skipped(scan.file, cut.holder)) continue;
      const found = listed.cuts.some(r => r.file === scan.file && r.holder === cut.holder && r.size === cut.size);
      cutSeen.add(`${scan.file}|${cut.holder}|${cut.size}`);
      if (!found) fails.push(`UNLISTED code trim in ${scan.file} (${cut.holder}): ${cut.size} -- add it under "Code trims" in docs/AI-LIMITS.md.`);
    }
  }
  for (const row of listed.cuts) if (!cutSeen.has(`${row.file}|${row.holder}|${row.size}`)) warns.push(`stale trim row: ${row.file} ${row.holder} ${row.size}`);

  // Word-list regular expressions, in every app file.
  const frozenMeaning = new Set(baseline.meaning), known = new Set([...baseline.meaning, ...baseline.other]);
  const held = new Set();
  for (const scan of scans) {
    const byHolder = new Map();
    for (const r of scan.regexes) byHolder.set(r.holder, [...(byHolder.get(r.holder) || []), r.pattern]);
    for (const [holder, patterns] of byHolder) {
      const row = listed.regexes.find(r => r.file === scan.file && r.holder === holder);
      held.add(`${scan.file}|${holder}`);
      const show = patterns.map(p => `/${p.slice(0, 60)}/`).join(' ');
      if (!row) { fails.push(`UNLISTED word-list regex in ${scan.file} (${holder}): ${show} -- a model reads meaning first; list it under "Word-list regexes".`); continue; }
      if (patterns.length > row.count) fails.push(`NEW word-list regex in ${scan.file} (${holder}): ${patterns.length} in code, ${row.count} listed: ${show}`);
      if (patterns.length < row.count) warns.push(`fewer regexes than listed: ${scan.file} ${holder} (${patterns.length} of ${row.count})`);
      if (!['meaning', 'structure', 'safety'].includes(row.kind)) { fails.push(`${scan.file} ${holder}: class must be meaning, structure or safety, not "${row.kind}".`); continue; }
      if (row.kind !== 'meaning') {
        if (patterns.some(p => !known.has(patternId(scan.file, p)))) warns.push(`changed pattern in a ${row.kind} row, check it still is one: ${scan.file} ${holder}`);
        continue;
      }
      const model = /^yes: `([^`]+)` (\S+)/.exec(row.modelFirst);
      if (model) {
        if (!(readFile(model[1]) || '').includes(model[2])) fails.push(`${scan.file} ${holder}: says a model reads first in ${model[1]} (${model[2]}), and that is not there.`);
        continue;
      }
      const added = patterns.filter(p => !frozenMeaning.has(patternId(scan.file, p)));
      if (added.length) fails.push(`NEW OR EDITED meaning regex with no model reading first: ${scan.file} (${holder}) ${added.map(p => `/${p.slice(0, 60)}/`).join(' ')} -- have a model read it first (model reads first: yes: \`file\` function). The frozen list is never added to.`);
      else if (row.verdict === 'pending') warns.push(`pending: ${scan.file} ${holder} reads meaning with no model first`);
    }
  }
  for (const row of listed.regexes) if (!held.has(`${row.file}|${row.holder}`)) warns.push(`stale regex row: ${row.file} ${row.holder}`);
  return { fails, warns, listed };
}

// The check proves itself on made-up code first: a check that cannot go red is worth nothing.
function selfTest() {
  const BASE = "export const A_PROMPT = 'Name at most 3 tools for the buyer.';\n";
  const PAGE = [
    '## Prompt caps and bans', '### `server/a.mjs` · A_PROMPT', 'why: x | decided: 2026-12-26 | verdict: keep', '- Name at most 3 tools for the buyer.',
  ].join('\n');
  const run = (source, ledger = PAGE, baseline = { meaning: [], other: [] }) => checkLedger({
    scans: [scanSource(source, 'server/a.mjs')], ledger, baseline, readFile: f => (f === 'server/read.mjs' ? 'function readFirst() {}' : ''),
  });
  const failsOn = (result, part) => assert.ok(result.fails.some(f => f.includes(part)), `expected a failure naming ${part}: ${result.fails.join(' / ') || 'none'}`);

  assert.deepEqual(run(BASE).fails, []);
  failsOn(run(`${BASE}export const B_RULES = 'Never name a price for the buyer.';`), 'UNLISTED cap or ban');
  failsOn(run(BASE.replace('at most 3', 'at most 2')), 'UNLISTED cap or ban');
  failsOn(run(BASE, PAGE.replace(/^why.*\n/m, '')), 'NO REASON');
  const reworded = run(BASE.replace('for the buyer', 'for this buyer'));
  assert.deepEqual(reworded.fails, []);
  assert.ok(reworded.warns.some(w => w.startsWith('reworded')));
  assert.ok(run(`${BASE}export const B_RULES = 'x y';`, `${PAGE}\n- Never a gone line.`).warns.some(w => w.startsWith('stale ban row')));
  failsOn(run(`${BASE}export const cut = t => t.slice(0, 400);`), 'UNLISTED code trim');

  const re = `${BASE}export const reads = t => /cheap|pricey|expensive/i.test(t);`;
  failsOn(run(re), 'UNLISTED word-list regex');
  const row = (count, model, kind = 'meaning', verdict = 'pending') => `${PAGE}\n## Word-list regexes\n| \`server/a.mjs\` | reads | ${count} | answers | ${model} | ${kind} | ${verdict} | 2026-12-26 |`;
  const id = patternId('server/a.mjs', 'cheap|pricey|expensive');
  failsOn(run(re, row(1, 'no')), 'meaning regex with no model');
  const frozen = run(re, row(1, 'no'), { meaning: [id], other: [] });
  assert.deepEqual(frozen.fails, []);
  assert.ok(frozen.warns.some(w => w.startsWith('pending')));
  failsOn(run(re.replace('expensive', 'costly'), row(1, 'no'), { meaning: [id], other: [] }), 'meaning regex with no model');
  failsOn(run(`${re.slice(0, -1)} && /slow|fast|quick/.test(t);`, row(1, 'no'), { meaning: [id], other: [] }), 'NEW word-list regex');
  assert.deepEqual(run(re, row(1, 'yes: `server/read.mjs` readFirst')).fails, []);
  failsOn(run(re, row(1, 'yes: `server/read.mjs` notThere')), 'is not there');
  failsOn(run('export const x = 1;'), 'checked nothing');

  // A file the ledger rules out ("Not a prompt") is skipped, and only that holder.
  const out = `${PAGE}\n## Not a prompt\n| \`server/a.mjs\` | B_RULES | shown to the buyer |`;
  assert.deepEqual(run(`${BASE}export const B_RULES = 'Never name a price for the buyer.';`, out).fails, []);
  failsOn(run(`${BASE}export const C_RULES = 'Never name a price for the buyer.';`, out), 'UNLISTED cap or ban');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  selfTest();
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const readFile = path => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null);
  const scans = appFiles(root).map(f => scanSource(f.source, f.file));
  const { fails, warns, listed } = checkLedger({
    scans, ledger: readFile('docs/AI-LIMITS.md') || '', baseline: JSON.parse(readFile('scripts/ai-limits-baseline.json') || '{"meaning":[],"other":[]}'), readFile,
  });
  const byKind = {};
  for (const w of warns) { const k = w.split(':')[0]; byKind[k] = (byKind[k] || 0) + 1; }
  if (warns.length) console.log(`ai-limits WARN ${warns.length} (${Object.entries(byKind).map(([k, n]) => `${n} ${k}`).join(', ')}); --warnings lists them`);
  if (process.argv.includes('--warnings')) for (const w of warns) console.log(`  ${w}`);
  for (const f of fails) console.error(`ai-limits FAIL ${f}`);
  if (fails.length) process.exit(1);
  console.log(`ai-limits ledger PASS: ${listed.bans.length} bans, ${listed.cuts.length} trims, ${listed.regexes.length} word-list rows across ${scans.length} files`);
}
