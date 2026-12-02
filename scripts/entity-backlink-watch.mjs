import { readFile, writeFile } from 'node:fs/promises';
import { pendingProfiles, entity } from '../site/data.mjs';

const host = new URL(entity.url).hostname;
const pending = pendingProfiles ?? [];
const profileUrl = profile => typeof profile === 'string' ? profile : profile.url;
const profiles = [...new Set([...entity.sameAs, ...pending.map(profileUrl)])];
if (!profiles.length) throw Error('No entity profiles to verify');

async function check(profile) {
  const requested = new URL(profile);
  if (requested.protocol !== 'https:') throw Error('Entity profiles must use HTTPS');
  const response = await fetch(requested, {
    signal: AbortSignal.timeout(20_000),
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; WKYS Entity Backlink Watch)' },
  });
  if (!response.ok) throw Error(`${profile}: HTTP ${response.status}`);
  const served = new URL(response.url);
  if (served.origin !== requested.origin || served.pathname.replace(/\/$/, '') !== requested.pathname.replace(/\/$/, '')) {
    throw Error(`${profile}: redirected away from the profile to ${served.href}`);
  }
  const html = await response.text();
  for (const [, , href] of html.matchAll(/<a\b[^>]*?\s+href\s*=\s*(["'])(.*?)\1/gi)) {
    if (!href.startsWith('https://')) continue;
    const link = URL.parse(href);
    if (link?.hostname === host || link?.hostname === `www.${host}`) return true;
  }
  return false;
}

const promoted = new Set();
let failed = false;
for (const profile of profiles) {
  try {
    const linked = await check(profile);
    if (linked) {
      console.log(`Verified link-back from ${profile}`);
      if (!entity.sameAs.includes(profile)) promoted.add(profile);
    } else if (entity.sameAs.includes(profile)) {
      console.error(`Missing link-back from active profile ${profile}`);
      failed = true;
    } else {
      console.log(`Pending: ${profile} has no verified link-back`);
    }
  } catch (error) {
    console.error(`Could not verify ${profile}: ${error.message}`);
    if (entity.sameAs.includes(profile)) failed = true;
  }
}

if (failed) process.exitCode = 1;
if (!failed && promoted.size && process.argv.includes('--write')) {
  const sameAs = [...entity.sameAs, ...promoted];
  const configPath = 'search-loop.config.json';
  const config = JSON.parse(await readFile(configPath, 'utf8'));
  config.publisher.sameAs = sameAs;
  await writeFile(configPath, JSON.stringify(config, null, 2) + '\n');
  await writeFile('site/entity.json', JSON.stringify({
    ...entity, sameAs, profiles_pending: pending.filter(profile => !sameAs.includes(profileUrl(profile))),
  }, null, 2) + '\n');
}
