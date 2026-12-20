import {renderBlueprint,plainDate,filesDeletedNotice,downloadWindowCopy,downloadBanner,revisionBoxState,REVISION_WRONG_MIN,REVISION_WRONG_MAX,REVISION_INSTEAD_MAX,REVISION_PART_OTHER,portalGreeting,SUBMITTED_DELETION_LINE} from './blueprint-view.js';
import {createIntakeCoach} from './intake-coach.js';
import {renderIntakeV2} from './intake-v2-form.js';
const el=(t,v,c)=>{const n=document.createElement(t);if(v!==undefined)n.textContent=v;if(c)n.className=c;return n;};
// Plain words for the Blueprint's stored status (spry_assessments.status: intake, submitted, review, published).
const BLUEPRINT_STATUS=Object.freeze({intake:'Waiting for your intake answers',submitted:'Intake received, Blueprint in preparation',review:'In final review',published:'Ready'});
let activeIntakeController=null;
export function hasUnsavedIntake(){return !!activeIntakeController?.isDirty();}
export async function saveIntakeNow(opts){return activeIntakeController?activeIntakeController.saveNow(opts):true;}
export async function funnelRequest(token,path,body,opts={}){const r=await fetch('/api/funnel/'+path,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)}),cache:'no-store',...(opts.keepalive?{keepalive:true}:{})});let d;try{d=await r.json()}catch{throw Error('Assessment service unavailable.');}if(!r.ok){const e=Error(d.error||'Request failed.');e.status=r.status;throw e;}return d;}
export function resetAssessment(){if(activeIntakeController){activeIntakeController.cleanup();activeIntakeController=null;}const root=document.getElementById('assessment-panel');root.hidden=true;root.classList.remove('has-blueprint','has-intake');root.replaceChildren();document.getElementById('portal-prefs')?.replaceChildren();}
// Founder walk item 52: "Welcome, <the name the buyer typed>." and what state the Blueprint is in; a failed or empty name keeps the workspace name.
function applyGreeting(a){const g=portalGreeting({businessName:a.business_name,status:a.status,filesDeleted:!!a.files_deleted_at});const w=document.getElementById('welcome'),d=document.getElementById('dates');if(g.welcome&&w)w.textContent=g.welcome;if(d)d.textContent=g.subtitle;}
// Founder walk item 48: the "Ask for a change" button opens the help form with the revision subject and a starter line; never over what the buyer already typed.
function openRequestForm(subject,starter){const form=document.getElementById('request-form');if(!form)return;document.querySelector('[data-tab="concierge"]')?.click();const subj=form.elements.subject,msg=form.elements.message;if(subj&&!subj.value.trim())subj.value=subject;if(msg&&!msg.value.trim())msg.value=starter;form.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});if(msg){msg.focus({preventScroll:true});msg.setSelectionRange(msg.value.length,msg.value.length);}}
export async function renderAssessment(token,id,tier,isCurrent){const root=document.getElementById('assessment-panel');resetAssessment();let a;try{a=await funnelRequest(token,'assessment?client='+encodeURIComponent(id));}catch(e){if(!isCurrent())return;if(tier==='assessment'){root.hidden=false;root.append(el('p',e.message));}else if(tier==='implementation'&&e.status===404){root.hidden=false;root.append(el('h2','Your Transformation agreement'));await renderSignedArchives(root,token,id,isCurrent);
 if(isCurrent()){const panel=el('section');root.append(panel);void import('./conversion-measurement.js').then(({renderFeedback})=>renderFeedback(panel,token,id,isCurrent)).catch(()=>{});}if(isCurrent())await renderKickoff(root,token,id,isCurrent);}return;}if(!isCurrent())return;root.hidden=false;if(tier==='assessment')applyGreeting(a);root.append(el('h2','Your SPRY AI Blueprint'),el('p','Status: '+(a.files_deleted_at?filesDeletedNotice(a.files_deleted_at).status:(BLUEPRINT_STATUS[a.status]||'In progress'))));if(tier==='implementation')await renderKickoff(root,token,id,isCurrent);if(!isCurrent())return;// Founder walk (20 Dec 2026): no receipt (a 404), no button; any other failure still shows it so the buyer can retry.
let hasReceipt=true;if(tier==='assessment'||tier==='implementation'){try{await funnelRequest(token,'assessment/agreement?client='+encodeURIComponent(id));}catch(e){if(e.status===404)hasReceipt=false;}if(!isCurrent())return;}
if(hasReceipt&&(tier==='assessment'||tier==='implementation')){const receipt=el('button','Download your Blueprint agreement'),receiptStatus=el('p');receipt.type='button';receiptStatus.setAttribute('role','status');receipt.addEventListener('click',async()=>{receipt.disabled=true;try{const r=await funnelRequest(token,'assessment/agreement?client='+encodeURIComponent(id));if(!isCurrent())return;const content=['SPRY assessment agreement receipt','Receipt: '+r.receipt_id,'Order: '+r.order_id,'Version: '+r.version,'Accepted: '+r.accepted_at,'Signer: '+r.signer_name+' ('+r.signer_email+')','Agreement SHA-256: '+r.sha256,'',r.body].join('\n');const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));const link=el('a');link.href=url;link.download='SPRY-assessment-agreement.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);receiptStatus.textContent='Agreement receipt prepared.';}catch(e){if(isCurrent())receiptStatus.textContent=e.status===404?'No agreement receipt is available for this account.':e.message;}finally{receipt.disabled=false;}});receipt.className='text-button';(document.getElementById('portal-prefs')||root).append(receipt,receiptStatus);}if(typeof a.service_email_opt_out==='boolean'){const pref=el('button',a.service_email_opt_out?'Enable optional service reminders':'Stop optional service reminders');pref.className='text-button';const status=el('p');pref.addEventListener('click',async()=>{pref.disabled=true;try{await funnelRequest(token,'email-preference',{client_id:id,opt_out:!a.service_email_opt_out});if(isCurrent())await renderAssessment(token,id,tier,isCurrent);}catch(e){status.textContent=e.message;pref.disabled=false;}});(document.getElementById('portal-prefs')||root).append(pref,status);}if(a.status==='intake'){
 root.classList.add('has-intake');
 // Her ask (19 Dec 2026): the intake call to action is obvious the moment a Blueprint buyer lands.
 {const cta=el('section');cta.className='intake-cta';cta.append(el('h3','Next step: answer your intake questions'),el('p','Your Blueprint is built from your answers. Your answers save automatically, so you can stop and come back.'));const go=el('button','Start your intake');go.type='button';go.className='cta';go.addEventListener('click',()=>{const f=root.querySelector('form');(f||root).scrollIntoView({behavior:'smooth',block:'start'});f?.querySelector('input,textarea,select')?.focus({preventScroll:true});});cta.append(go);(root.children[1]||root.firstChild).after(cta);}
 // Intake v2 (11 Dec 2026): assets/intake-v2-form.js draws the page; assets/intake-v2.js holds the questions and rules.
 const intake=renderIntakeV2(root,{answers:a.answers||{},revision:a.revision,isCurrent,purchase:a.purchase,
  request:(payload,opts)=>funnelRequest(token,'assessment',{client_id:id,...payload},opts),
  tradeRequest:payload=>funnelRequest(token,'assessment/trade',{client_id:id,...payload}),
  onSubmitted:async()=>{activeIntakeController=null;await renderAssessment(token,id,tier,isCurrent);},
  coachFactory:hooks=>createIntakeCoach({token,clientId:id,funnelRequest,isCurrent,...hooks})});
 activeIntakeController=intake.controller;
 if(a.diagnostic_reuse_active===true){
  const withdrawal=el('section'),button=el('button','Withdraw diagnostic reuse consent'),notice=el('p'),confirm=el('input'),label=el('label',' I confirm withdrawal. The audit receipt is retained; goals saved or edited after import remain in my intake and can be deleted manually.');
  confirm.type='checkbox';label.prepend(confirm);button.type='button';notice.setAttribute('role','status');
  withdrawal.append(el('h3','Withdraw diagnostic reuse'),label,button,notice);
  button.addEventListener('click',async()=>{
   if(!confirm.checked||intake.controller.isDirty()){notice.textContent='Confirm withdrawal and save any unsaved edits first.';return;}
   button.disabled=true;intake.setBusy(true);
   try{await funnelRequest(token,'assessment/diagnostic-withdrawal',{client_id:id,revision:intake.getRevision(),confirm:true});if(isCurrent())await renderAssessment(token,id,tier,isCurrent);}
   catch(e){if(isCurrent())notice.textContent=e.message;}
   finally{button.disabled=false;intake.setBusy(false);}
  });root.append(withdrawal);
 }
 if(a.diagnostic_reuse_enabled===true){
  const panel=el('section'),code=el('input'),consent=el('input'),label=el('label',' Use my saved priorities as my goals answer, only if it is blank. I authorize attaching the source snapshot to this assessment.'),action=el('button','Import my saved priorities'),message=el('p');
  code.type='text';code.maxLength=101;code.autocomplete='off';code.setAttribute('aria-label','Private diagnostic reuse code');code.placeholder='Private diagnostic reuse code';consent.type='checkbox';label.prepend(consent);action.type='button';message.setAttribute('role','status');
  panel.append(el('h3','Optional diagnostic reuse'),el('p','A private code from a diagnostic saved within 30 days is required. Only selected priorities are imported; your other answers are preserved.'),code,label,action,message);
  action.addEventListener('click',async()=>{
   if(!consent.checked||!code.value.trim()){message.textContent='Enter the private code and confirm consent.';return;}
   if(intake.controller.isDirty()){message.textContent='Save your current intake edits before importing.';return;}
   if((a.answers?.goals||'').trim()){message.textContent='Your goals answer is already filled. Existing answers are not overwritten.';return;}
   action.disabled=true;intake.setBusy(true);
   try{await funnelRequest(token,'assessment/diagnostic-reuse',{client_id:id,revision:intake.getRevision(),code:code.value.trim(),consent:true});code.value='';if(isCurrent())await renderAssessment(token,id,tier,isCurrent);}
   catch(e){if(isCurrent())message.textContent=e.message;}
   finally{action.disabled=false;intake.setBusy(false);}
  });root.append(panel);
 }
 }else if(a.files_deleted_at){
  // PD65 step 3 / PD66: after the 14-day download window the portal shows the deletion date and what we still keep.
  const gone=el('section',undefined,'waiting-card');gone.id='files-deleted';
  const notice=filesDeletedNotice(a.files_deleted_at);
  gone.append(el('h3',notice.title),el('p',notice.deleted),el('p',notice.kept,'muted'),...(typeof a.deletion_lines?.support_form_deleted_state==='string'?[el('p','Need help with a setup step? Use the help form. '+a.deletion_lines.support_form_deleted_state,'muted')]:[]));
  root.append(gone);
}else if(!a.report){
  const waitCard=el('section',undefined,'waiting-card');
  waitCard.append(el('h3','Your Blueprint is in progress'));
  const stepsList=el('ol',undefined,'waiting-steps');
  const stepItems=[
   {num:'1',label:'Intake received ✓',state:'is-done'},
   {num:'2',label:'Team approval',state:'is-active'},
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
  recvBox.append(el('h4',"The 3 things you'll receive"));
  const ul=el('ul');
  for(const item of [
   'The Blueprint: your plan, with your first 30 days, what it could save and what it costs, and what to skip',
   'The Workbook: every workflow step by step, with the prompts, tools, security rules and your daily dashboard',
   'Your AI setup kit: files that load your plan into the AI you choose (ChatGPT, Claude, Gemini, Codex or Cursor), starting with START-HERE.md'
  ])ul.append(el('li',item));
  recvBox.append(ul);
  waitCard.append(recvBox);
  // V27: said only once the deletion routine is in the database (deletion_live), so it is never a promise ahead of the job.
  if(a.deletion_live===true)waitCard.append(el('p',SUBMITTED_DELETION_LINE,'waiting-deletion'));
  const refundFoot=el('p',undefined,'waiting-refund muted');
  const refundLink=el('a','Refund Policy');refundLink.href='/refund-policy';
  refundFoot.append(document.createTextNode('Cancel within 24 hours of purchase before your Blueprint is delivered for a $1,450 refund ($1,500 less a flat $50 administrative and workspace-provisioning fee) — see our '),refundLink,document.createTextNode('.'));
  waitCard.append(refundFoot);
  root.append(waitCard);
 }if(a.report){
  // PD66/PD67/PD144: this order's dates and the early delete, from spry_order_windows (null: no card, as before).
  const w=downloadWindowCopy(a.windows,a.deletion_lines);
  // Founder walk (20 Dec 2026): the dates and the early delete come after the downloads, never above them.
  let windowBox=null;
  if(w){
   const box=el('section',undefined,'waiting-card download-window');box.id='download-window';
   box.append(el('h3',w.title));for(const line of w.lines)box.append(el('p',line));
   if(w.tick){
    const label=el('label'),tick=el('input'),go=el('button',w.tick.button),note=el('p',undefined,'muted');note.setAttribute('role','status');
    tick.type='checkbox';tick.id='early-delete-tick';label.htmlFor=tick.id;label.append(tick,document.createTextNode(' '+w.tick.label));
    go.type='button';go.disabled=true;tick.addEventListener('change',()=>{go.disabled=!tick.checked;});
    go.addEventListener('click',async()=>{
     if(!tick.checked)return;go.disabled=true;note.textContent='Deleting your files…';
     try{await funnelRequest(token,'assessment/early-delete',{client_id:id,saved_files:true,no_revision:true});if(isCurrent())await renderAssessment(token,id,tier,isCurrent);}
     catch(e){if(isCurrent()){note.textContent=e.message;go.disabled=!tick.checked;}}
    });
    box.append(label,el('p',w.tick.warning,'muted'),go,note);
   }
   windowBox=box;
  }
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
   // The server lists the files this buyer gets (server/assessment-exports.mjs deliveryFiles); the route refuses any other.
   const files=Array.isArray(a.delivery_files)?a.delivery_files:[];
   files.filter(f=>!f.technical).forEach((f,i)=>primaryRow.append(makeExportBtn(f.format,'Download '+f.label,null,i===0?'btn-primary':'btn-secondary',exportStatus)));
   const setupNote=el('p','AI handoff and setup files: open START-HERE.md in the zip. It walks you through setting up ChatGPT, Claude, Gemini, Codex or Cursor (web, desktop or terminal) so your AI knows your tools, rules and checks.','bp-setup-note muted');
   const tech=el('details',undefined,'bp-tech-formats');
   tech.append(el('summary','Other formats (single setup file, JSON, plain text)'));
   const techRow=el('div',undefined,'bp-tech-actions');
   const txtBtn=el('button','Download as plain text (.txt)','quiet');
   txtBtn.type='button';
   txtBtn.addEventListener('click',()=>{
    const url=URL.createObjectURL(new Blob([a.report],{type:'text/plain'}));
    const link=el('a');link.href=url;link.download='SPRY-AI-Blueprint.txt';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    exportStatus.textContent='Plain text download prepared.';
   });
   files.filter(f=>f.technical).forEach(f=>techRow.append(makeExportBtn(f.format,'Download '+f.label,null,'quiet',exportStatus)));
   techRow.append(txtBtn);
   tech.append(techRow);
   bar.append(primaryRow,setupNote);
   if(files.some(f=>f.format==='leadership-slides'))bar.append(el('p','Leadership slides: review before sharing. They hold private recommendations and estimates, not approval to spend, send or deploy.','muted'));
   bar.append(tech,exportStatus);
   return bar;
  }

  // Founder walk items 47 and 48: downloads first, then the revision ask, then the whole Blueprint folded under "Read it here"
  // (its contents list is the first thing inside), so the page is short. The copy-prompt buttons live in the fold and work when it opens.
  function buildChangeBlock(){
   const st=revisionBoxState(a),box=el('section',undefined,'waiting-card bp-change-block');box.id='ask-for-change';box.dataset.revisionBox=st.state;
   const helpButton=(label)=>{const ask=el('button',label,'btn-secondary');ask.type='button';ask.addEventListener('click',()=>openRequestForm('Question about my Blueprint',''));return ask;};
   if(st.state==='unreadable'){box.append(el('h3','Something wrong in your Blueprint?'),el('p','We could not check your free-revision window just now. Reload the page in a moment. You can also use the help form below and tell us what is wrong.','muted'),helpButton('Ask us'));return box;}
   if(st.state==='none'){box.append(el('h3','Need a change or have a question?'),el('p','Tell us here and we will reply by email.'),helpButton('Ask us'));return box;}
   // Her asks 20 Dec 2026: several problems in one send, and no limit on telling her ("should be infinite"). The box stays
   // open after the 7 days and after the free revision; only the heading changes, and only an open window promises a free fix.
   // The server checks everything again (membership, length, flood guard, whether a free fix still applies).
   const heads={open:['Something wrong in your Blueprint?','Tell us everything that is wrong, as many things as you like. Your free fix is included until '+st.date+'.'],
    used:['You have used your free revision','This is your revised Blueprint. Still see something wrong? Tell us here. We read every message and reply by email.'],
    closed:['Your free-revision window closed on '+st.date,'Still see something wrong? Tell us here. We read every message and reply by email.']}[st.state];
   const h=el('h3',heads[0]);box.append(h,el('p',heads[1]));
   const form=el('form',undefined,'bp-wrong-form');form.noValidate=true;
   const names=[...(laidOut?.querySelectorAll?.('.bp-section-title')||[])].map(n=>n.textContent).filter(Boolean);
   const lab=(text,node,id)=>{const l=el('label',text);l.htmlFor=id;const wrap=el('div',undefined,'bp-wrong-field');wrap.append(l,node);return wrap;};
   const MAX_ROWS=10,rows=[],list=el('div',undefined,'bp-wrong-rows');
   const add=el('button','+ Add another problem','btn-secondary bp-wrong-add');add.type='button';
   const send=el('button','Send to us','btn-primary');send.type='submit';
   const note=el('p',undefined,'muted bp-wrong-note');note.setAttribute('role','status');
   const relabel=()=>{rows.forEach((r,i)=>{r.title.textContent=rows.length>1?'Problem '+(i+1):'';r.title.hidden=rows.length<2;r.remove.hidden=rows.length<2;});
    add.hidden=rows.length>=MAX_ROWS;send.textContent=rows.length>1?'Send all '+rows.length+' to us':'Send to us';};
   let seq=0;
   const addRow=()=>{const k=seq++,sfx=k?'-'+(k+1):'',row=el('fieldset',undefined,'bp-wrong-row');
    const title=el('legend','','bp-wrong-row-title');
    const part=el('select');part.id='bp-wrong-part'+sfx;part.name='part';
    for(const n of [...names,REVISION_PART_OTHER]){const o=el('option',n);o.value=n;part.append(o);}
    part.value=names.length?names[0]:REVISION_PART_OTHER;
    const wrong=el('textarea');wrong.id='bp-wrong-what'+sfx;wrong.name='wrong';wrong.rows=4;wrong.maxLength=REVISION_WRONG_MAX;wrong.required=true;
    const instead=el('textarea');instead.id='bp-wrong-instead'+sfx;instead.name='instead';instead.rows=2;instead.maxLength=REVISION_INSTEAD_MAX;
    const count=el('span','0 / '+REVISION_WRONG_MAX.toLocaleString('en-US'),'muted bp-wrong-count');
    wrong.addEventListener('input',()=>{count.textContent=wrong.value.length.toLocaleString('en-US')+' / '+REVISION_WRONG_MAX.toLocaleString('en-US');});
    const remove=el('button','Remove this problem','btn-link bp-wrong-remove');remove.type='button';
    const r={row,title,part,wrong,instead,remove};
    remove.addEventListener('click',()=>{const i=rows.indexOf(r);if(i>=0){rows.splice(i,1);row.remove();relabel();(rows[Math.max(0,i-1)]?.wrong)?.focus();}});
    row.append(title,lab('Where in your Blueprint?',part,part.id),lab('What is wrong?',wrong,wrong.id),count,lab('What should it say or do instead? (optional)',instead,instead.id),remove);
    rows.push(r);list.append(row);relabel();return r;};
   add.addEventListener('click',()=>{if(rows.length<MAX_ROWS)addRow().wrong.focus();});
   addRow();
   form.append(list,add,send,note);
   form.addEventListener('submit',async ev=>{
    ev.preventDefault();
    for(const [i,r] of rows.entries()){
     const text=r.wrong.value.trim(),tag=rows.length>1?' (problem '+(i+1)+')':'';
     if(text.length<REVISION_WRONG_MIN){note.textContent='Tell us what is wrong in at least '+REVISION_WRONG_MIN+' characters'+tag+'.';r.wrong.focus();return;}
     if(text.length>REVISION_WRONG_MAX||r.instead.value.trim().length>REVISION_INSTEAD_MAX){note.textContent='That is too long'+tag+'. Keep "what is wrong" under '+REVISION_WRONG_MAX.toLocaleString('en-US')+' characters and "instead" under '+REVISION_INSTEAD_MAX+'.';r.wrong.focus();return;}
    }
    send.disabled=true;add.disabled=true;note.textContent='Sending…';
    try{
     const items=rows.map(r=>({part:r.part.value,wrong:r.wrong.value.trim(),instead:r.instead.value.trim()}));
     await funnelRequest(token,'assessment/revision-request',{client_id:id,items});
     if(!isCurrent())return;
     // Sent: the form empties to one row so they can tell us more at once; nothing limits how often.
     for(const r of rows.splice(0))r.row.remove();seq=0;addRow();
     h.textContent='We have your request';
     note.textContent='Sent. We have your '+(items.length>1?items.length+' problems':'request')+' and will review '+(items.length>1?'them':'it')+'. See something else? Add it below and send again.';
    }catch(e){if(isCurrent())note.textContent=e.message||'Could not send. Try again, or use the help form below.';}
    finally{send.disabled=false;add.disabled=false;}
   });
   box.append(form);return box;
  }
  const fold=el('details',undefined,'bp-read-here');fold.id='read-it-here';
  const foldSummary=el('summary','Read it here');foldSummary.append(el('span','The full Blueprint on this page, with its contents list','bp-read-hint'));
  fold.append(foldSummary,report,buildDeliveryBar(true));
  // Founder ask (20 Dec 2026): the 14 days sit at the very top of the delivered page, above the downloads. Gone once the files are, on a hold, or on earlier terms.
  const ban=downloadBanner(a.windows);
  if(ban){const bn=el('section',undefined,'bp-download-banner'+(ban.tone==='last'?' is-last':''));bn.setAttribute('role','note');bn.dataset.banner=ban.tone;bn.append(el('strong',ban.headline),el('span',ban.detail));root.append(bn);}
  root.append(el('h3','Your downloads'),buildDeliveryBar(false),buildChangeBlock(),fold);
  const bookingNote=el('p',a.booking_url?'Optional: request a 45-minute consultation at no additional charge, subject to availability. Cal.com manages confirmations and changes.':'Optional: a 45-minute call with our team at no extra charge, subject to availability. Ask for it at hello@wekeepyouspry.com.');bookingNote.className='optional-consult-note';root.append(bookingNote);
  const policyFoot=el('p',undefined,'muted');policyFoot.style.fontSize='12px';
  const policyLink=el('a','Refund & Revision Policy');policyLink.href='/refund-policy';
  policyFoot.append(document.createTextNode('Delivery terms and small-print revision terms are covered in our '),policyLink,document.createTextNode('.'));
  root.append(policyFoot);
  if(windowBox)root.append(windowBox);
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
