// The Bring Your Own AI handoff as a zip (owner's asks, 11 Dec 2026: "that file needs step by step instructions for
// setting it up on web desktop or terminal cli", "We can deliver a handoff zip if needed it doesn't have to be relegated
// to 1 page", "Our blueprint ... gives our customers the handoff for their own LLM to set up the config for everything").
// Built only from the verified publication and the buyer's intake, through renderLLMHandoff's own parts: no model call,
// no second wording of the plan. Customer-private: served only by the signed-in export route.
import {renderLLMHandoff,AI_WORKS} from './assessment-llm-handoff.mjs';
import {storedZip} from './assessment-exports.mjs';

// Every click path and command in 1-set-up/ was read on these vendor pages on this date (brief rule: never invent a menu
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
 cursor_rules:'https://docs.grok.com/build/agents-window/rules'}};
const CHECKED=new Date(VENDOR_DOCS.checked+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
export const ONE_FILE='everything-in-one.txt';
// The nine set-up paths (brief scope 1). Order = START-HERE's table.
export const SETUP_PATHS=[
 ['chatgpt-web','ChatGPT in a browser','about 10 minutes'],['chatgpt-desktop','ChatGPT desktop app (Mac or Windows)','about 15 minutes'],
 ['claude-web','Claude in a browser','about 10 minutes'],['claude-desktop','Claude desktop app (Mac or Windows)','about 15 minutes'],
 ['claude-code-terminal','Claude Code in a terminal','about 20 minutes'],['gemini-web','Gemini in a browser','about 10 minutes'],
 ['gemini-terminal','Gemini CLI or Antigravity CLI in a terminal','about 20 minutes'],['codex-terminal','Codex CLI in a terminal','about 20 minutes'],
 ['cursor','Cursor (desktop editor)','about 20 minutes']];
// Ready-to-send records ("For your situation") get their own file so the person who sends them can find them.
const READY={team_note:'A note to your team',approval_request:'The approval request',exec_sponsor_memo:'Executive sponsor memo',dept_head_brief:'Department head alignment brief',sponsor_pitch:'Pitch to your sponsor',it_precheck:'IT and security pre-check'};
const slug=(v,n=40)=>String(v||'').normalize('NFKD').replace(/[^\x00-\x7f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,n).replace(/-+$/,'');
export const handoffZipName=company=>{const s=String(company||'').normalize('NFKD').replace(/[^\x00-\x7f]/g,'').replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/,'');return `SPRY-AI-Handoff-${s||'Blueprint'}.zip`;};
// Plain lines read as separate paragraphs in any Markdown viewer and stay readable in a text editor.
const paras=t=>String(t||'').split('\n').map(l=>l.trimEnd()).join('\n\n').replace(/\n{3,}/g,'\n\n');
const steps=list=>list.map((s,i)=>`${i+1}. ${s}`).join('\n');
const sources=keys=>`Steps checked against the vendors' own help pages on ${CHECKED}:\n${keys.map(k=>`- ${VENDOR_DOCS.sources[k]}`).join('\n')}\nMenus change. If a button is not where a step says, look for the same word nearby, or use another path in 1-set-up/.`;

function guides(p){
 const first=`Start with ${p.start}.`,label=`${p.company||'Our'} AI Blueprint`;
 const check=`Check it works. Ask it: "What is my first workflow, who signs it off, and what will you never do without a yes first?" A good answer names ${p.start} — ${p.startName}, says ${p.ownerStart} signs it off, and lists asking first before live data, sending anything, spending money, deleting anything and changing accounts or settings.`;
 const fix=file=>/terminal|cursor/.test(file)?'If it says it cannot see the Blueprint, it did not start inside the unzipped folder: go into the folder and start it again.':'If it says it cannot see the Blueprint, the file did not upload: repeat the upload step.';
 const unzip='Unzip this download (double-click it on a Mac; on Windows right-click it and choose Extract All). Keep the folder somewhere you can find it, such as Documents.';
 const folder=`Unzip this download into a folder of its own, for example Documents/${p.folder}. The unzipped folder already holds CLAUDE.md, AGENTS.md and GEMINI.md at its top level, so the tool reads your setup the moment it starts there.`;
 const cd=`In the terminal, go into that folder. Mac or Linux: cd ~/Documents/${p.folder} — Windows PowerShell: cd $HOME\\Documents\\${p.folder}`;
 const firstPrompt=`Type your first prompt: "${first} Read ${ONE_FILE} first, then run the opening interview." It interviews you briefly (${AI_WORKS}), then drafts ${p.start}'s first piece in this folder for you to read. Nothing is sent, bought or connected without your yes.`;
 const g=(file,title,who,needs,list,keys,extra='')=>[file,`# Set up: ${title}\n\n${who}\n\n**You need:** ${needs}\n\n**Time:** ${SETUP_PATHS.find(x=>x[0]===file)[2]} to your first result.\n\n## Steps\n\n${steps(list)}\n\n## ${check.split('. ')[0]}\n\n${check.slice(check.indexOf('. ')+2)} ${fix(file)}${extra?`\n\n${extra}`:''}\n\n---\n\n${sources(keys)}\n`];
 return Object.fromEntries([
  g('chatgpt-web','ChatGPT in a browser','For you if you already use ChatGPT at chatgpt.com.','a ChatGPT account. A project holds 5 files on Free, 25 on Go and Plus, 40 on Business and Enterprise; you add 1.',[
   unzip,'Go to chatgpt.com and sign in.',
   `In the sidebar, hover over **Projects** and select the **+** next to it. Name the project "${label}" and select **Create project**.`,
   'In the project, open the **•••** menu at the top right and choose **Project settings**.',
   'Open 2-paste-in/chatgpt-instructions.txt from the folder, copy all of it, and paste it into the **Instructions** field.',
   `Upload ${ONE_FILE} from the folder to the project's files.`,
   `Start a new chat inside the project and send: "${first}"`,
   `Answer its short opening interview. It then drafts ${p.start}'s first piece for you to read.`],['chatgpt_projects']),
  g('chatgpt-desktop','ChatGPT desktop app','For you if you prefer an app on your Mac or Windows computer. The app uses the same ChatGPT account and projects as the website.','a ChatGPT account. Mac: macOS 14 or later (Apple silicon or Intel). Windows: Windows 10 or later.',[
   'Make the project first in a browser: follow steps 1 to 6 of chatgpt-web.md. Projects you already have appear in the app under **Projects**.',
   'Download the app from chatgpt.com/download, open the file and install it.',
   'Open the app and sign in with the same ChatGPT account.',
   'Select **ChatGPT** from the menu, then **Chat** from the toggle.',
   `Under **Projects**, open "${label}" and choose **Chat**. Send: "${first}"`,
   `Answer its short opening interview. It then drafts ${p.start}'s first piece for you to read.`],['chatgpt_desktop','chatgpt_mac']),
  g('claude-web','Claude in a browser','For you if you use Claude at claude.ai.','a Claude account. Projects are on every plan; the free plan allows up to five projects.',[
   unzip,'Go to claude.ai and sign in.',
   'Move your pointer to the left edge to open the sidebar and select **Projects** (or go to claude.ai/projects).',
   `Click **+ New Project** at the top right. Name it "${label}" and add a one-line description. If you see **Project coordinator**, turn it off for a classic project.`,
   'Click **Set project instructions**. Open 2-paste-in/CLAUDE.md from the folder, copy all of it, paste it in and click **Save instructions**.',
   `On the project's main page, click **+** and add ${ONE_FILE} from the folder.`,
   `Start a chat in the project and send: "${first}"`,
   `Answer its short opening interview. It then drafts ${p.start}'s first piece for you to read.`],['claude_projects']),
  g('claude-desktop','Claude desktop app','For you if you prefer an app on your Mac or Windows computer. It signs in to the same Claude account as the website.','a Claude account. Mac: macOS 13 (Ventura) or later. Windows: Windows 10 or later.',[
   'Make the project first in a browser: follow steps 1 to 6 of claude-web.md.',
   'Go to claude.ai/download, choose the Mac or Windows version and click **Download**.',
   'Open the downloaded file to install. Launch Claude from Applications (Mac) or the Start menu (Windows).',
   'Sign in with the same account you used for the project.',
   `Open the "${label}" project and start a chat in it. Send: "${first}" If the project does not show in the app, use it on claude.ai in your browser: it is the same account.`,
   `Answer its short opening interview. It then drafts ${p.start}'s first piece for you to read.`],['claude_desktop','claude_projects']),
  g('claude-code-terminal','Claude Code in a terminal','For you, or the person who builds for you, if you want Claude to make real files (templates, checklists, small scripts) in a folder on your computer.','a Claude Pro, Max, Team or Enterprise plan, or a Console account (the free plan does not include Claude Code). Mac: macOS 13 or later. Windows: Windows 10 (1809) or later.',[
   'Open a terminal. Mac: the Terminal app. Windows: PowerShell. New to terminals? Anthropic\'s guide: code.claude.com/docs/en/terminal-guide',
   'Install Claude Code. Mac, Linux or WSL: curl -fsSL https://claude.ai/install.sh | bash — Windows PowerShell: irm https://claude.ai/install.ps1 | iex — Windows CMD: curl -fsSL https://claude.ai/install.cmd -o install.cmd && install.cmd && del install.cmd',
   'Open a new terminal window and run: claude --version — it prints a version number. If it says claude is not found, follow "Fix your PATH" on Anthropic\'s setup page.',
   folder,cd,
   'Run: claude — the first time, follow the browser prompts to log in.',
   'Claude Code reads CLAUDE.md from this folder at the start of every session. To see it, type /context and look for CLAUDE.md under Memory files.',
   firstPrompt],['claude_code','claude_code_memory']),
  g('gemini-web','Gemini in a browser','For you if you use Gemini at gemini.google.com. On personal Google accounts, Gems became skills on 17 November 2026 and are removed on 17 December 2026. Work (Google Workspace) accounts keep Gems until March 2027, so they have a second option below.','a Google account signed in to Gemini (18 or over for skills).',[
   unzip,'Go to gemini.google.com and sign in.',
   'In the sidebar, click **Customize** (if you do not see it, click **More** first), then click **Skills** at the top.',
   'Click **Create**, then **Upload**. Select the folder 2-paste-in/gemini-skill from the unzipped folder (it holds SKILL.md and the Blueprint file). Click **Open**, then **Upload**, review the skill and click **Create**.',
   `In a new chat, type / (or @) and select the skill spry-ai-blueprint. Then send: "${first}"`,
   `Answer its short opening interview. It then drafts ${p.start}'s first piece for you to read.`],['gemini_skills','gemini_transition','gemini_gems'],
   `## Work account that still has Gems (until March 2027)\n\n${steps(['On gemini.google.com, open **Settings**, then select **Gems**, then click **New Gem**.','Name it, then paste all of 2-paste-in/gemini-gem.txt into the instructions.',`Under **Knowledge**, click **Add files** and add ${ONE_FILE}.`,`Click **Save**, open the Gem and send: "${first}"`])}`),
  g('gemini-terminal','Gemini in a terminal','Google has two terminal tools. **Gemini CLI** is now for Gemini Code Assist Standard or Enterprise licences (Google Cloud). Personal Google accounts on Free, Google AI Pro or Ultra moved to **Antigravity CLI** on 18 June 2026. Pick the one your plan uses.','a terminal (Mac: Terminal; Windows: PowerShell) and the Google plan named above.',[
   folder,
   '**Gemini CLI (Code Assist licence):** install it with npm install -g @google/gemini-cli (needs Node.js) or, on a Mac with Homebrew, brew install gemini-cli.',
   '**Antigravity CLI (personal Google account):** Mac or Linux: curl -fsSL https://antigravity.google/cli/install.sh | bash — Windows PowerShell: irm https://antigravity.google/cli/install.ps1 | iex',
   cd,
   'Start the tool in the folder. Gemini CLI: run gemini and choose **Sign in with Google** (for an organisation licence, set your Google Cloud project first). Antigravity CLI: run agy; it opens your browser to sign in with your Google account.',
   'Both read GEMINI.md from the top of this folder; Antigravity CLI also reads AGENTS.md. Both files are already there.',
   firstPrompt],['gemini_cli','gemini_cli_context','antigravity_download','antigravity_install']),
  g('codex-terminal','Codex CLI in a terminal','For you, or the person who builds for you, if you use ChatGPT and want its coding agent to make real files in a folder on your computer.','a paid ChatGPT plan is recommended (an OpenAI API key also works), and a terminal (Mac: Terminal; Windows: PowerShell).',[
   'Install Codex: npm install -g @openai/codex (needs Node.js) or, on a Mac with Homebrew, brew install --cask codex',
   folder,cd,
   'Run: codex — choose **Sign in with ChatGPT**.',
   'Codex reads AGENTS.md from this folder before it starts work. It is already there.',
   firstPrompt],['codex_cli','codex_agents_md']),
  g('cursor','Cursor (desktop editor)','For you, or the person who builds for you, if you use Cursor. Its site now shows "Cursor is now Grok Build" and its documentation sits on docs.grok.com; the app is still downloaded from cursor.com.','a Cursor account. Mac, Windows or Linux.',[
   'Download Cursor from cursor.com/download for your computer, install it and open it. Sign in when it asks.',
   folder,
   'In Cursor, open the unzipped folder.',
   'Cursor reads AGENTS.md from the top of the folder, so your setup is already in place. Optional: to make it an always-on project rule, the same text is in 2-paste-in/.cursor/rules/spry-blueprint.mdc; copy the .cursor folder to the top of any project you want it in (the folder name starts with a dot, so your file browser may hide it).',
   `Open Cursor's agent chat and send: "${first} Read ${ONE_FILE} first, then run the opening interview."`,
   `Answer its short opening interview. It then drafts ${p.start}'s first piece in this folder for you to read.`],['cursor_download','cursor_rules'])]);
}

// Returns {name, files}: every file of the zip, as text.
export function handoffZipFiles(approved,answers={},{preparedFor=''}={}){
 const p=renderLLMHandoff(approved,answers,{preparedFor,setupFiles:true,file:ONE_FILE,zip:true,parts:true});
 const blocks=Object.fromEntries(p.files.map(f=>[f.name,f.text]));
 const agents=blocks['AGENTS.md'],claude=blocks['CLAUDE.md'];
 const ownerStart=p.owner(p.start)||'the owner';
 const folder=slug(p.company?`${p.company} ai`:'spry ai handoff',40)||'spry-ai-handoff';
 const wfFile=id=>`4-workflows/${id}-${slug(p.names[id])||'workflow'}.md`;
 const ready=p.situation.filter(r=>READY[r.kind]&&String(r.body||'').trim());
 const readyFile=r=>`7-ready-to-send/${slug(READY[r.kind])}.md`;
 const startRow=p.roadmapRows.find(r=>r.workflow_id===p.start),startName=p.names[p.start];
 const files={};
 files['START-HERE.md']=[`# Your AI handoff${p.company?` — ${p.company}`:''}`,
  `This folder sets up the AI tool you already use so it knows your business, works through your Blueprint one workflow at a time, and asks before it does anything that matters. It is private to ${p.company||'you'}: do not share it outside ${p.v.solo?'your business':'your team'}.`,
  '## Do this first (about 10 minutes)',
  steps(['Pick the tool you already use from the table below and open its file in 1-set-up/.','Follow its numbered steps. Each one ends with a question to ask, so you know it worked.',`Send "Start with ${p.start}." It asks a few questions, then starts ${p.start} — ${startName}.`]),
  ['| You use | Open | Time |','|---|---|---|',...SETUP_PATHS.map(([f,t,m])=>`| ${t} | 1-set-up/${f}.md | ${m} |`)].join('\n'),
  '## Your first workflow',
  `${p.start} — ${startName}. Owner: ${ownerStart}.${startRow?.action?` First step (days ${startRow.window||'1-30'}): ${startRow.action}`:''} Done when: ${p.done(p.start)}`,
  '## What is in this folder',
  ['- 1-set-up/ — one file per tool, step by step.','- 2-paste-in/ — the text you paste into each tool (instructions files, a Gemini skill, a Cursor rule).',`- 3-your-business.md — your setup, rules and how your AI works with you.`,`- 4-workflows/ — one file per workflow (${p.order.length}).${p.v.solo?' Each works on its own.':' Hand each one to its owner.'}`,'- 5-prompts.md — every ready prompt in one place.','- 6-rollout.md — the 30/60/90-day plan, each workflow\'s acceptance test and rollback.',...(ready.length?[`- 7-ready-to-send/ — ${ready.map(r=>READY[r.kind].toLowerCase()).join(', ')}, ready to send.`]:[]),`- ${ONE_FILE} — all of it in one file, for chat apps that take one upload.`,'- CLAUDE.md, AGENTS.md, GEMINI.md — read by terminal tools that start in this folder.'].join('\n'),
  `Set-up steps were checked against each vendor's own help pages on ${CHECKED}. Questions about the Blueprint: hello@wekeepyouspry.com.`].join('\n\n')+'\n';
 for(const [name,text] of Object.entries(guides({start:p.start,startName,ownerStart,company:p.company,folder})))files[`1-set-up/${name}.md`]=text;
 files['2-paste-in/CLAUDE.md']=claude;files['2-paste-in/AGENTS.md']=agents;files['2-paste-in/GEMINI.md']=agents;
 files['2-paste-in/chatgpt-instructions.txt']=blocks['ChatGPT Project or custom GPT instructions'];
 files['2-paste-in/gemini-gem.txt']=blocks['Gemini Gem instructions'];
 files['2-paste-in/gemini-skill/SKILL.md']=`---\nname: spry-ai-blueprint\ndescription: ${JSON.stringify(`Work from ${p.company?p.company+"'s":p.v.our} SPRY AI Blueprint: setup, rules, workflows, owners and acceptance tests. Use for any task in the Blueprint.`)}\n---\n${claude}`;
 files[`2-paste-in/gemini-skill/${ONE_FILE}`]=p.text;
 files['2-paste-in/.cursor/rules/spry-blueprint.mdc']=blocks['.cursor/rules/spry-blueprint.mdc'];
 const nonReady=p.general.filter(r=>!READY[r.kind]);
 files['3-your-business.md']=[`# ${p.v.factsHead}`,paras(p.setup),`# ${AI_WORKS}`,paras(p.works),
  ...(nonReady.length?['# FOR YOUR SITUATION',nonReady.map(r=>`## ${String(r.title||r.kind).trim()}\n\n${paras(r.body)}`).join('\n\n')]:[]),
  ...(p.skips.length?['# WHAT NOT TO DO YET',p.skips.join('\n')]:[])].join('\n\n')+'\n';
 for(const id of p.order){
  const a=p.acceptance[id],rows=p.roadmapRows.filter(r=>r.workflow_id===id);
  files[wfFile(id)]=[`# ${id} — ${p.names[id]}`,`Owner: ${a.owner}.${p.v.solo?'':' Hand this file to them.'} It is everything this workflow needs, and works on its own.`,
   '## Done-test',`- Test: ${a.test}\n- Expected: ${a.expected}\n- If it fails: ${a.failure}\n- Rollback: ${a.rollback}`,
   ...(rows.length?['## When',rows.map(r=>`- Days ${r.window||'?'}: ${r.action} (exit gate: ${r.exit_gate})`).join('\n')]:[]),
   '## Steps, settings and prompts',paras(p.plannedById[id])].join('\n\n')+'\n';
 }
 files['5-prompts.md']=['# Ready prompts','Copy a prompt as written and fill only the [square brackets]. Each says what may go in and how to check the answer.',
  ...p.order.map(id=>`## ${id} — ${p.names[id]}\n\n${(p.promptsById[id]||[]).length?p.promptsById[id].map(paras).join('\n\n'):'No ready prompt in the Blueprint for this workflow; its file in 4-workflows/ has the steps.'}`)].join('\n\n')+'\n';
 files['6-rollout.md']=['# Rollout: 30, 60 and 90 days',paras(p.how),'## Roadmap',paras(p.roadmap)||'See the roadmap in your Blueprint.',
  '## Acceptance and rollback, per workflow',p.order.map(id=>{const a=p.acceptance[id];return `### ${id} — ${p.names[id]}\n\n- Owner: ${a.owner}\n- Test: ${a.test}\n- Expected: ${a.expected}\n- If it fails: ${a.failure}\n- Rollback: ${a.rollback}`;}).join('\n\n'),
  ...(p.sharedOwnership?['## Shared ownership and transfer',p.sharedOwnership]:[]),...(p.unplanned?['## Ranked, not planned in this Blueprint',paras(p.unplanned)]:[])].join('\n\n')+'\n';
 for(const r of ready)files[readyFile(r)]=`# ${READY[r.kind]}${r.title?` — ${String(r.title).trim()}`:''}\n\nReady to send. Read it once, change anything that is not right, then send it.\n\n${paras(r.body)}\n`;
 files[ONE_FILE]=p.text;
 // Unzipped, the folder is a ready terminal project: Claude Code, Codex, Gemini/Antigravity CLI and Cursor read these.
 files['CLAUDE.md']=claude;files['AGENTS.md']=agents;files['GEMINI.md']=agents;
 return {name:handoffZipName(p.company),files,workflowIds:Object.keys(p.names)};
}
// A zip missing any set-up path, paste-in file, START-HERE or a workflow's file is never served (fails closed, 500).
export const REQUIRED_FILES=['START-HERE.md',...SETUP_PATHS.map(([f])=>`1-set-up/${f}.md`),'2-paste-in/CLAUDE.md','2-paste-in/AGENTS.md','2-paste-in/GEMINI.md',
 '2-paste-in/chatgpt-instructions.txt','2-paste-in/gemini-gem.txt','2-paste-in/gemini-skill/SKILL.md','2-paste-in/.cursor/rules/spry-blueprint.mdc',
 '3-your-business.md','5-prompts.md','6-rollout.md',ONE_FILE,'CLAUDE.md','AGENTS.md','GEMINI.md'];
export function checkHandoffTree(files,workflowIds){
 const missing=REQUIRED_FILES.filter(f=>!String(files[f]||'').trim());
 for(const id of workflowIds)if(!Object.keys(files).some(f=>f.startsWith(`4-workflows/${id}-`)&&String(files[f]).trim()))missing.push(`4-workflows/${id}-*.md`);
 if(missing.length)throw Object.assign(Error('Handoff zip incomplete: '+missing.join(', ')),{status:500});
 return true;
}
export function handoffZip(approved,answers,opts){const {name,files,workflowIds}=handoffZipFiles(approved,answers,opts);checkHandoffTree(files,workflowIds);return {name,body:storedZip(files)};}
