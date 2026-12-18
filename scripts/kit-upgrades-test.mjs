// The six kit upgrades the owner picked from the 16 Dec 2026 saved-links review (server/kit-upgrades.mjs): the corrections
// log and weekly check, the four operating habits, a one-page build spec at the end of every workflow file, the AI search
// kit, the legal checklist, and (in dashboard-template-test.mjs) no dashboard number without its source.
import assert from 'node:assert/strict';
import {handoffZipFiles,kitFindings} from '../server/handoff-zip.mjs';
import {buyerFamily} from '../server/assessment-structure.mjs';
import {KIT_UPGRADE_SOURCES,legalChecklistFile,aiSearchFile} from '../server/kit-upgrades.mjs';
import {fixturePublication} from './render-fixture-data.mjs';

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

// No affiliate links, nothing from the owner's own accounts, in any new file.
for(const t of [aiSearchFile(),legalChecklistFile(),f['your-ai-system/corrections.md'],f['governance/run-it-like-a-startup.md']])
 assert.doesNotMatch(t,/[?&](ref|aff[a-z_]*|via)=|utm_source=|@wekeepyouspry|seq23/i);

console.log('KIT_UPGRADES_TEST_PASS: corrections log, four habits with named owners, a build spec at the end of every workflow, AI search kit, legal checklist in website/ and governance/; household and personal kits get only the first and third');
