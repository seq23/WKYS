// The six kit upgrades the owner picked from the 16 Dec 2026 saved-links review (server/kit-upgrades.mjs): the corrections
// log and weekly check, the four operating habits, a one-page build spec at the end of every workflow file, the AI search
// kit, the legal checklist, and (in dashboard-template-test.mjs) no dashboard number without its source.
import assert from 'node:assert/strict';
import {handoffZipFiles,kitFindings} from '../server/handoff-zip.mjs';
import {buyerFamily} from '../server/assessment-structure.mjs';
import {KIT_UPGRADE_SOURCES,legalChecklistFile,aiSearchFile} from '../server/kit-upgrades.mjs';
import {KIT_METHODS} from '../data/kit-methods/index.mjs';
import {readdirSync} from 'node:fs';
import {fixturePublication} from './render-fixture-data.mjs';
import {fixtureKits} from './kit-fixture-kits.mjs';
import {PLAN_OR_KEY,planOrKey,APPROVAL_LINE,FOLDER_LINE,IT_JOB_LINE,ONE_HEAVY_RULE} from '../server/your-setup.mjs';

const {data,answers}=await fixturePublication();
const owner={...answers,daily_how:['own_site']};
const kit=handoffZipFiles(data,owner,{preparedFor:'Brightline Studio (TEST)'});
const f=kit.files,names=Object.keys(f);
assert.deepEqual(kitFindings(f,kit.workflowIds,{rec:kit.rec,technical:kit.technical}),[],'the kit still passes its own tree check');

// 1. Corrections log: a log, the weekly check, a prompt that changes nothing without a yes.
{const c=f['your-ai-system/corrections.md'];assert.ok(c,'corrections log ships');
 assert.match(c,/last 20/);assert.match(c,/3 things I corrected most often/);assert.match(c,/wait for my yes/);assert.match(c,/\| Date \|/);}

// 2. The four habits, with this Blueprint's own owner per workflow and the dashboard's source rule.
{const r=f['governance/run-it-like-a-startup.md'];assert.ok(r,'operating habits ship in governance/');
 for(const h of ['Close every loop','One named owner per outcome','Spec and test before any build','A dashboard that answers questions'])assert.ok(r.includes(h),h);
 for(const id of kit.workflowIds)assert.match(r,new RegExp(`- ${id} — `),id+' has its owner line');
 assert.match(r,/dashboard\//,'names the dashboard when the buyer has one');
 assert.doesNotMatch(r,/\bYC\b|Y Combinator/,'no third-party name in the buyer\'s file');}

// 3. Every workflow file ends with its one-page build spec: what to build, data, who sees what, the test.
for(const id of kit.workflowIds){const n=names.find(x=>x.startsWith(`workflows/${id}-`)),t=f[n];
 const at=t.indexOf('## Build spec (one page)');assert.ok(at>0,n+': build spec');assert.ok(at>t.indexOf('## Steps, settings and prompts'),n+': the spec comes last');
 for(const h of ['### What to build','### Data','### Who sees and approves what','### The test that proves it works'])assert.ok(t.slice(at).includes(h),n+': '+h);
 const spec=data.sections['Build specifications'].find(r=>r.workflow_id===id),acc=data.sections['Acceptance and rollback'].find(r=>r.workflow_id===id);
 if(spec?.system)assert.ok(t.slice(at).includes(spec.system.replace(/\s+/g,' ').trim()),n+': the spec names the system from the publication');
 if(acc?.test)assert.ok(t.slice(at).includes(acc.test.replace(/\s+/g,' ').trim().slice(0,40)),n+': the spec carries the published test');}

// 4. AI search kit: the search bots to allow, the training bots as a separate choice, the test as OAI-SearchBot, the regex.
{const a=f['website/ai-search.md'];assert.ok(a,'business buyer with a site gets website/ai-search.md');
 for(const b of ['OAI-SearchBot','ChatGPT-User','Claude-SearchBot','Claude-User','PerplexityBot','GPTBot','ClaudeBot'])assert.ok(a.includes(b),b);
 assert.match(a,/curl .*-A "Mozilla\/5\.0 AppleWebKit\/537\.36 \(KHTML, like Gecko\); compatible; OAI-SearchBot\/1\.4; \+https:\/\/openai\.com\/searchbot"/);
 assert.match(a,/Source matches regex/);
 const re=a.match(/```\n(\^\(\.\*\\\.\)\?[^\n]+)\n```/)[1],rx=new RegExp(re);
 for(const s of ['chatgpt.com','perplexity.ai','claude.ai','gemini.google.com','copilot.microsoft.com','chat.deepseek.com'])assert.ok(rx.test(s),'regex counts '+s);
 for(const s of ['google','bing.com','notchatgpt.com.evil.example','mail.google.com'])assert.ok(!rx.test(s),'regex does not count '+s);
 for(const u of Object.values(KIT_UPGRADE_SOURCES.sources))assert.match(u,/^https:\/\//);}

// 5. Legal checklist: the six checks, the same text in website/ and governance/, and not legal advice.
{const l=legalChecklistFile();assert.equal(f['website/legal-checklist.md'],l);assert.equal(f['governance/legal-checklist.md'],l);
 for(const k of ['COPPA','Fonts served from your own site','Session recording','CAN-SPAM','Renewal terms right by the pay button','DMCA'])assert.ok(l.includes(k),k);
 assert.equal((l.match(/^- \[ \] /gm)||[]).length,6);assert.match(l,/not legal advice/);}

// START-HERE names the new files.
{const s=f['START-HERE.md'];for(const n of ['your-ai-system/corrections.md','governance/run-it-like-a-startup.md','website/'])assert.ok(s.includes(n),'START-HERE names '+n);}

// No dashboard: the habits page says so without pointing at a missing folder.
{const k=handoffZipFiles(data,{...answers,dash_home:undefined,daily_how:['morning_email']},{}).files;
 assert.ok(!Object.keys(k).some(n=>n.startsWith('dashboard/')));assert.doesNotMatch(k['governance/run-it-like-a-startup.md'],/dashboard\//);}

// A household buyer and a personal kit: the corrections log and the build specs only; no business habits, site or legal files.
for(const [label,a,opts] of [['household',{...answers,buyer_family:'individual',automation_scope:'personal'},{}],['personal lane',answers,{lane:'personal'}]]){
 const k=handoffZipFiles(data,a,opts).files;
 if(label==='household')assert.equal(buyerFamily(a),'personal','fixture reads as a household buyer');
 assert.ok(k['your-ai-system/corrections.md'],label+': corrections log');
 for(const n of ['governance/run-it-like-a-startup.md','governance/legal-checklist.md','website/ai-search.md','website/legal-checklist.md'])assert.ok(!k[n],label+': no '+n);
 assert.ok(Object.entries(k).filter(([n])=>n.startsWith('workflows/')).every(([,t])=>t.includes('## Build spec (one page)')),label+': build specs');}

// 8. Kit methods (her ruling 19 Dec 2026): every file in data/kit-methods/ is listed and well formed; a business buyer gets
// each method as a skill with its rule in all three platform files; ads only when they run ads; rival pages only where
// comparisons are allowed; a household or personal kit gets none.
{const files=readdirSync(new URL('../data/kit-methods/',import.meta.url)).filter(n=>n.endsWith('.mjs')&&n!=='index.mjs').map(n=>n.slice(0,-4)).sort();
 assert.deepEqual(KIT_METHODS.map(m=>m.id).sort(),files,'every method file is listed in data/kit-methods/index.mjs, under its own file name');
 for(const m of KIT_METHODS){assert.ok(['business','personal','all'].includes(m.for),m.id+': for');assert.match(m.rule,/^- \*\*/,m.id+': one rule bullet');assert.ok(m.title&&m.skill.startsWith('# '),m.id+': title and skill');}
 const skill=(k,id)=>k[`your-ai-system/skills/${id}/SKILL.md`];
 for(const id of ['builder-reviewer','expert-panel','legal-floor-growth-copy','rival-facts'])assert.ok(skill(f,id),'business kit ships '+id);
 assert.ok(!skill(f,'ads'),'no ads skill for a buyer who runs no ads');
 for(const n of ['CLAUDE.md','AGENTS.md','GEMINI.md']){const t=f['your-ai-system/'+n];assert.match(t,/## Your methods/,n);for(const m of KIT_METHODS.filter(m=>m.id!=='ads'&&m.id!=='site-proof'))assert.ok(t.includes(m.rule),n+' carries the '+m.id+' rule');}
 const lf=skill(f,'legal-floor-growth-copy');
 assert.ok(lf.includes(answers.v2.biz_customers),'the switch reason starts from their own answer');
 assert.match(lf,/not answered yet: AI, ask me which 1 to 3 competitors/,'a blank answer becomes an interview line');
 assert.match(lf,/promo code/);assert.match(lf,/not affiliated with/);assert.doesNotMatch(lf,/<!--|\{\{/,'no markers or placeholders left');
 assert.match(f['website/website-skill/SKILL.md'],/skills\/legal-floor-growth-copy/,'the website skill points at the method');
 assert.match(f['START-HERE.md'],/your-ai-system\/skills\//,'START-HERE names the methods');
 const ads=handoffZipFiles(data,{...answers,v2:{...answers.v2,ads_run:'yes_me',ads_platforms:['google','meta']}},{}).files;
 assert.match(skill(ads,'ads'),/Google, Meta/,'ads skill fills their platforms');assert.ok(ads['your-ai-system/CLAUDE.md'].includes(KIT_METHODS.find(m=>m.id==='ads').rule));
 {const k=handoffZipFiles(data,{...answers,v2:{...answers.v2,ref_example:'https://example.com/launch-ad?utm_source=x&ref=abc',site_competitors:[{url:'https://rival.example/pricing?aff_id=9#plans'}]}},{});
  assert.deepEqual(kitFindings(k.files,k.workflowIds,{rec:k.rec,technical:k.technical}),[],'a tracking or referral link they typed never refuses the kit');
  const t=skill(k.files,'legal-floor-growth-copy');assert.ok(t.includes('https://example.com/launch-ad\n')&&t.includes('https://rival.example/pricing'),'their links print, without the tail');
  assert.doesNotMatch(t,/utm_source|aff_id|ref=abc/);}
 assert.match(lf,/not answered yet: AI, ask me for a link to an ad, page or offer I admire/,'no example given: their AI asks');
 const reg=handoffZipFiles(data,{...answers,v2:{...answers.v2,c7b:['sec_adviser']}},{}).files;
 assert.match(skill(reg,'rival-facts'),/## 2\. Set up rival-facts\.md/,'a regulated buyer still keeps rival facts for their own decisions');assert.doesNotMatch(skill(reg,'rival-facts'),/Using the facts in public/,'but never publishes them');
 assert.doesNotMatch(skill(reg,'legal-floor-growth-copy'),/promo code|not affiliated/,'a regulated buyer gets no rival pages');
 assert.match(skill(f,'rival-facts'),/Using the facts in public/);assert.match(skill(f,'rival-facts'),/Interview first/);
 assert.match(lf,/## 4\. Switch-reason check/);assert.match(lf,/grow\/growth-moves\.md/);
 assert.match(f['your-ai-system/CLAUDE.md'],/interview me first/,'their AI interviews before setting a method up');
 assert.match(skill(reg,'legal-floor-growth-copy'),/## 2\. The legal floor/,'the legal floor still ships');
 assert.doesNotMatch(reg['website/website-skill/SKILL.md']||'',/promo code/,'nor a rival-page step in the website skill');
 for(const [label,a,opts] of [['household',{...answers,buyer_family:'individual',automation_scope:'personal'},{}],['personal lane',answers,{lane:'personal'}]]){
  const k=handoffZipFiles(data,a,opts).files;assert.ok(!Object.keys(k).some(n=>n.includes('/skills/')&&KIT_METHODS.some(m=>m.for!=='all'&&n.includes(m.id))),label+': no business-only methods');
  assert.ok(skill(k,'night-shift'),label+': night shift is for everyone');
  assert.ok(!k['your-ai-system/CLAUDE.md'].includes(KIT_METHODS.find(m=>m.id==='builder-reviewer').rule),label);}}

// No affiliate links, nothing from the owner's own accounts, in any new file.
for(const t of [aiSearchFile(),legalChecklistFile(),f['your-ai-system/corrections.md'],f['governance/run-it-like-a-startup.md']])
 assert.doesNotMatch(t,/[?&](ref|aff[a-z_]*|via)=|utm_source=|@wekeepyouspry|seq23/i);

console.log('KIT_UPGRADES_TEST_PASS: kit methods routed (business, ads, regulated, household); corrections log, four habits with named owners, a build spec at the end of every workflow, AI search kit, legal checklist in website/ and governance/; household and personal kits get only the first and third');

// A business of one has no team (read, 28 Dec 2026).
{assert.match(legalChecklistFile(),/by you, your team or an AI/);assert.match(legalChecklistFile({alone:true}),/by you or an AI\./);
 const {kitUpgrades}=await import('../server/kit-upgrades.mjs');
 const {files:made}=kitUpgrades({approved:{sections:{}},answers:{c1:'solo'},p:{v:{solo:true}},files:{},ctx:{}});
 assert.doesNotMatch(made['governance/legal-checklist.md'],/your team/,'the kit passes the buyer\'s own case through');}
{const {runItFile}=await import('../server/kit-upgrades.mjs');
 assert.doesNotMatch(runItFile({p:{v:{solo:true}}}),/Your owners:/,'no ranked order: the owner list is left out, never a crash');
 assert.match(runItFile({p:{order:['W1'],names:{W1:'Client lists'},acceptance:{W1:{owner:'You'}}}}),/Your owners:\n\n- W1 — Client lists\. Owner: You\./);}
console.log('kit: a business of one is never given a team');

// Slow computer, which job runs where, and no scheduled job acting alone: each buyer group reads only its own part.
{const set=o=>a=>({...a,...o,v2:{...a.v2,...o}}),open={c7a:{},c7b:['none']};
 const kitOf=async(buyer,o={},lane)=>{const {kits}=await fixtureKits(buyer,{amend:set(o)});return (lane?kits.find(k=>k.lane===lane):kits[0]).files;};
 const lean=k=>k['RUN-LEAN.md'],where=k=>k['RUN-WHERE.md'];
 const all=k=>Object.entries(k).filter(([n])=>/\.(md|mdc|txt)$/.test(n)).map(([,t])=>String(t)).join('\n');
 const rules=k=>['your-ai-system/CLAUDE.md','your-ai-system/AGENTS.md','your-ai-system/GEMINI.md'].map(n=>k[n]);
 const boxes=k=>['your-ai-system/chatgpt-instructions.txt','your-ai-system/gemini-gem.txt'].map(n=>k[n]);
 const night=k=>k['your-ai-system/skills/night-shift/SKILL.md'];
 const desk=k=>night(k).split('### Desktop app: scheduled tasks on your computer')[1]?.split('\n### ')[0];
 const SLOW=/If your computer slows down/,HEAVY=/one heavy job at a time/i,TEST_ROW=/Tests code you are building \| GitHub/,GUARD=/\*\*Guard any job on (your company's )?GitHub Actions/;
 // Every kit that offers a scheduled task says how to stop it acting alone, and the two pages share one plan-or-key sentence.
 const safe=(k,label,{plan=true}={})=>{
  assert.ok(where(k).includes(APPROVAL_LINE),label+': approval line in RUN-WHERE');
  assert.equal(where(k).includes(PLAN_OR_KEY),plan,label+': plan-or-key in RUN-WHERE');
  assert.equal(lean(k).includes(PLAN_OR_KEY),plan,label+': plan-or-key in RUN-LEAN');
  assert.ok(night(k).includes('### Web: scheduled tasks')&&night(k).includes(APPROVAL_LINE),label+': approval line in night shift');
  assert.ok(night(k).indexOf(APPROVAL_LINE)<night(k).indexOf('\n1. ',night(k).indexOf('### Web: scheduled tasks')),label+': the line comes before the steps');
  // The desktop steps point a task at a folder, so they carry the approval setting and the folder warning before step 1.
  assert.ok(desk(k),label+': desktop section');
  for(const want of [APPROVAL_LINE,FOLDER_LINE])assert.ok(desk(k).split('\n1. ')[0].includes(want),label+': desktop says it before the steps');
  assert.match(desk(k),/While the task runs on your computer, a permission prompt/,label);assert.doesNotMatch(desk(k),/will stop the task/,label+": a cloud run does not stop for approval");
  assert.match(APPROVAL_LINE,/Manually approve/);assert.match(FOLDER_LINE,/without asking you, even on Manual/);assert.match(FOLDER_LINE,/copies, never the only original/);
  assert.match(night(k),/pause the scheduled task/,label);assert.doesNotMatch(night(k),/pause or delete/i,label+': switched off, never deleted');};

 // A solo on a Mac: the Mac check only, the table, the rule in every platform file and both short boxes.
 {const k=await kitOf('buyer-solo',{...open,i2_computer:'mac'});
  assert.match(lean(k),SLOW);assert.match(lean(k),/on a Mac, open Activity Monitor/);assert.doesNotMatch(lean(k),/on a PC/);
  assert.match(lean(k),/support\.apple\.com/);assert.doesNotMatch(lean(k),/support\.microsoft\.com/);
  assert.match(lean(k),/turn it off and keep its instructions/);assert.doesNotMatch(lean(k),/usage limits that reset/);
  assert.match(where(k),/\| Needs files on your computer \|/);assert.match(where(k),/wait for my yes/);assert.doesNotMatch(where(k),TEST_ROW,'no test row for a buyer who builds no code');
  assert.doesNotMatch(lean(k),GUARD);assert.match(where(k),/checked 28 December 2026/);assert.match(where(k),/concurrency group/);assert.doesNotMatch(where(k),/2,000/);
  assert.match(where(k),/docs\.github\.com\/en\/billing/);
  for(const t of rules(k))assert.ok(t.includes(ONE_HEAVY_RULE),'the rule reaches the platform file');
  assert.ok(where(k).includes(FOLDER_LINE),'the folder warning sits under the table');
  assert.ok(where(k).indexOf(FOLDER_LINE)>where(k).indexOf('| The job |'));
  assert.match(where(k),/\| Needs no private files, email or records,/);assert.match(where(k),/family, employee, investor or portfolio-company records \|/);
  assert.match(where(k),/turn on "Keep computer awake"/);assert.match(where(k),/code\.claude\.com\/docs\/en\/desktop-scheduled-tasks/);
  assert.match(where(k),/After your yes, say: "Set up the jobs on my computer\."/);
  for(const t of boxes(k)){assert.match(t,/One heavy job at a time\./);assert.match(t,/Each reply:/,'the reply rule is not pushed out');assert.ok(t.length<=1500);}
  safe(k,'solo mac');}
 // A PC owner: the PC check only.
 {const k=await kitOf('buyer-solo',{i2_computer:'pc'});
  assert.match(lean(k),/on a PC, press Ctrl\+Shift\+Esc/);assert.doesNotMatch(lean(k),/on a Mac|support\.apple\.com/);
  // Their records are not cleared for a hosted runner: it stays on their computer.
  assert.match(where(k),/never go to a hosted runner/);assert.doesNotMatch(where(k),/ANTHROPIC_API_KEY/);safe(k,'solo pc');}
 // Computer not said (an owner, and a multi-venture buyer): both checks, and the spending cap.
 for(const buyer of ['buyer-owner','buyer-multi-venture']){const k=await kitOf(buyer);
  assert.match(lean(k),/on a Mac/,buyer);assert.match(lean(k),/on a PC/,buyer);assert.match(lean(k),/monthly spending limit/,buyer);
  assert.match(lean(k),/If a job runs on an API key, set these before its first run/,buyer+': the guards a job needs before its first run');safe(k,buyer);}
 // A buyer who builds with code: the test row and the GitHub guards, unless their records keep them off hosted runners.
 {const k=await kitOf('buyer-solo',{...open,ai_mode:'terminal',c14:'zero',c14_exact:''});assert.match(where(k),TEST_ROW);assert.doesNotMatch(where(k),/## Only if no computer stays on/);
  assert.match(lean(k),/Stop usage when budget limit is reached/,'the test row never prints without a spending stop');assert.match(lean(k),/\*\*Guard any job on GitHub Actions\.\*\*/);assert.match(lean(k),/--max-turns/);
  const locked=await kitOf('buyer-solo',{ai_mode:'terminal'});assert.doesNotMatch(where(locked),TEST_ROW,'locked records: no hosted runner for tests');
  const pe=await kitOf('buyer-pe',{ai_mode:'terminal'});assert.doesNotMatch(where(pe),TEST_ROW,'a portfolio company\'s files stay in its own system');}
 // Inside a company: a line for IT, no computer advice anywhere, no table.
 for(const buyer of ['buyer-functional','buyer-champion','buyer-division','buyer-ai-leader','buyer-technology']){const k=await kitOf(buyer);
  assert.ok(where(k).includes(IT_JOB_LINE),buyer+': the IT line');assert.match(lean(k),/usage limits that reset/,buyer);assert.doesNotMatch(all(k),SLOW,buyer);assert.doesNotMatch(all(k),HEAVY,buyer);assert.doesNotMatch(where(k),/\| The job \||hosted runner|ANTHROPIC_API_KEY/,buyer);
  // An approved AI with no scheduled tasks of its own (the fixture AI leader) is not told the plan pays for them.
  const want=buyer==='buyer-ai-leader'?planOrKey({noSchedule:true}):PLAN_OR_KEY;assert.ok(lean(k).includes(want)&&where(k).includes(want),buyer+': the same sentence in both pages');}
 assert.notEqual(planOrKey({noSchedule:true}),PLAN_OR_KEY);assert.doesNotMatch(planOrKey({noSchedule:true}),/scheduled task/);
 {const k=await kitOf('buyer-technology');assert.match(lean(k),/\*\*Guard any job on your company's GitHub Actions\.\*\*/);assert.doesNotMatch(where(k),TEST_ROW);}
 // A phone or a Chromebook: scheduled tasks and the approval setting, nothing about a computer.
 // Their scheduled tasks run in the vendor's cloud, so a buyer with regulated or personal records reads the limit on the page.
 const RECORDS=/Regulated and personal records never go into a scheduled task/;
 for(const o of [{i2_computer:'none'},{device:'chromebook'}]){const k=await kitOf('buyer-solo',o),label=JSON.stringify(o);
  assert.doesNotMatch(all(k),SLOW,label);assert.doesNotMatch(all(k),HEAVY,label);assert.doesNotMatch(where(k),/\| The job \|/,label);safe(k,label);
  assert.match(where(k),RECORDS,label);assert.match(where(k),/turn on its notification/,label);assert.doesNotMatch(where(k),/email to you each morning/,label);
  assert.match(where(k),/https:\/\/claude\.ai\/scheduled-task/,label);
  assert.doesNotMatch(where(await kitOf('buyer-solo',{...open,...o})),RECORDS,label+': no records, no records line');}
 // Personal: the short version, no business words.
 for(const [buyer,lane] of [['buyer-individual',''],['buyer-combined','personal']]){const k=await kitOf(buyer,{},lane);
  assert.match(lean(k),SLOW,buyer);assert.doesNotMatch(lean(k),/\*\*If your computer slows down|Activity Monitor|API key/,buyer+': the short version');
  assert.doesNotMatch(where(k),/API key/,buyer);assert.ok(where(k).includes(APPROVAL_LINE),buyer);
  assert.equal(/Your work jobs go first/.test(lean(k)),buyer==='buyer-combined',buyer+': only a buyer with both kits is told which comes first');}
 // A private equity operating partner works in a portfolio company's systems: a named owner per scheduled job.
 {assert.ok(where(await kitOf('buyer-pe')).includes(IT_JOB_LINE),'pe: the IT line');assert.ok(!where(await kitOf('buyer-owner')).includes(IT_JOB_LINE),'an owner has no IT team');}
 console.log('KIT_SETUP_GROUPS_PASS: own Mac, own PC, computer not said, builds with code, inside company, phone, Chromebook, personal');}

// No check refuses a paying customer's kit over ordinary wording: the sentence goes into every plan field and a kit comes out.
{const phrase='Run one heavy job at a time on the press.';
 for(const buyer of ['buyer-functional','buyer-champion','buyer-division','buyer-ai-leader','buyer-technology','buyer-solo']){let fields=0;
  const {kits}=await fixtureKits(buyer,{change:d=>{const feed=v=>typeof v==='string'?(v.length>25?(fields++,v+' '+phrase):v):Array.isArray(v)?v.map(feed):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,feed(x)])):v;d.sections=feed(d.sections);return d;}});
  assert.ok(fields>100,buyer+': plan fields fed');
  assert.ok(Object.values(kits[0].files).some(x=>String(x).includes(phrase)),buyer+': the sentence reached the kit');}
 console.log('KIT_PLAN_WORDING_PASS: an ordinary sentence in every plan field never refuses a kit');}
