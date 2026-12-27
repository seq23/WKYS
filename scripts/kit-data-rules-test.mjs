// The kit obeys the plan's own data rules: email and files hold customer text, so no kit page tells a buyer to connect them
// to an AI the plan keeps customer text out of. The rule under test comes from data (the plan's decisions and the buyer's
// answers), set here three ways over every TEST buyer. No model call.
import assert from 'node:assert/strict';
import {BUYER_FIXTURES,fixtureKits} from './kit-fixture-kits.mjs';

const CONNECT=/Connect (?:Google|Microsoft|Apple) email and calendar(?! to )/;
const FAST_CONNECTS=/connect (?:my|your) real email and calendar/i;
const plan=(client,other=[])=>({workflows:Array.from({length:8},(_,i)=>({workflow_id:'W'+(i+1),client_text_tool:i?'none':client,other_ai_tools:other}))});
const NOT_THE_KIT_AI='Zendesk AI';
// Names every AI a kit can pick, so the plan's one customer-text tool is the kit's own AI whoever the buyer is.
const THE_KIT_AI='ChatGPT Business, Claude Team, Google Workspace with Gemini or Microsoft 365 Copilot';
// Every way to do a workflow listed, so the buy, build and mix steps (each with its own connect step) are all written.
const EVERY_WAY=doc=>{for(const row of doc.sections['Implementation options']){
 row.approach='CONFIGURE: set up the tools you have. BUY: buy a ready-made product. BUILD: build your own. HYBRID: set up, then add one piece. RECOMMENDED: CONFIGURE.';}
 return doc;};
const all=kits=>kits.flatMap(k=>Object.entries(k.files).filter(([,t])=>typeof t==='string').map(([name,text])=>({at:`${k.lane||'kit'} ${name}`,text})));
const hits=(files,re)=>files.filter(f=>re.test(f.text)).map(f=>f.at);

let buyers=0,steps=0;const kept=[];
for(const buyer of BUYER_FIXTURES){
 buyers++;
 // The plan lets customer text go into one tool that is not the kit's AI.
 const barred=all((await fixtureKits(buyer,{decisions:plan(NOT_THE_KIT_AI,['ChatGPT Plus']),change:EVERY_WAY})).kits);
 assert.deepEqual(hits(barred,CONNECT),[],`${buyer}: a page says to connect email to an AI the plan keeps customer text out of`);
 assert.deepEqual(hits(barred,FAST_CONNECTS),[],`${buyer}: a setting offers a connected mailbox the plan does not allow`);
 // A product a workflow buys or builds is connected only with the plan's data rule beside it.
 for(const f of barred)for(const line of f.text.split('\n'))if(/connects? (?:to )?what this job already uses/i.test(line)){
  steps++;assert.match(line,/Your plan's data rule for W\d: /,`${buyer} ${f.at}: a connect step without the plan's data rule: ${line}`);}
 // The plan lets customer text into the kit's own AI: nothing a bigger buyer connects is taken away.
 const allowed=all((await fixtureKits(buyer,{decisions:plan(THE_KIT_AI)})).kits);
 const before=all((await fixtureKits(buyer)).kits);
 if(hits(before,CONNECT).length){
  // A company's approved AI has no product name, so its connection is named to the plan's tool; a personal lane takes cleaned text only.
  const connects=hits(allowed,/Connect (?:Google|Microsoft|Apple) email and calendar/);
  if(connects.length)kept.push(buyer);else if(buyer!=='buyer-pe')assert.match(buyer,/individual|combined/,`${buyer}: the mail connection the plan allows is gone`);
 }
}
assert.equal(buyers,BUYER_FIXTURES.length);assert.ok(buyers>=13,'every TEST buyer type was read');
// The company buyers keep theirs. A buyer on a one-person plan whose records may only go to approved tools does not, and nor
// does the PE partner: their answers keep fund and LP information out of every AI tool, and their mailbox holds it, so even a
// plan that lets customer text into the kit's AI connects no mail (buyer read pe-3, item 5).
assert.deepEqual([...kept].sort(),['buyer-ai-leader','buyer-champion','buyer-division'],'buyers whose allowed connection stayed');
assert.ok(steps>0,'no buy or build step was read, so the data rule beside it was not checked');

// A paste-only plan (the plan names what goes in, so its Paste rule says "paste only that") connects no mailbox for any buyer
// type, even when the customer text goes into the kit's own AI (solo read item 4: the same plan said "Paste only sender,
// subject, message text" and "Connect Google email and calendar").
const pasteOnly={workflows:plan(THE_KIT_AI).workflows.map(w=>({...w,rows:{by:'ai',columns:['sender','subject','message text']}}))};
for(const buyer of BUYER_FIXTURES){
 const files=all((await fixtureKits(buyer,{decisions:pasteOnly,change:EVERY_WAY})).kits);
 assert.deepEqual(files.filter(f=>/Connect (?:Google|Microsoft|Apple) email and calendar/.test(f.text)).map(f=>f.at),[],`${buyer}: a paste-only plan and a page asks to connect the mailbox`);
 assert.deepEqual(hits(files,FAST_CONNECTS),[],`${buyer}: a paste-only plan and a setting offers a connected mailbox`);
}
// No decisions (an older plan): the buyer's own answer that no customer data may go into AI is enough.
const never=all((await fixtureKits('buyer-solo',{amend:a=>({...a,v2:{...a.v2,f6_customer_data:'no'}})})).kits);
assert.deepEqual([...hits(never,CONNECT),...hits(never,FAST_CONNECTS)],[],'customer data in AI is not allowed, yet a page connects the mailbox');
const gather=never.find(f=>f.at.endsWith(' GATHER-FIRST.md')).text;
assert.match(gather,/Do not connect it to your email, calendar or files\. Your data rules keep customer text out of every AI tool\./,'the AI plan entry says why nothing is connected');

// Customer records allowed only in approved business tools, and no business AI: a one-person plan never gets the mailbox.
for(const c8 of [['claude_pro'],[]]){
 const approved=all((await fixtureKits('buyer-solo',{amend:a=>({...a,v2:{...a.v2,c8}})})).kits);
 assert.deepEqual([...hits(approved,CONNECT),...hits(approved,FAST_CONNECTS)],[],`approved tools only, AI held: ${c8.join()||'none yet'}: a page connects the mailbox`);
 assert.match(approved.find(f=>f.at.endsWith(' GATHER-FIRST.md')).text,/approved business tools, and this is not a business plan\./);
}

// The solo delivery's shape: the plan's customer text goes to Google Workspace and the kit's AI is another product.
const solo=all((await fixtureKits('buyer-solo',{decisions:plan('Google Workspace',['ChatGPT Plus'])})).kits);
if(/ChatGPT/.test(solo.find(f=>f.at.endsWith(' GATHER-FIRST.md')).text))
 assert.match(solo.find(f=>f.at.endsWith(' GATHER-FIRST.md')).text,/Your plan: customer text goes into Google Workspace and no other AI tool\./);
console.log(`kit-data-rules: ${buyers} TEST buyers; ${kept} keep the connection their plan allows; ${steps} buy and build steps carry the data rule.`);
