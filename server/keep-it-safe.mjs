// KEEP-IT-SAFE.md: one plain checklist about the accounts an AI touches (owner's ask 27 Dec 2026), shaped to the
// buyer's safety pick, email system, home or work, and whether an IT team controls the accounts. Strict recommendation
// first, then what each level may relax (owner's ruling 11 Dec 2026). It never promises protection and never blocks.
// Every step below was read on the linked official page on the CHECKED date; re-open them before changing a word.
import {yesOf} from './approver.mjs';
export const SAFE_FILE='KEEP-IT-SAFE.md';
export const CHECKED='27 Dec 2026';

const PAGE={
 gAccount:'https://support.google.com/accounts/answer/27441',
 gForward:'https://support.google.com/mail/answer/10957',
 gTwoStep:'https://support.google.com/accounts/answer/185839',
 gRecovery:'https://support.google.com/accounts/answer/183723',
 gApps:'https://support.google.com/accounts/answer/13533235',
 gDevices:'https://support.google.com/accounts/answer/3067630',
 gHacked:'https://support.google.com/accounts/answer/6294825',
 gUser:'https://knowledge.workspace.google.com/admin/users/add-an-account-for-a-new-user',
 mAccount:'https://support.microsoft.com/en-us/accounts-billing/manage/how-to-create-a-new-microsoft-account',
 mRules:'https://support.microsoft.com/en-us/office/use-rules-to-automatically-forward-messages-45aa9664-4911-4f96-9663-ece42816d746',
 mTwoStep:'https://support.microsoft.com/en-us/account-billing/how-to-use-two-step-verification-with-your-microsoft-account-c7910146-672f-01e9-50a0-93b4585e7eb4',
 mApps:'https://support.microsoft.com/en-us/topic/a17d60af-1344-4008-9bde-f24fc278a412',
 mSignOut:'https://support.microsoft.com/en-us/accounts-billing/manage/how-to-sign-out-of-your-microsoft-account-everywhere',
 mHacked:'https://support.microsoft.com/en-us/accounts-billing/manage/how-to-recover-a-hacked-or-compromised-microsoft-account',
 mUser:'https://learn.microsoft.com/en-us/microsoft-365/admin/add-users/add-users',
 mShared:'https://learn.microsoft.com/en-us/microsoft-365/admin/email/about-shared-mailboxes',
 mExternal:'https://learn.microsoft.com/en-us/defender-office-365/outbound-spam-policies-external-email-forwarding',
 aForward:'https://support.apple.com/guide/icloud/mm6b1a3960/icloud',
 aTwoStep:'https://support.apple.com/en-us/102660',
 aDevices:'https://support.apple.com/en-us/102649',
 aAppPw:'https://support.apple.com/en-us/102654',
 chrome:'https://support.google.com/chrome/answer/2364824',
 chatgpt:'https://help.openai.com/en/articles/7730893-data-controls-faq',
 claude:'https://privacy.claude.com/en/articles/12109829-how-do-i-change-my-model-improvement-privacy-settings',
 gemini:'https://support.google.com/gemini/answer/13594961',
 copilot:'https://support.microsoft.com/en-us/microsoft-copilot/microsoft-copilot-privacy-controls'};
const at=(key,label='official steps')=>`([${label}](${PAGE[key]}))`;
const LEVEL={maximum:'strict',balanced:'balanced',fast:'convenience-first'};
const boxes=rows=>rows.filter(Boolean).map(r=>`- [ ] ${r}`).join('\n');
const list=rows=>rows.filter(Boolean).map(r=>`- ${r}`).join('\n');

// The email systems this buyer named; anything else gets the two most common.
const systems=f=>['google','microsoft','apple'].includes(f.a.c9)?[f.a.c9]:['google','microsoft'];

const TWO_STEP={
 google:[`Google: myaccount.google.com > Security & sign-in > 2-Step Verification ${at('gTwoStep')}`,
  `Google: in the same place, add a Recovery phone and a Recovery email ${at('gRecovery')}`],
 microsoft:[`Microsoft: account.microsoft.com/security > Manage how I sign in > Two-step verification > Turn on. Keep your sign-in methods current ${at('mTwoStep')}`],
 apple:[`Apple: Settings > your name > Sign-In & Security, and check two-factor authentication is on ${at('aTwoStep')}`]};

// Where the plan's data rules keep mail away from AI, nothing here may forward or connect it.
const shut=f=>!!f.inbox&&!f.inbox.ok;
function separateAccount(f){
 const home=f.personal,of=systems(f),off=shut(f),gmail=of.includes('google')||of.includes('apple');
 // The head of the page already says why nothing is forwarded or connected, once.
 const connect=password=>!off&&`Connect the AI to the new account only. It never gets your ${password} password.`;
 const out=[];
 if(of.includes('google'))out.push(home?'### Gmail':'### If your address ends in @gmail.com',boxes([
  `Make a second Google Account only for the AI, with its own password and two-step sign-in ${at('gAccount')}`,
  !off&&`In your main Gmail: Settings > See all settings > Forwarding and POP/IMAP > Add a forwarding address. Confirm it from the new account ${at('gForward')}`,
  !off&&'Leave forwarding of all mail off. Search for only the mail the task needs, then Create filter > Forward it to the new address.',
  connect('main account’s')]));
 if(of.includes('google')&&!home)out.push('### If your address is at your own domain (Google Workspace)',boxes([
  `Keep work mail inside your Workspace. Your admin (you, if you run the account) adds a user for the AI: Admin console > Directory > Users > Add new user. Each user raises the monthly bill ${at('gUser')}${f.zero?'. Your spend cap is zero, so do not add one':''}`,
  !off&&`Forward only the mail the task needs to that user, with a Gmail forwarding filter ${at('gForward')}`,
  connect('main account’s')]));
 if(of.includes('microsoft'))out.push(home?'### Outlook':'### If your address ends in @outlook.com or @hotmail.com',boxes([
  `Make a second address only for the AI: outlook.com > Create free account, with its own password and two-step sign-in ${at('mAccount')}`,
  !off&&`In your main Outlook: Settings > Mail > Rules > Add rule. Pick a condition that matches only the mail the task needs, then Forward to the new address ${at('mRules')}`,
  connect('main account’s')]));
 if(of.includes('microsoft')&&!home)out.push('### If your address is at your own domain (Microsoft 365)',boxes([
  `An AI that signs in by itself needs its own user with a paid license: admin center > Users > Active users > Add a user ${at('mUser')}${f.zero?'. Your spend cap is zero, so do not add one':''}`,
  `A shared mailbox needs no license up to 50 GB, but it has no sign-in of its own: only people with their own licensed mailbox can open it ${at('mShared')}`,
  !off&&`Forward only the mail the task needs, with an Outlook rule ${at('mRules')}. Forwarding outside your organization may be blocked until an admin allows it ${at('mExternal')}`,
  connect('main account’s')]));
 if(of.includes('apple'))out.push('### iCloud Mail',boxes([
  `Make a free second account only for the AI, for example a Google Account, with its own password and two-step sign-in ${at('gAccount')}`,
  !off&&`At icloud.com/mail, open Settings and make a rule that forwards only the mail the task needs to it ${at('aForward')}`,
  connect('Apple Account')]));
 return {out,gmail};
}

const TRAINING={
 ChatGPT:home=>`ChatGPT: Settings > Data controls > turn off "Improve the model for everyone"${home?'':'. Business, Enterprise and Edu plans are not used for training by default'} ${at('chatgpt')}`,
 Claude:home=>`Claude: Settings > Privacy > turn off "Help Improve our AI models"${home?'':' (Free, Pro and Max; work plans have their own terms)'} ${at('claude')}`,
 Gemini:home=>`Gemini: turn off Keep Activity. Google still holds new chats for a while; the page says how long${home?'':'. Work accounts differ: your admin sets it'} ${at('gemini')}`,
 Copilot:home=>`Copilot: your profile icon > Privacy (or Settings > Privacy) > turn off "Training on conversation activity" and "Training on voice conversations"${home?'':'. Work and school accounts are already left out'} ${at('copilot')}`};
function training(f){
 const named=[String(f.ai?.name||''),...(Array.isArray(f.a.c8)?f.a.c8:[])].join(' ').toLowerCase();
 const mine=Object.keys(TRAINING).filter(n=>named.includes(n.toLowerCase()));
 return boxes((mine.length?mine:Object.keys(TRAINING)).map(n=>TRAINING[n](f.personal)));
}

const APPS={google:`Google: myaccount.google.com/linkedapps > the app > See details > Remove access ${at('gApps')}`,
 microsoft:`Microsoft: your account site > Privacy > Overview > "Apps and services that can access your data" > Remove these permissions ${at('mApps')}`,
 apple:`Apple: account.apple.com > Sign-In and Security > App-Specific Passwords > remove the ones you no longer use ${at('aAppPw')}`};
const SIGN_OUT={google:`Google: myaccount.google.com > Security & sign-in > Your devices > Manage all devices, and sign out what you do not know ${at('gDevices')}`,
 microsoft:`Microsoft: account security page > Additional security options > Sign out everywhere (up to 24 hours) ${at('mSignOut')}`,
 apple:`Apple: account.apple.com > Devices > Remove from Account for any you do not know ${at('aDevices')}`};
const RULES={google:`Gmail: check forwarding, filters, delegates and POP/IMAP, and your recovery details ${at('gHacked')}`,
 microsoft:`Outlook: check connected accounts, forwarding and automatic replies ${at('mHacked')}`,
 apple:`iCloud Mail: check forwarding and rules ${at('aForward')}`};

const AI_PICK={
 maximum:'You picked strict: set this up before you connect any mail.',
 balanced:'You picked balanced, so the AI uses your own accounts. Add this if it starts working on its own, or if the mail holds other people’s private details.',
 fast:'You picked convenience-first, with no separate account for the AI. That stays your choice. This is here if you change your mind.'};

function relaxTable(f){
 const home=f.personal,off=shut(f);
 return ['| Your level | What you may relax | What that costs you |','| --- | --- | --- |',
  `| Strict | Nothing on this page | Setup time, and more waiting for ${yesOf(f.family,f.a)}${home?'':'. A separate work address can cost a paid seat'} |`,
  `| Balanced | Use your own account instead of a separate one | ${off?'Whatever a connection to that account can open, the AI can open':'The connection can open your whole mailbox, not only the mail for the task'} |`,
  off?'| Convenience-first | No separate account. Your data rules still keep your mail unconnected | The AI works only from what you give it, so you paste more in by hand |'
  :'| Convenience-first | Connect your real email and calendar from the start | The AI reads what is in them, private mail included, and a misleading message in your inbox can steer what it drafts |'].join('\n');
}

const neverRelax=f=>list(['Two-step sign-in on your main email.',
 'Your main account’s password never goes to an AI, and no password or code goes into a chat.',
 `Nothing is sent, paid or deleted without ${yesOf(f.family,f.a)}.`,
 'When a task ends, its access ends.',
 f.inside?'No personal account or personal card is used for company data.'
  :f.personal?'Mail about other people stays private wherever you copy it.'
  :'Client and customer details follow the same rules wherever you copy them.']);

/** The IT team's part: added to their request, because the buyer cannot set these up alone. */
export const IT_ASK=['## A separate account for the AI',
 'Please set up a separate account or shared mailbox for the AI, holding only the mail and folders these workflows need. A shared mailbox with no sign-in of its own may not be enough if the AI has to sign in by itself. Please also tell me whether two-step sign-in is on for my account, and whether I may use a separate browser profile for AI browsing.'].join('\n\n');

// A deleted post still happened: the take-down is logged and reported, without copying the private detail again
// (buyer read, 29 Dec 2026: a post holding patient detail was deleted and nobody was told).
const LANDED='If private detail lands where it should not (a post, a chat, a file): take it down the same day and log the date, the place and who could see it, never the detail itself.';
function page(f){
 const of=systems(f),who=f.sides.length>1?f.sides.map(([side,level])=>`${side==='personal'?'For you personally':'For your business'}: ${LEVEL[level]}`).join('. '):LEVEL[f.sides[0][1]];
 const head=['# Keep it safe',
  `One checklist for the accounts your AI touches. Go in order and do what fits. It never stops you from using your kit, and no checklist protects against everything. Menu names change: if a step looks different, open the page beside it (read ${CHECKED}).`,
  `Your safety choice: ${who}.`,
  ...(shut(f)?[`Your data rules come first: do not connect or forward your mail to the AI. ${f.inbox.why}`]:[])];
 if(f.inside)return [...head,'Your IT team controls your accounts, so they set up the account side. Do not make an account yourself, and do not forward work mail outside your company.',
  '## 1. Ask IT first',boxes(['Send ready-to-send/it-security-request.md. It asks for a separate account or shared mailbox for the AI, confirms two-step sign-in, and asks about a separate browser profile.',
   'Until they answer, connect nothing to your work mail or files.']),
  '## 2. Give it the least it needs',boxes(['Only the folder or label the task needs, never a whole drive.','Read and draft only. You press send.','No card.']),
  '## 3. Training on your chats',boxes(['Ask IT whether the approved AI uses your chats for training, and use only that AI.']),
  '## 4. Once a month, 10 minutes',boxes(['Look in Sent for anything you do not recognize.','Look at your mail rules for any forwarding you did not make, and tell IT about it.','Ask IT to remove any connection the AI no longer needs.']),
  '## 5. If something looks wrong',['1. Stop the AI: turn off anything scheduled and close it.','2. Tell your IT team straight away and let them remove its access.','3. Change your password and sign out other sessions the way they tell you.','4. '+LANDED+' Tell whoever your company names for privacy that day.','5. Tell whoever else your company says must be told. This page is not legal advice.'].join('\n'),
  '## Never relax these',neverRelax(f),
  '## What you may relax',`Your company sets the level. Nothing here is yours to relax without their yes.`];
 const separate=separateAccount(f);
 const rest=[...of,...(separate.gmail&&!of.includes('google')?['google']:[])];
 return [...head,
  '## 1. Your main email first',`${f.personal?'':'On a work account, an admin may control these. '}This account can reset your other passwords.`,boxes(of.flatMap(s=>TWO_STEP[s])),
  '## 2. A separate email account for the AI',shut(f)&&f.sides[0][1]!=='fast'?'An account only for the AI keeps its sign-ins and shared files apart from yours.':AI_PICK[f.sides[0][1]],
  ...(shut(f)?[]:['Worth it when the AI reads mail on its own, when the mail holds money or private details, or when you want to cut it off without touching your own account.']),
  ...separate.out,
  ...(shut(f)?[]:['### What forwarding does and does not do',list(['The AI sees what reaches the new account, not the rest of your mailbox.',
   'What was already forwarded stays there after you turn the rule off.',
   'A reply sent from the new account comes from the new address. To answer as yourself, copy the draft into your own mail.',
   f.personal?'Forwarded mail about other people is still private.':'Forwarded client mail is still client data, under the same rules.'])]),
  '## 3. A separate browser profile for AI browsing',boxes([`In Chrome: your profile icon > add a profile. You do not need to sign in ${at('chrome')}`,
   'Do not sign that profile in to your main email, your bank or your password manager. Let the AI browse only there.']),
  '## 4. Give it the least it needs',boxes([shut(f)?'No mailbox connection. Paste in only the message the task needs.':'One label or folder where the connection offers it. Where it only offers the whole mailbox, use the separate account in step 2.',
   'Read and draft first. You press send.','Share only the folders the task needs, never your whole drive.',
   f.zero?'No card: your spend cap is zero.':'A card only if a task must buy something, and then a virtual or capped card.']),
  '## 5. Turn off training on your chats',training(f),
  '## 6. Once a month, 10 minutes',boxes(['Remove connected apps you no longer use, and disconnect them inside the AI app too.','Look in Sent for anything you do not recognize.','Look for forwarding or filter rules you did not make.']),
  list(rest.map(s=>APPS[s])),
  '## 7. If something looks wrong',['1. Stop the AI: turn off anything scheduled and close it.','2. Remove its access from the email side (the links in step 6), not only inside the AI app.','3. Change the password on every account it could reach.','4. Sign out other sessions (below).','5. Check forwarding and filter rules (below).',
   '6. '+LANDED,
   f.personal?'7. Tell your bank if money is involved, and anyone whose details were in there. This page is not legal advice.':'7. Tell whoever must be told: your lawyer, your insurer, your IT person. This page is not legal advice.'].join('\n'),
  list(rest.flatMap(s=>[SIGN_OUT[s],RULES[s]])),
  '## Never relax these',neverRelax(f),
  '## What you may relax, and what it costs',relaxTable(f)];
}

/** Everything the checklist adds to a kit. `f` is setupFacts() for that kit. */
export function keepItSafe(f){
 return {file:page(f).join('\n\n')+'\n',
  start:`**Before you connect any account:** go through ${SAFE_FILE}.`,
  gather:`Before you connect any account, go through ${SAFE_FILE}.`,
  agent:`Before you connect any account, go through ${SAFE_FILE} at the top of the kit.`,
  index:`- ${SAFE_FILE} — one checklist: the accounts your AI touches, and what to do if something looks wrong.`};
}
