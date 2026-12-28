import {attachActiveClock} from './conversion-active-time.js';
import {funnelRequest} from './funnel-client.js';
import {renderPrivacyControls} from './privacy-controls-founder.js';
import {mountOrderFinancials} from './order-financials-founder.js';
import {intakeSummaryCard} from './intake-summary-founder.js';
import {heldFindings,reviewFlags} from './held-findings.js';
// What a passing quality check still flagged for the founder. Shown beside the pass and kept after a reload (the detail route
// reads it off the review receipts). It never blocks approval.
export const qaPassNote=qa=>{const f=Array.isArray(qa?.flagged)?qa.flagged:[];return f.length?` ${f.length===1?'1 note':f.length+' notes'} for you, which do not block approval: ${f.map(x=>`${x.section}: ${x.issue}`).join(' | ')}`:'';};
export function qaNotesCard(c){
 const listed=new Set(reviewFlags(c).map(f=>f.section+'\u0000'+f.issue));
 const notes=(Array.isArray(c?.qa_flags)?c.qa_flags:[]).filter(f=>!listed.has(f.section+'\u0000'+f.issue));
 if(!notes.length&&!c?.qa_flags_unread)return null;
 const card=el('section',null,'cockpit-card cockpit-qa-notes');
 card.append(el('h4',notes.length?`Notes from the quality check (${notes.length})`:'Notes from the quality check'));
 card.append(el('p',c.qa_flags_unread?'The notes from the last quality check could not be read just now. Reload to see them.':'These do not block approval. Check anything that matters to you before you send it.','muted'));
 for(const f of notes){const row=el('div',null,'cockpit-flag-card');row.append(el('div',f.section,'cockpit-flag-section'),el('p',f.issue,'cockpit-flag-issue'));card.append(row);}
 return card;
}
import {flagKey} from './not-a-flag.js';
import {plainFlag,legalLineRows,callsLine,revisionLine,clientRequestRows,CLIENT_NOTES_MAX,pushReadiness,deliverySentence,economicsSentence,proposalRouteWords,REWRITE_LIMIT_NOTE,recordFieldLabel,recordPreview,previewFailure} from './founder-plain-words.js';

const el=(name,text,cls)=>{const x=document.createElement(name);if(text!==undefined&&text!==null)x.textContent=String(text);if(cls)x.className=cls;return x;};
const field=(label,node)=>{const x=el('label',label);x.append(node);return x;};
const makeErr=()=>{const p=el('p','','cockpit-err');p.setAttribute?.('role','alert');p.hidden=true;return p;};
const showErr=(node,msg)=>{if(!node)return;const text=msg?String(msg):'';node.textContent=text;node.hidden=!text;};
const button=(label,run,cls,opts={})=>{
 const {busyLabel='Working…',errNode=null,disabledWhen=null}=opts;
 const x=el('button',label,cls);x.type='button';
 // disabledWhen: a button that stays off until its required field has text; refreshDisabled() re-reads it.
 x.refreshDisabled=()=>{x.disabled=!!disabledWhen&&!!disabledWhen();};x.refreshDisabled();
 const report=e=>{
  const msg=e?.message||String(e);
  showErr(errNode,msg);
  const s=x.closest?.('[data-cockpit-root]')?.querySelector?.('[data-bp-status]')||x.closest?.('section')?.querySelector?.('[data-bp-status]');
  if(s)s.textContent=msg;
 };
 x.addEventListener('click',()=>{
  if(x.disabled)return;
  showErr(errNode,'');
  let res;
  try{res=run(x);}catch(e){report(e);return;}
  if(res&&typeof res.then==='function'){
   const prev=x.textContent;
   x.disabled=true;x.setAttribute?.('aria-busy','true');x.textContent=busyLabel;
   res.catch(report).finally(()=>{x.textContent=prev;x.removeAttribute?.('aria-busy');x.refreshDisabled();});
  }
 });
 return x;
};
export function createInlineConfirmControl({label,getConfirmText,onConfirm,cls='btn-primary',confirmLabel='Yes, Confirm',cancelLabel='Cancel',onError,errNode=null}){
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
  if(onError){onError(e);return;}
  const s=wrap.closest?.('[data-cockpit-root]')?.querySelector?.('[data-bp-status]')||wrap.closest?.('section')?.querySelector?.('[data-bp-status]');
  if(s)s.textContent=text;
 };
 const reset=()=>{bar.hidden=true;trigger.hidden=false;yes.disabled=false;cancel.disabled=false;yes.textContent=confirmLabel;};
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
  Promise.resolve().then(()=>onConfirm(yes)).then(reset,e=>{reset();reportError(e);});
 });
 bar.append(msg,yes,cancel);
 wrap.append(trigger,bar);
 return {el:wrap,button:trigger,bar,confirmBtn:yes,cancelBtn:cancel,reset,setDisabled(v){trigger.disabled=!!v;if(v)reset();}};
}
export const COCKPIT_HELP_ENTRIES=[
 {
  id:'delay-delivery',
  question:'How do I delay or schedule delivery?',
  keywords:'delay schedule push later 24h 48h custom hours central time overnight 9am delivery send sla promise',
  answer:'Use the Delivery & Push Controls bar at the top of any Ready Blueprint. Click Set +24h, Set +48h, or enter custom hours (or pick an exact Central Time slot), then click Schedule push. Overnight times (8 PM–9 AM CT) snap to 9 AM CT by default, and a warning appears if a slot crosses the 72-hour delivery promise.',
  target:'push',
  jumpLabel:'Jump to Delivery & Push Controls'
 },
 {
  id:'clocks-24h',
  question:'What do the 24h refund, 72h delivery promise, and 7-day revision clocks mean?',
  keywords:'24h clock refund window wait safe to review 72h sla promise overdue 7-day free revision timer',
  answer:'The 24h Refund Window clock shows how long remains in the buyer’s 24-hour refund window (wait until it turns green "Safe to review" before investing review time). The 72h delivery promise clock tracks our delivery promise from intake submission. After publishing, the 7-day Free Revision Window clock counts down the buyer’s included revision period.',
  target:'clocks',
  jumpLabel:'Jump to Live Clocks'
 },
 {
  id:'fix-flag',
  question:'How do I fix or override a reviewer flag?',
  keywords:'flag flagged qa finding fix petty false positive override mfa regenerate inspect section',
  answer:'Open the Reviewer Flags panel at the top of any flagged Blueprint. Click "Inspect section" to edit manually or "Regenerate this section only" to have AI fix that section. If a flag is petty or a false positive, enter a 12+ character audit reason and use "Override & Approve" (it logs automatically to the Root-Fix Log).',
  target:'flags',
  jumpLabel:'Jump to Reviewer Flags'
 },
 {
  id:'personal-note',
  question:'How do I add a personal note (Founder Memo)?',
  keywords:'personal note founder memo team note welcome card pdf client portal message',
  answer:'Use the "A note from our team (optional Founder Memo)" box right below the PDF preview (up to 20,000 characters). Click "Save & refresh PDF preview" to see it appear right after First five weeks in the PDF and in the client portal. Leave it blank to omit completely.',
  target:'memo',
  jumpLabel:'Jump to Founder Memo'
 },
 {
  id:'client-revision',
  question:'How do I handle a client revision request?',
  keywords:'client revision request feedback paste notes correction draft revision 2 free revision',
  answer:'On any published Blueprint or active correction draft, open the Client Revision Assistant panel, paste the client’s notes (up to 3,000 chars), optionally pick specific sections, and click "Generate Client Revision". Published Blueprints automatically start a private correction draft so the customer’s live copy stays untouched until you apply, QA, and push.',
  target:'client-revision',
  jumpLabel:'Jump to Client Revision Assistant'
 },
 {
  id:'cost-forms',
  question:'Where are the private cost forms and scope attestation?',
  keywords:'cost forms economics margin rate assumptions private cost evidence scope attestation',
  answer:'Private commercial controls stay collapsed at the bottom of the selected Blueprint so the main review area stays calm. Open "Private owner economics & cost evidence" for cost items and reusable rates, or "Commercial scope & authorization attestation" for scope flags.',
  target:'costs',
  jumpLabel:'Jump to Cost Forms'
 },
 {
  id:'team-access',
  question:'How do I add or revoke a team member?',
  keywords:'team member add invite grant revoke access founder blueprint reviewer permissions settings',
  answer:'Go to Growth & settings → Team & Access. Enter a teammate’s email, choose "Founder + Blueprint Reviewer" or "Founder (read/manage only)", and click "Invite & Grant Access". You can revoke any other member with 2-click confirmation; your own account is locked against accidental self-revocation.',
  target:'team',
  jumpLabel:'Jump to Team & Access'
 },
 {
  id:'preview-handoff',
  question:'How do I preview the PDF or copy handoff.txt?',
  keywords:'preview pdf handoff.txt download xlsx json zip pptx export',
  answer:'Use the Blueprint PDF and handoff.txt tabs in the center preview card. You can switch tabs inline, copy handoff.txt in one click, or download any export format (PDF, handoff.txt, XLSX, JSON, Decision ZIP, PPTX) from the download buttons.',
  target:'preview',
  jumpLabel:'Jump to Preview'
 },
 {
  id:'review-digest',
  question:'What is the review digest and why is Approve locked?',
  keywords:'digest flags unsourced figure number source two step clear approve locked trade stuck',
  answer:'Each Blueprint opens with its review digest: flags, numbers with no matching source, the Trade block, legal lines, star legal calls and every ask heard. An order with zero flags approves in one click. A flagged order takes two steps: tick each flag after checking it in the Blueprint, add a note and clear, then approve. The digest content is deleted when the Blueprint is delivered; only counts stay.',
  target:'digest'
 },
 {
  id:'stuck-queue',
  question:'Where do buyers who are stuck on a setup step show up?',
  keywords:'stuck step help request reply business day queue',
  answer:'Open the "Stuck queue" drawer. Each request shows its step, the buyer\'s words and the reply-by time (one business day, Central). Due soon and overdue requests are marked.',
  target:'stuck'
 },
 {
  id:'batch-approve',
  question:'How do I approve or publish a batch of Blueprints?',
  keywords:'batch approve publish multiple queue 25 bulk',
  answer:'Open the "Quick batch human approval · up to 25" drawer below the cockpit. Check each exact revision you have personally reviewed, then confirm with the inline 2-click bar to approve or publish them atomically.',
  target:'batch',
  jumpLabel:'Jump to Batch Approval'
 },
 {
  id:'order-financials',
  question:'How do I check net retained, send a delay notice, or issue a refund?',
  keywords:'refund discount goodwill courtesy delay notice communicate client net retained cap dispute packet stripe fee cost',
  answer:'Use the Order Financials, Notices & Refunds card right below Delivery & Push Controls. Strip 1 shows Gross, Stripe Fee, Pass-Through Costs, and Net-Retained Cap with 1-click Copy Statement and Export Dispute Packet. Strip 2 sends counsel-safe non-admission notices. Strip 3 issues controlled Stripe refunds (including $100/$150 goodwill courtesy refunds that preserve workspace & credit).',
  target:'order-financials',
  jumpLabel:'Jump to Order Financials & Refunds'
 }
];
export function filterCockpitHelp(query){
 const q=String(query||'').trim().toLowerCase();
 if(!q)return COCKPIT_HELP_ENTRIES;
 const tokens=q.split(/\s+/).filter(t=>t.length>=2&&!['how','do','the','is','are','a','an','to','of','in','on','for','my','me','it','can','where','what','does','mean'].includes(t));
 if(!tokens.length)return COCKPIT_HELP_ENTRIES.filter(e=>(e.question+' '+e.keywords+' '+e.answer).toLowerCase().includes(q));
 return COCKPIT_HELP_ENTRIES
  .map(entry=>{
   const hay=(entry.question+' '+entry.keywords+' '+entry.answer).toLowerCase();
   let score=0;
   for(const t of tokens){
    if(entry.keywords.includes(t))score+=3;
    if(entry.question.toLowerCase().includes(t))score+=2;
    if(hay.includes(t))score+=1;
   }
   return {entry,score};
  })
  .filter(x=>x.score>0)
  .sort((a,b)=>b.score-a.score)
  .map(x=>x.entry);
}
const select=(opts,value)=>{const x=el('select');for(const [v,label] of opts){const o=el('option',label);o.value=v;x.append(o);}x.value=value;return x;};
const textArea=(value,rows=4)=>{const x=el('textarea');x.rows=rows;x.value=value??'';return x;};
const input=(value,type='text')=>{const x=el('input');x.type=type;x.value=value??'';return x;};
// AI-drafted revisions (her ask 20 Dec 2026). The top card says where the latest job stands; the switch is Option B.
const PRE_DELIVERY_STATES=['needs_qa','ready_for_founder_review','held'];
const afterWindow='the free revision is used or its 7 days are over — your call';
export function autorevCardModel(info,revision=null){
 const job=info&&info.available!==false?info.job:null;
 if(!job||typeof job!=='object')return null;
 if(job.state==='ready'&&!PRE_DELIVERY_STATES.includes(job.draft_state))return null;
 // Once she has saved a newer version, the card about the AI's own draft is history (21 Dec 2026: "held for you" sat over a passed one).
 if(Number.isInteger(job.draft_revision)&&Number.isInteger(revision)&&revision>job.draft_revision)return null;
 const window=job.window_label==='inside'?'Inside the free window':afterWindow;
 const changed=(Array.isArray(job.changes)?job.changes:[]).map(c=>String(c?.section||'')).filter(Boolean);
 const find=(Array.isArray(job.qa?.findings)?job.qa.findings:[]).map(f=>typeof f==='string'?f:String(f?.issue||f?.message||'')).filter(Boolean);
 const m={drafting:{tone:'info',title:'The AI is drafting this revision',body:'Nothing has gone to the customer. Reload in a few minutes: this page does not refresh itself.'},
  ready:{tone:'ok',title:'AI draft ready to approve',body:'It passed the quality check. Nothing goes to the customer until you approve it below.'},
  held:{tone:'warn',title:'AI draft held for you',body:'The quality check found something only you can decide. Nothing has gone to the customer.'},
  failed:{tone:'bad',title:'The AI could not finish this draft',body:'Nothing has changed for the customer. The Client Revision Assistant below still works for this client.'},
  sent:{tone:'ok',title:'Sent automatically',body:'Your automatic-send switch was on and it passed the quality check, so the customer already has the new version. Any flags went to you by email.'}}[job.state];
 if(!m)return null;
 return {...m,state:job.state,window,changed,findings:job.state==='held'?find:[],failure:job.state==='failed'?String(job.failure||'No reason was recorded.'):null,requests:Number(job.request_count)||0};
}
function autorevCard(info,{onAssistant,revision}){
 const m=autorevCardModel(info,revision);if(!m)return null;
 const card=el('section',null,'cockpit-card cockpit-autorev tone-'+m.tone);card.dataset.autorev=m.state;
 card.setAttribute('role','status');
 card.append(el('h4',m.title),el('p',m.body),el('p',`${m.window}${m.requests?` · ${m.requests} request${m.requests===1?'':'s'} covered`:''}`,'muted'));
 if(m.failure)card.append(el('p','Why: '+m.failure,'cockpit-autorev-why'));
 if(m.findings.length){const ul=el('ul',null,'cockpit-autorev-list');for(const f of m.findings.slice(0,8))ul.append(el('li',f));card.append(ul);}
 if(m.changed.length)card.append(el('p','Sections changed: '+m.changed.join(', '),'muted'));
 if(m.state==='failed'&&onAssistant){const go=el('button','Open the Client Revision Assistant','btn-primary');go.type='button';go.addEventListener('click',onAssistant);card.append(go);}
 return card;
}
// Option B's switch. Off unless the database says on. A change needs a written reason (logged with who and when).
function autorevSwitch(info,{save}){
 const box=el('details',null,'cockpit-autorev-switch');box.dataset.autorevSwitch=info?.auto_send===true?'on':'off';
 if(info?.available===false){box.append(el('summary','Automatic send: not set up yet'),el('p','This needs a database update that has not been applied, so every AI draft waits for you.','muted'));return box;}
 const on=info?.auto_send===true;
 box.append(el('summary',on?'Automatic send is ON':'Automatic send is OFF'));
 const label=el('label',null,'cockpit-check-inline'),cb=input('','checkbox');cb.checked=on;cb.dataset.autorevToggle='';
 label.append(cb,el('span','Send AI-drafted revisions automatically when QA passes'));
 const reason=input('','text');reason.maxLength=500;reason.placeholder='Why are you changing this? (8 to 500 characters)';reason.setAttribute('aria-label','Reason for changing the automatic-send switch');
 const err=makeErr();
 const apply=button('Save switch',async()=>{await save(cb.checked,reason.value.trim());},'btn-primary',{errNode:err,disabledWhen:()=>cb.checked===on||reason.value.trim().length<8});
 const sync=()=>apply.refreshDisabled();cb.addEventListener('change',sync);reason.addEventListener('input',sync);
 box.append(el('p',on?'On: a draft that passes the quality check goes to the customer without waiting for you, and small flags are emailed to you. Red-list findings, files the check could not read and requests not fully applied still wait.':'Off: every AI draft waits for your approval, which is the safe setting.','muted'),
  el('p','Anything on the red list (privacy or security, a made-up tool, a risky legal or safety claim, a wrong venture, wrong money) always waits for you, switch or not. Turning it on or off is logged with your reason.','muted'),
  label,reason,apply,err);
 const log=(Array.isArray(info?.log)?info.log:[]).slice(0,3);
 if(log.length){const ul=el('ul',null,'cockpit-autorev-list');for(const l of log)ul.append(el('li',`v${l.version} ${l.auto_send?'ON':'OFF'}: ${String(l.reason||'').slice(0,160)}`));box.append(ul);}
 return box;
}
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
 // A client revision (revision 2 and up) runs on its own clock: from when that draft was opened (the client's request) to
 // the 7 days the founder has to send it. The 72-hour clock from the first intake belongs to the first Blueprint only
 // (walk 21 Dec 2026: a revision sent minutes earlier read "Submitted 34h ago · 38h left").
 const revAsk=Number(item.revision)>1&&item.created_at?Date.parse(item.created_at):NaN;
 if(!isPublished&&Number.isFinite(revAsk)){
  const elapsed=now-revAsk,left=7*DAY-elapsed,agoH=Math.max(0,Math.floor(elapsed/HOUR)),deadline=revAsk+7*DAY;
  sla=left<=0?{overdue:true,tone:'danger',deadline,text:`Revision asked ${agoH}h ago · Overdue by ${fmtHM(-left)}`}
   :{overdue:false,tone:left<=DAY?'danger':left<=2*DAY?'warn':'neutral',deadline,text:`Revision asked ${agoH}h ago · ${fmtDH(left)} left`};
 }
 else if(!isPublished&&Number.isFinite(subMs)){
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

export function sortBlueprintQueue(items,now=Date.now()){
 const list=Array.isArray(items)?[...items]:[];
 const isTerminal=r=>r.state==='published'||r.state==='rejected'||r.state==='archived';
 const deadlineOf=(r,clocks)=>Number.isFinite(clocks?.sla?.deadline)?clocks.sla.deadline:Number.POSITIVE_INFINITY;
 const tsOf=r=>{
  const t=Date.parse(r.published_at||r.submitted_at||r.created_at||'');
  return Number.isFinite(t)?t:0;
 };
 const rankOf=r=>{
  if(isTerminal(r))return {bucket:2,overdue:1,deadline:Number.POSITIVE_INFINITY,ts:tsOf(r)};
  const clocks=computeClocks(r,now);
  const overdue=clocks.sla?.overdue?0:1;
  const safe=clocks.refund?.safe===true;
  const bucket=(overdue===0||safe)?0:1;
  return {bucket,overdue,deadline:deadlineOf(r,clocks),ts:tsOf(r)};
 };
 return list.sort((a,b)=>{
  const ra=rankOf(a),rb=rankOf(b);
  if(ra.bucket!==rb.bucket)return ra.bucket-rb.bucket;
  if(ra.bucket<2){
   if(ra.overdue!==rb.overdue)return ra.overdue-rb.overdue;
   if(ra.deadline!==rb.deadline)return ra.deadline-rb.deadline;
  }else{
   if(ra.ts!==rb.ts)return rb.ts-ra.ts;
  }
  return String(a.name||a.client_id||'').localeCompare(String(b.name||b.client_id||''));
 });
}

export function formatDiffValue(val){
 if(val===null||val===undefined||val==='')return '(empty)';
 if(typeof val==='string')return val;
 if(Array.isArray(val)){
  if(!val.length)return '(empty)';
  return val.map((item,idx)=>{
   if(item&&typeof item==='object'&&!Array.isArray(item)){
    const lines=[];
    for(const [k,v] of Object.entries(item)){
     if(v===null||v===undefined||v==='')continue;
     const label=k.replaceAll('_',' ').replace(/^\w/,ch=>ch.toUpperCase());
     const text=typeof v==='string'?v:Array.isArray(v)?v.join(', '):String(v);
     lines.push(`${label}: ${text}`);
    }
    return (val.length>1?`Item ${idx+1}\n`:'')+lines.join('\n');
   }
   return String(item);
  }).join('\n\n');
 }
 if(typeof val==='object'){
  return Object.entries(val)
   .filter(([,v])=>v!==null&&v!==undefined&&v!=='')
   .map(([k,v])=>`${k.replaceAll('_',' ').replace(/^\w/,ch=>ch.toUpperCase())}: ${typeof v==='string'?v:JSON.stringify(v)}`)
   .join('\n')||'(empty)';
 }
 return String(val);
}

export function createProposalTierToggle({recommendedRoute='TRANSFORMATION',drafts=null,textarea,disabled=false,onSelect}={}){
 const rec=recommendedRoute==='PARTNERSHIP_REVIEW'?'PARTNERSHIP_REVIEW':'TRANSFORMATION';
 let active=rec;
 const wrap=el('div',null,'cockpit-proposal-tier');
 const labelRow=el('div',null,'cockpit-inline');
 const badge=el('span',`Recommended: ${rec==='PARTNERSHIP_REVIEW'?'$25K+ Custom Partnership':'$10K Transformation ($8.5K net)'}`,'cockpit-pill '+(rec==='PARTNERSHIP_REVIEW'?'pill-warn':'pill-info'));
 const btnRow=el('div',null,'cockpit-inline');
 const btns={};
 const tiers=[
  ['TRANSFORMATION','$10K Transformation ($8.5K net)'],
  ['PARTNERSHIP_REVIEW','$25K+ Custom Partnership']
 ];
 const sync=()=>{
  for(const [route] of tiers){
   const b=btns[route];
   const isOn=active===route;
   b.className=isOn?'btn-primary':'btn-quiet-sm';
   b.setAttribute?.('aria-pressed',String(isOn));
  }
 };
 for(const [route,label] of tiers){
  const b=el('button',label,'btn-quiet-sm');
  b.type='button';
  b.disabled=Boolean(disabled||!drafts?.[route]);
  b.addEventListener('click',()=>{
   if(b.disabled)return;
   active=route;
   sync();
   if(textarea&&typeof drafts?.[route]==='string')textarea.value=drafts[route];
   onSelect?.(route,drafts?.[route]||'');
  });
  btns[route]=b;
  btnRow.append(b);
 }
 sync();
 labelRow.append(el('strong','Proposal tier'),badge);
 wrap.append(
  labelRow,
  btnRow,
  el('p','1-click fills the advisory draft below. Custom Partnership ($25K+) is non-binding and requires a separately negotiated, founder-approved Statement of Work.','muted')
 );
 return {el:wrap,buttons:btns,getRoute:()=>active};
}
export function renderReadableDiff(change){
 const dd=el('details');dd.open=true;
 dd.append(el('summary',change.section||'Updated section'));
 const grid=el('div',null,'cockpit-diff-grid');
 const beforeCol=el('div',null,'cockpit-diff-col is-before');
 beforeCol.append(el('p','Before','cockpit-diff-head'),el('div',formatDiffValue(change.before),'cockpit-diff-body'));
 const afterCol=el('div',null,'cockpit-diff-col is-after');
 afterCol.append(el('p','After','cockpit-diff-head'),el('div',formatDiffValue(change.after),'cockpit-diff-body'));
 grid.append(beforeCol,afterCol);
 dd.append(grid);
 return dd;
}


// P5 review digest (PD20, PD49, PD85, PD147). Pure helpers are exported for tests; the server and the database decide.
export function digestHeadline(info){
 if(!info||info.error)return {text:'Review digest unavailable: approval stays locked until it loads.',tone:'red'};
 if(info.delivered)return {text:'Delivered: the digest content was deleted. Only counts remain.',tone:'quiet'};
 if(!info.digest)return {text:'Approved: the digest is kept until delivery.',tone:'quiet'};
 const n=info.digest.blocking.length;
 if(info.gate_off)return {text:`The approval gate is off until the digest migration is applied, so approval works as before. ${n} flag${n===1?'':'s'} shown for your eye.`,tone:'amber'};
 if(!info.stored)return {text:'The digest could not be saved, so approval is locked. Reload to try again.',tone:'red'};
 const noted=info.digest.advisory?.length||0;
 if(n===0)return {text:`No flags. Ready for one-click approve.${noted?` ${noted} note${noted===1?'':'s'} below.`:''}`,tone:'green'};
 return info.cleared?{text:`${n} flag${n===1?'':'s'} cleared. You can approve now.`,tone:'amber'}:{text:`${n} flag${n===1?'':'s'}: tick each one after checking it in the Blueprint, add a note, clear, then approve.`,tone:'red'};
}
export function batchEligible(queue,policy){return (queue||[]).filter(r=>r.state==='ready_for_founder_review'&&!r.has_hold&&!policy?.global_pause&&(r.digest?.one_click===true||r.digest?.gate_off===true));}
export function stuckLine(item){return `${item.step} · ${item.customer} · reply by ${item.reply_due_at?fmtCT(item.reply_due_at):'unknown'}${item.overdue?' · OVERDUE':item.near?' · due soon':''}`;}
// Change list item 61 (revision walk 20 Dec 2026): the kept counts in plain words. "revision used" is left out: a count stored
// before the 20 Dec fix could say true with no client revision; the header's free-revision clock reads the live answer.
const COUNT_WORDS={flags:'flags',figures:'figures',unsourced:'figures with no source',legal_calls:'legal calls',legal_lines_fired:'legal lines used',held:'held items',money_rows:'money rows',money_rows_from_buyer:'money rows from the buyer',calls_used:'AI calls'};
export function digestCountsLine(counts){
 return Object.entries(counts||{}).filter(([k])=>k!=='revision_used').map(([k,v])=>`${COUNT_WORDS[k]||k.replaceAll('_',' ')}: ${v===null||v===undefined?'not recorded':v}`).join(' · ');
}
// "Not a real flag" (c1qnmy): records only, on any flag in any order state; it never clears, approves or holds anything.
// onMark(flag) sends it; marks is the set of keys already marked on this order revision, so a reload still reads "Marked".
export function notAFlagControl(flag,{onMark,marks}={}){
 if(typeof onMark!=='function')return null;
 const key=flagKey(flag),wrap=el('span',null,'cockpit-notflag'),err=makeErr();
 const done=()=>{wrap.replaceChildren(el('span','Marked: not a real flag','muted cockpit-notflag-done'));};
 if(marks&&marks.has(key)){done();return wrap;}
 const b=button('Not a real flag',async()=>{await onMark(flag);done();},'btn-quiet-sm cockpit-notflag-btn',{busyLabel:'Saving…',errNode:err});
 b.title='Records that this flag was wrong. It does not clear the flag, approve or hold the order.';
 wrap.append(b,err);return wrap;
}
// The weekly read of "Not a real flag" marks (c1qnmy): a flag marked on 2+ orders, with a written proposed fix. Text only.
export function flagFindingsNode(info){
 const box=el('section',null,'cockpit-flag-findings');
 box.append(el('h4','Flags you marked "not real" on 2 or more orders'));
 if(!info||info.available===false){box.append(el('p','The weekly read is not set up yet: supabase/not-a-flag.sql has not been applied.','muted'));return box;}
 const run=info.last_run;
 box.append(el('p',run?`Last weekly read: ${run.week}, ${run.marks_read} mark${run.marks_read===1?'':'s'} read, ${run.findings} repeated.`:'The weekly read has not run yet.','muted'));
 const rows=Array.isArray(info.findings)?info.findings:[];
 if(run&&!rows.length)box.append(el('p','No flag has been marked not real on 2 or more orders.','muted'));
 for(const f of rows){const c=el('div',null,'cockpit-flag-card');
  c.append(el('div',`${f.flag_label} · ${f.orders} orders · ${f.times} marks`,'cockpit-flag-section'),el('p',f.proposed_fix,'cockpit-flag-issue'));box.append(c);}
 return box;
}
export function renderDigestCard(info,{onClear,onFix,onNotFlag,marks}={}){
 const card=el('section',null,'cockpit-card cockpit-digest');card.dataset.helpTarget='digest';card.setAttribute('aria-labelledby','digest-h');
 const h=el('h3','Review digest');h.id='digest-h';card.append(h);
 const head=digestHeadline(info),line=el('p',head.text,'cockpit-digest-status tone-'+head.tone);line.setAttribute('role','status');card.append(line);
 if(info?.stuck_count>0)card.append(el('p',`Stuck queue: ${info.stuck_count} open request${info.stuck_count===1?'':'s'}.`,'muted'));
 if(!info||info.error||!info.digest){if(info?.counts)card.append(el('p','Counts kept: '+digestCountsLine(info.counts),'muted'));return card;}
 const d=info.digest;
 if(info.held?.banner)card.append(el('p',`Waiting ${info.held.hours} h for review${info.held.target_email_due?': past 60 h, send the target delivery window email.':' (over 48 h).'}`,'cockpit-digest-banner'));
 if(d.revision_block)card.append(el('p',revisionLine(d.revision_block),'cockpit-digest-banner'));
 const sec=(title,items,render)=>{if(!items?.length)return;const box=el('div',null,'cockpit-digest-sec');box.append(el('h4',title));const ul=el('ul');for(const it of items){const li=el('li');render(li,it);ul.append(li);}box.append(ul);card.append(box);};
 sec('Agent choice',d.agent,(li,t)=>li.textContent=t);
 sec('Every ask heard and where it landed',d.asks_heard,(li,a)=>li.textContent=`${a.ask} → ${a.landed||'not placed'}`);
 if(d.trade){const t=d.trade,box=el('div',null,'cockpit-digest-sec');box.append(el('h4','Trade'));
  box.append(el('p',`Buyer said: "${t.c1b_line}" · ${t.noun||'no noun'} · ${t.pack_label} · fits ${t.fits_pack||'?'} · confidence ${t.confidence||'?'}`));
  box.append(el('p',`Questions asked ${t.questions.asked}, answered ${t.questions.answered}`+(t.questions.refused.length?' · refused: '+t.questions.refused.map(q=>`${q.question} (${q.reason})`).join('; '):'')));
  const ul=el('ul');for(const f of t.fields){if(f.value===null||(Array.isArray(f.value)&&!f.value.length))continue;ul.append(el('li',`${f.field}: ${Array.isArray(f.value)?f.value.join(', '):f.value} → ${f.inserted.length?f.inserted.join('; '):f.switches}`));}box.append(ul);
  box.append(el('p','Research rows admitted: '+(Object.entries(t.research.admitted).map(([k,v])=>`${k} ${v}`).join(', ')||'none')+(t.research.oldest_as_of?` · oldest ${t.research.oldest_as_of}`:'')+(t.research.refused.length?` · refused ${t.research.refused.length}`:''),'muted'));
  card.append(box);}
 // Flags: each one ticked separately (step one of a flagged approval).
 const ticks=[];
 if(d.blocking.length){const box=el('fieldset',null,'cockpit-digest-flags');box.append(el('legend',`Flags (${d.blocking.length})`));
  for(const b of d.blocking){const lab=el('label',null,'cockpit-digest-flag'),cb=input('','checkbox');cb.value=b.id;cb.disabled=info.cleared;cb.checked=info.cleared;ticks.push(cb);
   const pf=plainFlag(b,{labels:d.legal_lines?.labels||{}}),body=el('span',null,'cockpit-flag-body');
   body.append(el('strong',pf.what,'cockpit-flag-what'),el('span',`Where: ${pf.where}`,'cockpit-flag-where muted'),el('span',`What to do: ${pf.fix}`,'cockpit-flag-fix'));
   if(pf.places)body.append(el('span',`Shown ${pf.places} time${pf.places===1?'':'s'} in the Blueprint.`,'muted'));
   lab.append(cb,body);if(b.a||b.b)lab.append(el('span',`“${b.a}” vs “${b.b}”`,'muted'));box.append(lab);
   // Founder walk 2/58 (20 Dec 2026): every flag has a fix button next to it (outside the label, so it never ticks the box).
   if(onFix&&!info.cleared){const fix=el('button','Fix this','btn-quiet-sm cockpit-flag-fixbtn');fix.type='button';fix.addEventListener('click',()=>onFix(String(b.where||""),pf.what));box.append(fix);}
   // c1qnmy: on every flag, also after it was cleared (and in any state, the same button sits on the Reviewer Flags panel).
   const nf=notAFlagControl({kind:b.kind,where:b.where,text:b.text},{onMark:onNotFlag,marks});if(nf)box.append(nf);}
  card.append(box);}
 // Small differences: told to her, nothing to tick, nothing waits for them.
 if(d.advisory?.length){const box=el('div',null,'cockpit-digest-flags');box.append(el('h4',`Noted, nothing to clear (${d.advisory.length})`));
  for(const b of d.advisory){const pf=plainFlag(b,{labels:d.legal_lines?.labels||{},advisory:true}),item=el('div',null,'cockpit-flag-body');
   item.append(el('strong',pf.what,'cockpit-flag-what'),el('span',`Where: ${pf.where}`,'cockpit-flag-where muted'),el('span',`What to do: ${pf.fix}`,'cockpit-flag-fix'));
   if(b.a||b.b)item.append(el('span',`“${b.a}” vs “${b.b}”`,'muted'));box.append(item);
   if(onFix){const fix=el('button','Fix this','btn-quiet-sm cockpit-flag-fixbtn');fix.type='button';fix.addEventListener('click',()=>onFix(String(b.where||""),pf.what));box.append(fix);}
   const nf=notAFlagControl({kind:b.kind,where:b.where,text:b.text},{onMark:onNotFlag,marks});if(nf)box.append(nf);}
  card.append(box);}
 const fl=d.numbers.flagged;sec(`Numbers with no matching source (${fl.length} of ${d.numbers.total})`,fl,(li,f)=>li.textContent=`${f.figure} · ${f.where}`);
 if(d.numbers.all.length){const det=el('details');det.append(el('summary','Full number trace'));const ul=el('ul');for(const f of d.numbers.all)ul.append(el('li',`${f.figure} · ${f.where} · ${f.sources.map(x=>x.kind+': '+x.ref).join(', ')||'no source'}`));det.append(ul);card.append(det);}
 const fired=legalLineRows(d.legal_lines,d.legal_lines?.labels||{});card.append(el('p','Legal lines printed: '+(fired.map(r=>`${r.label}${r.count>1?` (${r.count}x)`:''}`).join(' · ')||'none'),'muted'));
 sec('⭐ Legal calls',d.legal_calls,(li,c)=>li.textContent=`${c.where}: ${c.text}`);
 sec('Good to know (does not hold delivery)',d.notes,(li,c)=>li.textContent=`${c.where}: ${c.text}`);
 sec('Low confidence',d.low_confidence,(li,c)=>li.textContent=`${c.where}: ${c.text}`);
 card.append(el('p',`Money you can keep rows: ${d.money_rows?`${d.money_rows.printed} printed${d.money_rows.from_buyer?`, ${d.money_rows.from_buyer} priced from the buyer's own figures`:', none priced from the buyer\'s own figures'}`:'not recorded'}. ${callsLine(d.calls)}`,'muted'));
 if(d.blocking.length&&!info.cleared&&info.stored&&!info.gate_off&&onClear){
  const note=el('textarea');note.rows=2;note.maxLength=500;const err=makeErr();
  const btn=el('button','Clear the ticked flags','btn-quiet');btn.type='button';const fb=el('p','','cockpit-clear-status muted');fb.setAttribute('role','status');
  const sync=()=>{btn.disabled=!(ticks.every(t=>t.checked)&&note.value.trim().length>=8);};ticks.forEach(t=>t.addEventListener('change',sync));note.addEventListener('input',sync);sync();
  btn.addEventListener('click',async()=>{btn.disabled=true;showErr(err,'');fb.textContent='Clearing the flags…';try{await onClear(ticks.map(t=>t.value),note.value.trim(),info.digest_sha256);fb.textContent='Flags cleared. Approve is open below.';}catch(e){fb.textContent='';showErr(err,e.message);sync();}});
  card.append(field('What you checked (8–500 characters)',note),btn,fb,err);
 }
 return card;
}
export function renderStuckQueue(items){
 const box=el('details');box.dataset.helpTarget='stuck';
 box.append(el('summary',items===null?'Stuck queue · unavailable':`Stuck queue · ${items.length} open`));
 if(items===null){box.append(el('p','The Stuck queue could not be read. Reload to try again.','cockpit-err'));return box;}
 if(!items.length){box.append(el('p','No open stuck requests.','muted'));return box;}
 const ul=el('ul');for(const it of items){const li=el('li',null,it.overdue||it.near?'cockpit-stuck-near':'');li.append(el('strong',stuckLine(it)),el('p',it.reason));ul.append(li);}box.append(ul);return box;
}
export async function renderBlueprintReview(root,token,isCurrent){
 const api=(p,b)=>funnelRequest(token,'admin/blueprints'+p,b);
 root.dataset.cockpitRoot='true';
 root.className='cockpit-root';
 root.replaceChildren();

 const topBar=el('div',null,'cockpit-topbar');
 topBar.append(el('h2','Founder Review Cockpit'));
 const helpToggle=el('button','? Cockpit Help','btn-quiet-sm cockpit-help-toggle');
 helpToggle.type='button';helpToggle.setAttribute('aria-expanded','false');
 const status=el('p','Loading Blueprint review queue…','cockpit-status');
 status.dataset.bpStatus='true';status.setAttribute('role','status');
 topBar.append(helpToggle,status);

 const helpDrawer=el('section',null,'cockpit-card cockpit-help-drawer');
 helpDrawer.hidden=true;
 const helpHead=el('div',null,'cockpit-help-head');
 helpHead.append(el('strong','Cockpit Help — instant offline guide'));
 const helpClose=el('button','Close','btn-quiet-sm');helpClose.type='button';
 helpHead.append(helpClose);
 const helpInput=input('');
 helpInput.placeholder='Ask anything — e.g. "how do I delay delivery?", "what does the 24h clock mean?", "how do I fix a flag?"';
 helpInput.setAttribute('aria-label','Search Cockpit Help');
 const helpResults=el('div',null,'cockpit-help-list');
 function jumpToHelpTarget(target){
  helpDrawer.hidden=true;helpToggle.setAttribute('aria-expanded','false');
  if(target==='team'){
   const settingsBtn=document.querySelector('#founder-sections button[data-area="settings"]');
   if(settingsBtn)settingsBtn.click();
   const teamNode=document.getElementById('team-access-panel');
   if(teamNode)teamNode.scrollIntoView({behavior:'smooth',block:'start'});
   return;
  }
  const node=root.querySelector(`[data-help-target="${target}"]`);
  if(!node){status.textContent='Open a Blueprint in the right state to use that panel.';return;}
  if(node.tagName==='DETAILS')node.open=true;
  for(let up=node.parentElement;up;up=up.parentElement)if(up.tagName==='DETAILS')up.open=true;
  node.scrollIntoView({behavior:'smooth',block:'center'});
 }
 function paintHelp(){
  helpResults.replaceChildren();
  const matches=filterCockpitHelp(helpInput.value);
  if(!matches.length){helpResults.append(el('p','No matching help topic. Try words like "delay", "24h", "flag", "note", "revision", "cost", or "team".','muted'));return;}
  for(const item of matches){
   const card=el('div',null,'cockpit-help-item');
   card.append(el('strong',item.question),el('p',item.answer,'muted'),button(item.jumpLabel,()=>jumpToHelpTarget(item.target),'btn-quiet-sm'));
   helpResults.append(card);
  }
 }
 helpInput.addEventListener('input',paintHelp);
 helpToggle.addEventListener('click',()=>{
  const next=helpDrawer.hidden;
  helpDrawer.hidden=!next;
  helpToggle.setAttribute('aria-expanded',String(next));
  if(next){paintHelp();helpInput.focus();}
 });
 helpClose.addEventListener('click',()=>{helpDrawer.hidden=true;helpToggle.setAttribute('aria-expanded','false');});
 helpDrawer.append(helpHead,helpInput,helpResults);
 root.append(topBar,helpDrawer);

 let autorevInfo=null,requestsInfo=null,digestInfo=null,stuckItems=[],queue=[],policy=null,selected=null,details=null,proposed=null,working=false,rootFixRows=null,notFlagMarks=new Set();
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
 const rootFixPane=el('div'),batchPane=el('div'),policyPane=el('div'),stuckPane=el('div');
 drawersPane.append(stuckPane,rootFixPane,batchPane,policyPane);
 root.append(layout,drawersPane);

 async function act(action,payload,errNode=null){
  if(working)return null;
  working=true;showErr(errNode,'');status.textContent='Submitting authenticated action…';
  try{
   const r=await api(action,payload);
   status.textContent=r?.published?'Published — delivery email is separately queued.':r?.schedule?.scheduled?`Scheduled for ${fmtCT(r.schedule.scheduled_release_at)}.`:r?.schedule?.canceled?'Schedule canceled — returned to Ready.':r?.override?.overridden?'Flag overridden — ready to push or schedule.':'Action recorded.';
   if(action==='/action'&&['approve','approve_and_release','release'].includes(payload.action))await recordReviewTime();
   if(action==='/schedule')await recordReviewTime();
   await refresh(selected);
   return r;
  }catch(e){status.textContent=e.message;showErr(errNode,e.message);return null;}
  finally{working=false;}
 }
 const confirmBtn=(label,getConfirmText,onConfirm,cls='btn-primary',confirmLabel='Yes, Confirm',errNode=null)=>createInlineConfirmControl({
  label,getConfirmText,onConfirm,cls,confirmLabel,errNode,onError:e=>{status.textContent=e?.message||String(e);}
 });

 async function refresh(preferred){
  const d=await api('');
  if(!isCurrent())return;
  if(d.observed_time_enabled&&!observedClock){
   observedClock=attachActiveClock(root,isCurrent);
   topBar.append(el('p','Internal founder-time measurement active (recorded on approval/schedule/release).','muted'));
  }
  queue=sortBlueprintQueue(d.queue||[]);policy=d.policy;stuckItems=Array.isArray(d.stuck)?d.stuck:null;stuckPane.replaceChildren(renderStuckQueue(stuckItems));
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
  const search=input(queueSearch);search.placeholder='Search customer, email or buyer…';
  const filter=select([
   ['all','All (urgent first)'],
   ['actionable','Actionable only'],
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
   const sorted=sortBlueprintQueue(queue,now);
   const pending=sorted.filter(r=>!['published','rejected','archived'].includes(r.state)).length;
   const safeCount=sorted.filter(r=>!['published','rejected','archived'].includes(r.state)&&computeClocks(r,now).refund?.safe).length;
   const overdueCount=sorted.filter(r=>!['published','rejected','archived'].includes(r.state)&&computeClocks(r,now).sla?.overdue).length;
   summary.textContent=`${pending} pending · ${safeCount} safe now · ${overdueCount} overdue`;

   const matches=sorted.filter(r=>{
    const clocks=computeClocks(r,now);
    const filterOk=filter.value==='all'
     ?true
     :filter.value==='actionable'
      ?!['published','rejected','archived'].includes(r.state)
      :filter.value==='safe_now'
       ?(!['published','rejected','archived'].includes(r.state)&&clocks.refund?.safe===true)
       :r.state===filter.value;
    const hay=[r.name,r.customer_name,r.customer_email,r.buyer_family,r.buyer,r.scope,r.state].join(' ').toLowerCase();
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

    // Who the customer is, under the workspace name (her ask 20 Dec 2026).
    const who=[r.customer_name,r.customer_email].filter(v=>typeof v==='string'&&v.trim()).join(' · ');
    card.append(head,...(who?[el('div',who,'cockpit-qcard-who')]:[]),sub,clockWrap);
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
  try{digestInfo=await api('/digest?'+new URLSearchParams({client}));}catch(e){digestInfo={error:e.message};}
  notFlagMarks=new Set();try{const m=await api('/not-a-flag?'+new URLSearchParams({client}));if(m?.available&&Array.isArray(m.keys))notFlagMarks=new Set(m.keys);}catch{}
  try{requestsInfo=await api('/client-requests?'+new URLSearchParams({client}));}catch(e){requestsInfo={error:e.message};}
  try{autorevInfo=await api('/auto-revision?'+new URLSearchParams({client}));}catch(e){autorevInfo={available:false,error:e.message};}
  if(!isCurrent()||selected!==client)return;
  details=d;proposed=null;
  drawDetail();
  status.textContent='Exact revision loaded. Nothing is published until you push or schedule.';
 }

 function drawDetail(){
  revokePdf();
  const d=details,c=d.candidate,pol=d.policy;
  // The detail call has no revision start time; the queue row for the same revision does.
  const qrow=queue.find(q=>q.client_id===c.client_id&&q.revision===c.revision);
  const clocks=computeClocks(c.created_at||!qrow?.created_at?c:{...c,created_at:qrow.created_at});
  const pill=statusPill(c,clocks);
  mainPane.replaceChildren();

  const customerName=c.client_name||queue.find(x=>x.client_id===c.client_id)?.name||'this customer';

  // 1. Top Review Header with 3 Live Customer Clocks
  const header=el('section',null,'cockpit-card cockpit-header');
  header.dataset.helpTarget='clocks';
  const hTop=el('div',null,'cockpit-header-top');
  const hTitle=el('div');
  hTitle.append(
   el('h3',`${customerName} — Revision ${c.revision}`),
   el('p',`${BUYER_LABELS[c.buyer_family]||c.buyer_family||c.intake?.automation_scope||'Blueprint'} · SHA ${c.export_json.report_sha256.slice(0,14)}${c.founder_override_at?' · Override recorded':''}`,'muted')
  );
  // Her ask 20 Dec 2026: "how will i tell which customer it is". Who it is, big, right under the title, from the founder-only
  // read (spry_revision_customer); the email is a mail link. A failed read says so instead of showing nothing.
  {const cu=requestsInfo&&!requestsInfo.error&&requestsInfo.customer&&typeof requestsInfo.customer==='object'?requestsInfo.customer:null;
   const who=el('p',null,'cockpit-customer');who.dataset.customer='';
   if(!cu)who.append(el('span','Customer details could not be read just now. Reload to see the name and email.','muted'));
   else{
    const name=typeof cu.name==='string'&&cu.name.trim()?cu.name.trim():'Name not given';
    who.append(el('strong',name));
    if(typeof cu.email==='string'&&cu.email.includes('@')){const a=el('a',cu.email);a.href='mailto:'+cu.email;who.append(document.createTextNode(' · '),a);}
    else who.append(document.createTextNode(' · no email on file'));
    if(typeof cu.prepared_for==='string'&&cu.prepared_for.trim()&&cu.prepared_for.trim()!==customerName)who.append(el('span',' · Prepared for: '+cu.prepared_for.trim(),'muted'));
   }
   hTitle.append(who);}
  hTop.append(hTitle,el('span',pill.label,'cockpit-pill '+pill.cls));
  header.append(hTop);

  const headerClocks=el('div',null,'cockpit-clocks cockpit-clocks-lg');
  if(clocks.refund)headerClocks.append(el('span',clocks.refund.text,'cockpit-clock clock-'+clocks.refund.tone));
  if(clocks.sla)headerClocks.append(el('span',clocks.sla.text,'cockpit-clock clock-'+clocks.sla.tone));
  if(clocks.revision)headerClocks.append(el('span',clocks.revision.text,'cockpit-clock clock-'+clocks.revision.tone));
  if(headerClocks.childNodes.length)header.append(headerClocks);
  if(c.held_reason)header.append(el('p','HOLD: '+c.held_reason,'cockpit-alert alert-warn'));
  if(c.founder_override_reason)header.append(el('p','Override reason: '+c.founder_override_reason,'cockpit-alert alert-info'));
  mainPane.append(header);
  // Change list item 60 (revision walk 20 Dec 2026): a client's open request sits at the very top of their Blueprint, above
  // the digest, with a button straight to the Client Revision Assistant (inside More tools, filled in further down).
  const openAsk=clientRequestRows(requestsInfo);const openRows=openAsk.rows.filter(r=>r.since);
  let openAssistant=null;
  {const top=autorevCard(autorevInfo,{revision:c.revision,onAssistant:()=>openAssistant?.()});if(top)mainPane.append(top);}
  if(openRows.length){
   const ask=el('section',null,'cockpit-card cockpit-open-request');ask.dataset.openRequest=String(openRows.length);
   ask.append(el('h4',openRows.length===1?'The customer asked for a change':`The customer sent ${openRows.length} change requests`),
    // Walk 21 Dec 2026: the heading counted every open request but only the first one's words were shown, so "4 change
    // requests" sat over 2 lines. Every open request is shown, each with its own date and window.
    ...openRows.flatMap(r=>[el('p',`${r.when} · ${r.windowText}`,'muted'),el('pre',r.message.length>600?r.message.slice(0,600)+'…':r.message,'cockpit-client-request-text')]));
   const go=el('button','Open the Client Revision Assistant','btn-primary');go.type='button';go.addEventListener('click',()=>openAssistant?.());
   ask.append(go);mainPane.append(ask);
  }
  mainPane.append(renderDigestCard(digestInfo,{marks:notFlagMarks,onNotFlag:f=>api('/not-a-flag',{client_id:c.client_id,revision:c.revision,...f}),onFix:(where,what)=>goFix(where,what),onClear:async(flag_ids,note,digest_sha256)=>{await api('/digest/clear',{client_id:c.client_id,revision:c.revision,digest_sha256,flag_ids,note});await open(c.client_id);}}));
  // Intake summary card (intake v2): read-only, built by the server from the stored intake.
  mainPane.append(intakeSummaryCard(d.intake_summary));

  // Shared Founder Memo dirty-state refs (wired when memo box is created below)
  const savedMemoValue=d.owner_notes||'';
  let ownerNoteRef=null,saveMemoNow=null,discardMemoEdits=null;
  const isMemoDirty=()=>Boolean(ownerNoteRef&&ownerNoteRef.value!==savedMemoValue);

  // 2. Top Push Bar (Push Now, Scheduled Push presets, CT Date/Time picker, Snap 9AM CT, 72h delivery promise warning)
  const pushBar=el('section',null,'cockpit-card cockpit-pushbar');
  pushBar.dataset.helpTarget='push';
  pushBar.append(el('h4','Delivery & Push Controls'));

  const digestOk=digestInfo?.approvable===true;
  const canPushNow=['ready_for_founder_review','approved','scheduled'].includes(c.state)&&!c.held_reason&&!pol.global_pause&&(c.state!=='ready_for_founder_review'||digestOk);
  {const pr=pushReadiness(digestInfo,c.state),why=c.held_reason?`Approve is locked: this Blueprint is on hold (${String(c.held_reason).replaceAll('_',' ')}).`:pol.global_pause?'Approve is locked: all delivery is paused in the policy.':pr.text;
   const ready=el('p',why,'cockpit-push-ready tone-'+(c.held_reason||pol.global_pause?'red':pr.tone));ready.hidden=!why;ready.setAttribute('role','status');pushBar.append(ready);}
  const canSchedule=['ready_for_founder_review','approved','scheduled'].includes(c.state)&&!c.held_reason&&!pol.global_pause;

  if(c.state==='scheduled'&&c.scheduled_release_at){
   const schedBanner=el('div',null,'cockpit-alert alert-info');
   schedBanner.append(el('strong',`Scheduled to push automatically at ${fmtCT(c.scheduled_release_at)}. `),el('span','Refund and suspension status are re-checked right before delivery.'));
   pushBar.append(schedBanner);
  }

  const pushErr=makeErr();
  const memoGuard=el('div',null,'cockpit-memo-guard');
  memoGuard.setAttribute('role','alert');
  memoGuard.hidden=true;
  const showMemoGuard=()=>{
   memoGuard.replaceChildren(
    el('span','You have unsaved Founder Memo edits. Save your memo before pushing or scheduling so your note is not lost.'),
    button('Save Founder Memo now',()=>saveMemoNow?.(),'btn-primary',{busyLabel:'Saving memo…',errNode:pushErr}),
    button('Discard unsaved edits',()=>{discardMemoEdits?.();memoGuard.hidden=true;},'btn-quiet-sm')
   );
   memoGuard.hidden=false;
   status.textContent='Save or discard your unsaved Founder Memo edits before pushing or scheduling.';
  };

  const pushRow=el('div',null,'cockpit-push-row');
  const pushNowCtrl=confirmBtn(
   'Push Now',
   ()=>{
    if(isMemoDirty()){showMemoGuard();return null;}
    memoGuard.hidden=true;
    if(clocks.refund&&!clocks.refund.safe)return `24h refund window is still open — deliver to ${customerName} anyway?`;
    return `Confirm: Deliver to ${customerName} now?`;
   },
   ()=>{
    const action=c.state==='ready_for_founder_review'?'approve_and_release':'release';
    return act('/action',{client_id:c.client_id,revision:c.revision,action},pushErr);
   },
   'btn-primary',
   'Yes, Confirm',
   pushErr
  );
  pushNowCtrl.setDisabled(!canPushNow);
  pushRow.append(pushNowCtrl.el);

  const snapCheck=input('','checkbox');snapCheck.checked=true;
  const initialScheduleDate=(c.state==='scheduled'&&c.scheduled_release_at&&Number.isFinite(Date.parse(c.scheduled_release_at)))
   ?new Date(c.scheduled_release_at)
   :snapOvernightTo9amCT(new Date(Date.now()+24*HOUR));
  const picker=input(toCentralLocalInput(initialScheduleDate),'datetime-local');
  const customHrs=input('12','number');customHrs.min='1';customHrs.max='720';customHrs.step='1';customHrs.className='cockpit-hrs-input';
  const schedPreview=el('p','','cockpit-sched-preview');
  const slaWarn=el('div',null,'cockpit-sla-warn');

  function updateSchedPreview(){
   const iso=centralLocalToIso(picker.value);
   schedPreview.textContent=iso
    ?`Selected slot: ${fmtCT(iso)} — click "${c.state==='scheduled'?'Reschedule':'Schedule push'}" to confirm.`
    :'Choose a valid Central Time date and time.';
  }
  function setTargetDate(dObj){
   const finalDate=snapCheck.checked?snapOvernightTo9amCT(dObj):dObj;
   picker.value=toCentralLocalInput(finalDate);
   checkSla();
   const iso=centralLocalToIso(picker.value);
   if(iso)status.textContent=`Schedule picker set to ${fmtCT(iso)}. Click "${c.state==='scheduled'?'Reschedule':'Schedule push'}" to confirm.`;
  }
  function checkSla(){
   updateSchedPreview();
   slaWarn.replaceChildren();
   const iso=centralLocalToIso(picker.value);
   if(!iso||!clocks.sla)return;
   const targetMs=Date.parse(iso);
   if(targetMs>clocks.sla.deadline){
    const latestMs=Math.max(Date.now()+15*60000,clocks.sla.deadline-HOUR);
    slaWarn.append(
     el('span',`⚠ Selected slot (${fmtCT(iso)}) crosses the 72-hour delivery promise (${fmtCT(new Date(clocks.sla.deadline).toISOString())}). `),
     button('Latest on-time slot',()=>{snapCheck.checked=false;picker.value=toCentralLocalInput(new Date(latestMs));checkSla();},'btn-quiet-sm')
    );
   }
  }

  const plus24=button('Set +24h',()=>setTargetDate(new Date(Date.now()+24*HOUR)),'btn-quiet-sm',{errNode:pushErr});
  const plus48=button('Set +48h',()=>setTargetDate(new Date(Date.now()+48*HOUR)),'btn-quiet-sm',{errNode:pushErr});
  const customBtn=button('Set custom hrs',()=>{const h=Number(customHrs.value);if(!Number.isFinite(h)||h<1||h>720)throw Error('Enter 1–720 hours.');setTargetDate(new Date(Date.now()+h*HOUR));},'btn-quiet-sm',{errNode:pushErr});
  plus24.disabled=plus48.disabled=customBtn.disabled=!canSchedule;

  const scheduleCtrl=confirmBtn(
   c.state==='scheduled'?'Reschedule':'Schedule push',
   ()=>{
    if(isMemoDirty()){showMemoGuard();return null;}
    memoGuard.hidden=true;
    const iso=centralLocalToIso(picker.value);
    if(!iso)throw Error('Choose a valid Central Time date and time.');
    return `Confirm: Schedule delivery to ${customerName} at ${fmtCT(iso)}?`;
   },
   ()=>{
    const iso=centralLocalToIso(picker.value);
    if(!iso)throw Error('Choose a valid Central Time date and time.');
    return act('/schedule',{client_id:c.client_id,revision:c.revision,report_sha256:c.export_json.report_sha256,release_at:iso,reason:`Scheduled via cockpit for ${fmtCT(iso)}`},pushErr);
   },
   'btn-secondary',
   'Yes, Confirm',
   pushErr
  );
  scheduleCtrl.setDisabled(!canSchedule||(c.state==='ready_for_founder_review'&&!digestOk));

  if(c.state==='scheduled'){
   const cancelSchedCtrl=confirmBtn(
    'Cancel schedule',
    ()=>`Confirm: Cancel scheduled push for ${customerName} and return to Ready?`,
    ()=>act('/cancel-schedule',{client_id:c.client_id,revision:c.revision,reason:'Canceled by founder in cockpit'},pushErr),
    'btn-danger-outline',
    'Yes, Confirm',
    pushErr
   );
   pushRow.append(cancelSchedCtrl.el);
  }
  pushBar.append(pushRow);

  const customRow=el('div',null,'cockpit-schedule-controls');
  const ctWrap=el('div',null,'cockpit-inline');ctWrap.append(el('span','Central Time:'),picker,plus24,plus48,scheduleCtrl.el);
  const hrsWrap=el('div',null,'cockpit-inline');hrsWrap.append(el('span','Custom hrs:'),customHrs,customBtn);
  const snapLabel=el('label',null,'cockpit-check-inline');snapLabel.append(snapCheck,el('span','Snap overnight (8 PM–9 AM CT) to 9 AM CT'));
  customRow.append(ctWrap,hrsWrap,snapLabel);
  picker.addEventListener('change',checkSla);
  snapCheck.addEventListener('change',()=>{const iso=centralLocalToIso(picker.value);if(iso&&snapCheck.checked)picker.value=toCentralLocalInput(snapOvernightTo9amCT(new Date(iso)));checkSla();});
  pushBar.append(customRow,schedPreview,slaWarn,memoGuard,pushErr);
  checkSla();
  mainPane.append(pushBar);
  // Item 11: approving needs the header, digest, intake summary, push bar, flags and the preview. Everything else folds here.
  const more=el('details',null,'cockpit-more-tools');more.dataset.helpTarget='more-tools';more.append(el('summary','More tools: financials, rewrite, edit, history, delivery, privacy, economics'));

  // 2B. Order Financials, Written Notices & Controlled Refunds (3-strip tier-adaptive console)
  const orderFinMount=el('div');
  more.append(orderFinMount);
  void mountOrderFinancials(orderFinMount,token,c.client_id,()=>isCurrent()&&selected===c.client_id);

  // References populated by editor & regen drawers so flag buttons can jump straight to them
  let sectionDrawerRef=null,sectionNodes={},regenDrawerRef=null,regenSectionSelect=null,regenInstructions=null;
  // A flag's fix button: a named section opens the AI rewrite for that section with the flag as the instruction (the founder
  // still presses Propose); any other place opens the section editor to fix it by hand.
  function goFix(where,what){
   more.open=true;
   if(regenDrawerRef&&regenSectionSelect&&[...regenSectionSelect.options].some(o=>o.value===where)){regenDrawerRef.open=true;regenSectionSelect.value=where;if(regenInstructions)regenInstructions.value=`Resolve flag: ${what}`.slice(0,440);regenDrawerRef.scrollIntoView({behavior:'smooth',block:'center'});return;}
   if(sectionDrawerRef){sectionDrawerRef.open=true;const node=sectionNodes[where];if(node){node.open=true;node.scrollIntoView({behavior:'smooth',block:'center'});}else sectionDrawerRef.scrollIntoView({behavior:'smooth',block:'start'});}
  }

  const qaNotes=qaNotesCard(c);
  if(qaNotes)mainPane.append(qaNotes);

  // 3. Top Flags Panel (shown when flagged / needs_qa)
  // Holds first, then the checker's flags (ship once she clears them), each marked so she can tell them apart.
  const findings=[...heldFindings(c),...reviewFlags(c).map(f=>({...f,section:'Flag \u00b7 '+f.section,flagOnly:true,base:f.section}))];
  if(c.state==='needs_qa'||findings.length>0){
   const flagPanel=el('section',null,'cockpit-card cockpit-flags');
   flagPanel.dataset.helpTarget='flags';
   flagPanel.append(el('h4',findings.length?`Reviewer Flags (${findings.length}) — Resolve or Override`:'Needs Independent QA'));
   if(!findings.length){
    flagPanel.append(el('p','This edited revision needs independent QA before it can be pushed or scheduled.','muted'));
   }else{
    for(const f of findings){
     const secName=f.base||f.section||'General';
     const issueText=f.issue||JSON.stringify(f);
     const fCard=el('div',null,'cockpit-flag-card');
     fCard.append(el('div',f.section||secName,'cockpit-flag-section'),el('p',issueText,'cockpit-flag-issue'));
     const fBtns=el('div',null,'cockpit-flag-actions');
     fBtns.append(
      button('Inspect section',()=>{
       more.open=true;
       if(sectionDrawerRef)sectionDrawerRef.open=true;
       const node=sectionNodes[secName];
       if(node){node.open=true;node.scrollIntoView({behavior:'smooth',block:'center'});}
       else if(sectionDrawerRef)sectionDrawerRef.scrollIntoView({behavior:'smooth',block:'start'});
      },'btn-quiet-sm'),
      button('Regenerate this section only',()=>{
       more.open=true;
       if(regenDrawerRef)regenDrawerRef.open=true;
       if(regenSectionSelect&&headers.includes(secName))regenSectionSelect.value=secName;
       if(regenInstructions)regenInstructions.value=`Resolve reviewer flag: ${issueText}`.slice(0,440);
       regenDrawerRef?.scrollIntoView({behavior:'smooth',block:'center'});
      },'btn-quiet-sm')
     );
     // c1qnmy: held findings and checker flags are the same two kinds the digest lists, so one mark reads the same either place.
     const nf=notAFlagControl({kind:f.flagOnly?'review_flag':'held_finding',where:secName,text:f.issue||''},{marks:notFlagMarks,onMark:x=>api('/not-a-flag',{client_id:c.client_id,revision:c.revision,...x})});
     if(nf&&f.issue)fBtns.append(nf);
     fCard.append(fBtns);
     flagPanel.append(fCard);
    }
   }

   const flagActions=el('div',null,'cockpit-flag-resolve');
   const qaErr=makeErr();
   const rerunQaCtrl=confirmBtn(
    'Re-run independent QA',
    ()=>`Confirm: Run independent AI QA for ${customerName} (rev ${c.revision})?`,
    async()=>{
     status.textContent='Independent quality review in progress…';
     const r=await api('/qa',{client_id:c.client_id,revision:c.revision});
     await refresh(c.client_id);
     status.textContent=r.ok?'Independent QA passed.'+qaPassNote(r):'QA returned findings: '+(r.findings||[]).map(x=>`${x.section}: ${x.issue}`).join(' | ');
    },
    'btn-secondary',
    'Yes, Confirm',
    qaErr
   );
   rerunQaCtrl.setDisabled(!['needs_qa','held'].includes(c.state));
   flagActions.append(rerunQaCtrl.el,qaErr);

   if(c.state==='needs_qa'){
    const ovBox=el('div',null,'cockpit-override-box');
    const ovErr=makeErr();
    ovBox.append(el('strong','Override & Approve (petty or false-positive flag)'));
    const ovReason=textArea('',2);ovReason.placeholder='Why this flag is petty / false positive (12+ characters required for audit log)';
    const logCheck=input('','checkbox');logCheck.checked=true;
    const logLabel=el('label',null,'cockpit-check-inline');logLabel.append(logCheck,el('span','Log as recurring petty flag to fix at root'));
    const ovCtrl=confirmBtn(
     'Override & Approve',
     ()=>{
      if(ovReason.value.trim().length<12)throw Error('Provide an override reason of at least 12 characters.');
      return `Confirm: Override flag & move ${customerName} to Ready?`;
     },
     ()=>act('/override-flag',{client_id:c.client_id,revision:c.revision,report_sha256:c.export_json.report_sha256,reason:ovReason.value.trim(),log_root_fix:logCheck.checked},ovErr),
     'btn-primary',
     'Yes, Confirm',
     ovErr
    );
    ovBox.append(ovReason,logLabel,ovCtrl.el,ovErr);
    flagActions.append(ovBox);
   }
   flagPanel.append(flagActions);
   mainPane.append(flagPanel);
  }

  // 4. Inline PDF + handoff.txt Preview Tabs
  const previewCard=el('section',null,'cockpit-card cockpit-preview');
  previewCard.dataset.helpTarget='preview';
  const tabBar=el('div',null,'cockpit-tabs');
  const pdfTabBtn=el('button','Blueprint PDF','cockpit-tab'+(activeTab==='pdf'?' is-active':''));pdfTabBtn.type='button';
  const handoffTabBtn=el('button','handoff.txt','cockpit-tab'+(activeTab==='handoff'?' is-active':''));handoffTabBtn.type='button';
  const dlRow=el('div',null,'cockpit-dl-row');
  const previewErr=makeErr();
  const pdfNewTabLink=el('a','Open PDF in new tab','btn-quiet-sm cockpit-pdf-newtab');
  pdfNewTabLink.target='_blank';pdfNewTabLink.rel='noopener';pdfNewTabLink.href='#';
  pdfNewTabLink.addEventListener('click',async e=>{
   if(activePdfUrl){pdfNewTabLink.href=activePdfUrl;return;}
   e.preventDefault();
   showErr(previewErr,'');
   try{
    const url='/api/funnel/admin/blueprints/preview?'+new URLSearchParams({client:c.client_id,revision:String(c.revision),format:'blueprint-pdf'});
    const response=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
    if(!response.ok){let err;try{err=(await response.json()).error;}catch{}throw Error(err||'PDF preview unavailable.');}
    const blob=await response.blob();
    revokePdf();
    activePdfUrl=URL.createObjectURL(blob);
    pdfNewTabLink.href=activePdfUrl;
    window.open(activePdfUrl,'_blank','noopener');
   }catch(err){showErr(previewErr,err.message);status.textContent=err.message;}
  });
  // The files this buyer gets (server/assessment-exports.mjs deliveryFiles), the same list the portal and the route use.
  for(const {format:fmt,label} of Array.isArray(d.delivery_files)?d.delivery_files:[]){
   dlRow.append(button('↓ '+label,async()=>{
    const url='/api/funnel/admin/blueprints/preview?'+new URLSearchParams({client:c.client_id,revision:String(c.revision),format:fmt});
    const response=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
    if(!response.ok){let e;try{e=(await response.json()).error;}catch{}throw Error(e||'Preview unavailable.');}
    const blob=await response.blob(),href=URL.createObjectURL(blob),a=el('a');
    a.href=href;a.download=/filename="([^"]+)"/.exec(response.headers.get('Content-Disposition')||'')?.[1]||`SPRY-private-preview-r${c.revision}-${fmt}`;
    a.click();setTimeout(()=>URL.revokeObjectURL(href),1500);
   },'btn-quiet-sm',{busyLabel:'Downloading…',errNode:previewErr}));
   if(fmt==='blueprint-pdf')dlRow.append(pdfNewTabLink);
  }
  tabBar.append(pdfTabBtn,handoffTabBtn,dlRow);
  const previewBody=el('div',null,'cockpit-preview-body');
  previewCard.append(tabBar,previewErr,previewBody);

  async function loadPreview(tab){
   activeTab=tab;
   pdfTabBtn.classList.toggle('is-active',tab==='pdf');
   handoffTabBtn.classList.toggle('is-active',tab==='handoff');
   previewBody.replaceChildren(el('p',tab==='pdf'?'Rendering live PDF preview…':'Loading handoff.txt preview…','muted'));
   const fmt=tab==='pdf'?'blueprint-pdf':'llm-handoff';
   const url='/api/funnel/admin/blueprints/preview?'+new URLSearchParams({client:c.client_id,revision:String(c.revision),format:fmt});
   const response=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
   if(!isCurrent()||selected!==c.client_id)return;
   if(!response.ok){let body=null;try{body=await response.json();}catch{}
    if(!isCurrent()||selected!==c.client_id)return;
    const why=previewFailure(response.status,body);showErr(previewErr,why);previewBody.replaceChildren(el('p',why,'cockpit-alert alert-warn'));return;}
   showErr(previewErr,'');
   if(tab==='pdf'){
    revokePdf();
    const blob=await response.blob();
    if(!isCurrent()||selected!==c.client_id)return;
    activePdfUrl=URL.createObjectURL(blob);
    pdfNewTabLink.href=activePdfUrl;
    const frame=el('iframe',null,'cockpit-pdf-frame');
    frame.title=`Private Blueprint PDF preview — revision ${c.revision}`;
    frame.src=activePdfUrl;
    previewBody.replaceChildren(frame);
   }else{
    const txt=await response.text();
    if(!isCurrent()||selected!==c.client_id)return;
    const copyBtn=button('Copy handoff.txt',async()=>{await navigator.clipboard.writeText(txt);status.textContent='Copied handoff.txt to clipboard.';},'btn-quiet-sm',{busyLabel:'Copying…',errNode:previewErr});
    previewBody.replaceChildren(copyBtn,el('pre',txt,'cockpit-handoff-pre'));
   }
  }
  pdfTabBtn.addEventListener('click',()=>loadPreview('pdf').catch(e=>{showErr(previewErr,e.message);status.textContent=e.message;}));
  handoffTabBtn.addEventListener('click',()=>loadPreview('handoff').catch(e=>{showErr(previewErr,e.message);status.textContent=e.message;}));
  mainPane.append(previewCard);
  // Item 33: for a published Blueprint the delivery sentence sits outside the fold, and the resend button sits right beside it,
  // shown only when the sentence says the email provably never went. The status message sits under that button.
  if(c.state==='published'){
   const ds=deliverySentence(d.delivery),strip=el('section',null,'cockpit-delivery-strip tone-'+ds.tone);strip.dataset.helpTarget='delivery-status';
   const line=el('p',ds.text,'cockpit-delivery-status tone-'+ds.tone);line.setAttribute('role','status');strip.append(line);
   if(ds.canRetry){
    const stripErr=makeErr(),why=textArea('',2);why.placeholder='Why this email is safe to send again (8+ characters)';
    strip.append(field('Why send it again',why),confirmBtn('Send the delivery email again',()=>`Confirm: Queue the delivery email for ${customerName}? It was never sent.`,()=>act('/delivery-retry',{client_id:c.client_id,revision:c.revision,reason:why.value},stripErr),'btn-primary','Yes, Confirm',stripErr).el,stripErr);
   }
   mainPane.append(strip);
  }
  mainPane.append(more);
  loadPreview(activeTab).catch(()=>{});

  // 5. Founder Memo Box ("A note from our team", up to 20,000 chars)
  const memoCard=el('section',null,'cockpit-card cockpit-memo');
  memoCard.dataset.helpTarget='memo';
  memoCard.append(
   el('h4','A note from our team (optional Founder Memo)'),
   el('p','Appears right after First five weeks in the customer PDF and in the client portal. Leave blank to omit completely. Editing after approval or scheduling returns the Blueprint to Ready.','muted')
  );
  const ownerNote=textArea(savedMemoValue,6);ownerNote.maxLength=20000;
  ownerNoteRef=ownerNote;
  ownerNote.placeholder='Optional personal guidance for this customer (up to 20,000 characters; blank removes it)';
  const charCount=el('span',`${ownerNote.value.length.toLocaleString()} / 20,000 characters`,'muted');
  const dirtyBadge=el('span','Unsaved changes','cockpit-memo-dirty');dirtyBadge.hidden=true;
  const syncMemoDirty=()=>{
   charCount.textContent=`${ownerNote.value.length.toLocaleString()} / 20,000 characters`;
   const dirty=isMemoDirty();
   dirtyBadge.hidden=!dirty;
   if(!dirty)memoGuard.hidden=true;
  };
  ownerNote.addEventListener('input',syncMemoDirty);
  const memoErr=makeErr();
  const memoBtns=el('div',null,'cockpit-inline');
  saveMemoNow=async()=>{
   activeTab='pdf';
   return act('/owner-note',{client_id:c.client_id,revision:c.revision,note:ownerNote.value},memoErr);
  };
  discardMemoEdits=()=>{
   ownerNote.value=savedMemoValue;
   syncMemoDirty();
  };
  const noteSave=button('Save & refresh PDF preview',()=>saveMemoNow(),'btn-primary',{busyLabel:'Saving…',errNode:memoErr});
  const noteClearCtrl=confirmBtn(
   'Clear note',
   ()=>`Confirm: Remove the personal memo from ${customerName}'s revision ${c.revision}?`,
   async()=>{
    ownerNote.value='';syncMemoDirty();
    activeTab='pdf';
    await act('/owner-note',{client_id:c.client_id,revision:c.revision,note:''},memoErr);
   },
   'btn-quiet',
   'Yes, Confirm',
   memoErr
  );
  const memoLocked=['published','releasing','rejected'].includes(c.state);
  noteSave.disabled=memoLocked;
  noteClearCtrl.setDisabled(memoLocked);
  memoBtns.append(noteSave,noteClearCtrl.el,charCount,dirtyBadge);
  memoCard.append(ownerNote,memoBtns,memoErr);
  more.append(memoCard);

  // 5B. Client Revision Assistant (shown on published Blueprints & active correction drafts)
  const isCorrectionDraft=c.state!=='published'&&(c.revision>1||(c.history||[]).some(h=>h.state==='published'));
  const showClientRevision=c.state==='published'||isCorrectionDraft;
  const proposalText=textArea(c.proposal,5);
  if(showClientRevision){
   const revCard=el('section',null,'cockpit-card cockpit-client-revision');
   revCard.dataset.helpTarget='client-revision';
   const revHead=el('div',null,'cockpit-header-top');
   revHead.append(el('h4','Client Revision Assistant'));
   if(clocks.revision?.open)revHead.append(el('span',clocks.revision.text,'cockpit-pill pill-info'));
   else if(isCorrectionDraft)revHead.append(el('span',`Active correction draft · rev ${c.revision}`,'cockpit-pill pill-warn'));
   revCard.append(
    revHead,
    el('p',c.state==='published'
     ?'Paste the client’s revision request below. Generating a revision automatically starts a private correction draft so the published customer version stays untouched until you apply, run QA, and push.'
     :'Paste the client’s revision request below to update this private correction draft while keeping untouched sections consistent.','muted')
   );
   revCard.append(autorevSwitch(autorevInfo,{save:async(auto_send,reason)=>{
    const r=await api('/auto-revision/switch',{auto_send,expected_version:Number(autorevInfo?.version),reason});
    status.textContent=auto_send?'Automatic send is ON. Drafts that pass the quality check now go out without waiting for you, and small flags come by email.':'Automatic send is OFF. Every AI draft waits for you.';
    autorevInfo={...autorevInfo,auto_send:r.policy.auto_send,version:r.policy.version};drawDetail();
   }}));
   // What this client sent from their own box (newest first), and whether it came inside the free-revision window.
   const reqView=clientRequestRows(requestsInfo);
   const reqBox=el('div',null,'cockpit-client-requests');reqBox.dataset.clientRequests='';
   reqBox.append(el('h5',"The client's own requests"));
   if(reqView.unavailable)reqBox.append(el('p','Could not read this client’s requests just now. Paste what they sent into the box below.','cockpit-alert alert-warn'));
   else if(!reqView.rows.length)reqBox.append(el('p','No request from the client’s own box yet. If they wrote to you another way, paste it below.','muted'));
   for(const r of reqView.rows){
    const item=el('div',null,'cockpit-client-request'+(r.inside===false?' is-outside':''));
    item.append(el('p',`${r.when} · ${r.windowText}${r.handled?' · handled: a newer Blueprint was delivered after it':' · open'}`,'muted'),el('pre',r.message,'cockpit-client-request-text'));
    if(r.handled)item.classList.add('is-handled');
    reqBox.append(item);
   }
   if(reqView.note)reqBox.append(el('p',reqView.note,'muted'));
   // Every request since the latest delivery, numbered, so one round fixes them all (founder-plain-words.js requestsPrefill).
   const clientNotes=textArea(reqView.prefill||'',Math.min(16,Math.max(4,(reqView.prefill||'').split('\n').length)));
   clientNotes.maxLength=CLIENT_NOTES_MAX;
   clientNotes.placeholder='Paste the client’s revision request / notes (up to 30,000 characters)…';
   const notesCount=el('span',`${clientNotes.value.length.toLocaleString()} / 30,000 characters`,'muted');
   clientNotes.addEventListener('input',()=>{notesCount.textContent=`${clientNotes.value.length.toLocaleString()} / 30,000 characters`;});
   // Your instructions to the model: required. The client's words are only data; this is what binds the rewrite.
   const founderInstr=textArea('',4);
   founderInstr.maxLength=3000;
   founderInstr.placeholder='Say exactly what to fix, and what the AI must not do (for example: do not change the price lines; keep the tone).';
   const instrCount=el('span','0 / 3,000 characters (at least 10)','muted');
   const instrOk=()=>founderInstr.value.trim().length>=10;
   const outsideWarn=el('p','The client’s request came after the free-revision window. You can still generate it; this is your call, so nothing is blocked.','cockpit-alert alert-warn');
   outsideWarn.hidden=!reqView.outside;

   const secPicker=el('details',null,'cockpit-sec-picker');
   secPicker.append(el('summary','Pick specific sections (optional — leave empty to auto-target)'));
   const secGrid=el('div',null,'cockpit-sec-grid');
   const secChecks=[];
   for(const h of headers.filter(name=>Array.isArray(c.export_json.sections?.[name]))){
    const cb=input('','checkbox');
    const lbl=el('label',null,'cockpit-check-inline');lbl.append(cb,el('span',h));
    secGrid.append(lbl);
    secChecks.push([h,cb]);
   }
   secPicker.append(secGrid);

   const revErr=makeErr();
   const revOutput=el('div');
   const genBtn=button('Generate Client Revision',async()=>{
    const notes=clientNotes.value.trim();
    if(notes.length<10)throw Error('Paste at least 10 characters of client revision notes.');
    if(!instrOk())throw Error('Write your instructions to the AI first: what to fix, and what it must not do (at least 10 characters).');
    const chosen=secChecks.filter(([,cb])=>cb.checked).map(([h])=>h);
    status.textContent=c.state==='published'
     ?'Starting private correction draft and generating client revision…'
     :'Generating client revision…';
    const p=await api('/client-revision',{
     client_id:c.client_id,
     revision:c.revision,
     client_notes:clientNotes.value,
     founder_instructions:founderInstr.value.trim(),
     ...(chosen.length?{sections:chosen}:{})
    });
    if(!isCurrent()||selected!==c.client_id)return;
    revOutput.replaceChildren();
    if(p.correction_started){
     revOutput.append(el('p',`Started private correction draft (Revision ${p.base_revision}). The published customer Blueprint remains untouched until you approve and push.`,'cockpit-alert alert-info'));
    }
    const warns=Array.isArray(p.consistency_warnings)?p.consistency_warnings:[];
    revOutput.append(el('p',warns.length?`⚠ ${warns.length} cross-section consistency warning(s) detected`:'✓ 0 cross-section consistency warnings','cockpit-alert '+(warns.length?'alert-warn':'alert-good')));
    if(warns.length){
     const ul=el('ul');for(const w of warns)ul.append(el('li',`${w.section}: ${w.issue}`));revOutput.append(ul);
    }
    revOutput.append(el('p',`Proposed ${p.diff?.length||0} changed section(s). Review before applying.`));
    for(const change of p.diff||[]){
     revOutput.append(renderReadableDiff(change));
    }
    const applyRevCtrl=confirmBtn(
     'Apply Revision & Re-run QA',
     ()=>`Confirm: Apply client revision & run independent QA for ${customerName}?`,
     async()=>{
      if(working)return;working=true;showErr(revErr,'');status.textContent='Saving client revision…';
      try{
       const saved=await api('/edit',{
        client_id:c.client_id,
        revision:p.base_revision,
        sections:p.proposed_sections,
        proposal:proposalText.value,
        note:'Client revision applied: '+notes.replace(/\s+/g,' ').slice(0,420)
       });
       const nextRev=saved.revision;
       status.textContent=`Saved revision ${nextRev}. Running independent QA…`;
       const qa=await api('/qa',{client_id:c.client_id,revision:nextRev});
       await refresh(c.client_id);
       status.textContent=qa.ok
        ?`Revision ${nextRev} passed independent QA and is Ready to push or schedule.`+qaPassNote(qa)
        :`Revision ${nextRev} saved; QA returned ${(qa.findings||[]).length} finding(s).`;
      }catch(e){status.textContent=e.message;showErr(revErr,e.message);}finally{working=false;}
     },
     'btn-primary',
     'Yes, Confirm',
     revErr
    );
    revOutput.append(applyRevCtrl.el);
    status.textContent='Client revision ready to review. Click Apply Revision & Re-run QA when satisfied.';
   },'btn-primary',{busyLabel:'Working…',errNode:revErr,disabledWhen:()=>!instrOk()});
   founderInstr.addEventListener('input',()=>{instrCount.textContent=`${founderInstr.value.length.toLocaleString()} / 3,000 characters (at least 10)`;genBtn.refreshDisabled();});

   const revActions=el('div',null,'cockpit-inline');
   revActions.append(genBtn,notesCount);
   revCard.append(reqBox,outsideWarn,field('Paste the client’s revision request / notes',clientNotes),field('Your instructions to the AI: what to fix, and what it must not do (required)',founderInstr),instrCount,secPicker,revActions,revErr,revOutput);
   more.append(revCard);
   openAssistant=()=>{more.open=true;revCard.scrollIntoView({behavior:'smooth',block:'start'});revCard.querySelector('textarea')?.focus({preventScroll:true});};
  }

  // 6. Selective AI Regeneration Drawer (with diff + consistency_warnings + 1-click Apply & Re-run QA)
  const regen=el('details');regenDrawerRef=regen;
  const regenSection=select([['ALL','Entire Blueprint'],...headers.filter(h=>Array.isArray(c.export_json.sections?.[h])).map(s=>[s,s])],'Executive summary');
  regenSectionSelect=regenSection;
  const instructions=textArea('',3);regenInstructions=instructions;
  const regenErr=makeErr();
  const proposals=el('div');
  regen.append(
   el('summary','Selective AI regeneration (Before/After diff + consistency check)'),
   el('p',REWRITE_LIMIT_NOTE,'muted'),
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
     proposals.append(renderReadableDiff(change));
    }
    const applyQaCtrl=confirmBtn(
     'Apply & Re-run QA',
     ()=>`Confirm: Apply regenerated section & run QA for ${customerName}?`,
     async()=>{
      if(working)return;working=true;showErr(regenErr,'');status.textContent='Applying new revision…';
      try{
       const saved=await api('/edit',{client_id:c.client_id,revision:c.revision,sections:p.proposed_sections,proposal:proposalText.value,note:'Founder accepted selective regeneration: '+regenSection.value});
       const nextRev=saved.revision;
       status.textContent=`Saved revision ${nextRev}. Running independent QA…`;
       const qa=await api('/qa',{client_id:c.client_id,revision:nextRev});
       await refresh(c.client_id);
       status.textContent=qa.ok?`Revision ${nextRev} passed independent QA and is Ready.`+qaPassNote(qa):`Revision ${nextRev} saved; QA returned ${(qa.findings||[]).length} finding(s).`;
      }catch(e){status.textContent=e.message;showErr(regenErr,e.message);}finally{working=false;}
     },
     'btn-primary',
     'Yes, Confirm',
     regenErr
    );
    const applyOnlyCtrl=confirmBtn(
     'Apply only (skip QA for now)',
     ()=>`Confirm: Save regenerated diff as a new private draft for ${customerName}?`,
     ()=>act('/edit',{client_id:c.client_id,revision:c.revision,sections:p.proposed_sections,proposal:proposalText.value,note:'Founder accepted selective regeneration: '+regenSection.value},regenErr),
     'btn-quiet',
     'Yes, Confirm',
     regenErr
    );
    proposals.append(applyQaCtrl.el,applyOnlyCtrl.el);
    status.textContent='Review the diff and consistency check, then Apply & Re-run QA or discard.';
   },'btn-secondary',{busyLabel:'Working…',errNode:regenErr}),
   regenErr,
   proposals
  );
  more.append(regen);

  // 7. Blueprint Section Editor Drawer (collapsed by default so cockpit stays calm)
  const editor=el('details');editor.className='cockpit-section-editor';sectionDrawerRef=editor;
  editor.append(el('summary','Blueprint section editor · private draft'));
  const workingSections=structuredClone(c.export_json.sections);
  sectionNodes={};
  for(const name of headers){
   const rows=workingSections[name];if(!Array.isArray(rows))continue;
   const zone=el('details');zone.append(el('summary',`${name} · ${rows.length} card${rows.length===1?'':'s'}`));
   for(let i=0;i<rows.length;i++){
    const record=rows[i],item=el('fieldset');item.append(el('legend',`${name} — card ${i+1}`));
    item.append(el('p',recordPreview(record),'cockpit-record-preview'));
    const fieldsBox=el('details',null,'cockpit-record-edit');fieldsBox.append(el('summary','Edit this card'));
    for(const [key,value] of Object.entries(record)){
     const immutable=['fact_key','fact_quote','workflow_id'].includes(key);
     const n=textArea(value,2);n.disabled=immutable;n.maxLength=1200;
     n.addEventListener('input',()=>{record[key]=n.value;});
     fieldsBox.append(field(recordFieldLabel(key)+(immutable?' (locked)':''),n));
    }
    item.append(fieldsBox);zone.append(item);
   }
   editor.append(zone);sectionNodes[name]=zone;
  }
  const changeNote=textArea('',2);changeNote.placeholder='Reason for immutable revision (8+ characters)';
  const editErr=makeErr();
  const saveEditCtrl=confirmBtn(
   'Save as NEW private revision',
   ()=>`Confirm: Save new private draft for ${customerName}? Approval and QA will reset.`,
   ()=>act('/edit',{client_id:c.client_id,revision:c.revision,sections:workingSections,proposal:proposalText.value,note:changeNote.value},editErr),
   'btn-secondary',
   'Yes, Confirm',
   editErr
  );
  saveEditCtrl.setDisabled(c.state==='published');
  const proposalTier=createProposalTierToggle({
   recommendedRoute:d.recommended_proposal_route||'TRANSFORMATION',
   drafts:d.proposal_drafts||null,
   textarea:proposalText,
   disabled:c.state==='published',
   onSelect:route=>{
    status.textContent=route==='PARTNERSHIP_REVIEW'
     ?'Filled $25K+ Custom Partnership advisory draft (non-binding; requires founder-approved SOW). Save as a new private revision to apply.'
     :'Filled $10K Transformation ($8.5K net) advisory draft. Save as a new private revision to apply.';
   }
  });
  editor.append(field('Change note',changeNote),proposalTier.el,field('Separate advisory implementation proposal (no signed contract)',proposalText),saveEditCtrl.el,editErr);
  more.append(editor);

  // 8. Editorial Hold / Reject / Approve-Only Controls Drawer
  const editorial=el('details');
  editorial.append(el('summary','Editorial hold, reject, resume & approve-only controls'));
  const holdReason=textArea('',2);holdReason.placeholder='Reason for hold or rejection (8+ characters)';
  const editorialErr=makeErr();
  editorial.append(field('Hold / rejection reason',holdReason));
  for(const [name,action,confirmText,can] of [
   ['Hold','hold',`Confirm: Hold ${customerName} from delivery?`,!['published','releasing'].includes(c.state)],
   ['Reject','reject',`Confirm: Reject ${customerName} pending a new revision?`,!['published','releasing'].includes(c.state)],
   ['Resume','resume',`Confirm: Resume review for ${customerName}?`,c.state==='held'||c.state==='rejected'],
   ['Approve only (do not publish)','approve',`Confirm: Approve ${customerName} rev ${c.revision} without publishing?`,c.state==='ready_for_founder_review'&&!c.held_reason]
  ]){
   const ctrl=confirmBtn(
    name,
    ()=>{
     if(['hold','reject'].includes(action)&&holdReason.value.trim().length<8)throw Error('Provide reason (8+ characters).');
     return confirmText;
    },
    ()=>act('/action',{client_id:c.client_id,revision:c.revision,action,reason:holdReason.value},editorialErr),
    'btn-quiet',
    'Yes, Confirm',
    editorialErr
   );
   ctrl.setDisabled(!can||(pol.global_pause&&action==='approve')||(action==='approve'&&!digestOk));
   editorial.append(ctrl.el);
  }
  editorial.append(editorialErr);
  more.append(editorial);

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
  history.append(compare);more.append(history);

  // 10. Delivery & Controlled Correction Drawer
  const delivery=el('details');delivery.append(el('summary','Delivery status & post-publication correction'));
  {const ds=deliverySentence(d.delivery),line=el('p',ds.text,'cockpit-delivery-status tone-'+ds.tone);line.setAttribute('role','status');
   const raw=el('details',null,'cockpit-raw');raw.append(el('summary','Raw delivery record'),el('pre',JSON.stringify(d.delivery||{},null,2)));
   delivery.append(line,el('p','Delivery follows the lifecycle outbox and provider receipts.','muted'),raw);}
  if(c.state==='published'){
   const deliveryErr=makeErr();
   const correctionReason=textArea('',2);
   correctionReason.placeholder='Explain the exact post-publication correction (8+ characters)';
   delivery.append(
    field('Correction reason',correctionReason),
    confirmBtn('Start controlled correction draft',()=>`Confirm: Start private correction draft for ${customerName}? Live copy stays untouched.`,()=>act('/correction-start',{client_id:c.client_id,revision:c.revision,reason:correctionReason.value},deliveryErr),'btn-quiet','Yes, Confirm',deliveryErr).el,
    deliveryErr
   );
  }
  more.append(delivery);

  // 10B. Privacy & Auto-Delete Strip (collapsible)
  renderPrivacyControls(more,token,c.client_id,customerName,()=>isCurrent()&&selected===c.client_id);

  // 11. Collapsed Evidence, Commercial Scope & Private Cost Evidence Drawers
  const evidence=el('details');evidence.append(el('summary','Immutable research evidence & intake'),el('pre',JSON.stringify({intake:c.intake,evidence:c.export_json.evidence},null,2)));
  more.append(evidence);

  const commercialScope=el('details');commercialScope.append(el('summary','Commercial scope & authorization attestation'));
  commercialScope.append(el('p','Eligibility is provisional only. Verified paid order controls Blueprint credit.','muted'));
  const att=c.scope_attestation||{};
  const scopeFields=['bounded','dependencies_resolved','authorization_verified','substantial','enterprise_complexity','unsafe','unsupported','self_service','credit_requested'];
  const flags={};
  for(const k of scopeFields){const check=input('','checkbox');check.checked=att[k]===true;flags[k]=check;commercialScope.append(field(k.replaceAll('_',' '),check));}
  const basis=textArea(att.scope_basis||'',3),attReason=textArea('',2),scopeErr=makeErr();
  commercialScope.append(field('Documented scope / authorization evidence',basis),field('Change reason',attReason),confirmBtn('Save owner scope attestation',()=>`Confirm: Record private commercial scope for ${customerName}?`,()=>act('/attest-scope',{client_id:c.client_id,revision:c.revision,basis:basis.value,reason:attReason.value,flags:Object.fromEntries(scopeFields.map(k=>[k,flags[k].checked]))},scopeErr),'btn-quiet','Yes, Confirm',scopeErr).el,scopeErr);
  more.append(commercialScope);

  const economic=el('details');economic.dataset.helpTarget='costs';economic.append(el('summary','Private owner economics & cost evidence · never customer-facing'));
  const scr=d.screening;
  economic.append(el('p',economicsSentence(scr),'cockpit-econ-status'),el('p',`Recommended advisory proposal: ${proposalRouteWords(d.recommended_proposal_route)}.`,'muted'));
  economic.append(el('p',`Policy: ${pol.margin_bps/100}% margin · Ceiling at $10,000: ${money(Math.floor(1000000*(10000-pol.margin_bps)/10000))}`,'muted'));
  if(scr.allAttributableCostCents!==undefined){
   economic.append(el('p',`Conservative costs ${money(scr.allAttributableCostCents)} · Contribution ${money(scr.contributionCents)} · Margin ${(scr.contributionMarginBasisPoints/100).toFixed(2)}%`));
  }
  {const rawRoute=el('details',null,'cockpit-raw');rawRoute.append(el('summary','Raw customer-safe route record'),el('pre',JSON.stringify(d.customer_route,null,2)));economic.append(rawRoute);}
  const rates=d.rate_assumptions||[];
  const ratePanel=el('details');ratePanel.append(el('summary','Reusable documented unit-rate assumptions'));
  const rateName=input('labor-hour'),rateCategory=select(categories.map(x=>[x,x.replaceAll('_',' ')]),categories[0]);
  const rateCents=input('','number'),rateSource=textArea('',2),rateDate=input(new Date().toISOString().slice(0,10),'date'),rateReason=textArea('',2);rateCents.min='1';rateCents.step='1';let expectedRate=null;
  const rateErr=makeErr();
  const existingRates=select([['','New rate'],...rates.map(r=>[r.name,`${r.category}: ${r.name} · ${money(Number(r.unit_rate_cents))}`])],'');
  existingRates.addEventListener('change',()=>{const r=rates.find(x=>x.name===existingRates.value);if(!r){rateName.value='';expectedRate=null;return;}rateName.value=r.name;rateCategory.value=r.category;rateCents.value=String(r.unit_rate_cents);rateSource.value=r.source;rateDate.value=String(r.evidence_date).slice(0,10);expectedRate=r.updated_at;});
  ratePanel.append(field('Select existing assumption',existingRates),field('Assumption key',rateName),field('Category',rateCategory),field('Cents per unit',rateCents),field('Source or quote',rateSource),field('Evidence date',rateDate),field('Reason',rateReason),confirmBtn('Save documented reusable rate',()=>{
   const n=Number(rateCents.value);if(!Number.isSafeInteger(n)||n<=0)throw Error('Rate must be positive safe integer cents.');
   return `Confirm: Save audited reusable rate "${rateName.value}"?`;
  },()=>act('/rate-save',{reason:rateReason.value,item:{name:rateName.value,category:rateCategory.value,unit_rate_cents:Number(rateCents.value),source:rateSource.value,evidence_date:rateDate.value,expected_updated_at:expectedRate}},rateErr),'btn-quiet','Yes, Confirm',rateErr).el,rateErr,el('pre',JSON.stringify(rates,null,2)));
  economic.append(ratePanel);
  const existing=d.costs||[];
  const costErr=makeErr();
  const category=select(categories.map(x=>[x,x.replaceAll('_',' ')]),categories[0]);const attribution=input('cost-'+categories[0]);const applicable=input('','checkbox');applicable.checked=true;const quantity=input('1','number'),unit=input('0','number'),upper=input('0','number'),source=textArea('',2),date=input(new Date().toISOString().slice(0,10),'date'),confidence=select([['unknown','Unknown'],['low','Low'],['medium','Medium'],['high','High']],'unknown'),state=select([['documented_estimate','Documented estimate'],['quote','Written quote'],['invoice','Invoice'],['contract','Contract'],['not_applicable','Not applicable']],'documented_estimate'),party=input('WKYS'),why=textArea('',2);quantity.min=unit.min=upper.min='0';quantity.step=unit.step=upper.step='1';why.placeholder='Why this cost item changed';
  category.addEventListener('change',()=>{attribution.value='cost-'+category.value;});
  economic.append(field('Category',category),field('Attribution ID (unique)',attribution),field('Applicable?',applicable),field('Quantity',quantity),field('Unit rate (cents)',unit),field('Conservative total upper bound (cents)',upper),field('Source / quote / non-applicability reason',source),field('Evidence date',date),field('Evidence status',state),field('Confidence',confidence),field('Responsible party',party),field('Reason for change',why),confirmBtn('Save private cost evidence',()=>{
   const q=Number(quantity.value),u=Number(unit.value),v=Number(upper.value),total=q*u;if(![q,u,v,total].every(Number.isSafeInteger)||total<0||v<total)throw Error('Enter safe integer quantity, unit rate cents and conservative upper bound.');
   return `Confirm: Store private cost evidence (${attribution.value}) for ${customerName}?`;
  },()=>{
   const q=Number(quantity.value),u=Number(unit.value),v=Number(upper.value),total=q*u;
   return act('/cost-save',{client_id:c.client_id,revision:c.revision,reason:why.value,item:{client_id:c.client_id,proposal_revision:c.revision,attribution_id:attribution.value,category:category.value,applicable:applicable.checked,quantity:q,unit_rate_cents:u,total_cents:total,upper_bound_cents:v,currency:'USD',source:source.value,evidence_date:date.value,evidence_status:state.value,confidence:confidence.value,responsible_party:party.value}},costErr);
  },'btn-quiet','Yes, Confirm',costErr).el,costErr,el('h4','Saved private items'),el('pre',JSON.stringify(existing,null,2)));
  more.append(economic);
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
    try{body.append(flagFindingsNode(await api('/flag-findings')));}catch(e){body.append(el('p','Unable to load the weekly flag read: '+e.message,'cockpit-alert alert-warn'));}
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
  const box=el('details');box.dataset.helpTarget='batch';
  box.append(el('summary','Quick batch human approval · up to 25'));
  box.append(el('p','Select only exact revisions you have personally reviewed. All selected revisions are rechecked by the database in one transaction.','muted'));
  const eligible=batchEligible(queue,policy);
  const flaggedCount=queue.filter(r=>r.state==='ready_for_founder_review'&&r.digest&&r.digest.one_click!==true).length;
  if(flaggedCount)box.append(el('p',`${flaggedCount} order${flaggedCount===1?' has':'s have'} flags or no saved digest: open each one, clear its flags, then approve it there. One-click covers only orders with zero flags.`,'muted'));
  const list=el('div',null,'blueprint-batch-list');
  const count=el('p');
  const batchErr=makeErr();
  const update=()=>{count.textContent=`${eligible.filter(r=>reviewed.get(r.client_id)===r.report_sha256).length} reviewed / ${eligible.length} eligible · max 25 per batch`;};
  for(const r of eligible){
   const line=el('div',null,'blueprint-batch-row');const cb=input('','checkbox');cb.checked=reviewed.get(r.client_id)===r.report_sha256;
   cb.addEventListener('change',()=>{if(cb.checked)reviewed.set(r.client_id,r.report_sha256);else reviewed.delete(r.client_id);update();});
   line.append(field('Reviewed',cb),el('span',`${r.name||'Workspace'} · rev ${r.revision} · SHA ${r.report_sha256.slice(0,12)}`));
   list.append(line);
  }
  if(!eligible.length)list.append(el('p','No QA-cleared, unheld revisions available for batch approval.','muted'));
  const submit=release=>confirmBtn(
   release?'Approve & Publish Batch':'Approve selected (no publication)',
   ()=>{
    const selectedItems=eligible.filter(r=>reviewed.get(r.client_id)===r.report_sha256);
    if(!selectedItems.length||selectedItems.length>25)throw Error('Select between 1 and 25 reviewed revisions.');
    return release
     ?`Confirm: Approve & publish ${selectedItems.length} exact Blueprint(s) to real customers?`
     :`Confirm: Approve ${selectedItems.length} exact Blueprint(s) without publishing?`;
   },
   async()=>{
    const selectedItems=eligible.filter(r=>reviewed.get(r.client_id)===r.report_sha256);
    if(!selectedItems.length||selectedItems.length>25)throw Error('Select between 1 and 25 reviewed revisions.');
    if(working)return;working=true;showErr(batchErr,'');status.textContent='Submitting atomic approval batch…';
    try{
     const result=await api('/batch',{release,items:selectedItems.map(r=>({client_id:r.client_id,revision:r.revision,report_sha256:r.report_sha256,reviewed:true}))});
     for(const r of selectedItems)reviewed.delete(r.client_id);
     status.textContent=`Batch accepted: ${result.batch.count} exact revisions.`;
     await recordReviewTime();await refresh(selected);
    }catch(e){status.textContent='Batch rejected: '+e.message;showErr(batchErr,'Batch rejected: '+e.message);}finally{working=false;}
   },
   release?'btn-primary':'btn-quiet',
   'Yes, Confirm',
   batchErr
  );
  const actions=el('div',null,'cockpit-inline');
  actions.append(submit(false).el,submit(true).el);
  box.append(list,count,actions,batchErr);update();
  batchPane.replaceChildren(box);
 }

 function renderPolicyDrawer(){
  const box=el('details');box.dataset.helpTarget='policy';
  box.append(el('summary',policy?`Owner policy · v${policy.version}${policy.global_pause?' (PAUSED)':''}`:'Owner policy'));
  if(!policy){policyPane.replaceChildren(box);return;}
  const margin=input((policy.margin_bps/100).toFixed(2),'number');margin.step='0.01';margin.min='0';margin.max='99.99';
  const mode=select([['MANUAL_ALL','Mandatory human approval for every Blueprint']],'MANUAL_ALL');mode.disabled=true;
  const pause=input('','checkbox');pause.checked=policy.global_pause;
  const reason=textArea('',2);reason.placeholder='Reason for policy change (12+ characters)';
  const policyErr=makeErr();
  const applyCtrl=confirmBtn(
   'Save policy version',
   ()=>{
    const bps=Math.round(Number(margin.value)*100);
    if(!Number.isFinite(Number(margin.value))||bps<0||bps>9999||Math.abs(bps/100-Number(margin.value))>0.0001)throw Error('Enter margin 0–99.99%, two decimal places.');
    if(reason.value.trim().length<12)throw Error('Policy change needs a 12+ character reason.');
    const lower=bps<policy.margin_bps;
    return `Confirm: Create new policy version? ${lower?'You are LOWERING minimum margin. ':''}Unaccepted candidates will require re-approval.`;
   },
   ()=>{
    const bps=Math.round(Number(margin.value)*100);
    const lower=bps<policy.margin_bps;
    return act('/policy',{expected_version:Number(policy.version),margin_bps:bps,editorial_mode:mode.value,global_pause:pause.checked,reason:reason.value,confirm_lowering:lower},policyErr);
   },
   'btn-quiet',
   'Yes, Confirm',
   policyErr
  );
  box.append(el('p',`Policy v${policy.version} · updated ${policy.created_at}`,'muted'),field('Minimum contribution margin (%)',margin),field('Founder editorial mode',mode),field('Global publication pause',pause),field('Change reason',reason),applyCtrl.el,policyErr);
  policyPane.replaceChildren(box);
 }

 // A link from an alert email opens that client (/founder?client=<workspace id>); anything else opens the queue as before.
 const linked=(()=>{try{const v=new URLSearchParams(location.search).get('client');return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v||'')?v.toLowerCase():undefined;}catch{return undefined;}})();
 try{await refresh(linked);}catch(e){status.textContent='Review Cockpit unavailable: '+e.message;}
}

export async function renderTeamAccess(root,token,isCurrent){
 const api=(p,b)=>funnelRequest(token,'admin/blueprints/team'+p,b);
 root.replaceChildren();
 root.append(
  el('h2','Team & Access'),
  el('p','Invite or manage Founders and Blueprint Reviewers. All changes require MFA and are logged. You cannot revoke your own access.','muted')
 );
 const status=el('p','Loading team members…','cockpit-status');
 status.dataset.bpStatus='true';status.setAttribute('role','status');
 const teamErr=makeErr();
 const tableWrap=el('div',null,'cockpit-team-wrap');
 const formWrap=el('div',null,'cockpit-card cockpit-team-form');
 root.append(status,teamErr,tableWrap,formWrap);

 async function loadTeam(){
  status.textContent='Loading team members…';
  const res=await api('');
  if(!isCurrent())return;
  const rows=Array.isArray(res?.team)?res.team:[];
  tableWrap.replaceChildren();
  if(!rows.length){
   tableWrap.append(el('p','No team members found.','muted'));
  }else{
   const tbl=el('table',null,'cockpit-team-table');
   const thead=el('thead');
   const htr=el('tr');
   for(const h of ['Email','Role','MFA','Added','Action'])htr.append(el('th',h));
   thead.append(htr);
   const tbody=el('tbody');
   for(const m of rows){
    const tr=el('tr');
    const roleLabel=m.is_blueprint_owner?'Founder + Blueprint Reviewer':'Founder (read/manage only)';
    tr.append(
     el('td',m.email||m.user_id),
     el('td',roleLabel),
     el('td',m.verified_mfa?'Verified':'Not enrolled'),
     el('td',fmtCT(m.created_at))
    );
    const actTd=el('td');
    if(m.is_self){
     actTd.append(el('span','You (protected)','cockpit-pill pill-info'));
    }else{
     const revokeCtrl=createInlineConfirmControl({
      label:'Revoke',
      cls:'btn-danger-outline',
      errNode:teamErr,
      getConfirmText:()=>`Confirm: Revoke founder access for ${m.email||m.user_id}?`,
      onConfirm:async()=>{
       showErr(teamErr,'');
       status.textContent=`Revoking access for ${m.email||m.user_id}…`;
       await api('/revoke',{user_id:m.user_id,reason:'Revoked by Blueprint owner via Founder Team & Access panel.'});
       status.textContent=`Revoked access for ${m.email||m.user_id}.`;
       await loadTeam();
      },
      onError:e=>{status.textContent=e?.message||String(e);}
     });
     actTd.append(revokeCtrl.el);
    }
    tr.append(actTd);
    tbody.append(tr);
   }
   tbl.append(thead,tbody);
   tableWrap.append(tbl);
  }
  status.textContent=`${rows.length} team member(s) with founder access.`;
 }

 formWrap.append(el('h3','Invite & Grant by Email'));
 const emailIn=input('','email');emailIn.placeholder='teammate@wekeepyouspry.com';emailIn.required=true;
 const roleSel=select([
  ['reviewer','Founder + Blueprint Reviewer'],
  ['founder_only','Founder (read/manage only)']
 ],'reviewer');
 const reasonIn=input('Granted via Founder Team & Access settings.');
 reasonIn.placeholder='Audit reason (8–500 characters)';
 const grantErr=makeErr();
 const grantBtn=button('Invite & Grant Access',async()=>{
  const email=emailIn.value.trim().toLowerCase();
  if(!email||!email.includes('@'))throw Error('Enter a valid email address.');
  const rsn=reasonIn.value.trim();
  if(rsn.length<8)throw Error('Provide an audit reason of at least 8 characters.');
  status.textContent=`Granting access to ${email}…`;
  const res=await api('/grant',{email,blueprint_owner:roleSel.value==='reviewer',reason:rsn});
  if(!isCurrent())return;
  emailIn.value='';
  status.textContent=res?.invited
   ?`Invited ${email} and granted ${roleSel.value==='reviewer'?'Founder + Blueprint Reviewer':'Founder (read/manage only)'} access.`
   :`Granted ${roleSel.value==='reviewer'?'Founder + Blueprint Reviewer':'Founder (read/manage only)'} access to ${email}.`;
  await loadTeam();
 },'btn-primary',{busyLabel:'Working…',errNode:grantErr});
 formWrap.append(
  field('Email',emailIn),
  field('Role',roleSel),
  field('Audit reason',reasonIn),
  grantBtn,
  grantErr
 );

 try{await loadTeam();}catch(e){if(isCurrent()){status.textContent='Team & Access unavailable: '+e.message;showErr(teamErr,e.message);}}
}
