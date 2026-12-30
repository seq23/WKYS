// The Bring Your Own AI handoff as a zip (owner's asks, 11 Dec 2026: "that file needs step by step instructions for
// setting it up on web desktop or terminal cli", "We can deliver a handoff zip if needed it doesn't have to be relegated
// to 1 page", "Our blueprint ... gives our customers the handoff for their own LLM to set up the config for everything").
// Built only from the verified publication and the buyer's intake, through renderLLMHandoff's own parts: no model call,
// no second wording of the plan. Customer-private: served only by the signed-in export route.
import {legalGateIn} from './decided-fills.mjs';
import {DASHBOARD_TEMPLATE} from './dashboard-template.mjs';
import {oneCheckRows} from './plan-facts.mjs';
import {renderLLMHandoff,AI_WORKS,OPEN_WORK,workflowWaits,COMPACT_MAX,firstSteps} from './assessment-llm-handoff.mjs';
import {storedZip} from './assessment-exports.mjs';
import {sheetFiles} from './sheet-xlsx.mjs';
import {buyerFamily} from './assessment-structure.mjs';
import {newToolsFromSections} from './assessment-financial.mjs';
import {line} from './line-sets.mjs';
import {buyerSourceCitations} from './buyer-voice.mjs';
import {APPROVER,LIST_TITLE} from './approver.mjs';
import {blueprintIdText} from './blueprint-notices.mjs';
import {isCombined,laneData,laneAnswers,assertNoPersonalInBusiness,PERSONAL_ANSWER} from './blueprint-lanes.mjs';
import {dashboardPage} from './module-frames.mjs';
import {listItems,approverList,approverLines,approverIntro} from './card-parts.mjs';
import {kitUpgrades,kitMethods} from './kit-upgrades.mjs';
import {agentPick} from './agent-type.mjs';
import {agentPack,AGENT_FILE,HELPER_FILE} from './agent-pack.mjs';
import {keepItSafe,SAFE_FILE,IT_ASK} from './keep-it-safe.mjs';
import {teamMessage,TEAM_FILE,TEAM_LINE} from './team-message.mjs';

// Every click path and command in your-ai-system/ was read on these vendor pages on this date (brief rule: never invent a menu
// name; a step no official page confirmed is written generically and listed in the PR's ## Not built).
export const VENDOR_DOCS={checked:'2026-12-11',sources:{
 chatgpt_projects:'https://help.openai.com/en/articles/10169521-projects-in-chatgpt',
 chatgpt_desktop:'https://help.openai.com/en/articles/20001276-moving-to-the-new-chatgpt-desktop-app',
 chatgpt_mac:'https://help.openai.com/en/articles/9275200-chatgpt-desktop-app',
 claude_projects:'https://support.claude.com/en/articles/9519177-how-can-i-create-and-manage-projects',
 claude_desktop:'https://support.claude.com/en/articles/10065433-installing-claude-desktop',
 claude_code:'https://code.claude.com/docs/en/setup',
 claude_code_memory:'https://code.claude.com/docs/en/memory',
 gemini_skills:'https://support.google.com/gemini/answer/17094296',
 gemini_transition:'https://support.google.com/gemini/answer/18560919',
 gemini_gems:'https://support.google.com/gemini/answer/15146780',
 gemini_cli:'https://github.com/google-gemini/gemini-cli',
 gemini_cli_context:'https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/gemini-md.md',
 antigravity_download:'https://antigravity.google/download',
 antigravity_install:'https://antigravity.google/docs/install/',
 codex_cli:'https://github.com/openai/codex',
 codex_agents_md:'https://learn.chatgpt.com/docs/agent-configuration/agents-md',
 cursor_download:'https://cursor.com/download',
 cursor_rename:'https://cursor.com/grok-4-5',
 // Cursor's own rules page; it redirects to the renamed docs (opened and loaded 12 Dec 2026).
 cursor_rules:'https://cursor.com/docs/context/rules',
 // Added 29 Dec 2026 (her ask: "list the major ai"): Microsoft's, AWS's and xAI's own pages, read that day.
 copilot_notebooks:'https://support.microsoft.com/en-us/microsoft-365-copilot/get-started-with-microsoft-365-copilot-notebooks',
 copilot_instructions:'https://support.microsoft.com/en-us/microsoft-365-copilot/provide-custom-instructions-for-your-microsoft-365-copilot-notebook',
 copilot_license:'https://support.microsoft.com/en-us/microsoft-365-copilot/how-copilot-chat-works-with-and-without-a-microsoft-365-copilot-license',
 bedrock_access:'https://docs.aws.amazon.com/bedrock/latest/userguide/model-access.html',
 bedrock_playgrounds:'https://docs.aws.amazon.com/bedrock/latest/userguide/playgrounds.html',
 bedrock_logging:'https://docs.aws.amazon.com/bedrock/latest/userguide/model-invocation-logging.html',
 bedrock_documents:'https://docs.aws.amazon.com/bedrock/latest/APIReference/API_runtime_DocumentBlock.html',
 bedrock_regions:'https://docs.aws.amazon.com/bedrock/latest/userguide/cross-region-inference.html',
 grok_projects:'https://grok.com/project'},
 read_on:Object.fromEntries(['copilot_notebooks','copilot_instructions','copilot_license','bedrock_access','bedrock_playgrounds','bedrock_logging','bedrock_documents','bedrock_regions','grok_projects'].map(k=>[k,'2026-12-29']))};
export const ONE_FILE='everything-in-one.txt';
// The three setup modes (frozen v7 design PD156). Every setup guide ships all three, the buyer's recommended mode first.
export const MODES=Object.freeze([
 {id:'web',title:'Web',what:'clicks in your browser, with your AI on the web',good:'nothing to install; works on any computer, a work laptop included; the gentlest start',cost:'more clicks and copy-paste between tabs; files you share are uploaded to the AI provider; the least automation'},
 {id:'desktop',title:'Desktop app',what:'the Claude or ChatGPT desktop app, with its connectors',good:'the AI can reach your files and approved tools, so less copy-paste; still no commands to type',cost:'installed on one computer; permissions and connectors to manage; company IT may block it'},
 {id:'terminal',title:'Terminal',what:'Claude Code, Codex CLI or Gemini CLI, and the Cursor editor',good:'fastest: your AI agent does the setup steps from one ready-to-paste prompt file while you approve each step; repeatable',cost:'a learning curve and an install; an agent can change or delete things, so the four safety lines apply'}]);
export const MODE_HEADING=Object.fromEntries(MODES.map(m=>[m.id,`## ${m.title} mode`]));
export const TERMINAL_SAFETY=Object.freeze(['terminal_safety_approve','terminal_safety_no_keys','terminal_safety_empty_folder','terminal_safety_read_deletes'].map(line));
import {INSIDE_COMPANY_TYPES as INSIDE} from '../assets/intake-v2.js'; // the one inside list
import {setupFacts,ruleBlock,compactRules,interviewParts,gatherItems,gatherMinutes,gatherFirstPage,yourSetupPage,runWherePage,setupFindings,usesGitHub,slowComputer,ownComputer,planOrKey,noComputerQuestion} from './your-setup.mjs';
import {pickRows,pickSection,pickList} from './kit-picks.mjs';
import {bossNote,BOSS_NOTE_FILE} from './boss-note.mjs';
import {hasOvernightSetup} from '../data/kit-methods/night-shift.mjs';
const AI_MODE={browser:'web',web:'web',desktop:'desktop',terminal:'terminal',code_editor:'terminal',not_yet:'web',you_decide:'web'};
// PD156: code recommends the mode. "Not yet", "you decide" and no answer mean web; a technology buyer is offered terminal
// first (PD120); an inside-company buyer gets a mode their IT allows (it_modes; "not sure" or no answer means web).
export function recommendMode(answers={}){
 const family=buyerFamily(answers),said=AI_MODE[String(answers.ai_mode||'').toLowerCase()]||null;
 let mode=said||(family==='technology'?'terminal':'web');
 if(INSIDE.includes(family)){
  // Not yet asked (no it_modes): the type's own default, with the other modes marked for IT. "Not sure": web.
  const said_it=(Array.isArray(answers.it_modes)?answers.it_modes:[answers.it_modes]).filter(v=>v!=null&&v!=='');
  const allowed=new Set(said_it.map(v=>AI_MODE[String(v).toLowerCase()]).filter(Boolean));
  if(said_it.length&&!allowed.has(mode))mode=allowed.size?MODES.find(m=>allowed.has(m.id)).id:'web';
  return {mode,inside:true,allowed:allowed.size?allowed:new Set([mode])};
 }
 return {mode,inside:false,allowed:new Set(MODES.map(m=>m.id))};
}
// Desktop and terminal modes are Claude's, ChatGPT's and Gemini's own tools. An inside buyer whose company runs a platform
// without them (Bedrock, Copilot, Grok) is never sent to them by default (29 Dec 2026: a Bedrock-only company was
// recommended Claude Code, Codex, Gemini and Cursor, and its IT request called them approved). The buyer's own choice stands.
const OWN_TOOLS={Claude:/Claude/,ChatGPT:/ChatGPT|Codex/,Gemini:/Gemini/},NO_OWN_TOOLS=['Amazon Bedrock','Copilot','Grok'];
export function modeForAi(rec,answers={},ai=null){
 const said=AI_MODE[String(answers.ai_mode||'').toLowerCase()],picked=[answers.it_modes].flat().filter(v=>v!=null&&v!=='');
 if(!rec.inside||said||!NO_OWN_TOOLS.includes(ai?.name)||(picked.length&&!rec.allowed.has('web')))return rec;
 return {...rec,mode:'web',allowed:picked.length?rec.allowed:new Set(['web'])};
}
const modeOrder=rec=>[rec.mode,...MODES.map(m=>m.id).filter(m=>m!==rec.mode)];
const itNote=(rec,m)=>rec.inside&&!rec.allowed.has(m)?`\n\n**This mode ${line('it_mode_needs_ok')}** before you use it on a work computer. Your IT request (ready-to-send/it-security-request.md) names it.`:'';

// The private dashboard (PD118 case a, PD120, PD121, PD153, PD156): the template files from templates/dashboard/ and
// dashboard/SETUP.md in all three modes, the buyer's recommended mode first. Case a only: an inside-company buyer uses
// the company's own tools (cases b, c, f), a phone or tablet path has no page (case e), and the personal kit follows
// PD125. Web and desktop steps are clicks only: no shell, git or wrangler words; those live only in the terminal guide.
export function dashboardFiles(rec,answers={},lane=''){
 const d=String(answers.device||'').toLowerCase(),phone=/tablet|ipad|phone/.test(d)||answers.i2_computer==='none';
 if(rec.inside||phone||lane==='personal'||!dashboardPage(answers))return {};
 const files=Object.fromEntries(Object.entries(DASHBOARD_TEMPLATE).map(([k,v])=>['dashboard/'+k,v]));
 const clicks=[
  '### 6a. Make your private copy of the files (about 10 minutes)',
  '1. Sign in to GitHub. Choose **New repository**, name it `my-dashboard`, and pick **Private**.',
  '2. On the new repository, choose **Add file → Upload files**, then drag in everything inside this kit\'s `dashboard/` folder (not the folder itself). Choose **Commit changes**.',
  '3. Under **Settings → Code security**, switch on **Secret scanning** and **Push protection**.',
  '### 6b. Make the database and the store (about 10 minutes)',
  '1. Sign in to Cloudflare. Go to **Storage & databases → D1**, choose **Create**, and name it `my-dashboard`. Copy its **Database ID**.',
  '2. Open the database\'s **Console**, paste the whole of `schema.sql`, and run it.',
  '3. Go to **Storage & databases → KV**, create a namespace called `my-dashboard-latest`, and copy its **ID**.',
  '4. Back in GitHub, open the settings file in the top folder (the one ending `.jsonc`), choose the pencil icon, and paste the two IDs where it says `REPLACE_WITH_YOUR_D1_DATABASE_ID` and `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`. Choose **Commit changes**. This is the only edit you make.',
  '### 6c. Put the page online, behind your login (about 20 minutes)',
  '1. In Cloudflare, go to **Workers & Pages → Create → Import a repository**, connect GitHub to the `my-dashboard` repository only, and deploy.',
  '2. Under the Worker\'s **Settings → Domains & Routes**, add the custom domain `founder.` followed by your own domain (your domain must already be on Cloudflare).',
  '3. Go to **Zero Trust → Access → Applications**, add a **Self-hosted** application for that same address, and allow only your own email with **One-time PIN**. Copy the application\'s **AUD tag** and your team domain (it ends in `cloudflareaccess.com`).',
  '4. In the Worker\'s **Settings → Variables and Secrets**, add `TEAM_DOMAIN` (your team domain, starting `https://`) and `POLICY_AUD` (the AUD tag), each as a secret.',
  '### 6d. Check it is private (about 5 minutes)',
  '1. In the Worker\'s **Settings → Domains & Routes**, check that the workers.dev address and **Preview URLs** both show **Disabled**.',
  '2. Open your dashboard address in a private browser window: you must be asked for your email and a one-time PIN before you see anything. If the page opens without that, stop and turn the Worker off until the Access step is fixed.'].join('\n\n');
 const body={
  web:`Use your AI on the web beside these steps: paste a step in and ask it to explain anything unclear. Every step is a click; there is nothing to install.\n\n${clicks}`,
  desktop:`Open the Claude or ChatGPT desktop app and give it this kit's \`dashboard/\` folder, so it can read the files with you and check each value you paste. The steps are the same clicks; the app saves you the copy-paste.\n\n${clicks}`,
  terminal:[TERMINAL_SAFETY.map(l=>'- '+l).join('\n'),
   'Open Claude Code, Codex CLI or Gemini CLI in a new, empty folder that holds a copy of this kit\'s `dashboard/` folder, and paste the whole of `dashboard/terminal-mode/SETUP-PROMPT.md`. Your agent runs these steps; you approve each one. The Cloudflare login, the Access application and the domain stay your own clicks (steps 6c.2 and 6c.3 above, in web mode).',
   '```\nnpm install\nnpx wrangler login\nnpx wrangler d1 create my-dashboard\nnpx wrangler kv namespace create my-dashboard-latest\n# paste the two ids into wrangler.jsonc\nnpx wrangler d1 execute my-dashboard --remote --file=schema.sql\nnpx wrangler deploy\nnpx wrangler secret put TEAM_DOMAIN\nnpx wrangler secret put POLICY_AUD\nnode verify.mjs https://founder.<your domain> https://my-dashboard.<your subdomain>.workers.dev\n```',
   '`verify.mjs` passes only when the page, a page file and the numbers are refused without your login, and the workers.dev address does not serve the page. If you used a deploy token, delete it now.'].join('\n\n')};
 files['dashboard/SETUP.md']=['# Your private dashboard','One page with your daily numbers, on your own domain, behind your own login. It runs on your own Cloudflare and GitHub accounts (free plans); we never hold a copy or a key.',
  `Recommended for you: **${MODES.find(m=>m.id===rec.mode).title} mode**. The other two modes follow it.`,
  ...modeOrder(rec).map(m=>`${MODE_HEADING[m]}\n\n${body[m]}${itNote(rec,m)}`)].join('\n\n')+'\n';
 files['dashboard/terminal-mode/SETUP-PROMPT.md']=['# Set up my private dashboard',TERMINAL_SAFETY.map(l=>'- '+l).join('\n'),
  'You are setting up my private dashboard from the files in this folder (wrangler.jsonc, src/worker.js, public/, schema.sql, verify.mjs). Follow the Terminal mode steps in SETUP.md one at a time. Before each command, say what it does. If PLAN.md says Pace: step by step, wait for my yes; if Pace: fast, keep going, but a delete, a payment or an account change always waits for my yes. Never ask me for a password, a two-step code or a key in this chat: I enter secrets myself when wrangler asks. I make the Cloudflare login, the Access application and the domain myself. When it is deployed, run verify.mjs and show me every line it prints. Stop at the first failure.'].join('\n\n')+'\n';
 return files;
}
// The per-tool guides of the AI system kit, in their mode folders (the nine vendor paths checked on VENDOR_DOCS.checked).
export const SETUP_PATHS=[
 ['web/chatgpt','web','ChatGPT in a browser','about 10 minutes'],['web/claude','web','Claude in a browser','about 10 minutes'],['web/gemini','web','Gemini in a browser','about 10 minutes'],
 ['web/copilot','web','Microsoft 365 Copilot in a browser','about 10 minutes'],['web/grok','web','Grok in a browser','about 10 minutes'],
 ['web/bedrock','web','Amazon Bedrock in the AWS console','about 15 minutes'],['web/any-ai','web','Any other AI','about 10 minutes'],
 ['desktop/chatgpt','desktop','ChatGPT desktop app (Mac or Windows)','about 15 minutes'],['desktop/claude','desktop','Claude desktop app (Mac or Windows)','about 15 minutes'],
 ['terminal-mode/claude-code','terminal','Claude Code in a terminal','about 20 minutes'],['terminal-mode/gemini-cli','terminal','Gemini CLI or Antigravity CLI in a terminal','about 20 minutes'],
 ['terminal-mode/codex-cli','terminal','Codex CLI in a terminal','about 20 minutes'],['terminal-mode/cursor','terminal','Cursor (desktop editor)','about 20 minutes']];
const AI='your-ai-system';
// Ready-to-send records ("For your situation") get their own file so the person who sends them can find them.
const READY={ready_text:'Ready to send',team_note:'A note to your team',approval_request:'The approval request',exec_sponsor_memo:'Executive sponsor memo',dept_head_brief:'Department head alignment brief',sponsor_pitch:'Pitch to your sponsor',it_precheck:'IT and security pre-check'};
const slug=(v,n=40)=>String(v||'').normalize('NFKD').replace(/[^\x00-\x7f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,n).replace(/-+$/,'');
export const companySlug=company=>String(company||'').normalize('NFKD').replace(/[^\x00-\x7f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/,'');
export const handoffZipName=(company,lane='')=>lane?`kit-${lane}.zip`:`SPRY-AI-Kit-${companySlug(company)||'Blueprint'}.zip`;
const paras=t=>String(t||'').split('\n').map(l=>l.trimEnd()).join('\n\n').replace(/\n{3,}/g,'\n\n');
const steps=list=>list.map((s,i)=>`${i+1}. ${s}`).join('\n');
// A guide added later carries the day its pages were read (VENDOR_DOCS.read_on), never the first batch's date.
const dayOf=k=>new Date((VENDOR_DOCS.read_on?.[k]||VENDOR_DOCS.checked)+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const sources=keys=>`Steps checked against the vendors' own help pages on ${dayOf(keys[0])}:\n${keys.map(k=>`- ${VENDOR_DOCS.sources[k]}`).join('\n')}\nMenus change. If a button is not where a step says, look for the same word nearby, or use another guide in ${AI}/.`;
const safetyBlock=()=>`**Safety lines for terminal mode. Keep them in front of you:**\n\n${TERMINAL_SAFETY.map(l=>`- ${l}`).join('\n')}`;

function guides(p){
 const first=`Start with ${p.start}.`,label=`${p.company||'Our'} AI Blueprint${p.lane?` (${p.lane})`:''}`;
 // A combined buyer's two kits go into two accounts (PD87, PD88): each guide says which one.
 const who=p.lane==='personal'?' with your personal account, not the one you use for work':p.lane==='business'?' with your work account, not your personal one':'';
 const check=`Check it works. Ask it: "What is my first workflow, who signs it off, and what will you never do without a yes first?" A good answer names ${p.start} — ${p.startName}, says ${p.solo?'you sign':'the Approver signs'} it off, and lists asking first before live data, sending anything, spending money, deleting anything and changing accounts or settings.`;
 const fix=(mode,file)=>mode==='terminal'?`If it says it cannot see the Blueprint, it did not start inside the ${AI} folder: go into that folder and start it again.`:file==='web/bedrock'?'If it says it cannot see the Blueprint, the text did not go in: paste it again.':'If it says it cannot see the Blueprint, the file did not upload: repeat the upload step.';
 const unzip=`Unzip your kit (Mac: double-click it. Windows: right-click it and choose Extract All. Chromebook: open it in the Files app and copy the folder out). Keep the folder somewhere you can find it, such as Documents. The files below are in its ${AI} folder.`;
 const folder=`Unzip your kit into a folder of its own, for example Documents/${p.folder}. Its ${AI} folder already holds CLAUDE.md, AGENTS.md and GEMINI.md, so the tool reads your setup the moment it starts there.`;
 const cd=`In the terminal, go into that folder. Mac or Linux: cd ~/Documents/${p.folder}/${AI} — Windows PowerShell: cd $HOME\\Documents\\${p.folder}\\${AI}`;
 // A setup guide already starts the AI, so it sends the buyer to Day 0 and past Day 1's own start (paid technology read
 // 29 Dec 2026: "follow the three steps" sat beside a Day 1 of six steps and a second way to start).
 const firstPrompt=`Type your first prompt: "${first} Read ${ONE_FILE} and ../START-HERE.md first, then follow START-HERE.md, Day 0 first." It asks a few setup questions first. Nothing is sent, bought or connected without ${p.solo?'your':"the Approver's"} yes.`;
 // A web or desktop guide starts the AI itself, so START-HERE's Day 1 safety step (step 2: training and memory off, the work
 // account, or the logging question) comes before the first paste here too (paid owner read 29 Dec 2026: the guide pasted first).
 const SAFE_FIRST='Before you paste or attach anything, do step 2 of Day 1 in START-HERE.md: it is the one safety step for your setup.';
 const g=(file,who,needs,list,keys,extra='')=>{const [,mode,title,time]=SETUP_PATHS.find(x=>x[0]===file);
  return [file,`# Set up: ${title}\n\n${mode==='terminal'?safetyBlock()+'\n\n':''}${who}\n\n**You need:** ${needs}\n\n**Time:** ${time} to your first result.\n\n## Steps\n\n${steps(mode==='terminal'?list:[list[0],SAFE_FIRST,...list.slice(1)])}\n\n## ${check.split('. ')[0]}\n\n${check.slice(check.indexOf('. ')+2)} ${fix(mode,file)}${extra?`\n\n${extra}`:''}${keys.length?`\n\n---\n\n${sources(keys)}`:''}\n`];};
 return Object.fromEntries([
  g('web/chatgpt','For you if you already use ChatGPT at chatgpt.com.','a ChatGPT account. A project holds 5 files on Free, 25 on Go and Plus, 40 on Business and Enterprise; you add 1.',[
   unzip,`Go to chatgpt.com and sign in${who}.`,
   `In the sidebar, hover over **Projects** and select the **+** next to it. Name the project "${label}" and select **Create project**.`,
   'In the project, open the **•••** menu at the top right and choose **Project settings**.',
   `Open ${AI}/chatgpt-instructions.txt, copy all of it, and paste it into the **Instructions** field.`,
   `Upload ${AI}/${ONE_FILE} to the project's files.`,
   `Start a new chat inside the project and send: "${first}"`,
   `Then do steps 1 and 2 of Day 0 in START-HERE.md. Your AI is already started, so skip Day 0 step 3 and the rest of Day 1, and answer its questions. When it asks for INTERVIEW-ME.md, GATHER-FIRST.md or SETUP-GUIDE-PROMPT.md, paste that file in from your kit folder.`],['chatgpt_projects']),
  g('desktop/chatgpt','For you if you prefer an app on your Mac or Windows computer. The app uses the same ChatGPT account and projects as the website.','a ChatGPT account. Mac: macOS 14 or later (Apple silicon or Intel). Windows: Windows 10 or later.',[
   `Make the project first in a browser: follow steps 1 to 6 of ${AI}/web/chatgpt.md. Projects you already have appear in the app under **Projects**.`,
   'Download the app from chatgpt.com/download, open the file and install it.',
   'Open the app and sign in with the same ChatGPT account.',
   'Select **ChatGPT** from the menu, then **Chat** from the toggle.',
   `Under **Projects**, open "${label}" and choose **Chat**. Send: "${first}"`,
   `Then do steps 1 and 2 of Day 0 in START-HERE.md. Your AI is already started, so skip Day 0 step 3 and the rest of Day 1, and answer its questions. When it asks for INTERVIEW-ME.md, GATHER-FIRST.md or SETUP-GUIDE-PROMPT.md, paste that file in from your kit folder.`],['chatgpt_desktop','chatgpt_mac']),
  g('web/claude','For you if you use Claude at claude.ai.','a Claude account. Projects are on every plan; the free plan allows up to five projects.',[
   unzip,`Go to claude.ai and sign in${who}.`,
   'Move your pointer to the left edge to open the sidebar and select **Projects** (or go to claude.ai/projects).',
   `Click **+ New Project** at the top right. Name it "${label}" and add a one-line description. If you see **Project coordinator**, turn it off for a classic project.`,
   `Click **Set project instructions**. Open ${AI}/CLAUDE.md, copy all of it, paste it in and click **Save instructions**.`,
   `On the project's main page, click **+** and add ${AI}/${ONE_FILE}.`,
   `Start a chat in the project and send: "${first}"`,
   `Then do steps 1 and 2 of Day 0 in START-HERE.md. Your AI is already started, so skip Day 0 step 3 and the rest of Day 1, and answer its questions. When it asks for INTERVIEW-ME.md, GATHER-FIRST.md or SETUP-GUIDE-PROMPT.md, paste that file in from your kit folder.`],['claude_projects']),
  g('web/copilot','For you if your company uses Microsoft 365 Copilot or Copilot Chat on your work account.','a Microsoft 365 work account with Copilot Chat or a Microsoft 365 Copilot license, and OneDrive or SharePoint. Microsoft is renaming Notebooks to Workspaces in December 2026, so you may see either name.',[
   unzip,`Go to m365.cloud.microsoft and sign in with your work account${who}.`,
   'Select **Notebooks** in the left navigation (it may say **Workspaces**), then **All notebooks**, then **New notebook**.',
   `Name it "${label}". Under **Add content to References**, select **Upload** and add ${AI}/${ONE_FILE}. Select **Create**.`,
   `Open the notebook, select **More options** (...) at the top right, then **Instructions**. Open ${AI}/AGENTS.md, copy all of it, paste it in and select **Save**.`,
   `Start a chat in the notebook and send: "${first}"`,
   `Then do steps 1 and 2 of Day 0 in START-HERE.md. Your AI is already started, so skip Day 0 step 3 and the rest of Day 1, and answer its questions. When it asks for INTERVIEW-ME.md, GATHER-FIRST.md or SETUP-GUIDE-PROMPT.md, paste that file in from your kit folder.`],['copilot_notebooks','copilot_instructions','copilot_license']),
  g('web/grok','For you if you use Grok at grok.com.','a Grok account.',[
   unzip,`Go to grok.com and sign in${who}.`,
   `Open **Projects** (grok.com/project) and start a new project. Name it "${label}".`,
   `Upload ${AI}/${ONE_FILE} to the project.`,
   `If the project has a box for instructions, open ${AI}/AGENTS.md, copy all of it and paste it there. If it has none, paste it as your first message in the project.`,
   `Start a chat in the project and send: "${first}"`,
   `Then do steps 1 and 2 of Day 0 in START-HERE.md. Your AI is already started, so skip Day 0 step 3 and the rest of Day 1, and answer its questions. When it asks for INTERVIEW-ME.md, GATHER-FIRST.md or SETUP-GUIDE-PROMPT.md, paste that file in from your kit folder.`],['grok_projects']),
  g('web/bedrock','For you if your company runs AI through Amazon Bedrock on AWS. Your AWS administrator may need to give you access first.','a login to your company\'s AWS account with Amazon Bedrock access. Some models ask for a one-time use-case form the first time they are used; your administrator can fill it in.',[
   unzip,'Sign in to the AWS console with your work login and open **Amazon Bedrock**.',
   'Check that the Region selected in the AWS console is one your company approved for this data.',
   'Select **Model catalog**, choose the model your company approved and open it in the playground. If you are offered an inference profile, one for a geography (for example US) keeps processing inside it. A Global one can send your text to any commercial AWS Region, so ask before you choose it.',
   'Before you paste company data, ask your AWS administrator about model invocation logging (**Amazon Bedrock**, then **Settings**). It is off until someone turns it on, for each account and Region. When it is on, what you send and what comes back are stored, so agree who may read those logs.',
   `Open ${AI}/AGENTS.md, copy all of it and paste it in as the system prompt, or as your first message if there is no system prompt box. Then open ${AI}/${ONE_FILE}, copy all of it and paste it into the chat. Paste it, do not attach it: one Bedrock chat takes five documents in total, and Day 1 uses all five. If the text is too long to paste, paste only the file in the workflows folder for the task you are doing.`,
   `Send: "${first}"`,
   'The playground does not keep your setup between sessions, so keep AGENTS.md and the one file where you can paste them again, or ask your administrator for a saved app built on Bedrock.',
   `Then do steps 1 and 2 of Day 0 in START-HERE.md. Your AI is already started, so skip Day 0 step 3 and the rest of Day 1, and answer its questions. When it asks for INTERVIEW-ME.md, GATHER-FIRST.md or SETUP-GUIDE-PROMPT.md, paste that file in from your kit folder.`],['bedrock_access','bedrock_playgrounds','bedrock_logging','bedrock_documents','bedrock_regions']),
  g('web/any-ai','For any other AI your company approves, or one you choose. This kit works in any AI that takes a file or long instructions.','an account with that AI.',[
   unzip,'Open the AI and look for a place that keeps standing instructions and files. It is often called a project, notebook, workspace, gem or custom assistant.',
   `Open ${AI}/AGENTS.md, copy all of it and paste it into that place's instructions. If there is no instructions box, paste it as your first message.`,
   `Add ${AI}/${ONE_FILE} as a file. If the AI takes no files, paste the file's text.`,
   `Send: "${first}"`,
   `Then do steps 1 and 2 of Day 0 in START-HERE.md. Your AI is already started, so skip Day 0 step 3 and the rest of Day 1, and answer its questions. When it asks for INTERVIEW-ME.md, GATHER-FIRST.md or SETUP-GUIDE-PROMPT.md, paste that file in from your kit folder.`],[]),
  g('desktop/claude','For you if you prefer an app on your Mac or Windows computer. It signs in to the same Claude account as the website.','a Claude account. Mac: macOS 13 (Ventura) or later. Windows: Windows 10 or later.',[
   `Make the project first in a browser: follow steps 1 to 6 of ${AI}/web/claude.md.`,
   'Go to claude.ai/download, choose the Mac or Windows version and click **Download**.',
   'Open the downloaded file to install. Launch Claude from Applications (Mac) or the Start menu (Windows).',
   'Sign in with the same account you used for the project.',
   `Open the "${label}" project and start a chat in it. Send: "${first}" If the project does not show in the app, use it on claude.ai in your browser: it is the same account.`,
   `Then do steps 1 and 2 of Day 0 in START-HERE.md. Your AI is already started, so skip Day 0 step 3 and the rest of Day 1, and answer its questions. When it asks for INTERVIEW-ME.md, GATHER-FIRST.md or SETUP-GUIDE-PROMPT.md, paste that file in from your kit folder.`],['claude_desktop','claude_projects']),
  g('terminal-mode/claude-code','For you, or the person who builds for you, if you want Claude to make real files (templates, checklists, small scripts) in a folder on your computer.','a Claude Pro, Max, Team or Enterprise plan, or a Console account (the free plan does not include Claude Code). Mac: macOS 13 or later. Windows: Windows 10 (1809) or later.',[
   'Open a terminal. Mac: the Terminal app. Windows: PowerShell. New to terminals? Anthropic\'s guide: code.claude.com/docs/en/terminal-guide',
   'Install Claude Code. Mac, Linux or WSL: curl -fsSL https://claude.ai/install.sh | bash — Windows PowerShell: irm https://claude.ai/install.ps1 | iex — Windows CMD: curl -fsSL https://claude.ai/install.cmd -o install.cmd && install.cmd && del install.cmd',
   'Open a new terminal window and run: claude --version — it prints a version number. If it says claude is not found, follow "Fix your PATH" on Anthropic\'s setup page.',
   folder,cd,
   'Run: claude — the first time, follow the browser prompts to log in.',
   'Claude Code reads CLAUDE.md from this folder at the start of every session. To see it, type /context and look for CLAUDE.md under Memory files.',
   `To have it run the kit's setup steps for you, paste terminal-mode/SETUP-PROMPT.md as your first message instead, and approve each command it asks to run.`,
   firstPrompt],['claude_code','claude_code_memory']),
  g('web/gemini','For you if you use Gemini at gemini.google.com. On personal Google accounts, Gems became skills on 17 November 2026 and are removed on 17 December 2026. Work (Google Workspace) accounts keep Gems until March 2027, so they have a second option below.','a Google account signed in to Gemini (18 or over for skills).',[
   unzip,`Go to gemini.google.com and sign in${who}.`,
   'In the sidebar, click **Customize** (if you do not see it, click **More** first), then click **Skills** at the top.',
   `Click **Create**, then **Upload**. Select the folder ${AI}/skills/gemini-skill (it holds SKILL.md and the Blueprint file). Click **Open**, then **Upload**, review the skill and click **Create**.`,
   `In a new chat, type / (or @) and select the skill spry-ai-blueprint. Then send: "${first}"`,
   `Then do steps 1 and 2 of Day 0 in START-HERE.md. Your AI is already started, so skip Day 0 step 3 and the rest of Day 1, and answer its questions. When it asks for INTERVIEW-ME.md, GATHER-FIRST.md or SETUP-GUIDE-PROMPT.md, paste that file in from your kit folder.`],['gemini_skills','gemini_transition','gemini_gems'],
   `## Work account that still has Gems (until March 2027)\n\n${steps(['On gemini.google.com, open **Settings**, then select **Gems**, then click **New Gem**.',`Name it, then paste all of ${AI}/gemini-gem.txt into the instructions.`,`Under **Knowledge**, click **Add files** and add ${AI}/${ONE_FILE}.`,`Click **Save**, open the Gem and send: "${first}"`])}`),
  g('terminal-mode/gemini-cli','Google has two terminal tools. **Gemini CLI** is now for Gemini Code Assist Standard or Enterprise licenses (Google Cloud). Personal Google accounts on Free, Google AI Pro or Ultra moved to **Antigravity CLI** on 18 June 2026. Pick the one your plan uses.','a terminal (Mac: Terminal; Windows: PowerShell) and the Google plan named above.',[
   folder,
   '**Gemini CLI (Code Assist license):** install it with npm install -g @google/gemini-cli (needs Node.js) or, on a Mac with Homebrew, brew install gemini-cli.',
   '**Antigravity CLI (personal Google account):** Mac or Linux: curl -fsSL https://antigravity.google/cli/install.sh | bash — Windows PowerShell: irm https://antigravity.google/cli/install.ps1 | iex — a downloaded .ps1 may be blocked at first: run Unblock-File on it once.',
   cd,
   'Start the tool in the folder. Gemini CLI: run gemini and choose **Sign in with Google** (for an organization license, set your Google Cloud project first). Antigravity CLI: run agy; it opens your browser to sign in with your Google account.',
   'Both read GEMINI.md from the top of this folder; Antigravity CLI also reads AGENTS.md. Both files are already there.',
   firstPrompt],['gemini_cli','gemini_cli_context','antigravity_download','antigravity_install']),
  g('terminal-mode/codex-cli','For you, or the person who builds for you, if you use ChatGPT and want its coding agent to make real files in a folder on your computer.','a paid ChatGPT plan is recommended (an OpenAI API key also works), and a terminal (Mac: Terminal; Windows: PowerShell).',[
   'Install Codex: npm install -g @openai/codex (needs Node.js) or, on a Mac with Homebrew, brew install --cask codex',
   folder,cd,
   'Run: codex — choose **Sign in with ChatGPT**.',
   'Codex reads AGENTS.md from this folder before it starts work. It is already there.',
   firstPrompt],['codex_cli','codex_agents_md']),
  g('terminal-mode/cursor','For you, or the person who builds for you, if you use Cursor. Its site (cursor.com/grok-4-5) now shows "Cursor is now Grok Build"; the app is still downloaded from cursor.com.','a Cursor account. Mac, Windows or Linux.',[
   'Download Cursor from cursor.com/download for your computer, install it and open it. Sign in when it asks.',
   folder,
   `In Cursor, open the ${AI} folder.`,
   `Cursor reads AGENTS.md from the top of the folder, so your setup is already in place. Optional: to make it an always-on project rule, the same text is in ${AI}/skills/cursor/.cursor/rules/spry-blueprint.mdc; copy the .cursor folder to the top of any project you want it in (the folder name starts with a dot, so your file browser may hide it).`,
   `Open Cursor's agent chat and send: "${first} Read ${ONE_FILE} and ../START-HERE.md first, then follow START-HERE.md, Day 0 first."`,
   `Then do steps 1 and 2 of Day 0 in START-HERE.md. Your AI is already started, so skip Day 0 step 3 and the rest of Day 1, and answer its questions. When it asks for INTERVIEW-ME.md, GATHER-FIRST.md or SETUP-GUIDE-PROMPT.md, paste that file in from your kit folder.`],['cursor_rename','cursor_download','cursor_rules'])]);
}

// One setup guide in all three modes, the recommended one first (PD156). sections: {web, desktop, terminal} bodies.
function modeGuide(title,intro,rec,sections){
 const order=modeOrder(rec),table=['| Mode | What it is | Strengths | Trade-offs |','|---|---|---|---|',...order.map(id=>{const m=MODES.find(x=>x.id===id);return `| ${m.title}${id===rec.mode?' (recommended for you)':''} | ${m.what} | ${m.good} | ${m.cost} |`;})].join('\n');
 return [`# ${title}`,intro,'## Choose how you\'ll set up',table,
  ...order.map(id=>`${MODE_HEADING[id]}${id===rec.mode?' (recommended for you)':''}\n\n${id==='terminal'?safetyBlock()+'\n\n':''}${sections[id]}${itNote(rec,id)}`)].join('\n\n')+'\n';
}
// The buyer's AI first (her ask 29 Dec 2026: every kit lists the major AIs and works with any of them; never a gate).
export const AI_GUIDE={Claude:'web/claude',ChatGPT:'web/chatgpt',Gemini:'web/gemini',Copilot:'web/copilot',Grok:'web/grok','Amazon Bedrock':'web/bedrock'};
export const guideFor=ai=>AI_GUIDE[Object.keys(AI_GUIDE).find(n=>new RegExp(`\\b${n}\\b`).test(String(ai?.name||'')))]||'web/any-ai';
const toolList=(mode,ai=null,inside=false)=>{const mine=mode==='web'&&ai?guideFor(ai):null;
 const rows=SETUP_PATHS.filter(x=>x[1]===mode).sort((x,y)=>(y[0]===mine)-(x[0]===mine));
 return rows.map(([f,,t,m])=>`- ${t}${f===mine?' (recommended for you)':inside&&!(mode!=='web'&&OWN_TOOLS[ai?.name]?.test(t))?' (only if your company approves it)':''}: open ${AI}/${f}.md (${m})`).join('\n');};

// The terminal agent prompt (PD156): the buyer pastes it into their terminal agent, which runs one guide's steps with the
// buyer approving every command. Same questions as the click-only coach (PD157).
function setupPrompt(p,guide){
 return [`# Terminal setup prompt: ${guide}`,safetyBlock(),'Paste everything below the line into Claude Code, Codex CLI or Gemini CLI, started inside the unzipped kit folder.','---',
  `You are my setup guide for ${p.company||'my'} SPRY AI Blueprint kit. Read START-HERE.md, your-answers.json and SETUP-GUIDE-PROMPT.md in this folder first.`,
  'Before any step, ask me: how much time I have today, which computer I am on, whether I have the logins for my domain, email and website, and who else must sign off.',
  `Then work through ${guide} one step at a time. Before each command, show it to me and say in one line what it changes. If PLAN.md says Pace: step by step, wait for my yes; if Pace: fast, keep going. Never run a delete, a payment or an account change without showing it and getting my yes.`,
  ...TERMINAL_SAFETY.map(l=>`Rule: ${l}`),
  'Never ask me for a password, card number, two-step code or key in this chat. When a key is needed, tell me where in the tool\'s secret store to put it myself.',
  'After each step, ask me whether its "done looks like" line is true. When something fails, use that step\'s "If this fails" lines first. At each pause point, write a "where we stopped" note I can paste back next time.'].join('\n\n')+'\n';
}

// The Day 1 box (PD157): routes by device (IF162 `device`; the live i2_computer = none maps to the phone or tablet path).
const DEVICE={mac:'Mac: double-click the zip in Downloads; a folder with the same name appears beside it.',windows:'Windows: right-click the zip in Downloads and choose Extract All, then Extract.',chromebook:'Chromebook: open the Files app, double-click the zip, then copy the folder inside it to My files.'};
const onPhone=a=>/tablet|ipad|phone/i.test(String(a.device||''))||a.i2_computer==='none';
// The platform whose own limits the set-up steps follow: a Bedrock buyer's always, a Copilot buyer's inside a company.
const platformOf=(rec,ai)=>ai?.name==='Amazon Bedrock'||(rec.inside&&ai?.name==='Copilot')?ai.name:null;
function dayOne(p,answers,rec,ai){
 const d=String(answers.device||'').toLowerCase(),phone=onPhone(answers);
 const unzip=phone?'On your phone or tablet, download your setup kit (.zip) from your download page, then tap the zip in your Files app to open it (iPhone, iPad and Android can). Keep the folder there or in your own Drive. Nothing is hosted by us.'
  :`Download your files and unzip them. ${DEVICE[d]?DEVICE[d]:Object.values(DEVICE).join(' ')}`;
 // The one AI the whole kit names, never a list to choose from.
 // A company platform is named, with its own data check and attach limits (29 Dec 2026: a Bedrock buyer was told to turn
 // off memory, which it has no setting for, and to attach a .json file its playground does not take).
 const platform=platformOf(rec,ai),bedrock=platform==='Amazon Bedrock',copilot=platform==='Copilot';
 const vendor=platform?`${rec.inside?"your company's":'your'} ${bedrock?platform:'Microsoft 365 Copilot'}`
  :rec.inside?'your company\'s approved AI':`your AI (${ai.name} at ${new URL(ai.app).host})`;
 const about=`your files describe ${buyerFamily(answers)==='personal'?'your household':'your business'}. Nothing in them is a customer record.`;
 return ['## Day 1: start here',steps([unzip,
  bedrock?`Before you paste or attach anything, ask your AWS administrator whether model invocation logging is on and who can read those logs: ${about}`
   :platform?`Sign in with your work account, not a personal one, before you attach anything: ${about}`
   :`Turn off training${p.v.solo&&buyerFamily(answers)==='personal'?'':' and memory'} in ${vendor} before you attach anything: ${about}`,
  copilot?`Open ${vendor} and make your notebook, the way ${AI}/${AI_GUIDE[platform]}.md shows.`:platform?`Open ${vendor}, the way ${AI}/${AI_GUIDE[platform]}.md shows.`:`Open ${vendor}.`,
  `${copilot?'In that notebook, add':'Attach'} START-HERE.md (this file: the .md copy is the one your AI reads), ${platform?'':'your-answers.json, '}SETUP-GUIDE-PROMPT.md, INTERVIEW-ME.md, GATHER-FIRST.md and ${OPEN_WORK}${copilot?' to References':''}. ${bedrock?'Five documents is the most one Bedrock chat takes in total, and not .json files: from here on, paste the text of any other file instead of attaching it. ':''}${platform?'If it will not take a file, open the file and paste its text instead.':''}${bedrock?'':`${platform?' ':''}At each step the coach tells you which other file to ${copilot?'add':'attach'}.`}`,
  platform?`${copilot?'In a chat in that notebook, paste':'Paste'} the Day 1 prompt below, then under it the text of your-answers.json.`:'Paste the Day 1 prompt below.','Answer its questions.']),
  `\`\`\`\nYou are my setup guide. Use the files ${copilot?'in this notebook':bedrock?'I attached and the text I pasted':'I attached'}. Follow SETUP-GUIDE-PROMPT.md exactly: ask your questions first, then take me through the steps at the pace I pick.${bedrock?' When you need another file, ask me to paste its text, never to attach it.':''}\n\`\`\``].join('\n\n');
}

// The Blueprint's own week-1 steps, verbatim, from "First five weeks" (hostile read 15 Dec 2026: a generic step list
// contradicted the Blueprint's dates and pause points). Returns [{n,text,pause,household}]; one step when the row has no "Step n:". The writer ends a combined plan's household
// steps with "(personal)", so each side's coach walks only its own.
export function weekOneSteps(approved){
 const row=(approved?.sections?.['First five weeks']||[]).find(r=>String(r.week).trim()==='1');
 const a=String(row?.actions||'').replace(/\s+/g,' ').trim();if(!a)return [];
 const parts=a.split(/\bStep (\d+): /);
 if(parts.length<3)return [{n:'1',text:a,pause:false,household:false}];
 const out=[];for(let i=1;i<parts.length;i+=2){const raw=parts[i+1].trim(),household=/\(personal\)\.?$/i.test(raw),t=household?raw.replace(/\s*\(personal\)(\.?)$/i,'$1'):raw;out.push({n:parts[i],text:t,pause:/\(pause\)\.?$/i.test(t),household});}
 return out;
}
// The step list the coach walks: the AI plan, then the Blueprint's week-1 steps as written, then the kit's AI setup on made-up examples.
function coachSteps(p,answers,rec,files,off=''){
 const inside=rec.inside;
 const s=[];
 s.push(['I','Your opening interview, then your plan in PLAN.md',['INTERVIEW-ME.md']]);
 s.push(['G','Gather everything once'+(inside?' (your company\'s approved AI first)':''),['GATHER-FIRST.md']]);
 // Night shift goes on as step A ends, never before the buyer says a computer stays on (journey 4.8); inside a company, only once IT allows scheduled runs.
 const night=!!files[`${AI}/skills/night-shift/SKILL.md`]&&!onPhone(answers);
 s.push(['A',`Your AI system, from zero, in ${MODES.find(m=>m.id===rec.mode).title.toLowerCase()} mode, on made-up examples`+(night?`. Last part of this step, ${off==='Copilot'?'only if IT has allowed scheduled prompts':off==='Grok'?'by hand only, never scheduled':`only if PLAN.md says a computer stays on${inside?' and IT has allowed scheduled runs':''}`}: ${hasOvernightSetup({off,inside,modes:modeOrder(rec).filter(m=>rec.allowed.has(m))})?'walk me through the optional Overnight setup in the night-shift skill, then ':''}switch night shift on with me, unless every open item waits on me`:''),[`${AI}/SETUP.md`,`${AI}/CLAUDE.md`,...(night?[`${AI}/skills/night-shift/SKILL.md`]:[])]]);
 for(const w of p.week1||[])s.push([`W1.${w.n}`,`Your Blueprint's week-1 step ${w.n}, as written: ${w.text.replace(/\.$/,'')}`,['workflows/']]);
 if(p.unmarkedPersonal)s.push(...ownWorkflowSteps(files));
 if(files['dashboard/SETUP.md'])s.push(['B','Your dashboard',['dashboard/SETUP.md']]);
 s.push(['C','Outside approvals still open: the one action that switches each on',['GATHER-FIRST.md',...(files['ready-to-send/it-security-request.md']?['ready-to-send/it-security-request.md']:[])]]);
 return s;
}
// A plan written before the "(personal)" mark cannot tell its household week-1 steps apart, so the household coach sets up
// each household workflow from that workflow's own file instead of walking no setup at all.
const ownWorkflowSteps=files=>Object.keys(files).filter(f=>/^workflows\/W\d+-.+\.md$/.test(f)).sort().map(f=>[f.slice('workflows/'.length).split('-')[0],'Set up this household workflow as its file says, on the dates the file gives',[f]]);
export const COACH_FILE=/`([A-Za-z0-9_./-]+)`/g;
function coachPrompt(p,answers,rec,files,off='',ai=null){
 const inside=rec.inside,platform=platformOf(rec,ai);
 return ['# Your setup coach',platform?`Set up as the Day 1 steps in START-HERE.md say: they list the files that go in ${platform==='Copilot'?'your notebook':'the chat'} (this one among them) and the prompt, and you paste the text of your-answers.json.`:`Attach this file to your AI with START-HERE.md, your-answers.json and ${OPEN_WORK}, then paste the Day 1 prompt from START-HERE.md. In the desktop app or terminal, your AI reads the unzipped folder directly.`,
  '## Instructions for the AI',
  'You are this person\'s setup coach for their SPRY AI Blueprint. Ask before you tell. The interview in INTERVIEW-ME.md sets the Pace line at the top of PLAN.md. Before the first step, also ask (one per message on step by step, all in one message on fast):',
  ['- How much time do you have today?',onPhone(answers)?'- Which phone or tablet are you on?':'- Which computer are you on?',
   // Asked only where the kit needs them (hostile read 14 Dec 2026): a household or a buyer with no page has no domain, and a solo buyer has no one else to sign off.
   ...(files['dashboard/SETUP.md']?['- Do you have the logins for your domain and website?']:[]),...(p.v.solo?[]:['- Who else must sign off?']),...(inside?['- Do you sign in with your work account and your company\'s two-step?']:[])].join('\n'),
  `Walk the steps in the order below. The week-1 steps are the Blueprint's own, with its dates: going live and using real records stay on those dates. On "Pace: step by step": ${(p.week1||[]).some(w=>w.pause)?'pause where a step ends with "(pause)", and after step A.':'pause after step A.'} Before each step, ask what they see on screen. After each step, ask whether it is finished as the step says. On "Pace: fast": keep going; mark a step that needs them "waits: you", say what you are doing meanwhile, and move on.`,
  ...(p.unmarkedHousehold&&(p.week1||[]).length?['This kit is the business side. A week-1 step that is about the household rather than the business (a personal account, a personal browser profile, personal planning) is not set up here: say so in one line and go to the next step.']:[]),
  '## Rules',['- On "Pace: step by step", one action per message. On "Pace: fast", work on and report what changed.','- Nothing goes live and no real record is used before the date the Blueprint gives for it; until then, made-up examples only. When a step needs made-up examples or cases, write them first, as many as the step names and shaped like its inputs, with no real names, customers or figures.','- When something fails, stop, ask what they see, and follow the Blueprint\'s "Acceptance and rollback" lines for that workflow before anything else.',`- At each pause point, write a "where we stopped" note and print the whole updated ${OPEN_WORK} list, for them to save or paste back next time.`,'- Refuse to take a password, card number, two-step code or key in the chat.',platform==='Amazon Bedrock'?'- Before you start a step, ask them to paste the text of the files it names. Never ask them to attach another file: a Bedrock chat takes five in total.':'- Ask for the files a step names before you start it.'].join('\n'),
  '## The steps, and the files each needs',coachSteps(p,answers,rec,files,off).map(([n,what,need])=>`- Step ${n}: ${what}. Files: ${need.map(f=>'`'+f+'`').join(', ')}`).join('\n')].join('\n\n')+'\n';
}

// "What only you can do" (PD157 part 3): code-built; each item with its step and why.
const ONLY_TOP=line('day1_never_do_for_you');
function onlyYou(rec,{dashboard,it,personal}){
 const rows=[['gather','Create each account','an account is a promise in your name'],['every step','Type passwords and two-step codes','they never go into a chat'],
  ...(rec.inside?[]:[['gather','Enter a card','only you decide what you pay for']]),['gather','Click each verification email','it proves the address is yours'],
  ...(dashboard&&!rec.inside?[['B','Change nameservers at your registrar, if your plan moves your domain','your registrar login stays yours']]:[]),
  ['A and B','Approve each agent command in terminal mode','you stay in charge of every change'],['the week-1 steps',`Tell your ${personal?'household':'staff or household'} what is changing`,'people hear it from you'],
  ...(it?[['C','Send the IT request','it goes from your work account']]:[]),['C',...(personal?['Sign any agreement','only you can bind yourself or your household']:['Sign any agreement (a BAA or any other)','only you can bind yourself or your company'])],['C','Switch on each item in "Waiting on others"','each needs someone else first']];
 return ['# What only you can do',ONLY_TOP,['| Step | What | Why |','|---|---|---|',...rows.map(r=>`| ${r.join(' | ')} |`)].join('\n')].join('\n\n')+'\n';
}
// A plan cost field under its own label. The plan writes "None: <why>"; the label replaces the "None:" so the two never
// read as one broken sentence.
const costSaid=(label,v)=>{const t=String(v||'').trim().replace(/^none\s*:\s*/i,'');return t?`${label}: ${t[0].toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t)?'':'.'}`:'';};
// "What you'll sign up for, and what may cost money" (PD157 part 4). Accounts and the plan's own cost rows, as written in
// the Blueprint. Who pays is always the buyer, never us.
function signUp(p,approved,rec,{dashboard,github}){
 const rows=[];
 if(!rec.inside){rows.push(['An authenticator app, for two-step codes','Required','Free options exist','You','No','A free authenticator app']);
  rows.push(['A password manager','Required','Free options exist','You','No','A free password manager']);}
 rows.push([rec.inside?'Your company\'s approved AI plan, through your IT team, on your work account':'A paid AI plan for each person who will use it (or the one you already pay for)','Required','See the vendor\'s price page','You'+(rec.inside?'r company':''),'Yes','The plan you already have']);
 if(dashboard&&!rec.inside){rows.push(['A Cloudflare account, for your private dashboard page','Required for the dashboard','Free plan','You','It may ask for a card even on the free plan','The free plan']);
  }
 if(github||(dashboard&&!rec.inside))rows.push([`A GitHub account, to hold your private files${dashboard?' and the dashboard':''}`,'Required','Free plan','You','No','The free plan']);
 for(const r of approved.sections?.['Cost assumptions']||[])rows.push([`${r.workflow_id} — ${p.names[r.workflow_id]||'workflow'}. ${costSaid('One-time',r.setup_cost)} ${costSaid('Ongoing',r.recurring_cost)}`.trim(),'Optional until you start this workflow','As written in your Blueprint: '+String(r.verification||'check the vendor\'s page').trim(),'You','Check the vendor\'s page','The lowest tier that passes the workflow\'s test']);
 // The plan's evidence codes read as the Blueprint's own source numbers here too (solo read 9: a bare "E2 lists" with no key).
 const cell=v=>buyerSourceCitations(String(v),approved.report).replace(/\|/g,'/').replace(/\s+/g,' ');
 const sourced=rows.some(r=>/\bsources? \d/i.test(cell(r[2])));
 return ['# What you\'ll sign up for, and what may cost money',rec.inside?'Every account below is set up through your IT team, on your work account. Nothing here goes on a personal email or card.':'You pay each provider directly. We are paid by no provider named here.',...(sourced?['Source numbers are the ones in your Blueprint.']:[]),
  ['| What and why | Required? | Price | Who pays | Card asked? | Cheapest that works |','|---|---|---|---|---|---|',...rows.map(r=>`| ${r.map(cell).join(' | ')} |`)].join('\n')].join('\n\n')+'\n';
}
// What the IT request asks about overnight runs. `off` is a company-approved AI with no scheduled chat task described here.
const IT_NIGHT={
 '':'Please also tell me whether scheduled runs are allowed: once I switch it on, my AI would work a short list of drafting and checking steps overnight, only inside one folder, never anything that sends, spends, deletes or changes access, and a person reads the results before anything is used.',
 'Amazon Bedrock':'Please also tell me whether scheduled runs are allowed: once I switch it on, Claude, running on our company\'s Amazon Bedrock account, would work a short list of drafting and checking steps overnight in one folder on my computer, never anything that sends, spends, deletes or changes access, and a person reads the results before anything is used. Each run is billed by use to that AWS account, so please set a budget alert. If the answer is yes, I would need the Claude desktop app installed (on Windows that takes an administrator, and scheduled tasks need Virtual Machine Platform turned on), the AWS region and the model ID to use, a Bedrock API key or an AWS sign-in profile set up on my computer together with AWS CLI version 2, and the Anthropic model use case form completed.',
 'Copilot':'Please also tell me whether scheduled prompts are allowed in Microsoft 365 Copilot: once I switch it on, one prompt would run overnight, drafting and checking from text I put in it, told not to search my email, chats or files and never to send, pay, delete or change anything. A person reads the results before anything is used.'};
const BY_HAND_NIGHT='Please also tell me whether our approved AI has a scheduled run I am allowed to use. Until you name one, I will run any night-shift list by hand, and a person reads the results before anything is used.';
// One send-ready IT request for inside-company buyers (PD150, PD124), naming the setup mode.
function itRequest(p,approved,rec,night=false,apart='',off=''){
 const sec=approved.sections?.['Security and permissions']||[],tools=[...new Set((approved.sections?.['Workflow inventory']||[]).map(r=>String(r.tools||'').trim()).filter(Boolean))];
 return [`# IT and security request${p.company?` — ${p.company}`:''}`,'Ready to send from your work account. Read it once, change anything that is not right, then send it to your IT or security team.',
  '## What I am asking for',`Permission to set up the workflows below with our company's approved AI, in ${MODES.find(m=>m.id===rec.mode).title.toLowerCase()} mode (${MODES.find(m=>m.id===rec.mode).what}). ${MODES.filter(m=>m.id!==rec.mode).map(m=>m.title).join(' and ')} mode${MODES.length>2?'s':''} would also need your OK if we use them.`,
  ...(night?['## Scheduled runs (optional)',(off==='Amazon Bedrock'&&!hasOvernightSetup({off,inside:true,modes:modeOrder(rec).filter(m=>rec.allowed.has(m))})?'':IT_NIGHT[off])||BY_HAND_NIGHT]:[]),
  ...(apart?[apart]:[]),
  '## Tools named in the plan',tools.length?tools.map(t=>`- ${t}`).join('\n'):'- Only our company\'s approved AI.',
  '## Data, permissions and human review, per workflow',sec.length?sec.map(r=>`### ${r.workflow_id} — ${p.names[r.workflow_id]||''}\n\n- Data: ${r.data_classification}\n- Permission: ${r.permission}\n- Retention: ${r.retention}\n- Human review: ${r.human_review||r.escalation}`).join('\n\n'):'No workflow in the plan needs new access.',
  '## What will never happen','- No personal account or personal card is used for company data.\n- No password, key or code is pasted into an AI chat.\n- Every send, payment, deletion or access change is approved by a person before it runs.'].join('\n\n')+'\n';
}

// Run lean (her ruling 14 Dec 2026: customers get our efficiency rules): the rules in every platform file (CLAUDE.md,
// AGENTS.md, GEMINI.md) and the one-page guide. Plain words for everyone; the build rules only where the buyer's setup
// runs code (rec.mode terminal), and the background-job rules only for a business. No figure without a source (PD3).
// What to do on a slow computer prints only for the buyer's own computer (slowComputer in your-setup.mjs).
const leanRules=({personal,builds})=>['## Run lean',
 '- **Fit the model to the job.** Use the faster, lighter model for sorting, tagging, short summaries and routine drafts. Keep the strongest one for writing a customer or a decision depends on.',
 '- **Work in small batches.** Take 3 to 5 items at a time and save the result before the next batch. If a batch gives nothing usable, stop and say why instead of running the rest.',
 '- **Check what changed, not everything.** On a second pass, read only the new or changed parts, and the parts that touch money, privacy or a promise.',
 '- **Stop at a limit.** When a usage limit is reached, note when it resets and stop. Never keep retrying.',
 ...(personal?[]:['- **Every scheduled job earns its place.** If nobody has acted on a job\'s result in 14 days, say so and suggest pausing it.']),
 ...(builds?['- **One change per build.** Run only the test for the part you changed while you work, and the full set once before it goes live. Test what people rely on (data saved, access refused, a page that works), never exact wording.']:[])].join('\n\n').replace(/\n\n- /g,'\n- ').replace('lean\n-','lean\n\n-');

const leanGuide=({personal,builds,setup})=>{const out=['# Run your AI lean',
 'Slow, oversized runs and jobs nobody reads are what use up an AI plan. These habits keep yours quick and its cost predictable. Your AI already has the same rules in its instructions.',
 '## 1. Use your plan for the work you do yourself',
 `Planning, drafting and checking in the chat belong on the AI plan this Blueprint names: one known price a month.${ownComputer(setup)?'':' Most plans also have usage limits that reset, so long jobs are best started when you do not need the chat for something else.'}`,
 ...(personal?[]:[planOrKey(setup),`If a job runs on an API key, set these before its first run: a monthly spending limit in the provider's billing page, one run at a time, and a time limit. If it is told to slow down, it waits as long as the provider says. If it reaches the spending limit, it stops and tells you. Start low, and raise the limit only after a normal week's bill. A new key is a new place your data goes, so follow your Security summary.`]),
 ...slowComputer(setup),
 '## 2. Fit the model to the job',
 '- Sorting, tagging, pulling out details, short summaries: the fast, light model.\n- Messages to customers and reports people act on: the standard model.\n- Hard decisions and anything with money or legal weight: the strongest model, and a person decides.',
 '## 3. Work in small batches',
 'Give the AI 3 to 5 items at a time and save each result. Thirty items in one go is slower, harder to check, and can end with nothing saved. If a batch comes back wrong, fix the instruction before you run the next one. After any test run that costs money, read every result and error first and fix them all in one go before you pay for the next run.',
 '## 4. Check the part that matters',
 'Read every message before it goes out. On a second pass, look only at what changed, and at names, amounts, dates and promises. You do not need to review the whole thing again.',
 '## 5. Stop at limits and clear out what nobody uses',
 personal?'When you reach a limit, note the reset time and come back then. Once a month, delete saved prompts and chats you no longer use.':'When you reach a limit, note the reset time and come back then. Once a month, list every scheduled job and report. If nobody acted on it in the last 14 days, turn it off and keep its instructions, so you can bring it back.',
 ...(builds?['## 6. If you build with code',
 '- **One clear change per build.** Small tasks finish sooner and are easier to undo.\n- **Review the change, not the whole project.** Ask: does it do what was asked, and could it break live use, billing or privacy?\n- **Keep tests few and useful.** Prove that data is saved, access is refused and the page works. Skip tests of exact wording. Run the one that matters while you build, and all of them once before it goes live.'+(personal?'':`\n- **Guard any job on ${setup.inside?'your company\'s ':''}GitHub Actions.** Set a concurrency group so two runs never overlap, and \`timeout-minutes\` on the job. For a Claude job, set \`--max-turns\` in \`claude_args\`.`+(setup.inside?'':' GitHub can bill a card on file past the free allowance: in GitHub\'s billing settings, add an Actions budget of $0, or the most you will pay, and tick "Stop usage when budget limit is reached".'))]:[])];
 return out.join('\n\n')+'\n';};

// Returns {name, files, workflowIds}: every file of one kit, as text. lane: '' (one kit), 'business' or 'personal'.
// One front door: START-HERE.md. No other file in the kit starts an interview of its own (the standalone handoff file is unchanged; this is the kit's copy only).
const DOORS=[
 [/Start with (\S+?): your first reply is the OPENING INTERVIEW in the handoff file's (.+?) part; then follow YOUR RULES there,/g,
  (m,id,part)=>`Start from START-HERE.md: ${id} begins after the plan, the gathering and the AI setup step. Follow YOUR RULES in the handoff file's ${part} part,`],
 [/Your first reply is the OPENING INTERVIEW in (.+?) above; then start (\S+?)\./g,
  (m,part,id)=>`Begin from START-HERE.md; ${id} starts after the plan, the gathering and the AI setup step.`],
 [/When this file is pasted, or you say "Start with (\S+?)", your AI's first reply is this interview and nothing else: one short, friendly message with the (\d+) questions below, numbered, all at once\./g,
  (m,id,n)=>`This runs once, in the sitting you start from START-HERE.md: your AI asks these ${n} questions in the same message as the ones in INTERVIEW-ME.md, in one short, friendly message, numbered.`]];
const oneDoor=text=>DOORS.reduce((t,[from,to])=>t.replace(from,to),text);
// A stored intake keeps the fields the buyer filled in (device, apps, never-share, AI mode) under v2 and only a summary
// at the top. The kit reads both, the summary winning. A business kit takes no personal answer (i2_* are device facts).
const personalKey=k=>/_personal$/.test(k)||(PERSONAL_ANSWER.test(k)&&!/^i2_/.test(k));
export function intakeAnswers(stored,lane){
 const v=stored?.v2;
 if(!v||typeof v!=='object')return stored;
 const own=lane==='business'?Object.fromEntries(Object.entries(v).filter(([k])=>!personalKey(k))):v;
 return {...own,...stored};
}
const firstStepBlock=(row,decisions)=>{if(!row?.action)return [];
 const {steps,dated}=firstSteps(row.action,decisions),list=steps.length?steps:[String(row.action)];
 return [`First step (days ${row.window||'1-30'}), in order:\n\n${list.map((t,i)=>`${i+1}. ${t}`).join('\n')}`,
  ...(dated?[`The holiday and busy-season dates that move these days are in ${AI}/rollout.md.`]:[])];};
export function handoffZipFiles(approved,stored={},{preparedFor='',lane='',decisions=approved?.decisions,stamped=stored?.agent_quiz===1,week1=null,unmarked=false}={}){
 const answers=intakeAnswers(stored,lane);
 const p=renderLLMHandoff(approved,answers,{preparedFor,setupFiles:true,file:ONE_FILE,zip:true,parts:true,dates:decisions});
 const blocks=Object.fromEntries(p.files.map(f=>[f.name,f.text]));
 const byFamily=recommendMode(answers),family=buyerFamily(answers);
 const setup=setupFacts(answers,{lane,family,inside:!!byFamily.inside,newTools:newToolsFromSections(approved.sections),
  workflowTools:(approved.sections?.['Workflow inventory']||[]).map(r=>String(r.tools||'')),decisions,order:p.order});
 const rec=modeForAi(byFamily,answers,setup.ai);
  // A company-approved AI with no scheduled tasks of its own: no page may promise or set one up.
  setup.noSchedule=rec.inside&&NO_OWN_TOOLS.includes(setup.ai?.name);
 const rules=ruleBlock(setup);
 const lean={personal:setup.personal,builds:rec.mode==='terminal',setup};
 const agents=[blocks['AGENTS.md']?.trimEnd(),leanRules(lean),rules].filter(Boolean).join('\n\n')+'\n';
 const claude=[blocks['CLAUDE.md']?.trimEnd(),leanRules(lean),rules].filter(Boolean).join('\n\n')+'\n';
 p.ownerStart=p.owner(p.start)||(family==='personal'?'you':'the owner');
 const folder=slug(p.company?`${p.company} ai${lane?' '+lane:''}`:`spry ai kit${lane?' '+lane:''}`,40)||'spry-ai-kit';
 p.wfFile=id=>`workflows/${id}-${slug(p.names[id])||'workflow'}.md`;
 p.week1=week1||weekOneSteps(approved);
 // A plan written before household steps were marked still lists them on the business side: the coach is told to leave them.
 p.unmarkedHousehold=lane==='business'&&unmarked;
 p.unmarkedPersonal=lane==='personal'&&unmarked;
 const picks=pickRows(approved,p.order);
 const ready=p.situation.filter(r=>READY[r.kind]&&String(r.body||'').trim());
 const readyFile=r=>`ready-to-send/${slug(READY[r.kind])}.md`;
 const startRow=p.roadmapRows.find(r=>r.workflow_id===p.start),startName=p.names[p.start];
 const files={};
 for(const [name,text] of Object.entries(guides({start:p.start,startName,solo:p.v.solo,company:p.company,folder,lane})))files[`${AI}/${name}.md`]=text;
 files[`${AI}/SETUP.md`]=modeGuide('Set up your AI system',`Your AI system is the rules file, skills and prompts in this folder, loaded into the AI you use. Pick one tool in the mode you choose; every tool reads the same rules. This kit works with any AI you choose.${rec.inside?' Use the one your company approves.':''}`,rec,{
  web:`Nothing to install. Pick your AI:\n\n${toolList('web',setup.ai,!!rec.inside)}`,
  desktop:`Install the app once, then use it like the website. Pick your AI:\n\n${toolList('desktop',setup.ai,!!rec.inside)}`,
  terminal:`Your AI agent can do the setup for you from ${AI}/terminal-mode/SETUP-PROMPT.md while you approve each step. Pick your tool:\n\n${toolList('terminal',setup.ai,!!rec.inside)}`});
 files[`${AI}/terminal-mode/SETUP-PROMPT.md`]=setupPrompt(p,`${AI}/SETUP.md (your AI system)`);
 files[`${AI}/CLAUDE.md`]=claude;files[`${AI}/AGENTS.md`]=agents;files[`${AI}/GEMINI.md`]=agents;
 files[`${AI}/chatgpt-instructions.txt`]=compactRules(setup,blocks['ChatGPT Project or custom GPT instructions'],COMPACT_MAX);
 files[`${AI}/gemini-gem.txt`]=compactRules(setup,blocks['Gemini Gem instructions'],COMPACT_MAX);
 files[`${AI}/skills/gemini-skill/SKILL.md`]=`---\nname: spry-ai-blueprint\ndescription: ${JSON.stringify(`Work from ${p.company?p.company+"'s":p.v.our} SPRY AI Blueprint: setup, rules, workflows, owners and acceptance tests. Use for any task in the Blueprint.`)}\n---\n${claude}`;
 files[`${AI}/skills/gemini-skill/${ONE_FILE}`]=p.text;
 files[`${AI}/skills/cursor/.cursor/rules/spry-blueprint.mdc`]=[blocks['.cursor/rules/spry-blueprint.mdc']?.trimEnd(),rules].join('\n\n')+'\n';
 const nonReady=p.general.filter(r=>!READY[r.kind]);
 files[`${AI}/your-business.md`]=[`# ${p.v.factsHead}`,paras(p.setup),`# ${AI_WORKS}`,paras(p.works),
  ...(nonReady.length?['# FOR YOUR SITUATION',nonReady.map(r=>`## ${String(r.title||r.kind).trim()}\n\n${paras(r.body)}`).join('\n\n')]:[])].join('\n\n')+'\n';
 files[`${AI}/prompts.md`]=['# Ready prompts','Copy a prompt as written and fill only the [square brackets]. Each says what may go in and how to check the answer.',
  ...p.order.map(id=>`## ${id} — ${p.names[id]}\n\n${(p.promptsById[id]||[]).length?p.promptsById[id].map(paras).join('\n\n'):`No ready prompt in the Blueprint for this workflow; ${p.wfFile(id)} has the steps.`}`)].join('\n\n')+'\n';
 files[`${AI}/rollout.md`]=['# Rollout: the first 90 days',paras(p.how),'## Roadmap',paras(p.roadmap)||'See the roadmap in your Blueprint.',
  '## Acceptance and rollback, per workflow',p.order.map(id=>{const a=p.acceptance[id];return `### ${id} — ${p.names[id]}\n\n- Owner: ${a.owner}\n- Test: ${a.test}\n- Expected: ${a.expected}\n- If it fails: ${a.failure}\n- Rollback: ${a.rollback}`;}).join('\n\n'),
  ...(p.sharedOwnership?['## Shared ownership and transfer',p.sharedOwnership]:[]),...(p.unplanned?['## Ranked, not planned in this Blueprint',paras(p.unplanned)]:[])].join('\n\n')+'\n';
 files[`${AI}/${ONE_FILE}`]=p.text;
 // governance/: the rules the AI works under, per workflow, and what not to do yet.
 const sec=approved.sections?.['Security and permissions']||[],gate=approved.sections?.['Automation inventory']||[];
 files['governance/rules.md']=['# Rules your AI works under','Every workflow keeps a person at its approval point. Nothing is sent, bought, deleted or changed on an account without '+(p.v.solo?'your yes.':`the Approver's yes. Who that is: YOUR-SETUP.md, "${LIST_TITLE}".`),
  ...p.order.map(id=>{const s=sec.find(r=>r.workflow_id===id),g=gate.find(r=>r.workflow_id===id);// The person who does the work keeps their title; who says yes stands once, in YOUR-SETUP.md.
const legal=legalGateIn((approved.sections?.['Prioritized opportunities']||[]).find(r=>r.workflow_id===id)?.effort);
return `## ${id} — ${p.names[id]}\n\n${legal?`- ${legal}\n`:''}- Owner: ${p.acceptance[id].owner}\n- Who says yes: ${p.v.solo?'you':APPROVER}${g?`\n- Human gate: ${g.human_gate}`:''}${s?`\n- Data: ${s.data_classification}\n- Permission: ${s.permission}\n- Kept for: ${s.retention}\n- Tool data rules: ${s.tool_data_rules||'as in your Blueprint'}`:''}`;}),
  ...(p.skips.length?['## What not to do yet',p.skips.join('\n')]:[])].join('\n\n')+'\n';
 // grow/: the growth moves, when the Blueprint has them (business buyers).
 const moves=approved.sections?.['Growth moves']||[];
 if(moves.length)files['grow/growth-moves.md']=['# Growth moves',...moves.map(m=>[`## ${m.move_id}${typeof m.title==='string'&&m.title.trim()?' — '+m.title.trim():''}`,paras(m.why),paras(m.pitch),paras(m.strategy),
  // Trial 15 Dec 2026: week-1 steps point at a move's prompt, which lives in its steps; the file printed only why, pitch and strategy.
  ...[['Steps',m.steps],['Mistakes to avoid',m.mistakes],['Exceptions',m.exceptions],['Rhythm',m.rhythm],['The one number',m.one_number]].filter(([,v])=>String(v||'').trim()).map(([h,v])=>`### ${h}\n\n${listItems(v).length>1?listItems(v).map(x=>'- '+x).join('\n'):paras(v)}`)].join('\n\n'))].join('\n\n')+'\n';
 for(const id of p.order){
  const a=p.acceptance[id],rows=p.roadmapRows.filter(r=>r.workflow_id===id),pick=picks.find(r=>r.id===id);
  files[p.wfFile(id)]=[`# ${id} — ${p.names[id]}`,`Owner: ${a.owner}.${p.v.solo||a.owner==='you'?'':' Hand this file to them.'} It is everything this workflow needs, and works on its own.`,
   '## Done-test',`- Test: ${a.test}\n- Expected: ${a.expected}\n- If it fails: ${a.failure}\n- Rollback: ${a.rollback}`,
   ...(rows.length?['## When',oneCheckRows(rows).map(r=>`- Days ${r.window||'?'}: ${r.action} (exit gate: ${r.exit_gate})`).join('\n')]:[]),
   ...(pick?[pickSection(pick,setup)]:[]),
   '## Steps, settings and prompts',paras(p.plannedById[id]),'## Made-up cases','When a step says to try it on made-up cases, ask your AI to write them first: as many as the step says, shaped like its inputs, with no real names, customers or figures.',...(p.v.solo?[]:['## Stepping in for someone','If a step asks you to enter figures or give a yes and you cannot open or edit the file it names, put it in writing in a file you can edit, or send it to the file\'s owner, with your name and the date. Ask for the text itself before you say yes to anything you cannot open.'])].join('\n\n')+'\n';
 }
 // Each tested spreadsheet, already built, beside its workflow file. A workflow with no tested design has none.
 for(const s of sheetFiles(decisions).filter(s=>p.order.includes(s.workflow_id))){
  files[s.name]=s.bytes;
  const doc=p.wfFile(s.workflow_id),file=s.name.slice('workflows/'.length);
  if(!files[doc].includes(file))files[doc]+=`\n## Your sheet\n\nOpen ${file}, already built, in this folder.\n`;
 }
 const team=teamMessage({p,answers,family,lane});
 if(team)files[TEAM_FILE]=team.file;
 for(const r of ready)files[readyFile(r)]=`# ${READY[r.kind]}${r.title?` — ${String(r.title).trim()}`:''}\n\nReady to send. Read it once, change anything that is not right, then send it.\n\n${paras(r.body)}\n`;
 const note=bossNote(answers,approved.sections,{order:p.order,names:p.names,acceptance:p.acceptance,start:p.start,company:p.company});
 if(note)files[BOSS_NOTE_FILE]=note;
 if(rec.inside)files['ready-to-send/it-security-request.md']=itRequest(p,approved,rec,kitMethods(answers,false).some(m=>m.id==='night-shift'),stamped?IT_ASK:'',setup.noSchedule?setup.ai.name:'');
 Object.assign(files,dashboardFiles(rec,answers,lane));
 const dashboard=!!files['dashboard/SETUP.md'];
 // The six saved-links upgrades (16 Dec 2026): corrections log, operating habits, build specs, AI search, legal checklist.
 const upgrades=kitUpgrades({approved,answers,p,files,personal:family==='personal'||lane==='personal',dashboard,ctx:{family,lane,modes:modeOrder(rec).filter(m=>rec.allowed.has(m)),inside:!!rec.inside,noScheduleOn:setup.noSchedule?setup.ai.name:''}});Object.assign(files,upgrades.files);
 // The agent pack (agent panel, 27 Dec 2026). Picks only; null for an order placed before the three questions existed.
 const agent=agentPack(agentPick(answers),{company:p.company,startName});
 if(agent){
  const add=(n,t)=>{if(t&&files[n])files[n]=`${files[n].trimEnd()}\n\n${t}\n`;};
  Object.assign(files,agent.files);
  for(const n of ['CLAUDE','AGENTS','GEMINI'])add(`${AI}/${n}.md`,agent.rule);
  add(`${AI}/skills/night-shift/SKILL.md`,agent.nightLine);
 }
 // The account checklist (owner's ask 27 Dec 2026): every kit for an order placed since the three agent questions.
 const safe=stamped?keepItSafe(setup):null;
 if(safe){
  files[SAFE_FILE]=safe.file;
  for(const n of [AGENT_FILE,HELPER_FILE])if(files[n])files[n]=`${files[n].trimEnd()}\n\n${safe.agent}\n`;
 }
 files['INTERVIEW-ME.md']=['# Your opening interview',`Send this to your AI first, before the first step of SETUP-GUIDE-PROMPT.md. It asks you a few questions, writes your plan, gathers what you need, then starts ${p.start} — ${startName}.`,interviewParts(setup),...(agent?[agent.interview]:[]),
  '```\nInterview me before we start, in the order above. Put every question in one message, with your suggestion beside each, so I can answer them all at once. In the same message ask what has changed since my Blueprint, which tools I can open today, '+(p.v.solo?'':'who the Approver is for my first workflow, ')+'and what I want to see working this week. Write PLAN.md with my money cap, safety choice and Pace at the top, check GATHER-FIRST.md, ask for everything still missing in one message, and start the plan at my Pace.\n```',
  rec.mode==='terminal'?'Terminal mode keeps your platform files in step: re-run the setup prompt after you change a rule.':'At the end, ask your AI to print the complete, updated text of each platform file it uses (the project instructions, CLAUDE.md, AGENTS.md or GEMINI.md), labeled with today\'s date, and paste each one over the old one.',...(team?[team.interview.trim()]:[])].join('\n\n')+'\n';
 files['SETUP-GUIDE-PROMPT.md']=coachPrompt(p,answers,rec,files,setup.noSchedule?setup.ai.name:'',setup.ai);
 const items=gatherItems(setup,{dashboard,costRows:(approved.sections?.['Cost assumptions']||[]).map(r=>({...r,name:p.names[r.workflow_id]||'workflow'}))});
 files['GATHER-FIRST.md']=gatherFirstPage(setup,items,{onlyYou:onlyYou(rec,{dashboard,it:rec.inside,personal:setup.personal}),costTable:signUp(p,approved,rec,{dashboard,github:usesGitHub(setup)}),first:safe?.gather});
 const who=p.v.solo?null:approverList(answers,{family,decisions,ids:p.order,names:p.names});
 files['YOUR-SETUP.md']=yourSetupPage(setup,{approvers:approverLines(who),approversIntro:who?approverIntro(who,'your files say'):'',one:p.v.solo,dashboard,picks:pickList(picks,p),order:p.general.find(r=>r.kind==='unit_sequencing'&&String(r.body||'').trim())});
 if(agent)files['YOUR-SETUP.md']=`${files['YOUR-SETUP.md'].trimEnd()}\n\n${agent.setup}\n`;
 files['RUN-WHERE.md']=runWherePage(setup,{builds:lean.builds});
 files['RUN-LEAN.md']=leanGuide(lean);
 files['your-answers.json']=JSON.stringify(stored,null,2)+'\n';
 // SHIP READY: the one running list, seeded with what the kit leaves for later so the first chat already knows.
 files[OPEN_WORK]=openWorkList(p,family);
 const label=lane==='personal'?'Your personal kit':lane==='business'?'Your business kit':'Your AI kit';
 files['START-HERE.md']=[`# ${label}${p.company&&lane!=='personal'?` — ${p.company}`:''}`,
  `This folder sets up the AI you use so it knows ${family==='personal'||lane==='personal'?'your household':'your business'}, works through your Blueprint on its own 30/60/90 schedule, and asks before it does anything that matters. It is private${family==='personal'||lane==='personal'?'':` to ${p.company||'you'}: do not share it outside ${p.v.solo?'your business':'your team'}`}.${lane?` Set it up in your ${lane==='personal'?'personal AI account, never the one you use for work':'work AI account, never your personal one'}; the ${lane==='personal'?'business':'personal'} kit goes in the other.`:''}`,
  ...(agent?[agent.start]:[]),
  ...(safe?[safe.start]:[]),
  `## Day 0: gather once (about ${gatherMinutes(items)} minutes), then your AI works without stopping`,
  'Or one step at a time, if you pick that in the interview. Three steps:\n\n1. Read YOUR-SETUP.md: your setup on one page, and how to change any part of it.\n2. Open GATHER-FIRST.md and get the items ready.\n3. Paste the Day 1 prompt below into your AI.',
  dayOne(p,answers,rec,setup.ai),
  onPhone(answers)?`## How you'll set up\n\nOn your phone or tablet, use your AI in its app or website and follow the web steps.`
  :`## How you'll set up\n\nRecommended for you: **${MODES.find(m=>m.id===rec.mode).title} mode** (${MODES.find(m=>m.id===rec.mode).what}). The other two modes are in the same guides, right after it.${rec.inside?' Modes your IT has not allowed are marked "'+line('it_mode_needs_ok')+'".':''}`,
  '## Your first workflow',
  `${p.start} — ${startName}. Owner: ${p.ownerStart}.`,
  ...firstStepBlock(startRow,decisions),
  `Done when the check in ${p.wfFile(p.start)} passes.`,
  '## Nothing gets left behind',
  `${OPEN_WORK} is your one list of what is not finished. Your AI reads it at the start of a chat, says what is still open, and adds anything it skips (the rule is called SHIP READY and is already in your rules files). Ask "what's left?" any time. ${platformOf(rec,setup.ai)==='Amazon Bedrock'?`Using the Bedrock playground? It keeps nothing between sessions: when your AI prints a newer list, save it over ${OPEN_WORK} and paste it into your next chat.`:platformOf(rec,setup.ai)==='Copilot'?`Using your Copilot notebook? Keep ${OPEN_WORK} in its References; when your AI prints a newer list, replace the file with it, or paste the list into your next chat.`:`Using a chat app? Add ${OPEN_WORK} to your project's files; when your AI prints a newer list, replace the file with it, or paste the list into your next chat.`} You can say "leave that out" and it is not raised again. Nothing on the list is sent, bought, deleted or made live without ${p.v.solo?'your':"the Approver's"} yes.`,
  '## Reference',
  `The steps above are all you need to start. Everything else in this folder waits until a step names it.${onPhone(answers)?` The desktop-app and terminal steps in ${AI}/ are for a computer: skip them on your phone.`:''}`,
  [onPhone(answers)?`- ${AI}/ — your AI system: the web steps, the rules files, skills and prompts.`:`- ${AI}/ — your AI system: SETUP.md (three modes), a guide per tool, the rules files, skills and prompts.`,
   `- ${OPEN_WORK} — your one list of what is not finished yet.`,
   ...(dashboard?['- dashboard/ — your private dashboard page and its setup guide, in three modes.']:[]),
   `- workflows/ — one file per workflow (${p.order.length}).${p.v.solo?' Each works on its own.':' Hand each one to its owner.'}`,
   '- governance/ — the rules your AI works under, and what not to do yet.',...upgrades.index,...(agent?agent.index:[]),...(safe?[safe.index]:[]),...(upgrades.files[`${AI}/skills/night-shift/SKILL.md`]?['- Night shift is off until you say "turn on night shift"'+(onPhone(answers)?'':' (your coach asks as step A ends'+(!noComputerQuestion(setup)?', if a computer stays on':setup.ai.name==='Copilot'?', once IT has allowed scheduled prompts':'')+')')+'; its steps are in '+AI+'/skills/night-shift/SKILL.md.']:[]),...(moves.length?['- grow/ — your growth moves.']:[]),
   ...(ready.length||rec.inside||team?['- ready-to-send/ — notes and requests, ready to send.']:[]),...(team?[`- ${TEAM_LINE}`]:[]),
   '- RUN-WHERE.md — where your jobs run.','- SETUP-GUIDE-PROMPT.md — turns your AI into your setup coach.','- INTERVIEW-ME.md — your opening interview.',
   '- RUN-LEAN.md — how to keep your AI quick, its cost predictable, and inside its limits.','- your-answers.json — your own answers, for your AI (and for us, if you need a fix after day 7).','- CHECKSUMS.txt — a fingerprint of every file.'].join('\n'),
  `Where a setup guide was checked against a vendor's own help pages, it lists them, with the date, at its end. Questions about the Blueprint: hello@wekeepyouspry.com.`].join('\n\n')+'\n';
 // The order lists point at the workflow file for its test instead of carrying the whole test inline.
 const shortCheck=t=>t.replace(/^(\d+\. (W\d+)\b.*?) Done when this check passes\. Test: [^\n]*$/gm,(m,head,id)=>`${head} Done when the check in ${p.wfFile(id)} passes.`);
 // The writer keeps multi-line text on one line with " ¶ ": each is a line break in the kit too, and a list item's next lines stay indented.
 const lineBreaks=t=>t.split('\n').map(l=>l.replace(/[ \t]*¶[ \t]*/g,'\n'+(/^\s*(?:- |\d+\. )/.test(l)?'  ':''))).join('\n');
 // In the kit the handoff is the file named everything-in-one.txt, so every file calls it by the name the buyer can find.
 const fileName=t=>t.replace(/\b[Tt]he handoff file\b/g,ONE_FILE);
 for(const [n,t] of Object.entries(files))if(n!=='your-answers.json'&&typeof t==='string')files[n]=fileName(lineBreaks(shortCheck(oneDoor(t))));
 return {name:handoffZipName(p.company,lane),files,workflowIds:p.order.slice(),rec,technical:family==='technology',setup};
}
// OPEN-WORK.md as it leaves us: every workflow not built yet with its real date, and the steps only the buyer can do.
function openWorkList(p,family){
 const cell=v=>String(v||'').replace(/\s+/g,' ').replace(/\|/g,'/').trim();
 const owner=id=>p.v.solo?'you':cell(p.owner(id))||'the owner';
 const waits=id=>workflowWaits({id,start:p.start,order:p.order,roadmapRows:p.roadmapRows,solo:p.v.solo});
 return [`# Open work${p.company?` — ${p.company}`:''}`,
  `The one list of what is not finished. Your AI reads it first, says what is still open, adds anything it skips the same turn, and takes a line off only when the work is really done. "waits: none" means your AI can work on it now, on a test copy; the ask-first list in your rules still applies.`,
  `No files in your chat? Copy this list and paste it at the start of your next chat.`,
  ['## Open','- Build your AI system and try it on made-up examples (coach step A) | why: not built yet | who: your AI | waits: none',...p.order.map(id=>`- Set up ${id} ${cell(p.names[id])} | why: not built yet | who: ${owner(id)} | waits: ${waits(id)}`),
   '- The items in GATHER-FIRST.md | why: only you can create, grant or sign them; meanwhile your AI builds step A and tries each workflow on made-up examples | who: you | waits: you'].join('\n'),
  '## Left out by your choice\n(nothing yet)'].join('\n\n')+'\n';
}
// The files that must carry the SHIP READY rule.
export const SHIP_READY_FILES=['START-HERE.md',`${AI}/CLAUDE.md`,`${AI}/AGENTS.md`,`${AI}/GEMINI.md`,`${AI}/chatgpt-instructions.txt`,`${AI}/gemini-gem.txt`,
 `${AI}/skills/gemini-skill/SKILL.md`,`${AI}/skills/cursor/.cursor/rules/spry-blueprint.mdc`];
// The PD88 tree. A kit missing any of these, a workflow's file, a setup mode, a safety line or the SHIP READY rule is never served (500).
export const REQUIRED_FILES=['START-HERE.md',OPEN_WORK,'SETUP-GUIDE-PROMPT.md','YOUR-SETUP.md','GATHER-FIRST.md','RUN-WHERE.md','RUN-LEAN.md','INTERVIEW-ME.md','your-answers.json',
 ...SETUP_PATHS.map(([f])=>`${AI}/${f}.md`),`${AI}/SETUP.md`,`${AI}/terminal-mode/SETUP-PROMPT.md`,`${AI}/CLAUDE.md`,`${AI}/AGENTS.md`,`${AI}/GEMINI.md`,
 `${AI}/chatgpt-instructions.txt`,`${AI}/gemini-gem.txt`,`${AI}/skills/gemini-skill/SKILL.md`,`${AI}/skills/cursor/.cursor/rules/spry-blueprint.mdc`,
 `${AI}/your-business.md`,`${AI}/prompts.md`,`${AI}/rollout.md`,`${AI}/${ONE_FILE}`,'governance/rules.md'];
const SHELL=/(^|\s)(cd|curl|npm|npx|git|brew|irm|wrangler|node|python3?)\s+\S|\bwrangler\b|\$ /m;
const AFFILIATE=/[?&](ref|aff[a-z_]*|via)=|utm_source=partner/i;
export function kitFindings(files,workflowIds,{rec={mode:'web'},technical=false,setup=null}={}){
 const out=[],has=f=>String(files[f]||'').trim().length>0;
 for(const f of REQUIRED_FILES)if(!has(f))out.push(`missing ${f}`);
 for(const f of SHIP_READY_FILES)if(!String(files[f]||'').includes('SHIP READY'))out.push(`ship ready rule missing: ${f}`);
 for(const id of workflowIds)if(!Object.keys(files).some(f=>f.startsWith(`workflows/${id}-`)&&has(f)))out.push(`missing workflows/${id}-*.md`);
 // PD156 TEST: every setup guide carries all three modes; every terminal guide carries the four safety lines.
 for(const f of Object.keys(files).filter(f=>/(^|\/)SETUP\.md$/.test(f)))for(const m of MODES)if(!String(files[f]).includes(MODE_HEADING[m.id]))out.push(`setup mode missing: ${f} lacks ${m.title} mode`);
 for(const f of Object.keys(files).filter(f=>/(^|\/)terminal-mode\//.test(f)||/(^|\/)SETUP\.md$/.test(f)))for(const l of TERMINAL_SAFETY)if(!String(files[f]).includes(l))out.push(`terminal safety line missing in ${f}: ${l}`);
 // PD120/PD156 hard check: a non-technology buyer's recommended mode has no shell, git or wrangler step.
 if(!technical&&rec.mode!=='terminal')for(const f of Object.keys(files).filter(f=>/(^|\/)SETUP\.md$/.test(f))){
  const t=String(files[f]),at=t.indexOf(MODE_HEADING[rec.mode]),next=MODES.map(m=>t.indexOf(MODE_HEADING[m.id],at+1)).filter(i=>i>at),body=t.slice(at,next.length?Math.min(...next):undefined);
  if(SHELL.test(body))out.push(`recommended ${rec.mode} mode in ${f} carries a terminal command`);
  for(const [p,mode] of SETUP_PATHS.map(([p,m])=>[p,m]))if(mode===rec.mode&&body.includes(p)&&SHELL.test(files[`${AI}/${p}.md`]||''))out.push(`recommended guide ${p} carries a terminal command`);
 }
 // PD157 TEST: every file the coach names exists in the tree.
 for(const m of String(files['SETUP-GUIDE-PROMPT.md']||'').matchAll(COACH_FILE)){const f=m[1];if(!(f.endsWith('/')?Object.keys(files).some(k=>k.startsWith(f)):has(f)))out.push(`coach names a missing file: ${f}`);}
 // Notice 2 ("no commission"): no link in the kit carries an affiliate or referral parameter.
 // your-answers.json is the buyer's own answers as they typed them (a competitor link may carry its own ?ref=), not a link we give.
 for(const [f,t] of Object.entries(files))if(f!=='your-answers.json'&&typeof t==='string'&&(t.match(/https?:\/\/\S+/g)||[]).some(u=>AFFILIATE.test(u)))out.push(`affiliate parameter in a link: ${f}`);
 if(setup)out.push(...setupFindings(files,setup));
 return out;
}
export function checkHandoffTree(files,workflowIds,opts){
 const f=kitFindings(files,workflowIds,opts);
 if(f.length)throw Object.assign(Error('Handoff kit incomplete: '+f.slice(0,8).join('; ')),{status:500});
 return true;
}
const sha256=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof b==='string'?new TextEncoder().encode(b):b)),x=>x.toString(16).padStart(2,'0')).join('');
// CHECKSUMS.txt (PD88): the SHA-256 of every file, in the sha256sum format, so `sha256sum -c` or any checker reads it,
// headed by the order's Blueprint ID (PD142) as a # comment line, so the kit names the Blueprint it belongs to; an order
// with no ID gets a plain heading and no word about one.
export async function withChecksums(files,{blueprintId=null,preview=false}={}){
 const id=blueprintIdText(blueprintId,{preview}),lines=[id?`# Blueprint ID: ${id}`:'# SHA-256 of every file in this kit'];for(const [n,b] of Object.entries(files))lines.push(`${await sha256(b)}  ${n}`);
 return {...files,'CHECKSUMS.txt':lines.join('\n')+'\n'};
}
// One kit, or for a combined buyer the business kit (lane 'business') or the personal kit (lane 'personal'). The business
// kit is refused if any personal-lane workflow, answer or bill is in it (PD87/PD88 hard check).
export async function handoffZip(approved,answers={},opts={}){
 const lane=opts.lane||(isCombined(answers)?'business':'');
 if(lane&&!isCombined(answers))throw Object.assign(Error('Only a combined buyer has a business and a personal kit.'),{status:409});
 const data=lane?laneData(approved,lane):approved,ans=lane?laneAnswers(answers,lane):answers;
 // Read the stamp from the order itself: the personal side's re-read answers do not carry it.
 const steps=lane?weekOneSteps(approved):[],week1=lane?steps.filter(s=>s.household===(lane==='personal')):undefined;
 const {name,files,workflowIds,rec,technical,setup}=handoffZipFiles(data,ans,{...opts,lane,week1,unmarked:!steps.some(s=>s.household),stamped:answers?.agent_quiz===1});
 checkHandoffTree(files,workflowIds,{rec,technical,setup});
 if(lane==='business')assertNoPersonalInBusiness(files,{data:approved,answers});
 const all=await withChecksums(files,{blueprintId:approved?.blueprint_id??null,preview:approved?.preview===true});
 return {name,body:storedZip(all),files:all};
}
