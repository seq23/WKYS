import {renderBlueprint,plainDate} from './blueprint-view.js';
import {intakeQuestions,modules,missingIntake,missingScopeSelection,scopes,buyers,buyerGuides,allowedIntakeKeys,scopedQuestions,optionalIntakeQuestions,usesBusinessFinancialModel} from './assessment-questions.js';
import {financialFields,inspectFinancialInputs,scopedFinancialFields,inspectScopedFinancialInputs,isScopedFinancialField} from './assessment-financial.js';
import {buildIntakeSteps,intakeProgress,findStepIndexForKey} from './intake-steps.js';
import {createIntakeCoach} from './intake-coach.js';
const el=(t,v,c)=>{const n=document.createElement(t);if(v!==undefined)n.textContent=v;if(c)n.className=c;return n;};
// Plain words for the Blueprint's stored status (spry_assessments.status: intake, submitted, review, published).
const BLUEPRINT_STATUS=Object.freeze({intake:'Waiting for your intake answers',submitted:'Intake received, Blueprint in preparation',review:'In final review',published:'Ready'});
const TRACK_LABELS=Object.freeze({business:'Business operations',build:'Software & product build',studio:'Content & studio',personal:'Personal & household'});
let activeIntakeController=null;
export function hasUnsavedIntake(){return !!activeIntakeController?.isDirty();}
export async function saveIntakeNow(opts){return activeIntakeController?activeIntakeController.saveNow(opts):true;}
export async function funnelRequest(token,path,body,opts={}){const r=await fetch('/api/funnel/'+path,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',...(opts.keepalive?{keepalive:true}:{})});let d;try{d=await r.json()}catch{throw Error('Assessment service unavailable.');}if(!r.ok){const e=Error(d.error||'Request failed.');e.status=r.status;throw e;}return d;}
export function resetAssessment(){if(activeIntakeController){activeIntakeController.cleanup();activeIntakeController=null;}const root=document.getElementById('assessment-panel');root.hidden=true;root.classList.remove('has-blueprint','has-intake');root.replaceChildren();}
export async function renderAssessment(token,id,tier,isCurrent){const root=document.getElementById('assessment-panel');resetAssessment();let a;try{a=await funnelRequest(token,'assessment?client='+encodeURIComponent(id));}catch(e){if(!isCurrent())return;if(tier==='assessment'){root.hidden=false;root.append(el('p',e.message));}else if(tier==='implementation'&&e.status===404){root.hidden=false;root.append(el('h2','Your Transformation agreement'));await renderSignedArchives(root,token,id,isCurrent);
 if(isCurrent()){const panel=el('section');root.append(panel);void import('./conversion-measurement.js').then(({renderFeedback})=>renderFeedback(panel,token,id,isCurrent)).catch(()=>{});}if(isCurrent())await renderKickoff(root,token,id,isCurrent);}return;}if(!isCurrent())return;root.hidden=false;root.append(el('h2','Your SPRY AI Blueprint'),el('p','Status: '+(BLUEPRINT_STATUS[a.status]||'In progress')));if(tier==='implementation')await renderKickoff(root,token,id,isCurrent);if(!isCurrent())return;if(tier==='assessment'||tier==='implementation'){const receipt=el('button','Download your Blueprint agreement'),receiptStatus=el('p');receipt.type='button';receiptStatus.setAttribute('role','status');receipt.addEventListener('click',async()=>{receipt.disabled=true;try{const r=await funnelRequest(token,'assessment/agreement?client='+encodeURIComponent(id));if(!isCurrent())return;const content=['SPRY assessment agreement receipt','Receipt: '+r.receipt_id,'Order: '+r.order_id,'Version: '+r.version,'Accepted: '+r.accepted_at,'Signer: '+r.signer_name+' ('+r.signer_email+')','Agreement SHA-256: '+r.sha256,'',r.body].join('\n');const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));const link=el('a');link.href=url;link.download='SPRY-assessment-agreement.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);receiptStatus.textContent='Agreement receipt prepared.';}catch(e){if(isCurrent())receiptStatus.textContent=e.status===404?'No agreement receipt is available for this account.':e.message;}finally{receipt.disabled=false;}});root.append(receipt,receiptStatus);}if(typeof a.service_email_opt_out==='boolean'){const pref=el('button',a.service_email_opt_out?'Enable optional service reminders':'Stop optional service reminders');pref.className='text-button';const status=el('p');pref.addEventListener('click',async()=>{pref.disabled=true;try{await funnelRequest(token,'email-preference',{client_id:id,opt_out:!a.service_email_opt_out});if(isCurrent())await renderAssessment(token,id,tier,isCurrent);}catch(e){status.textContent=e.message;pref.disabled=false;}});root.append(pref,status);}if(a.status==='intake'){
 root.classList.add('has-intake');
 let answers={...a.answers},revision=a.revision,savedAnswers=JSON.stringify(answers),activeStep=0;
 let autosaveTimer=null,savingInFlight=false,pendingResave=false;
 const inputByKey=new Map();

 // Prominent always-visible reminders in intake header
 const reminders=el('div');reminders.className='intake-reminders';
 const thoroughBox=el('div');thoroughBox.className='intake-reminder intake-reminder-tip';
 thoroughBox.append(el('strong','Get the strongest Blueprint: '),document.createTextNode("The more specific and thorough your answers, the stronger and more tailored your $1,500 Blueprint will be. Rough estimates are totally fine — just don't skip details."));
 const privacyBox=el('div');privacyBox.className='intake-reminder intake-reminder-privacy';
 privacyBox.append(el('strong','Privacy reminder: '),document.createTextNode("Do not include real customer names, personal data, passwords, API keys, or confidential third-party numbers. Use aliases (e.g., 'Client A', 'Venture 1') and rough estimates."));
 reminders.append(thoroughBox,privacyBox);

 // Visual progress bar + clickable 5-step pills
 const progressWrap=el('div');progressWrap.className='intake-progress';
 const progressHead=el('div');progressHead.className='intake-progress-head';
 const progressPct=el('strong','0% complete');progressPct.className='intake-progress-pct';
 const progressCounts=el('span','0 of 0 required questions answered');progressCounts.className='intake-progress-counts';
 const saveBadge=el('span','All changes saved');saveBadge.className='autosave-badge is-saved';saveBadge.setAttribute('role','status');saveBadge.setAttribute('aria-live','polite');
 const coachQuickToggle=el('button','Open Alex (Intake Coach)');coachQuickToggle.type='button';coachQuickToggle.className='quiet intake-coach-open-btn';
 progressHead.append(progressPct,progressCounts,saveBadge,coachQuickToggle);
 const progressTrack=el('div');progressTrack.className='intake-progress-track';
 const progressFill=el('div');progressFill.className='intake-progress-fill';
 progressTrack.append(progressFill);
 const stepPills=el('nav');stepPills.className='intake-steps';stepPills.setAttribute('aria-label','Intake steps');
 progressWrap.append(progressHead,progressTrack,stepPills);

 function isDirty(){return JSON.stringify(answers)!==savedAnswers;}
 function setSaveBadge(state,text){
  saveBadge.className='autosave-badge is-'+state;
  saveBadge.textContent=text;
 }
 function markDirty(){
  if(!isDirty()){
   clearTimeout(autosaveTimer);autosaveTimer=null;
   if(!savingInFlight)setSaveBadge('saved','All changes saved');
   return;
  }
  if(!savingInFlight)setSaveBadge('dirty','Unsaved changes');
  clearTimeout(autosaveTimer);
  autosaveTimer=setTimeout(()=>{
   autosaveTimer=null;
   if(isDirty()&&isCurrent())write(false,{autosave:true});
  },2500);
 }

 const onBeforeUnload=e=>{
  if(isDirty()){e.preventDefault();e.returnValue='';}
 };
 const onVisibilityChange=()=>{
  if(document.visibilityState==='hidden'&&isDirty()&&isCurrent()){
   clearTimeout(autosaveTimer);autosaveTimer=null;
   void write(false,{autosave:true,keepalive:true});
  }
 };
 window.addEventListener('beforeunload',onBeforeUnload);
 document.addEventListener('visibilitychange',onVisibilityChange);
 activeIntakeController={
  isDirty,
  saveNow:async(opts={})=>{
   clearTimeout(autosaveTimer);autosaveTimer=null;
   if(!isDirty())return true;
   return write(false,{autosave:true,keepalive:!!opts.keepalive});
  },
  cleanup:()=>{
   clearTimeout(autosaveTimer);autosaveTimer=null;
   window.removeEventListener('beforeunload',onBeforeUnload);
   document.removeEventListener('visibilitychange',onVisibilityChange);
  }
 };

 const form=el('form'),status=el('p'),tracks=el('fieldset');
 form.className='intake-form';
 status.className='intake-status';status.setAttribute('role','status');
 tracks.append(el('legend','Select your areas of interest'));
 for(const [k] of Object.entries(modules)){
  const label=el('label',TRACK_LABELS[k]||k),check=el('input');
  check.type='checkbox';
  check.checked=(answers.tracks||[]).includes(k);
  check.addEventListener('change',()=>{
   const s=new Set(answers.tracks||[]);
   check.checked?s.add(k):s.delete(k);
   answers.tracks=[...s];
   markDirty();
   draw();
  });
  label.prepend(check);
  tracks.append(label);
 }
 inputByKey.set('tracks',tracks.querySelector('input'));
 const scopePanel=el('fieldset');
 scopePanel.append(el('legend','Choose the scope of your Blueprint'),el('p','One bounded priority workflow set. Use aliases and redacted summaries; never include passwords, tokens or sensitive personal records.'));
 const scopeSelect=el('select'),roleSelect=el('select');
 function options(select,items,selected,placeholder){
  const empty=el('option',placeholder);empty.value='';select.append(empty);
  for(const [key,label] of Object.entries(items)){const opt=el('option',label);opt.value=key;select.append(opt);}
  select.value=selected||'';
 }
 options(scopeSelect,scopes,answers.automation_scope,'Choose scope');
 options(roleSelect,buyers,answers.buyer_family,'Choose role');
 const sl=el('label','Automation scope'),rl=el('label','Your role');
 sl.append(scopeSelect);rl.append(roleSelect);
 const roleGuide=el('div');roleGuide.id='role-guide-preview';roleGuide.className='role-guide-preview';roleGuide.setAttribute('aria-live','polite');roleGuide.hidden=true;
 const roleGuideHeading=el('strong','');roleGuideHeading.className='role-guide-heading';
 const roleGuideTailored=el('p','');roleGuideTailored.className='role-guide-tailored';
 const roleGuideCompare=el('p','');roleGuideCompare.className='role-guide-compare';
 const roleGuideCompareLabel=el('strong','Typical alternative: ');
 const roleGuideCompareText=document.createTextNode('');
 roleGuideCompare.append(roleGuideCompareLabel,roleGuideCompareText);
 roleGuide.append(roleGuideHeading,roleGuideTailored,roleGuideCompare);
 function updateRoleGuide(){
  const key=roleSelect.value;
  const guide=key&&Object.hasOwn(buyerGuides,key)?buyerGuides[key]:null;
  if(!guide){roleGuide.hidden=true;return;}
  roleGuideHeading.textContent='What your $1,500 Blueprint tailors for '+(buyers[key]||'your role')+':';
  roleGuideTailored.textContent=guide.tailored;
  roleGuideCompareText.textContent=guide.compares_to;
  roleGuide.hidden=false;
 }
 scopePanel.append(sl,rl,roleGuide);
 updateRoleGuide();
 inputByKey.set('automation_scope',scopeSelect);
 inputByKey.set('buyer_family',roleSelect);

 const step2Fields=el('div'),step3Fields=el('div'),step4Fields=el('div');

 const customerContext=el('fieldset'),customerNotesLabel=el('label','Anything else you want us to know?'),customerNotes=el('textarea');
 customerContext.append(el('legend','Your priorities, in your own words'),el('p','Optional. Tell us what matters most, a constraint we missed, or anything you want the Blueprint team to understand. Use redacted summaries: no passwords, API keys, medical records, confidential third-party information or other secrets. This helps shape recommendations but does not expand the purchased scope or authorize actions.'));
 customerNotes.id='assessment-customer-notes';customerNotes.name='customer_notes';customerNotes.rows=6;customerNotes.maxLength=4000;customerNotes.placeholder='For example: I care more about reducing manual handoffs than adding AI tools. Our team must be able to maintain the system without outside support.';customerNotes.value=answers.customer_notes||'';
 customerNotes.addEventListener('input',()=>{answers.customer_notes=customerNotes.value;markDirty();});
 customerNotesLabel.htmlFor=customerNotes.id;
 const notesAskBtn=el('button','Ask Alex to help with this question');notesAskBtn.type='button';notesAskBtn.className='ask-alex-btn';
 notesAskBtn.addEventListener('click',()=>coach.focusQuestion('customer_notes','What matters most to you, and what else should we know?'));
 const notesHead=el('div');notesHead.className='intake-q-head';notesHead.append(customerNotesLabel,notesAskBtn);
 customerContext.append(notesHead,customerNotes);
 inputByKey.set('customer_notes',customerNotes);

 const financial=el('fieldset');
 function drawFinancial(){
  financial.replaceChildren();
  financial.append(el('legend','Optional scope economics'),el('p','Enter rough estimates if known; leave unknown values blank. Personal time is never monetized. For multiple ventures use either the business-set estimates OR the two separate venture sets, not both. Do not double count shared costs or hours.'));
  for(const field of [...(usesBusinessFinancialModel(answers)?financialFields:[]),...scopedFinancialFields(answers)]){
   const label=el('label',field.label+' ('+field.unit+')'),input=el('input'),help=el('small',field.help);
   input.type='text';input.inputMode='decimal';input.maxLength=24;input.value=answers[field.key]||'';input.id='assessment-'+field.key;
   help.id=input.id+'-help';input.setAttribute('aria-describedby',help.id);
   input.addEventListener('input',()=>{answers[field.key]=input.value;markDirty();});
   label.append(input,help);financial.append(label);
   inputByKey.set(field.key,input);
  }
 }

 const reviewBox=el('div');reviewBox.className='intake-review-box';
 const consent=el('input');consent.type='checkbox';
 const cl=el('label',' I consent to AI processing of these answers for this assessment. Do not include credentials or confidential third-party data.');
 cl.className='intake-consent';
 cl.prepend(consent);

 // Build 5 step sections
 const stepSections=[0,1,2,3,4].map(()=>{const s=el('section');s.className='intake-step-panel';return s;});
 const stepHeaders=stepSections.map(s=>{
  const h=el('div');h.className='intake-step-head';
  const title=el('h3','');const desc=el('p','');desc.className='muted';
  h.append(title,desc);s.append(h);
  return {title,desc};
 });
 stepSections[0].append(scopePanel,tracks);
 stepSections[1].append(step2Fields);
 stepSections[2].append(step3Fields);
 stepSections[3].append(step4Fields,customerContext);
 stepSections[4].append(financial,reviewBox,cl);

 // Step navigation & persistent Save / Submit bar
 const navBar=el('div');navBar.className='intake-step-nav';
 const prevBtn=el('button','← Previous step'),nextBtn=el('button','Next step →');
 prevBtn.type='button';prevBtn.className='quiet';nextBtn.type='button';
 const stepCounter=el('span','Step 1 of 5');stepCounter.className='intake-step-counter';
 navBar.append(prevBtn,stepCounter,nextBtn);

 const actionBar=el('div');actionBar.className='intake-actions';
 const save=el('button','Save and resume later'),submit=el('button','Submit for review');
 save.type='button';submit.type='button';save.className='quiet';submit.hidden=true;
 actionBar.append(save,submit);

 function getCoachQuestions(){
  return [...intakeQuestions(answers),...optionalIntakeQuestions(answers)].filter(([k])=>k!=='automation_scope'&&k!=='buyer_family');
 }

 function getUnansweredKeys(){
  return missingIntake(answers).map(([k])=>k).filter(k=>k!=='tracks'&&k!=='automation_scope'&&k!=='buyer_family');
 }

 function setActiveStep(idx){
  activeStep=Math.max(0,Math.min(4,idx));
  stepSections.forEach((sec,i)=>{sec.hidden=i!==activeStep;});
  prevBtn.disabled=activeStep===0;
  nextBtn.hidden=activeStep===4;
  submit.hidden=activeStep!==4;
  stepCounter.textContent='Step '+(activeStep+1)+' of 5';
  showProgress();
 }

 function renderQuestionBlock(container,list){
  container.replaceChildren();
  for(const [k,q] of list){
   if(k==='automation_scope'||k==='buyer_family'||k==='customer_notes')continue;
   const wrap=el('div');wrap.className='intake-q';
   const head=el('div');head.className='intake-q-head';
   const lbl=el('label',q);lbl.htmlFor='assessment-q-'+k;
   const askBtn=el('button','Ask Alex to help with this question');
   askBtn.type='button';askBtn.className='ask-alex-btn';
   askBtn.addEventListener('click',()=>coach.focusQuestion(k,q));
   head.append(lbl,askBtn);
   const n=el('textarea');n.id='assessment-q-'+k;n.rows=3;n.maxLength=4000;n.value=answers[k]||'';
   n.addEventListener('input',()=>{answers[k]=n.value;markDirty();showProgress();});
   inputByKey.set(k,n);
   wrap.append(head,n);
   container.append(wrap);
  }
 }

 function renderReviewSummary(steps){
  reviewBox.replaceChildren();
  const seen=new Set();
  const missingItems=[];
  for(const [k,q] of [...missingScopeSelection(answers),...missingIntake(answers)]){
   if(seen.has(k))continue;
   seen.add(k);
   const stepIdx=findStepIndexForKey(steps,k);
   const shortLabel=k==='automation_scope'?'Automation scope':k==='buyer_family'?'Your role':k==='tracks'?'Areas of interest':(q.length>72?q.slice(0,69)+'…':q);
   missingItems.push({key:k,stepIdx,label:'Step '+(stepIdx+1)+': '+shortLabel});
  }
  if(!missingItems.length){
   reviewBox.className='intake-review-box is-ready';
   reviewBox.append(el('strong','All required questions answered.'),el('p','Confirm AI processing consent below and click Submit for review when you are ready.','muted'));
   return;
  }
  reviewBox.className='intake-review-box is-missing';
  reviewBox.append(el('strong',missingItems.length+' required '+(missingItems.length===1?'item':'items')+' left before submitting:'));
  const list=el('div');list.className='intake-missing-list';
  for(const item of missingItems){
   const jump=el('button',item.label+' →','quiet intake-missing-jump');
   jump.type='button';
   jump.addEventListener('click',()=>{
    setActiveStep(item.stepIdx);
    const field=inputByKey.get(item.key);
    if(field){field.focus();field.scrollIntoView({behavior:'smooth',block:'center'});}
   });
   list.append(jump);
  }
  reviewBox.append(list);
 }

 function showProgress(){
  const prog=intakeProgress(answers);
  progressPct.textContent=prog.percent+'% complete';
  progressCounts.textContent=prog.answeredRequired+' of '+prog.totalRequired+' required questions answered';
  progressFill.style.width=prog.percent+'%';
  stepPills.replaceChildren();
  prog.steps.forEach((step,i)=>{
   const ps=prog.perStep[i];
   const pill=el('button');pill.type='button';
   pill.className='intake-step-pill'+(i===activeStep?' is-active':'')+(ps.complete?' is-complete':'');
   if(i===activeStep)pill.setAttribute('aria-current','step');
   const badge=ps.total>0?(ps.complete?'✓':ps.answered+'/'+ps.total):'Optional';
   pill.append(el('span',String(step.number),'pill-num'),el('span',step.shortTitle,'pill-title'),el('span',badge,'pill-badge'));
   pill.addEventListener('click',()=>setActiveStep(i));
   stepPills.append(pill);
  });
  renderReviewSummary(prog.steps);
  if(!status.textContent||/required questions answered\.$/.test(status.textContent)){
   status.textContent=prog.answeredRequired+' of '+prog.totalRequired+' required questions answered.';
  }
 }

 function draw(){
  const steps=buildIntakeSteps(answers);
  steps.forEach((s,i)=>{
   stepHeaders[i].title.textContent='Step '+s.number+': '+s.title;
   stepHeaders[i].desc.textContent=s.description;
  });
  renderQuestionBlock(step2Fields,steps[1].questions);
  renderQuestionBlock(step3Fields,steps[2].questions);
  renderQuestionBlock(step4Fields,steps[3].questions);
  if(steps[3].questions.length===0){
   const note=el('p','Select an automation scope in Step 1 to see optional customization discovery questions, or use the box below to share your priorities in your own words.');
   note.className='muted';
   step4Fields.append(note);
  }
  drawFinancial();
  coach.refreshQuestions();
  showProgress();
 }

 const layout=el('div');layout.className='intake-layout';
 const coach=createIntakeCoach({
  token,
  clientId:id,
  funnelRequest,
  getScopeContext:()=>({automation_scope:answers.automation_scope||'',buyer_family:answers.buyer_family||'',tracks:answers.tracks||[]}),
  getQuestionList:getCoachQuestions,
  getAnswer:k=>answers[k]||'',
  getUnansweredKeys,
  onInsertDraft:(key,draft)=>{
   answers[key]=draft;
   const steps=buildIntakeSteps(answers);
   const targetIdx=findStepIndexForKey(steps,key);
   setActiveStep(targetIdx);
   const field=inputByKey.get(key);
   if(field){
    field.value=draft;
    field.focus();
    field.scrollIntoView({behavior:'smooth',block:'center'});
   }
   markDirty();
   showProgress();
  },
  onToggleCollapse:isCollapsed=>{
   layout.classList.toggle('is-coach-collapsed',isCollapsed);
   coachQuickToggle.textContent=isCollapsed?'Open Alex (Intake Coach)':'Hide Alex (Intake Coach)';
  },
  isCurrent
 });
 coachQuickToggle.addEventListener('click',()=>coach.toggle());

 scopeSelect.addEventListener('change',()=>{
  const previous=answers.automation_scope;
  const discardFinance=previous!==scopeSelect.value&&[...financialFields,...scopedFinancialFields(answers)].some(f=>String(answers[f.key]||'').trim());
  if((previous&&previous!==scopeSelect.value||discardFinance)&&!confirm('Changing scope clears previous scope-specific answers'+(discardFinance?' and business financial estimates':'')+'. Common answers remain. Continue?')){scopeSelect.value=previous||'';return;}
  if(previous&&previous!==scopeSelect.value)for(const [key] of [...scopedQuestions(answers),...optionalIntakeQuestions(answers)])if(key!=='automation_scope'&&key!=='buyer_family'&&key!=='customer_notes')delete answers[key];
  if(previous!==scopeSelect.value)for(const k of Object.keys(answers))if(isScopedFinancialField(k)||financialFields.some(f=>f.key===k))delete answers[k];
  if(scopeSelect.value)answers.automation_scope=scopeSelect.value;else delete answers.automation_scope;
  const allowed=allowedIntakeKeys(answers);
  for(const key of Object.keys(answers))if(key!=='tracks'&&key!=='buyer_family'&&!allowed.has(key)&&!financialFields.some(f=>f.key===key)&&!scopedFinancialFields(answers).some(f=>f.key===key))delete answers[key];
  if(roleSelect.value)answers.buyer_family=roleSelect.value;
  markDirty();
  draw();
 });
 roleSelect.addEventListener('change',()=>{
  if(roleSelect.value)answers.buyer_family=roleSelect.value;
  else delete answers.buyer_family;
  updateRoleGuide();
  markDirty();
  draw();
 });

 prevBtn.addEventListener('click',()=>setActiveStep(activeStep-1));
 nextBtn.addEventListener('click',()=>setActiveStep(activeStep+1));

 async function write(final,{autosave=false,keepalive=false}={}){
  if(savingInFlight){
   if(!final){pendingResave=true;return false;}
   return false;
  }
  const model=inspectFinancialInputs(answers),scoped=inspectScopedFinancialInputs(answers);
  if(scoped.status==='invalid'){
   if(!autosave){setActiveStep(4);status.textContent=scoped.errors.map(e=>e.message).join(' ');}
   else setSaveBadge('dirty','Unsaved changes');
   return false;
  }
  if(model.status==='invalid'){
   if(!autosave){setActiveStep(4);status.textContent=model.errors.map(e=>e.message).join(' ');}
   else setSaveBadge('dirty','Unsaved changes');
   return false;
  }
  if(final){
   if(!scopeSelect.value||!roleSelect.value){setActiveStep(0);status.textContent='Choose your automation scope and role before submitting.';(scopeSelect.value?roleSelect:scopeSelect).focus();return false;}
   const missing=missingIntake(answers);
   if(missing.length){
    const firstKey=missing[0][0];
    setActiveStep(findStepIndexForKey(buildIntakeSteps(answers),firstKey));
    const elField=inputByKey.get(firstKey);
    if(elField)elField.focus();
    status.textContent='Please complete: '+missing.map(([,q])=>q).join(' • ');
    return false;
   }
   if(!consent.checked){setActiveStep(4);status.textContent='Consent to AI processing before submitting.';consent.focus();return false;}
  }
  clearTimeout(autosaveTimer);autosaveTimer=null;
  const payloadAnswers={...answers};
  if(!final&&!payloadAnswers.automation_scope&&payloadAnswers.buyer_family){
   delete payloadAnswers.buyer_family;
  }
  const snapshot=JSON.stringify(answers);
  savingInFlight=true;
  setSaveBadge('saving','Saving…');
  if(!autosave)save.disabled=submit.disabled=true;
  try{
   const d=await funnelRequest(token,'assessment',{client_id:id,revision,answers:payloadAnswers,submit:final,ai_consent:consent.checked},{keepalive});
   if(!isCurrent())return true;
   revision=d.revision;
   savedAnswers=snapshot;
   if(isDirty())setSaveBadge('dirty','Unsaved changes');
   else setSaveBadge('saved','All changes saved');
   if(!autosave){
    status.textContent=final?'Submitted. SPRY will review your assessment.':(!answers.automation_scope&&answers.buyer_family?'Draft saved. Choose an automation scope in Step 1 to save your role as well.':'All changes saved.');
   }
   if(final){
    activeIntakeController?.cleanup();
    activeIntakeController=null;
    await renderAssessment(token,id,tier,isCurrent);
   }
   return true;
  }catch(e){
   if(isCurrent()){
    setSaveBadge('error','Autosave paused — click Save');
    if(!autosave)status.textContent=e.message;
   }
   return false;
  }finally{
   savingInFlight=false;
   if(!autosave)save.disabled=submit.disabled=false;
   if(pendingResave&&isDirty()&&isCurrent()){
    pendingResave=false;
    markDirty();
   }
  }
 }
 save.addEventListener('click',()=>write(false));
 submit.addEventListener('click',()=>write(true));
 form.addEventListener('submit',e=>e.preventDefault());
 form.append(...stepSections,navBar,actionBar,status);
 layout.append(form,coach.element);
 root.append(reminders,progressWrap,layout);
 draw();
 setActiveStep(0);
 if(a.diagnostic_reuse_active===true){
  const withdrawal=el('section'),button=el('button','Withdraw diagnostic reuse consent'),notice=el('p'),confirm=el('input'),label=el('label',' I confirm withdrawal. The audit receipt is retained; goals saved or edited after import remain in my intake and can be deleted manually.');
  confirm.type='checkbox';label.prepend(confirm);button.type='button';notice.setAttribute('role','status');
  withdrawal.append(el('h3','Withdraw diagnostic reuse'),label,button,notice);
  button.addEventListener('click',async()=>{
   if(!confirm.checked||JSON.stringify(answers)!==savedAnswers){notice.textContent='Confirm withdrawal and save any unsaved edits first.';return;}
   button.disabled=save.disabled=submit.disabled=true;
   try{await funnelRequest(token,'assessment/diagnostic-withdrawal',{client_id:id,revision,confirm:true});if(isCurrent())await renderAssessment(token,id,tier,isCurrent);}
   catch(e){if(isCurrent())notice.textContent=e.message;}
   finally{button.disabled=save.disabled=submit.disabled=false;}
  });root.append(withdrawal);
 }
 if(a.diagnostic_reuse_enabled===true){
  const panel=el('section'),code=el('input'),consent=el('input'),label=el('label',' Use my saved priorities as my goals answer, only if it is blank. I authorize attaching the source snapshot to this assessment.'),action=el('button','Import my saved priorities'),message=el('p');
  code.type='text';code.maxLength=101;code.autocomplete='off';code.setAttribute('aria-label','Private diagnostic reuse code');code.placeholder='Private diagnostic reuse code';consent.type='checkbox';label.prepend(consent);action.type='button';message.setAttribute('role','status');
  panel.append(el('h3','Optional diagnostic reuse'),el('p','A private code from a diagnostic saved within 30 days is required. Only selected priorities are imported; your other answers are preserved.'),code,label,action,message);
  action.addEventListener('click',async()=>{
   if(!consent.checked||!code.value.trim()){message.textContent='Enter the private code and confirm consent.';return;}
   if(JSON.stringify(answers)!==savedAnswers){message.textContent='Save your current intake edits before importing.';return;}
   if((answers.goals||'').trim()){message.textContent='Your goals answer is already filled. Existing answers are not overwritten.';return;}
   action.disabled=save.disabled=submit.disabled=true;
   try{await funnelRequest(token,'assessment/diagnostic-reuse',{client_id:id,revision,code:code.value.trim(),consent:true});code.value='';if(isCurrent())await renderAssessment(token,id,tier,isCurrent);}
   catch(e){if(isCurrent())message.textContent=e.message;}
   finally{action.disabled=save.disabled=submit.disabled=false;}
  });root.append(panel);
 }
 }else if(!a.report){
  const waitCard=el('section',undefined,'waiting-card');
  waitCard.append(el('h3','Your Blueprint is in progress'));
  const stepsList=el('ol',undefined,'waiting-steps');
  const stepItems=[
   {num:'1',label:'Intake received ✓',state:'is-done'},
   {num:'2',label:'Senior team review',state:'is-active'},
   {num:'3',label:'Delivered here & by email within 72 hours',state:'is-upcoming'}
  ];
  for(const st of stepItems){
   const li=el('li',undefined,'waiting-step '+st.state);
   li.append(el('span',st.num,'waiting-step-num'),el('span',st.label,'waiting-step-label'));
   stepsList.append(li);
  }
  waitCard.append(stepsList);
  waitCard.append(el('p','Thank you — your intake answers are in. We aim to have your Blueprint ready within 72 hours of receiving your intake answers; that is a target, not a guarantee. We will email you as soon as it is ready, and it will appear right here.'));
  const recvBox=el('div',undefined,'waiting-receive');
  recvBox.append(el('h4',"What you'll receive"));
  const ul=el('ul');
  for(const item of [
   'Your tailored SPRY AI Blueprint (interactive web view + print-ready PDF)',
   'Workflow & financial model workbook (.xlsx)',
   'Bring Your Own AI Setup File for ChatGPT, Claude, or Gemini'
  ])ul.append(el('li',item));
  recvBox.append(ul);
  waitCard.append(recvBox);
  const refundFoot=el('p',undefined,'waiting-refund muted');
  const refundLink=el('a','Refund Policy');refundLink.href='/refund-policy';
  refundFoot.append(document.createTextNode('Cancel within 24 hours of purchase before your Blueprint is delivered for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee) — see our '),refundLink,document.createTextNode('.'));
  waitCard.append(refundFoot);
  root.append(waitCard);
 }if(a.report){
  const laidOut=renderBlueprint(a.report,{ownerNotes:a.owner_notes||''});
  let report=laidOut;
  if(!report){report=el('div',a.report);report.className='guide-body';}
  else root.classList.add('has-blueprint');

  function makeExportBtn(format,label,filename,cls,statusNode){
   const btn=el('button',label,cls);
   btn.type='button';
   btn.addEventListener('click',async()=>{
    btn.disabled=true;
    statusNode.textContent='Preparing private download…';
    try{
     const r=await fetch('/api/funnel/assessment/export?client='+encodeURIComponent(id)+'&format='+format,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
     if(!r.ok)throw Error('Download unavailable. Sign in again or contact concierge.');
     const blob=await r.blob();
     if(!isCurrent())return;
     const url=URL.createObjectURL(blob);
     // The server names a file it builds per buyer (the handoff zip carries the company); the label's name is the fallback.
     const named=/filename="([^"]+)"/.exec(r.headers.get('Content-Disposition')||'')?.[1];
     const link=el('a');link.href=url;link.download=filename||named||'SPRY-AI-Blueprint';link.click();
     setTimeout(()=>URL.revokeObjectURL(url),1000);
     statusNode.textContent='Download prepared.';
    }catch(e){if(isCurrent())statusNode.textContent=e.message;}
    finally{btn.disabled=false;}
   });
   return btn;
  }

  function buildDeliveryBar(isBottom=false){
   const bar=el('section',undefined,'bp-delivery-bar'+(isBottom?' bp-delivery-bar-bottom':''));
   const exportStatus=el('p','','bp-export-status');exportStatus.setAttribute('role','status');
   const primaryRow=el('div',undefined,'bp-delivery-actions');
   const pdfBtn=makeExportBtn('pdf','Download Blueprint PDF','SPRY-AI-Blueprint.pdf','btn-primary',exportStatus);
   const xlsxBtn=makeExportBtn('xlsx','Excel Workbook (.xlsx)','SPRY-AI-Blueprint.xlsx','btn-secondary',exportStatus);
   const handoffBtn=makeExportBtn('handoff-zip','Download your AI handoff and setup files (.zip)',null,'btn-secondary',exportStatus);
   primaryRow.append(pdfBtn,handoffBtn,xlsxBtn);
   if(a.decision_packet_available){
    primaryRow.append(
     makeExportBtn('decision-zip','Decision Packet (.zip)','SPRY-AI-Blueprint-decision-packet.zip','quiet',exportStatus),
     makeExportBtn('leadership-pptx','Leadership Presentation (.pptx)','SPRY-AI-Blueprint-leadership.pptx','quiet',exportStatus)
    );
   }
   const setupNote=el('p','AI handoff and setup files: open START-HERE.md in the zip. It walks you through setting up ChatGPT, Claude, Gemini, Codex or Cursor (web, desktop or terminal) so your AI knows your tools, rules and checks.','bp-setup-note muted');
   const tech=el('details',undefined,'bp-tech-formats');
   tech.append(el('summary','Other formats (single setup file, JSON, plain text)'));
   const techRow=el('div',undefined,'bp-tech-actions');
   const jsonBtn=makeExportBtn('json','Download Blueprint data (JSON)','SPRY-AI-Blueprint.json','quiet',exportStatus);
   const setupBtn=makeExportBtn('llm-handoff','Single setup file (.txt)','SPRY-AI-Blueprint-setup.txt','quiet',exportStatus);
   const txtBtn=el('button','Download as plain text (.txt)','quiet');
   txtBtn.type='button';
   txtBtn.addEventListener('click',()=>{
    const url=URL.createObjectURL(new Blob([a.report],{type:'text/plain'}));
    const link=el('a');link.href=url;link.download='SPRY-AI-Blueprint.txt';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    exportStatus.textContent='Plain text download prepared.';
   });
   techRow.append(setupBtn,jsonBtn,txtBtn);
   tech.append(techRow);
   bar.append(primaryRow,setupNote);
   if(a.decision_packet_available)bar.append(el('p','Decision packet: review and redact before sharing. It contains private recommendations and estimates, not approval to spend, send or deploy.','muted'));
   bar.append(tech,exportStatus);
   return bar;
  }

  root.append(el('h3','Your Blueprint'),buildDeliveryBar(false),report,buildDeliveryBar(true));
  const bookingNote=el('p',a.booking_url?'Optional: request a 45-minute consultation at no additional charge, subject to availability. Cal.com manages confirmations and changes.':'Optional: a 45-minute call with our team at no extra charge, subject to availability. Ask for it at hello@wekeepyouspry.com.');bookingNote.className='optional-consult-note';root.append(bookingNote);
  const policyFoot=el('p',undefined,'muted');policyFoot.style.fontSize='12px';
  const policyLink=el('a','Refund & Revision Policy');policyLink.href='/refund-policy';
  policyFoot.append(document.createTextNode('Delivery terms and small-print revision terms are covered in our '),policyLink,document.createTextNode('.'));
  root.append(policyFoot);
 }if(a.report&&a.booking_url){const link=el('a','Request optional consultation (45 min)');link.href=a.booking_url;link.target='_blank';link.rel='noopener noreferrer';const bookingPanel=el('details');bookingPanel.className='optional-consult-note';bookingPanel.append(el('summary','Optional consultation scheduling'),link);root.append(bookingPanel);if(a.cal_enabled){const status=el('p','Checking scheduling status…');bookingPanel.append(status);const ref=el('input');ref.type='text';ref.autocomplete='off';ref.maxLength=200;ref.setAttribute('aria-label','Private Cal.com booking reference');ref.placeholder='Booking reference from confirmation';const confirm=el('button','Confirm my booking');confirm.type='button';confirm.addEventListener('click',async()=>{confirm.disabled=true;try{await funnelRequest(token,'assessment/cal-confirm',{client_id:id,booking_uid:ref.value.trim()});ref.value='';if(isCurrent())await renderAssessment(token,id,tier,isCurrent);}catch(e){if(isCurrent())status.textContent=e.message;}finally{confirm.disabled=false;}});bookingPanel.append(el('p','Already booked? Confirm your booking using the private reference in your Cal.com confirmation.'),ref,confirm);funnelRequest(token,'assessment/cal-status?client='+encodeURIComponent(id)).then(x=>{if(!isCurrent())return;const active=x.bookings?.find(b=>b.state==='confirmed'&&Date.parse(b.ends_at)>Date.now());status.textContent=active?'Calendar booking recorded: '+new Date(active.starts_at).toLocaleString()+'. Use your Cal.com confirmation to reschedule or cancel.':'No current booking recorded. If already booked, confirm your reference instead of booking again.';link.hidden=!!active;ref.hidden=!!active;confirm.hidden=!!active;}).catch(()=>{if(isCurrent())status.textContent='Booking status unavailable. Check your Cal.com confirmation.';});}
 }if(a.proposal){const proposal=el('div',a.proposal);proposal.className='guide-body';root.append(el('h3','Approved implementation proposal'),proposal);}if(a.diagnostic_privacy_request_enabled===true){
 const panel=el('section'),check=el('input'),label=el('label',' I request review of previously imported diagnostic data. This does not automatically erase a submitted assessment, cancel AI processing or change an approved report.'),button=el('button','Record privacy review request'),message=el('p');
 check.type='checkbox';label.prepend(check);button.type='button';message.setAttribute('role','status');
 panel.append(el('h3','Diagnostic privacy request'),label,button,message);root.append(panel);
 button.addEventListener('click',async()=>{if(!check.checked){message.textContent='Confirm your request first.';return;}button.disabled=true;try{const receipt=await funnelRequest(token,'assessment/diagnostic-privacy-request',{client_id:id,confirm:true});if(isCurrent())message.textContent='Request recorded for review: '+receipt.requested_at+'. Contact concierge for follow-up.';}catch(e){if(isCurrent())message.textContent=e.message;button.disabled=false;}});
 }if(a.report){
 await renderSignedArchives(root,token,id,isCurrent);
 }if(a.can_upgrade){
 const creditCents=[135000,140000,150000].includes(Number(a.blueprint_paid_cents))?Number(a.blueprint_paid_cents):150000;
 const balanceCents=1000000-creditCents;
 const fmtDollars=c=>'$'+Math.round(c/100).toLocaleString('en-US');
 const status=el('p');status.setAttribute('role','status');const panel=el('section');panel.append(el('h3','Sign and pay for implementation'),el('p',`Implementation: $10,000. Paid assessment credit: ${fmtDollars(creditCents)}. Balance: ${fmtDollars(balanceCents)}.`),status);root.append(panel);
 let state,terms;try{state=await funnelRequest(token,'upgrade-status?client='+encodeURIComponent(id));if(!isCurrent())return;if(state.state==='not_started'&&!state.accepted){const t=await funnelRequest(token,'terms?kind=implementation');if(!isCurrent())return;if(!t.checkout_enabled||!t.required||!t.terms){status.textContent='Want us to build it with you? Write to your concierge and we will open your implementation agreement.';return;}terms=t.terms;}}catch(e){status.textContent=e.message;return;}
 const actions=el('div');panel.append(actions);
 function renderState(d){if(!isCurrent())return;actions.replaceChildren();status.textContent='';
  if(d.state==='not_started'){
   let check;if(!d.accepted&&!state.accepted){if(!terms){status.textContent='Reload to review the agreement.';return;}const label=el('label',' I have reviewed and accept the published scope and agreement v'+terms.version);check=el('input');check.type='checkbox';label.prepend(check);const text=el('div',terms.body);text.className='guide-body';actions.append(el('h4','Implementation agreement'),text,label);}
   const btn=el('button','Prepare agreement for signature');btn.type='button';btn.addEventListener('click',()=>{if(check&&!check.checked){status.textContent='Review and accept the agreement first.';return;}perform(btn,{action:'start',accept:true,terms_accept:!!check?.checked,terms_id:terms?.id});});actions.append(btn);if(d.cancelable_order){const cancel=el('button','Cancel unstarted order');cancel.type='button';cancel.addEventListener('click',()=>perform(cancel,{action:'cancel',order_id:d.cancelable_order}));actions.append(cancel);}return;
  }
  if(d.state==='sent'&&d.signing_url){const link=el('a','Open secure agreement to sign');link.href=d.signing_url;let url;try{url=new URL(link.href);}catch{}if(url?.origin!=='https://www.signwell.com'||!url.pathname.startsWith('/docs/')){status.textContent='Invalid signing link. Contact your concierge.';return;}link.target='_blank';link.rel='noopener noreferrer';actions.append(link,el('p','Return here after signing. SPRY verifies your signature before opening payment.'));}
  if(d.state==='sent'||d.state==='completed'){const btn=el('button',d.state==='completed'?`Pay ${fmtDollars(balanceCents)} balance`:'Verify signature and continue to payment');btn.type='button';btn.addEventListener('click',()=>perform(btn,{action:'continue'}));actions.append(btn);return;}
  if(d.state==='creating'){status.textContent='Your signing request is being prepared. Refresh to check status.';const btn=el('button','Refresh signing status');btn.addEventListener('click',async()=>{try{renderState(await funnelRequest(token,'upgrade-status?client='+encodeURIComponent(id)));}catch(e){status.textContent=e.message;}});actions.append(btn);return;}
  status.textContent='This signing request needs reconciliation. Contact your concierge. No payment was initiated.';
 }
 async function perform(btn,body){btn.disabled=true;status.textContent='Checking secure agreement…';try{const r=await funnelRequest(token,'upgrade',{client_id:id,revision:a.revision,...body});if(!isCurrent())return;if(r.canceled===true){await renderAssessment(token,id,tier,isCurrent);return;}if(r.url){const url=new URL(r.url);if(url.origin!=='https://checkout.stripe.com')throw Error('Invalid checkout link.');location.assign(url.href);return;}renderState(r);if(r.state==='sent'&&body.action==='continue')status.textContent='Signature not yet verified. Finish signing, then retry after 30 seconds.';}catch(e){status.textContent=e.message;btn.disabled=false;}}
 renderState(state);
 }}

async function renderSignedArchives(root,token,id,isCurrent){
 try{const records=await funnelRequest(token,'signwell?client='+encodeURIComponent(id));if(!isCurrent())return;for(const item of records.documents||[]){if(item.kind!=='implementation'||item.state!=='completed')continue;const button=el('button','Download signed Transformation agreement');button.type='button';button.addEventListener('click',async()=>{button.disabled=true;try{const response=await fetch('/api/funnel/signwell/archive?client='+encodeURIComponent(id)+'&id='+encodeURIComponent(item.id),{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(!response.ok)throw Error('Signed agreement unavailable.');const url=URL.createObjectURL(await response.blob());if(isCurrent()){const link=el('a');link.href=url;link.download='SPRY-signed-agreement.pdf';link.click();}setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){if(isCurrent())root.append(el('p',e.message));}finally{button.disabled=false;}});root.append(button);}}catch{/* An unavailable optional signing archive must not interrupt Blueprint access. */}
}

async function renderKickoff(root,token,id,isCurrent){
 const panel=el('section'), status=el('p','Checking kickoff availability…');status.setAttribute('role','status');panel.append(el('h3','Transformation kickoff'),status);root.append(panel);
 const link=el('a','Schedule kickoff on Cal.com'),ref=el('input'),confirm=el('button','Verify booking reference'),refresh=el('button','Refresh booking status');
 link.target='_blank';link.rel='noopener noreferrer';ref.type='text';ref.autocomplete='off';ref.maxLength=200;ref.setAttribute('aria-label','Private kickoff booking reference');confirm.type=refresh.type='button';
 function draw(data){if(!isCurrent())return;const active=data.bookings?.find(b=>b.state==='confirmed'&&Date.parse(b.ends_at)>Date.now());status.textContent=active?'Confirmed kickoff: '+new Date(active.starts_at).toLocaleString()+'. Use your Cal.com confirmation to reschedule or cancel.':'No current verified kickoff. Already booked? Verify your private reference instead of booking twice.';link.href=data.booking_url;link.hidden=ref.hidden=confirm.hidden=!!active;panel.append(link,ref,confirm,refresh);}
 async function load(){refresh.disabled=true;try{draw(await funnelRequest(token,'implementation/kickoff?client='+encodeURIComponent(id)));}catch{if(isCurrent()){link.hidden=ref.hidden=confirm.hidden=true;status.textContent='Kickoff scheduling unavailable. Contact your SPRY concierge or check your existing Cal.com confirmation.';}}finally{refresh.disabled=false;}}
 confirm.addEventListener('click',async()=>{confirm.disabled=true;try{draw(await funnelRequest(token,'implementation/kickoff',{client_id:id,booking_uid:ref.value.trim()}));ref.value='';}catch(e){if(isCurrent())status.textContent=e.message;}finally{confirm.disabled=false;}});refresh.addEventListener('click',load);panel.append(refresh);await load();
}
