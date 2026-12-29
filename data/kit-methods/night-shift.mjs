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
 claude_cowork:'https://claude.com/docs/cowork/scheduled-tasks'}),
 // Pages read on a later day than the rest.
 later:Object.freeze({claude_cowork:'2026-12-28'})});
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
 '1. The allowlist file, saved as .claude/settings.json in that folder. It lets the AI read and edit files there and nothing else; the deny list adds a second wall:',
 '```json\n{\n  "permissions": {\n    "allow": ["Read", "Edit", "Write"],\n    "deny": ["Bash(curl *)", "Bash(wget *)", "Bash(ssh *)", "Bash(git push *)", "WebFetch"]\n  }\n}\n```',
 '2. The script, saved as night-shift.sh. The step limit is the number in the prompt and --max-turns bounds the run; set the folder and your morning time first:',
 '```sh\n#!/bin/sh\nFOLDER="$HOME/night-shift"\nMORNING="07:00"\ncd "$FOLDER" || exit 1\nclaude -p "Read your-ai-system/skills/night-shift/SKILL.md. Work only the sheets marked Waits: none, at most 5 steps. Stop at $MORNING, after 2 failures in a row, or at the step limit. Write the morning report." --permission-mode dontAsk --max-turns 40\n```',
 'In dontAsk mode the AI refuses anything the allowlist does not name, so it cannot send, call out or install. Never add a flag that skips permission checks, and never widen the allowlist to a second folder to make a step work: stop and ask me instead.',
 src(['claude_cli','claude_modes'])].join('\n\n');

const SECTION={web,desktop,terminal};

export function renderNightShift(ctx={}){
 const personal=!!ctx.personal,family=ctx.family||'',lane=ctx.lane||'';
 const modes=(Array.isArray(ctx.modes)&&ctx.modes.length?ctx.modes:ALL_MODES).filter(m=>ALL_MODES.includes(m));
 const inside=!!ctx.inside,off=ctx.noScheduleOn||'',who=personal?'your household':'your work';
 const stepLines=['`Waits: none` (the sheet\'s sixth line)',
  ...(family==='multi_venture'?['`venture: <the one venture this step belongs to>`']:[]),
  ...(family==='division'?['`unit owner: <the person who answers for that unit>`']:[]),
  ...(family==='functional'||family==='ai_leader'||family==='technology'||family==='champion'?['`owner: <the named owner of this step>`']:[]),
  ...(family==='combined'?[lane?`\`lane: ${lane}\``:'`lane: business` or `lane: personal`']:[])];
 const laneNote=family==='combined'?(lane?`This kit is your ${lane} lane: every step carries \`lane: ${lane}\`, and the ${lane==='business'?'personal':'business'} lane has its own list in its own kit. A night never mixes the two.`
  :'You keep two lists, one `lane: business` and one `lane: personal`. A night works one list, never both.'):'';
 return [`# Night shift: ${personal?'your household\'s':'your'} AI works overnight, only when you switch it on`,
  personal?'Wake up to your household\'s drafts written and your checks done, so your morning starts with decisions instead of chores.'
   :'Wake up to your drafts written and your checks done, so your morning starts with decisions instead of chores.',
  'It never does anything on your ask-first list, and it stops at your step limit, after 2 failures in a row, or at your morning time.',
  'Its steps come from your one list, OPEN-WORK.md: it works only lines marked waits: none, notes progress on that line\'s task sheet, and puts anything it leaves unfinished back on OPEN-WORK.md the same night. A task sheet records progress; it is not a second to-do list.',
  '## 1. It is off until you say so',
  ['- Say "turn on night shift". Your AI then asks three things: your morning time, the most steps it may take in one night (5 is a good start), and which sheets it may work. It writes your answers, with today\'s date, in your decisions log if you keep one, and otherwise under "Decisions made" in your handoff note.',
   `- You are responsible for what runs under your accounts. Before you switch it on, read your AI plan's current terms for scheduled runs: how many you may have, how often they run, and what counts against your plan's limits.`,
   off?'- Cost: nothing new. Do not buy a plan or an API key for this.'
    :personal?'- Cost: use the scheduled tasks your own AI plan already includes. This kit does not set up an API key for it.'
    :'- Cost: use the scheduled tasks your existing AI plan already includes. The only other route is an API key, and only after you set the monthly spending limit in RUN-LEAN.md (step 1) and read it back to me.',
   ...(inside?['- Ask your IT first: ready-to-send/it-security-request.md already carries the line asking whether scheduled runs are allowed. '+(off?`No scheduled chat task on ${off} is described here, so treat none as allowed until your IT names one.`:'Use only the setup modes listed below, which are the ones your IT has allowed.')]:[])].join('\n'),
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
  off?'## 4. How to run it (by hand, or leave it off)':`## 4. How to run it (${modes.length===1?'the one setup mode':'your recommended mode first'})`,
  off?`This kit gives no scheduled-run steps for ${off}. Leave night shift off, or run it by hand: before you stop for the day, open the ${off} tool your company approved, give it this file and your task sheets, and say: run night shift now, only on the steps marked Waits: none. Read its report before you use anything. Sections 2, 3 and 5 still apply.`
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
 rule:'- **Night shift (off until you switch it on).** Overnight, your AI works only the steps on your task sheets marked `waits: none`, drafting and checking inside its own folder; it never does anything on the ask-first list, stops after its run cap, after 2 failures in a row or at your morning time, and leaves a one-screen morning report: done, waiting for your yes, failed with why. Its steps come from OPEN-WORK.md, and whatever it leaves unfinished goes back there. Use the night-shift skill.',
 skill:renderNightShift({}),
 render:renderNightShift
};
