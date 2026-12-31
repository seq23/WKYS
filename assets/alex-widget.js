import {showAlexInsight,showAlexGrid} from './alex-insight-ui.js';
import {linkAlexPaths} from './alex-links.js';
import {sharedSalesPolicy,salesLinks,opening,advisorOfferLink,allowsAdvice,syncOfferVisibility,createAdvisorConversation,alexFailText} from './concierge-sales.js';
const root=document.querySelector('[data-alex-widget]');
if(root&&/^(?:\/privacy|\/portal|\/thanks|\/404)(?:\.html)?\/?$/.test(location.pathname))root.remove();
else if(root){
 const toggle=root.querySelector('[data-alex-toggle]'), panel=root.querySelector('[data-alex-panel]'), close=root.querySelector('[data-alex-close]'), form=root.querySelector('form'), input=form.querySelector('textarea'), log=root.querySelector('[data-alex-log]'), buttons=[...form.querySelectorAll('button[type=submit]')], reset=root.querySelector('[data-alex-reset]');
 fetch('/api/scheduling',{cache:'no-store'}).then(x=>x.ok?x.json():null).then(x=>{if(!x?.presales_url)return;const u=new URL(x.presales_url);if(u.origin!=='https://cal.com')return;const link=document.createElement('a');link.href=u.href;link.textContent='Prefer a conversation? Schedule an optional call';link.rel='noopener noreferrer';panel.append(link);}).catch(()=>{});
 {let t;addEventListener('scroll',()=>{root.classList.add('alex-quiet');clearTimeout(t);t=setTimeout(()=>root.classList.remove('alex-quiet'),900);},{passive:true});}
 const policy=sharedSalesPolicy, session=createAdvisorConversation(policy);let busy=false;
 const insightPanel=document.createElement('section');insightPanel.className='alex-insight';insightPanel.setAttribute('aria-label','Which option fits you');insightPanel.hidden=true;log.after(insightPanel);
 function offerUnder(item,offer){if(!offer)return;const a=document.createElement('a');a.href=advisorOfferLink(offer);a.dataset.alexOffer=offer;a.textContent=salesLinks[offer].label;item.append(a);log.scrollTop=log.scrollHeight;}
 function fit(r,p){log.scrollTop=log.scrollHeight;if(!r.insight)return;latestInsight=r.insight;insightPanel.hidden=false;showAlexInsight(insightPanel,r.insight,policy.preferences(),'widget');offerUnder(p.parentElement,r.offer);}
 function message(role,text){const item=document.createElement('div');item.className='alex-message alex-'+role;const p=document.createElement('p');p.textContent=text;item.append(p);log.append(item);while(log.children.length>25)log.firstElementChild.remove();log.scrollTop=log.scrollHeight;return p;}
 function show(open){panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));(open?input:toggle).focus();}
 function clear(){session.reset();log.replaceChildren();latestInsight=null;insightPanel.hidden=true;insightPanel.replaceChildren();message('advisor',opening(location.pathname));}
 for(const a of root.querySelectorAll('nav a')){const offer=Object.keys(salesLinks).find(k=>salesLinks[k].href===a.getAttribute('href'));if(offer){a.href=advisorOfferLink(offer);a.dataset.alexOffer=offer;}}
 policy.subscribe(prefs=>{syncOfferVisibility(root,prefs);if(!insightPanel.hidden)showAlexInsight(insightPanel,latestInsight,prefs,'widget');});let latestInsight=null;
 clear();syncOfferVisibility(root,policy.preferences());toggle.addEventListener('click',()=>show(panel.hidden));close.addEventListener('click',()=>show(false));panel.addEventListener('keydown',e=>{if(e.key==='Escape')show(false);});reset.addEventListener('click',clear);
 form.addEventListener('submit',async e=>{
  e.preventDefault();const q=input.value.trim();if(busy||!q||q.length>500)return;
  const turn=session.start(q);if(!turn)return;
  input.value='';if(turn.blocked){message('advisor',turn.text);return;}
  message('visitor',q);const p=message('advisor','Alex is thinking…');
  busy=true;buttons.forEach(b=>b.disabled=true);
  try{const r=await turn.remote(true);if(r.ok){p.textContent=r.answer;linkAlexPaths(p);}else if(r.error!=='stale'){p.textContent=alexFailText(r);p.parentElement.classList.add('alex-error');}else p.parentElement.remove();fit(r,p);if(r.ok&&r.grid){showAlexGrid(p.parentElement,r.grid,p);log.scrollTop=p.parentElement.offsetTop-log.offsetTop-6;}}finally{busy=false;buttons.forEach(b=>b.disabled=false);}
 });
}
