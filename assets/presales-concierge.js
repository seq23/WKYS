import {showAlexInsight,showAlexGrid} from './alex-insight-ui.js';
import {linkAlexPaths} from './alex-links.js';
import {sharedSalesPolicy,advisorOfferLink,salesLinks,allowsAdvice,createAdvisorConversation,neutralAdvice,syncOfferVisibility,alexDownText,alexFailText} from './concierge-sales.js';
export {presalesAnswer} from './concierge-sales.js';
if(typeof document!=='undefined'){
 const session=createAdvisorConversation();
 const topic=document.getElementById('presales-topic'),answer=document.getElementById('presales-answer');
 const form=document.getElementById('presales-question-form'),question=document.getElementById('presales-question');
 if(form&&question&&answer){
  let busy=false;let latestInsight=null;const insightPanel=document.createElement('div');insightPanel.className='alex-insight inline-alex-insight';insightPanel.hidden=true;answer.after(insightPanel);const gridBox=document.createElement('div');answer.after(gridBox);
  const offerLink=document.createElement("a");offerLink.hidden=true;answer.after(offerLink);
  const section=document.getElementById('presales-concierge');
  const sync=prefs=>{if(section)syncOfferVisibility(section,prefs);if(!allowsAdvice(answer.textContent,prefs))answer.textContent=neutralAdvice;if(latestInsight)showAlexInsight(insightPanel,latestInsight,prefs,'inline');};
  for(const a of section?.querySelectorAll('a[data-alex-offer]')||[]){const link=advisorOfferLink(a.dataset.alexOffer,'inline');if(link)a.href=link+(a.dataset.alexOffer==='blueprint'?'#buy':'');}
  sharedSalesPolicy.subscribe(sync);sync(sharedSalesPolicy.preferences());
  const buttons=[...form.querySelectorAll("button[type=submit]")];
  const showOffer=offer=>{offerLink.hidden=!offer;delete offerLink.dataset.alexOffer;if(offer){offerLink.dataset.alexOffer=offer;offerLink.href=advisorOfferLink(offer,'inline');offerLink.textContent=salesLinks[offer].label;}};
  const fit=r=>{if(!r.insight)return;latestInsight=r.insight;insightPanel.hidden=false;showAlexInsight(insightPanel,r.insight,sharedSalesPolicy.preferences(),'inline');showOffer(r.offer);};
  form.addEventListener('submit',async event=>{
   event.preventDefault();const q=question.value.trim();if(!q||busy)return;
   question.value='';if(topic)topic.value='';
   const turn=session.start(q);if(!turn)return;
   if(turn.blocked){gridBox.replaceChildren();answer.textContent=turn.text;latestInsight=null;insightPanel.hidden=true;insightPanel.replaceChildren();offerLink.hidden=true;delete offerLink.dataset.alexOffer;return;}
   showOffer(null);
   gridBox.replaceChildren();answer.textContent='Alex is thinking…';
   busy=true;buttons.forEach(b=>b.disabled=true);
   try{const r=await turn.remote(true);if(r.error==='stale')return;fit(r);if(r.ok&&r.grid)showAlexGrid(gridBox,r.grid);answer.textContent=r.ok?r.answer:alexFailText(r);}catch{answer.textContent=alexDownText;}finally{busy=false;buttons.forEach(b=>b.disabled=false);linkAlexPaths(answer);}

  });
  if(topic)topic.addEventListener('change',()=>{session.clearRemote();gridBox.replaceChildren();insightPanel.hidden=true;latestInsight=null;showOffer(null);answer.textContent=topic.value?session.topic(topic.value):'';});
 }
}
