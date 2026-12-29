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
 assert.match(t,/"allow": \["Read", "Edit", "Write"\][\s\S]*"deny": \[[^\]]*curl/,'allowlist has no network tool; deny list is its own block');
 assert.doesNotMatch(t,/dangerously|bypassPermissions|skip-permissions/i,'no flag that skips permission checks');
 const allowBlock=/"allow": \[([^\]]*)\]/.exec(t)[1];assert.doesNotMatch(allowBlock,/curl|wget|ssh|mail|git push|Bash/,'nothing risky in the allow block');
 const n=kitOf('owner','web').files[SKILL];assert.ok(n.indexOf('### Web:')<n.indexOf('--max-turns'),'an owner on web mode sees the web steps before the optional script');
 assert.match(n,/Checked against these pages on 23 December 2026:\n- https:\/\/help\.openai\.com/);}

// A platform with no scheduled chat task described here: an inside buyer is never handed another product's scheduling steps.
for(const [c8,name] of [['copilot','Copilot'],['bedrock','Amazon Bedrock'],['grok','Grok']]){const t=kitOf('functional','web',{c8:[c8]}).files[SKILL];
 assert.ok(t.includes(`No scheduled chat task on ${name} is described here`),`${name}: the IT line names their own AI`);
 assert.match(t,/## 4\. How to run it \(by hand, or leave it off\)/,`${name}: by hand or off`);
 assert.doesNotMatch(t,/### (Web|Desktop|Terminal)|claude -p/,`${name}: no other product's scheduling steps`);}
{const t=kitOf('functional','web',{c8:['claude']}).files[SKILL];assert.match(t,/### Web: scheduled tasks/,'an AI with scheduled tasks keeps the steps');}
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
