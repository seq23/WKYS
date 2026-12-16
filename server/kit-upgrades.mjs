// Six kit upgrades picked by the owner from the 16 Dec 2026 saved-links review (cards D, F, H, I, K and N). Every file is
// built in code from the verified publication and the buyer's own answers: no model call and no second wording of the
// plan. server/handoff-zip.mjs calls kitUpgrades() once, after the workflow files exist and before START-HERE.md.
//  1. Weekly corrections review (card D): your-ai-system/corrections.md, a log plus the weekly "3 corrections" check.
//  2. Run it like a startup (card F): governance/run-it-like-a-startup.md, four habits with this Blueprint's owners.
//  3. Build spec per plan (card H): every workflows/<id>.md ends with a one-page build spec from the same records.
//  4. AI search kit (card I): website/ai-search.md, the bots to allow, a test as OAI-SearchBot, an AI-visits filter.
//  5. Legal checklist (card K): website/legal-checklist.md and governance/legal-checklist.md, the same text.
//  6. Sources on the dashboard (card N) lives in templates/dashboard/ (no number without its source).
// Business-only files (2, 4, 5) never go in a personal kit or a household buyer's kit.
import {websiteFrame} from './module-frames.mjs';

// The vendor pages read for website/ai-search.md and website/legal-checklist.md, and the date they were read.
export const KIT_UPGRADE_SOURCES=Object.freeze({checked:'2026-12-16',sources:Object.freeze({
 openai_bots:'https://developers.openai.com/api/docs/bots',
 anthropic_bots:'https://support.claude.com/en/articles/8896518',
 perplexity_bots:'https://docs.perplexity.ai/docs/resources/perplexity-crawlers.md',
 dmca_agent:'https://www.copyright.gov/dmca-directory/',
 dmca_fee:'https://www.copyright.gov/rulemaking/onlinesp/NPR/faq.html'})});
const CHECKED=new Date(KIT_UPGRADE_SOURCES.checked+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const src=keys=>`Checked against these pages on ${CHECKED}:\n${keys.map(k=>`- ${KIT_UPGRADE_SOURCES.sources[k]}`).join('\n')}\nNames and rules change. Check the page again before you rely on a line here.`;

const flat=v=>String(v??'').replace(/\s+/g,' ').trim();
const firstRow=(approved,section,id)=>(approved?.sections?.[section]||[]).find(r=>r?.workflow_id===id)||{};
const bullet=(label,value)=>flat(value)?`- ${label}: ${flat(value)}`:null;

// 1. The corrections log and the weekly check (every buyer, both lanes).
export function correctionsFile(){
 return ['# Your corrections log',
  'Every time you correct your AI, add one line here. Once a week, turn the corrections you keep repeating into rules, so the same mistake stops coming back.',
  '## The weekly check (about 15 minutes, the same day each week)',
  ['1. Open a new chat with your AI and paste the prompt below, then this whole file.',
   '2. Read what it proposes. Say yes only to the rules you agree with, in your own words if you like.',
   '3. Add each approved rule to the rules file your AI uses (the project instructions, CLAUDE.md, AGENTS.md or GEMINI.md), then load the updated file the way your-ai-system/SETUP.md says.',
   '4. Mark the lines it covered as done, with the date.'].join('\n'),
  '```\nRead my corrections log below. If you can see my past chats with you, also look at my last 20. Find the 3 things I corrected most often. For each one, propose either one short rule for my rules file or one check I can run before I accept your work. Quote the corrections it comes from. Do not change any file or setting: wait for my yes on each one.\n```',
  'If the same correction shows up again after it became a rule, make the rule more specific, or turn it into a check you run every time.',
  '## The log',
  '| Date | What the AI got wrong | What you told it | Turned into (rule, check, or not yet) |\n| --- | --- | --- | --- |\n|  |  |  |  |'].join('\n\n')+'\n';
}

// 2. Four operating habits, with this Blueprint's own owners and files (business kit only).
export function runItFile({p,dashboard=false}){
 const owners=p.order.map(id=>`- ${id} — ${p.names[id]}. Owner: ${flat(p.acceptance[id]?.owner)||'not named yet; name one before it starts'}.`).join('\n');
 return ['# Run it like a startup',
  'Four habits that keep an AI system getting better instead of drifting. Each one points at a file you already have.',
  '## 1. Close every loop',
  'Every workflow acts, records what happened, and feeds it back. The done-test in each workflow file says what good looks like; your corrections log (your-ai-system/corrections.md) and its weekly check turn what went wrong into rules.',
  '## 2. One named owner per outcome',
  `One person answers for each workflow's result, even when others help. Your owners:\n\n${owners}`,
  '## 3. Spec and test before any build',
  'Nothing gets built, bought or switched on until its test is written down. Each workflow file ends with a one-page build spec: hand that page to whoever builds it, a person or an AI agent, and accept the work only when the test passes.',
  '## 4. A dashboard that answers questions',
  dashboard?'Your dashboard (dashboard/) shows each number first and its source right next to it. A number without a source is not shown: fix the source before you trust the number.'
   :'Keep your daily numbers in one place, each with the source it came from next to it. A number without a source is a guess: find the source before you act on it.',
  'Review the four habits once a month. If one has slipped, fix that one first.'].join('\n\n')+'\n';
}

// 3. The one-page build spec at the end of each workflow file, from the publication's own records.
export function buildSpec(approved,id,p){
 const spec=firstRow(approved,'Build specifications',id),inv=firstRow(approved,'Workflow inventory',id),sec=firstRow(approved,'Security and permissions',id),
  gate=firstRow(approved,'Automation inventory',id),acc=firstRow(approved,'Acceptance and rollback',id),a=p.acceptance[id]||{};
 const rows=section=>section.filter(Boolean).join('\n');
 return ['## Build spec (one page)',
  'Hand this page to whoever builds this workflow, a person or an AI agent. The work is done only when the test below passes.',
  '### What to build',rows([bullet('System',spec.system||p.names[id]),bullet('Starts when',inv.trigger),bullet('Steps',spec.steps),bullet('Needs first',spec.dependency),bullet('Tools',inv.tools)])||'- See the steps above.',
  '### Data',rows([bullet('Comes in',inv.inputs),bullet('Goes out',inv.outputs),bullet('Kind of data',sec.data_classification),bullet('Kept for',sec.retention)])||'- As in your Blueprint.',
  '### Who sees and approves what',rows([bullet('Owner',a.owner||spec.owner),bullet('Access',sec.permission),bullet('Needs a yes',gate.human_gate)])||'- As in your Blueprint.',
  '### The test that proves it works',rows([bullet('Test',a.test||acc.test),bullet('Expected',a.expected||acc.expected),bullet('If it fails',a.failure||acc.failure_action),bullet('Rollback',a.rollback||acc.rollback)])].join('\n\n');
}

// 4. Getting found by AI search, and measuring it (business buyers with a website frame).
export function aiSearchFile(){
 return ['# Getting found by AI search',
  'Three checks for your website: let the AI search bots in, test that they really get in, and count the visits AI assistants send you. Give this page to whoever runs your site if that is not you.',
  '## 1. The bots to let in',
  'These read your pages so AI assistants can find and link to them. Your robots.txt file (yourdomain.com/robots.txt) must not block them:',
  ['- OAI-SearchBot: ChatGPT search. This is the one that decides whether ChatGPT search shows your pages.',
   '- ChatGPT-User: fetches a page when someone asks ChatGPT about it.',
   '- Claude-SearchBot and Claude-User: Claude\'s search and the page fetch when someone asks Claude.',
   '- PerplexityBot: Perplexity\'s search results.',
   '- Googlebot and Bingbot: Google\'s AI answers come from Google Search, and Copilot uses Bing. Never block these.'].join('\n'),
  'A separate choice: GPTBot (OpenAI) and ClaudeBot (Anthropic) collect pages to train AI models. Blocking them does not take you out of AI search. Allow or block them as you prefer, and write the choice down.',
  'If your site is on Cloudflare or has a firewall or bot-protection setting, check that it is not blocking the search bots above. A blocked bot looks to you like a normal site, so test it (step 2).',
  '```\nUser-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: Claude-SearchBot\nAllow: /\n\nUser-agent: PerplexityBot\nAllow: /\n```',
  '## 2. Test it as ChatGPT\'s search bot',
  'Your web person, or your AI in terminal mode, runs this with your own address. It asks for your home page the way OAI-SearchBot does:',
  '```\ncurl -s -o /dev/null -w "%{http_code}\\n" -A "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.4; +https://openai.com/searchbot" https://www.yourdomain.com/\n```',
  'It passes when it prints 200. A 403 or 503 means a firewall or bot setting is turning the bot away. Then ask for the page itself and check that your main heading and your services are in the text the server sends, not only drawn in later by scripts. This test checks your settings by name only; a firewall that checks where a bot really comes from can still treat the real bot differently, so look at your firewall\'s log too.',
  '## 3. Count the visits AI assistants send you',
  'Google Analytics 4 now groups many of these visits under an AI Assistant channel by itself. To catch the ones it misses, add your own channel: **Admin → Data display → Channel groups**, create a group, add a channel called AI with the condition **Source matches regex**, paste the line below, and move the AI channel above Referral and Organic Search so it counts those visits first.',
  '```\n^(.*\\.)?(chatgpt\\.com|openai\\.com|perplexity\\.ai|claude\\.ai|gemini\\.google\\.com|copilot\\.microsoft\\.com|deepseek\\.com|grok\\.com|meta\\.ai|you\\.com|mistral\\.ai)$\n```',
  'Visits from AI apps that send no address (a copied link, a phone app) still show as Direct, so this count is a floor, not the whole number. Look at it once a month, and add a new assistant to the line when one starts sending you visits.',
  src(['openai_bots','anthropic_bots','perplexity_bots'])].join('\n\n')+'\n';
}

// 5. The short legal checklist (business buyers): website/ and governance/ carry the same text.
export function legalChecklistFile(){
 return ['# Legal checklist for your website and emails',
  'Six checks that are easy to miss when a site or app is built quickly, by you, your team or an AI. Each says when it applies. This is a reminder list for the United States, not legal advice: have your lawyer confirm what applies to you, and add your own industry\'s rules.',
  '- [ ] **Age check where children may sign up.** If anyone under 13 could create an account or send you their details, US law (COPPA) requires a parent\'s consent first. If your site is not for children, say so, ask for age at sign-up, and stop the sign-up of anyone under 13.',
  '- [ ] **Fonts served from your own site.** Loading fonts from Google\'s servers sends each visitor\'s internet address to Google; a German court found that broke EU privacy law (GDPR) in 2022. If you have EU visitors, download the font files and serve them from your own site.',
  '- [ ] **Session recording said out loud and masked.** If a tool records visitors\' clicks and screens (session replay, heatmaps), name it in your privacy policy, ask for consent where your visitors\' laws require it, mask every form field, and keep it off pages where people enter health, money or legal details.',
  '- [ ] **The footer on every marketing email.** Your business\'s postal address, a working one-click unsubscribe that you honour within 10 business days, and a From name and subject line that say honestly who you are and what the email is (US CAN-SPAM).',
  '- [ ] **Renewal terms right by the pay button.** If anything renews or bills again by itself, show the price, how often it renews and how to cancel next to the pay button, get a clear yes (a box that starts unticked), send a confirmation that repeats the terms, and let people cancel online as easily as they signed up. Many US states, California among them, require this.',
  '- [ ] **A copyright-complaint (DMCA) contact if visitors can post.** If people can upload or post anything on your site (reviews, photos, comments, files), register a DMCA agent with the US Copyright Office online ($6, and it expires after three years unless you renew it) and put the same contact on your site, so a takedown request reaches you before it becomes a lawsuit.',
  src(['dmca_agent','dmca_fee'])].join('\n\n')+'\n';
}

// Who gets which file. `personal`: the household buyer or the personal lane of a combined buyer.
export function kitUpgrades({approved,answers={},p,files,personal=false,dashboard=false}){
 const out={},business=!personal,site=business&&!!websiteFrame(answers);
 out['your-ai-system/corrections.md']=correctionsFile();
 if(business){out['governance/run-it-like-a-startup.md']=runItFile({p,dashboard});out['governance/legal-checklist.md']=legalChecklistFile();}
 if(site){out['website/ai-search.md']=aiSearchFile();out['website/legal-checklist.md']=legalChecklistFile();}
 // Each workflow file ends with its one-page build spec.
 for(const id of p.order){const f=p.wfFile(id);if(files[f])out[f]=files[f].trimEnd()+'\n\n'+buildSpec(approved,id,p)+'\n';}
 const index=[
  '- your-ai-system/corrections.md — your corrections log and the weekly check that turns repeated corrections into rules.',
  ...(business?['- governance/run-it-like-a-startup.md and governance/legal-checklist.md — four operating habits, and six legal checks.']:[]),
  ...(site?['- website/ — getting found by AI search, and the same legal checklist for your site.']:[])];
 return {files:out,index};
}
