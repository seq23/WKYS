// Kit method: the night shift (the owner's yes 22 Dec 2026, the panel's reshape in ~/Work/tasks/wkys-kit-panel.md item A).
// Off until the buyer says "turn on night shift". It works only the steps whose task sheet says `Waits: none`, never anything on
// the ask-first list. render(ctx) reads the buyer's own setup: ctx = {personal, family, lane, modes, inside} from
// server/handoff-zip.mjs (modes = the setup modes their IT allows, recommended first), askFirst = the one ask-first list
// (server/assessment-llm-handoff.mjs ASK_FIRST_LIST, passed in so it is never retyped). Built in code: no model call, no new question.
import {ASK_FIRST_LIST} from '../../server/assessment-llm-handoff.mjs';
import {APPROVAL_LINE,FOLDER_LINE} from '../../server/your-setup.mjs';

// Vendor pages read for the sources line, and the date they were read. Names, limits and menus change: the skill says so.
export const NIGHT_SHIFT_SOURCES=Object.freeze({checked:'2026-12-23',sources:Object.freeze({
 claude_scheduled:'https://code.claude.com/docs/en/scheduled-tasks',
 claude_desktop:'https://code.claude.com/docs/en/desktop-scheduled-tasks.md',
 claude_cli:'https://code.claude.com/docs/en/cli-reference',
 claude_modes:'https://code.claude.com/docs/en/permission-modes',
 chatgpt_tasks:'https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt',
 claude_cowork:'https://claude.com/docs/cowork/scheduled-tasks',
 claude_bedrock:'https://code.claude.com/docs/en/amazon-bedrock',
 claude_3p_install:'https://claude.com/docs/third-party/claude-desktop/installation',
 claude_3p_bedrock:'https://claude.com/docs/third-party/claude-desktop/bedrock',
 claude_3p_scheduled:'https://claude.com/docs/third-party/claude-desktop/scheduled-tasks',
 m365_schedule:'https://support.microsoft.com/en-US/Microsoft-365-Copilot/schedule-your-most-used-Copilot-prompts',
 m365_limits:'https://learn.microsoft.com/en-us/microsoft-365/copilot/scheduled-prompts',
 github_assign:'https://docs.github.com/en/copilot/how-tos/use-copilot-agents/cloud-agent/use-cloud-agent-on-github',
 github_agent:'https://docs.github.com/en/copilot/concepts/agents/cloud-agent/about-cloud-agent'}),
 // Pages read on a later day than the rest.
 later:Object.freeze({claude_cowork:'2026-12-28',claude_bedrock:'2026-12-29',claude_3p_install:'2026-12-29',claude_3p_bedrock:'2026-12-29',claude_3p_scheduled:'2026-12-29',m365_schedule:'2026-12-29',m365_limits:'2026-12-29',github_assign:'2026-12-29',github_agent:'2026-12-29'})});
const day=iso=>new Date(iso+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const dateOf=k=>NIGHT_SHIFT_SOURCES.later[k]||NIGHT_SHIFT_SOURCES.checked;
const sources=keys=>`${[...new Set(keys.map(dateOf))].map(d=>`Checked against these pages on ${day(d)}:\n${keys.filter(k=>dateOf(k)===d).map(k=>`- ${NIGHT_SHIFT_SOURCES.sources[k]}`).join('\n')}`).join('\n')}\nNames, limits and menus change. Check the page again before you rely on a line here.`;

const ALL_MODES=['web','desktop','terminal'];
const TITLE={web:'Web',desktop:'Desktop app',terminal:'Terminal (optional)'};

const web=src=>['### Web: scheduled tasks in your AI chat app',APPROVAL_LINE,
 ['1. Make a project in your AI chat app called "Night shift". Add your task sheets and this file to it.',
  '2. In a chat in that project, say: turn on night shift. Answer its three questions (your morning time, the most steps it may take in one night, which sheets it may work).',
  '3. Ask your chat app for a task that runs every night at a time you pick, a little before your morning time, with this text: "Read the night-shift skill in this project. Work only the sheets marked Waits: none, up to my step limit. Write the morning report. Stop at my morning time or after 2 failures in a row."',
  '4. Turn on the notification, then run the task once now and read the report before you trust a night.',
  '5. To stop it, pause the scheduled task, then say: turn off night shift. It marks the run retired, with the date and why, and keeps the history.'].join('\n'),
 'What to know first: ChatGPT limits how many scheduled tasks can be active at once by plan (3 on Free and Go, 5 on Plus, 10 on Business and Edu, 15 on Pro and Enterprise) and starts a task within a few minutes of its time. Claude\'s cloud scheduled tasks run even when your computer is off, at most once an hour, and a repeating task expires after 30 days (7 on older versions), so renew it each month.',
 src(['chatgpt_tasks','claude_scheduled','claude_cowork'])].join('\n\n');

const desktop=src=>['### Desktop app: scheduled tasks on your computer',APPROVAL_LINE,FOLDER_LINE,
 ['1. Open the Claude desktop app, create a new scheduled task, and point it at your night-shift folder.',
  '2. Give it the same text as step 3 under Web mode, and choose how often it runs and at what time.',
  '3. Pre-approve only reading and editing inside that folder. While the task runs on your computer, a permission prompt for anything else leaves the run waiting for you, which is what you want overnight.',
  '4. Your computer must be on, awake and the app open when it runs; a task that is missed waits for you. Run it once now and read the report.'].join('\n'),
 src(['claude_desktop','claude_scheduled','claude_cowork'])].join('\n\n');

const terminal=src=>['### Terminal (optional): one short script and an allowlist file',
 'Only if you already work in a terminal. Put both files in your night-shift folder and start the script from there, by hand or from your computer\'s own scheduler.',
 '1. The allowlist file, saved as .claude/settings.json in that folder. It lets the AI change files in that folder without asking, keeps its file tools from reading or writing outside it, and takes shell commands and web tools away:',
 '```json\n{\n  "permissions": {\n    "allow": ["Edit(/**)"],\n    "deny": ["Bash", "WebFetch", "WebSearch"],\n    "blockReadsOutsideWorkingDirectories": true,\n    "blockWritesOutsideWorkingDirectories": true\n  }\n}\n```',
 '2. The script, saved as night-shift.sh. The step limit is the number in the prompt and --max-turns bounds the run; set the folder and your morning time first:',
 '```sh\n#!/bin/sh\nFOLDER="$HOME/night-shift"\nMORNING="07:00"\ncd "$FOLDER" || exit 1\nclaude -p "Read your-ai-system/skills/night-shift/SKILL.md. Work only the sheets marked Waits: none, at most 5 steps. Stop at $MORNING, after 2 failures in a row, or at the step limit. Write the morning report." --permission-mode dontAsk --max-turns 40\n```',
 '3. Trust the folder once. Run claude update first (the write block needs Claude Code 2.1.314 or newer), then open a terminal in the night-shift folder, run claude, answer yes when it asks whether you trust the folder, and type /exit. Until you do, a scripted run ignores the allow rule in this file and can change nothing.',
 'In dontAsk mode the AI refuses anything that would otherwise stop to ask you. Rules already in your own Claude settings still apply, so check them. Never add a flag that skips permission checks, and never widen these rules to a second folder to make a step work: stop and ask me instead.',
 src(['claude_cli','claude_modes'])].join('\n\n');

const SECTION={web,desktop,terminal};

// A company buyer whose approved AI has no scheduled chat task described here (ctx.noScheduleOn). These two have a real
// overnight path, written as an optional setup the buyer does once; any other name in that position runs by hand only.
export const OVERNIGHT_AIS=Object.freeze(['Amazon Bedrock','Copilot']);
// One answer for every file (skill, coach Step A, IT request): does this buyer get the Overnight setup?
// Bedrock's runs in the desktop app or the terminal, so an inside buyer whose IT allows only the browser does not.
export function hasOvernightSetup({off='',inside=false,modes}={}){
 if(!OVERNIGHT_AIS.includes(off))return false;
 if(off!=='Amazon Bedrock'||!inside||!Array.isArray(modes)||!modes.length)return true;
 return modes.some(m=>m==='desktop'||m==='terminal');
}

const bedrockNight=src=>[
 '### Overnight setup (optional): Claude on your company\'s Amazon Bedrock account',
 'About 20 minutes, once, when you have these from your AWS administrator or IT: the AWS region; the ID of the model to use (they give it to you; it often starts us.anthropic.); a Bedrock API key (the simpler choice), or the name of your AWS sign-in profile, which also needs AWS CLI version 2 installed and that profile set up on your computer; word that the one-time Anthropic model use case form is done for your account (Bedrock console, Model catalog); and a yes to scheduled runs. Before the first night, ask them to set an AWS budget alert. An alert warns you; it does not stop the spending.',
 'Way 1: the Claude desktop app (nothing to type into a terminal).',
 ['1. Install it from claude.com/download, or use the copy your IT already put on your computer. On Windows the install asks for an administrator, and scheduled tasks need Virtual Machine Platform turned on: ask IT.',
  '2. Open it and do not sign in or create an Anthropic account. Choose Help, Troubleshooting, Enable Developer Mode; then Developer, Configure Third-Party Inference. Under Connection, pick Bedrock and enter your region and your API key or profile name. Under Models, add your model ID to the model list (a Sonnet model; an Opus model costs more for each use). Choose Apply Changes, then Save & Restart, and pick your company\'s Bedrock option on the sign-in screen.',
  '3. Rename your unzipped kit folder to night-shift and keep working from it. In a chat with that folder, say: turn on night shift. Say yes only to the steps you want worked.',
  '4. Open the Scheduled page and create a task that runs every night. Choose the night-shift folder on the task itself, set Permissions to Manual if you are offered a choice, and use this text: "Read your-ai-system/skills/night-shift/SKILL.md. Work only the sheets marked Waits: none, at most 5 steps. Stop at 07:00, after 2 failures in a row, or at the step limit. Write the morning report."',
  '5. In Settings, under Desktop app, turn on Keep computer awake and Run on startup. Leave the app open, the computer plugged in and a laptop lid open: a closed lid still puts it to sleep.',
  '6. Set the first run a few minutes ahead and watch it. Say yes only to reading and editing files in that folder, and no to sending, paying, deleting, running commands or opening websites. A later run that needs an answer, or an expired sign-in, waits for you: check the Scheduled page each morning.',
  '7. To stop it, pause the task, then say: turn off night shift.'].join('\n'),
 'Way 2: the terminal, for you or your IT, on a Mac or Linux computer. Rename your unzipped kit folder to night-shift and put it in your home folder. Install Claude Code, run claude, and at sign-in pick "3rd-party platform", then "Amazon Bedrock" (or type /setup-bedrock). Pin a Sonnet model when it offers to; with no model pinned you are billed at the Opus rate. Then use the two files and the trust step below, run night-shift.sh once while you watch, and schedule it. With cron: put the full path to claude (which claude prints it) in the script, then add this line with crontab -e: 0 23 * * * /bin/sh "$HOME/night-shift/night-shift.sh". The computer must be awake at that hour. If your AWS sign-in has expired by then, the run does nothing until you sign in again.',
 terminal(src),
 src(['claude_3p_install','claude_3p_bedrock','claude_3p_scheduled','claude_bedrock'])].join('\n\n');

const copilotNight=src=>[
 '### Overnight setup (optional): a scheduled prompt in Microsoft 365 Copilot',
 'About 20 minutes, once, after your IT says scheduled prompts are allowed. It needs the Microsoft 365 Copilot license; if you do not have one, run night shift by hand and buy nothing for this. There is no folder here: the text in your prompt is all it works on, and it updates none of your files.',
 ['1. Say "turn on night shift" to your AI with your task sheets attached, and pick the drafting and checking steps.',
  '2. In Microsoft 365 Copilot (web or desktop), signed in with your work account, open the Work IQ tab: scheduling appears only there, and if you do not see that tab, ask your IT. Send this in its chat, with your steps and the text each one needs under it: "Night shift. Work only on the text in this message; do not search my email, chats or files. Do at most 5 steps, drafting and checking only. Never send, post, pay, delete or change anything. Report three lists: Done; Waiting for my yes; Failed, with why. My steps:" Paste only what your company lets you put into Copilot.',
  '3. Read the answer. When it is right, point at your message, choose Schedule this, pick a night time and how often, then Save.',
  '4. In the morning, open Chats and read the result. Copy what you accept into your task sheets and OPEN-WORK.md, and save the report as a dated file.',
  '5. It sends the same text every time, so when your steps change, edit it. To edit, pause or delete it, open the Task icon, then the Scheduled tab. You can have 10 scheduled prompts active at once.'].join('\n'),
 'Only if your company already uses GitHub with Copilot turned on (GitHub Copilot is a different product from Microsoft 365 Copilot, so do not buy it for this): before you stop for the day, write each night task as an issue in a private repository your company approved, then under Assignees choose Copilot. It works in GitHub Actions while you are away and opens a pull request for you to read in the morning, one for each issue, for at most 59 minutes a task. It uses GitHub Actions minutes and AI credits, and your administrator has to have switched it on. Assigning from an issue is a GitHub preview and may change.',
 src(['m365_schedule','m365_limits','github_assign','github_agent'])].join('\n\n');

const OVERNIGHT={'Amazon Bedrock':bedrockNight,'Copilot':copilotNight};
const OVERNIGHT_COST={
 'Amazon Bedrock':'- Cost: by hand, nothing new. An overnight run is billed by use to your company\'s AWS account, so it needs your IT\'s yes and the budget alert in section 4 first.',
 'Copilot':'- Cost: by hand, nothing new. An overnight run needs a Microsoft 365 Copilot license; if you do not have one, run night shift by hand and do not buy a plan or an API key for this.'};

export function renderNightShift(ctx={}){
 const personal=!!ctx.personal,family=ctx.family||'',lane=ctx.lane||'';
 const modes=(Array.isArray(ctx.modes)&&ctx.modes.length?ctx.modes:ALL_MODES).filter(m=>ALL_MODES.includes(m));
 const inside=!!ctx.inside,off=ctx.noScheduleOn||'',who=personal?'your household':'your work';
 // Bedrock's overnight setup runs in the desktop app or the terminal: an inside buyer whose IT allows neither
 // (only the browser) never gets it, and runs the night shift by hand (Codex P2 on #428, 29 Dec 2026).
 const night=hasOvernightSetup({off,inside,modes:ctx.modes})?OVERNIGHT[off]:null,byHandOnly=!!off&&!night;
 const stepLines=['`Waits: none` (the sheet\'s sixth line)',
  ...(family==='multi_venture'?['`venture: <the one venture this step belongs to>`']:[]),
  ...(family==='division'?['`unit owner: <the person who answers for that unit>`']:[]),
  ...(family==='functional'||family==='ai_leader'||family==='technology'||family==='champion'?['`owner: <the named owner of this step>`']:[]),
  ...(family==='combined'?[lane?`\`lane: ${lane}\``:'`lane: business` or `lane: personal`']:[])];
 const laneNote=family==='combined'?(lane?`This kit is your ${lane} lane: every step carries \`lane: ${lane}\`, and the ${lane==='business'?'personal':'business'} lane has its own list in its own kit. A night never mixes the two.`
  :'You keep two lists, one `lane: business` and one `lane: personal`. A night works one list, never both.'):'';
 const whose=personal?'your household\'s':'your';
 const [heading,promise]=night?[`# Night shift: ${whose} AI can work overnight, after the Overnight setup in section 4`,
   `Wake up to ${whose} drafts written and your checks done, once you have done the optional Overnight setup in section 4. Until then, run it by hand at the end of your day.`]
  :byHandOnly?[`# Night shift: ${whose} AI works your waiting list, only when you switch it on`,
   `Hand ${whose} AI the waiting list at the end of your day, so tomorrow starts with decisions instead of chores.`]
  :[`# Night shift: ${whose} AI works overnight, only when you switch it on`,
   `Wake up to ${whose} drafts written and your checks done, so your morning starts with decisions instead of chores.`];
 return [heading,
  promise,
  // Microsoft 365 Copilot reads only the message it is sent and writes to none of the customer's files.
  ...(off==='Copilot'
   ?['It is told never to send, post, pay, delete or change anything, and to do no more than your step limit in one message.',
    'Its steps come from your one list, OPEN-WORK.md: you send only lines marked waits: none. Copilot updates none of your files, so in the morning you copy what you accept into that line\'s task sheet, and anything unfinished stays on OPEN-WORK.md. A task sheet records progress; it is not a second to-do list.']
   :['It never does anything on your ask-first list, and it stops at your step limit, after 2 failures in a row, or at your morning time.',
    'Its steps come from your one list, OPEN-WORK.md: it works only lines marked waits: none, notes progress on that line\'s task sheet, and puts anything it leaves unfinished back on OPEN-WORK.md the same night. A task sheet records progress; it is not a second to-do list.']),
  '## 1. It is off until you say so',
  ['- Say "turn on night shift". Your AI then asks three things: your morning time, the most steps it may take in one night (5 is a good start), and which sheets it may work. It writes your answers, with today\'s date, in your decisions log if you keep one, and otherwise under "Decisions made" in your handoff note.',
   `- You are responsible for what runs under your accounts. Before you switch it on, read your AI plan's current terms for scheduled runs: how many you may have, how often they run, and what counts against your plan's limits.`,
   night?OVERNIGHT_COST[off]:byHandOnly?'- Cost: nothing new. Do not buy a plan or an API key for this.'
    :personal?'- Cost: use the scheduled tasks your own AI plan already includes. This kit does not set up an API key for it.'
    :'- Cost: use the scheduled tasks your existing AI plan already includes. The only other route is an API key, and only after you set the monthly spending limit in RUN-LEAN.md (step 1) and read it back to me.',
   ...(inside?['- Ask your IT first: ready-to-send/it-security-request.md already carries the line asking whether scheduled runs are allowed. '+(night?'Treat scheduled runs as not allowed until your IT says yes.':byHandOnly?`No scheduled chat task on ${off} is described here, so treat none as allowed until your IT names one.`:'Use only the setup modes listed below, which are the ones your IT has allowed.')]:[])].join('\n'),
  '## 2. What it may work on',
  ['- Only steps whose task sheet says `Waits: none`. When you switch it on, your AI proposes which steps to mark `Waits: none`, only drafting and checking inside its own folder, and you say yes to each one. `Waits: you` and `Waits: outside` steps never run overnight.',
   `- A step is done only when its own acceptance test passes (the done-test in its workflow file). A step whose test does not pass is reported as not done, never as done.`,
   `- Every queued step carries: ${stepLines.join('; ')}.`,
   ...(laneNote?[`- ${laneNote}`]:[]),
   ...(family==='multi_venture'?['- A night works one venture at a time and never carries anything from one venture into another.']:[]),
   ...(family==='pe'?['- This template is the same in every company kit: one night-shift folder and one set of sheets per portfolio company, and nothing carried from one company into another.']:[]),
   ...(family==='division'?['- Each unit\'s steps go to that unit\'s owner in the report, so your division sees one section per unit.']:[]),
   personal?'- It works only on drafts and checks in its own folder. It never opens your inbox, bank or card accounts, or health records overnight.'
    :'- It works only on drafts and checks in its own folder, on test copies, never on live data.'].join('\n'),
  '## 3. Step limit, stops and the morning report',
  ['- It stops at the first of: your step limit, 2 failures in a row, or your morning time. Then it writes the report.',
   '- The report fits one screen and is saved as one dated file for each run, so you can look back: Done; Waiting for your yes; Failed, with why. It ends with the usual status line.',
   '- Stopping is always allowed. If anything is unclear, it leaves the step undone and says why.'].join('\n'),
  night?'## 4. How to run it (by hand, or overnight after the setup)':byHandOnly?'## 4. How to run it (by hand, or leave it off)':`## 4. How to run it (${modes.length===1?'the one setup mode':'your recommended mode first'})`,
  off?`${night?'By hand, with no setup: before':`This kit gives no scheduled-run steps for ${off}. Leave night shift off, or run it by hand: before`} you stop for the day, open the ${off} tool your company approved, give it this file and your task sheets, and say: run night shift now, only on the steps marked Waits: none. Read its report before you use anything. Sections 2, 3 and 5 still apply.${night?`\n\n${night(sources)}`:''}`
   :modes.map(m=>(SECTION[m]||(()=>''))(sources)).join('\n\n'),
  '## 5. What it never does overnight',
  ['It never does these without your yes in this chat, so overnight it only writes them down for you:',
   ...ASK_FIRST_LIST.map(x=>`- ${x}`),
   '- Anything else your rules file says needs your yes, your industry\'s rules included.',
   `- Deciding about people: hiring, rejecting, ranking or scoring anyone.`,
   ...(personal?[]:['- Releasing a controlled document or drawing, committing money or capacity, or telling anyone a quote, a cover or an offer is final.']),
   '- Gets past a CAPTCHA or an "are you human" check, types a password or a sign-in code, or widens its own access.',
   `Each tool's own data rules stay as written in your rules file; this skill does not restate them.`].join('\n')].join('\n\n')+'\n';
}

export default {
 id:'night-shift',for:'all',
 title:'Night shift (off until you switch it on)',
 rule:'- **Night shift (off until you switch it on).** On a night-shift run, your AI works only the steps on your task sheets marked `waits: none`, drafting and checking inside its own folder; it never does anything on the ask-first list, stops after its run cap, after 2 failures in a row or at your morning time, and leaves a one-screen morning report: done, waiting for your yes, failed with why. Its steps come from OPEN-WORK.md, and whatever it leaves unfinished goes back there. Use the night-shift skill.',
 skill:renderNightShift({}),
 render:renderNightShift
};
