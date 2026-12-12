// The v2 intake page (assets/intake-v2.js holds the spec and the rules; this file only draws it and saves it).
// One long page in five parts: about you, your situation (the buyer type's own pack), your workflows (the same card
// for every workflow, no cap), anything else, and review. Saves as you go (autosave after 2.5 s, on tab hide and on
// leave), resumes from the last save, and loads a saved v1 intake into the new form.
import {buyerGuides,buyers} from './assessment-questions.js';
import {NOTE_HINT,BRIEFING_STARTER,CALENDAR_STARTER,CORE,PACKS,PACK_NOTES,FINAL_NOTES,WF_FIELDS,BUYER_TYPES,STARTERS,NOT_SURE,FULL_PLANS,NOTE_REMINDER,SUBMIT_ACK,ADVICE_LINE,FIRST_SCREEN_TIME,FIRST_SCREEN_WARNING,NDA_LINE,PATIENT_LINE,HEALTH_CONSENT,WF_DETAIL_HINT,TYPE_SCOPE,
 AI_PLANNING_LINE,CHAMPION_VENDOR_LINE,OTHER_ADULTS_LINE,EMPLOYER_AI_LINE,INDUSTRY_FIELDS,DATA_CHOICES,MEASURE,
 typeOf,visibleFor,shown,requiredFor,retickRecipients,industriesOf,industryTools,fieldLabel,optionsFor,wfFieldsFor,missingIntakeV2,rankWorkflows,totals,notSureList,topFiveNotSureShare,detailScore,needsHealthConsent,showsPatientLine,showsNdaLine,fromLegacy,newWorkflowId,intakeVersion,workflowHours,isTeamType} from './intake-v2.js';
const el=(t,v,c)=>{const n=document.createElement(t);if(v!==undefined&&v!==null)n.textContent=v;if(c)n.className=c;return n;};
const TEXT_KINDS=new Set(['line','text']);
const PROVIDER_LABEL={icloud:'iCloud',gmail:'Gmail',outlook_com:'Outlook.com',other:'Other',must_keep:'Must keep',open_to_change:'Open to change'};

/** Loads stored answers into the v2 shape: a v2 intake as saved, a v1 intake mapped (and flagged), else empty. */
export function initialIntake(answers={}){
 if(intakeVersion(answers)===2)return {v:structuredClone(answers.v2),fromV1:false};
 const hasV1=Object.entries(answers||{}).some(([k,x])=>k!=='tracks'&&typeof x==='string'&&x.trim());
 return {v:hasV1?fromLegacy(answers):{},fromV1:hasV1};
}
/** Fills each pre-ticked field the buyer has not answered yet (never overwrites an answer). */
export function applyPrefill(v){const t=typeOf(v);for(const f of [...CORE,...(PACKS[t]||[])])if(f.prefill&&v[f.id]===undefined&&visibleFor(f,t))v[f.id]=f.prefill(t);return v;}

export function renderIntakeV2(root,{answers,revision:rev0,isCurrent,request,onSubmitted,coachFactory}){
 let {v,fromV1}=initialIntake(answers);if(v.c1)applyPrefill(v);
 let revision=rev0,saved=JSON.stringify(v),timer=null,inFlight=false,again=false;
 const wrap=el('div',null,'iv2');
 const badge=el('span','All changes saved','autosave-badge is-saved');badge.setAttribute('role','status');badge.setAttribute('aria-live','polite');
 const status=el('p',null,'intake-status');status.setAttribute('role','status');
 const isDirty=()=>JSON.stringify(v)!==saved;
 const setBadge=(s,t)=>{badge.className='autosave-badge is-'+s;badge.textContent=t;};
 function changed(structural){
  retickRecipients(v);
  if(structural)draw();else refreshLive();
  if(!isDirty()){clearTimeout(timer);if(!inFlight)setBadge('saved','All changes saved');return;}
  if(!inFlight)setBadge('dirty','Unsaved changes');
  clearTimeout(timer);timer=setTimeout(()=>{timer=null;if(isDirty()&&isCurrent())write(false,{autosave:true});},2500);
 }
 const onUnload=e=>{if(isDirty()){e.preventDefault();e.returnValue='';}};
 const onHide=()=>{if(document.visibilityState==='hidden'&&isDirty()&&isCurrent()){clearTimeout(timer);void write(false,{autosave:true,keepalive:true});}};
 window.addEventListener('beforeunload',onUnload);document.addEventListener('visibilitychange',onHide);

 // ---- field widgets ----
 function why(f,box){if(f.why)box.append(el('p',f.why,'iv2-why'));}
 function notSureToggle(get,set,box){const l=el('label',' Not sure','iv2-notsure'),c=el('input');c.type='checkbox';c.checked=get()===NOT_SURE;c.addEventListener('change',()=>{set(c.checked?NOT_SURE:undefined);changed(true);});l.prepend(c);box.append(l);}
 function chips(f,t,get,set,{multi=false,max=0,hints=null}={}){
  const box=el('div',null,'iv2-chips');box.setAttribute('role','group');
  const opts=[...optionsFor(f,t,v),{id:NOT_SURE,label:'Not sure'}];const locked=new Set(f.locked||[]);
  for(const x of opts){
   const b=el('button',null,'iv2-chip');b.type='button';b.append(el('span',x.label));
   if(hints&&hints[x.id])b.append(el('small',hints[x.id]));
   const cur=get();const on=multi?(x.id===NOT_SURE?cur===NOT_SURE:Array.isArray(cur)&&cur.includes(x.id)):cur===x.id;
   b.setAttribute('aria-pressed',String(!!on||locked.has(x.id)));
   if(locked.has(x.id)){b.disabled=true;box.append(b);continue;}
   b.addEventListener('click',()=>{
    let cur=get();
    if(!multi)set(cur===x.id?undefined:x.id);
    else if(x.id===NOT_SURE)set(cur===NOT_SURE?[]:NOT_SURE);
    else{const s=new Set(Array.isArray(cur)?cur:[]);if(s.has(x.id))s.delete(x.id);else{if(max&&s.size>=max){status.textContent=`Pick up to ${max}.`;return;}s.add(x.id);}set([...s]);}
    changed(true);
   });
   box.append(b);
  }
  return box;
 }
 function input(f,get,set,{list}={}){
  const n=f.kind==='text'?el('textarea'):el('input');
  if(f.kind==='text')n.rows=f.note?4:3;else n.type=f.kind==='number'?'text':f.kind==='date'?'date':'text';
  if(f.kind==='number')n.inputMode='decimal';
  if(f.max)n.maxLength=f.max;
  const cur=get();n.value=cur===NOT_SURE||cur===undefined?'':String(cur);n.disabled=cur===NOT_SURE;
  if(list){const id='iv2l-'+Math.random().toString(36).slice(2,8),dl=el('datalist');dl.id=id;for(const s of list)dl.append(Object.assign(el('option'),{value:s}));n.setAttribute('list',id);n._dl=dl;}
  n.addEventListener('input',()=>{set(n.value===''?undefined:n.value);changed(false);});
  return n;
 }
 function rowsWidget(f,get,set){
  const box=el('div',null,'iv2-rows'),rows=Array.isArray(get())?get():[];
  rows.forEach((r,i)=>{const line=el('div',null,'iv2-row');
   for(const [c,label,kind,lim] of f.cols){
    if(kind==='pick'){const s=el('select');s.setAttribute('aria-label',label);s.append(Object.assign(el('option',label),{value:''}));for(const o of [...lim,NOT_SURE]){const id=typeof o==='string'?o:o.id,txt=o===NOT_SURE?'Not sure':typeof o==='string'?(PROVIDER_LABEL[o]||o[0].toUpperCase()+o.slice(1).replace(/_/g,' ')):o.label;s.append(Object.assign(el('option',txt),{value:id}));}s.value=r[c]||'';s.addEventListener('change',()=>{r[c]=s.value||undefined;if(!s.value)delete r[c];set(rows);changed(false);});line.append(s);}
    else{const n=el('input');n.placeholder=label;if(f.id==='c10'&&c===f.cols[0][0]){const tl=industryTools(v);if(tl.length){const id='iv2t-'+Math.random().toString(36).slice(2,8),dl=el('datalist');dl.id=id;for(const x of tl)dl.append(Object.assign(el('option'),{value:x}));n.setAttribute('list',id);line.append(dl);}}n.setAttribute('aria-label',label);n.maxLength=lim;if(kind==='number')n.inputMode='decimal';n.value=r[c]||'';n.addEventListener('input',()=>{if(n.value)r[c]=n.value;else delete r[c];set(rows);changed(false);});line.append(n);}
   }
   const x=el('button','Remove','quiet iv2-x');x.type='button';x.addEventListener('click',()=>{rows.splice(i,1);set(rows.length?rows:undefined);changed(true);});line.append(x);box.append(line);});
  const add=el('button','+ Add a row','quiet');add.type='button';add.addEventListener('click',()=>{rows.push({});set(rows);changed(true);});box.append(add);
  return box;
 }
 // The three-choice data rule: one row per kind of information, three chips each (never / approved tools only / fine).
 function triWidget(f,t,get,set){
  const box=el('div',null,'iv2-tri');
  for(const c of optionsFor(f,t,v)){
   const row=el('div',null,'iv2-tri-row');row.append(el('span',c.label,'iv2-tri-label'));
   const g=el('div',null,'iv2-chips');g.setAttribute('role','group');g.setAttribute('aria-label',c.label);
   for(const ch of DATA_CHOICES){const b=el('button',ch.label,'iv2-chip');b.type='button';const cur=get();b.setAttribute('aria-pressed',String(!!cur&&cur!==NOT_SURE&&cur[c.id]===ch.id));
    b.addEventListener('click',()=>{const cur=get();const m=cur&&cur!==NOT_SURE?{...cur}:{};if(m[c.id]===ch.id)delete m[c.id];else m[c.id]=ch.id;set(Object.keys(m).length?m:undefined);changed(true);});g.append(b);}
   row.append(g);box.append(row);
  }
  return box;
 }
 function orderWidget(get,set){
  const nicks=(Array.isArray(v.mv1)?v.mv1:[]).map(r=>r.nick).filter(Boolean);
  let cur=Array.isArray(get())?get().filter(n=>nicks.includes(n)):[];for(const n of nicks)if(!cur.includes(n))cur.push(n);
  if(JSON.stringify(cur)!==JSON.stringify(get())&&get()!==NOT_SURE&&cur.length)set(cur);
  const box=el('ol',null,'iv2-order');
  if(!nicks.length)box.append(el('li','Add your ventures above first.','muted'));
  cur.forEach((n,i)=>{const li=el('li');li.append(el('span',n));for(const [lab,d] of [['↑ Up',-1],['↓ Down',1]]){const b=el('button',lab,'quiet');b.type='button';b.disabled=i+d<0||i+d>=cur.length;b.setAttribute('aria-label',`Move ${n} ${d<0?'up':'down'}`);b.addEventListener('click',()=>{const c=[...cur];[c[i],c[i+d]]=[c[i+d],c[i]];set(c);changed(true);});li.append(b);}box.append(li);});
  return box;
 }
 function fieldBox(f,t,get,set,opts={}){
  const box=el('div',null,'intake-q iv2-q');box.dataset.field=opts.ref||f.id;
  const head=el('div',null,'intake-q-head');const lab=el('label',fieldLabel(f,t,v)+(opts.required?'':' (optional)'));head.append(lab);
  if(coach&&TEXT_KINDS.has(f.kind)&&!opts.ref){const ask=el('button','Ask Alex to help with this question','ask-alex-btn');ask.type='button';ask.addEventListener('click',()=>coach.focusQuestion(f.id,fieldLabel(f,t)));head.append(ask);}
  box.append(head);
  if(f.kind==='pick')box.append(chips(f,t,get,set,{hints:f.id==='c1'?Object.fromEntries(BUYER_TYPES.map(b=>[b.id,b.hint])):f.hints||null}));
  else if(f.kind==='multi')box.append(chips(f,t,get,set,{multi:true,max:f.max||0}));
  else if(f.kind==='rows'){box.append(rowsWidget(f,get,set));if(opts.required)notSureToggle(get,set,box);if(f.id==='extra_asks'&&Array.isArray(get())&&get().some(r=>r.item)){const mk=el('button','Turn these into workflow cards','quiet');mk.type='button';mk.addEventListener('click',()=>{for(const r of get())if(r.item)addCard(r.item);delete v.extra_asks;changed(true);});box.append(mk);}}
  else if(f.kind==='order')box.append(orderWidget(get,set));
  else if(f.kind==='tri')box.append(triWidget(f,t,get,set));
  else if(f.kind==='bool'){const l=el('label',' Yes','intake-consent'),c=el('input');c.type='checkbox';c.checked=get()===true;c.addEventListener('change',()=>{set(c.checked?true:undefined);changed(false);});l.prepend(c);box.append(l);}
  else if(f.kind==='tags'){const n=el('input');n.placeholder='Separate with commas';const cur=get();n.value=Array.isArray(cur)?cur.join(', '):'';n.disabled=cur===NOT_SURE;n.addEventListener('input',()=>{const a=n.value.split(',').map(s=>s.trim()).filter(Boolean).map(s=>s.slice(0,80));set(a.length?a:undefined);changed(false);});box.append(n);if(opts.required)notSureToggle(get,set,box);}
  else{const n=input(f,get,set,opts);lab.htmlFor=n.id='iv2-'+(opts.ref||f.id).replace(/\W/g,'-');box.append(n);if(n._dl)box.append(n._dl);if(opts.required&&f.kind!=='text')notSureToggle(get,set,box);}
  if(TEXT_KINDS.has(f.kind))box.append(el('p',NOTE_HINT,'iv2-why'),el('p',NOTE_REMINDER,'iv2-reminder'));
  if(!opts.compact)why(f,box);
  return box;
 }
 const top=f=>fieldBox(f,typeOf(v),()=>v[f.id],x=>{if(x===undefined)delete v[f.id];else v[f.id]=x;if(f.id==='c1'){applyPrefill(v);}if(f.id==='c1b'&&v.c1b_sub!==undefined)delete v.c1b_sub;},{required:requiredFor(f,v)});

 // ---- sections ----
 const sAbout=el('section',null,'iv2-section'),sPack=el('section',null,'iv2-section'),sWf=el('section',null,'iv2-section'),sEnd=el('section',null,'iv2-section'),sReview=el('section',null,'iv2-section iv2-review');
 const hoursLive=el('p',null,'iv2-hours');hoursLive.setAttribute('aria-live','polite');
 function drawAbout(){
  const t=typeOf(v);sAbout.replaceChildren(el('h3','1. About you'));
  for(const f of CORE){if(!visibleFor(f,t)||!shown(f,v))continue;if(!v.c1&&f.id!=='c1')continue;sAbout.append(top(f));if(f.id==='i6_ai')sAbout.append(el('p',EMPLOYER_AI_LINE,'intake-reminder intake-reminder-privacy'));if(f.id==='i5'&&Array.isArray(v.i5)&&v.i5.length>1)sAbout.append(el('p',OTHER_ADULTS_LINE,'intake-reminder intake-reminder-privacy'));if(f.id==='c1'&&v.c1&&buyerGuides[t]){const roleGuide=el('div',null,'intake-reminder intake-reminder-tip');roleGuide.id='role-guide-preview';roleGuide.append(el('strong','What your $1,500 Blueprint tailors for '+(buyers[t]||'your role')+': '),document.createTextNode(buyerGuides[t].tailored+' '+buyerGuides[t].compares_to));sAbout.append(roleGuide);}}
  if(!v.c1)sAbout.append(el('p','Pick the tile that fits best; the rest of the questions follow from it. You can change it later without losing answers.','muted'));
 }
 function drawPack(){
  const t=typeOf(v);sPack.replaceChildren(el('h3','2. Your situation'));sPack.hidden=!v.c1;if(!v.c1)return;
  if(t==='champion')sPack.append(el('p',CHAMPION_VENDOR_LINE,'intake-reminder intake-reminder-privacy'));
  if(showsNdaLine(t))sPack.append(el('p',NDA_LINE,'intake-reminder intake-reminder-privacy'));
  if(showsPatientLine(v))sPack.append(el('p',PATIENT_LINE,'intake-reminder intake-reminder-privacy'));
  for(const f of PACKS[t]||[])sPack.append(top(f));
  if(t==='individual'&&typeof v.i3==='string'&&v.i3.trim())sPack.append(el('p',OTHER_ADULTS_LINE,'intake-reminder intake-reminder-privacy'));
  const ind=INDUSTRY_FIELDS.filter(f=>visibleFor(f,t)&&shown(f,v));
  if(ind.length){sPack.append(el('h4','Your industry'));for(const f of ind)sPack.append(top(f));}
  if(needsHealthConsent(v)){const l=el('label',' '+HEALTH_CONSENT,'intake-consent'),c=el('input');c.type='checkbox';c.checked=v.health_consent===true;c.addEventListener('change',()=>{if(c.checked)v.health_consent=true;else delete v.health_consent;changed(false);});l.prepend(c);sPack.append(l);}
  sPack.append(top(PACK_NOTES));
 }
 function toolList(){const s=new Set();for(const id of [].concat(v.c8||[]))if(id!==NOT_SURE)s.add(optionsFor(CORE.find(f=>f.id==='c8'),'').find(o=>o.id===id)?.label);const suite={google:'Google Workspace',microsoft:'Microsoft 365',apple:'Apple'}[v.c9];if(suite)s.add(suite);for(const r of Array.isArray(v.c10)?v.c10:[])if(r.tool)s.add(r.tool);for(const x of industryTools(v))s.add(x);s.delete(undefined);return [...s];}
 function roleList(){const t=typeOf(v),ids=t==='owner'?v.o2:t==='functional'?v.f1_roles:null,f=t==='owner'?PACKS.owner.find(x=>x.id==='o2'):t==='functional'?PACKS.functional.find(x=>x.id==='f1_roles'):null;return Array.isArray(ids)&&f?ids.map(i=>optionsFor(f,t).find(o=>o.id===i)?.label).filter(Boolean):[];}
 function card(w,i){
  const t=typeOf(v),box=el('article',null,'iv2-card');box.dataset.wf=w.id;
  const head=el('div',null,'iv2-card-head');head.append(el('h4',`Workflow ${i+1}${w.name?': '+w.name:''}`));
  head.append(el('span',hoursText(w),'iv2-card-hours'));
  const dup=el('button','Duplicate','quiet');dup.type='button';dup.addEventListener('click',()=>{const c={...structuredClone(w),id:newWorkflowId(),name:(w.name||'')+' (copy)'};v.wf.splice(i+1,0,c);changed(true);});
  const rm=el('button','Remove','quiet');rm.type='button';rm.addEventListener('click',()=>{if(!confirm(`Remove “${w.name||'this workflow'}”?`))return;v.wf.splice(i,1);if(v.star===w.id)delete v.star;if(Array.isArray(v.order)){v.order=v.order.filter(x=>x!==w.id);if(!v.order.length)delete v.order;}changed(true);});
  head.append(dup,rm);box.append(head);
  const fields=wfFieldsFor(t,w),req=fields.filter(f=>typeof f.req==='function'?f.req(t,w):f.req),opt=fields.filter(f=>!req.includes(f));
  const reqBox=el('div',null,'iv2-card-req');
  for(const f of fields.filter(f=>req.includes(f)||f.id==='freq_n')){
   const opts={ref:`wf.${w.id}.${f.id}`,required:req.includes(f),compact:true};
   if(f.id==='tool')opts.list=toolList();if(f.id==='who')opts.list=roleList();if(f.id==='venture')opts.list=[...(Array.isArray(v.mv1)?v.mv1:[]).map(r=>r.nick).filter(Boolean),'Shared across ventures'];
   reqBox.append(fieldBox(f,t,()=>w[f.id],x=>{if(x===undefined)delete w[f.id];else w[f.id]=x;if(f.id==='lane')lastLane=x;},opts));
  }
  box.append(reqBox);
  const d=detailScore(v,w),meter=el('p',`${d.filled} of ${d.of} details added. ${WF_DETAIL_HINT}`,'iv2-detail');
  const optBox=el('div',null,'iv2-card-opt');optBox.append(el('h5','More detail (optional)'),meter);
  for(const f of opt)if(f.id!=='freq_n')optBox.append(fieldBox(f,t,()=>w[f.id],x=>{if(x===undefined)delete w[f.id];else w[f.id]=x;},{ref:`wf.${w.id}.${f.id}`,required:false,compact:true}));
  box.append(optBox);return box;
 }
 let lastLane;
 function hoursText(w){const x=workflowHours(v,w);return x.measure?`hours: ${MEASURE}`:`about ${x.hours} h/week`;}
 function addCard(name){v.wf=Array.isArray(v.wf)?v.wf:[];const w={id:newWorkflowId()};if(name)w.name=name.slice(0,120);if(name===BRIEFING_STARTER)w.pattern='briefing';if(name===CALENDAR_STARTER)w.pattern='calendar';if(typeOf(v)==='combined'&&lastLane)w.lane=lastLane;v.wf.push(w);}
 function drawWf(){
  const t=typeOf(v);sWf.replaceChildren(el('h3','3. Your workflows'));sWf.hidden=!v.c1;if(!v.c1)return;
  sWf.append(el('p',`List every recurring piece of work you'd like help with: three or more gives the strongest plan, and there is no limit. The top ${FULL_PLANS} get full plans; the rest are ranked. Count how often in total across everyone, not per person.`,'muted'));
  const lib=el('div',null,'iv2-chips iv2-starters');lib.append(el('span','Quick add: ','muted'));
  for(const s of STARTERS[t]||STARTERS.unknown){const b=el('button','+ '+s,'iv2-chip');b.type='button';b.addEventListener('click',()=>{addCard(s);changed(true);});lib.append(b);}
  sWf.append(lib);
  const paste=el('details',null,'iv2-paste');paste.append(el('summary','Paste a list (one per line)'));const ta=el('textarea');ta.rows=4;const go=el('button','Add these','quiet');go.type='button';go.addEventListener('click',()=>{const lines=ta.value.split(/\n+/).map(s=>s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/,'').trim()).filter(Boolean);for(const l of lines)addCard(l);ta.value='';changed(true);});paste.append(ta,el('p',NOTE_REMINDER,'iv2-reminder'),go);sWf.append(paste);
  (v.wf||[]).forEach((w,i)=>sWf.append(card(w,i)));
  const add=el('button','+ Add a workflow');add.type='button';add.addEventListener('click',()=>{addCard();changed(true);});sWf.append(add,hoursLive);
 }
 function drawEnd(){sEnd.replaceChildren(el('h3','4. Anything else'));sEnd.hidden=!v.c1;if(v.c1)sEnd.append(top(FINAL_NOTES));}
 const ack=el('input');ack.type='checkbox';const consent=el('input');consent.type='checkbox';
 ack.addEventListener('change',()=>{if(ack.checked)v.ack=true;else delete v.ack;changed(false);});
 const save=el('button','Save and finish later','quiet'),submit=el('button','Submit for my Blueprint');save.type=submit.type='button';
 function drawReview(){
  sReview.replaceChildren(el('h3','5. Review and submit'));sReview.hidden=!v.c1;if(!v.c1)return;
  const ranked=rankWorkflows(v);
  if(ranked.length){
   const ol=el('ol',null,'iv2-ranked');
   ranked.forEach((r,i)=>{const li=el('li');li.append(el('span',`${r.name||'Unnamed workflow'} · ${r.measure?'hours: '+MEASURE:r.hours+' h/week'}`),el('span',r.plan==='full'?'Full plan':'Ranked','iv2-badge is-'+r.plan));
    const star=el('button',r.starred?'★ Most want gone':'☆ Star','quiet');star.type='button';star.setAttribute('aria-pressed',String(r.starred));star.addEventListener('click',()=>{if(v.star===r.id)delete v.star;else v.star=r.id;changed(true);});li.append(star);
    for(const [lab,d] of [['↑',-1],['↓',1]]){const b=el('button',lab,'quiet');b.type='button';b.setAttribute('aria-label',`Move ${r.name||'workflow'} ${d<0?'up':'down'}`);b.disabled=i+d<0||i+d>=ranked.length;b.addEventListener('click',()=>{const ids=ranked.map(x=>x.id);[ids[i],ids[i+d]]=[ids[i+d],ids[i]];v.order=ids;changed(true);});li.append(b);}
    ol.append(li);});
   sReview.append(ol);
   if(Array.isArray(v.order)){const reset=el('button','Go back to ranking by hours','quiet');reset.type='button';reset.addEventListener('click',()=>{delete v.order;changed(true);});sReview.append(reset);}
  }
  const tot=totals(v);
  sReview.append(el('p',`About ${tot.hours_week} hours a week across your workflows.${tot.to_measure?` ${tot.to_measure} workflow${tot.to_measure===1?'':'s'} count 0 hours until you measure them in week 1.`:''}`+(tot.rate?` Valued at about $${tot.value_week_usd.toLocaleString('en-US')} a week${tot.annualised?` ($${tot.value_year_usd.toLocaleString('en-US')} a year)`:''} using ${tot.rate.source==='given'?'your hourly band':'the '+tot.rate.label}.`:' Shown as your time back, never dollars.'),'iv2-totals'));
  const ns=notSureList(v);
  if(ns.length){const d=el('details');d.append(el('summary',`${ns.length} “Not sure” answer${ns.length===1?'':'s'}: we plan around them and never guess hours up; fix any you can`));const ul=el('ul');for(const ref of ns){const li=el('li'),a=el('a',ref);a.href='#';a.addEventListener('click',e=>{e.preventDefault();wrap.querySelector(`[data-field="${CSS.escape(ref)}"]`)?.scrollIntoView({behavior:'smooth',block:'center'});});li.append(a);ul.append(li);}d.append(ul);sReview.append(d);}
  if(topFiveNotSureShare(v)>0.4)sReview.append(el('p','Your top five workflows are mostly “Not sure”. Rough guesses for how often and how long make the plan much sharper.','intake-reminder intake-reminder-tip'));
  const missing=missingIntakeV2(v);
  if(missing.length){const d=el('div',null,'iv2-missing');d.append(el('strong',`${missing.length} required answer${missing.length===1?'':'s'} left`));const ul=el('ul');for(const [ref,label] of missing.slice(0,12)){const li=el('li'),a=el('a',label);a.href='#';a.addEventListener('click',e=>{e.preventDefault();wrap.querySelector(`[data-field="${CSS.escape(ref)}"]`)?.scrollIntoView({behavior:'smooth',block:'center'});});li.append(a);ul.append(li);}d.append(ul);sReview.append(d);}
  sReview.append(el('p',ADVICE_LINE,'muted'));
  ack.checked=v.ack===true;const al=el('label',' '+SUBMIT_ACK,'intake-consent');al.prepend(ack);
  const cl=el('label',' I consent to AI processing of these answers for this assessment.','intake-consent');cl.prepend(consent);
  const bar=el('div',null,'intake-action-bar');bar.append(save,submit);
  sReview.append(al,cl,bar,status);
 }
 function refreshLive(){
  refreshLiveText();
  for(const w of v.wf||[]){const c=wrap.querySelector(`[data-wf="${CSS.escape(w.id)}"]`);if(!c)continue;c.querySelector('.iv2-card-hours').textContent=hoursText(w);const d=detailScore(v,w);c.querySelector('.iv2-detail').textContent=`${d.filled} of ${d.of} details added. ${WF_DETAIL_HINT}`;}
  drawReviewSoon();
 }
 let reviewTimer=null;function drawReviewSoon(){clearTimeout(reviewTimer);reviewTimer=setTimeout(()=>{if(isCurrent()&&!sReview.contains(document.activeElement))drawReview();},400);}
 function draw(){drawAbout();drawPack();drawWf();drawEnd();drawReview();refreshLiveText();coach?.refreshQuestions();}
 function refreshLiveText(){const tot=totals(v);hoursLive.textContent=(v.wf||[]).length?`${v.wf.length} workflow${v.wf.length===1?'':'s'} · about ${tot.hours_week} hours a week so far`:'';}

 async function write(final,{autosave=false,keepalive=false}={}){
  if(inFlight){if(!final)again=true;return false;}
  if(final){
   const missing=missingIntakeV2(v);
   if(missing.length){status.textContent='Please complete: '+missing.slice(0,6).map(([,q])=>q).join(' • ')+(missing.length>6?` and ${missing.length-6} more`:'');wrap.querySelector(`[data-field="${CSS.escape(missing[0][0])}"]`)?.scrollIntoView({behavior:'smooth',block:'center'});return false;}
   if(v.ack!==true){status.textContent='Tick the confirmation before submitting.';ack.focus();return false;}
   if(!consent.checked){status.textContent='Consent to AI processing before submitting.';consent.focus();return false;}
  }
  clearTimeout(timer);timer=null;const snap=JSON.stringify(v);inFlight=true;setBadge('saving','Saving…');if(!autosave)save.disabled=submit.disabled=true;
  try{
   const d=await request({revision,answers:{intake_version:2,v2:JSON.parse(snap)},submit:final,ai_consent:consent.checked},{keepalive});
   if(!isCurrent())return true;revision=d.revision;saved=snap;setBadge(isDirty()?'dirty':'saved',isDirty()?'Unsaved changes':'All changes saved');
   if(!autosave)status.textContent=final?'Submitted. SPRY will review your intake.':'Saved. Come back anytime to finish.';
   if(final){cleanup();await onSubmitted();}
   return true;
  }catch(e){if(isCurrent()){setBadge('error','Autosave paused — click Save');if(!autosave)status.textContent=e.message;}return false;}
  finally{inFlight=false;if(!autosave)save.disabled=submit.disabled=false;if(again&&isDirty()&&isCurrent()){again=false;changed(false);}}
 }
 save.addEventListener('click',()=>write(false));submit.addEventListener('click',()=>write(true));
 function cleanup(){clearTimeout(timer);clearTimeout(reviewTimer);window.removeEventListener('beforeunload',onUnload);document.removeEventListener('visibilitychange',onHide);}

 const layout=el('div',null,'intake-layout');
 const coach=coachFactory?coachFactory({
  onToggleCollapse:c=>layout.classList.toggle('is-coach-collapsed',c),
  getScopeContext:()=>({automation_scope:TYPE_SCOPE[typeOf(v)]||'',buyer_family:typeOf(v),tracks:[]}),
  getQuestionList:()=>[...CORE,...(PACKS[typeOf(v)]||[]),PACK_NOTES,FINAL_NOTES].filter(f=>TEXT_KINDS.has(f.kind)&&visibleFor(f,typeOf(v))).map(f=>[f.id,fieldLabel(f,typeOf(v))]),
  getAnswer:k=>typeof v[k]==='string'?v[k]:'',
  getUnansweredKeys:()=>missingIntakeV2(v).map(([k])=>k).filter(k=>!k.startsWith('wf')),
  onInsertDraft:(k,draft)=>{const f=[...CORE,...Object.values(PACKS).flat(),PACK_NOTES,FINAL_NOTES].find(x=>x.id===k);if(!f||!TEXT_KINDS.has(f.kind))return;v[k]=String(draft).slice(0,f.max||2000);changed(true);wrap.querySelector(`[data-field="${CSS.escape(k)}"] textarea, [data-field="${CSS.escape(k)}"] input`)?.focus();}
 }):null;

 const intro=el('div',null,'intake-reminders');
 const tip=el('div',null,'intake-reminder intake-reminder-tip');tip.append(el('strong','How this works: '),document.createTextNode(FIRST_SCREEN_TIME));
 const warn=el('div',null,'intake-reminder intake-reminder-privacy');warn.append(el('strong','Before you start: '),document.createTextNode(FIRST_SCREEN_WARNING));
 const advice=el('div',null,'intake-reminder intake-reminder-privacy');advice.append(el('strong','Please note: '),document.createTextNode(AI_PLANNING_LINE));
 intro.append(tip,warn,advice);
 const head=el('div',null,'intake-progress iv2-head');head.append(badge);
 if(coach){const t=el('button','Open Alex (Intake Coach)','quiet intake-coach-open-btn');t.type='button';t.addEventListener('click',()=>coach.toggle());head.append(t);}
 if(fromV1)wrap.append(el('p','We moved your earlier answers into this new form. Your workflows are listed as cards and your other answers are in “Anything else”; please check each part.','intake-reminder intake-reminder-tip'));
 const form=el('form',null,'intake-form');form.addEventListener('submit',e=>e.preventDefault());form.append(sAbout,sPack,sWf,sEnd,sReview);
 if(!coach)layout.classList.add('is-coach-collapsed');layout.append(form);if(coach)layout.append(coach.element);
 wrap.append(intro,head,layout);root.append(wrap);draw();
 return {controller:{isDirty,saveNow:async(o={})=>{clearTimeout(timer);if(!isDirty())return true;return write(false,{autosave:true,keepalive:!!o.keepalive});},cleanup},getRevision:()=>revision,setBusy:b=>{save.disabled=submit.disabled=b;},getIntake:()=>v};
}
