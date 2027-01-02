#!/usr/bin/env node
// The live intake (assets/intake-v2-form.js) in real Chromium at 320 and 390 px: keyboard focus stays on the pressed
// chip (no jump to the top), every chip group has a name, required answers are announced, a refused submit moves focus
// to the first missing answer, and children's details start unanswered for individual and combined buyers.
// Needs Chromium (npx playwright install chromium); without it this is a red named stop, never a skip.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {join,normalize} from 'node:path';
import {viewTrade,runTradeStep,loadTradeSets} from '../server/trade-route.mjs';
import {buildV2Answers} from '../server/intake-v2-save.mjs';
import {HttpError} from '../server/funnel.mjs';
import {line} from '../server/line-sets.mjs';
import {keyFingerprint,PAID_GEMINI_FINGERPRINT} from '../server/client-text-lanes.mjs';

const root=new URL('..',import.meta.url).pathname;
let chromium;
try{({chromium}=await import('playwright'));}catch{console.error('NAMED STOP DEPS_MISSING: playwright (run npm ci)');process.exit(2);}

const PAGE=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/client.css"></head>
<body><main><section id="assessment-panel" class="panel"></section></main><script type="module">
import {renderIntakeV2} from '/assets/intake-v2-form.js';
const q=new URLSearchParams(location.search),v2=q.get('v2')?JSON.parse(q.get('v2')):null;
window.saved=[];window.tradeCalls=[];
window.intake=renderIntakeV2(document.getElementById('assessment-panel'),{answers:v2?{intake_version:2,v2}:{},revision:1,isCurrent:()=>true,
 request:async b=>{window.saved.push(b);if(!q.get('trade'))return {revision:b.revision+1};
  const r=await fetch('/api/save',{method:'POST',body:JSON.stringify(b)}),j=await r.json();if(!r.ok)throw new Error(j.error);return {revision:b.revision+1};},
 ...(q.get('trade')?{tradeRequest:async b=>{window.tradeCalls.push(b);const r=await fetch('/api/trade',{method:'POST',body:JSON.stringify(b)}),j=await r.json();if(!r.ok)throw new Error(j.error);return j;}}:{}),
 onSubmitted:async()=>{}});
window.ready=true;
</script></body></html>`;
const TYPES={'.js':'text/javascript','.css':'text/css'};
// The real trade view, tap and save (server/trade-route.mjs, server/intake-v2-save.mjs) over an in-memory trade table
// and a stub model, so the page is checked against the server's own checks, not a copy of them.
const ANTH='sk-ant-'+'a'.repeat(40),PAID='AIza'+'p'.repeat(35);
const tradeEnv={ANTHROPIC_API_KEY:ANTH,GEMINI_API_KEY:PAID,[PAID_GEMINI_FINGERPRINT]:await keyFingerprint(PAID)};
const T={mode:'on',rows:[],saved:{},modelCalls:0};
const tradeCall=async(path,method='GET',body)=>{
 if(T.mode==='absent'&&path.includes('spry_trade_sets'))throw new HttpError(502,'Provider request failed (404).');
 if(path.includes('/rpc/'))throw new HttpError(502,'Provider request failed (404).'); // usage receipts are database functions, not this table
 const u=new URL('http://x'+path),qq=Object.fromEntries(u.searchParams);
 const match=r=>Object.entries(qq).filter(([k])=>k!=='select').every(([k,x])=>String(r[k])===x.replace(/^eq\./,''));
 if(method==='GET')return T.rows.filter(match);
 if(method==='POST'){const r={id:'set-'+(T.rows.length+1),state:'writing',questions:[],...body};T.rows.push(r);return [r];}
 if(method==='PATCH'){for(const r of T.rows.filter(match))Object.assign(r,body);return null;}
};
const MODEL=[{trade_noun:'septic pumping',closest_pack:'home_services',fits_pack:'adjacent',confidence:'high',unit_noun:'pump-out',constraint:'role',capacity_role:'field',roles:['septic service technician']},
 {questions:[{label:'Pump-outs a week',format:'number',unit:'pump-outs'},{label:'Tank sizes you service most',format:'multi',options:['Under 1,000 gallons','1,000 to 1,500 gallons','Over 1,500 gallons']},{label:'How customers book today',format:'pick',options:['Phone','Website form','Text']},{label:'Days a week your trucks run',format:'number',unit:'days'}],
  starters:['Pump-out reminder texts','Disposal manifest log','Route planning for trucks','Inspection report drafts','Grease trap service schedule','Quote follow-up emails','Review requests after service','Weekly truck maintenance list'],kpis:['Pump-outs a week','Gallons hauled']}];
const modelFetch=async(url,init)=>{const out=JSON.stringify(MODEL[Math.min(T.modelCalls++,1)]);return Response.json({content:[{type:'text',text:out}]});};
const readBody=req=>new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>r(d?JSON.parse(d):{}));});
const reply=(res,code,obj)=>res.writeHead(code,{'content-type':'application/json'}).end(JSON.stringify(obj));
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://x').pathname;
 if(path==='/api/trade'||path==='/api/save'){const b=await readBody(req);
  try{
   if(path==='/api/save'){const sets=b.answers?.v2?.trade?await loadTradeSets(tradeCall,'c',()=>{}):{};T.saved=buildV2Answers(b,{tradeSets:sets}).v2;return reply(res,200,{ok:true});}
   const assessment={status:'intake',answers:{intake_version:2,v2:T.saved}};
   return reply(res,200,b.view===true?await viewTrade({call:tradeCall,clientId:'c',assessment,body:b,log:()=>{}}):await runTradeStep({env:tradeEnv,call:tradeCall,clientId:'c',assessment,body:b,fetcher:modelFetch,log:()=>{}}));
  }catch(e){return reply(res,e.status||500,{error:e.message});}}
 if(path==='/')return res.writeHead(200,{'content-type':'text/html'}).end(PAGE);
 const file=normalize(join(root,path));
 if(!file.startsWith(join(root,'assets'))){res.writeHead(404).end();return;}
 try{res.writeHead(200,{'content-type':TYPES[file.slice(file.lastIndexOf('.'))]||'application/octet-stream'}).end(await readFile(file));}catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base=`http://127.0.0.1:${server.address().port}/`;
let browser;
try{browser=await chromium.launch();}catch(e){console.error('NAMED STOP BROWSER_MISSING: '+String(e.message).split('\n')[0]+' (run npx playwright install chromium)');server.close();process.exit(2);}

async function open(width,v2,tradeV2,all={}){
 const page=await browser.newPage({viewport:{width,height:800}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.goto(base+(tradeV2?'?trade=1&v2='+encodeURIComponent(JSON.stringify(tradeV2)):v2?'?v2='+encodeURIComponent(JSON.stringify(v2)):''));
 await page.waitForFunction(()=>window.ready===true);
 assert.deepEqual(errors,[],'the intake loads with no script error');
 // These checks read the whole form at once: the buyer's own "Show every part on one page" view (the guided flow is
 // checked on its own below).
 if(!all.off&&await page.$('[data-fk="allparts"]:visible'))await page.click('[data-fk="allparts"]');
 page.errors=errors;return page;
}
// Where focus is: the question it sits in and the control's focus key.
const focusOf=page=>page.evaluate(()=>{const a=document.activeElement;return {tag:a.tagName,fk:a.dataset?.fk||null,field:a.closest('[data-field]')?.dataset.field||null,wf:a.closest('[data-wf]')?.dataset.wf||null};});
const topOf=(page,sel)=>page.$eval(sel,n=>n.getBoundingClientRect().top);
let checks=0;const ok=()=>checks++;
// The question's name, its "Answer needed" line and the focused choice are all on screen (a long list scrolls to its top).
const onScreen=(page,ref,width)=>page.waitForFunction(r=>{const b=document.querySelector(`[data-field="${r}"]`),parts=[b.querySelector('.intake-q-head'),b.querySelector('.iv2-error'),document.activeElement];return parts.every(n=>{const x=n.getBoundingClientRect();return x.top>=0&&x.bottom<=innerHeight;});},ref,{timeout:3000}).catch(()=>{throw new assert.AssertionError({message:`${width}px: ${ref}, the first missing question, is not on screen after a refused submit`});});

try{
 // 1. Children's details start unanswered: pick the buyer type with the keyboard, the way a buyer does.
 for(const t of ['individual','combined']){
  const page=await open(390);
  await page.focus(`[data-field="c1"] [data-fk="opt:${t}"]`);await page.keyboard.press('Space');
  assert.equal((await focusOf(page)).fk,`opt:${t}`,`${t}: focus stays on the picked buyer type`);
  const kids=await page.$$eval('[data-fk^="tri:children:"]',bs=>bs.map(b=>[b.dataset.fk,b.getAttribute('aria-checked')]));
  assert.equal(kids.length,3,`${t}: asked about children's details (never, approved tools only, fine)`);
  assert.ok(kids.every(([,c])=>c==='false'),`${t}: no children's choice is pre-ticked: ${JSON.stringify(kids)}`);
  const v=await page.evaluate(()=>window.intake.getIntake());
  assert.equal(v.c7a.children,undefined,`${t}: nothing stored for children's details`);
  assert.equal(v.c7a.health,'never',`${t}: the rest of the safe default stays`);
  await page.close();ok();
 }

 for(const width of [320,390]){
  // 2. A keyboard press on a chip far down a long page keeps focus on that chip, at the same place on screen.
  const page=await open(width,{c1:'owner'});
  const h=await page.evaluate(()=>document.documentElement.scrollHeight);assert.ok(h>4000,`a long page to lose your place on (${h}px)`);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width}px: no sideways scroll`);
  // a multi pick (toggle buttons) deep in the page
  const multi=await page.$$eval('[role=group].iv2-chips [data-fk^="opt:"]:not([disabled])',bs=>bs.map(b=>({field:b.closest('[data-field]').dataset.field,fk:b.dataset.fk,top:b.getBoundingClientRect().top+scrollY})));
  const target=multi.filter(x=>x.top>2000)[0];assert.ok(target,'a multi pick below the first screen');
  const sel=`[data-field="${target.field}"] [data-fk="${target.fk}"]`;
  await page.$eval(sel,n=>n.scrollIntoView({block:'center'}));await page.focus(sel);
  const before=await topOf(page,sel),pressed=await page.$eval(sel,b=>b.getAttribute('aria-pressed')),y0=await page.evaluate(()=>scrollY);
  await page.keyboard.press('Space');
  const f=await focusOf(page);
  assert.deepEqual([f.field,f.fk],[target.field,target.fk],`${width}px: focus stays on the pressed chip, saw ${JSON.stringify(f)}`);
  assert.notEqual(await page.$eval(sel,b=>b.getAttribute('aria-pressed')),pressed,'the press counted');
  assert.ok(Math.abs(await topOf(page,sel)-before)<=2,`${width}px: the chip stays where it was on screen`);
  assert.ok(await page.evaluate(()=>scrollY)>y0-5&&y0>1000,`${width}px: no jump to the top`);
  // A right press whose mouseup never comes (the browser's own menu took it) never pulls the next key's focus away.
  await page.$eval('[data-field="c10"] [data-fk="add"]',n=>n.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:2})));
  await page.focus(sel);await page.keyboard.press('Space');const g=await focusOf(page);
  assert.deepEqual([g.field,g.fk],[target.field,target.fk],`${width}px: after a right press the key keeps its own focus, saw ${JSON.stringify(g)}`);
  ok();
  // a single pick (radio group): Enter picks and focus stays; arrows move focus without picking
  const radio=await page.$$eval('[role=radiogroup].iv2-chips',gs=>gs.map(g=>({field:g.closest('[data-field]').dataset.field,top:g.getBoundingClientRect().top+scrollY,n:g.querySelectorAll('[role=radio]').length})).filter(g=>g.top>1500&&g.n>2&&!g.field.startsWith('wf.'))[0]);
  assert.ok(radio,'a single pick below the first screen');
  const first=`[data-field="${radio.field}"] [role=radio]:not([disabled])`;
  const ids=await page.$$eval(first,bs=>bs.map(b=>b.dataset.fk));
  await page.$eval(first,n=>n.scrollIntoView({block:'center'}));
  const tabStops=await page.$$eval(first,bs=>bs.filter(b=>b.tabIndex===0).length);assert.equal(tabStops,1,'one Tab stop per radio group');
  await page.focus(`[data-field="${radio.field}"] [tabindex="0"][role=radio]`);
  const startFk=(await focusOf(page)).fk,startIdx=ids.indexOf(startFk);
  await page.keyboard.press('ArrowRight');
  const moved=await focusOf(page);assert.equal(moved.fk,ids[(startIdx+1)%ids.length],'ArrowRight moves to the next choice');
  assert.equal(await page.$eval(`[data-field="${radio.field}"] [data-fk="${moved.fk}"]`,b=>b.getAttribute('aria-checked')),'false','an arrow alone never picks');
  await page.keyboard.press('Enter');
  const after=await focusOf(page);assert.deepEqual([after.field,after.fk],[radio.field,moved.fk],`${width}px: focus stays on the picked radio`);
  assert.equal(await page.$eval(`[data-field="${radio.field}"] [data-fk="${moved.fk}"]`,b=>[b.getAttribute('aria-checked'),b.tabIndex].join()),'true,0','picked and is the group\'s Tab stop');
  ok();

  // 3. Every chip group, row list and order list has a name a screen reader can announce.
  const unnamed=await page.$$eval('#assessment-panel [role=group],#assessment-panel [role=radiogroup],#assessment-panel ol.iv2-order',gs=>gs.filter(g=>{const l=g.getAttribute('aria-labelledby');const t=(l?l.split(' ').map(id=>document.getElementById(id)?.textContent||'').join(' '):g.getAttribute('aria-label')||'').trim();return !t;}).map(g=>g.closest('[data-field]')?.dataset.field));
  const groups=await page.$$eval('#assessment-panel [role=group],#assessment-panel [role=radiogroup]',gs=>gs.length);
  assert.ok(groups>20,`groups found (${groups})`);assert.deepEqual(unnamed,[],'every group is named');
  ok();

  // 4. Required answers are announced: every question not marked "(optional)" carries aria-required or a
  //    screen-reader "(required)" in its name.
  const silent=await page.$$eval('#assessment-panel .iv2-q',qs=>qs.filter(q=>{const lab=q.querySelector(':scope > .intake-q-head > label');if(!lab||/\(optional\)\s*$/.test(lab.textContent))return false;return !q.querySelector('[aria-required=true]')&&!lab.querySelector('.iv2-sr');}).map(q=>q.dataset.field));
  assert.deepEqual(silent,[],'every required question is announced as required');
  assert.ok(await page.$$eval('#assessment-panel [aria-required=true]',n=>n.length)>5,'aria-required is set');
  ok();

  // 5. A refused submit moves focus to the first missing answer, marks each one, and lists every one.
  await page.click('text=Submit for my Blueprint');
  const missing=await page.evaluate(()=>[...document.querySelectorAll('.iv2-missing li')].length);
  const firstRef=await page.$eval('.iv2-q.is-invalid, [data-field].is-invalid',n=>n.dataset.field);
  const fe=await focusOf(page);assert.equal(fe.field,firstRef,`focus moved to the first missing answer, saw ${JSON.stringify(fe)}`);
  await onScreen(page,firstRef,width);
  const described=await page.$$eval('[aria-invalid=true]',ns=>ns.map(n=>(n.getAttribute('aria-describedby')||'').split(' ').map(id=>document.getElementById(id)?.textContent||'').join(' ')));
  const bare=await page.$$eval('[aria-invalid=true]',ns=>ns.filter(n=>!(n.getAttribute('aria-describedby')||'').split(' ').some(id=>document.getElementById(id)?.textContent.trim())).map(n=>n.closest('[data-field]')?.dataset.field||n.outerHTML.slice(0,80)));
  assert.ok(described.length>3,'missing answers are marked');assert.deepEqual(bare,[],'each missing answer points at its own message');
  assert.equal(missing,await page.$$eval('.is-invalid',n=>n.length)+(await page.$('[data-field="wf"][aria-invalid=true]')?1:0),'the list names every missing answer');
  assert.equal(await page.evaluate(()=>window.saved.filter(b=>b.submit).length),0,'nothing submitted');
  // answering the focused question clears its mark
  if(['INPUT','TEXTAREA'].includes(fe.tag))await page.keyboard.type('TEST answer');else await page.keyboard.press('Space');
  await page.waitForTimeout(50);
  assert.equal(await page.$(`[data-field="${firstRef}"].is-invalid`),null,`${firstRef}: the mark clears once answered`);
  ok();

  // Safari does not hold the page still when an answer above is saved, so a tap right after typing must still land.
  await page.addStyleTag({content:'*{overflow-anchor:none!important}'});
  // 6. Adding a workflow puts focus in the new card; removing one puts it on the next card or the add button.
  await page.click('[data-field="wf"]');
  const w1=await focusOf(page);assert.ok(w1.wf&&w1.field?.startsWith(`wf.${w1.wf}.`),`focus is in the new card, saw ${JSON.stringify(w1)}`);
  await page.click('[data-field="wf"]');const w2=await focusOf(page);assert.notEqual(w2.wf,w1.wf,'a second card takes focus');
  await page.click(`[data-wf="${w1.wf}"] [data-fk="rm"]`);
  const gone=await focusOf(page);assert.equal(gone.wf,w2.wf,'after Remove, focus is on the next card');
  await page.click(`[data-wf="${w2.wf}"] [data-fk="rm"]`);
  assert.equal((await focusOf(page)).field,'wf','after the last Remove, focus is on Add a workflow');
  ok();
  assert.deepEqual(page.errors,[],'no script error during the walk');
  await page.close();
 }

 // 6b. A tap right after typing leaves the tapped control where the finger is, and a slow press still lands. Safari neither
 // holds the page still nor focuses a tapped button, so both are made true here.
 for(const width of [320,390]){
  const page=await open(width,{c1:'owner'});
  await page.addStyleTag({content:'*{overflow-anchor:none!important}'});
  await page.evaluate(()=>document.addEventListener('mousedown',e=>{if(e.target.closest('button,label,input[type=checkbox]')){e.preventDefault();document.activeElement?.blur();}}));
  for(const [what,pick] of [['a choice','.iv2-chips button:not([disabled])'],['Not sure','input[data-fk="notsure"]:not(:checked)'],['a text box','input[data-fk="in"]:not([disabled])']])for(const hold of [0,1300]){
   const at=await page.evaluate(pick=>{
    for(const q of document.querySelectorAll('.iv2-q')){const typed=q.querySelector('textarea:not([disabled]),input[data-fk="in"]:not([disabled])');
     if(!typed||!q.querySelector(':scope > .iv2-why + .iv2-reminder')||q.getBoundingClientRect().top+scrollY<1200)continue;
     const next=[...document.querySelectorAll(pick)].find(n=>n.offsetHeight&&!q.contains(n)&&q.compareDocumentPosition(n)&4&&n.closest('[data-field]'));if(!next)continue;
     typed.focus();next.scrollIntoView({block:'center'});window.clicks=0;document.addEventListener('click',e=>{if(e.target===next||next.contains(e.target))window.clicks++;},{capture:true,once:true});
     window.next=next;return {sel:`[data-field="${next.closest('[data-field]').dataset.field}"] [data-fk="${next.dataset.fk}"]`};}
    return null;},pick);
   assert.ok(at,`${what}: a text question with a hint above it`);
   await page.keyboard.type('1');
   Object.assign(at,await page.evaluate(()=>{const n=window.next;n.scrollIntoView({block:'center'});const r=n.getBoundingClientRect(),x=r.left+Math.min(10,r.width/2),y=r.top+r.height/2,hit=document.elementFromPoint(x,y);return {x,y,top:r.top,hit:n.isConnected&&(n===hit||n.contains(hit)),saw:hit?.outerHTML.slice(0,90)};}));
   assert.ok(at.hit,`${what}: ${at.sel} can be tapped, saw ${at.saw}`);
   await page.mouse.move(at.x,at.y);await page.mouse.down();if(hold)await page.waitForTimeout(hold);await page.mouse.up();await page.waitForTimeout(80);
   assert.equal(await page.evaluate(()=>window.clicks),1,`${width}px, ${what}, held ${hold} ms: the tap lands`);
   const moved=Math.round(await topOf(page,at.sel)-at.top);assert.ok(Math.abs(moved)<=2,`${width}px, ${what}, held ${hold} ms: the page stays still, moved ${moved} px`);
  }
  // "Not sure" over filled rows takes the rows away above it: the box stays under the finger, quick or slow.
  for(const hold of [0,1300]){
   for(let i=0;i<3;i++){await page.click('[data-field="c10"] [data-fk="add"]');await page.keyboard.type('TEST tool');}
   const sel='[data-field="c10"] [data-fk="notsure"]';await page.$eval(sel,n=>n.scrollIntoView({block:'center'}));
   const b=await page.$eval(sel,n=>{const r=n.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,top:r.top};});
   await page.mouse.move(b.x,b.y);await page.mouse.down();if(hold)await page.waitForTimeout(hold);await page.mouse.up();await page.waitForTimeout(80);
   assert.equal(await page.$eval(sel,n=>n.checked),true,`${width}px, Not sure over rows, held ${hold} ms: the tap lands`);
   const moved=Math.round(await topOf(page,sel)-b.top);assert.ok(Math.abs(moved)<=2,`${width}px, Not sure over rows, held ${hold} ms: the page stays still, moved ${moved} px`);
   await page.click(sel);
  }
  assert.equal(await page.$('.is-held'),null,'no hint is left open');assert.deepEqual(page.errors,[],'no script error');
  await page.close();ok();
 }
 // 7. Multi-venture: the venture questions are named groups.
 {const page=await open(390,{c1:'multi_venture'});
  for(const id of ['mv1','mv2','mv4_separate']){const name=await page.$eval(`[data-field="${id}"] [aria-labelledby]`,g=>document.getElementById(g.getAttribute('aria-labelledby')).textContent.trim());assert.ok(name.length>5,`${id} is named: ${name}`);}
  await page.close();ok();}
 // 8. Moving a venture to the end keeps focus in its row (the pressed button is now disabled, so its other button).
 {const page=await open(390,{c1:'multi_venture',mv1:[{nick:'Alpha'},{nick:'Beta'}]});
  await page.focus('[data-fk="mv:Alpha:1"]');await page.keyboard.press('Enter');
  assert.deepEqual(await page.evaluate(()=>window.intake.getIntake().mv2),['Beta','Alpha'],'the order changed');
  assert.equal((await focusOf(page)).fk,'mv:Alpha:-1','focus stays on Alpha\'s row');
  await page.close();ok();}
 // 8b. "+ Add a row" puts focus in the new row's first box; Remove puts it on the next row's Remove.
 {const page=await open(390,{c1:'owner'});
  await page.focus('[data-field="c10"] [data-fk="add"]');await page.keyboard.press('Enter');
  assert.equal((await focusOf(page)).fk,'r0:'+await page.$eval('[data-field="c10"] [data-fk^="r0:"]',n=>n.dataset.fk.slice(3)),'focus is in the new row');
  await page.keyboard.type('TEST tool');await page.focus('[data-field="c10"] [data-fk="add"]');await page.keyboard.press('Enter');
  await page.focus('[data-field="c10"] [data-fk="r0:x"]');await page.keyboard.press('Enter');
  const f=await focusOf(page);assert.deepEqual([f.field,f.fk],['c10','r0:x'],'after Remove, focus is on the row that moved up');
  await page.close();ok();}
 // 8c. A refused submit on a fresh page: the first missing question is the long industry list, shown from its top.
 for(const width of [320,390]){const page=await open(width,{c1:'owner'});await page.click('text=Submit for my Blueprint');
  const ref=(await focusOf(page)).field;assert.equal(ref,'c1b','the industry list is first');await onScreen(page,ref,width);await page.close();ok();}
 // 10. The setup hints: said where the two setup answers are given, and again before Submit.
 for(const width of [320,390]){const page=await open(width,{c1:'owner'});
  for(const id of ['device','ai_mode'])assert.match(await page.textContent(`[data-field="${id}"]`),/a few quick setup questions after your Blueprint arrives, so these can stay short\./,`${id} says the kit asks later`);
  assert.equal(await page.isVisible('[data-sec="review"] .iv2-next'),true,'the review step says what happens next');
  assert.match(await page.textContent('[data-sec="review"] .iv2-next'),/^What happens next: your Blueprint arrives, then your kit asks about 5 minutes of setup questions/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`no side scroll at ${width}`);
  await page.close();ok();}
 // 9. The health-admin tick: a refused submit marks it; ticking it clears the mark without a redraw.
 {const page=await open(390,{c1:'individual',i1:['health']});
  await page.click('text=Submit for my Blueprint');
  // the refused submit smooth-scrolls to the first missing answer; tick only once that scroll has stopped (a slow CI
  // machine otherwise clicks mid-scroll and hits the sticky header)
  await page.waitForFunction(()=>new Promise(r=>{const y=scrollY;setTimeout(()=>r(scrollY===y),250);}),null,{timeout:10000});
  const box='[data-field="health_consent"] input';
  assert.equal(await page.$eval(box,c=>c.getAttribute('aria-invalid')),'true','marked when missing');
  assert.ok(await page.$('#iv2err-health_consent'),'its message is shown');
  await page.check(box);
  assert.equal(await page.$eval(box,c=>c.getAttribute('aria-invalid')),null,'mark cleared once ticked');
  assert.equal(await page.$('#iv2err-health_consent'),null,'message gone once ticked');
  await page.close();ok();}
 // 10. PD140: the optional Money and tools screen, step 4, fits 320 and 390 px; business fields for business types,
 // household bills for individuals; card fee questions only once card is picked; no upload control anywhere on it.
 for(const width of [320,390]){
  const page=await open(width,{c1:'owner',c1b:'construction'});
  const sec='[data-sec="money"]';
  assert.match(await page.$eval(sec+' h3',n=>n.textContent),/^4\. Money and tools$/);
  for(const f of ['pay_methods','days_to_paid','renewals','org_status','c21'])assert.ok(await page.$(`${sec} [data-field="${f}"]`),f+' on the money screen');
  assert.equal(await page.$(`${sec} [data-field="card_volume"]`),null,'card volume waits for card');
  assert.equal(await page.$(`${sec} [data-field="i_bills"]`),null,'no household bills for a business owner');
  assert.equal(await page.$(`${sec} input[type="file"]`),null,'no upload control');
  assert.ok(await page.$('[data-field="hit_rate"]'),'a bid-driven pack is asked its win rate');
  assert.ok(await page.$eval(sec,n=>n.scrollWidth<=n.clientWidth+1),'no sideways scroll at '+width);
  await page.click(`${sec} [data-field="pay_methods"] >> text=Card`);
  assert.ok(await page.waitForSelector(`${sec} [data-field="card_rate"]`),'card fee questions once card is picked');
  await page.close();ok();
  const ind=await open(width,{c1:'individual'});
  for(const f of ['pay_methods','card_volume','renewals','org_status'])assert.equal(await ind.$(`${sec} [data-field="${f}"]`),null,f+' never asked of a household');
  assert.ok(await ind.$(`${sec} [data-field="i_bills"]`),'household bills for an individual');
  assert.match(await ind.$eval(`${sec} [data-field="c21"]`,n=>n.textContent),/Subscriptions and bills/);
  await ind.close();ok();
 }
 // 11. P2e: the new fields in the real page at 320 and 390 px. The access-codes rule row (individuals too) starts at
 // Never with its help line; "None of these" clears the other ticks; a picked bill brings the call-script question; a
 // saved PE-portfolio industry loads as Other with the one-time note; no new question adds sideways scroll.
 for(const width of [320,390]){
  const ind=await open(width,{c1:'individual',i_bills:['insurance']});
  assert.equal(await ind.$eval('[data-fk="tri:access_codes:never"]',b=>b.getAttribute('aria-checked')),'true','individual: access codes start at Never');
  assert.match(await ind.$eval('[data-field="c7a"]',n=>n.textContent),/We never ask for the codes themselves/);
  assert.equal(await ind.$('[data-fk="tri:client_files:never"]'),null,'no client-files row for a household');
  assert.ok(await ind.$('[data-field="i_bills_script"] [data-fk="opt:yes"][aria-checked="true"]'),'the call-script question, prefilled Yes, once a bill is picked');
  assert.equal(await ind.$('[data-field="i_bills_script"] [data-fk="opt:not_sure"]'),null,'no Not sure on the call-script question');
  assert.ok(await ind.$eval('body',n=>n.scrollWidth<=n.clientWidth+1),'individual: no sideways scroll at '+width);
  await ind.close();ok();
  const lead=await open(width,{c1:'ai_leader',c1b:'law_pi',c7b:['legal_privilege']});
  for(const f of ['inside_limits','spend','a8_users','t_cf','dash_who','ai_mode','reg_lead','law_matters','law_attorneys'])assert.ok(await lead.$(`[data-field="${f}"]`),f+' shown to an AI leader at a PI firm');
  assert.equal(await lead.$eval('[data-field="inside_limits"] [data-fk="opt:not_sure"]',b=>b.getAttribute('aria-pressed')),'true','inside_limits starts at Not sure');
  await lead.click('[data-field="inside_limits"] [data-fk="opt:flows"]');await lead.click('[data-field="inside_limits"] [data-fk="opt:forms"]');
  await lead.click('[data-field="inside_limits"] [data-fk="opt:none"]');
  const ticks=await lead.$$eval('[data-field="inside_limits"] [aria-pressed="true"]',bs=>bs.map(b=>b.dataset.fk));
  assert.deepEqual(ticks,['opt:none'],'None of these clears the other ticks');
  await lead.click('[data-field="inside_limits"] [data-fk="opt:flows"]');
  assert.deepEqual(await lead.$$eval('[data-field="inside_limits"] [aria-pressed="true"]',bs=>bs.map(b=>b.dataset.fk)),['opt:flows'],'a real tick clears None of these');
  assert.equal(await lead.$eval('[data-fk="tri:client_files:never"]',b=>b.getAttribute('aria-checked')),'false','client files never pre-answered');
  assert.equal(await lead.$('input[type="file"]'),null,'no upload control anywhere');
  assert.ok(await lead.$eval('body',n=>n.scrollWidth<=n.clientWidth+1),'AI leader: no sideways scroll at '+width);
  await lead.close();ok();
  const pe=await open(width,{c1:'pe',c1b:'pe_portfolio'});
  assert.match(await pe.$eval('[data-field="c1b"]',n=>n.textContent),/Pick the company’s own industry\. Private-equity work is covered by your role choice\./);
  assert.ok(await pe.$('[data-field="c1b"] [data-fk="opt:other"][aria-checked="true"]'),'the old choice loads as Other');
  assert.equal(await pe.$('[data-field="c1b"] [data-fk="opt:pe_portfolio"]'),null,'no PE-portfolio industry chip');
  assert.match(await pe.$eval('[data-sec="about"]',n=>n.textContent),/We’ve updated the industry list/);
  assert.equal(await pe.$eval('[data-field="c1b_line"] input',n=>n.value),'PE-backed portfolio company','the old label kept in their words');
  await pe.close();ok();
 }
 // 4. The trade block (V20, PD50, PD79): placement, no model call before the tap, the collapsed questions and the
 // polite line, plain-text model words, starter and KPI chips, the switch tap, ids-only saves the server accepts.
 for(const width of [320,390]){
  Object.assign(T,{mode:'on',rows:[],saved:{c1:'owner',c1b:'other',c1b_line:'septic pumping'},modelCalls:0});
  const page=await open(width,null,{c1:'owner',c1b:'other',c1b_line:'septic pumping'});
  await page.waitForSelector('[data-trade="main"]');
  assert.equal(T.modelCalls,0,'no model call before the tap');
  assert.deepEqual(await page.evaluate(()=>window.tradeCalls.map(c=>!!c.view)),[true],'only the view was asked for');
  const order=await page.evaluate(()=>{const b=document.querySelector('[data-trade="main"]');return {inPack:!!b.closest('[data-sec="pack"]'),beforeWf:!!(b.compareDocumentPosition(document.querySelector('[data-sec="wf"]'))&Node.DOCUMENT_POSITION_FOLLOWING),afterIndustry:!document.querySelector('[data-field="pack_notes"]')||!!(b.compareDocumentPosition(document.querySelector('[data-field="pack_notes"]'))&Node.DOCUMENT_POSITION_FOLLOWING)};});
  assert.deepEqual(order,{inPack:true,beforeWf:true,afterIndustry:true},width+'px: in "Your situation", before the workflow cards');
  const text=await page.$eval('[data-trade="main"]',n=>n.textContent);
  for(const id of ['trade_title','trade_optional_line','trade_consent_line'])assert.ok(text.includes(line(id)),'the pinned line '+id+' (from line-sets) is on the block');
  assert.match(text,/About how many jobs, clients or sales do you handle in a month\?/,'the unpacked volume question before the tap');
  const go=await page.$eval('[data-trade="main"] [data-fk="go"]',b=>{const r=b.getBoundingClientRect(),p=b.parentElement.getBoundingClientRect();return {h:r.height,w:r.width,pw:p.width,desc:b.getAttribute('aria-describedby')};});
  assert.ok(go.h>=44,width+'px: the button is at least 44 px tall ('+go.h+')');assert.ok(go.w>=go.pw-40,width+'px: the button is full width');assert.ok(go.desc,'the consent line names the button');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+'px: no sideways scroll with the trade block');
  // A fixed answer, then the tap: focus stays on the button; the questions arrive collapsed; one polite line.
  await page.fill('[data-field="trade.main.volume"] input','40');
  await page.focus('[data-trade="main"] [data-fk="go"]');await page.keyboard.press('Enter');
  await page.waitForSelector('[data-trade="main"] .iv2-trade-show');
  assert.equal(T.modelCalls,2,'one normaliser call and one question call on the tap');
  assert.equal((await focusOf(page)).fk,'go',width+'px: focus never moves when the questions arrive');
  assert.match(await page.$eval('.iv2-trade-live',n=>n.textContent),/4 questions about your trade are ready/);
  assert.equal(await page.$eval('.iv2-trade-live',n=>n.getAttribute('aria-live')),'polite');
  const show=await page.$eval('[data-trade="main"] .iv2-trade-show',b=>({t:b.textContent,x:b.getAttribute('aria-expanded'),list:document.getElementById(b.getAttribute('aria-controls')).hidden}));
  assert.deepEqual(show,{t:'Show 4 questions',x:'false',list:true},'collapsed behind "Show 4 questions"');
  assert.match(await page.$eval('[data-trade="main"]',n=>n.textContent),/Count each pump-out as one/,'the volume asks in the trade unit after the tap');
  assert.match(await page.$eval('.iv2-trade-badge',n=>n.textContent),/Trade \(4 new\)/);
  await page.click('[data-trade="main"] .iv2-trade-show');
  assert.equal(await page.$eval('[data-trade="main"] .iv2-trade-show',b=>b.getAttribute('aria-expanded')),'true');
  assert.ok(await page.$eval('[data-trade="main"]',n=>n.textContent.includes('written for your trade')),'model questions carry the tag');
  assert.equal(await page.$eval('[data-trade="main"] .iv2-trade-list [role=radiogroup]',g=>g.querySelectorAll('[role=radio]').length),5,'a pick is a radiogroup (3 options, Other, Not sure)');
  if(process.env.SHOT_DIR)for(const scheme of ['light','dark']){await page.emulateMedia({colorScheme:scheme});await page.locator('[data-trade="main"]').screenshot({path:`${process.env.SHOT_DIR}/trade-${width}-${scheme}.png`});}
  await page.click('[data-trade="main"] .iv2-trade-list [role=radiogroup] [data-fk="opt:o1"]');
  await page.fill('[data-field="trade.main.tq1"] input','25');
  // Starter and KPI chips.
  assert.ok(await page.$('[data-sec="wf"] [data-fk="tstarter:Pump-out reminder texts"]'),'model starters in the Quick add row');
  await page.click('[data-sec="wf"] [data-fk="tstarter:Pump-out reminder texts"]');
  assert.ok((await page.evaluate(()=>window.intake.getIntake().wf.map(w=>w.name))).includes('Pump-out reminder texts'),'a starter adds a card');
  await page.click('[data-trade="main"] [data-fk="kpi:Gallons hauled"]');
  assert.equal(await page.evaluate(()=>window.intake.getIntake().daily_view_line),'Gallons hauled','a KPI chip adds a daily number');
  // Saved by id only, and the real server check accepts it.
  assert.equal(await page.evaluate(()=>window.intake.controller.saveNow()),true,'the real save check accepts the trade answers');
  assert.equal(T.saved.trade.blocks.main.fixed.volume,40);assert.equal(T.saved.trade.blocks.main.answers.tq1,25);assert.equal(T.saved.trade.blocks.main.answers.tq3,'o1');
  const sent=JSON.stringify(await page.evaluate(()=>window.saved.at(-1).answers.v2.trade));
  assert.doesNotMatch(sent,/Pump-outs a week|How customers book/,'the page never sends question text');
  // The switch tap (home services, high confidence).
  assert.match(await page.$eval('[data-trade="main"]',n=>n.textContent),/This sounds like Home services/);
  await page.click('[data-trade="main"] [data-fk="switch"]');
  assert.equal(await page.evaluate(()=>window.intake.getIntake().c1b),'home_services','the switch tap picks the pack');
  assert.deepEqual(page.errors,[],'no script error');
  await page.close();ok();
  // Model words are drawn as text: a stored label with markup never becomes an element.
  Object.assign(T,{mode:'on',rows:[{id:'set-1',client_id:'c',block:'main',attempt:1,state:'ready',questions:[{id:'tq1',label:'<img src=x onerror="window.pwned=1">Loads',format:'number',not_sure:true}],starters:[],kpis:[],noun:'towing',normaliser:{}}],saved:{c1:'owner',c1b:'other'},modelCalls:0});
  const xss=await open(width,null,{c1:'owner',c1b:'other'});await xss.waitForSelector('[data-trade="main"] .iv2-trade-show');
  await xss.click('[data-trade="main"] .iv2-trade-show');
  assert.equal(await xss.$('[data-trade="main"] img'),null,'markup in a model label is never rendered');assert.equal(await xss.evaluate(()=>window.pwned),undefined);
  assert.equal(await xss.$eval('[data-trade="main"]',n=>n.textContent.match(/You can rewrite these \d more times?/)?.[0]),'You can rewrite these 2 more times','the attempts left after a reload');
  await xss.close();ok();
  // Migration unapplied: fixed questions only, no button. An individual: no block and no view call.
  Object.assign(T,{mode:'absent',rows:[],saved:{c1:'owner',c1b:'other'}});
  const abs=await open(width,null,{c1:'owner',c1b:'other'});await abs.waitForSelector('[data-trade="main"]');
  assert.equal(await abs.$('[data-trade="main"] [data-fk="go"]'),null,'no button while the trade table is absent');
  assert.ok(await abs.$('[data-field="trade.main.licences"]'),'the fixed questions still show');await abs.close();ok();
  const ind=await open(width,null,{c1:'individual'});await ind.waitForTimeout(700);
  assert.equal(await ind.$('[data-trade]'),null,'no trade block for an individual');assert.deepEqual(await ind.evaluate(()=>window.tradeCalls),[],'no view call for an individual');await ind.close();ok();
 }
 // The guided flow (her ask 19 Dec 2026: "this scroll is so long … an elevated experience wortth $1500"): one part,
 // and in part 1 one chapter, per screen; Continue and Back walk it; Submit takes the buyer to the first missing answer.
 for(const width of [320,390,1280]){
  const page=await open(width,{c1:'owner'},null,{off:true});
  const shown=()=>page.evaluate(()=>({secs:[...document.querySelectorAll('[data-sec]')].filter(n=>n.offsetParent).map(n=>n.dataset.sec),
   chs:[...document.querySelectorAll('[data-ch]')].filter(n=>n.offsetParent).map(n=>n.dataset.ch),cur:document.querySelector('[aria-current="step"]')?.getAttribute('aria-label')}));
  let s=await shown();
  assert.deepEqual([s.secs,s.chs],[['about'],['you']],`${width}px: the first screen is part 1, first chapter only`);
  assert.match(s.cur,/^Part 1 of 6: About you/,'the rail marks part 1 as current');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${width}px: no sideways scroll`);
  assert.ok(await page.$('.iv2-welcome :text("Before you start:")'),'the data warning is on the first screen');
  const chs=await page.$$eval('[data-sec="about"] [data-ch]',ns=>ns.map(n=>n.dataset.ch));assert.ok(chs.length>=5,`part 1 is split into chapters (${chs})`);
  // Her ask (20 Dec 2026): part 4 (Money and tools) is split into short screens too.
  assert.deepEqual(await page.$$eval('[data-sec="money"] > [data-ch]',ns=>ns.map(n=>n.dataset.ch)),['paid','running'],'part 4 is split: getting paid, then running costs');
  // a change, then Continue: saved without waiting for the timer
  await page.fill('[data-field="c2"] input','Test Co');const before=await page.evaluate(()=>window.saved.length);
  for(let i=1;i<chs.length;i++){await page.click('[data-fk="next"]');s=await shown();assert.deepEqual([s.secs,s.chs],[['about'],[chs[i]]],`Continue opens chapter ${chs[i]}`);
   assert.equal(await page.evaluate(()=>document.activeElement.className),'iv2-chapter-title','focus moves to the new chapter heading');}
  assert.ok(await page.evaluate(n=>window.saved.length>n,before),'Continue saves the change');
  await page.click('[data-fk="next"]');s=await shown();assert.deepEqual(s.secs,['pack'],'after the last chapter comes part 2');assert.match(s.cur,/^Part 2 of 6/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<9000),`${width}px: a part is a screen or two, not one long scroll`);
  await page.click('[data-fk="back"]');s=await shown();assert.deepEqual([s.secs,s.chs],[['about'],[chs.at(-1)]],'Back returns to the last chapter of part 1');
  await page.click('[data-fk="step:review"]');s=await shown();assert.deepEqual(s.secs,['review'],'the rail jumps to any part');
  await page.click('text=Submit for my Blueprint');await page.waitForTimeout(200);
  const f=await page.evaluate(()=>{const a=document.activeElement,b=a.closest('[data-field]');return {sec:a.closest('[data-sec]')?.dataset.sec,visible:!!a.offsetParent,field:b?.dataset.field};});
  assert.ok(f.visible&&f.sec&&f.sec!=='review',`a refused submit opens the part holding the first missing answer and focuses it (${JSON.stringify(f)})`);
  await page.click('[data-fk="allparts"]');s=await shown();assert.equal(s.secs.length,6,'"Show every part on one page" shows all six parts');
  assert.deepEqual(page.errors,[],'no script error while walking the flow');await page.close();ok();
 }
 // Number boxes take numbers only: a typed comma or dollar sign is dropped, anything else says so under the box.
 for(const width of [320,390]){const page=await open(width,{c1:'owner',c10:[{tool:'Slack'}]});const sel='[data-field="c14_exact"] input';await page.evaluate(s=>document.querySelector(s).closest('details')?.setAttribute('open',''),sel);
  assert.ok(await page.$eval(sel,n=>{const c=document.createElement('canvas').getContext('2d'),s=getComputedStyle(n);c.font=s.font;return c.measureText(n.placeholder).width<=n.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight);}),`${width}px: the hint fits its box`);
  await page.click(sel);await page.keyboard.type('$5,000,000');assert.equal(await page.inputValue(sel),'5000000','typed commas are dropped');assert.equal(await page.$eval(sel,n=>n.getAttribute('aria-invalid')),null);
  await page.fill(sel,'10-15');const e=await page.$eval(sel,n=>({bad:n.getAttribute('aria-invalid'),says:document.getElementById((n.getAttribute('aria-describedby')||'').split(' ').at(-1))?.textContent}));assert.deepEqual(e,{bad:'true',says:'Numbers only, please.'});
  const cell='[data-field="c10"] input[inputmode="decimal"]';assert.ok(await page.$(cell),'a number box in a table is on the page');{await page.fill(cell,'1,200');assert.equal(await page.inputValue(cell),'1200');await page.fill(cell,'10-15');assert.equal(await page.$eval(cell,n=>document.getElementById((n.getAttribute('aria-describedby')||'').split(' ').at(-1))?.textContent),'Numbers only, please.','a table cell says it too');await page.fill(cell,'12');}
  await page.click('[data-field="c14"] [role=radio]');assert.equal(await page.$eval(sel,n=>n.value==='10-15'?n.getAttribute('aria-invalid'):'moved'),'true','the note survives a redraw');
  await page.fill(sel,'100000001');assert.match(await page.textContent('[data-field="c14_exact"]'),/The most this can take is 100,000,000/);
  await page.fill(sel,'2500');assert.equal(await page.$eval(sel,n=>n.getAttribute('aria-invalid')),null,'the mark clears once fixed');assert.doesNotMatch(await page.textContent('[data-field="c14_exact"]'),/Numbers only, please/);
  assert.deepEqual(page.errors,[]);await page.close();ok();}
 console.log(`intake a11y (Chromium, 320 and 390 px): ${checks} checks: trade block (placement, no call before the tap, collapsed questions, polite line, text-only model words, chips, switch, ids-only save), children's details unanswered, focus kept on chip and radio presses, named groups, required announced, refused submit focuses the first missing answer, card add/remove focus, guided flow (one part per screen, chapters, Continue saves, Back, rail, submit opens the missing part, one-page view)`);
}finally{await browser.close();server.close();}
