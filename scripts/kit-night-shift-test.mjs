// The night shift and the site walk in the handoff kit (the owner's yes 22 Dec 2026, ~/Work/tasks/wkys-kit-panel.md items A and K,
// plus the IT request line, the paid-batch line in RUN-LEAN and the START-HERE line). The kit is built in code from the intake:
// this builds the real kit for each of the 11 buyer types in each of the 3 setup modes and reads what that buyer would open.
import assert from 'node:assert/strict';
import {handoffZipFiles,TERMINAL_SAFETY} from '../server/handoff-zip.mjs';
import {SAFETY_FLOOR,ASK_FIRST_LIST} from '../server/assessment-llm-handoff.mjs';
import {KIT_METHODS} from '../data/kit-methods/index.mjs';
import {fixturePublication} from './render-fixture-data.mjs';

const {data,answers}=await fixturePublication();
const SKILL='your-ai-system/skills/night-shift/SKILL.md',SITE='your-ai-system/skills/site-proof/SKILL.md',IT='ready-to-send/it-security-request.md';
const INSIDE=['functional','ai_leader','technology','champion','division'];
const FAMILIES={solo:'solo',multi_venture:'multi_venture',functional:'functional',ai_leader:'ai_leader',owner:'owner',pe:'pe',champion:'champion',individual:'individual',combined:'combined',division:'division',technology:'technology'};
const MODE_ANSWER={web:'browser',desktop:'desktop',terminal:'terminal'};
const TERMINAL_WORDS=/terminal|command line|\bnpm\b|\bbash\b|\bshell\b|\bCLI\b|claude -p|--max-turns|settings\.json/i;
const BANNED=/\bsafe\b|\bguaranteed?\b|\bautonomous\b|24\/7|replaces? (?:your )?staff/i;
const HER_SYSTEMS=/night-shift binary|Boss OS|\bWren\b|\bSimone\b|seq-bin|chains\.json|@[a-z]/i;
const kitOf=(family,mode,extra={},opts={})=>{
 const a={...answers,ai_mode:MODE_ANSWER[mode],...extra};
 if(family==='owner')delete a.buyer_family;else a.buyer_family=FAMILIES[family];
 if(family==='individual')a.automation_scope='personal';
 if(INSIDE.includes(family)&&!extra.it_modes)a.it_modes=['browser','desktop','terminal'];
 return handoffZipFiles(data,a,opts);};
const lines=t=>t.split('\n');
let kits=0;

for(const family of Object.keys(FAMILIES))for(const mode of ['web','desktop','terminal']){
 for(const lane of family==='combined'?['business','personal']:[undefined]){
  const label=`${family}/${mode}${lane?'/'+lane:''}`,k=kitOf(family,mode,{},lane?{lane}:{}),f=k.files,s=f[SKILL];kits++;
  const personal=family==='individual'||lane==='personal';
  assert.ok(s&&s.startsWith('# '),label+': the night-shift skill ships');
  // Benefit first, then the guarantee-shaped line: what it never does and when it stops. No overpromising words.
  const body=lines(s).slice(1).filter(l=>l.trim());
  assert.match(body[0],/^Wake up to /,label+': line 1 is the benefit');
  assert.match(body[1],/never does anything on your ask-first list[^\n]*stops at your step limit[^\n]*morning time/,label+': line 2 is the guarantee');
  assert.doesNotMatch(s+KIT_METHODS.find(m=>m.id==='night-shift').rule,BANNED,label+': no overpromise word');
  assert.doesNotMatch(KIT_METHODS.find(m=>m.id==='night-shift').rule,/\bovernight\b/i,label+': the shared rules line reaches buyers with no overnight path, so it promises none');
  assert.doesNotMatch(s,HER_SYSTEMS,label+': names none of her systems');
  // Off until she says so; run cap; dated report; done = the existing acceptance test.
  assert.match(s,/## 1\. It is off until you say so[\s\S]*turn on night shift/,label+': off by default');
  assert.match(s,/most steps it may take in one night/,label+': a run cap');
  assert.match(s,/one dated file for each run/,label+': a dated report per run');
  assert.match(s,/acceptance test/,label+': done is the existing acceptance test');
  assert.match(s,/Checked against these pages on 23 December 2026/,label+': dated sources');
  assert.match(s,/RUN-LEAN\.md|scheduled tasks your own AI plan already includes/,label+': spending limit or plan route');
  assert.match(f['START-HERE.md'],/night shift/i,label+': START-HERE mentions night shift in one line');
  assert.equal(f['START-HERE.md'].split('\n').filter(l=>/turn on night shift/i.test(l)).length,1,label+': one START-HERE line says how to turn it on');
  for(const n of ['CLAUDE.md','AGENTS.md','GEMINI.md'])assert.ok(f['your-ai-system/'+n].includes(KIT_METHODS.find(m=>m.id==='night-shift').rule),label+': '+n+' carries the rule');
  // The never list is the one ask-first list, never retyped.
  for(const x of ASK_FIRST_LIST)assert.ok(s.includes(`- ${x}`),label+': never list carries "'+x.slice(0,30)+'"');
  // Modes: the kit's own recommended mode first; terminal words only when the terminal mode ships.
  const heads=[...s.matchAll(/^### (Web|Desktop app|Terminal \(optional\)):/gm)].map(m=>m[1]);
  const want={web:'Web',desktop:'Desktop app',terminal:'Terminal (optional)'};
  assert.equal(heads[0],want[mode],label+': recommended mode first');
  // The web section never has a terminal word, even in a kit that also ships the terminal section.
  const webSection=/^### Web:[\s\S]*?(?=^### (?:Desktop app|Terminal \(optional\)):|$(?![\s\S]))/m.exec(s);
  assert.ok(webSection&&webSection[0].includes('Make a project in your AI chat app'),label+': a web section ships');
  assert.doesNotMatch(webSection[0],TERMINAL_WORDS,label+': the web section has no terminal word');
  // Panel items B, D, E, L in every kit: once each, in the one file that carries the handoff; no HANDOFF.md anywhere.
  const biz=f['your-ai-system/your-business.md'];
  for(const [what,needle] of [['safety floor',SAFETY_FLOOR],['free-and-undoable rule','free and can be undone, it decides and does, and tells you on a ⭐ line'],['failed means tried and broke','Failed means tried and broke']])
   assert.equal(biz.split(needle).length-1,1,label+': '+what+' once in your-business.md');
  assert.ok(!Object.keys(f).some(n=>/(^|\/)(HANDOFF|STATUS)\.md$/i.test(n)),label+': no HANDOFF.md or STATUS file');
  assert.equal((biz.match(/^\d+\. WHERE WE LEFT OFF/gm)||[]).length,1,label+': the handoff note (part D) appears once');
  if(INSIDE.includes(family)){
   assert.match(s,/ready-to-send\/it-security-request\.md/,label+': names the IT request');
   assert.match(f[IT],/## Scheduled runs \(optional\)/,label+': the IT request carries the scheduled-runs line');
   assert.equal(heads.length,3,label+': all three modes, since IT allowed all three');
  }else{
   assert.doesNotMatch(s,/it-security-request/,label+': no IT line for a buyer with no IT');
   assert.ok(!f[IT]||!/Scheduled runs/.test(f[IT]),label+': no scheduled-runs line outside an inside kit');}
  assert.equal(new Set(heads).size,heads.length,label+': no mode twice');
  // Buyer-type specifics.
  if(family==='multi_venture')assert.match(s,/`venture: <the one venture this step belongs to>`/,label+': venture per step');
  if(family==='combined')assert.match(s,lane?new RegExp('`lane: '+lane+'`'):/lane: business/,label+': lane per step');
  if(family==='pe')assert.match(s,/same in every company kit: one night-shift folder and one set of sheets per portfolio company/,label+': one sheet per company');
  if(family==='division')assert.match(s,/`unit owner: /,label+': unit owner per step');
  if(['functional','ai_leader','technology','champion'].includes(family))assert.match(s,/`owner: /,label+': named owner per step');
  if(family==='champion')assert.match(s,/scheduled tasks your existing AI plan already includes/,label+': default lane is the plan\'s scheduled tasks');
  if(family==='champion'||family==='functional')assert.match(s,/RUN-LEAN\.md \(step 1\)/,label+': API route only after RUN-LEAN\'s spending limit');
  if(personal){
   assert.match(s,/never opens your inbox, bank or card accounts, or health records overnight/,label+': no inbox or bank unattended');
   assert.doesNotMatch(s,/outreach|checkout|portfolio company|venture|controlled document/i,label+': no business-only content');
   assert.ok(!f[SITE],label+': no site walk in a personal kit');}
 }
}
assert.equal(kits,36,'11 buyer types by 3 modes, with combined twice');

// Mode text: a web-only kit has no terminal word; a terminal kit carries the short script and the allowlist; never a skip-permissions flag.
{const web=kitOf('functional','web',{it_modes:['browser']}).files[SKILL];
 assert.equal([...web.matchAll(/^### (Web|Desktop app|Terminal \(optional\)):/gm)].length,1,'IT allowed web only: one mode');
 assert.doesNotMatch(web,TERMINAL_WORDS,'a web-only kit has no terminal word');
 assert.match(web,/Make a project in your AI chat app/);
 const t=kitOf('technology','terminal').files[SKILL];
 assert.match(t,/claude -p [^\n]*--permission-mode dontAsk --max-turns \d+/,'terminal script has a cap and dontAsk');
 // The allow rule stays inside the folder (bare Read/Edit/Write approve files anywhere), and the folder is trusted before the script runs.
 const rules=JSON.parse(/```json\n([\s\S]*?)\n```/.exec(t)[1]).permissions;
 assert.deepEqual(rules.allow,['Edit(/**)'],'allowlist: edits inside the folder only');
 assert.deepEqual(rules.deny,['Bash','WebFetch','WebSearch'],'no shell and no web tools');
 assert.ok(rules.blockReadsOutsideWorkingDirectories===true&&rules.blockWritesOutsideWorkingDirectories===true,'reads and writes outside the folder are refused');
 assert.match(t,/3\. Trust the folder once[^\n]*claude update[^\n]*2\.1\.314[^\n]*trust the folder[^\n]*scripted run ignores the allow rule/,'trust step before the scripted run');
 assert.doesNotMatch(t,/dangerously|bypassPermissions|skip-permissions/i,'no flag that skips permission checks');
 const allowBlock=/"allow": \[([^\]]*)\]/.exec(t)[1];assert.doesNotMatch(allowBlock,/curl|wget|ssh|mail|git push|Bash/,'nothing risky in the allow block');
 const n=kitOf('owner','web').files[SKILL];assert.ok(n.indexOf('### Web:')<n.indexOf('--max-turns'),'an owner on web mode sees the web steps before the optional script');
 assert.match(n,/Checked against these pages on 23 December 2026:\n- https:\/\/help\.openai\.com/);}

// A company platform with no scheduled chat task described here: an inside buyer is never handed another product's scheduling
// steps, and overnight work is promised only where the kit gives a real way to get it (Bedrock, Copilot), after that setup.
const companyKit=c8=>kitOf('functional','web',{c8:[c8]}).files;
for(const [c8,name] of [['copilot','Copilot'],['bedrock','Amazon Bedrock']]){const files=companyKit(c8),t=files[SKILL],top=t.split('## 1.')[0];
 assert.match(top,/can work overnight, after the Overnight setup in section 4/,`${name}: the headline names the setup it depends on`);
 assert.match(top,/once you have done the optional Overnight setup in section 4\. Until then, run it by hand/,`${name}: no overnight promise before the setup`);
 assert.doesNotMatch(top,/works overnight/,`${name}: never promised as it stands`);
 assert.match(t,/## 4\. How to run it \(by hand, or overnight after the setup\)[\s\S]*By hand, with no setup:[\s\S]*### Overnight setup \(optional\)[\s\S]*## 5\./,`${name}: by hand first, then the setup, inside section 4`);
 assert.match(t,/Treat scheduled runs as not allowed until your IT says yes/,`${name}: IT says yes first`);
 assert.doesNotMatch(t,/### (Web|Desktop):|--dangerously|bypassPermissions/,`${name}: no other product's steps, no skipped permission checks`);
 assert.match(files['SETUP-GUIDE-PROMPT.md'],/walk me through the optional Overnight setup in the night-shift skill, then switch night shift on/,`${name}: the coach step reaches the setup`);}
{const files=companyKit('bedrock'),t=files[SKILL];
 assert.match(t,/do not sign in or create an Anthropic account[\s\S]*Configure Third-Party Inference[\s\S]*Scheduled page[\s\S]*set permissions to Manual|do not sign in or create an Anthropic account[\s\S]*Configure Third-Party Inference[\s\S]*Scheduled page[\s\S]*set Permissions to Manual/,'Bedrock: the desktop steps, in order');
 assert.match(t,/Sonnet model/,'Bedrock: the cheaper model is named');
 assert.match(t,/budget alert[^\n]*does not stop the spending/,'Bedrock: an alert is not a cap');
 assert.match(t,/\/setup-bedrock[\s\S]*night-shift\.sh[\s\S]*--permission-mode dontAsk/,'Bedrock: the terminal way signs in to Bedrock and runs locked down');
 assert.match(files[IT],/Amazon Bedrock account[\s\S]*billed by use/,'Bedrock: the IT request says who pays');
 assert.match(t,/AWS CLI version 2[\s\S]*Under Models, add your model ID[\s\S]*Scheduled page/,'Bedrock: a profile needs the AWS tool, and the model is added by ID');
 assert.match(files[IT],/desktop app installed[^\n]*administrator[^\n]*Virtual Machine Platform[^\n]*model ID[^\n]*API key[^\n]*AWS CLI version 2/,'Bedrock: the IT request asks for everything the setup needs');}
{const files=companyKit('copilot'),t=files[SKILL];
 assert.match(t,/Schedule this[\s\S]*10 scheduled prompts/,'Copilot: the scheduled prompt steps');
 assert.match(t,/open the Work IQ tab[^\n]*scheduling appears only there/,'Copilot: the tab where scheduling is');
 assert.match(t,/needs a Microsoft 365 Copilot license; if you do not have one/,'Copilot: the cost line allows for no license');
 assert.doesNotMatch(t,/license you already have|puts anything it leaves unfinished back/,'Copilot: never claims a license or that it writes their files');
 assert.match(t,/updates none of your files/,'Copilot: never said to work the folder');
 assert.match(t,/Only if your company already uses GitHub with Copilot turned on[^\n]*do not buy it/,'Copilot: the GitHub route is conditional');
 assert.doesNotMatch(t,/claude -p|CLAUDE_CODE/,'Copilot: no Claude commands');
 assert.match(files[IT],/scheduled prompts are allowed in Microsoft 365 Copilot/,'Copilot: the IT request asks for that');
 assert.doesNotMatch(files[IT],/overnight, only inside one folder/,'Copilot: the IT request promises no folder work');
 assert.doesNotMatch(files['SETUP-GUIDE-PROMPT.md'],/computer stays on/,'Copilot: a scheduled prompt needs no computer left on');}
{const files=companyKit('grok'),t=files[SKILL],top=t.split('## 1.')[0];
 assert.ok(t.includes('No scheduled chat task on Grok is described here'),'Grok: the IT line names their own AI');
 assert.doesNotMatch(top,/overnight|Wake up to/i,'Grok: no overnight promise where there is no overnight way');
 assert.match(t,/## 4\. How to run it \(by hand, or leave it off\)/,'Grok: by hand or off');
 assert.doesNotMatch(t,/### (Web|Desktop|Terminal|Overnight)|claude -p/,'Grok: no scheduling steps');
 assert.doesNotMatch(files[IT],/overnight, only inside one folder/,'Grok: the IT request promises no overnight run');}
{const t=kitOf('functional','web',{c8:['claude']}).files[SKILL];assert.match(t,/### Web: scheduled tasks/,'an AI with scheduled tasks keeps the steps');}
// No file of a Copilot or Grok kit asks about, records or waits for a computer left on: neither way of running it uses one.
for(const [ai,rule] of [['copilot',/Night shift: off unless [^\n]*SKILL\.md is in my folder\.[^\n]*only once IT has allowed scheduled prompts/],['grok',/Night shift: by hand only, never scheduled/]]){
 const files=companyKit(ai);
 assert.deepEqual(Object.entries(files).filter(([,v])=>typeof v==='string'&&/computer (that )?stays on/i.test(v)).map(([n])=>n),[],`${ai}: no file waits for, records or asks about a computer that stays on`);
 assert.match(files['your-ai-system/CLAUDE.md'],rule,`${ai}: the AI is told when to offer night shift`);}
assert.match(companyKit('bedrock')['INTERVIEW-ME.md'],/Is there a computer that stays on\?/,'Bedrock: the interview still asks, since its run needs one');
assert.match(companyKit('bedrock')['your-ai-system/CLAUDE.md'],/Night shift: off unless PLAN\.md says a computer stays on/,'Bedrock: runs on a computer, so the rule keeps that condition');
assert.match(companyKit('bedrock')['START-HERE.md'],/your coach asks as step A ends, if a computer stays on\)/,'Bedrock: START says night shift needs a computer that stays on');
// The run pages follow the same fact: no page promises an AI scheduled tasks it does not have.
for(const c8 of ['copilot','bedrock','grok','claude'])for(const page of ['RUN-WHERE.md','RUN-LEAN.md']){const t=kitOf('functional','web',{c8:[c8]}).files[page];
 assert.match(t,/Use your AI plan for the work you do yourself/,`${c8} ${page}: the plan line stays`);
 assert.equal(t.includes('for its own scheduled tasks'),c8==='claude',`${c8} ${page}: scheduled tasks promised only where the AI has them`);}

// IT request: only inside kits carry the line; the owner kit has no IT request line about it.
{const o=kitOf('owner','web').files;assert.ok(!o[IT]||!/Scheduled runs/.test(o[IT]),'owner kit: no scheduled-runs line');}

// Safety floor, ask-first and the four terminal lines stay as they were (the edit may not touch them).
assert.equal(TERMINAL_SAFETY.length,4,'four terminal safety lines');
assert.ok(ASK_FIRST_LIST.includes('sending, posting or publishing anything to anyone'));
assert.match(SAFETY_FLOOR,/CAPTCHA[\s\S]*password[\s\S]*wider access/);

// RUN-LEAN carries the paid-batch line once (her ruling: read every output before paying again).
for(const family of ['owner','solo','individual']){const r=kitOf(family,'web').files['RUN-LEAN.md'];
 assert.ok(r,family+': RUN-LEAN ships');assert.equal((r.match(/After any test run that costs money, read every result and error first and fix them all in one go before you pay for the next run/g)||[]).length,1,family+': RUN-LEAN carries the paid-batch line');}

// Site walk (K): business kits whose own site asks a visitor to book, buy or send a form; never an individual kit.
{const yes=a=>kitOf('owner','web',{v2:{...answers.v2,...a}}).files;
 for(const act of ['book','buy','form']){const f=yes({site_has:'yes',site_action:act});
  assert.ok(f[SITE],act+': the site walk ships');assert.match(f[SITE],/Never press pay/);assert.match(f[SITE],/TEST in capitals/);assert.doesNotMatch(f[SITE],BANNED);
  for(const n of ['CLAUDE.md','AGENTS.md','GEMINI.md'])assert.ok(f['your-ai-system/'+n].includes(KIT_METHODS.find(m=>m.id==='site-proof').rule),act+': '+n);}
 for(const [h,act] of [['yes','call'],['yes','visit'],['yes',undefined],['no','buy'],[undefined,'buy']])assert.ok(!yes({site_has:h,site_action:act})[SITE],`no site walk for site_has=${h} action=${act}`);
 assert.ok(!kitOf('individual','web',{v2:{...answers.v2,site_has:'yes',site_action:'buy'}}).files[SITE],'an individual kit never gets the site walk');
 assert.ok(!kitOf('combined','web',{v2:{...answers.v2,site_has:'yes',site_action:'buy'}},{lane:'personal'}).files[SITE],'the personal lane never gets the site walk');
 assert.ok(kitOf('combined','web',{v2:{...answers.v2,site_has:'yes',site_action:'buy'}},{lane:'business'}).files[SITE],'the business lane does');}

console.log('KIT_NIGHT_SHIFT_TEST_PASS: '+kits+' kits (11 buyer types by 3 modes), the site walk, IT request, never-list and safety lines checked');

// An inside Bedrock buyer whose IT allows only the browser gets no desktop or terminal overnight steps (Codex P2, #428).
{const ns=KIT_METHODS.find(m=>m.id==='night-shift');
 const webOnly=ns.render({family:'technology',inside:true,modes:['web'],noScheduleOn:'Amazon Bedrock'});
 assert.doesNotMatch(webOnly,/Overnight setup \(optional\)|crontab|Configure Third-Party Inference/,'Bedrock, browser-only IT: no desktop or terminal overnight steps');
 assert.doesNotMatch(webOnly.split('\n')[0],/overnight/i,'Bedrock, browser-only IT: the headline promises no overnight work');
 const local=ns.render({family:'technology',inside:true,modes:['web','terminal'],noScheduleOn:'Amazon Bedrock'});
 assert.match(local,/Overnight setup \(optional\)/,'Bedrock, terminal allowed: the overnight setup stays');
 const copilot=ns.render({family:'ai_leader',inside:true,modes:['web'],noScheduleOn:'Copilot'});
 assert.match(copilot,/Overnight setup/,'Copilot, browser-only IT: the overnight setup (GitHub, in the browser) stays');}
console.log('night-shift IT-modes: ok');

// The whole kit agrees for a browser-only Bedrock buyer: no overnight setup in the coach's Step A or the IT request (review of c81c3cd7).
{const f=kitOf('functional','web',{c8:['bedrock'],it_modes:['browser']}).files;
 const guide=Object.entries(f).find(([k])=>/SETUP-GUIDE-PROMPT\.md$/.test(k))?.[1]||'';
 assert.ok(guide,'browser-only Bedrock: the setup guide ships');
 assert.doesNotMatch(guide,/Overnight setup/,'browser-only Bedrock: Step A does not send the buyer to an overnight setup their skill lacks');
 assert.doesNotMatch((f[IT]||'').split('## Scheduled runs')[1]||'',/Bedrock account|desktop app|AWS CLI|Claude Code/i,'browser-only Bedrock: the IT request asks for no desktop or terminal install');
 assert.match(f[IT]||'',/run any night-shift list by hand/,'browser-only Bedrock: the IT request carries the by-hand line');
 const full=companyKit('bedrock');
 assert.match(Object.entries(full).find(([k])=>/SETUP-GUIDE-PROMPT\.md$/.test(k))?.[1]||'',/Overnight setup/,'Bedrock with desktop or terminal allowed: Step A keeps the overnight setup');}
console.log('night-shift whole-kit agreement: ok');
