import {funnelRequest} from './funnel-client.js';

const el=(tag,text,cls)=>{
 const n=document.createElement(tag);
 if(text!==undefined&&text!==null)n.textContent=String(text);
 if(cls)n.className=cls;
 return n;
};

const makeErr=()=>{
 const p=el('p','','cockpit-err');
 p.setAttribute?.('role','alert');
 p.hidden=true;
 return p;
};

const showErr=(node,msg)=>{
 if(!node)return;
 const text=msg?String(msg):'';
 node.textContent=text;
 node.hidden=!text;
};

function createInlineConfirm({label,getConfirmText,onConfirm,cls='btn-quiet',confirmLabel='Yes, Confirm',cancelLabel='Cancel',errNode=null,statusNode=null}){
 const wrap=el('span',null,'cockpit-confirm-wrap');
 const bar=el('span',null,'cockpit-confirm-bar');
 bar.hidden=true;
 const msg=el('span','','cockpit-confirm-text');
 const trigger=el('button',label,cls);trigger.type='button';
 const yes=el('button',confirmLabel,'btn-danger-solid');yes.type='button';
 const cancel=el('button',cancelLabel,'btn-quiet-sm');cancel.type='button';
 const reportError=e=>{
  const text=e?.message||String(e);
  showErr(errNode,text);
  if(statusNode)statusNode.textContent=text;
 };
 const reset=()=>{
  bar.hidden=true;trigger.hidden=false;
  yes.disabled=false;cancel.disabled=false;yes.textContent=confirmLabel;
 };
 trigger.addEventListener('click',()=>{
  showErr(errNode,'');
  try{
   const text=typeof getConfirmText==='function'?getConfirmText():getConfirmText;
   if(!text)return;
   msg.textContent=String(text);
   trigger.hidden=true;
   bar.hidden=false;
  }catch(e){reportError(e);}
 });
 cancel.addEventListener('click',reset);
 yes.addEventListener('click',()=>{
  if(yes.disabled)return;
  showErr(errNode,'');
  yes.disabled=true;cancel.disabled=true;yes.textContent='Working…';
  Promise.resolve().then(()=>onConfirm()).then(reset,e=>{reset();reportError(e);});
 });
 bar.append(msg,yes,cancel);
 wrap.append(trigger,bar);
 return {el:wrap,button:trigger,bar,confirmBtn:yes,cancelBtn:cancel,reset,setDisabled(v){trigger.disabled=!!v;if(v)reset();}};
}

export function computePrivacyBadge(s){
 if(!s)return {label:'Loading…',cls:'pill-muted'};
 if(s.open_dispute)return {label:'🔴 Litigation Hold (Open Dispute)',cls:'pill-danger'};
 if(s.blueprint_deleted)return {label:'Blueprint Deleted',cls:'pill-muted'};
 if(s.retention_hold)return {label:'Manual Hold ON (Saved)',cls:'pill-warn'};
 if(s.intake_purged_at)return {label:'Intake Purged',cls:'pill-info'};
 if(s.auto_delete_at){
  const dateStr=String(s.auto_delete_at).slice(0,10);
  const days=Number.isFinite(s.days_remaining)?s.days_remaining:0;
  return {label:`Auto-delete in ${days} days (${dateStr})`,cls:'pill-good'};
 }
 return {label:'Auto-delete starts on delivery (90 days)',cls:'pill-muted'};
}

export function renderPrivacyControls(root,token,clientId,customerName,isCurrent){
 const box=el('details',null,'cockpit-privacy');
 box.dataset.helpTarget='privacy';
 const sum=el('summary',null,'cockpit-privacy-summary');
 const title=el('span','Privacy & 90-Day Auto-Delete');
 const pill=el('span','Checking…','cockpit-pill pill-muted');
 sum.append(title,pill);
 const body=el('div',null,'cockpit-privacy-body');
 const statusLine=el('p','Loading privacy & retention status…','cockpit-status');
 statusLine.setAttribute('role','status');
 const errNode=makeErr();
 const content=el('div',null,'cockpit-privacy-content');
 body.append(statusLine,errNode,content);
 box.append(sum,body);
 root.append(box);

 const who=customerName||'this customer';
 let working=false;

 async function loadStatus(){
  showErr(errNode,'');
  try{
   const s=await funnelRequest(token,'admin/commercial/privacy-status?'+new URLSearchParams({client:clientId}));
   if(!isCurrent())return;
   const badge=computePrivacyBadge(s);
   pill.textContent=badge.label;
   pill.className='cockpit-pill '+badge.cls;
   paint(s);
  }catch(e){
   if(!isCurrent())return;
   pill.textContent='Unavailable';
   pill.className='cockpit-pill pill-muted';
   statusLine.textContent='Privacy status unavailable: '+e.message;
   showErr(errNode,e.message);
  }
 }

 async function runAction(path,payload,successMsg){
  if(working)return;
  working=true;
  showErr(errNode,'');
  statusLine.textContent='Applying privacy control…';
  try{
   const r=await funnelRequest(token,path,payload);
   if(!isCurrent())return;
   statusLine.textContent=r?.email_warning||successMsg;
   await loadStatus();
  }catch(e){
   if(!isCurrent())return;
   statusLine.textContent=e.message;
   showErr(errNode,e.message);
  }finally{
   working=false;
  }
 }

 function paint(s){
  content.replaceChildren();
  const dateStr=s.auto_delete_at?String(s.auto_delete_at).slice(0,10):null;
  const desc=s.blueprint_deleted
   ?'Delivered Blueprint and intake answers have been deleted. Legal, billing, and SHA-256 verification receipts remain preserved.'
   :s.intake_purged_at
    ?`Intake answers and working copies were purged on ${String(s.intake_purged_at).slice(0,10)}. The delivered Blueprint and legal receipts remain intact.`
    :s.retention_hold
     ?`Manual hold is ON — 90-day auto-delete is paused so data stays saved. Reason: ${s.retention_hold_reason||'Saved by founder'}.`
     :dateStr
      ?`90-day auto-delete is ON by default. Intake answers and working copies will auto-delete on ${dateStr} (${s.days_remaining} days left) unless you save them manually.`
      :'90-day auto-delete is ON by default and starts automatically when the Blueprint is delivered.';
  statusLine.textContent=desc;

  if(s.open_dispute){
   content.append(el('p','Litigation Hold active: an open payment dispute exists on this workspace. Scheduled 90-day auto-delete, manual intake purge, and Blueprint deletion are blocked until the dispute is resolved.','cockpit-alert alert-danger'));
  }

  // 1. Manual Hold Toggle (Save Data / Resume 90-Day Auto-Delete)
  const holdBox=el('div',null,'cockpit-privacy-section');
  holdBox.append(el('strong',s.retention_hold?'Manual Save Hold (Active)':'Save Data Manually (Optional)'));
  const holdReason=el('input');
  holdReason.type='text';
  holdReason.maxLength=500;
  holdReason.placeholder=s.retention_hold
   ?'Reason to resume 90-day auto-delete (8+ characters)'
   :'Reason to save data / pause 90-day auto-delete (8+ characters)';
  const holdCtrl=createInlineConfirm({
   label:s.retention_hold?'Resume 90-Day Auto-Delete':'Save Data (Pause 90-Day Auto-Delete)',
   cls:s.retention_hold?'btn-secondary':'btn-primary',
   errNode,
   statusNode:statusLine,
   getConfirmText:()=>{
    if(holdReason.value.trim().length<8)throw Error('Provide a reason of at least 8 characters.');
    return s.retention_hold
     ?`Confirm: Resume 90-day auto-delete for ${who}?`
     :`Confirm: Pause 90-day auto-delete and manually save ${who}'s data?`;
   },
   onConfirm:()=>runAction(
    'admin/commercial/privacy-hold',
    {client_id:clientId,hold:!s.retention_hold,reason:holdReason.value.trim()},
    s.retention_hold?'90-day auto-delete resumed.':'Manual hold ON — data saved (90-day auto-delete paused).'
   )
  });
  holdCtrl.setDisabled(Boolean(s.blueprint_deleted));
  const holdRow=el('div',null,'cockpit-privacy-actions');
  holdRow.append(holdReason,holdCtrl.el);
  holdBox.append(holdRow);
  content.append(holdBox);

  // 2. Manual Purge & Delivered Blueprint Deletion Actions
  const actionsBox=el('div',null,'cockpit-privacy-section');
  actionsBox.append(el('strong','Immediate Data Deletion'));
  const deleteReason=el('input');
  deleteReason.type='text';
  deleteReason.maxLength=500;
  deleteReason.placeholder='Customer request / deletion audit reason (8+ characters)';
  const sendEmailCheck=el('input');
  sendEmailCheck.type='checkbox';
  sendEmailCheck.checked=true;
  const emailLabel=el('label',null,'cockpit-check-inline');
  emailLabel.append(sendEmailCheck,el('span','Email clean confirmation receipt from hello@wekeepyouspry.com'));

  const purgeCtrl=createInlineConfirm({
   label:'Purge Intake & Working Copies Now',
   cls:'btn-quiet',
   errNode,
   statusNode:statusLine,
   getConfirmText:()=>{
    if(s.open_dispute)throw Error('Litigation Hold: cannot purge while a dispute is open.');
    if(s.retention_hold)throw Error('Resume 90-day auto-delete before purging intake.');
    return `Confirm: Permanently purge intake answers and working copies for ${who}? Delivered Blueprint stays intact.`;
   },
   onConfirm:()=>runAction(
    'admin/commercial/privacy-purge-intake',
    {client_id:clientId,reason:deleteReason.value.trim()||'Founder manual intake purge',send_email:sendEmailCheck.checked},
    'Intake answers and working copies purged.'
   )
  });
  purgeCtrl.setDisabled(Boolean(s.open_dispute||s.retention_hold||s.intake_purged_at||s.blueprint_deleted));

  const deleteBpCtrl=createInlineConfirm({
   label:'Delete Delivered Blueprint (On Request)',
   cls:'btn-danger-outline',
   errNode,
   statusNode:statusLine,
   getConfirmText:()=>{
    if(s.open_dispute)throw Error('Litigation Hold: cannot delete while a dispute is open.');
    if(deleteReason.value.trim().length<8)throw Error('Provide a deletion reason of at least 8 characters.');
    return `Confirm: Delete ${who}'s delivered Blueprint & intake? Preserves legal, billing & SHA-256 receipts.`;
   },
   onConfirm:()=>runAction(
    'admin/commercial/privacy-delete-blueprint',
    {client_id:clientId,reason:deleteReason.value.trim(),send_email:sendEmailCheck.checked},
    'Delivered Blueprint deleted. Legal, billing & SHA-256 receipts preserved.'
   )
  });
  deleteBpCtrl.setDisabled(Boolean(s.open_dispute||s.blueprint_deleted||!s.published_at));

  const btnRow=el('div',null,'cockpit-privacy-actions');
  btnRow.append(purgeCtrl.el,deleteBpCtrl.el);
  actionsBox.append(
   deleteReason,
   emailLabel,
   btnRow,
   el('p','Preserves legal, billing & SHA-256 receipts per /privacy.','muted cockpit-privacy-note')
  );
  content.append(actionsBox);

  // 3. Recent Audit Events
  if(Array.isArray(s.events)&&s.events.length){
   const evWrap=el('div',null,'cockpit-privacy-events');
   evWrap.append(el('strong','Recent privacy log'));
   const ul=el('ul');
   for(const ev of s.events.slice(0,8)){
    const when=ev.created_at?String(ev.created_at).slice(0,16).replace('T',' ')+' UTC':'';
    ul.append(el('li',`${when} · ${ev.action}${ev.reason?' — '+ev.reason:''}${ev.email_id?' (emailed)':''}`));
   }
   evWrap.append(ul);
   content.append(evWrap);
  }
 }

 void loadStatus();
 return {el:box,reload:loadStatus};
}
