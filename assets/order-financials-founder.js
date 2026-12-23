// Tier-Adaptive 3-Strip Order Financials, Written Notices & Controlled Refunds UI for /founder
// Covers Blueprint ($1,500), Transformation Credited ($8,500 + $1,500 credit locked),
// Transformation Direct ($10,000), Partnership ($25,000+), and linked Agency Fulfillment.
import {funnelRequest} from './funnel-client.js';
import {refundFacts} from './offer-facts.js';

const el=(name,text,cls)=>{const x=document.createElement(name);if(text!==undefined&&text!==null)x.textContent=String(text);if(cls)x.className=cls;return x;};
const field=(label,node)=>{const x=el('label',label);x.append(node);return x;};
const makeErr=()=>{const p=el('p','','cockpit-err');p.setAttribute('role','alert');p.hidden=true;return p;};
const showErr=(node,msg)=>{if(!node)return;const t=msg?String(msg):'';node.textContent=t;node.hidden=!t;};
const input=(val,type='text')=>{const x=el('input');x.type=type;x.value=val??'';return x;};
const textArea=(val,rows=4)=>{const x=el('textarea');x.rows=rows;x.value=val??'';return x;};
const select=(opts,val)=>{const x=el('select');for(const [v,lbl] of opts){const o=el('option',lbl);o.value=v;x.append(o);}x.value=val;return x;};
const money=cents=>Number.isSafeInteger(Number(cents))?'$'+(Number(cents)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'$0.00';

const FORBIDDEN_PROVIDER_RE=/\b(claude|anthropic|gemini|openai|firecrawl|workers\s+ai|llm|large\s+language\s+model)\b/i;

function fmtDate(iso){
 if(!iso||!Number.isFinite(Date.parse(iso)))return '—';
 return new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(iso));
}

function fmtRemaining(ms){
 const h=Math.max(0,Math.floor(ms/3600000));
 const m=Math.max(0,Math.floor((ms%3600000)/60000));
 if(h>=24)return `${Math.floor(h/24)}d ${h%24}h`;
 return h>0?`${h}h ${m}m`:`${m}m`;
}

function inlineConfirm({label,getConfirmText,onConfirm,cls='btn-primary',confirmLabel='Yes, Confirm',errNode=null}){
 const wrap=el('span',null,'cockpit-confirm-wrap');
 const bar=el('span',null,'cockpit-confirm-bar');bar.hidden=true;
 const msg=el('span','','cockpit-confirm-text');
 const trigger=el('button',label,cls);trigger.type='button';
 const yes=el('button',confirmLabel,'btn-danger-solid');yes.type='button';
 const cancel=el('button','Cancel','btn-quiet-sm');cancel.type='button';
 const reset=()=>{bar.hidden=true;trigger.hidden=false;yes.disabled=false;cancel.disabled=false;yes.textContent=confirmLabel;};
 trigger.addEventListener('click',()=>{
  showErr(errNode,'');
  try{
   const txt=typeof getConfirmText==='function'?getConfirmText():getConfirmText;
   if(!txt)return;
   msg.textContent=String(txt);
   trigger.hidden=true;bar.hidden=false;
  }catch(e){showErr(errNode,e?.message||String(e));}
 });
 cancel.addEventListener('click',reset);
 yes.addEventListener('click',()=>{
  if(yes.disabled)return;
  showErr(errNode,'');
  yes.disabled=true;cancel.disabled=true;yes.textContent='Working…';
  Promise.resolve().then(()=>onConfirm()).then(reset,e=>{reset();showErr(errNode,e?.message||String(e));});
 });
 bar.append(msg,yes,cancel);
 wrap.append(trigger,bar);
 return {el:wrap,button:trigger,reset,setDisabled(v){trigger.disabled=!!v;if(v)reset();}};
}

function presetCopy(kind,customerName,newTargetDate,blockerSummary){
 const name=(customerName||'there').trim();
 const target=newTargetDate?` by ${newTargetDate}`:' within our updated target delivery window';
 if(kind==='blueprint_delay_update'){
  return {
   subject:'Update on your SPRY AI Blueprint target delivery window',
   body:`Hi ${name},\n\nWe are currently completing our team's approval of your SPRY AI Blueprint. Due to current volume, we are adjusting our target delivery window and now expect to publish your Blueprint${target}.\n\nThis schedule update is provided proactively to keep you informed and does not modify the terms of our Agreement. Your workspace remains active, and we will notify you as soon as your Blueprint is ready.\n\nIf you have any questions, reply directly to hello@wekeepyouspry.com.\n\nBest,\nThe We Keep You Spry Team`
  };
 }
 if(kind==='blueprint_revision_window'){
  return {
   subject:'Your SPRY AI Blueprint 7-day included revision window',
   body:`Hi ${name},\n\nThis note confirms that your included 7-day Blueprint revision window is open. If you would like any adjustments to priorities, workflows, or assumptions based on your intake, please reply to hello@wekeepyouspry.com with your notes before the window closes.\n\nBest,\nThe We Keep You Spry Team`
  };
 }
 if(kind==='client_caused_delay_extension'){
  const blocker=(blockerSummary||'').trim()||'[summarize pending client access, approval, or input]';
  return {
   subject:'Schedule update & target-date extension — SPRY Implementation',
   body:`Hi ${name},\n\nPer the scheduling and client-dependency terms of our Agreement, we are documenting a timeline extension while we await the following client-side dependency:\n\nPending dependency: ${blocker}\n\nAccordingly, our revised target milestone date is adjusted to${target}. Once this item is resolved, we will resume active delivery on the updated schedule.\n\nPlease reply to hello@wekeepyouspry.com when ready.\n\nBest,\nThe We Keep You Spry Team`
  };
 }
 if(kind==='spry_schedule_update'){
  return {
   subject:'Schedule update on your SPRY engagement',
   body:`Hi ${name},\n\nWe are writing to share an updated target schedule for your current deliverables. We now target completion${target}.\n\nThis schedule notice is provided in good faith without admission of breach or liability and does not alter the remaining terms of our Agreement. Reply to hello@wekeepyouspry.com with any questions.\n\nBest,\nThe We Keep You Spry Team`
  };
 }
 return {
  subject:'Written reconciliation statement — SPRY engagement',
  body:`Hi ${name},\n\nPursuant to the termination and reconciliation terms of our Agreement, please find our written reconciliation summary for this engagement reflecting cash paid on this order less earned work performed to date, non-refundable payment-processing fees, and noncancelable third-party pass-through costs incurred.\n\nAny discretionary or negotiated settlement payment is conditioned on written confirmation of full and final release. Please reply to hello@wekeepyouspry.com to confirm.\n\nBest,\nThe We Keep You Spry Team`
 };
}

function renderOrderCard(ord,contact,token,reload){
 const card=el('div',null,'of-order-card');
 const isBlueprint=ord.tier==='blueprint';
 const customerName=contact?.name||'this customer';
 const statusLine=el('p','','of-inline-status');statusLine.setAttribute('role','status');

 // ── STRIP 1: Financial & Net-Retained Cap Bar ──
 const strip1=el('div',null,'of-strip1');
 const headRow=el('div',null,'of-strip1-head');
 const pills=el('div',null,'of-pills');
 pills.append(el('span',ord.tier_label,'cockpit-pill pill-info'));
 if(ord.is_comped_or_zero)pills.append(el('span','$0 / TEST100 Comped','cockpit-pill pill-muted'));
 if(ord.dispute_state&&ord.dispute_state!=='none')pills.append(el('span',`Dispute: ${ord.dispute_state}`,'cockpit-pill pill-danger'));
 if(isBlueprint){
  if(ord.policy_clocks?.cancel_24h_open)pills.append(el('span',`24h cancel open · ${fmtRemaining(ord.policy_clocks.cancel_24h_remaining_ms)} left`,'cockpit-clock clock-warn'));
  else pills.append(el('span','24h cancel closed','cockpit-clock clock-good'));
  if(ord.policy_clocks?.revision_7d_open)pills.append(el('span',`7d revision open · ${fmtRemaining(ord.policy_clocks.revision_7d_remaining_ms)} left`,'cockpit-clock clock-info'));
 }else{
  pills.append(el('span','14d written cure window','cockpit-clock clock-neutral'));
  if(ord.blueprint_credit_locked)pills.append(el('span','$1,500 Credit LOCKED','cockpit-pill pill-warn'));
 }

 const strip1Err=makeErr();
 const actions1=el('div',null,'of-strip1-actions');
 const copyBtn=el('button','Copy Net-Retained Statement','btn-quiet-sm');copyBtn.type='button';
 copyBtn.addEventListener('click',async()=>{
  showErr(strip1Err,'');
  try{
   await navigator.clipboard.writeText(ord.net_retained_statement||'');
   statusLine.textContent='Copied counsel-safe Net-Retained Statement to clipboard.';
  }catch(e){showErr(strip1Err,'Clipboard unavailable: '+(e?.message||String(e)));}
 });
 const packetBtn=el('button','Export Dispute Packet','btn-quiet-sm');packetBtn.type='button';
 packetBtn.addEventListener('click',async()=>{
  if(packetBtn.disabled)return;
  showErr(strip1Err,'');
  packetBtn.disabled=true;packetBtn.textContent='Exporting…';
  try{
   const pkt=await funnelRequest(token,'admin/commercial/dispute-packet?'+new URLSearchParams({order:ord.order_id}));
   const blob=new Blob([JSON.stringify(pkt,null,2)],{type:'application/json'});
   const href=URL.createObjectURL(blob);
   const a=el('a');a.href=href;a.download=`SPRY-dispute-packet-${ord.order_id.slice(0,8)}.json`;a.click();
   setTimeout(()=>URL.revokeObjectURL(href),1500);
   statusLine.textContent='Exported 1-click Dispute Evidence Packet (.json).';
  }catch(e){showErr(strip1Err,e?.message||String(e));}
  finally{packetBtn.disabled=false;packetBtn.textContent='Export Dispute Packet';}
 });
 actions1.append(copyBtn,packetBtn);
 headRow.append(pills,actions1);

 const metrics=el('div',null,'of-metrics');
 for(const [lbl,val,em] of [
  ['Gross Collected',money(ord.gross_cents),false],
  ['Stripe Fee',ord.stripe_fee_observed?money(ord.stripe_fee_cents):`${money(ord.stripe_fee_cents)} (unobserved)`,false],
  ['Pass-Through Costs',money(ord.pass_through_cost_cents),false],
  ['Prior Refunds',ord.goodwill_refunded_cents>0?`${money(ord.refunded_cents)} (${money(ord.goodwill_refunded_cents)} goodwill)`:money(ord.refunded_cents),false],
  ['Net-Retained Cap',money(ord.net_retained_cap_cents),true]
 ]){
  const cell=el('div',null,'of-metric'+(em?' is-cap':''));
  cell.append(el('span',lbl,'of-metric-label'),el('strong',val,'of-metric-val'));
  metrics.append(cell);
 }
 strip1.append(headRow,metrics,strip1Err);
 card.append(strip1);

 // ── STRIP 2: Written Notice Composer (collapsible <details>) ──
 const strip2=el('details',null,'of-drawer');
 strip2.append(el('summary',`Written Notice Composer · ${ord.notices?.length||0} sent`));
 const noticePresets=isBlueprint
  ?[
    ['blueprint_delay_update','Target-Window Delay Update (Non-Admission)'],
    ['blueprint_revision_window','Free Revision / Cure Window Confirmation']
   ]
  :[
    ['client_caused_delay_extension','Client-Caused Delay / Timeline Extension (MSA)'],
    ['spry_schedule_update','SPRY Schedule Update (Non-Admission)'],
    ['termination_reconciliation','Written Termination Reconciliation Statement']
   ];
 const kindSel=select(noticePresets,noticePresets[0][0]);
 const targetDateIn=input('','date');
 const blockerIn=textArea('',2);
 blockerIn.placeholder='Required for client-caused delay: summarize pending client access, approval, or input…';
 const blockerWrap=field('Client-side blocker summary',blockerIn);
 const initDraft=presetCopy(kindSel.value,customerName,targetDateIn.value,blockerIn.value);
 const subjIn=input(initDraft.subject);
 const bodyIn=textArea(initDraft.body,6);
 const noticeErr=makeErr();

 const syncNoticePreset=()=>{
  blockerWrap.hidden=kindSel.value!=='client_caused_delay_extension';
  const d=presetCopy(kindSel.value,customerName,targetDateIn.value,blockerIn.value);
  subjIn.value=d.subject;bodyIn.value=d.body;
 };
 blockerWrap.hidden=kindSel.value!=='client_caused_delay_extension';
 kindSel.addEventListener('change',syncNoticePreset);
 targetDateIn.addEventListener('change',syncNoticePreset);
 blockerIn.addEventListener('change',()=>{if(kindSel.value==='client_caused_delay_extension')syncNoticePreset();});

 const sendNoticeCtrl=inlineConfirm({
  label:'Send Written Notice',
  cls:'btn-secondary',
  confirmLabel:'Yes, Send Notice',
  errNode:noticeErr,
  getConfirmText:()=>{
   if(subjIn.value.trim().length<3)throw Error('Enter a subject (3+ characters).');
   if(bodyIn.value.trim().length<10)throw Error('Enter a notice body (10+ characters).');
   if(FORBIDDEN_PROVIDER_RE.test(subjIn.value)||FORBIDDEN_PROVIDER_RE.test(bodyIn.value))throw Error('Remove internal AI vendor/model names before sending.');
   if(kindSel.value==='client_caused_delay_extension'){
    if(blockerIn.value.trim().length<5)throw Error('Summarize the client-side blocker (5+ characters).');
    if(!targetDateIn.value)throw Error('Select the revised target date.');
   }
   return `Confirm: Send "${subjIn.value.trim()}" to ${contact?.email||customerName}?`;
  },
  onConfirm:async()=>{
   const res=await funnelRequest(token,'admin/commercial/order-notice',{
    order_id:ord.order_id,
    notice_kind:kindSel.value,
    subject:subjIn.value.trim(),
    body:bodyIn.value.trim(),
    ...(targetDateIn.value?{new_target_date:targetDateIn.value}:{}),
    ...(blockerIn.value.trim()?{blocker_summary:blockerIn.value.trim()}:{})
   });
   statusLine.textContent=`Notice sent and logged (Resend ID: ${res?.resend_email_id||'recorded'}).`;
   await reload();
  }
 });

 strip2.append(
  el('p','All presets use locked counsel-safe non-admission copy and block internal vendor names. Every sent notice is logged for dispute defense.','muted'),
  field('Notice type',kindSel),
  field('Revised target date (optional; required for client-caused delay)',targetDateIn),
  blockerWrap,
  field('Email subject',subjIn),
  field('Email body (editable preview)',bodyIn),
  sendNoticeCtrl.el,
  noticeErr
 );
 if(ord.notices?.length){
  const hist=el('div',null,'of-log-list');
  hist.append(el('strong','Sent notices log'));
  for(const n of ord.notices){
   hist.append(el('p',`${fmtDate(n.created_at)} · ${n.notice_kind} · "${n.subject}"${n.new_target_date?` · target ${n.new_target_date}`:''}`,'of-log-row'));
  }
  strip2.append(hist);
 }
 card.append(strip2);

 // ── STRIP 3: Controlled Refund & Agency Drawer (collapsed by default) ──
 const strip3=el('details',null,'of-drawer of-drawer-refund');
 strip3.append(el('summary',`Controlled Refund & Agency Drawer · ${money(ord.refundable_remaining_cents)} refundable`));
 const refundErr=makeErr();

 if(ord.is_comped_or_zero){
  strip3.append(el('p','This is a $0 / TEST100 complimentary order. Refunds are disabled.','cockpit-alert alert-warn'));
 }else if(ord.refundable_remaining_cents<=0){
  strip3.append(el('p','No refundable balance remains on this order.','muted'));
 }else{
  let attemptKey='ref-'+ord.order_id.slice(0,8)+'-'+crypto.randomUUID().slice(0,12);
  const bumpKey=()=>{attemptKey='ref-'+ord.order_id.slice(0,8)+'-'+crypto.randomUUID().slice(0,12);};

  const amountDollarsIn=input('','number');amountDollarsIn.min='1';amountDollarsIn.step='0.01';
  const refundKindSel=select(
   isBlueprint
    ?[
      ['goodwill_courtesy','Goodwill Courtesy (preserves workspace & $1,500 credit · max $150)'],
      ['cancellation_24h',`${refundFacts.cancelHours}h Pre-Delivery Cancel (${refundFacts.amount} — less ${refundFacts.fee} flat admin fee)`+(ord.policy_clocks?.cancel_24h_open?'':' (window closed)')],
      ['reconciliation_settlement','Uncured Defect / Net Settlement Refund'],
      ['duplicate_correction','Duplicate Charge Correction']
     ]
    :[
      ['reconciliation_settlement','Termination Reconciliation Settlement'],
      ['goodwill_courtesy','Goodwill Courtesy Adjustment (preserves engagement)'],
      ['duplicate_correction','Duplicate Charge Correction']
     ],
   isBlueprint?'goodwill_courtesy':'reconciliation_settlement'
  );

  // Blueprint quick presets ($100 / $150 goodwill, or 24h pre-delivery cancel less the flat admin fee from refundFacts)
  if(isBlueprint){
   const presetRow=el('div',null,'cockpit-inline of-preset-row');
   const btn100=el('button','Goodwill $100','btn-quiet-sm');btn100.type='button';
   btn100.addEventListener('click',()=>{refundKindSel.value='goodwill_courtesy';amountDollarsIn.value='100.00';bumpKey();syncSettlementGate();});
   const btn150=el('button','Goodwill $150','btn-quiet-sm');btn150.type='button';
   btn150.addEventListener('click',()=>{refundKindSel.value='goodwill_courtesy';amountDollarsIn.value='150.00';bumpKey();syncSettlementGate();});
   const btnCancel24=el('button',`${refundFacts.cancelHours}h Cancel (${refundFacts.amount} · −${refundFacts.fee} admin fee)`,'btn-danger-outline');btnCancel24.type='button';
   btnCancel24.disabled=!ord.policy_clocks?.cancel_24h_open;
   btnCancel24.addEventListener('click',()=>{refundKindSel.value='cancellation_24h';amountDollarsIn.value=(Math.max(0,ord.refundable_remaining_cents-refundFacts.feeDollars*100)/100).toFixed(2);bumpKey();syncSettlementGate();});
   presetRow.append(btn100,btn150,btnCancel24);
   strip3.append(presetRow);
   amountDollarsIn.value='100.00';
  }else{
   // Transformation / Partnership Reconciliation Calculator
   const calcBox=el('div',null,'of-calc-box');
   calcBox.append(el('strong',`Reconciliation Calculator${ord.blueprint_credit_locked?' ($8,500 cash cap — $1,500 Blueprint credit LOCKED)':''}`));
   const earnedIn=input('0','number');earnedIn.min='0';earnedIn.step='1';
   const thirdPartyIn=input((ord.pass_through_cost_cents/100).toFixed(2),'number');thirdPartyIn.min='0';thirdPartyIn.step='0.01';
   const calcSummary=el('p','','of-calc-summary');
   const recompute=()=>{
    const earnedCents=Math.max(0,Math.round((Number(earnedIn.value)||0)*100));
    const thirdCents=Math.max(0,Math.round((Number(thirdPartyIn.value)||0)*100));
    const netDue=Math.max(0,Math.min(ord.refundable_remaining_cents,ord.gross_cents-earnedCents-thirdCents-ord.refunded_cents));
    amountDollarsIn.value=(netDue/100).toFixed(2);
    calcSummary.textContent=`Cash Paid ${money(ord.gross_cents)} − Earned Work ${money(earnedCents)} − Noncancelable 3P ${money(thirdCents)} − Prior Refunds ${money(ord.refunded_cents)} = Net Refund Due ${money(netDue)} (hard cap ${money(ord.refundable_remaining_cents)})`;
    bumpKey();syncSettlementGate();
   };
   earnedIn.addEventListener('input',recompute);
   thirdPartyIn.addEventListener('input',recompute);
   calcBox.append(field('Earned work performed to date ($)',earnedIn),field('Noncancelable 3P expenses ($)',thirdPartyIn),calcSummary);
   strip3.append(calcBox);
   recompute();
  }

  const releaseCheck=input('','checkbox');
  const releaseWrap=el('label',null,'cockpit-check-inline of-release-gate');
  releaseWrap.append(releaseCheck,el('span','I confirm a signed written Settlement & Release agreement is on file (mandatory for refunds over $500).'));

  function syncSettlementGate(){
   const cents=Math.round((Number(amountDollarsIn.value)||0)*100);
   const needed=cents>50000&&refundKindSel.value!=='cancellation_24h';
   releaseWrap.hidden=!needed;
   if(!needed)releaseCheck.checked=false;
  }
  amountDollarsIn.addEventListener('input',()=>{bumpKey();syncSettlementGate();});
  refundKindSel.addEventListener('change',()=>{bumpKey();syncSettlementGate();});
  syncSettlementGate();

  // Linked Agency Action radio group (for Transformation / Partnership or any order with linked agency project)
  let agencyActionValue='none';
  const agencyBox=el('fieldset',null,'of-agency-box');
  if(!isBlueprint||ord.agency_project){
   agencyBox.append(el('legend',ord.agency_project?`Linked Agency Action · Project "${ord.agency_project.alias}" (${ord.agency_project.state})`:'Linked Agency Action (no active work order linked)'));
   const radioName='of-agency-'+ord.order_id;
   for(const [val,lbl] of [
    ['none','No Agency Impact'],
    ['freeze_stop_work','Freeze Work Order & Send Masked Stop-Work (zero customer PII)'],
    ['rework_open','Open Agency Defect Rework (no duplicate milestone pay)']
   ]){
    const r=input(val,'radio');r.name=radioName;r.checked=val==='none';
    r.disabled=!ord.agency_project&&val!=='none';
    r.addEventListener('change',()=>{if(r.checked){agencyActionValue=val;bumpKey();}});
    const lb=el('label',null,'cockpit-check-inline');lb.append(r,el('span',lbl));
    agencyBox.append(lb);
   }
  }

  const reasonIn=textArea('',2);reasonIn.placeholder='Audit reason for this refund (8–1,000 characters required)…';
  const sendEmailCheck=input('','checkbox');sendEmailCheck.checked=true;
  const sendEmailWrap=el('label',null,'cockpit-check-inline');
  sendEmailWrap.append(sendEmailCheck,el('span','Send non-admission refund confirmation email to customer'));

  const issueCtrl=inlineConfirm({
   label:'Issue Stripe Refund',
   cls:'btn-danger-outline',
   confirmLabel:'Yes, Issue Refund',
   errNode:refundErr,
   getConfirmText:()=>{
    const cents=Math.round((Number(amountDollarsIn.value)||0)*100);
    if(!Number.isSafeInteger(cents)||cents<=0)throw Error('Enter a positive refund amount.');
    if(cents>ord.refundable_remaining_cents)throw Error(`Amount (${money(cents)}) exceeds remaining refundable cash (${money(ord.refundable_remaining_cents)}).`);
    if(refundKindSel.value==='cancellation_24h'&&!ord.policy_clocks?.cancel_24h_open)throw Error('24h pre-delivery cancellation window has closed.');
    if(refundKindSel.value==='goodwill_courtesy'&&isBlueprint&&ord.goodwill_refunded_cents+cents>15000)throw Error('Goodwill courtesy refunds preserving Blueprint entitlement are capped at $150.00 total.');
    if(cents>50000&&refundKindSel.value!=='cancellation_24h'&&!releaseCheck.checked)throw Error('Confirm signed Settlement & Release agreement before issuing refunds over $500.');
    if(reasonIn.value.trim().length<8)throw Error('Provide an audit reason of at least 8 characters.');
    return `Confirm: Issue ${money(cents)} ${refundKindSel.value.replaceAll('_',' ')} Stripe refund to ${customerName}?`;
   },
   onConfirm:async()=>{
    const cents=Math.round((Number(amountDollarsIn.value)||0)*100);
    const res=await funnelRequest(token,'admin/commercial/order-refund',{
     order_id:ord.order_id,
     amount_cents:cents,
     refund_kind:refundKindSel.value,
     reason:reasonIn.value.trim(),
     idempotency_key:attemptKey,
     settlement_release_confirmed:releaseCheck.checked,
     agency_action:agencyActionValue,
     send_email:sendEmailCheck.checked
    });
    bumpKey();
    statusLine.textContent=`Refund issued (${res?.stripe_refund_id||'recorded'})${res?.preserves_entitlement?' — workspace & credit preserved.':''}`;
    await reload();
   }
  });

  strip3.append(
   field('Refund type',refundKindSel),
   field('Refund amount ($ USD)',amountDollarsIn),
   releaseWrap,
   ...((!isBlueprint||ord.agency_project)?[agencyBox]:[]),
   field('Audit reason (required)',reasonIn),
   sendEmailWrap,
   issueCtrl.el,
   refundErr
  );
 }

 if(ord.refunds?.length){
  const rHist=el('div',null,'of-log-list');
  rHist.append(el('strong','Refund ledger'));
  for(const r of ord.refunds){
   rHist.append(el('p',`${fmtDate(r.created_at)} · ${money(r.amount_cents)} · ${r.refund_kind} · ${r.preserves_entitlement?'Entitlement preserved':'Entitlement revoked'} · ${r.stripe_refund_id||'—'}`,'of-log-row'));
  }
  strip3.append(rHist);
 }

 card.append(strip3,statusLine);
 return card;
}

export async function mountOrderFinancials(container,token,clientId,isCurrent=()=>true){
 if(!container||!token||!clientId)return;
 container.replaceChildren();
 const section=el('section',null,'cockpit-card of-root');
 section.dataset.helpTarget='order-financials';
 const head=el('div',null,'cockpit-header-top');
 head.append(el('h4','Order Financials, Notices & Refunds'));
 const reloadBtn=el('button','Refresh financials','btn-quiet-sm');reloadBtn.type='button';
 head.append(reloadBtn);
 const body=el('div',null,'of-body');
 body.append(el('p','Loading order financials & net-retained cap…','muted'));
 section.append(head,body);
 container.append(section);

 async function load(){
  reloadBtn.disabled=true;
  try{
   const data=await funnelRequest(token,'admin/commercial/order-financials?'+new URLSearchParams({client:clientId}));
   if(!isCurrent())return;
   body.replaceChildren();
   const orders=Array.isArray(data?.orders)?data.orders:[];
   if(!orders.length){
    body.append(el('p','No orders recorded for this workspace yet.','muted'));
    return;
   }
   for(const ord of orders){
    body.append(renderOrderCard(ord,data.contact,token,load));
   }
  }catch(e){
   if(!isCurrent())return;
   body.replaceChildren(el('p','Order financials unavailable: '+(e?.message||String(e)),'cockpit-err'));
  }finally{
   reloadBtn.disabled=false;
  }
 }
 reloadBtn.addEventListener('click',load);
 await load();
}
