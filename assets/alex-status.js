// Is Alex's typed AI answer on? Asked of the server once per page. Unknown (no answer, error,
// anything but enabled:true) is OFF: a buyer is never offered a question the server will refuse.
let asked;
export function alexAiOn(load=fetch){
 asked??=Promise.resolve().then(()=>load('/api/concierge?status',{cache:'no-store',signal:AbortSignal.timeout(5000)})).then(r=>r.ok?r.json():null).then(x=>x?.ok===true&&x.enabled===true).catch(()=>false);
 return asked;
}
// With AI off the form still gives the built-in guidance; it just never says "AI" or shows the AI consent.
export function setAiMode(form,on){
 const button=form.querySelector('[data-alex-ai-send]');if(!button)return;
 button.dataset.aiLabel??=button.textContent;
 const notice=form.querySelector('.alex-note');
 button.textContent=on?button.dataset.aiLabel:'Get guidance';
 if(notice){notice.hidden=!on;}
 if(on&&notice?.id)button.setAttribute('aria-describedby',notice.id);else button.removeAttribute('aria-describedby');
}
