import {attachActiveClock} from './conversion-active-time.js';
import {funnelRequest} from './funnel-client.js';

const el=(name,text,cls)=>{const x=document.createElement(name);if(text!==undefined&&text!==null)x.textContent=String(text);if(cls)x.className=cls;return x;};
const field=(label,node)=>{const x=el('label',label);x.append(node);return x;};
const button=(label,run,cls)=>{const x=el('button',label,cls);x.type='button';x.addEventListener('click',()=>Promise.resolve(run(x)).catch(e=>{const s=x.closest('[data-cockpit-root]')?.querySelector('[data-bp-status]')||x.closest('section')?.querySelector('[data-bp-status]');if(s)s.textContent=e.message;}));return x;};
const select=(opts,value)=>{const x=el('select');for(const [v,label] of opts){const o=el('option',label);o.value=v;x.append(o);}x.value=value;return x;};
const textArea=(value,rows=4)=>{const x=el('textarea');x.rows=rows;x.value=value??'';return x;};
const input=(value,type='text')=>{const x=el('input');x.type=type;x.value=value??'';return x;};
const money=v=>Number.isSafeInteger(v)?'$'+(v/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'unavailable';
const categories=['implementation_labor','partners','ai_usage','infrastructure','qa','support_reserve','contingency','blueprint_fulfillment','other_attributable'];
const headers=['Executive summary','Current technology','Prioritized opportunities','Architecture','Cost assumptions','Automation inventory','Security and permissions','30/60/90 roadmap','Three quick wins','Implementation options','Workflow inventory','AI workforce blueprint','Technology alternatives','Build specifications','Personalized prompt library','Learning curriculum','Ownership transfer','Acceptance and rollback','First five weeks','Finished work','For your situation','What we would skip'];

const HOUR=3600000,DAY=86400000;
const BUYER_LABELS={owner:'Business Owner',solo:'Solo / Independent',personal:'Personal / Individual',multi_venture:'Multi-Venture',functional:'Department / Functional',division:'Division Leader',ai_leader:'Technology / AI Leader',pe:'PE / Portfolio',champion:'Internal Champion',combined:'Combined'};

function fmtCT(iso){
 if(!iso||!Number.isFinite(Date.parse(iso)))return '—';
 return new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(iso));
}
function toCentralLocalInput(date){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(date).map(p=>[p.type,p.value]));
 const hh=parts.hour==='24'?'00':parts.hour;
 return `${parts.year}-${parts.month}-${parts.day}T${hh}:${parts.minute}`;
}
function centralLocalToIso(localStr){
 const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localStr||'');
 if(!m)return null;
 const [,Y,Mo,D,H,Mi]=m.map(Number);
 let utc=Date.UTC(Y,Mo-1,D,H,Mi);
 for(let i=0;i<2;i++){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(new Date(utc)).map(p=>[p.type,Number(p.value)]));
  const h=parts.hour===24?0:parts.hour;
  utc+=Date.UTC(Y,Mo-1,D,H,Mi)-Date.UTC(parts.year,parts.month-1,parts.day,h,parts.minute);
 }
 return new Date(utc).toISOString();
}
function snapOvernightTo9amCT(date){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).formatToParts(date).map(p=>[p.type,Number(p.value)]));
 const h=parts.hour===24?0:parts.hour;
 if(h>=9&&h<20)return date;
 const base=new Date(Date.UTC(parts.year,parts.month-1,parts.day+(h>=20?1:0),12,0));
 const y=base.getUTCFullYear(),mo=String(base.getUTCMonth()+1).padStart(2,'0'),da=String(base.getUTCDate()).padStart(2,'0');
 return new Date(centralLocalToIso(`${y}-${mo}-${da}T09:00`));
}
function fmtHM(ms){
 const totalMin=Math.max(0,Math.floor(ms/60000));
 const h=Math.floor(totalMin/60),m=totalMin%60;
 return h>0?`${h}h ${m}m`:`${m}m`;
}
function fmtDH(ms){
 const totalH=Math.max(0,Math.floor(ms/HOUR));
 const d=Math.floor(totalH/24),h=totalH%24;
 return d>0?`${d}d ${h}h`:`${h}h`;
}

// Live 3-clock computation: 24h Refund Window, 72h Delivery SLA, 7-Day Free Revision Window
function computeClocks(item,now=Date.now()){
 const isPublished=item.state==='published';
 const paidMs=item.paid_at?Date.parse(item.paid_at):NaN;
 const subMs=item.submitted_at?Date.parse(item.submitted_at):item.created_at?Date.parse(item.created_at):NaN;
 const pubMs=item.published_at?Date.parse(item.published_at):NaN;

 let refund=null;
 if(!isPublished&&Number.isFinite(paidMs)){
  const elapsed=now-paidMs,left=24*HOUR-elapsed;
  refund=left>0
   ?{safe:false,tone:'warn',text:`Refund window: ${fmtHM(left)} left — wait to review`}
   :{safe:true,tone:'good',text:'Safe to review (refund window closed)'};
 }

 let sla=null;
 if(!isPublished&&Number.isFinite(subMs)){
  const elapsed=now-subMs,left=72*HOUR-elapsed,agoH=Math.max(0,Math.floor(elapsed/HOUR));
  const deadline=subMs+72*HOUR;
  if(left<=0)sla={overdue:true,tone:'danger',deadline,text:`Submitted ${agoH}h ago · Overdue by ${fmtHM(-left)}`};
  else sla={overdue:false,tone:elapsed>=60*HOUR?'danger':elapsed>=48*HOUR?'warn':'neutral',deadline,text:`Submitted ${agoH}h ago · ${Math.ceil(left/HOUR)}h left`};
 }

 let revision=null;
 if(isPublished&&Number.isFinite(pubMs)){
  const left=7*DAY-(now-pubMs);
  revision=left>0
   ?{open:true,tone:'info',text:`Free revision window: ${fmtDH(left)} left`}
   :{open:false,tone:'muted',text:'Revision window closed'};
 }
 return {refund,sla,revision};
}

function statusPill(item,clocks){
 const findings=Array.isArray(item.qa_findings)?item.qa_findings.length:0;
 if(item.state==='published')return {label:'Published',cls:'pill-good'};
 if(item.state==='scheduled')return {label:`Scheduled · ${fmtCT(item.scheduled_release_at)}`,cls:'pill-info'};
 if(item.state==='held')return {label:'Held',cls:'pill-warn'};
 if(item.state==='rejected')return {label:'Rejected',cls:'pill-muted'};
 if(item.state==='needs_qa')return {label:findings?`Flagged (${findings})`:'Needs QA',cls:'pill-danger'};
 if(clocks?.sla?.overdue)return {label:'Overdue',cls:'pill-danger'};
 if(item.state==='approved')return {label:'Approved',cls:'pill-good'};
 return {label:'Ready',cls:'pill-good'};
}

export async function renderBlueprintReview(root,token,isCurrent){
 const api=(p,b)=>funnelRequest(token,'admin/blueprints'+p,b);
 root.dataset.cockpitRoot='true';
 root.className='cockpit-root';
 root.replaceChildren();

 const topBar=el('div',null,'cockpit-topbar');
 topBar.append(el('h2','Founder Review Cockpit'));
 const status=el('p','Loading Blueprint review queue…','cockpit-status');
 status.dataset.bpStatus='true';status.setAttribute('role','status');
 topBar.append(status);
 root.append(topBar);

 let queue=[],policy=null,selected=null,details=null,proposed=null,working=false,rootFixRows=null;
 let reviewed=new Map(),observedClock=null,activePdfUrl=null,activeTab='pdf',queueFilter='all',queueSearch='';

 const revokePdf=()=>{if(activePdfUrl){URL.revokeObjectURL(activePdfUrl);activePdfUrl=null;}};

 const recordReviewTime=async()=>{
  const minutes=observedClock?.take()||0;
  if(minutes<1||!isCurrent())return;
  try{await funnelRequest(token,'admin/conversion/measurement',{action:'observed_time',id:crypto.randomUUID(),category:'blueprint_review_observed',minutes});}
  catch{if(isCurrent())status.textContent+=' Observed time receipt unavailable; approval unchanged.';}
 };

 const layout=el('div',null,'cockpit-layout');
 const railPane=el('aside',null,'cockpit-rail');
 const mainPane=el('div',null,'cockpit-main');
 layout.append(railPane,mainPane);

 const drawersPane=el('div',null,'cockpit-drawers');
 const rootFixPane=el('div'),batchPane=el('div'),policyPane=el('div');
 drawersPane.append(rootFixPane,batchPane,policyPane);
 root.append(layout,drawersPane);

 async function act(action,payload,confirmText){
  if(working)return null;
  if(confirmText&&!confirm(confirmText))return null;
  working=true;status.textContent='Submitting authenticated action…';
  try{
   const r=await api(action,payload);
   status.textContent=r?.published?'Published — delivery email is separately queued.':r?.schedule?.scheduled?`Scheduled for ${fmtCT(r.schedule.scheduled_release_at)}.`:r?.schedule?.canceled?'Schedule canceled — returned to Ready.':r?.override?.overridden?'Flag overridden with MFA audit — ready to push or schedule.':'Action recorded.';
   if(action==='/action'&&['approve','approve_and_release','release'].includes(payload.action))await recordReviewTime();
   if(action==='/schedule')await recordReviewTime();
   await refresh(selected);
   return r;
  }catch(e){status.textContent=e.message;return null;}
  finally{working=false;}
 }

 async function refresh(preferred){
  const d=await api('');
  if(!isCurrent())return;
  if(d.observed_time_enabled&&!observedClock){
   observedClock=attachActiveClock(root,isCurrent);
   topBar.append(el('p','Internal founder-time measurement active (recorded on approval/schedule/release).','muted'));
  }
  queue=d.queue||[];policy=d.policy;
  selected=queue.some(x=>x.client_id===preferred)?preferred:queue[0]?.client_id||null;
  for(const [client,sha] of reviewed){
   if(!queue.some(c=>c.client_id===client&&c.report_sha256===sha&&c.state==='ready_for_founder_review'&&!c.has_hold))reviewed.delete(client);
  }
  renderQueue();
  renderRootFixDrawer();
  renderBatchDrawer();
  renderPolicyDrawer();
  if(selected)await open(selected);
  else{revokePdf();mainPane.replaceChildren(el('p','No Blueprint candidates in the queue yet.','cockpit-empty'));}
 }

 function renderQueue(){
  railPane.replaceChildren();
  railPane.append(el('h3','Review Queue'));
  const search=input(queueSearch);search.placeholder='Search customer or buyer…';
  const filter=select([
   ['all','All statuses'],
   ['safe_now','Safe to review now (past 24h refund)'],
   ['ready_for_founder_review','Ready to push'],
   ['needs_qa','Flagged / Needs QA'],
   ['scheduled','Scheduled'],
   ['approved','Approved (unreleased)'],
   ['held','Held'],
   ['published','Published']
  ],queueFilter);

  const summary=el('p',null,'cockpit-queue-summary');
  const listing=el('div',null,'cockpit-queue-list');

  function paintList(){
   queueSearch=search.value;queueFilter=filter.value;
   listing.replaceChildren();
   const now=Date.now();
   const pending=queue.filter(r=>!['published','rejected'].includes(r.state)).length;
   const safeCount=queue.filter(r=>!['published','rejected'].includes(r.state)&&computeClocks(r,now).refund?.safe).length;
   const overdueCount=queue.filter(r=>!['published','rejected'].includes(r.state)&&computeClocks(r,now).sla?.overdue).length;
   summary.textContent=`${pending} pending · ${safeCount} safe now · ${overdueCount} overdue`;

   const matches=queue.filter(r=>{
    const clocks=computeClocks(r,now);
    const filterOk=filter.value==='all'
     ?true
     :filter.value==='safe_now'
      ?(!['published','rejected'].includes(r.state)&&clocks.refund?.safe===true)
      :r.state===filter.value;
    const hay=[r.name,r.buyer_family,r.buyer,r.scope,r.state].join(' ').toLowerCase();
    return filterOk&&hay.includes(search.value.toLowerCase());
   });

   for(const r of matches){
    const clocks=computeClocks(r,now);
    const pill=statusPill(r,clocks);
    const card=el('button',null,'cockpit-qcard'+(r.client_id===selected?' is-selected':''));
    card.type='button';
    card.addEventListener('click',()=>{selected=r.client_id;paintList();open(selected).catch(e=>{status.textContent=e.message;});});

    const head=el('div',null,'cockpit-qcard-head');
    head.append(el('strong',r.name||'Workspace'),el('span',pill.label,'cockpit-pill '+pill.cls));
    const sub=el('div',`${BUYER_LABELS[r.buyer_family||r.buyer]||r.buyer_family||r.buyer||r.scope||'Blueprint'} · rev ${r.revision}`,'cockpit-qcard-sub');
    const clockWrap=el('div',null,'cockpit-clocks');
    if(clocks.refund)clockWrap.append(el('span',clocks.refund.text,'cockpit-clock clock-'+clocks.refund.tone));
    if(clocks.sla)clockWrap.append(el('span',clocks.sla.text,'cockpit-clock clock-'+clocks.sla.tone));
    if(clocks.revision)clockWrap.append(el('span',clocks.revision.text,'cockpit-clock clock-'+clocks.revision.tone));

    card.append(head,sub,clockWrap);
    listing.append(card);
   }
   if(!matches.length)listing.append(el('p','No Blueprints match this filter.','muted'));
  }

  search.addEventListener('input',paintList);
  filter.addEventListener('change',paintList);
  railPane.append(search,filter,summary,listing);
  paintList();
 }

 async function open(client){
  status.textContent='Opening exact private revision…';
  const d=await api('/detail?'+new URLSearchParams({client,revision:'0'}));
  if(!isCurrent()||selected!==client)return;
  details=d;proposed=null;
  drawDetail();
  status.textContent='Exact revision loaded. Nothing is published until you push or schedule.';
 }

 function drawDetail(){
  revokePdf();
  const d=details,c=d.candidate,pol=d.policy;
  const clocks=computeClocks(c);
  const pill=statusPill(c,clocks);
  mainPane.replaceChildren();

  // 1. Top Review Header with 3 Live Customer Clocks
  const header=el('section',null,'cockpit-card cockpit-header');
  const hTop=el('div',null,'cockpit-header-top');
  const hTitle=el('div');
  hTitle.append(
   el('h3',`${c.client_name||queue.find(x=>x.client_id===c.client_id)?.name||'Workspace'} — Revision ${c.revision}`),
   el('p',`${BUYER_LABELS[c.buyer_family]||c.buyer_family||c.intake?.automation_scope||'Blueprint'} · SHA ${c.export_json.report_sha256.slice(0,14)}${c.founder_override_at?' · MFA Override recorded':''}`,'muted')
  );
  hTop.append(hTitle,el('span',pill.label,'cockpit-pill '+pill.cls));
  header.append(hTop);

  const headerClocks=el('div',null,'cockpit-clocks cockpit-clocks-lg');
  if(clocks.refund)headerClocks.append(el('span',clocks.refund.text,'cockpit-clock clock-'+clocks.refund.tone));
  if(clocks.sla)headerClocks.append(el('span',clocks.sla.text,'cockpit-clock clock-'+clocks.sla.tone));
  if(clocks.revision)headerClocks.append(el('span',clocks.revision.text,'cockpit-clock clock-'+clocks.revision.tone));
  if(headerClocks.childNodes.length)header.append(headerClocks);
  if(c.held_reason)header.append(el('p','HOLD: '+c.held_reason,'cockpit-alert alert-warn'));
  if(c.founder_override_reason)header.append(el('p','MFA Override reason: '+c.founder_override_reason,'cockpit-alert alert-info'));
  mainPane.append(header);

  // 2. Top Push Bar (Push Now, +24h, +48h, Custom hrs, CT Date/Time picker, Snap 9AM CT, 72h SLA warning)
  const pushBar=el('section',null,'cockpit-card cockpit-pushbar');
  pushBar.append(el('h4','Delivery & Push Controls'));

  const canPushNow=['ready_for_founder_review','approved','scheduled'].includes(c.state)&&!c.held_reason&&!pol.global_pause;
  const canSchedule=['ready_for_founder_review','approved','scheduled'].includes(c.state)&&!c.held_reason&&!pol.global_pause;

  if(c.state==='scheduled'&&c.scheduled_release_at){
   const schedBanner=el('div',null,'cockpit-alert alert-info');
   schedBanner.append(el('strong',`Scheduled to push automatically at ${fmtCT(c.scheduled_release_at)}. `),el('span','Refund and suspension status are re-checked right before delivery.'));
   pushBar.append(schedBanner);
  }

  const pushRow=el('div',null,'cockpit-push-row');
  const pushNowBtn=button('Push Now',()=>{
   const action=c.state==='ready_for_founder_review'?'approve_and_release':'release';
   return act('/action',{client_id:c.client_id,revision:c.revision,action},'Publish this exact reviewed Blueprint to the customer right now? This action is irreversible.');
  },'btn-primary');
  pushNowBtn.disabled=!canPushNow;
  pushRow.append(pushNowBtn);

  const snapCheck=input('','checkbox');snapCheck.checked=true;
  const picker=input(toCentralLocalInput(snapOvernightTo9amCT(new Date(Date.now()+24*HOUR))),'datetime-local');
  const customHrs=input('12','number');customHrs.min='1';customHrs.max='720';customHrs.step='1';customHrs.className='cockpit-hrs-input';
  const slaWarn=el('div',null,'cockpit-sla-warn');

  function setTargetDate(dObj){
   const finalDate=snapCheck.checked?snapOvernightTo9amCT(dObj):dObj;
   picker.value=toCentralLocalInput(finalDate);
   checkSla();
  }
  function checkSla(){
   slaWarn.replaceChildren();
   const iso=centralLocalToIso(picker.value);
   if(!iso||!clocks.sla)return;
   const targetMs=Date.parse(iso);
   if(targetMs>clocks.sla.deadline){
    const latestMs=Math.max(Date.now()+15*60000,clocks.sla.deadline-HOUR);
    slaWarn.append(
     el('span',`⚠ Selected slot (${fmtCT(iso)}) crosses the 72-hour delivery SLA (${fmtCT(new Date(clocks.sla.deadline).toISOString())}). `),
     button('Latest on-time slot',()=>{snapCheck.checked=false;picker.value=toCentralLocalInput(new Date(latestMs));checkSla();},'btn-quiet-sm')
    );
   }
  }

  const plus24=button('+24h',()=>setTargetDate(new Date(Date.now()+24*HOUR)),'btn-quiet');
  const plus48=button('+48h',()=>setTargetDate(new Date(Date.now()+48*HOUR)),'btn-quiet');
  const customBtn=button('Set custom hrs',()=>{const h=Number(customHrs.value);if(!Number.isFinite(h)||h<1||h>720)throw Error('Enter 1–720 hours.');setTargetDate(new Date(Date.now()+h*HOUR));},'btn-quiet');
  plus24.disabled=plus48.disabled=customBtn.disabled=!canSchedule;

  const scheduleBtn=button(c.state==='scheduled'?'Reschedule':'Schedule push',()=>{
   const iso=centralLocalToIso(picker.value);
   if(!iso)throw Error('Choose a valid Central Time date and time.');
   return act('/schedule',{client_id:c.client_id,revision:c.revision,report_sha256:c.export_json.report_sha256,release_at:iso,reason:`Scheduled via cockpit for ${fmtCT(iso)}`},`Schedule this exact Blueprint to publish automatically at ${fmtCT(iso)}?`);
  },'btn-secondary');
  scheduleBtn.disabled=!canSchedule;

  pushRow.append(plus24,plus48);
  if(c.state==='scheduled'){
   pushRow.append(button('Cancel schedule',()=>act('/cancel-schedule',{client_id:c.client_id,revision:c.revision,reason:'Canceled by founder in cockpit'},'Cancel the scheduled push and return this Blueprint to Ready?'),'btn-danger-outline'));
  }
  pushBar.append(pushRow);

  const customRow=el('div',null,'cockpit-schedule-controls');
  const hrsWrap=el('div',null,'cockpit-inline');hrsWrap.append(el('span','Custom hrs:'),customHrs,customBtn);
  const ctWrap=el('div',null,'cockpit-inline');ctWrap.append(el('span','Central Time:'),picker,scheduleBtn);
  const snapLabel=el('label',null,'cockpit-check-inline');snapLabel.append(snapCheck,el('span','Snap overnight (8 PM–9 AM CT) to 9 AM CT'));
  customRow.append(hrsWrap,ctWrap,snapLabel);
  picker.addEventListener('change',checkSla);
  snapCheck.addEventListener('change',()=>{const iso=centralLocalToIso(picker.value);if(iso&&snapCheck.checked)picker.value=toCentralLocalInput(snapOvernightTo9amCT(new Date(iso)));checkSla();});
  pushBar.append(customRow,slaWarn);
  checkSla();
  mainPane.append(pushBar);

  // References populated by editor & regen drawers so flag buttons can jump straight to them
  let sectionDrawerRef=null,sectionNodes={},regenDrawerRef=null,regenSectionSelect=null,regenInstructions=null;

  // 3. Top Flags Panel (shown when flagged / needs_qa)
  const findings=Array.isArray(c.qa_findings)?c.qa_findings:[];
  if(c.state==='needs_qa'||findings.length>0){
   const flagPanel=el('section',null,'cockpit-card cockpit-flags');
   flagPanel.append(el('h4',findings.length?`Reviewer Flags (${findings.length}) — Resolve or Override`:'Needs Independent QA'));
   if(!findings.length){
    flagPanel.append(el('p','This edited revision needs independent QA before it can be pushed or scheduled.','muted'));
   }else{
    for(const f of findings){
     const secName=f.section||'General';
     const issueText=f.issue||JSON.stringify(f);
     const fCard=el('div',null,'cockpit-flag-card');
     fCard.append(el('div',secName,'cockpit-flag-section'),el('p',issueText,'cockpit-flag-issue'));
     const fBtns=el('div',null,'cockpit-flag-actions');
     fBtns.append(
      button('Inspect section',()=>{
       if(sectionDrawerRef)sectionDrawerRef.open=true;
       const node=sectionNodes[secName];
       if(node){node.open=true;node.scrollIntoView({behavior:'smooth',block:'center'});}
       else if(sectionDrawerRef)sectionDrawerRef.scrollIntoView({behavior:'smooth',block:'start'});
      },'btn-quiet-sm'),
      button('Regenerate this section only',()=>{
       if(regenDrawerRef)regenDrawerRef.open=true;
       if(regenSectionSelect&&headers.includes(secName))regenSectionSelect.value=secName;
       if(regenInstructions)regenInstructions.value=`Resolve reviewer flag: ${issueText}`.slice(0,440);
       regenDrawerRef?.scrollIntoView({behavior:'smooth',block:'center'});
      },'btn-quiet-sm')
     );
     fCard.append(fBtns);
     flagPanel.append(fCard);
    }
   }

   const flagActions=el('div',null,'cockpit-flag-resolve');
   const rerunQaBtn=button('Re-run independent QA',async()=>{
    if(!confirm('Run independent AI QA for this exact revision?'))return;
    status.textContent='Independent quality review in progress…';
    const r=await api('/qa',{client_id:c.client_id,revision:c.revision});
    if(!r.ok){status.textContent='QA returned findings: '+(r.findings||[]).map(x=>`${x.section}: ${x.issue}`).join(' | ');return;}
    await refresh(c.client_id);
   },'btn-secondary');
   rerunQaBtn.disabled=!['needs_qa','held'].includes(c.state);
   flagActions.append(rerunQaBtn);

   if(c.state==='needs_qa'){
    const ovBox=el('div',null,'cockpit-override-box');
    ovBox.append(el('strong','MFA Override & Approve (petty or false-positive flag)'));
    const ovReason=textArea('',2);ovReason.placeholder='Why this flag is petty / false positive (12+ characters required for audit log)';
    const logCheck=input('','checkbox');logCheck.checked=true;
    const logLabel=el('label',null,'cockpit-check-inline');logLabel.append(logCheck,el('span','Log as recurring petty flag to fix at root'));
    const ovBtn=button('MFA Override & Approve',()=>{
     if(ovReason.value.trim().length<12)throw Error('Provide an override reason of at least 12 characters.');
     return act('/override-flag',{client_id:c.client_id,revision:c.revision,report_sha256:c.export_json.report_sha256,reason:ovReason.value.trim(),log_root_fix:logCheck.checked},'Record MFA founder override and move this exact Blueprint to Ready for push/schedule?');
    },'btn-primary');
    ovBox.append(ovReason,logLabel,ovBtn);
    flagActions.append(ovBox);
   }
   flagPanel.append(flagActions);
   mainPane.append(flagPanel);
  }

  // 4. Inline PDF + handoff.txt Preview Tabs
  const previewCard=el('section',null,'cockpit-card cockpit-preview');
  const tabBar=el('div',null,'cockpit-tabs');
  const pdfTabBtn=el('button','Blueprint PDF','cockpit-tab'+(activeTab==='pdf'?' is-active':''));pdfTabBtn.type='button';
  const handoffTabBtn=el('button','handoff.txt','cockpit-tab'+(activeTab==='handoff'?' is-active':''));handoffTabBtn.type='button';
  const dlRow=el('div',null,'cockpit-dl-row');
  for(const [fmt,label] of [['pdf','PDF'],['llm-handoff','handoff.txt'],['xlsx','XLSX'],['json','JSON'],['decision-zip','Decision ZIP'],['leadership-pptx','PPTX']]){
   dlRow.append(button('↓ '+label,async()=>{
    const url='/api/funnel/admin/blueprints/preview?'+new URLSearchParams({client:c.client_id,revision:String(c.revision),format:fmt});
    const response=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
    if(!response.ok){let e;try{e=(await response.json()).error;}catch{}throw Error(e||'Preview unavailable.');}
    const blob=await response.blob(),href=URL.createObjectURL(blob),a=el('a');
    a.href=href;a.download=`SPRY-private-preview-r${c.revision}.${fmt==='decision-zip'?'zip':fmt==='leadership-pptx'?'pptx':fmt==='llm-handoff'?'txt':fmt}`;
    a.click();setTimeout(()=>URL.revokeObjectURL(href),1500);
   },'btn-quiet-sm'));
  }
  tabBar.append(pdfTabBtn,handoffTabBtn,dlRow);
  const previewBody=el('div',null,'cockpit-preview-body');
  previewCard.append(tabBar,previewBody);

  async function loadPreview(tab){
   activeTab=tab;
   pdfTabBtn.classList.toggle('is-active',tab==='pdf');
   handoffTabBtn.classList.toggle('is-active',tab==='handoff');
   previewBody.replaceChildren(el('p',tab==='pdf'?'Rendering live PDF preview…':'Loading handoff.txt preview…','muted'));
   const fmt=tab==='pdf'?'pdf':'llm-handoff';
   const url='/api/funnel/admin/blueprints/preview?'+new URLSearchParams({client:c.client_id,revision:String(c.revision),format:fmt});
   const response=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   if(!isCurrent()||selected!==c.client_id)return;
   if(!response.ok){previewBody.replaceChildren(el('p','Preview unavailable for this revision.','cockpit-alert alert-warn'));return;}
   if(tab==='pdf'){
    revokePdf();
    const blob=await response.blob();
    if(!isCurrent()||selected!==c.client_id)return;
    activePdfUrl=URL.createObjectURL(blob);
    const frame=el('iframe',null,'cockpit-pdf-frame');
    frame.title=`Private Blueprint PDF preview — revision ${c.revision}`;
    frame.src=activePdfUrl;
    previewBody.replaceChildren(frame);
   }else{
    const txt=await response.text();
    if(!isCurrent()||selected!==c.client_id)return;
    const copyBtn=button('Copy handoff.txt',async()=>{await navigator.clipboard.writeText(txt);status.textContent='Copied handoff.txt to clipboard.';},'btn-quiet-sm');
    previewBody.replaceChildren(copyBtn,el('pre',txt,'cockpit-handoff-pre'));
   }
  }
  pdfTabBtn.addEventListener('click',()=>loadPreview('pdf').catch(e=>{status.textContent=e.message;}));
  handoffTabBtn.addEventListener('click',()=>loadPreview('handoff').catch(e=>{status.textContent=e.message;}));
  mainPane.append(previewCard);
  loadPreview(activeTab).catch(()=>{});

  // 5. Founder Memo Box ("A note from our team", up to 20,000 chars)
  const memoCard=el('section',null,'cockpit-card cockpit-memo');
  memoCard.append(
   el('h4','A note from our team (optional Founder Memo)'),
   el('p','Appears right after First five weeks in the customer PDF and in the client portal. Leave blank to omit completely. Editing after approval or scheduling returns the Blueprint to Ready.','muted')
  );
  const ownerNote=textArea(d.owner_notes||'',6);ownerNote.maxLength=20000;
  ownerNote.placeholder='Optional personal guidance for this customer (up to 20,000 characters; blank removes it)';
  const charCount=el('span',`${ownerNote.value.length.toLocaleString()} / 20,000 characters`,'muted');
  ownerNote.addEventListener('input',()=>{charCount.textContent=`${ownerNote.value.length.toLocaleString()} / 20,000 characters`;});
  const memoBtns=el('div',null,'cockpit-inline');
  const noteSave=button('Save & refresh PDF preview',async()=>{
   const r=await act('/owner-note',{client_id:c.client_id,revision:c.revision,note:ownerNote.value});
   if(r&&activeTab==='pdf')await loadPreview('pdf');
  },'btn-primary');
  const noteClear=button('Clear note',async()=>{
   ownerNote.value='';charCount.textContent='0 / 20,000 characters';
   const r=await act('/owner-note',{client_id:c.client_id,revision:c.revision,note:''},'Remove the personal memo from this revision?');
   if(r&&activeTab==='pdf')await loadPreview('pdf');
  },'btn-quiet');
  noteSave.disabled=noteClear.disabled=['published','releasing','rejected'].includes(c.state);
  memoBtns.append(noteSave,noteClear,charCount);
  memoCard.append(ownerNote,memoBtns);
  mainPane.append(memoCard);

  // 6. Selective AI Regeneration Drawer (with diff + consistency_warnings + 1-click Apply & Re-run QA)
  const regen=el('details');regenDrawerRef=regen;
  const regenSection=select([['ALL','Entire Blueprint'],...headers.filter(h=>Array.isArray(c.export_json.sections?.[h])).map(s=>[s,s])],'Executive summary');
  regenSectionSelect=regenSection;
  const instructions=textArea('',3);regenInstructions=instructions;
  const proposals=el('div');
  const proposalText=textArea(c.proposal,5);
  regen.append(
   el('summary','Selective AI regeneration (Before/After diff + consistency check)'),
   field('Target section',regenSection),
   field('Required changes',instructions),
   button('Propose regeneration',async()=>{
    if(instructions.value.trim().length<10)throw Error('Specify the exact requested change (10+ chars).');
    status.textContent='Requesting bounded regeneration; current revision stays unchanged…';
    const p=await api('/regenerate',{client_id:c.client_id,revision:c.revision,section:regenSection.value,instructions:instructions.value});
    if(!isCurrent()||selected!==c.client_id)return;
    proposed=p;
    proposals.replaceChildren();
    const warns=Array.isArray(p.consistency_warnings)?p.consistency_warnings:[];
    const badge=el('p',warns.length?`⚠ ${warns.length} cross-section consistency warning(s) detected`:'✓ 0 cross-section consistency warnings','cockpit-alert '+(warns.length?'alert-warn':'alert-good'));
    proposals.append(badge);
    if(warns.length){
     const ul=el('ul');for(const w of warns)ul.append(el('li',`${w.section}: ${w.issue}`));proposals.append(ul);
    }
    proposals.append(el('p',`Proposed ${p.diff?.length||0} section change(s). Draft is unchanged until you apply.`));
    for(const change of p.diff||[]){
     const dd=el('details');dd.open=true;
     dd.append(el('summary',change.section),el('pre',JSON.stringify({before:change.before,after:change.after},null,2)));
     proposals.append(dd);
    }
    proposals.append(
     button('Apply & Re-run QA',async()=>{
      if(!confirm('Apply this regenerated section as a new revision and immediately run independent QA?'))return;
      if(working)return;working=true;status.textContent='Applying new revision…';
      try{
       const saved=await api('/edit',{client_id:c.client_id,revision:c.revision,sections:p.proposed_sections,proposal:proposalText.value,note:'Founder accepted selective regeneration: '+regenSection.value});
       const nextRev=saved.revision;
       status.textContent=`Saved revision ${nextRev}. Running independent QA…`;
       const qa=await api('/qa',{client_id:c.client_id,revision:nextRev});
       status.textContent=qa.ok?`Revision ${nextRev} passed independent QA and is Ready.`:`Revision ${nextRev} saved; QA returned ${(qa.findings||[]).length} finding(s).`;
       await refresh(c.client_id);
      }catch(e){status.textContent=e.message;}finally{working=false;}
     },'btn-primary'),
     button('Apply only (skip QA for now)',()=>act('/edit',{client_id:c.client_id,revision:c.revision,sections:p.proposed_sections,proposal:proposalText.value,note:'Founder accepted selective regeneration: '+regenSection.value},'Apply the reviewed model diff as a new private revision?'),'btn-quiet')
    );
    status.textContent='Review the diff and consistency check, then Apply & Re-run QA or discard.';
   },'btn-secondary'),
   proposals
  );
  mainPane.append(regen);

  // 7. Blueprint Section Editor Drawer (collapsed by default so cockpit stays calm)
  const editor=el('details');sectionDrawerRef=editor;
  editor.append(el('summary','Blueprint section editor · private draft'));
  const workingSections=structuredClone(c.export_json.sections);
  sectionNodes={};
  for(const name of headers){
   const rows=workingSections[name];if(!Array.isArray(rows))continue;
   const zone=el('details');zone.append(el('summary',`${name} · ${rows.length} record(s)`));
   for(let i=0;i<rows.length;i++){
    const record=rows[i],item=el('fieldset');item.append(el('legend',`${name} — record ${i+1}`));
    for(const [key,value] of Object.entries(record)){
     const immutable=['fact_key','fact_quote','workflow_id'].includes(key);
     const n=textArea(value,2);n.disabled=immutable;n.maxLength=1200;
     n.addEventListener('input',()=>{record[key]=n.value;});
     item.append(field(key.replaceAll('_',' ')+(immutable?' (locked)':''),n));
    }
    zone.append(item);
   }
   editor.append(zone);sectionNodes[name]=zone;
  }
  const changeNote=textArea('',2);changeNote.placeholder='Reason for immutable revision (8+ characters)';
  const saveEdit=button('Save as NEW private revision',()=>act('/edit',{client_id:c.client_id,revision:c.revision,sections:workingSections,proposal:proposalText.value,note:changeNote.value},'Save a new immutable draft revision? Approval and QA will be invalidated. Nothing will publish.'),'btn-secondary');
  saveEdit.disabled=c.state==='published';
  editor.append(field('Change note',changeNote),field('Separate advisory implementation proposal (no signed contract)',proposalText),saveEdit);
  mainPane.append(editor);

  // 8. Editorial Hold / Reject / Approve-Only Controls Drawer
  const editorial=el('details');
  editorial.append(el('summary','Editorial hold, reject, resume & approve-only controls'));
  const holdReason=textArea('',2);holdReason.placeholder='Reason for hold or rejection (8+ characters)';
  editorial.append(field('Hold / rejection reason',holdReason));
  for(const [name,action,confirmText,can] of [
   ['Hold','hold','Hold this candidate from delivery?',!['published','releasing'].includes(c.state)],
   ['Reject','reject','Reject this candidate pending a new revision?',!['published','releasing'].includes(c.state)],
   ['Resume','resume','Resume review? No automatic publishing.',c.state==='held'||c.state==='rejected'],
   ['Approve only (do not publish)','approve','Approve exact revision and policy version without publishing?',c.state==='ready_for_founder_review'&&!c.held_reason]
  ]){
   const b=button(name,()=>{
    if(['hold','reject'].includes(action)&&holdReason.value.trim().length<8)throw Error('Provide reason (8+ characters).');
    return act('/action',{client_id:c.client_id,revision:c.revision,action,reason:holdReason.value},confirmText);
   },'btn-quiet');
   b.disabled=!can||(pol.global_pause&&action==='approve');
   editorial.append(b);
  }
  mainPane.append(editorial);

  // 9. Revision History Drawer
  const history=el('details');history.append(el('summary','Immutable revision history & exact comparison'));
  const compare=el('div');
  for(const item of c.history||[]){
   history.append(button(`Open locked revision ${item.revision} · ${item.state}`,async()=>{
    const prior=await api('/revision?'+new URLSearchParams({client:c.client_id,revision:String(item.revision)}));
    if(!isCurrent()||selected!==c.client_id)return;
    const source=prior.revision,changes=[];
    for(const name of headers){
     const before=source.export_json?.sections?.[name],after=c.export_json.sections[name];
     if(JSON.stringify(before)!==JSON.stringify(after))changes.push({section:name,prior:before,current:after});
    }
    compare.replaceChildren(
     el('h4',`Read-only revision ${source.revision} · ${source.state}`),
     el('p',`Prior report SHA-256: ${source.report_sha256||source.export_json.report_sha256}. ${changes.length} changed section(s).`),
     el('pre',JSON.stringify({changes,proposal_previous:source.proposal,proposal_current:c.proposal},null,2))
    );
   },'btn-quiet-sm'));
  }
  history.append(compare);mainPane.append(history);

  // 10. Delivery & Controlled Correction Drawer
  const delivery=el('details');delivery.append(el('summary','Delivery status & post-publication correction'));
  delivery.append(el('p','Delivery follows the lifecycle outbox and provider receipts.','muted'),el('pre',JSON.stringify(d.delivery||{},null,2)));
  if(c.state==='published'){
   const correctionReason=textArea('',2),retryReason=textArea('',2);
   correctionReason.placeholder='Explain the exact post-publication correction (8+ characters)';
   retryReason.placeholder='Why safe unsent delivery should be rescheduled (8+ characters)';
   delivery.append(
    field('Correction reason',correctionReason),
    button('Start controlled correction draft',()=>act('/correction-start',{client_id:c.client_id,revision:c.revision,reason:correctionReason.value},'Create a NEW private correction draft? The published customer artifact stays unchanged until QA and release.'),'btn-quiet'),
    field('Delivery retry reason',retryReason),
    button('Retry delivery ONLY if provider was never contacted',()=>act('/delivery-retry',{client_id:c.client_id,revision:c.revision,reason:retryReason.value},'Requeue ONLY a provably unsent delivery?'),'btn-quiet')
   );
  }
  mainPane.append(delivery);

  // 11. Collapsed Evidence, Commercial Scope & Private Cost Evidence Drawers
  const evidence=el('details');evidence.append(el('summary','Immutable research evidence & intake'),el('pre',JSON.stringify({intake:c.intake,evidence:c.export_json.evidence},null,2)));
  mainPane.append(evidence);

  const commercialScope=el('details');commercialScope.append(el('summary','Commercial scope & authorization attestation'));
  commercialScope.append(el('p','Eligibility is provisional only. Verified paid order controls Blueprint credit.','muted'));
  const att=c.scope_attestation||{};
  const scopeFields=['bounded','dependencies_resolved','authorization_verified','substantial','enterprise_complexity','unsafe','unsupported','self_service','credit_requested'];
  const flags={};
  for(const k of scopeFields){const check=input('','checkbox');check.checked=att[k]===true;flags[k]=check;commercialScope.append(field(k.replaceAll('_',' '),check));}
  const basis=textArea(att.scope_basis||'',3),attReason=textArea('',2);
  commercialScope.append(field('Documented scope / authorization evidence',basis),field('Change reason',attReason),button('Save owner scope attestation',()=>act('/attest-scope',{client_id:c.client_id,revision:c.revision,basis:basis.value,reason:attReason.value,flags:Object.fromEntries(scopeFields.map(k=>[k,flags[k].checked]))},'Record private commercial scope? Unpublished approval will be invalidated.'),'btn-quiet'));
  mainPane.append(commercialScope);

  const economic=el('details');economic.append(el('summary','Private owner economics & cost evidence · never customer-facing'));
  const scr=d.screening;
  economic.append(el('p',`Policy: ${pol.margin_bps/100}% margin · Ceiling at $10,000: ${money(Math.floor(1000000*(10000-pol.margin_bps)/10000))} · Readiness: ${scr.route||scr.status}`));
  if(scr.allAttributableCostCents!==undefined){
   economic.append(el('p',`Conservative costs ${money(scr.allAttributableCostCents)} · Contribution ${money(scr.contributionCents)} · Margin ${(scr.contributionMarginBasisPoints/100).toFixed(2)}%`));
  }
  economic.append(el('p','Customer-safe recommendation: '+JSON.stringify(d.customer_route)));
  const rates=d.rate_assumptions||[];
  const ratePanel=el('details');ratePanel.append(el('summary','Reusable documented unit-rate assumptions'));
  const rateName=input('labor-hour'),rateCategory=select(categories.map(x=>[x,x.replaceAll('_',' ')]),categories[0]);
  const rateCents=input('','number'),rateSource=textArea('',2),rateDate=input(new Date().toISOString().slice(0,10),'date'),rateReason=textArea('',2);rateCents.min='1';rateCents.step='1';let expectedRate=null;
  const existingRates=select([['','New rate'],...rates.map(r=>[r.name,`${r.category}: ${r.name} · ${money(Number(r.unit_rate_cents))}`])],'');
  existingRates.addEventListener('change',()=>{const r=rates.find(x=>x.name===existingRates.value);if(!r){rateName.value='';expectedRate=null;return;}rateName.value=r.name;rateCategory.value=r.category;rateCents.value=String(r.unit_rate_cents);rateSource.value=r.source;rateDate.value=String(r.evidence_date).slice(0,10);expectedRate=r.updated_at;});
  ratePanel.append(field('Select existing assumption',existingRates),field('Assumption key',rateName),field('Category',rateCategory),field('Cents per unit',rateCents),field('Source or quote',rateSource),field('Evidence date',rateDate),field('Reason',rateReason),button('Save documented reusable rate',()=>{
   const n=Number(rateCents.value);if(!Number.isSafeInteger(n)||n<=0)throw Error('Rate must be positive safe integer cents.');
   return act('/rate-save',{reason:rateReason.value,item:{name:rateName.value,category:rateCategory.value,unit_rate_cents:n,source:rateSource.value,evidence_date:rateDate.value,expected_updated_at:expectedRate}},'Save audited private reusable rate?');
  },'btn-quiet'),el('pre',JSON.stringify(rates,null,2)));
  economic.append(ratePanel);
  const existing=d.costs||[];
  const category=select(categories.map(x=>[x,x.replaceAll('_',' ')]),categories[0]);const attribution=input('cost-'+categories[0]);const applicable=input('','checkbox');applicable.checked=true;const quantity=input('1','number'),unit=input('0','number'),upper=input('0','number'),source=textArea('',2),date=input(new Date().toISOString().slice(0,10),'date'),confidence=select([['unknown','Unknown'],['low','Low'],['medium','Medium'],['high','High']],'unknown'),state=select([['documented_estimate','Documented estimate'],['quote','Written quote'],['invoice','Invoice'],['contract','Contract'],['not_applicable','Not applicable']],'documented_estimate'),party=input('WKYS'),why=textArea('',2);quantity.min=unit.min=upper.min='0';quantity.step=unit.step=upper.step='1';why.placeholder='Why this cost item changed';
  category.addEventListener('change',()=>{attribution.value='cost-'+category.value;});
  economic.append(field('Category',category),field('Attribution ID (unique)',attribution),field('Applicable?',applicable),field('Quantity',quantity),field('Unit rate (cents)',unit),field('Conservative total upper bound (cents)',upper),field('Source / quote / non-applicability reason',source),field('Evidence date',date),field('Evidence status',state),field('Confidence',confidence),field('Responsible party',party),field('Reason for change',why),button('Save private cost evidence',()=>{
   const q=Number(quantity.value),u=Number(unit.value),v=Number(upper.value),total=q*u;if(![q,u,v,total].every(Number.isSafeInteger)||total<0||v<total)throw Error('Enter safe integer quantity, unit rate cents and conservative upper bound.');
   return act('/cost-save',{client_id:c.client_id,revision:c.revision,reason:why.value,item:{client_id:c.client_id,proposal_revision:c.revision,attribution_id:attribution.value,category:category.value,applicable:applicable.checked,quantity:q,unit_rate_cents:u,total_cents:total,upper_bound_cents:v,currency:'USD',source:source.value,evidence_date:date.value,evidence_status:state.value,confidence:confidence.value,responsible_party:party.value}},'Store private cost evidence?');
  },'btn-quiet'),el('h4','Saved private items'),el('pre',JSON.stringify(existing,null,2)));
  mainPane.append(economic);
 }

 function renderRootFixDrawer(){
  const box=el('details');
  box.append(el('summary','Root-Fix Log · Logged petty Gemini QA flags'));
  const body=el('div');body.append(el('p','Open to load the latest 50 logged petty flags for prompt/checker cleanup.','muted'));
  box.append(body);
  box.addEventListener('toggle',async()=>{
   if(!box.open)return;
   body.replaceChildren(el('p','Loading root-fix log…','muted'));
   try{
    const r=await api('/root-fix-log');
    if(!isCurrent())return;
    rootFixRows=r.entries||[];
    body.replaceChildren();
    if(!rootFixRows.length){body.append(el('p','No petty flags logged yet.','muted'));return;}
    const copyAll=button('Copy root-fix brief',async()=>{
     const brief=['# WKYS Recurring Petty QA Flags — Root-Fix Brief','', ...rootFixRows.map((x,i)=>`${i+1}. [${fmtCT(x.created_at)}] ${x.buyer_family||'unknown buyer'} (rev ${x.revision})\n   - Findings: ${(x.findings||[]).map(f=>`${f.section}: ${f.issue}`).join('; ')||'none'}\n   - Founder reason: ${x.reason}`)].join('\n');
     await navigator.clipboard.writeText(brief);
     status.textContent=`Copied root-fix brief (${rootFixRows.length} entries) to clipboard.`;
    },'btn-secondary');
    body.append(copyAll);
    for(const row of rootFixRows){
     const item=el('div',null,'cockpit-flag-card');
     item.append(
      el('div',`${row.client_name||'Workspace'} · ${row.buyer_family||'buyer'} · rev ${row.revision} · ${fmtCT(row.created_at)}`,'cockpit-flag-section'),
      el('p','Founder override: '+row.reason,'cockpit-flag-issue'),
      el('pre',JSON.stringify(row.findings||[],null,2))
     );
     body.append(item);
    }
   }catch(e){body.replaceChildren(el('p','Unable to load root-fix log: '+e.message,'cockpit-alert alert-warn'));}
  });
  rootFixPane.replaceChildren(box);
 }

 function renderBatchDrawer(){
  const box=el('details');
  box.append(el('summary','Quick batch human approval · up to 25'));
  box.append(el('p','Select only exact revisions you have personally reviewed. All selected revisions are rechecked by the database in one transaction.','muted'));
  const eligible=queue.filter(r=>r.state==='ready_for_founder_review'&&!r.has_hold&&!policy?.global_pause);
  const list=el('div',null,'blueprint-batch-list');
  const count=el('p');
  const update=()=>{count.textContent=`${eligible.filter(r=>reviewed.get(r.client_id)===r.report_sha256).length} reviewed / ${eligible.length} eligible · max 25 per batch`;};
  for(const r of eligible){
   const line=el('div',null,'blueprint-batch-row');const cb=input('','checkbox');cb.checked=reviewed.get(r.client_id)===r.report_sha256;
   cb.addEventListener('change',()=>{if(cb.checked)reviewed.set(r.client_id,r.report_sha256);else reviewed.delete(r.client_id);update();});
   line.append(field('Reviewed',cb),el('span',`${r.name||'Workspace'} · rev ${r.revision} · SHA ${r.report_sha256.slice(0,12)}`));
   list.append(line);
  }
  if(!eligible.length)list.append(el('p','No QA-cleared, unheld revisions available for batch approval.','muted'));
  const submit=release=>button(release?'Approve AND publish selected':'Approve selected (no publication)',async()=>{
   const selectedItems=eligible.filter(r=>reviewed.get(r.client_id)===r.report_sha256);
   if(!selectedItems.length||selectedItems.length>25)throw Error('Select between 1 and 25 reviewed revisions.');
   if(!confirm(`${release?'APPROVE AND PUBLISH':'APPROVE'} ${selectedItems.length} exact Blueprints?`))return;
   if(working)return;working=true;status.textContent='Submitting atomic MFA approval batch…';
   try{
    const result=await api('/batch',{release,items:selectedItems.map(r=>({client_id:r.client_id,revision:r.revision,report_sha256:r.report_sha256,reviewed:true}))});
    for(const r of selectedItems)reviewed.delete(r.client_id);
    status.textContent=`Batch accepted: ${result.batch.count} exact revisions.`;
    await recordReviewTime();await refresh(selected);
   }catch(e){status.textContent='Batch rejected: '+e.message;}finally{working=false;}
  },release?'btn-primary':'btn-quiet');
  box.append(list,count,submit(false),submit(true));update();
  batchPane.replaceChildren(box);
 }

 function renderPolicyDrawer(){
  const box=el('details');
  box.append(el('summary',policy?`Owner policy · v${policy.version}${policy.global_pause?' (PAUSED)':''}`:'Owner policy'));
  if(!policy){policyPane.replaceChildren(box);return;}
  const margin=input((policy.margin_bps/100).toFixed(2),'number');margin.step='0.01';margin.min='0';margin.max='99.99';
  const mode=select([['MANUAL_ALL','Mandatory human approval for every Blueprint']],'MANUAL_ALL');mode.disabled=true;
  const pause=input('','checkbox');pause.checked=policy.global_pause;
  const reason=textArea('',2);reason.placeholder='Reason for policy change (12+ characters)';
  const apply=button('Save policy version',()=>{
   const bps=Math.round(Number(margin.value)*100);
   if(!Number.isFinite(Number(margin.value))||bps<0||bps>9999||Math.abs(bps/100-Number(margin.value))>0.0001)throw Error('Enter margin 0–99.99%, two decimal places.');
   if(reason.value.trim().length<12)throw Error('Policy change needs a 12+ character reason.');
   const lower=bps<policy.margin_bps;
   return act('/policy',{expected_version:Number(policy.version),margin_bps:bps,editorial_mode:mode.value,global_pause:pause.checked,reason:reason.value,confirm_lowering:lower},`Create a new policy version? ${lower?'You are LOWERING minimum margin. ':''}Unaccepted candidates will require re-approval.`);
  },'btn-quiet');
  box.append(el('p',`Policy v${policy.version} · updated ${policy.created_at}`,'muted'),field('Minimum contribution margin (%)',margin),field('Founder editorial mode',mode),field('Global publication pause',pause),field('Change reason',reason),apply);
  policyPane.replaceChildren(box);
 }

 try{await refresh();}catch(e){status.textContent='Review Cockpit unavailable: '+e.message;}
}
