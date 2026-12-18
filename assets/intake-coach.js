const el=(t,v,cls)=>{
 const n=document.createElement(t);
 if(v!==undefined&&v!==null)n.textContent=v;
 if(cls)n.className=cls;
 return n;
};

export function createIntakeCoach({
 token,
 clientId,
 funnelRequest,
 getScopeContext,
 getQuestionList,
 getAnswer,
 getUnansweredKeys,
 getAnswerContext=()=>'',
 onInsertDraft,
 onToggleCollapse,
 isCurrent
}){
 let mode='interview';
 let collapsed=typeof window!=='undefined'&&window.innerWidth<=960;
 let busy=false;
 let focusedQuestion=null; // {key, label}
 const threads={interview:[],question:[]};

 const root=el('aside',null,'alex-coach');
 root.setAttribute('aria-label','Alex — Intake Coach');

 // Header
 const head=el('div',null,'alex-coach-head');
 const idWrap=el('div',null,'alex-coach-id');
 const avatar=el('img',null,'alex-coach-avatar');
 avatar.src='assets/alex-morgan.webp';
 avatar.alt='Alex — Intake Coach';
 avatar.width=40;
 avatar.height=40;
 const titles=el('div',null,'alex-coach-titles');
 titles.append(
  el('strong','Alex — Intake Coach','alex-coach-name'),
  el('span','Private AI helper for your Blueprint intake','alex-coach-sub')
 );
 idWrap.append(avatar,titles);

 const collapseBtn=el('button','Hide Alex','quiet alex-coach-toggle');
 collapseBtn.type='button';
 collapseBtn.setAttribute('aria-expanded','true');
 head.append(idWrap,collapseBtn);

 const body=el('div',null,'alex-coach-body');

 // Privacy reminder inside Alex
 const privacyNote=el(
  'p',
  "Private session. Use aliases (e.g., 'Client A', 'Venture 1') and rough estimates — never real customer names, personal data, passwords, or API keys.",
  'alex-coach-privacy'
 );

 // Mode tabs
 const modeBar=el('div',null,'alex-coach-modes');
 modeBar.setAttribute('role','tablist');
 const interviewTab=el('button','Interview me','alex-mode-btn');
 interviewTab.type='button';
 interviewTab.setAttribute('role','tab');
 const questionTab=el('button','Help on this question','alex-mode-btn');
 questionTab.type='button';
 questionTab.setAttribute('role','tab');
 modeBar.append(interviewTab,questionTab);

 // Question picker (visible in 'question' mode)
 const qBar=el('div',null,'alex-coach-qbar');
 const qLabel=el('label','Focused question','alex-coach-qlabel');
 const qSelect=el('select',null,'alex-coach-qselect');
 qLabel.append(qSelect);
 qBar.append(qLabel);

 // Messages thread
 const thread=el('div',null,'alex-coach-thread');
 thread.setAttribute('aria-live','polite');

 // Follow-up / starter chips
 const chips=el('div',null,'alex-coach-chips');

 // Status line
 const statusLine=el('p','','alex-coach-status');
 statusLine.setAttribute('role','status');

 // Input form
 const inputForm=el('form',null,'alex-coach-form');
 const input=el('textarea',null,'alex-coach-input');
 input.rows=2;
 input.maxLength=2800;
 input.placeholder='Tell Alex about your business, or answer Alex’s question…';
 input.setAttribute('aria-label','Message Alex — Intake Coach');
 const formActions=el('div',null,'alex-coach-form-actions');
 const sendBtn=el('button','Send','alex-send-btn');
 sendBtn.type='submit';
 const clearBtn=el('button','New chat','quiet alex-clear-btn');
 clearBtn.type='button';
 formActions.append(sendBtn,clearBtn);
 inputForm.append(input,formActions);

 body.append(privacyNote,modeBar,qBar,thread,chips,statusLine,inputForm);
 root.append(head,body);

 function questionLabelByKey(key){
  const list=getQuestionList();
  const found=list.find(([k])=>k===key);
  return found?found[1]:key;
 }

 function syncQuestionSelect(){
  const list=getQuestionList();
  const currentKey=focusedQuestion?.key||'';
  qSelect.replaceChildren();
  const empty=el('option','Choose a question to get help on…');
  empty.value='';
  qSelect.append(empty);
  for(const [k,label] of list){
   const opt=el('option',label.length>78?label.slice(0,75)+'…':label);
   opt.value=k;
   qSelect.append(opt);
  }
  if(currentKey&&list.some(([k])=>k===currentKey)){
   qSelect.value=currentKey;
  }else if(list.length&&mode==='question'){
   focusedQuestion={key:list[0][0],label:list[0][1]};
   qSelect.value=list[0][0];
  }
 }

 function setCollapsed(next){
  collapsed=!!next;
  body.hidden=collapsed;
  root.classList.toggle('is-collapsed',collapsed);
  collapseBtn.textContent=collapsed?'Open Alex':'Hide Alex';
  collapseBtn.setAttribute('aria-expanded',String(!collapsed));
  if(onToggleCollapse)onToggleCollapse(collapsed);
 }

 function setMode(nextMode){
  mode=nextMode==='question'?'question':'interview';
  interviewTab.setAttribute('aria-selected',String(mode==='interview'));
  interviewTab.classList.toggle('is-active',mode==='interview');
  questionTab.setAttribute('aria-selected',String(mode==='question'));
  questionTab.classList.toggle('is-active',mode==='question');
  qBar.hidden=mode!=='question';
  if(mode==='question')syncQuestionSelect();
  renderThread();
 }

 function renderWelcome(){
  const box=el('div',null,'alex-msg alex-msg-assistant');
  if(mode==='interview'){
   box.append(el(
    'p',
    "Hi — I'm Alex, your private Intake Coach. Rather than staring at blank boxes, tell me in plain English what you do and what's eating up your week. I'll ask quick follow-ups and draft specific answers you can review and insert."
   ));
  }else{
   const qText=focusedQuestion?.label||'Pick any question above (or click "Ask Alex to help with this question" on any box).';
   box.append(
    el('p',"I'm focused on this question:"),
    el('p',qText,'alex-msg-quote'),
    el('p',"Tell me a rough version in your own words — or click the starter button below for an example and 1–2 quick questions.")
   );
  }
  return box;
 }

 function renderChips(){
  chips.replaceChildren();
  const list=threads[mode];
  const lastAssistant=[...list].reverse().find(m=>m.role==='assistant');
  const suggestions=lastAssistant?.follow_up_questions?.length
   ?lastAssistant.follow_up_questions
   :mode==='interview'
    ?['Interview me step by step from the beginning','Help me list my top recurring workflows']
    :['Give me an example and 2 quick questions to answer this','Help me tighten and expand my current draft'];

  for(const text of suggestions){
   const btn=el('button',text,'alex-chip');
   btn.type='button';
   btn.disabled=busy;
   btn.addEventListener('click',()=>sendMessage(text));
   chips.append(btn);
  }
 }

 function renderThread(){
  thread.replaceChildren();
  const list=threads[mode];
  if(!list.length){
   thread.append(renderWelcome());
  }else{
   for(const msg of list){
    const bubble=el('div',null,'alex-msg '+(msg.role==='user'?'alex-msg-user':'alex-msg-assistant'));
    bubble.append(el('p',msg.content));
    if(msg.role==='assistant'&&msg.suggested_draft){
     const card=el('div',null,'alex-draft-card');
     const targetKey=msg.target_question_key||focusedQuestion?.key||null;
     const targetLabel=targetKey?questionLabelByKey(targetKey):'Current question';
     card.append(
      el('div','Suggested draft'+(targetKey?' · '+targetLabel.slice(0,68)+(targetLabel.length>68?'…':''):''),'alex-draft-head'),
      el('p',msg.suggested_draft,'alex-draft-text')
     );
     const actions=el('div',null,'alex-draft-actions');
     const insertBtn=el('button','Insert into answer','alex-insert-btn');
     insertBtn.type='button';
     const undoBtn=el('button','Undo','quiet alex-undo-btn');
     undoBtn.type='button';
     undoBtn.hidden=true;
     const note=el('span','Review and edit before saving.','alex-draft-note');
     const choiceBar=el('div',null,'alex-draft-choice');
     choiceBar.hidden=true;
     const choiceLabel=el('span','This answer already has text:','alex-draft-choice-label');
     const appendBtn=el('button','Append','alex-insert-btn');
     appendBtn.type='button';
     const replaceBtn=el('button','Replace','quiet alex-replace-btn');
     replaceBtn.type='button';
     const cancelBtn=el('button','Cancel','quiet alex-cancel-btn');
     cancelBtn.type='button';
     choiceBar.append(choiceLabel,appendBtn,replaceBtn,cancelBtn);

     let lastUndo=null;
     function applyInsert(keyToUse,nextValue,prevValue,statusMsg){
      lastUndo={key:keyToUse,prev:prevValue};
      onInsertDraft(keyToUse,nextValue);
      choiceBar.hidden=true;
      undoBtn.hidden=false;
      insertBtn.textContent='Inserted ✓';
      statusLine.textContent=statusMsg;
      setTimeout(()=>{if(isCurrent())insertBtn.textContent='Insert into answer';},2200);
     }

     insertBtn.addEventListener('click',()=>{
      const keyToUse=targetKey||focusedQuestion?.key||qSelect.value;
      if(!keyToUse){
       statusLine.textContent='Choose which question to insert this draft into first.';
       return;
      }
      const existing=getAnswer(keyToUse)||'';
      if(existing.trim()){
       choiceBar.hidden=false;
       statusLine.textContent='Choose Append to keep your existing text or Replace to overwrite it.';
       return;
      }
      applyInsert(keyToUse,msg.suggested_draft,existing,'Draft inserted — review and edit it in the form before saving.');
     });
     appendBtn.addEventListener('click',()=>{
      const keyToUse=targetKey||focusedQuestion?.key||qSelect.value;
      if(!keyToUse)return;
      const existing=getAnswer(keyToUse)||'';
      const combined=existing.trimEnd()+'\n\n'+msg.suggested_draft;
      applyInsert(keyToUse,combined,existing,'Draft appended to your answer — click Undo if you want to revert.');
     });
     replaceBtn.addEventListener('click',()=>{
      const keyToUse=targetKey||focusedQuestion?.key||qSelect.value;
      if(!keyToUse)return;
      const existing=getAnswer(keyToUse)||'';
      applyInsert(keyToUse,msg.suggested_draft,existing,'Answer replaced — click Undo to restore your previous text.');
     });
     cancelBtn.addEventListener('click',()=>{
      choiceBar.hidden=true;
      statusLine.textContent='';
     });
     undoBtn.addEventListener('click',()=>{
      if(!lastUndo)return;
      onInsertDraft(lastUndo.key,lastUndo.prev,{undo:true});
      lastUndo=null;
      undoBtn.hidden=true;
      statusLine.textContent='Previous answer restored.';
     });
     actions.append(insertBtn,undoBtn,note);
     card.append(actions,choiceBar);
     bubble.append(card);
    }
    thread.append(bubble);
   }
  }
  renderChips();
  thread.scrollTop=thread.scrollHeight;
 }

 async function sendMessage(textOverride){
  if(busy)return;
  const text=(textOverride!==undefined?textOverride:input.value).trim();
  if(!text)return;
  if(mode==='question'&&!focusedQuestion?.key){
   syncQuestionSelect();
  }
  const activeKey=mode==='question'?(focusedQuestion?.key||null):null;
  const list=threads[mode];
  list.push({role:'user',content:text});
  if(textOverride===undefined)input.value='';
  busy=true;
  sendBtn.disabled=true;
  input.disabled=true;
  statusLine.textContent='Alex is thinking…';
  renderThread();

  // Keep last 10 turns for API payload
  const payloadMessages=list.slice(-10).map(m=>({role:m.role,content:m.content}));

  try{
   const res=await funnelRequest(token,'assessment/coach',{
    client_id:clientId,
    mode,
    question_key:activeKey,
    current_answer:activeKey?(getAnswer(activeKey)||''):'',
    scope_context:getScopeContext(),
    unanswered_keys:getUnansweredKeys(),
    answer_context:String(getAnswerContext()||'').slice(0,1500),
    messages:payloadMessages
   });
   if(!isCurrent())return;
   list.push({
    role:'assistant',
    content:res.reply,
    suggested_draft:res.suggested_draft||'',
    target_question_key:res.target_question_key||activeKey,
    follow_up_questions:Array.isArray(res.follow_up_questions)?res.follow_up_questions:[]
   });
   statusLine.textContent='';
  }catch(e){
   if(!isCurrent())return;
   // Remove the failed user message or keep it? Keep it in UI, show clear error.
   statusLine.textContent=e.message||'Alex Intake Coach is temporarily unavailable. You can continue filling out your answers directly.';
  }finally{
   if(!isCurrent())return;
   busy=false;
   sendBtn.disabled=false;
   input.disabled=false;
   renderThread();
   if(!collapsed)input.focus();
  }
 }

 collapseBtn.addEventListener('click',()=>setCollapsed(!collapsed));
 interviewTab.addEventListener('click',()=>setMode('interview'));
 questionTab.addEventListener('click',()=>setMode('question'));
 qSelect.addEventListener('change',()=>{
  const key=qSelect.value;
  if(!key){focusedQuestion=null;renderThread();return;}
  focusedQuestion={key,label:questionLabelByKey(key)};
  threads.question=[];
  renderThread();
 });
 clearBtn.addEventListener('click',()=>{
  threads[mode]=[];
  statusLine.textContent='';
  renderThread();
 });
 inputForm.addEventListener('submit',e=>{
  e.preventDefault();
  sendMessage();
 });
 input.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.shiftKey){
   e.preventDefault();
   sendMessage();
  }
 });

 // Initial state
 setMode('interview');
 setCollapsed(collapsed);

 return {
  element:root,
  refreshQuestions:syncQuestionSelect,
  open:()=>setCollapsed(false),
  toggle:()=>setCollapsed(!collapsed),
  isCollapsed:()=>collapsed,
  focusQuestion(key,label,{autoAsk=true,suggest=false}={}){
   setCollapsed(false);
   focusedQuestion={key,label:label||questionLabelByKey(key)};
   threads.question=[];
   setMode('question');
   syncQuestionSelect();
   qSelect.value=key;
   root.scrollIntoView({behavior:'smooth',block:'nearest'});
   if(autoAsk){
    const existing=(getAnswer(key)||'').trim();
    const prompt=suggest
     ?'I’m not sure about this one. From my industry and what I’ve told you so far, suggest the answer you think fits my business, and tell me why in one line.'
     :existing
     ?'Here is my rough draft so far — can you ask 1–2 quick clarifying questions or suggest a clearer, more specific version?'
     :'Can you give me a brief example for this question and ask 1–2 quick clarifying questions so we can draft my answer?';
    sendMessage(prompt);
   }
  }
 };
}
