// Founder review queue for "Suggest a workflow" (/directory). Visitor words are only ever set as textContent, so a
// tag or a link in a suggestion is shown as characters, never run or made clickable.
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
export const UNREAD='Suggestions could not be read. This does not mean there are none.';

export async function renderSuggestions(root,api,isCurrent){
  if(!root)return;
  const status=el('p'),list=el('div'),again=el('button','Refresh suggestions');
  status.setAttribute('role','status');again.type='button';
  root.replaceChildren(el('h2','Workflow suggestions'),el('p','From the free directory. Nothing here is published.'),status,list,again);
  const load=async()=>{
    again.disabled=true;status.textContent='Loading…';
    try{
      const d=await api('admin/directory-suggestions');if(!isCurrent())return;
      if(!Array.isArray(d.suggestions))throw Error('no list');
      list.replaceChildren(...d.suggestions.map(row));
      const n=d.suggestions.length;
      status.textContent=n===0?'No suggestions yet.':n>=200?'Showing the newest 200.':n===1?'1 suggestion.':n+' suggestions.';
    }catch{if(isCurrent()){list.replaceChildren();status.textContent=UNREAD;}}
    finally{again.disabled=false;}
  };
  const act=async(id,action)=>{
    try{await api('admin/directory-suggestions',{id,action});if(isCurrent())await load();}
    catch{if(isCurrent())status.textContent='Not changed. Refresh and try again.';}
  };
  function row(s){
    const item=el('article');item.className='panel';
    const words=el('p',(s.is_test?'TEST: ':'')+s.suggestion);words.style.whiteSpace='pre-wrap';words.style.overflowWrap='anywhere';
    const meta=el('p',[String(s.created_at||'').slice(0,10),s.email||'no email',s.status==='done'?'done':'new'].join(' · '));meta.style.overflowWrap='anywhere';
    const done=el('button','Mark done'),remove=el('button','Delete');done.type=remove.type='button';
    done.addEventListener('click',()=>act(s.id,'done'));
    remove.addEventListener('click',()=>{if(confirm('Delete this suggestion and its email address?'))act(s.id,'delete');});
    item.append(words,meta,...(s.status==='done'?[remove]:[done,remove]));
    return item;
  }
  again.addEventListener('click',load);
  await load();
}
