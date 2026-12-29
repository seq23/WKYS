// KEEP-IT-SAFE.md (owner's ask 27 Dec 2026): a kit that tells the buyer to use a separate account for the AI also says
// how, shaped by their safety pick, email system, home or work, and whether IT controls the accounts. Every kit here is
// built the way the download route builds it, from the TEST buyer fixtures: no model call, no plan lane.
import assert from 'node:assert/strict';
import {fixtureKits,asOldOrder,BUYER_FIXTURES} from './kit-fixture-kits.mjs';
import {SAFE_FILE} from '../server/keep-it-safe.mjs';
import {AGENT_FILE,HELPER_FILE} from '../server/agent-pack.mjs';

const stamped=over=>a=>({...a,agent_quiz:1,v2:{...a.v2,...over}});
const kitsOf=async(buyer,over={},amend)=>(await fixtureKits(`buyer-${buyer.replace(/^buyer-/,'')}`,{amend:amend||stamped(over)})).kits;
const PHRASE=/a separate account for the AI/;
const text=files=>Object.values(files).join('\n');
const isHome=kit=>kit.lane==='personal'||/your household/.test(kit.files['START-HERE.md']);
const isIT=files=>!!files['ready-to-send/it-security-request.md'];
const STEPS=/Make a (free )?second (Google Account|account|address) only for the AI|adds a user for the AI|needs its own user/;
const DIY=/Make a (free )?second|Create free account|Create filter|Add a forwarding address|Add rule|Add new user|Add a user/;
const WORK_WORDS=/\b(clients?|customers?|Workspace|Microsoft 365|admin|IT team|IT person|insurer|lawyer|paid seat)\b/;
let checks=0;const ran=()=>checks++;

// 1. Every kit, at every safety pick: the phrase comes with the steps, and the kit points at them.
let ordinary=0,it=0,home=0,agentLinks=0;
const agentPicks=when=>({agents_pref:'mix',agent_when:when,agent_choice:'custom',agent_for:'Sort the enquiries that arrive after closing'});
const OPEN={c7a:{}}; // data rules that leave mail open, so the forwarding steps are built too
const VARIANTS=[{security_level:'strict',...OPEN,...agentPicks('by_itself')},{security_level:'balanced',...agentPicks('in_tool')},{security_level:'convenience'}];
for(const buyer of BUYER_FIXTURES)for(const over of VARIANTS)for(const kit of await kitsOf(buyer,over)){
 const {security_level}=over;
 const f=kit.files,page=f[SAFE_FILE],who=`${buyer} ${kit.lane||'one'} ${security_level}`;
 assert.ok(!PHRASE.test(text(f))||page,`1: ${who} says "a separate account for the AI" and has no ${SAFE_FILE}`);
 assert.ok(page,`1: ${who} has no ${SAFE_FILE}`);
 for(const name of ['START-HERE.md','GATHER-FIRST.md'])assert.ok(f[name].includes(SAFE_FILE),`1: ${who} ${name} does not point at ${SAFE_FILE}`);
 for(const name of [AGENT_FILE,HELPER_FILE])if(f[name]){assert.ok(f[name].includes(SAFE_FILE),`1: ${who} ${name} does not point at ${SAFE_FILE}`);agentLinks++;}
 for(const part of ['main email','Once a month','If something looks wrong','Never relax these','What you may relax'])
  assert.ok(page.includes(part)||(isIT(f)&&part==='main email'),`1: ${who} ${SAFE_FILE} lacks "${part}"`);
 assert.doesNotMatch(page,/cannot be hacked|guarantee|is secure|keeps? you safe|fully protected/i,`1: ${who} promises protection`);
 assert.doesNotMatch(page,/undefined|\[object|\bfalse\b|\bnull\b/,`1: ${who} has a broken line`);
 assert.match(page,/take it down the same day and log the date, the place and who could see it, never the detail itself/,`1: ${who} a wrong post is taken down but never logged`);
 if(isIT(f)){
  // 3. IT controls the accounts: a request for IT, never do-it-yourself account or forwarding steps.
  it++;
  assert.doesNotMatch(page,DIY,`3: ${who} tells an IT-controlled buyer to set accounts up themselves`);
  assert.match(f['ready-to-send/it-security-request.md'],/## A separate account for the AI\n\n.*separate account or shared mailbox/,`3: ${who} the IT request does not ask`);
 }else{
  ordinary++;
  assert.match(page,STEPS,`1: ${who} has no steps for the separate account`);
  assert.match(page,/two-step|Two-step/i,`1: ${who} skips two-step sign-in`);
 }
 // 4. A home kit carries no business wording.
 if(isHome(kit)){home++;assert.doesNotMatch(page,WORK_WORDS,`4: ${who} home kit has work wording: ${page.match(WORK_WORDS)?.[0]}`);}
}
assert.ok(ordinary>=20&&it>=3&&home>=3&&agentLinks>=10,`1: thin coverage (${ordinary} ordinary, ${it} IT, ${home} home, ${agentLinks} agent links)`);
ran();ran();ran();

// 2. An order placed before the three agent questions keeps its kit: no checklist, no pointer to one.
for(const buyer of BUYER_FIXTURES)for(const kit of await kitsOf(buyer,{},asOldOrder)){
 assert.ok(!kit.files[SAFE_FILE],`2: ${buyer} old order got ${SAFE_FILE}`);
 assert.ok(!text(kit.files).includes(SAFE_FILE),`2: ${buyer} old order points at ${SAFE_FILE}`);
}
ran();

// 5. Their email system: only its own steps, and an unknown or mixed one gets Google and Microsoft.
const pageFor=async over=>(await kitsOf('owner',{...OPEN,...over}))[0].files[SAFE_FILE];
const g=await pageFor({c9:'google',security_level:'strict'}),m=await pageFor({c9:'microsoft',security_level:'strict'}),
 x=await pageFor({c9:'mixed',security_level:'strict'}),ap=await pageFor({c9:'apple',security_level:'strict'});
assert.match(g,/myaccount\.google\.com/);assert.doesNotMatch(g,/account\.microsoft\.com|outlook\.com > Create/,'5: a Google buyer got Microsoft steps');
assert.match(m,/outlook\.com > Create free account/);assert.doesNotMatch(m,/In your main Gmail/,'5: a Microsoft buyer got Gmail steps');
assert.ok(/In your main Gmail/.test(x)&&/In your main Outlook/.test(x),'5: a mixed buyer is missing a system');
assert.match(ap,/### iCloud Mail/);assert.match(ap,/Apple Account password/);
ran();

// 6. The safety pick: maximum does it before connecting mail; fast keeps their choice and is never told to.
const fast=await pageFor({c9:'google',security_level:'convenience'});
assert.match(g,/set this up before you connect any mail/,'6: maximum is not told to set it up first');
assert.doesNotMatch(fast,/set this up before you connect any mail/,'6: fast is told it must');
assert.ok(fast.includes('That stays your choice')||fast.includes('Your data rules come first'),'6: fast loses their choice');
ran();

// 7. Where the plan's data rules keep mail away from AI, nothing says to forward or connect it.
let kept=0;
for(const buyer of BUYER_FIXTURES)for(const kit of await kitsOf(buyer,{security_level:'convenience',f6_customer_data:'no',ch2_customer_data:'no',d8_customer_data:'no'})){
 const page=kit.files[SAFE_FILE];if(isHome(kit)||isIT(kit.files))continue;
 kept++;
 assert.ok(page.includes('Your data rules come first'),`7: ${buyer} is not told its data rules keep mail out`);
 assert.doesNotMatch(page,/Add a forwarding address|Create filter|Add rule|Connect your real email|Connect the AI to the new account/,`7: ${buyer} is told to connect mail their rules keep out`);
}
assert.ok(kept>=5,`7: the data-rule case was not reached (${kept})`);
ran();

console.log(`keep-it-safe: ${checks} checks passed (${ordinary} kits with steps, ${it} IT-controlled, ${home} home).`);
