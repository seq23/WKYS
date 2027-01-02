// The v2 intake page (assets/intake-v2.js holds the spec and the rules; this file only draws it and saves it).
// A guided flow in six parts, one per screen: about you, your situation (the buyer type's own pack), your workflows (the
// same card for every workflow, no cap), money and tools, anything else, and review. Saves as you go (autosave after 2.5 s, on tab hide and on
// leave), resumes from the last save, and loads a saved v1 intake into the new form.
import {buyerGuides,buyers} from './assessment-questions.js';
import {NOTE_HINT,answerContext,BRIEFING_STARTER,CALENDAR_STARTER,NEXT_LINE,CORE,MONEY,PACKS,PACK_NOTES,FINAL_NOTES,WF_FIELDS,BUYER_TYPES,STARTERS,NOT_SURE,FULL_PLANS,NOTE_REMINDER,SUBMIT_ACK,ADVICE_LINE,FIRST_SCREEN_TIME,FIRST_SCREEN_WARNING,NDA_LINE,PATIENT_LINE,HEALTH_CONSENT,WF_DETAIL_HINT,TYPE_SCOPE,
 AI_PLANNING_LINE,CHAMPION_VENDOR_LINE,OTHER_ADULTS_LINE,EMPLOYER_AI_LINE,INDUSTRY_FIELDS,DATA_CHOICES,MEASURE,keepUnitRowIds,removeUnitRow,
 typeOf,visibleFor,shown,requiredFor,homePick,householdNotes,phonePath,preselectHome,PHONE_PATH_LINE,ALL_FIELDS,retickRecipients,industriesOf,industryTools,fieldLabel,optionsFor,wfFieldsFor,missingIntakeV2,rankWorkflows,totals,notSureList,topFiveNotSureShare,detailScore,needsHealthConsent,showsPatientLine,showsNdaLine,fromLegacy,newWorkflowId,intakeVersion,workflowHours,isTeamType,DATA_HELP,ALWAYS_PREFILLED,INDUSTRY_UPDATED_NOTE,retireIndustries} from './intake-v2.js';
import {createTradeBlock} from './intake-v2-trade.js';
import {BUYING_FOR,PE_LINE,COMPANY_AUTHORITY,NO_AUTHORITY_LINE,INVOICE_URL,MYSELF_EMPLOYEE_LINE,PE_BLOCK_MESSAGE,offersSwitch,peSubmitBlocked} from './buying-for.js';
const el=(t,v,c)=>{const n=document.createElement(t);if(v!==undefined&&v!==null)n.textContent=v;if(c)n.className=c;return n;};
const TEXT_KINDS=new Set(['line','text']);
// Every control that can be pressed carries a focus key (data-fk), unique inside its question, card or section, so a
// redraw puts focus back on the same control instead of dropping it to the top of the page (WCAG 2.4.3, 3.2.2).
const fk=(n,k)=>{n.dataset.fk=k;return n;};
const FOCUSABLE=':is(input,textarea,select,button,[tabindex="0"]):not([disabled]):not([tabindex="-1"]):not(.ask-alex-btn)';
const domId=s=>String(s).replace(/[^\w-]/g,'-');
// A single pick is a radio group: arrow keys, Home and End move focus; Space or Enter picks. Arrows never pick on their
// own, because a pick redraws the form (the buyer-type pick changes every question below it).
function roving(g){
 const items=[...g.querySelectorAll('[role=radio]:not([disabled])')];if(!items.length)return;
 const cur=items.find(b=>b.getAttribute('aria-checked')==='true')||items[0];for(const b of items)b.tabIndex=b===cur?0:-1;
 g.addEventListener('keydown',e=>{const i=items.indexOf(e.target);if(i<0)return;const j={ArrowRight:i+1,ArrowDown:i+1,ArrowLeft:i-1,ArrowUp:i-1,Home:0,End:items.length-1}[e.key];if(j===undefined)return;e.preventDefault();const n=items[(j+items.length)%items.length];for(const b of items)b.tabIndex=-1;n.tabIndex=0;n.focus();});
}
const PROVIDER_LABEL={icloud:'iCloud',gmail:'Gmail',outlook_com:'Outlook.com',other:'Other',must_keep:'Must keep',open_to_change:'Open to change'};

/** Loads stored answers into the v2 shape: a v2 intake as saved, a v1 intake mapped (and flagged), else empty. */
export function initialIntake(answers={}){
 // IF61: a saved retired industry loads as Other with its old label kept; industryUpdated shows the note once.
 if(intakeVersion(answers)===2){const r=retireIndustries(structuredClone(answers.v2));return {v:r.v,fromV1:false,industryUpdated:r.changed};}
 const hasV1=Object.entries(answers||{}).some(([k,x])=>k!=='tracks'&&typeof x==='string'&&x.trim());
 return {v:hasV1?fromLegacy(answers):{},fromV1:hasV1};
}
/** Fills each pre-ticked field the buyer has not answered yet (never overwrites an answer). */
export function applyPrefill(v){const t=typeOf(v);for(const f of [...CORE,...(PACKS[t]||[]),...MONEY])if(f.prefill&&v[f.id]===undefined&&visibleFor(f,t))v[f.id]=f.prefill(t);
 // IF54: the access-codes rule starts at Never for every buyer, including an intake saved before the row existed.
 if(v.c7a&&typeof v.c7a==='object'){const ids=new Set(optionsFor(ALL_FIELDS.get('c7a'),t).map(x=>x.id));for(const [k,x] of Object.entries(ALWAYS_PREFILLED))if(ids.has(k)&&v.c7a[k]===undefined)v.c7a={...v.c7a,[k]:x};}
 return preselectHome(v);}

export function renderIntakeV2(root,{answers,revision:rev0,isCurrent,request,tradeRequest=null,onSubmitted,coachFactory,purchase:purchase0}){
 let purchase=purchase0&&typeof purchase0.buying_for==='string'?{buying_for:purchase0.buying_for}:{buying_for:'unknown'};
 let {v,fromV1,industryUpdated}=initialIntake(answers);if(v.c1)applyPrefill(v);
 let revision=rev0,saved=JSON.stringify(v),timer=null,inFlight=false,again=false,showErrors=false,invalid=new Set(),nextFocus=null;
 const wrap=el('div',null,'iv2');
 const badge=el('span','All changes saved','autosave-badge is-saved');badge.setAttribute('role','status');badge.setAttribute('aria-live','polite');
 const status=el('p',null,'intake-status');status.setAttribute('role','status');
 const isDirty=()=>JSON.stringify(v)!==saved;
 const setBadge=(s,t)=>{badge.className='autosave-badge is-'+s;badge.textContent=t;};
 // A question's hint shows only while it is being answered. Folded on the press of the next tap, it moves the page under the
 // finger and Safari drops the tap (it has no scroll anchoring), so the hint stays until the tap has landed.
 // The pressed control is remembered too: Safari gives a tapped button no focus, and the page must stay still under the finger.
 let heldHint=null,pressed=null;
 const letGo=()=>{const p=pressed?.isConnected?pressed:null,top=p?.getBoundingClientRect().top;heldHint?.classList.remove('is-held');heldHint=pressed=null;
  const dy=p?p.getBoundingClientRect().top-top:0;if(dy)window.scrollBy(0,dy);};
 wrap.addEventListener('mousedown',e=>{letGo();heldHint=document.activeElement?.closest?.('.iv2-q')||null;heldHint?.classList.add('is-held');pressed=e.target.closest('label')?.control||e.target.closest('[data-fk],button,a,summary');},true);
 // Let go once the finger is up and its click has run. A key goes by the keyboard's own focus: a right press may never send its mouseup.
 const onUp=()=>{setTimeout(letGo,0);};window.addEventListener('mouseup',onUp,true);wrap.addEventListener('keydown',letGo,true);
 function changed(structural){
  retickRecipients(v);
  if(structural)redraw();else refreshLive();
  if(!isDirty()){clearTimeout(timer);if(!inFlight)setBadge('saved','All changes saved');return;}
  if(!inFlight)setBadge('dirty','Unsaved changes');
  clearTimeout(timer);timer=setTimeout(()=>{timer=null;if(isDirty()&&isCurrent())write(false,{autosave:true});},2500);
 }
 const onUnload=e=>{if(isDirty()){e.preventDefault();e.returnValue='';}};
 const onHide=()=>{if(document.visibilityState==='hidden'&&isDirty()&&isCurrent()){clearTimeout(timer);void write(false,{autosave:true,keepalive:true});}};
 window.addEventListener('beforeunload',onUnload);document.addEventListener('visibilitychange',onHide);

 // ---- field widgets ----
 function why(f,box){if(f.help)box.append(el('p',f.help,'iv2-why'));const w=(f.whyFor&&f.whyFor(typeOf(v)))||f.why;if(w)box.append(el('p',w,'iv2-why'));}
 function notSureToggle(get,set,box){const l=el('label',' Not sure','iv2-notsure'),c=fk(el('input'),'notsure');c.type='checkbox';c.checked=get()===NOT_SURE;c.addEventListener('change',()=>{set(c.checked?NOT_SURE:undefined);changed(true);});l.prepend(c);box.append(l);}
 function chips(f,t,get,set,{multi=false,max=0,hints=null,labelId=null,required=false}={}){
  const box=el('div',null,'iv2-chips');box.setAttribute('role',multi?'group':'radiogroup');if(labelId)box.setAttribute('aria-labelledby',labelId);if(required&&!multi)box.setAttribute('aria-required','true');
  const msg=el('p',null,'iv2-why iv2-group-msg');msg.setAttribute('aria-live','polite');msg.id=domId('iv2msg-'+(labelId||f.id));
  const opts=[...optionsFor(f,t,v),...(f.noNotSure?[]:[{id:NOT_SURE,label:'Not sure'}])];const locked=new Set(f.locked||[]),excl=new Set(f.exclusive||[]);
  for(const x of opts){
   const b=fk(el('button',null,'iv2-chip'),'opt:'+x.id);b.type='button';b.append(el('span',x.label));
   if(hints&&hints[x.id])b.append(el('small',hints[x.id]));
   const cur=get();const on=multi?(x.id===NOT_SURE?cur===NOT_SURE:Array.isArray(cur)&&cur.includes(x.id)):cur===x.id;
   if(multi)b.setAttribute('aria-pressed',String(!!on||locked.has(x.id)));else{b.setAttribute('role','radio');b.setAttribute('aria-checked',String(!!on));}
   if(locked.has(x.id)){b.disabled=true;box.append(b);continue;}
   b.addEventListener('click',()=>{
    let cur=get();
    if(!multi)set(cur===x.id?undefined:x.id);
    else if(x.id===NOT_SURE)set(cur===NOT_SURE?[]:NOT_SURE);
    else{const s=new Set(Array.isArray(cur)?cur:[]);if(s.has(x.id))s.delete(x.id);else{if(excl.has(x.id))s.clear();else for(const e of excl)s.delete(e);if(max&&s.size>=max){msg.textContent=`Pick up to ${max}. Untick one to choose another.`;return;}s.add(x.id);}set([...s]);}
    changed(true);
   });
   box.append(b);
  }
  if(!multi)roving(box);
  if(max)box.setAttribute('aria-describedby',msg.id);
  const out=document.createDocumentFragment();out.append(box,msg);return out;
 }
 // An answer Alex drafted stays marked as our suggestion only until the buyer edits it (then it is their answer).
 function unsuggest(id){if(Array.isArray(v.suggested)){v.suggested=v.suggested.filter(k=>k!==id);if(!v.suggested.length)delete v.suggested;}}
 function input(f,get,set,{list}={}){
  const n=fk(f.kind==='text'?el('textarea'):el('input'),'in');
  if(f.kind==='text')n.rows=f.note?4:3;else n.type=f.kind==='number'?'text':f.kind==='date'?'date':'text';
  if(f.kind==='number'){n.inputMode='decimal';n.placeholder='Numbers only';}
  if(f.max)n.maxLength=f.max;
  const cur=get();n.value=cur===NOT_SURE||cur===undefined?'':String(cur);n.disabled=cur===NOT_SURE;
  if(list){const id='iv2l-'+Math.random().toString(36).slice(2,8),dl=el('datalist');dl.id=id;for(const s of list)dl.append(Object.assign(el('option'),{value:s}));n.setAttribute('list',id);n._dl=dl;}
  n.addEventListener('input',()=>{if(f.kind==='number'){plainNumber(n);numberNote(f,n);}set(n.value===''?undefined:n.value);unsuggest(f.id);changed(false);});
  return n;
 }
 // A number box takes digits: a comma, a dollar sign or a space typed out of habit is dropped, and anything else says so under the box.
 function plainNumber(n){const t=n.value.replace(/[,$\s]/g,'');if(t!==n.value)n.value=t;}
 function numberNote(f,n){
  const id=n.id+'-num',bad=n.value!==''&&!/^\d{1,9}(?:\.\d{0,2})?$/.test(n.value)?'Numbers only, please.':f.maxNum&&Number(n.value)>f.maxNum?`The most this can take is ${f.maxNum.toLocaleString('en-US')}.`:'';
  let note=n.parentElement?.querySelector(`#${id}`);const ids=(n.getAttribute('aria-describedby')||'').split(' ').filter(x=>x&&x!==id);
  if(!bad){note?.remove();if(note)n.removeAttribute('aria-invalid');}
  else{if(!note){note=el('p','','iv2-error');note.id=id;note.setAttribute('role','status');n.after(note);}note.textContent=bad;n.setAttribute('aria-invalid','true');ids.push(id);}
  if(ids.length)n.setAttribute('aria-describedby',ids.join(' '));else n.removeAttribute('aria-describedby');
 }
 function rowsWidget(f,get,set,labelId){
  const n=f.colsFor&&f.colsFor(typeOf(v)),cols=n?f.cols.slice(0,n):f.cols;
  const box=el('div',null,'iv2-rows'),rows=Array.isArray(get())?get():typeof get()==='string'&&get()!==NOT_SURE&&f.startRow?[{usd:get()}]:f.startRow?[{}]:[],maxRows=(f.maxRowsFor&&f.maxRowsFor(typeOf(v)))||f.maxRows||60;box.setAttribute('role','group');if(labelId)box.setAttribute('aria-labelledby',labelId);
  // A money row keeps its id for life; a card that picked a removed row is asked again, never moved to another row.
  const put=x=>set(f.rowIds?keepUnitRowIds(x):x);
  rows.forEach((r,i)=>{const line=el('div',null,'iv2-row');
   for(const [c,label,kind,lim] of cols){
    if(kind==='pick'){const s=fk(el('select'),`r${i}:${c}`);s.setAttribute('aria-label',label);s.append(Object.assign(el('option',label),{value:''}));for(const o of [...lim,NOT_SURE]){const id=typeof o==='string'?o:o.id,txt=o===NOT_SURE?'Not sure':typeof o==='string'?(PROVIDER_LABEL[o]||o[0].toUpperCase()+o.slice(1).replace(/_/g,' ')):o.label;s.append(Object.assign(el('option',txt),{value:id}));}s.value=r[c]||'';s.addEventListener('change',()=>{r[c]=s.value||undefined;if(!s.value)delete r[c];put(rows);changed(false);});line.append(s);}
    else{const n=fk(el('input'),`r${i}:${c}`);n.placeholder=label;if(f.id==='c10'&&c===f.cols[0][0]){const tl=industryTools(v);if(tl.length){const id='iv2t-'+Math.random().toString(36).slice(2,8),dl=el('datalist');dl.id=id;for(const x of tl)dl.append(Object.assign(el('option'),{value:x}));n.setAttribute('list',id);line.append(dl);}}n.setAttribute('aria-label',label);n.maxLength=lim;if(kind==='number')n.inputMode='decimal';n.value=r[c]||'';if(kind==='number')n.id='iv2-'+domId(`${f.id}-${i}-${c}`);n.addEventListener('input',()=>{if(kind==='number'){plainNumber(n);numberNote({},n);}if(n.value)r[c]=n.value;else delete r[c];put(rows);changed(false);});line.append(n);if(kind==='number')numberNote({},n);}
   }
   const x=fk(el('button','Remove','quiet iv2-x'),`r${i}:x`);x.type='button';x.setAttribute('aria-label',`Remove row ${i+1}`);x.addEventListener('click',()=>{if(f.rowIds)removeUnitRow(rows,i,v.wf);else rows.splice(i,1);set(rows.length?rows:undefined);changed(true);});line.append(x);box.append(line);});
  const add=fk(el('button','+ Add a row','quiet'),'add');add.type='button';add.addEventListener('click',()=>{rows.push({});put(rows);nextFocus=()=>wrap.querySelector(`[data-field="${CSS.escape(box.closest('[data-field]')?.dataset.field||'')}"] [data-fk^="r${rows.length-1}:"]`);changed(true);});if(rows.length<maxRows)box.append(add);
  return box;
 }
 // The three-choice data rule: one row per kind of information, three chips each (never / approved tools only / fine).
 function triWidget(f,t,get,set,labelId){
  const box=el('div',null,'iv2-tri');box.setAttribute('role','group');if(labelId)box.setAttribute('aria-labelledby',labelId);
  for(const c of optionsFor(f,t,v)){
   const row=el('div',null,'iv2-tri-row'),lab=el('span',c.label,'iv2-tri-label');if(DATA_HELP[c.id])lab.append(el('small',DATA_HELP[c.id],'iv2-tri-help'));row.append(lab);
   const g=el('div',null,'iv2-chips');g.setAttribute('role','radiogroup');g.setAttribute('aria-label',c.label);
   for(const ch of DATA_CHOICES){const b=fk(el('button',ch.label,'iv2-chip'),`tri:${c.id}:${ch.id}`);b.type='button';b.setAttribute('role','radio');const cur=get();b.setAttribute('aria-checked',String(!!cur&&cur!==NOT_SURE&&cur[c.id]===ch.id));
    b.addEventListener('click',()=>{const cur=get();const m=cur&&cur!==NOT_SURE?{...cur}:{};if(m[c.id]===ch.id)delete m[c.id];else m[c.id]=ch.id;set(Object.keys(m).length?m:undefined);changed(true);});g.append(b);}
   roving(g);row.append(g);box.append(row);
  }
  return box;
 }
 function orderWidget(get,set,labelId){
  const nicks=(Array.isArray(v.mv1)?v.mv1:[]).map(r=>r.nick).filter(Boolean);
  let cur=Array.isArray(get())?get().filter(n=>nicks.includes(n)):[];for(const n of nicks)if(!cur.includes(n))cur.push(n);
  if(JSON.stringify(cur)!==JSON.stringify(get())&&get()!==NOT_SURE&&cur.length)set(cur);
  const box=el('ol',null,'iv2-order');if(labelId)box.setAttribute('aria-labelledby',labelId);
  if(!nicks.length)box.append(el('li','Add your ventures above first.','muted'));
  cur.forEach((n,i)=>{const li=el('li');li.append(el('span',n));for(const [lab,d] of [['↑ Up',-1],['↓ Down',1]]){const b=fk(el('button',lab,'quiet'),`mv:${n}:${d}`);b.type='button';b.disabled=i+d<0||i+d>=cur.length;b.setAttribute('aria-label',`Move ${n} ${d<0?'up':'down'}`);b.addEventListener('click',()=>{const c=[...cur];[c[i],c[i+d]]=[c[i+d],c[i]];set(c);changed(true);});li.append(b);}box.append(li);});
  return box;
 }
 function fieldBox(f,t,get,set,opts={}){
  const ref=opts.ref||f.id,box=el('div',null,'intake-q iv2-q');box.dataset.field=ref;
  const head=el('div',null,'intake-q-head');const lab=el('label',fieldLabel(f,t,v)+(opts.required?'':' (optional)'));lab.id=domId('iv2lab-'+ref);head.append(lab);
  // Required is announced: aria-required where the role takes it (text boxes, radio groups, a checkbox), else a
  // screen-reader-only word in the group's name (multi picks, rows, the data rule, the venture order).
  const group=['multi','rows','tri','order'].includes(f.kind);
  if(opts.required&&group)lab.append(el('span',' (required)','iv2-sr'));
  if(coach&&TEXT_KINDS.has(f.kind)&&!opts.ref){const ask=el('button','Ask Alex to help with this question','ask-alex-btn');ask.type='button';ask.addEventListener('click',()=>coach.focusQuestion(f.id,fieldLabel(f,t)));head.append(ask);}
  // Her ruling 18 Dec 2026: a buyer who does not know gets Alex's best-guess answer to accept or edit.
  if(coach&&f.suggest&&!opts.ref){const sg=el('button','Not sure? Let Alex suggest one','ask-alex-btn');sg.type='button';sg.addEventListener('click',()=>coach.focusQuestion(f.id,fieldLabel(f,t),{suggest:true}));head.append(sg);}
  box.append(head);
  let ctl=null;
  if(f.pitch&&t!=='individual'){const p=el('div',null,'iv2-pitch');p.append(el('strong',f.pitch[0]),el('p',f.pitch[1]));box.append(p);}
  if(f.kind==='pick'){box.append(chips(f,t,get,set,{hints:f.id==='c1'?Object.fromEntries(BUYER_TYPES.map(b=>[b.id,b.hint])):f.hints||null,labelId:lab.id,required:opts.required}));ctl=box.querySelector('[role=radiogroup]');}
  else if(f.kind==='multi'){box.append(chips(f,t,get,set,{multi:true,max:f.max||0,labelId:lab.id}));ctl=box.querySelector('[role=group]');}
  else if(f.kind==='rows'){ctl=rowsWidget(f,get,set,lab.id);box.append(ctl);if(opts.required)notSureToggle(get,set,box);if(f.id==='extra_asks'&&Array.isArray(get())&&get().some(r=>r.item)){const mk=fk(el('button','Turn these into workflow cards','quiet'),'mk');mk.type='button';mk.addEventListener('click',()=>{for(const r of get())if(r.item)addCard(r.item);delete v.extra_asks;changed(true);});box.append(mk);}}
  else if(f.kind==='order'){ctl=orderWidget(get,set,lab.id);box.append(ctl);}
  else if(f.kind==='tri'){ctl=triWidget(f,t,get,set,lab.id);box.append(ctl);}
  else if(f.kind==='bool'){const l=el('label',' Yes','intake-consent'),c=fk(el('input'),'yes');c.type='checkbox';c.checked=get()===true;c.setAttribute('aria-labelledby',lab.id);if(opts.required)c.setAttribute('aria-required','true');c.addEventListener('change',()=>{set(c.checked?true:undefined);changed(false);});l.prepend(c);box.append(l);ctl=c;}
  else if(f.kind==='tags'){const n=fk(el('input'),'in');n.placeholder='Separate with commas';n.setAttribute('aria-labelledby',lab.id);if(opts.required)n.setAttribute('aria-required','true');const cur=get();n.value=Array.isArray(cur)?cur.join(', '):'';n.disabled=cur===NOT_SURE;n.addEventListener('input',()=>{const a=n.value.split(',').map(s=>s.trim()).filter(Boolean).map(s=>s.slice(0,80));set(a.length?a:undefined);changed(false);});box.append(n);if(opts.required)notSureToggle(get,set,box);ctl=n;}
  else{const n=input(f,get,set,opts);lab.htmlFor=n.id='iv2-'+domId(ref);if(opts.required)n.setAttribute('aria-required','true');box.append(n);if(n._dl)box.append(n._dl);if(f.kind==='number')numberNote(f,n);if(opts.required&&f.kind!=='text')notSureToggle(get,set,box);ctl=n;}
  if(TEXT_KINDS.has(f.kind))box.append(el('p',NOTE_HINT,'iv2-why'),el('p',NOTE_REMINDER,'iv2-reminder'));
  if(!opts.compact)why(f,box);
  if(invalid.has(ref))markInvalid(box,ctl);
  return box;
 }
 // After a refused submit: each missing answer says so next to the question, and its control points at that line.
 function markInvalid(box,ctl){
  const err=el('p','Answer needed','iv2-error');err.id=domId('iv2err-'+box.dataset.field);box.classList.add('is-invalid');const h=box.querySelector('.intake-q-head');if(h)h.after(err);else box.prepend(err);
  if(ctl){ctl.setAttribute('aria-invalid','true');ctl.setAttribute('aria-describedby',[ctl.getAttribute('aria-describedby'),err.id].filter(Boolean).join(' '));}
 }
 function clearFixed(){
  if(!showErrors)return;invalid=new Set(missingIntakeV2(v).map(([r])=>r));
  for(const box of wrap.querySelectorAll('.is-invalid')){if(invalid.has(box.dataset.field))continue;box.classList.remove('is-invalid');const err=box.querySelector(':scope > .iv2-error');
   for(const n of box.querySelectorAll('[aria-invalid]')){n.removeAttribute('aria-invalid');const d=(n.getAttribute('aria-describedby')||'').split(' ').filter(x=>x&&x!==err?.id).join(' ');if(d)n.setAttribute('aria-describedby',d);else n.removeAttribute('aria-describedby');}
   err?.remove();}
  // the health-admin tick saves without a redraw, so its mark is cleared here (a workflow add always redraws)
  if(!invalid.has('health_consent')){wrap.querySelector('#iv2err-health_consent')?.remove();const c=wrap.querySelector('[data-field="health_consent"] input');if(c){c.removeAttribute('aria-invalid');c.removeAttribute('aria-describedby');}}
 }
 const top=f=>fieldBox(f,typeOf(v),()=>v[f.id],x=>{if(x===undefined)delete v[f.id];else v[f.id]=x;if(f.id==='c1'){applyPrefill(v);}if(f.id==='c7b')preselectHome(v);if(f.id==='c1b'&&v.c1b_sub!==undefined)delete v.c1b_sub;},{required:requiredFor(f,v),list:f.listFor?f.listFor(v):undefined});


 // ---- "Buying for" switch (PD97, IF56): inside-company types and pe whose checkout said "myself" re-record the
 // acceptance here; a pe intake can't be submitted until it is recorded for the portfolio company. The server decides.
 let swName='',swAuth=false,swMsg='';
 function drawSwitch(t){
  if(!v.c1)return null;
  const box=el('div',null,'intake-reminder intake-reminder-privacy iv2-switch');box.dataset.field='buying_for';
  if(t==='pe'&&purchase.buying_for==='unknown'){box.append(el('p','We couldn’t check who this purchase is for just now, so you can’t submit yet. Reload the page in a minute to try again.'));return box;}
  if(!offersSwitch(t,purchase.buying_for)){if(swMsg){box.append(el('p',swMsg));box.setAttribute('role','status');return box;}return null;}
  const pe=t==='pe',choice=pe?'portfolio':'company';
  const head=el('h4',pe?'Record this purchase for the portfolio company':'Buying this for your company?');head.id='iv2-switch-head';head.tabIndex=-1;box.setAttribute('aria-labelledby',head.id);box.setAttribute('role','group');
  box.append(head,el('p',pe?PE_BLOCK_MESSAGE:MYSELF_EMPLOYEE_LINE+' If your company is the buyer, record that here instead.'));
  const nl=el('label',pe?'The portfolio company’s legal name':'Your company’s legal name');const ni=fk(el('input'),'sw-name');ni.id='iv2-sw-name';nl.htmlFor=ni.id;ni.maxLength=160;ni.autocomplete='organization';ni.value=swName;ni.setAttribute('aria-required','true');ni.addEventListener('input',()=>{swName=ni.value;});
  const al=el('label',' '+(pe?PE_LINE:COMPANY_AUTHORITY),'intake-consent');const ac=fk(el('input'),'sw-auth');ac.type='checkbox';ac.checked=swAuth;ac.setAttribute('aria-required','true');ac.addEventListener('change',()=>{swAuth=ac.checked;});al.prepend(ac);
  box.append(nl,ni,al);
  if(!pe){const p=el('p',NO_AUTHORITY_LINE+' ','iv2-why'),a=el('a','Email us for an invoice');a.href=INVOICE_URL;p.append(a);box.append(p);}
  const msg=el('p',swMsg,'iv2-why');msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');
  const go=fk(el('button',pe?'Record it for the portfolio company':'Record it for my company'),'sw-go');go.type='button';
  go.addEventListener('click',async()=>{
   if(swName.trim().length<2){msg.textContent='Enter the legal name first.';ni.focus();return;}
   if(!swAuth){msg.textContent=pe?'Tick the line above to confirm you’re authorised.':'Tick the line above, or email us for an invoice instead.';ac.focus();return;}
   if(inFlight){msg.textContent='Saving your answers; try again in a moment.';return;}
   if(isDirty()&&!(await write(false,{autosave:true}))){msg.textContent='Save your answers first, then try again.';return;}
   inFlight=true;go.disabled=true;msg.textContent='Recording…';
   try{const d=await request({revision,purchase_switch:{buying_for:choice,legal_name:swName.trim(),authority:true}},{});if(!isCurrent())return;revision=d.revision;purchase={buying_for:d.purchase?.buying_for||'unknown'};swMsg=pe?'Recorded: this purchase is for the portfolio company. You can submit when you’re ready.':'Recorded: this purchase is for your company.';swName='';swAuth=false;}
   catch(e){if(isCurrent())swMsg=e.message;}
   finally{inFlight=false;}
   if(isCurrent()){nextFocus=()=>wrap.querySelector('[data-field="buying_for"]');draw();const n=nextFocus&&nextFocus();nextFocus=null;if(n){n.tabIndex=-1;n.focus();}}
  });
  box.append(go,msg);return box;
 }
 // ---- sections ----
 const sAbout=el('section',null,'iv2-section'),sPack=el('section',null,'iv2-section'),sWf=el('section',null,'iv2-section'),sMoney=el('section',null,'iv2-section'),sEnd=el('section',null,'iv2-section'),sReview=el('section',null,'iv2-section iv2-review');
 for(const [n,k] of [[sAbout,'about'],[sPack,'pack'],[sWf,'wf'],[sMoney,'money'],[sEnd,'end'],[sReview,'review']])n.dataset.sec=k;
 const h3=t=>{const h=el('h3',t);h.tabIndex=-1;return h;};
 const hoursLive=el('p',null,'iv2-hours');hoursLive.setAttribute('aria-live','polite');
 // V20 trade block (assets/intake-v2-trade.js): one persistent polite line, so a redraw never drops an announcement.
 const tradeLive=el('p',null,'iv2-why iv2-trade-live');tradeLive.setAttribute('role','status');tradeLive.setAttribute('aria-live','polite');
 const tradeBadge=fk(el('button',null,'quiet iv2-trade-badge'),'tradebadge');tradeBadge.type='button';tradeBadge.hidden=true;
 const trade=typeof tradeRequest==='function'?createTradeBlock({el,fk,domId,roving,getV:()=>v,changed,tradeRequest,isCurrent,live:tradeLive,
  saveFirst:async()=>{clearTimeout(timer);for(let i=0;i<40&&inFlight;i++)await new Promise(r=>setTimeout(r,150));return isDirty()?write(false,{autosave:true}):true;}}):null;
 tradeBadge.addEventListener('click',()=>{const b=wrap.querySelector('[data-trade]');if(!b)return;trade.open(b.dataset.trade);nextFocus=()=>wrap.querySelector(`[data-trade="${CSS.escape(b.dataset.trade)}"] .iv2-trade-show`);redraw();});
 function drawAbout(){
  const t=typeOf(v);sAbout.replaceChildren(h3('1. About you'));const sw=drawSwitch(t);if(sw)sAbout.append(sw);
  for(const f of CORE){if(!visibleFor(f,t)||!shown(f,v))continue;if(!v.c1&&f.id!=='c1')continue;if(f.id==='home_page')for(const n of householdNotes(v))sAbout.append(el('p',n,'intake-reminder intake-reminder-tip'));sAbout.append(top(f));if(f.id==='c1b'&&industryUpdated){const n=el('p',INDUSTRY_UPDATED_NOTE,'intake-reminder intake-reminder-tip');n.setAttribute('role','status');sAbout.append(n);}if(f.id==='i6_ai')sAbout.append(el('p',EMPLOYER_AI_LINE,'intake-reminder intake-reminder-privacy'));if(f.id==='i5'&&Array.isArray(v.i5)&&v.i5.length>1)sAbout.append(el('p',OTHER_ADULTS_LINE,'intake-reminder intake-reminder-privacy'));if(f.id==='c1'&&v.c1&&buyerGuides[t]){const roleGuide=el('div',null,'intake-reminder intake-reminder-tip');roleGuide.id='role-guide-preview';roleGuide.append(el('strong','Your Blueprint is tailored for '+(buyers[t]||'your role')+': '),document.createTextNode(buyerGuides[t].tailored));sAbout.append(roleGuide);}}
  if(!v.c1)sAbout.append(el('p','Pick the tile that fits best; the rest of the questions follow from it. You can change it later without losing answers.','muted'));
  chapterize();
 }
 // Part 1 holds every core question (about 66 for a business owner), so it is shown as short chapters, one screen
 // each. A chapter starts at the first of its starter questions this buyer sees; a question with no starter of its
 // own stays in the chapter before it, so a new question never goes missing.
 const CHAPTERS=[['you','Who you are',[]],['goals','Your goals',['c4_goals','c4_line','time_back','time_back_line','unit_value']],
  ['rules','What needs your OK',['c5','c5_spend_over','c6','security_level']],['data','What may go into AI tools',['c7a','c7a_other','c7b']],['tools','Your tools',['c8','c9','c10','c27']],['home','Your devices and household',['i2_phone','i2_computer','i4','i5','i6_ai','i_access']],
  ['biz','Your customers and offers',['channels','billing','biz_customers','site_services']],['work','How the work comes in',['money_mix','o3','after_hours','export_counts']],
  ['dash','Your daily view',['daily_view','daily_where','dash_home']],['reach','How you will use it',['reach_ai','site_has']],['site','Your website',['site_url','site_works','site_action','site_areas']],
  ['siteset','How your website is set up',['site_platform','site_features','site_plan_cost','site_renewal','site_competitors']],['publish','Publishing and ads',['content_publish','content_cadence','site_publisher','site_read_consent','dash_people','ads_run']],
  ['setup','Who sets it up',['c11','c11b','c12']],['budget','Budget',['c13','c14','c15','c13_exact','c14_exact','c15_exact']],['timing','Timing and history',['c16_start','c16_off','c17_date','c17_who','c18','c19','c20']]];
 // Part 4 (Money and tools) is split the same way: getting paid, then the running costs.
 const MONEY_CHAPTERS=[['paid','Getting paid',[]],['running','Phone, email and renewals',['phone_setup','phone_cost','domain_cost','paid_mailboxes','org_status','renewals','insurance_renewal','i_bills','i_bills_script']]];
 // Part 2 (Your situation): the basics for this kind of buyer, then the industry questions on their own screen.
 const PACK_CHAPTERS=[['basics','The basics',[]],['industry','Your industry',INDUSTRY_FIELDS.map(f=>f.id)]];
 const SEC_CHAPTERS={about:CHAPTERS,pack:PACK_CHAPTERS,money:MONEY_CHAPTERS},chapOf={about:'you',pack:'basics',money:'paid'};
 const secEl=k=>({about:sAbout,pack:sPack,money:sMoney})[k];
 const firstCh=k=>SEC_CHAPTERS[k]?.[0][0];
 function chapterize(k='about'){
  const sec=secEl(k),LIST=SEC_CHAPTERS[k];
  const kids=[...sec.children].slice(1);let at=0,cur=null;const boxes=[];
  const open=i=>{const [c,title]=LIST[i];cur=el('div',null,'iv2-chapter');cur.dataset.ch=c;if(v.c1){const h=el('h4',title,'iv2-chapter-title');h.tabIndex=-1;cur.append(h);}boxes.push(cur);};
  open(0);
  for(const n of kids){const id=n.dataset?.field;if(id&&v.c1){const j=LIST.findIndex(([,,st],i)=>i>at&&st.includes(id));if(j>at){at=j;open(j);}}cur.append(n);}
  sec.append(...boxes);
  if(!boxes.some(b=>b.dataset.ch===chapOf[k]))chapOf[k]=firstCh(k);
 }
 const chapters=(k='about')=>SEC_CHAPTERS[k]?[...secEl(k).querySelectorAll(':scope > .iv2-chapter')].map(b=>b.dataset.ch):[];
 function drawPack(){
  const t=typeOf(v);sPack.replaceChildren(h3('2. Your situation'));sPack.hidden=!v.c1;if(!v.c1)return;
  if(t==='champion')sPack.append(el('p',CHAMPION_VENDOR_LINE,'intake-reminder intake-reminder-privacy'));
  if(showsNdaLine(t))sPack.append(el('p',NDA_LINE,'intake-reminder intake-reminder-privacy'));
  if(showsPatientLine(v))sPack.append(el('p',PATIENT_LINE,'intake-reminder intake-reminder-privacy'));
  for(const f of PACKS[t]||[])sPack.append(top(f));
  if(t==='individual'&&typeof v.i3==='string'&&v.i3.trim())sPack.append(el('p',OTHER_ADULTS_LINE,'intake-reminder intake-reminder-privacy'));
  const ind=INDUSTRY_FIELDS.filter(f=>visibleFor(f,t)&&shown(f,v));
  for(const f of ind)sPack.append(top(f));
  if(needsHealthConsent(v)){const l=el('label',' '+HEALTH_CONSENT,'intake-consent'),c=fk(el('input'),'hc');l.dataset.field='health_consent';c.setAttribute('aria-required','true');if(invalid.has('health_consent')){const err=el('p','Answer needed','iv2-error');err.id='iv2err-health_consent';sPack.append(err);c.setAttribute('aria-invalid','true');c.setAttribute('aria-describedby',err.id);}c.type='checkbox';c.checked=v.health_consent===true;c.addEventListener('change',()=>{if(c.checked)v.health_consent=true;else delete v.health_consent;changed(false);});l.prepend(c);sPack.append(l);}
  if(trade&&typeOf(v)!=='individual')for(const n of trade.blocks())sPack.append(n);
  sPack.append(top(PACK_NOTES));
  chapterize('pack');
 }
 function toolList(){const s=new Set();for(const id of [].concat(v.c8||[]))if(id!==NOT_SURE)s.add(optionsFor(CORE.find(f=>f.id==='c8'),'').find(o=>o.id===id)?.label);const suite={google:'Google Workspace',microsoft:'Microsoft 365',apple:'Apple'}[v.c9];if(suite)s.add(suite);for(const r of Array.isArray(v.c10)?v.c10:[])if(r.tool)s.add(r.tool);for(const x of industryTools(v))s.add(x);s.delete(undefined);return [...s];}
 function roleList(){const t=typeOf(v),ids=t==='owner'?v.o2:t==='functional'?v.f1_roles:null,f=t==='owner'?PACKS.owner.find(x=>x.id==='o2'):t==='functional'?PACKS.functional.find(x=>x.id==='f1_roles'):null;return Array.isArray(ids)&&f?ids.map(i=>optionsFor(f,t).find(o=>o.id===i)?.label).filter(Boolean):[];}
 function card(w,i){
  const t=typeOf(v),box=el('article',null,'iv2-card');box.dataset.wf=w.id;
  const head=el('div',null,'iv2-card-head');const h4=el('h4',`Workflow ${i+1}${w.name?': '+w.name:''}`);h4.tabIndex=-1;head.append(h4);
  head.append(el('span',hoursText(w),'iv2-card-hours'));
  const dup=fk(el('button','Duplicate','quiet'),'dup');dup.type='button';dup.setAttribute('aria-label',`Duplicate workflow ${i+1}`);dup.addEventListener('click',()=>{const c={...structuredClone(w),id:newWorkflowId(),name:(w.name||'')+' (copy)'};v.wf.splice(i+1,0,c);nextFocus=()=>cardHeading(c.id);changed(true);});
  const rm=fk(el('button','Remove','quiet'),'rm');rm.type='button';rm.setAttribute('aria-label',`Remove workflow ${i+1}`);rm.addEventListener('click',()=>{if(!confirm(`Remove “${w.name||'this workflow'}”?`))return;v.wf.splice(i,1);const next=v.wf[i]||v.wf[i-1];nextFocus=()=>next?cardHeading(next.id):wrap.querySelector('[data-field="wf"]');if(v.star===w.id)delete v.star;if(Array.isArray(v.order)){v.order=v.order.filter(x=>x!==w.id);if(!v.order.length)delete v.order;}changed(true);});
  head.append(dup,rm);box.append(head);
  const fields=wfFieldsFor(t,w,v),req=fields.filter(f=>typeof f.req==='function'?f.req(t,w):f.req),opt=fields.filter(f=>!req.includes(f));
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
  const t=typeOf(v);sWf.replaceChildren(h3('3. Your workflows'));sWf.hidden=!v.c1;if(!v.c1)return;
  sWf.append(el('p',`List every recurring piece of work you'd like help with: three or more gives the strongest plan, and there is no limit. The top ${FULL_PLANS} get full plans; the rest are ranked. Count how often in total across everyone, not per person.`,'muted'));
  const lib=el('div',null,'iv2-chips iv2-starters');lib.append(el('span','Quick add: ','muted'));
  for(const s of STARTERS[t]||STARTERS.unknown){const b=fk(el('button','+ '+s,'iv2-chip'),'starter:'+s);b.type='button';b.addEventListener('click',()=>{addCard(s);changed(true);});lib.append(b);}
  for(const s of trade?trade.starters():[]){const b=fk(el('button',null,'iv2-chip'),'tstarter:'+s.name);b.type='button';b.append(el('span','+ '+s.name),el('small',s.tag));b.addEventListener('click',()=>{addCard(s.name);changed(true);});lib.append(b);}
  sWf.append(lib);
  const paste=el('details',null,'iv2-paste');paste.append(el('summary','Paste a list (one per line)'));const ta=el('textarea');ta.rows=4;ta.setAttribute('aria-label','Workflows, one per line');const go=fk(el('button','Add these','quiet'),'paste');go.type='button';go.addEventListener('click',()=>{const lines=ta.value.split(/\n+/).map(s=>s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/,'').trim()).filter(Boolean);for(const l of lines)addCard(l);ta.value='';changed(true);});paste.append(ta,el('p',NOTE_REMINDER,'iv2-reminder'),go);sWf.append(paste);
  (v.wf||[]).forEach((w,i)=>sWf.append(card(w,i)));
  const add=fk(el('button','+ Add a workflow'),'addwf');add.type='button';add.dataset.field='wf';if(invalid.has('wf')){const err=el('p','Answer needed: add at least one workflow','iv2-error');err.id='iv2err-wf';sWf.append(err);add.setAttribute('aria-invalid','true');add.setAttribute('aria-describedby',err.id);}add.addEventListener('click',()=>{addCard();const id=v.wf[v.wf.length-1].id;nextFocus=()=>wrap.querySelector(`[data-wf="${CSS.escape(id)}"] .iv2-card-req ${FOCUSABLE}`);changed(true);});sWf.append(add,hoursLive);
 }
 // PD140: the optional Money and tools screen (step 4). Every field is optional; numbers only, no uploads.
 function drawMoney(){const t=typeOf(v);sMoney.replaceChildren(h3('4. Money and tools'));sMoney.hidden=!v.c1;if(!v.c1)return;
  sMoney.append(el('p','All optional, and “Not sure” is fine. Numbers only: never a statement, screenshot or account number.','muted'));
  for(const f of MONEY){if(!visibleFor(f,t)||!shown(f,v))continue;sMoney.append(top(f));}chapterize('money');}
 function drawEnd(){sEnd.replaceChildren(h3('5. Anything else'));sEnd.hidden=!v.c1;if(!v.c1)return;const tn=trade&&typeOf(v)!=='individual'?trade.note():null;if(tn)sEnd.append(tn);sEnd.append(top(FINAL_NOTES));}
 const ack=el('input');ack.type='checkbox';const consent=el('input');consent.type='checkbox';
 ack.addEventListener('change',()=>{if(ack.checked)v.ack=true;else delete v.ack;changed(false);});
 const save=el('button','Save and finish later','quiet'),submit=el('button','Submit for my Blueprint');save.type=submit.type='button';
 function drawReview(){
  sReview.replaceChildren(h3('6. Review and submit'));sReview.hidden=!v.c1;if(!v.c1)return;
  const ranked=rankWorkflows(v);
  if(ranked.length){
   const ol=el('ol',null,'iv2-ranked');
   ranked.forEach((r,i)=>{const li=el('li');li.append(el('span',`${r.name||'Unnamed workflow'} · ${r.measure?'hours: '+MEASURE:r.hours+' h/week'}`),el('span',r.plan==='full'?'Full plan':'Ranked','iv2-badge is-'+r.plan));
    const star=fk(el('button',r.starred?'★ Most want gone':'☆ Star','quiet'),'star:'+r.id);star.type='button';star.setAttribute('aria-pressed',String(r.starred));star.addEventListener('click',()=>{if(v.star===r.id)delete v.star;else v.star=r.id;changed(true);});li.append(star);
    for(const [lab,d] of [['↑',-1],['↓',1]]){const b=fk(el('button',lab,'quiet'),`rk:${r.id}:${d}`);b.type='button';b.setAttribute('aria-label',`Move ${r.name||'workflow'} ${d<0?'up':'down'}`);b.disabled=i+d<0||i+d>=ranked.length;b.addEventListener('click',()=>{const ids=ranked.map(x=>x.id);[ids[i],ids[i+d]]=[ids[i+d],ids[i]];v.order=ids;changed(true);});li.append(b);}
    ol.append(li);});
   sReview.append(ol);
   if(Array.isArray(v.order)){const reset=fk(el('button','Go back to ranking by hours','quiet'),'reset');reset.type='button';reset.addEventListener('click',()=>{delete v.order;changed(true);});sReview.append(reset);}
  }
  const tot=totals(v);
  sReview.append(el('p',`About ${tot.hours_week} hours a week across your workflows.${tot.to_measure?` ${tot.to_measure} workflow${tot.to_measure===1?'':'s'} count 0 hours until you measure them in week 1.`:''}`+(tot.rate?` Valued at about $${tot.value_week_usd.toLocaleString('en-US')} a week${tot.annualised?` ($${tot.value_year_usd.toLocaleString('en-US')} a year)`:''} using ${tot.rate.source==='given'?'your hourly band':'the '+tot.rate.label}.`:' Shown as your time back, never dollars.'),'iv2-totals'));
  const ns=notSureList(v);
  if(ns.length){const d=el('details');d.append(el('summary',`${ns.length} “Not sure” answer${ns.length===1?'':'s'}: we plan around them and never guess hours up; fix any you can`));const ul=el('ul');for(const ref of ns){const li=el('li'),a=el('a',ref);a.href='#';a.addEventListener('click',e=>{e.preventDefault();focusField(ref);});li.append(a);ul.append(li);}d.append(ul);sReview.append(d);}
  if(topFiveNotSureShare(v)>0.4)sReview.append(el('p','Your top five workflows are mostly “Not sure”. Rough guesses for how often and how long make the plan much sharper.','intake-reminder intake-reminder-tip'));
  const hp=homePick(v);
  if(hp){const f=ALL_FIELDS.get(hp.field),opt=optionsFor(f,typeOf(v),v).find(x=>x.id===hp.home)||optionsFor(f,typeOf(v)).find(x=>x.id===hp.home);
   const d=el('div',null,'intake-reminder intake-reminder-tip iv2-home');d.append(el('strong','Your dashboard: '),document.createTextNode(opt?opt.label.replace(/ \(recommended\)$/,''):hp.home));
   if(hp.decided){d.append(el('p',hp.reason));d.append(fieldBox(f,typeOf(v),()=>v[f.id],x=>{if(x===undefined)delete v[f.id];else v[f.id]=x;},{ref:'review-'+f.id,compact:true}));}
   sReview.append(d);}
  for(const n of householdNotes(v))sReview.append(el('p',n,'intake-reminder intake-reminder-tip'));
  const tr=trade?trade.reviewReady():null;
  if(tr){const p=el('p',null,'intake-reminder intake-reminder-tip'),a=el('a',tr.text);a.href='#';a.addEventListener('click',e=>{e.preventDefault();trade.open(tr.key);nextFocus=()=>wrap.querySelector(`[data-trade="${CSS.escape(tr.key)}"] .iv2-trade-show`);redraw();});p.append(a);sReview.append(p);}
  if(phonePath(v))sReview.append(el('p',PHONE_PATH_LINE,'intake-reminder intake-reminder-tip'));
  if(peSubmitBlocked(typeOf(v),purchase.buying_for))sReview.append(el('p',PE_BLOCK_MESSAGE,'intake-reminder intake-reminder-privacy'));
  const missing=missingIntakeV2(v);
  if(missing.length){const d=el('div',null,'iv2-missing');d.id='iv2-missing';d.append(el('strong',`${missing.length} required answer${missing.length===1?'':'s'} left`));const ul=el('ul');for(const [ref,label] of showErrors?missing:missing.slice(0,12)){const li=el('li'),a=el('a',label);a.href='#';a.addEventListener('click',e=>{e.preventDefault();focusField(ref);});li.append(a);ul.append(li);}d.append(ul);if(!showErrors&&missing.length>12)d.append(el('p',`and ${missing.length-12} more; pressing Submit lists them all.`,'muted'));sReview.append(d);}
  sReview.append(el('p',NEXT_LINE,'intake-reminder intake-reminder-tip iv2-next'));
  sReview.append(el('p',ADVICE_LINE,'muted'));
  ack.checked=v.ack===true;const al=el('label',' '+SUBMIT_ACK,'intake-consent');al.prepend(ack);
  const cl=el('label',' I consent to AI processing of these answers for this assessment.','intake-consent');cl.prepend(consent);
  const bar=el('div',null,'intake-action-bar');bar.append(save,submit);
  sReview.append(al,cl,bar,status);
 }
 function refreshLive(){
  refreshLiveText();clearFixed();
  for(const w of v.wf||[]){const c=wrap.querySelector(`[data-wf="${CSS.escape(w.id)}"]`);if(!c)continue;c.querySelector('.iv2-card-hours').textContent=hoursText(w);const d=detailScore(v,w);c.querySelector('.iv2-detail').textContent=`${d.filled} of ${d.of} details added. ${WF_DETAIL_HINT}`;}
  drawReviewSoon();
 }
 let reviewTimer=null;function drawReviewSoon(){clearTimeout(reviewTimer);reviewTimer=setTimeout(()=>{if(isCurrent()&&!sReview.contains(document.activeElement)){drawReview();if(step==='review'&&!allParts&&v.c1)sReview.append(stepNav);}},400);}
 function draw(){if(showErrors)invalid=new Set(missingIntakeV2(v).map(([r])=>r));drawAbout();drawPack();drawWf();drawMoney();drawEnd();drawReview();refreshLiveText();if(trade){const b=trade.badge();tradeBadge.textContent=b;tradeBadge.hidden=!b;}coach?.refreshQuestions();drawSteps();}
 // A pick, add or remove redraws the form; focus comes back to the same control at the same place on screen.
 function redraw(){
  const a=pressed?.isConnected&&pressed.dataset.fk!==undefined?pressed:document.activeElement,k=a&&wrap.contains(a)?a.dataset.fk:undefined,scope=k!==undefined?a.closest('[data-field],[data-wf],[data-sec]'):null;
  const key=scope?{sel:scope.dataset.field!==undefined?`[data-field="${CSS.escape(scope.dataset.field)}"]`:scope.dataset.wf!==undefined?`[data-wf="${CSS.escape(scope.dataset.wf)}"]`:`[data-sec="${scope.dataset.sec}"]`,sec:a.closest('[data-sec]')?.dataset.sec,k,top:a.getBoundingClientRect().top}:null;
  const want=nextFocus;nextFocus=null;
  draw();
  let n=want?want():null;const keep=!n&&key;
  if(keep){const s=wrap.querySelector(key.sel),fkSel=`[data-fk="${CSS.escape(key.k)}"]`;n=s?(s.matches(fkSel)?s:s.querySelector(fkSel)):null;
   if(n&&n.disabled)n=n.parentElement.querySelector('button:not([disabled])');
   if(!n&&s)n=s.matches(FOCUSABLE)?s:s.querySelector(FOCUSABLE);
   if(!n)n=wrap.querySelector(`[data-sec="${key.sec}"] h3`);}
  if(!n)return;
  if(n.getAttribute('role')==='radio'){for(const b of n.parentElement.querySelectorAll('[role=radio]'))b.tabIndex=-1;n.tabIndex=0;}
  n.focus({preventScroll:true});
  if(keep&&n.dataset.fk===key.k){const dy=n.getBoundingClientRect().top-key.top;if(dy)window.scrollBy(0,dy);}else n.scrollIntoView({block:'nearest'});
 }
 function cardHeading(id){return wrap.querySelector(`[data-wf="${CSS.escape(id)}"] h4`);}
 function focusField(ref){
  const box=wrap.querySelector(`[data-field="${CSS.escape(ref)}"]`);if(!box)return false;
  const sec=box.closest('[data-sec]')?.dataset.sec,ch=box.closest('[data-ch]')?.dataset.ch;
  if(!allParts&&sec&&(sec!==step||(ch&&ch!==chapOf[sec]))){step=sec;if(ch)chapOf[sec]=ch;seen.add(sec);drawSteps();}
  const n=box.matches(FOCUSABLE)?box:box.querySelector(FOCUSABLE)||box.querySelector('input,button');
  if(!n)return false;n.focus({preventScroll:true});box.scrollIntoView({behavior:'smooth',block:box.getBoundingClientRect().height>innerHeight*0.6?'start':'center'});return true;
 }
 function refreshLiveText(){const tot=totals(v);hoursLive.textContent=(v.wf||[]).length?`${v.wf.length} workflow${v.wf.length===1?'':'s'} · about ${tot.hours_week} hours a week so far`:'';}

 async function write(final,{autosave=false,keepalive=false}={}){
  if(inFlight){if(!final)again=true;return false;}
  if(final){
   const missing=missingIntakeV2(v);
   if(missing.length){showErrors=true;draw();status.textContent=`${missing.length} required answer${missing.length===1?'':'s'} left. Each one says “Answer needed” and is linked in the list above.`;focusField(missing[0][0]);return false;}
   if(v.ack!==true){status.textContent='Tick the confirmation before submitting.';ack.focus();return false;}
   if(!consent.checked){status.textContent='Consent to AI processing before submitting.';consent.focus();return false;}
   if(peSubmitBlocked(typeOf(v),purchase.buying_for)){status.textContent=PE_BLOCK_MESSAGE;const b=wrap.querySelector('[data-field="buying_for"]');(b?.querySelector('input')||b)?.focus?.();return false;}
  }
  clearTimeout(timer);timer=null;const snap=JSON.stringify(v);inFlight=true;setBadge('saving','Saving…');if(!autosave)save.disabled=submit.disabled=true;
  try{
   const d=await request({revision,answers:{intake_version:2,v2:JSON.parse(snap)},submit:final,ai_consent:consent.checked},{keepalive});
   if(!isCurrent())return true;revision=d.revision;saved=snap;setBadge(isDirty()?'dirty':'saved',isDirty()?'Unsaved changes':'All changes saved');
   if(!autosave)status.textContent=final?'Submitted. SPRY will review your intake.':'Saved. Come back anytime to finish.';
   if(final){cleanup();await onSubmitted();}
   return true;
  }catch(e){if(isCurrent()){setBadge('error','Autosave paused — click Save');if(!autosave)status.textContent=named(e.message);}return false;}
  finally{inFlight=false;if(!autosave)save.disabled=submit.disabled=false;if(again&&isDirty()&&isCurrent()){again=false;changed(false);}}
 }
 // The server names a field by its code; the buyer reads the question instead.
 function named(m){const k=/^([a-z][a-z0-9_]*)(?:\[\d+\](?:\.\w+)?)?: /.exec(m||''),f=k&&ALL_FIELDS.get(k[1]);return f?`${fieldLabel(f,typeOf(v))}: ${m.slice(k[0].length)}`:m;}
 save.addEventListener('click',()=>write(false));submit.addEventListener('click',()=>write(true));
 function cleanup(){clearTimeout(timer);window.removeEventListener('mouseup',onUp,true);clearTimeout(reviewTimer);trade?.cleanup();window.removeEventListener('beforeunload',onUnload);document.removeEventListener('visibilitychange',onHide);}

 const layout=el('div',null,'intake-layout');
 const coach=coachFactory?coachFactory({
  onToggleCollapse:c=>layout.classList.toggle('is-coach-collapsed',c),
  getScopeContext:()=>({automation_scope:TYPE_SCOPE[typeOf(v)]||'',buyer_family:typeOf(v),tracks:[]}),
  getQuestionList:()=>[...CORE,...(PACKS[typeOf(v)]||[]),PACK_NOTES,...MONEY,FINAL_NOTES].filter(f=>TEXT_KINDS.has(f.kind)&&visibleFor(f,typeOf(v))).map(f=>[f.id,fieldLabel(f,typeOf(v))]),
  getAnswer:k=>typeof v[k]==='string'?v[k]:'',
  getUnansweredKeys:()=>missingIntakeV2(v).map(([k])=>k).filter(k=>!k.startsWith('wf')),
  getAnswerContext:()=>answerContext(v),
  onInsertDraft:(k,draft,{undo=false}={})=>{const f=[...CORE,...MONEY,...Object.values(PACKS).flat(),PACK_NOTES,FINAL_NOTES].find(x=>x.id===k);if(!f||!TEXT_KINDS.has(f.kind))return;v[k]=String(draft).slice(0,f.max||2000);if(undo)unsuggest(k);else v.suggested=[...new Set([...(Array.isArray(v.suggested)?v.suggested:[]),k])];changed(true);wrap.querySelector(`[data-field="${CSS.escape(k)}"] textarea, [data-field="${CSS.escape(k)}"] input`)?.focus();}
 }):null;

 // Her ask (19 Dec 2026): "this scroll is so long … its supposed to be an elevated experience wortth $1500". The
 // intake is a guided flow: one part per screen, a progress rail at the top, Back and Continue at the foot. Every part
 // is still drawn (so a missing-answer link, the coach and Submit's checks reach any field); the others are only hidden.
 // "Show every part on one page" brings back the single page for buyers who prefer to scroll.
 const STEPS=[['about','About you'],['pack','Your situation'],['wf','Your workflows'],['money','Money and tools'],['end','Anything else'],['review','Review and submit']];
 const SECS={about:sAbout,pack:sPack,wf:sWf,money:sMoney,end:sEnd,review:sReview};
 let step='about',allParts=false;const seen=new Set(['about']);
 const rail=el('ol',null,'iv2-rail');rail.setAttribute('aria-label','Intake parts');
 const allBtn=fk(el('button','Show every part on one page','quiet iv2-all'),'allparts');allBtn.type='button';
 allBtn.addEventListener('click',()=>{allParts=!allParts;drawSteps();(allParts?wrap:SECS[step].querySelector('h3'))?.focus?.({preventScroll:true});});
 const stepNav=el('div',null,'iv2-stepnav');
 function missingBySec(){const n={};for(const [ref] of missingIntakeV2(v)){const s=wrap.querySelector(`[data-field="${CSS.escape(ref)}"]`)?.closest('[data-sec]')?.dataset.sec||(ref.startsWith('wf')?'wf':null);if(s)n[s]=(n[s]||0)+1;}return n;}
 function goChap(k,c){chapOf[k]=c;go(k,{chapter:true});}
 function go(k,{focus=true,last=false,chapter=false}={}){if(SEC_CHAPTERS[k]&&!chapter)chapOf[k]=last?chapters(k).at(-1)||firstCh(k):firstCh(k);step=k;seen.add(k);drawSteps();if(isDirty()&&!inFlight){clearTimeout(timer);void write(false,{autosave:true});}
  if(focus){wrap.scrollIntoView({block:'start'});const h=SEC_CHAPTERS[k]&&chapOf[k]!==firstCh(k)?SECS[k].querySelector(`[data-ch="${chapOf[k]}"] h4`):SECS[k].querySelector('h3');h?.focus({preventScroll:true});}}
 function drawSteps(){
  const on=!!v.c1;if(!on){step='about';allParts=false;}
  const multi=on&&!allParts,miss=on?missingBySec():{},i=STEPS.findIndex(([k])=>k===step);
  rail.hidden=allBtn.hidden=!on;allBtn.textContent=allParts?'Show one part at a time':'Show every part on one page';
  rail.replaceChildren(...STEPS.map(([k,label],j)=>{const li=el('li',null,'iv2-step');const b=fk(el('button',null,'iv2-step-btn'),'step:'+k);b.type='button';
   const done=seen.has(k)&&k!==step&&!miss[k]&&k!=='review';li.classList.toggle('is-current',multi&&k===step);li.classList.toggle('is-done',done);
   const chN=multi&&step===k?chapters(k):[],chLabel=chN.length>1?`${label} · ${Math.max(0,chN.indexOf(chapOf[k]))+1} of ${chN.length}`:label;b.append(el('span',done?'✓':String(j+1),'iv2-step-n'),el('span',chLabel,'iv2-step-label'));
   if(multi&&k===step)b.setAttribute('aria-current','step');
   b.setAttribute('aria-label',`Part ${j+1} of ${STEPS.length}: ${label}${done?', done':miss[k]&&seen.has(k)?`, ${miss[k]} answer${miss[k]===1?'':'s'} needed`:''}`);
   b.addEventListener('click',()=>{if(allParts){focusSec(k);return;}go(k);});li.append(b);return li;}));
  for(const [k,s] of Object.entries(SECS))s.classList.toggle('is-off',multi&&k!==step);
  for(const k of Object.keys(SEC_CHAPTERS)){const cs=chapters(k),c=cs[Math.max(0,cs.indexOf(chapOf[k]))];for(const b of SECS[k].querySelectorAll(':scope > .iv2-chapter'))b.classList.toggle('is-off',multi&&b.dataset.ch!==c);}
  const chs=chapters(step),ci=Math.max(0,chs.indexOf(chapOf[step]));
  intro.hidden=multi&&(step!=='about'||chs[ci]!=='you');
  stepNav.replaceChildren();if(!multi){stepNav.remove();return;}
  const inSec=chs.length>1,title=c=>SEC_CHAPTERS[step]?.find(x=>x[0]===c)?.[1];
  const prev=inSec&&ci>0?{label:title(chs[ci-1]),run:()=>goChap(step,chs[ci-1])}:STEPS[i-1]?{run:()=>go(STEPS[i-1][0],{last:true})}:null;
  const next=inSec&&ci<chs.length-1?{label:title(chs[ci+1]),run:()=>goChap(step,chs[ci+1])}:STEPS[i+1]?{label:STEPS[i+1][1],run:()=>go(STEPS[i+1][0])}:null;
  if(prev){const b=fk(el('button','← Back','quiet'),'back');b.type='button';b.addEventListener('click',prev.run);stepNav.append(b);}
  const per=STEPS.map(([k])=>Math.max(chapters(k).length,1)),nAt=per.slice(0,i).reduce((a,b)=>a+b,0)+ci+1,nAll=per.reduce((a,b)=>a+b,0);stepNav.append(el('span',`Step ${nAt} of ${nAll}`,'iv2-stepnav-count'));
  if(next){const b=fk(el('button',`Continue: ${next.label}`,'cta'),'next');b.type='button';b.addEventListener('click',next.run);stepNav.append(b);}
  SECS[step].append(stepNav);
 }
 function focusSec(k){const h=SECS[k].querySelector('h3');h?.focus({preventScroll:true});SECS[k].scrollIntoView({behavior:'smooth',block:'start'});}
 // The first screen: a calm welcome. The data warning and the AI-planning line stay in full, on screen, before the
 // first answer (legal floor); they are set as quiet notes, never hidden behind a click.
 const intro=el('div',null,'iv2-welcome');
 const tip=el('p',null,'iv2-welcome-lede');tip.append(document.createTextNode(FIRST_SCREEN_TIME));
 const notes=el('div',null,'iv2-fine');
 const warn=el('p');warn.append(el('strong','Before you start: '),document.createTextNode(FIRST_SCREEN_WARNING));
 const advice=el('p');advice.append(el('strong','Please note: '),document.createTextNode(AI_PLANNING_LINE));
 notes.append(warn,advice);intro.append(el('p','Your Blueprint intake','eyebrow'),el('h3','Tell us how your work really runs.','iv2-welcome-title'),tip,notes);
 const head=el('div',null,'iv2-head');const headRow=el('div',null,'iv2-head-row');headRow.append(badge,allBtn);head.append(rail,headRow);if(trade)headRow.append(tradeBadge,tradeLive);
 if(coach){const t=el('button','Open Alex (Intake Coach)','quiet intake-coach-open-btn');t.type='button';t.addEventListener('click',()=>coach.toggle());headRow.append(t);}
 if(fromV1)wrap.append(el('p','We moved your earlier answers into this new form. Your workflows are listed as cards and your other answers are in “Anything else”; please check each part.','intake-reminder intake-reminder-tip'));
 const form=el('form',null,'intake-form');form.addEventListener('submit',e=>e.preventDefault());form.append(sAbout,sPack,sWf,sMoney,sEnd,sReview);
 if(!coach)layout.classList.add('is-coach-collapsed');layout.append(form);if(coach)layout.append(coach.element);
 wrap.append(intro,head,layout);root.append(wrap);draw();
 return {controller:{isDirty,saveNow:async(o={})=>{clearTimeout(timer);if(!isDirty())return true;return write(false,{autosave:true,keepalive:!!o.keepalive});},cleanup},getRevision:()=>revision,setBusy:b=>{save.disabled=submit.disabled=b;},getIntake:()=>v};
}
