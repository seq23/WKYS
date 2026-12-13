// The "about your trade" block on the intake page (frozen v7 design V20, PD50, PD79; server: server/trade-route.mjs).
// It sits right after "Your industry in your own words" (or the ventures list), before the workflow cards.
//  - Every word on it comes from the server's view (POST assessment/trade {view:true}): the questions, the titles and
//    the pinned lines live in server/trade-step.mjs and server/line-sets.mjs, never copied here.
//  - No model call happens until the buyer taps the trade button; the view itself calls no model.
//  - Answers are saved by id only ({blocks:{<key>:{fixed, set_id, answers}}, note}); the page never sends question text,
//    and the server checks every id against the sets it stored (a 400 for anything else).
//  - Model-written labels, options, starters and KPI names are drawn as plain text (textContent), never as HTML.
//  - Questions arrive collapsed behind "Show {n} questions" (no layout shift) and one polite live line says they are
//    ready; focus never moves on its own.
// Without the trade table (the migration not yet applied) the view says writer:false: fixed questions only, no button.

const NOT_SURE='not_sure',OTHER='other';
const VIEW_KEYS=['c1','c1b','c1b_sub','p4_count'];
/** What decides the blocks and their questions; a change refetches the view (typing in "your own words" does not). */
export function viewSignature(v={}){
 const mv=Array.isArray(v.mv1)?v.mv1.map(r=>[r?.industry||'',r?.nick||'']):[];
 const c10=Array.isArray(v.c10)&&v.c10.some(r=>r&&typeof r.tool==='string'&&r.tool.trim());
 return JSON.stringify([VIEW_KEYS.map(k=>v[k]??''),mv,c10]);
}
/** The part of the intake the view reads (the server re-checks it and stores none of it). */
export function viewBody(v={}){
 const out={};for(const k of [...VIEW_KEYS,'c1b_line'])if(typeof v[k]==='string')out[k]=v[k];
 if(Array.isArray(v.mv1))out.mv1=v.mv1.map(r=>({industry:r?.industry,nick:r?.nick,does:r?.does}));
 if(Array.isArray(v.c10))out.c10=v.c10.map(r=>({tool:typeof r?.tool==='string'&&r.tool.trim()?'x':''}));
 return out;
}
const fill=(s,map)=>Object.entries(map).reduce((a,[k,x])=>a.replace('{'+k+'}',String(x)),s||'');
const isEmpty=o=>!o||Object.keys(o).length===0;

/**
 * ctx: {el, fk, domId, roving, getV, changed(structural), tradeRequest(body) → Promise, saveFirst() → Promise<bool>,
 * isCurrent(), addStarter(name), live (a persistent polite status element), badge (a head button)}.
 */
export function createTradeBlock(ctx){
 const {el,fk,domId,roving}=ctx;
 let view=null,sig=null,timer=null,loading=false;
 const busy={},sets={},open={},msgs={},retried={};
 const v=()=>ctx.getV();
 const tradeOf=()=>{const x=v();if(!x.trade||typeof x.trade!=='object')x.trade={blocks:{}};if(!x.trade.blocks||typeof x.trade.blocks!=='object')x.trade.blocks={};return x.trade;};
 const blockAns=key=>{const t=tradeOf();if(!t.blocks[key])t.blocks[key]={};return t.blocks[key];};
 const tidy=()=>{const x=v();if(!x.trade)return;for(const [k,b] of Object.entries(x.trade.blocks||{})){if(b.fixed&&isEmpty(b.fixed))delete b.fixed;if(b.answers&&isEmpty(b.answers)){delete b.answers;delete b.set_id;}if(isEmpty(b))delete x.trade.blocks[k];}
  if(isEmpty(x.trade.blocks)&&!x.trade.note)delete x.trade;else if(isEmpty(x.trade.blocks))delete x.trade.blocks;};
 const setAndSave=(fn,structural)=>{fn();tidy();ctx.changed(structural);};

 // ---- the view (no model call) ----
 async function fetchView(){
  const x=v();if(!x.c1||x.c1==='individual'){view=null;return;}
  loading=true;
  try{
   const got=await ctx.tradeRequest({view:true,v:viewBody(x)});
   if(!ctx.isCurrent())return;
   view=got&&Array.isArray(got.blocks)?got:null;
   if(view){
    for(const b of view.blocks)if(b.set&&!sets[b.key])sets[b.key]=b.set;
    // A block this intake no longer has is dropped here as on the server, so a switch never leaves a stuck save.
    const keys=new Set(view.blocks.map(b=>b.key)),t=x.trade;
    if(t&&t.blocks)for(const k of Object.keys(t.blocks))if(!keys.has(k)){delete t.blocks[k];}
    tidy();
   }
  }catch{if(ctx.isCurrent()){view=null;sig=null;}} // unknown, never a guess: no block now; the next redraw asks again
  finally{loading=false;}
  if(ctx.isCurrent())ctx.changed(true);
 }
 function sync(){const s=viewSignature(v());if(s===sig)return;sig=s;clearTimeout(timer);timer=setTimeout(()=>{void fetchView();},400);}

 // ---- one question ----
 function qBox(key,q,{get,set,tag=false}){
  const box=el('div',null,'intake-q iv2-q iv2-trade-q');box.dataset.field=`trade.${key}.${q.id}`;
  const head=el('div',null,'intake-q-head'),labId=domId(`trlab-${key}-${q.id}`),lab=el('p');lab.id=labId;lab.append(el('span',q.label+' (optional)'));
  if(tag)lab.append(el('span',view.copy.tag,'iv2-trade-tag'));
  head.append(lab);box.append(head);
  if(q.why)box.append(el('p',q.why,'iv2-why'));
  const cur=get(q.id);
  if(q.format==='pick'||q.format==='multi'||q.format==='where'){
   const multi=q.format!=='pick',opts=q.format==='where'?q.states.map(s=>({id:s,label:s})):q.options;
   const g=el('div',null,'iv2-chips');g.setAttribute('role',multi?'group':'radiogroup');g.setAttribute('aria-labelledby',labId);
   for(const o of opts){
    const b=fk(el('button',null,'iv2-chip'),'opt:'+o.id);b.type='button';b.append(el('span',o.label));
    const on=multi?Array.isArray(cur)&&cur.includes(o.id):cur===o.id;
    if(multi)b.setAttribute('aria-pressed',String(on));else{b.setAttribute('role','radio');b.setAttribute('aria-checked',String(on));}
    b.addEventListener('click',()=>{let c=get(q.id);
     if(!multi)set(q.id,c===o.id?undefined:o.id);
     else{const s=new Set(Array.isArray(c)?c:[]);if(s.has(o.id))s.delete(o.id);else s.add(o.id);set(q.id,s.size?[...s]:undefined);}
     setAndSave(()=>{},true);});
    g.append(b);
   }
   if(!multi)roving(g);
   box.append(g);
   const lineKey=tag?q.id+'_other':q.id+'_line',wantsLine=tag?(multi?Array.isArray(cur)&&cur.includes(OTHER):cur===OTHER):!!q.line;
   if(wantsLine){const n=fk(el('input'),'line');n.type='text';n.maxLength=tag?120:q.line;n.setAttribute('aria-label',q.label+': in your words');n.value=get(lineKey)||'';
    n.addEventListener('input',()=>{set(lineKey,n.value===''?undefined:n.value);setAndSave(()=>{},false);});box.append(n);}
   return box;
  }
  const n=fk(el('input'),'in');n.type='text';n.setAttribute('aria-labelledby',labId);
  if(q.format==='number'){n.inputMode='numeric';n.pattern='[0-9]*';if(q.unit)n.setAttribute('aria-describedby',domId(`trunit-${key}-${q.id}`));}
  else n.maxLength=q.max||120;
  n.value=cur===undefined||cur===NOT_SURE?'':String(cur);n.disabled=cur===NOT_SURE;
  const err=el('p',null,'iv2-why iv2-group-msg');err.setAttribute('aria-live','polite');
  n.addEventListener('input',()=>{
   if(q.format==='number'){const s=n.value.replace(/[\s,]/g,'');if(s===''){set(q.id,undefined);err.textContent='';}else if(/^\d{1,7}$/.test(s)&&Number(s)<=1000000){set(q.id,Number(s));err.textContent='';}else{err.textContent='A whole number only.';return;}}
   else set(q.id,n.value===''?undefined:n.value);
   setAndSave(()=>{},false);});
  box.append(n);
  if(q.unit){const u=el('span',q.unit,'iv2-why');u.id=domId(`trunit-${key}-${q.id}`);box.append(u);}
  box.append(err);
  if(tag&&q.not_sure){const l=el('label',' Not sure','iv2-notsure'),c=fk(el('input'),'notsure');c.type='checkbox';c.checked=cur===NOT_SURE;
   c.addEventListener('change',()=>{set(q.id,c.checked?NOT_SURE:undefined);setAndSave(()=>{},true);});l.prepend(c);box.append(l);}
  return box;
 }

 // ---- the tap ----
 async function tap(key){
  if(busy[key]==='writing')return;
  busy[key]='writing';msgs[key]='';
  const b=view.blocks.find(x=>x.key===key),trade=(sets[key]?.noun)||(b?.line||'').trim()||'your trade';
  ctx.live.textContent=fill(view.copy.progress,{trade});ctx.changed(true);
  // The server reads the saved intake, so the industry just picked is saved first.
  const ok=await ctx.saveFirst();
  if(!ctx.isCurrent())return;
  if(!ok){busy[key]=null;msgs[key]=view.copy.failure;ctx.live.textContent='';ctx.changed(true);return;}
  try{
   const r=await ctx.tradeRequest({block:key,tap:true});
   if(!ctx.isCurrent())return;
   if(b&&Array.isArray(r.fixed))b.fixed=r.fixed;
   if(typeof r.rewrites_left==='number'&&b)b.rewrites_left=r.rewrites_left;
   if(r.fallback){busy[key]='failed';msgs[key]=r.message||view.copy.failure;ctx.live.textContent=msgs[key];
    // One more try after 60 s, no nag (PD50); it counts as one of the three sets.
    if(!retried[key]&&(r.rewrites_left||0)>0&&r.reason!=='store'&&r.reason!=='route'){retried[key]=true;setTimeout(()=>{if(ctx.isCurrent()&&busy[key]==='failed')void tap(key);},60000);}
   }else{
    busy[key]=null;
    sets[key]={set_id:r.set_id,questions:r.questions||[],starters:r.starters||[],kpis:r.kpis||[],noun:r.noun,unit_noun:r.unit_noun,noun_echo:r.noun_echo,switch_offer:r.switch_offer||null};
    const a=blockAns(key);if(a.set_id!==r.set_id){delete a.answers;a.set_id=r.set_id;}
    open[key]=false;
    const n=sets[key].questions.length;ctx.live.textContent=`${n} question${n===1?'':'s'} about your trade ${n===1?'is':'are'} ready`;
   }
  }catch(e){busy[key]=null;msgs[key]=e&&e.message?e.message:view.copy.failure;ctx.live.textContent='';}
  tidy();ctx.changed(true);
 }

 // ---- the block ----
 function drawBlock(b){
  const box=el('div',null,'iv2-trade');box.dataset.field='trade.'+b.key;box.dataset.trade=b.key;
  const h=el('h4',b.title);h.tabIndex=-1;h.id=domId('trh-'+b.key);box.append(h);
  box.setAttribute('role','group');box.setAttribute('aria-labelledby',h.id);
  box.append(el('p',view.copy.optional,'muted'));
  const set=sets[b.key],x=v();
  // Noun echo: the buyer's own words before the tap (PD39), the validated noun after; an inline copy of their words
  // re-arms the button.
  if(set&&set.noun_echo)box.append(el('p',set.noun_echo,'iv2-why'));
  const own=b.key==='main'?x.c1b_line:(Array.isArray(x.mv1)?x.mv1[Number(b.key.slice(3))]?.does:'');
  const wl=el('label',null,'iv2-trade-words');wl.append(el('span','Your industry in your own words'));
  const wi=fk(el('input'),'words');wi.type='text';wi.maxLength=120;wi.value=own||'';
  wi.addEventListener('input',()=>{const xx=v();if(b.key==='main'){if(wi.value)xx.c1b_line=wi.value;else delete xx.c1b_line;}else{const r=xx.mv1?.[Number(b.key.slice(3))];if(r)r.does=wi.value;}b.line=wi.value;if(busy[b.key]==='failed')busy[b.key]=null;ctx.changed(false);});
  wl.append(wi);box.append(wl);
  // The fixed questions, then the button with its consent line.
  const a=(v().trade?.blocks||{})[b.key]||{};
  for(const q of b.fixed)box.append(qBox(b.key,q,{get:id=>a.fixed?.[id],set:(id,val)=>{const t=blockAns(b.key);t.fixed=t.fixed||{};if(val===undefined)delete t.fixed[id];else t.fixed[id]=val;}}));
  if(view.writer){
   const left=typeof b.rewrites_left==='number'?b.rewrites_left:3;
   if(left>0){
    const go=fk(el('button',view.copy.button,'iv2-trade-go'),'go');go.type='button';if(busy[b.key]==='writing')go.setAttribute('aria-disabled','true'); // never disabled: focus stays on it
    go.setAttribute('aria-describedby',domId('trc-'+b.key));
    go.addEventListener('click',()=>{void tap(b.key);});
    const c=el('p',view.copy.consent,'iv2-why');c.id=domId('trc-'+b.key);
    box.append(go,c);
    if(set)box.append(el('p',left===1?view.copy.rewrite_left_one:fill(view.copy.rewrites_left,{n:left}),'iv2-why'));
   }
   if(busy[b.key]==='writing')box.append(el('p',fill(view.copy.progress,{trade:set?.noun||(own||'').trim()||'your trade'}),'iv2-why'));
   if(msgs[b.key])box.append(el('p',msgs[b.key],'iv2-why'));
  }
  if(set&&set.switch_offer){
   const s=el('div',null,'iv2-trade-switch');const label=set.switch_offer.label||set.switch_offer.pack;
   s.append(el('span',fill(view.copy.switch_offer,{pack:label})+' '));
   const yes=fk(el('button','Switch','quiet'),'switch');yes.type='button';
   yes.addEventListener('click',()=>{const xx=v();xx.c1b=set.switch_offer.pack;delete xx.c1b_sub;delete sets[b.key];ctx.changed(true);});
   s.append(yes);box.append(s);
  }
  if(set&&set.questions.length){
   const n=set.questions.length,listId=domId('trq-'+b.key);
   const show=fk(el('button',open[b.key]?'Hide these questions':fill(view.copy.show,{n}),'quiet iv2-trade-show'),'show');show.type='button';
   show.setAttribute('aria-expanded',String(!!open[b.key]));show.setAttribute('aria-controls',listId);
   show.addEventListener('click',()=>{open[b.key]=!open[b.key];ctx.changed(true);});
   const list=el('div',null,'iv2-trade-list');list.id=listId;list.hidden=!open[b.key];
   const ans=a.set_id===set.set_id?a.answers||{}:{};
   for(const q of set.questions)list.append(qBox(b.key,q,{tag:true,get:id=>ans[id],set:(id,val)=>{const t=blockAns(b.key);t.set_id=set.set_id;t.answers=t.answers||{};if(val===undefined)delete t.answers[id];else t.answers[id]=val;}}));
   box.append(show,list);
  }
  if(set&&set.kpis&&set.kpis.length){
   const k=el('div',null,'iv2-chips iv2-trade-kpis');k.setAttribute('role','group');k.setAttribute('aria-label','Numbers to watch daily, '+view.copy.tag);
   k.append(el('span','Numbers to watch daily ('+view.copy.tag+'): ','muted'));
   for(const name of set.kpis){const c=fk(el('button','+ '+name,'iv2-chip'),'kpi:'+name);c.type='button';
    const cur=typeof v().daily_view_line==='string'?v().daily_view_line:'';c.setAttribute('aria-pressed',String(cur.split(/;\s*/).includes(name)));
    c.addEventListener('click',()=>{const xx=v(),parts=(typeof xx.daily_view_line==='string'&&xx.daily_view_line?xx.daily_view_line.split(/;\s*/):[]).filter(Boolean);
     const i=parts.indexOf(name);if(i>=0)parts.splice(i,1);else parts.push(name);const next=parts.join('; ').slice(0,300);if(next)xx.daily_view_line=next;else delete xx.daily_view_line;ctx.changed(true);});
    k.append(c);}
   box.append(k);
  }
  return box;
 }

 return {
  sync,
  /** The blocks for the main business (after c1b_line) or for each Other venture (after mv1). */
  blocks(){sync();if(!view||!view.blocks.length)return [];return view.blocks.map(drawBlock);},
  /** Model-written starter workflows for the Quick add row, tagged (PD79). */
  starters(){if(!view)return [];return Object.values(sets).flatMap(s=>s.starters||[]).filter((s,i,a)=>a.indexOf(s)===i).map(name=>({name,tag:view.copy.tag}));},
  /** The closing note box (PD50), only when the intake has a trade block. */
  note(){
   if(!view||!view.blocks.length)return null;
   const box=el('div',null,'iv2-q');box.dataset.field='trade.note';
   const lab=el('label',null,'iv2-label');lab.append(el('span',view.copy.closing_note));
   const ta=fk(el('textarea'),'in');ta.rows=3;ta.maxLength=2000;ta.value=v().trade?.note||'';
   ta.addEventListener('input',()=>{const t=tradeOf();if(ta.value)t.note=ta.value;else delete t.note;tidy();ctx.changed(false);});
   lab.append(ta);box.append(lab);return box;
  },
  /** The review screen line when questions arrived and none is answered yet (PD50). */
  reviewReady(){if(!view)return null;const x=v();const waiting=view.blocks.find(b=>sets[b.key]?.questions?.length&&!(x.trade?.blocks?.[b.key]?.answers&&Object.keys(x.trade.blocks[b.key].answers).length));return waiting?{key:waiting.key,text:view.copy.review_ready}:null;},
  /** "Trade (n new)" for the head badge, or ''. */
  badge(){if(!view)return '';const n=view.blocks.reduce((a,b)=>a+(sets[b.key]&&!open[b.key]?sets[b.key].questions.length:0),0);return n?`Trade (${n} new)`:'';},
  open(key){open[key]=true;ctx.changed(true);},
  get loading(){return loading;},
  cleanup(){clearTimeout(timer);},
 };
}
