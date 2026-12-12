// Counsel's ruling (hostile-v3-g8 must-fix 1, 11 Dec 2026): what really happens is that our team approves every
// Blueprint before release (the founder queue, bulk approval allowed). No public page or copy source may claim that a
// senior person, or anyone "personally", reviews each Blueprint, or that it is "checked independently".
// Scans every page source, the page builders, browser and server copy, the search-loop facts and, when built, public/.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';

const root = new URL('..', import.meta.url).pathname;
export const FALSE_REVIEW = /\bsenior[- ](?:member|team|review|human review|reviewed)\b|\bpersonally reviews? every\b|\bsenior-team\b|\b(?:reviewed|reviews) (?:it |your Blueprint )?personally\b|\bpersonally reviewed by\b|\bchecked independently\b/i;

function walk(dir, ok) {
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, ok)); else if (ok(p)) out.push(p);
  }
  return out;
}

export function scan(base = root) {
  const files = [
    ...readdirSync(base).filter(f => f.endsWith('.html')).map(f => join(base, f)),
    join(base, 'search-loop.config.json'),
    ...['site', 'assets', 'server', 'functions', 'data/acquisition'].filter(d => existsSync(join(base, d)))
      .flatMap(d => walk(join(base, d), p => /\.(?:mjs|js|html|json)$/.test(p))),
    ...(existsSync(join(base, 'public')) ? walk(join(base, 'public'), p => /\.(?:html|js|txt|xml|json)$/.test(p)) : []),
  ].filter(existsSync);
  const hits = [];
  for (const f of files) {
    const t = readFileSync(f, 'utf8');
    for (const m of t.matchAll(new RegExp(FALSE_REVIEW.source, 'gi')))
      hits.push(`${relative(base, f)}: "${t.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, ' ')}"`);
  }
  return {files: files.length, hits};
}

// The check must catch each false claim it exists for, and pass the true line and the founder's own instruction.
for (const bad of [
  'Every Blueprint is reviewed by a senior member of our team before it reaches you.',
  'a concrete, senior-reviewed implementation plan',
  '<h3>Senior team review</h3>',
  '+ senior human review',
  'and a senior member of that team reviews your Blueprint personally.',
  'Every paid Blueprint is checked independently and approved before delivery.',
  'personally reviewed by our senior team',
  'completing a thorough senior-team review',
  'while our lead personally reviews every Blueprint',
]) assert.match(bad, FALSE_REVIEW, `must flag: ${bad}`);
for (const good of [
  'Our team approves every Blueprint before it is released to you.',
  'Structured like a senior scoping call — on your schedule.',
  'Check each exact revision you have personally reviewed.',
  'Voice: write as a senior operator advising this owner directly.',
]) assert.doesNotMatch(good, FALSE_REVIEW, `must not flag: ${good}`);

const {files, hits} = scan();
assert.ok(files >= 50, `scanned only ${files} files: the copy sources were not found`);
assert.deepEqual(hits, [], `false senior or personal review claims:\n${hits.join('\n')}`);
console.log(`review claims: ${files} public copy files, no senior or personal review claim`);
