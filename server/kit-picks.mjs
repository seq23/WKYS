// The build/buy switch (her ask, 26 Dec 2026: "if we give a cusotmer a recommendation to build and they want to buy
// or vice versa ---the handoff kit should handle that"). Kit-only: it reads the approved Blueprint's own option rows,
// ticks the recommended one, and gives each other listed option its own steps. It never names a product itself.
import {yesOf} from './approver.mjs';
import {APPROACHES,recommendedApproach} from './assessment-structure.mjs';
import {VENDOR_LIBRARY,vendorFact} from './vendor-prices.mjs';
import {capLine} from './your-setup.mjs';
import {namesTool} from './blueprint-prose.mjs';

const LABEL=/(?:^|(?<=[.;:!?)\]"'’”])\s+|\n\s*)(BUY|CONFIGURE|BUILD|HYBRID):\s+/g;
export function splitByLabel(text){
 const body=String(text||'').replace(/\s*RECOMMENDED: (BUY|CONFIGURE|BUILD|HYBRID)\.?\s*$/,'').trim();
 const at=[...body.matchAll(LABEL)];
 return Object.fromEntries(at.map((m,i)=>[m[1],body.slice(m.index+m[0].length,i+1<at.length?at[i+1].index:body.length).trim().replace(/;$/,'.')]));
}
export const PLAIN={BUY:'buy a ready-made product',CONFIGURE:'set up ready-made tools',BUILD:'build your own',HYBRID:'a mix: set up, then add one piece'};
const costOf=trade=>{const first=String(trade||'').split(';')[0].trim().replace(/[.\s]+$/,'');return /^cost\b/i.test(first)?first:'';};

// One entry per workflow: the Blueprint's own words for each listed way, and which one it recommends.
export function pickRows(approved,order){
 const by=name=>Object.fromEntries((approved?.sections?.[name]||[]).map(r=>[r.workflow_id,r]));
 const options=by('Implementation options'),spec=by('Build specifications');
 return order.filter(id=>options[id]).map(id=>{
  const o=options[id],ways=splitByLabel(o.approach),trade=splitByLabel(o.tradeoff);
  const listed=APPROACHES.filter(a=>ways[a]),rec=recommendedApproach(o.approach);
  return {id,rec:listed.includes(rec)?rec:null,listed,ways,trade,all:String(o.approach||''),allTrade:String(o.tradeoff||''),system:String(spec[id]?.system||'').trim().replace(/[.\s]+$/,'')};
 });
}
const switchable=row=>row.listed.length>1&&!!row.rec;

// The money and safety floor, the same on every way.
function floor(f){
 return ['Card details, passwords and keys are typed only on the maker\'s own site. Never paste one into your AI or into a file in this folder.',
  `Nothing is bought, sent or booked without ${yesOf(f.family,f.a)}. ${capLine(f.money)}`,
  ...(f.inside?['Use only tools your company has approved. Ask IT first (ready-to-send/it-security-request.md), and never use a personal account for company work.']:[]),
  ...(f.locked?['Before any real record goes into a tool, read its data terms and get the agreement your rules require. Practise on made-up records until then.']:[]),
  ...(f.family==='technology'?['Turn on single sign-on where the plan offers it, create keys in the maker\'s admin screen with the least access that works, and note who can rotate them.']:[]),
  ...(f.family==='ai_leader'?['Write down where the data goes at each step and which model reads it, before real data goes in.']:[])];
}

function steps(way,row,f,id){
 const uses=row.system?` (${row.system})`:'',back=`"switch ${id} to ${row.rec}"`;
 const test='Run the Done-test above on made-up examples before it touches anything real.';
 // The plan's own data rule for this workflow, beside every step that connects something to it.
 const data=f.textRules?.[id]?` ${f.textRules[id]}`:'';
 const zero=f.zero?' You told us to spend $0: if it has no free plan, raise your cap first.':'';
 if(way==='BUY')return [
  `Pick the product. Use the one named above, or one you already have in mind: say "switch ${id} to BUY, using" and its name. No name yet? Ask your AI for two that do this job, each with the price from the maker's own pricing page.`,
  `Read the price on that pricing page before you sign up, and write it beside your tick in YOUR-SETUP.md.${zero}`,
  'Create the account and pay on the maker\'s own site.',
  `In the product's own settings, connect what this job already uses${uses}. Give it only the access this job needs.${data}`,
  'Turn off anything that sends, books or charges without you.',
  test,
  `Changed your mind? Cancel on the maker's site, then say ${back}.`];
 if(way==='BUILD')return [
  ...(f.runner==='phone'?['You can build on your phone: ask your AI which parts can run as scheduled tasks.']:[]),
  `Say to your AI: "Build ${id} the BUILD way, one step at a time."`,
  f.inside?'It builds only in your company\'s approved tools, using what you already have.':f.runner==='phone'?'It builds on free tools you already have: a spreadsheet and the scheduled tasks in your AI plan.':`It builds on free tools you already have: a spreadsheet and its built-in scripts, or a small script on your own computer. No new monthly bill without ${yesOf(f.family,f.a)}.`,
  `It connects to what this job already uses${uses}, on a test copy with made-up examples first.${data}`,
  'If a step needs a key, create it on the maker\'s own site and save it in that tool\'s own secrets box, never in chat.',
  test,
  `Keep doing the job the old way until the test passes. Write in PLAN.md how to switch it off. To go back, say ${back}.`];
 if(way==='CONFIGURE')return [
  `Open what this job uses${uses}. Sign in yourself.`,
  `Say to your AI: "Set up ${id} the CONFIGURE way, one screen at a time."`,
  `Make each setting, label or template it gives you, and save as you go.${zero}`,
  test,
  `To go back, say ${back}.`];
 return [
  `Set up the ready-made part first: say to your AI "Set up ${id} the HYBRID way, one screen at a time."`,
  `Then add the one bought or built piece named above. Check its price on the maker's own pricing page before you agree.${zero}`,
  `It connects to what this job already uses${uses}.${data}`,
  test,
  `To go back, say ${back}.`];
}

const numbered=list=>list.map((x,i)=>`${i+1}. ${x}`).join('\n');

// The section inside each workflow file, above its build steps.
export function pickSection(row,f){
 const {id}=row;
 if(!switchable(row))return ['## Which way you do this',
  `${row.all.trim()}${row.allTrade?`\n\nWhat you trade: ${row.allTrade.trim()}`:''}`,
  'Want a different way? Tell your AI which one, then do this next:',
  numbered([`Ask your AI for the steps for that way, using only what is written here and in this file.`,'Check any price on the maker\'s own pricing page before you agree.','Run the Done-test above on made-up examples first.']),
  floor(f).map(x=>`- ${x}`).join('\n')].join('\n\n');
 const block=way=>{
  const head=`### ${way}: ${PLAIN[way]}${way===row.rec?' (recommended)':''}`;
  const said=`What your Blueprint says: ${row.ways[way]}${row.trade[way]?`\n\nWhat you trade: ${row.trade[way]}`:''}`;
  return [head,said,way===row.rec?'Steps: follow "Steps, settings and prompts" below.':`Steps if you tick ${way}:\n\n${numbered(steps(way,row,f,id))}`].join('\n\n');
 };
 return ['## Which way you do this',
  `${row.rec} is ticked for you. To take another, say "switch ${id} to ${row.listed.find(a=>a!==row.rec)}" (or any way below) to your AI. It then follows that way's steps instead of the build steps lower down. Your done-test stays the same.`,
  `On every way:\n\n${floor(f).map(x=>`- ${x}`).join('\n')}`,
  ...[row.rec,...row.listed.filter(a=>a!==row.rec)].map(block)].join('\n\n');
}

// A cost the Blueprint left "not yet verified" is filled from the dated tool list when its own cost sentence names a
// tool we hold a price or a quote rule for, and explained in plain words when it does not.
export function priceNote(cost,{now=Date.now()}={}){
 if(!/not yet verified/i.test(cost))return '';
 const named=VENDOR_LIBRARY.map(r=>r.product).filter(p=>namesTool(p,cost));
 const facts=[...new Set(named)].map(p=>vendorFact(p,{now,short:true,feature:'this job'})).filter(f=>f.priced||f.quote_only);
 return facts.length?`From our dated tool list. ${facts.map(f=>f.text.replace(/\n/g,'; ')).join('; ')}`:'Nobody has confirmed this price. Get it in writing from the seller before you say yes.';
}

// The tick list in YOUR-SETUP.md: the one place the pick is recorded.
export function pickList(rows,{names,wfFile}){
 const list=rows.filter(switchable);
 if(!list.length)return [];
 return ['## Build or buy: your pick for each job',
  `The way your Blueprint recommends is already ticked. To take another, say "switch ${list[0].id} to ${list[0].listed.find(a=>a!==list[0].rec)}" to your AI, or move the tick yourself. The steps follow the tick. A product you buy adds its own price to the monthly cost above.`,
  ...list.map(row=>[`**${row.id}: ${names[row.id]}** (steps: ${wfFile(row.id)})`,
   [row.rec,...row.listed.filter(a=>a!==row.rec)].map(a=>{const cost=costOf(row.trade[a]),note=priceNote(cost);return `- [${a===row.rec?'x':' '}] ${a}, ${PLAIN[a]}${a===row.rec?' (recommended)':''}${cost?`: ${cost}`:''}${note?`\n  ${note}`:''}`;}).join('\n')].join('\n\n'))];
}
