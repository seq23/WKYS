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
import {answerText} from '../assets/intake-v2.js';
import {KIT_METHODS} from '../data/kit-methods/index.mjs';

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
 const owners=(p?.order||[]).map(id=>`- ${id} — ${p.names[id]}. Owner: ${flat(p.acceptance[id]?.owner)||'not named yet; name one before it starts'}.`).join('\n');
 return ['# Run it like a startup',
  'Four habits that keep an AI system getting better instead of drifting. Each one points at a file you already have.',
  '## 1. Close every loop',
  'Every workflow acts, records what happened, and feeds it back. The done-test in each workflow file says what good looks like; your corrections log (your-ai-system/corrections.md) and its weekly check turn what went wrong into rules.',
  '## 2. One named owner per outcome',
  `One person answers for each workflow's result, even when others help.${owners?` Your owners:\n\n${owners}`:''}`,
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
export function legalChecklistFile({alone=false}={}){
 return ['# Legal checklist for your website and emails',
  'Six checks that are easy to miss when a site or app is built quickly, by you'+(alone?'':', your team')+' or an AI. Each says when it applies. This is a reminder list for the United States, not legal advice: have your lawyer confirm what applies to you, and add your own industry\'s rules.',
  '- [ ] **Age check where children may sign up.** If anyone under 13 could create an account or send you their details, US law (COPPA) requires a parent\'s consent first. If your site is not for children, say so, ask for age at sign-up, and stop the sign-up of anyone under 13.',
  '- [ ] **Fonts served from your own site.** Loading fonts from Google\'s servers sends each visitor\'s internet address to Google; a German court found that broke EU privacy law (GDPR) in 2022. If you have EU visitors, download the font files and serve them from your own site.',
  '- [ ] **Session recording said out loud and masked.** If a tool records visitors\' clicks and screens (session replay, heatmaps), name it in your privacy policy, ask for consent where your visitors\' laws require it, mask every form field, and keep it off pages where people enter health, money or legal details.',
  '- [ ] **The footer on every marketing email.** Your business\'s postal address, a working one-click unsubscribe that you honor within 10 business days, and a From name and subject line that say honestly who you are and what the email is (US CAN-SPAM).',
  '- [ ] **Renewal terms right by the pay button.** If anything renews or bills again by itself, show the price, how often it renews and how to cancel next to the pay button, get a clear yes (a box that starts unticked), send a confirmation that repeats the terms, and let people cancel online as easily as they signed up. Many US states, California among them, require this.',
  '- [ ] **A copyright-complaint (DMCA) contact if visitors can post.** If people can upload or post anything on your site (reviews, photos, comments, files), register a DMCA agent with the US Copyright Office online ($6, and it expires after three years unless you renew it) and put the same contact on your site, so a takedown request reaches you before it becomes a lawsuit.',
  src(['dmca_agent','dmca_fee'])].join('\n\n')+'\n';
}

// 7. The website skill (her ruling 18 Dec 2026: "if they dont have a website or not a good one we should put a plan to start
// one and imporve it with aeo seo geo and messaging using an Ai workflow or skill"). A skill file the buyer loads into
// their own AI: start the site (no site) or improve it (a site), with their own message from the intake. Copied from her
// methods as plain text: seq-bin methods/ship-ready/search.md (page shape, schema, AI files, GEO/AEO items) and the
// competitor-vs-pages method (sourced comparison pages). No model call: built in code from the answers.
const plainAns=(v,id)=>answerText(v,id);
export function websiteSkillFile(answers={}){
 const v=answers?.v2&&typeof answers.v2==='object'?answers.v2:answers,have=v.site_has==='yes';
 const say=(id,ask)=>plainAns(v,id)||`(not answered yet: ${ask})`;
 const local=Array.isArray(v.channels)&&v.channels.includes('maps');
 const weak=have&&['little_work','outdated','avoid'].includes(v.site_works);
 return [['---','name: website-growth',`description: ${have?'Improve':'Start'} my business website so customers and AI assistants (ChatGPT, Gemini, Perplexity, Google AI answers) find it, understand what I sell and contact me. Use for any page, headline, FAQ, schema, search or AI-search work on my site.`,'---'].join('\n'),
  `# ${have?'Improve your website':'Start your website'}`,
  'Load this file as a skill in your AI (Claude, ChatGPT, Gemini or Copilot), or paste it into the project instructions if your tool has no skills. Then ask it, one step at a time: "Work through the website skill with me, step 1."',
  '## 1. Your message, in your own words (from your intake)',
  [`- Who your best customers are and why they pick you: ${say('biz_customers','ask me who my best customers are and why they choose me')}`,
   `- What you sell: ${say('site_services','ask me for my main services or products and a rough price for each')}`,
   `- What earns the most, and what you want to sell more of: ${say('top_offer','ask me which offer earns the most')}`,
   `- Where you work: ${say('site_areas','ask me which cities or regions I serve, or whether it is online anywhere')}`,
   ...(have?[`- How the site works for you today: ${say('site_works','ask me whether the site brings in work today')}`]:[])].join('\n'),
  'AI: if a line says "not answered yet", interview me for it before writing anything. Write every headline for the customer above, in plain words, about their problem first and my offer second, led by my switch reason (your-ai-system/skills/legal-floor-growth-copy).',
  have?'## 2. Check the site you have\n'+(weak?'Fix first: you said the site is not bringing in work, so before adding anything new, rewrite the home page and the page for what earns you the most (step 1) so a stranger knows in five seconds who it is for, what you sell and the one next step. Then score each other main page':'Score each main page')+' against step 3, one line per page (pass or fail per item), fix the worst page first, and never change a page\'s headings, questions or links in a redesign without checking it still passes.'
      :`## 2. Start small and real\nPages to build first: a home page, one page for each thing you sell, ${local?'one page for the area you serve, ':''}an About page with a real person's name, an FAQ page and a contact page with one clear next step. Use a site builder you can edit yourself, your own domain name, and a business email on that domain.${local?' Claim your free Google Business Profile with the same name, address and phone as the site.':''}`,
  '## 3. The shape of every page (what search engines and AI answers quote)',
  ['1. A title that starts with what the customer searches for (30 to 65 characters), and a description of 120 to 160 characters.',
   '2. One main heading, then a 40 to 60 word definition or answer that makes sense on its own.',
   '3. The direct answer in the first 100 words, not after a story.',
   '4. Section headings written as the questions customers ask, each answered in its first sentence.',
   '5. Steps as numbered lists, comparisons as tables, options as bullets.',
   '6. Specific facts with units, dates and a linked source. Never a made-up number.',
   '7. 3 to 6 real questions in a visible FAQ, 40 to 60 words each.',
   '8. Links to related pages, every page within 3 clicks of the home page, real alt text on images.',
   '9. One clear next step (call, book, buy or a form).',
   '10. A real author, the published and updated dates, and an About page.'].join('\n'),
  '## 4. Help AI assistants understand you',
  ['- Structured data (schema) that matches what the page shows: Organization (name, logo, your profiles in sameAs), WebSite, BreadcrumbList, '+(local?'LocalBusiness, ':'')+'Service for each offer, FAQPage for each visible FAQ.',
   '- An llms.txt file at the root listing your most important pages first, and robots.txt letting the AI search bots in (website/ai-search.md has the list and a test).',
   '- A comparison table against the kinds of alternatives your customers weigh (for example doing it themselves, a bigger firm, a cheaper freelancer). Name a specific competitor only with a sourced, dated fact; never put them down.',
   ...(rivalsAllowed(answers)?['- Pages for people searching for a rival ("alternative to", "vs", "promo code"): build them only by the steps in your-ai-system/skills/legal-floor-growth-copy (no fake codes, a not-affiliated line, every rival fact sourced and dated).']:[])].join('\n'),
  '## 5. Get found',
  ['- Add the site to Google Search Console and Bing Webmaster Tools (both free), submit the sitemap, and turn on IndexNow so new pages are found in days.',
   '- Claim the free directory listings your customers check, with the same name, address and phone everywhere, and add each live profile to sameAs.',
   '- Ask happy customers for reviews where your customers read them. Never buy, write or reward reviews.'].join('\n'),
  '## 6. Every month: one loop',
  'AI: list 10 questions my customers really ask (from my emails, calls and reviews), pick the 2 with the least competition, write a page for each in the step 3 shape, then check them at 2, 4 and 8 weeks in Search Console: strengthen what is rising, merge or remove what is not.',
  '## Never',
  ['- Never invent a number, a review, an award, a client name or an office you do not have.',
   '- Never make near-copy pages for many cities with only the city name changed.',
   '- Never publish anything about health, money or the law without the person responsible checking it first.'].join('\n')].join('\n\n')+'\n';
}

// 8. Kit methods (her ruling 19 Dec 2026: how they run their AI after the Blueprint, added lean to the handoff): each method
// in data/kit-methods/ the buyer qualifies for ships as a skill, and its one rule line joins their platform files.
const RIVALS=/\n?<!--rivals-->[\s\S]*?<!--\/rivals-->/g;
export function rivalsAllowed(answers={}){const w=websiteFrame(answers);return !!w&&w.sites.length>0&&w.sites.every(s=>s.comparisons);}
// A method may carry render(ctx): a skill that reads the buyer's own setup (the modes their IT allows, their lane and family).
// ctx = {personal, family, lane, modes:[recommended first], inside, noScheduleOn:approved platform with no scheduled chat task described, or ''}; a plain method ignores it.
export function methodSkill(m,answers={},ctx={}){
 const v=answers?.v2&&typeof answers.v2==='object'?answers.v2:answers;
 // A link the buyer typed prints without its query or fragment: a tracking or referral tail would trip the kit's own
 // affiliate check (handoff-zip.mjs kitFindings) and refuse the whole kit.
 const text=(m.render?m.render(ctx):m.skill).replace(/\{\{([a-z0-9_]+):([^}]+)\}\}/g,(_,id,ask)=>answerText(v,id).replace(/(https?:\/\/[^\s?#;]+)[?#][^\s;]*/g,'$1')||`(not answered yet: AI, ${ask})`);
 return (rivalsAllowed(answers)?text.replace(/<!--\/?rivals-->\n?/g,''):text.replace(RIVALS,'')).replace(/\n{3,}/g,'\n\n');
}
export function kitMethods(answers={},personal=false){
 const v=answers?.v2&&typeof answers.v2==='object'?answers.v2:answers;
 return KIT_METHODS.filter(m=>(m.for==='all'||m.for===(personal?'personal':'business'))&&(!m.when||m.when(v)));
}
const methodsBlock=ms=>['## Your methods','Each method\'s full steps are in your-ai-system/skills/<name>/SKILL.md. Claude Code and Codex load them as skills; in a chat app (Claude, ChatGPT, Gemini), add those files to your project\'s files. When a method needs something you do not know yet, interview me first: one short message with numbered questions, then set it up and show me the result for my yes.','',...ms.map(m=>m.rule)].join('\n');

// Who gets which file. `personal`: the household buyer or the personal lane of a combined buyer.
export function kitUpgrades({approved,answers={},p,files,personal=false,dashboard=false,ctx={}}){
 const out={},business=!personal,site=business&&!!websiteFrame(answers);
 out['your-ai-system/corrections.md']=correctionsFile();
 if(business){out['governance/run-it-like-a-startup.md']=runItFile({p,dashboard});out['governance/legal-checklist.md']=legalChecklistFile({alone:!!p?.v?.solo});}
 if(site){out['website/ai-search.md']=aiSearchFile();out['website/legal-checklist.md']=legalChecklistFile({alone:!!p?.v?.solo});out['website/website-skill/SKILL.md']=websiteSkillFile(answers);}
 const methods=kitMethods(answers,personal);
 for(const m of methods)out[`your-ai-system/skills/${m.id}/SKILL.md`]=methodSkill(m,answers,{...ctx,personal});
 if(methods.length)for(const f of ['CLAUDE.md','AGENTS.md','GEMINI.md'])if(files[`your-ai-system/${f}`])out[`your-ai-system/${f}`]=files[`your-ai-system/${f}`].trimEnd()+'\n\n'+methodsBlock(methods)+'\n';
 // Each workflow file ends with its one-page build spec.
 for(const id of p.order||[]){const f=p.wfFile(id);if(files[f])out[f]=files[f].trimEnd()+'\n\n'+buildSpec(approved,id,p)+'\n';}
 const index=[
  '- your-ai-system/corrections.md — your corrections log and the weekly check that turns repeated corrections into rules.',
  ...(business?['- governance/run-it-like-a-startup.md and governance/legal-checklist.md — four operating habits, and six legal checks.']:[]),
  ...(methods.length?[`- your-ai-system/skills/ — ${methods.map(m=>m.title.toLowerCase()).join('; ')}. Each is a skill your AI loads, and its rule is already in your CLAUDE.md, AGENTS.md and GEMINI.md.`]:[]),
  ...(site?['- website/ — getting found by AI search, the same legal checklist for your site, and website-skill/: a skill your AI uses to start or improve your site with your own message.']:[])];
 return {files:out,index};
}
