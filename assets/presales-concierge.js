import {alexAiOn,setAiMode} from './alex-status.js';
import {showAlexInsight} from './alex-insight-ui.js';
import {sharedSalesPolicy,advisorOfferLink,salesLinks,allowsAdvice,createAdvisorConversation,neutralAdvice,syncOfferVisibility} from './concierge-sales.js';
export {presalesAnswer,presalesQuestion,createPresalesSession} from './concierge-sales.js';
if(typeof document!=='undefined'){
 const session=createAdvisorConversation();
 const topic=document.getElementById('presales-topic'),answer=document.getElementById('presales-answer');
 const form=document.getElementById('presales-question-form'),question=document.getElementById('presales-question');
 if(form&&question&&answer){
  let busy=false;let latestInsight=null;const insightPanel=document.createElement('div');insightPanel.className='alex-insight inline-alex-insight';insightPanel.hidden=true;insightPanel.setAttribute('aria-live','polite');answer.after(insightPanel);
  const offerLink=document.createElement("a");offerLink.hidden=true;answer.after(offerLink);
  const section=document.getElementById('presales-concierge');
  const sync=prefs=>{if(section)syncOfferVisibility(section,prefs);if(!allowsAdvice(answer.textContent,prefs))answer.textContent=neutralAdvice;if(latestInsight)showAlexInsight(insightPanel,latestInsight,prefs,'inline');};
  for(const a of section?.querySelectorAll('a[data-alex-offer]')||[]){const link=advisorOfferLink(a.dataset.alexOffer,'inline');if(link)a.href=link+(a.dataset.alexOffer==='blueprint'?'#buy':'');}
  sharedSalesPolicy.subscribe(sync);sync(sharedSalesPolicy.preferences());
  const buttons=[...form.querySelectorAll("button[type=submit]")];let aiOn=false;setAiMode(form,false);alexAiOn().then(on=>{aiOn=on;setAiMode(form,on);});
  form.addEventListener('submit',async event=>{
   event.preventDefault();const q=question.value.trim();if(!q||busy)return;
   question.value='';if(topic)topic.value='';
   const turn=session.start(q);if(!turn)return;
   if(turn.blocked){answer.textContent=turn.text;latestInsight=null;insightPanel.hidden=true;insightPanel.replaceChildren();offerLink.hidden=true;delete offerLink.dataset.alexOffer;return;}
   latestInsight=turn.insight;insightPanel.hidden=false;showAlexInsight(insightPanel,turn.insight,sharedSalesPolicy.preferences(),'inline');const offer=turn.offer;
   offerLink.hidden=!offer;delete offerLink.dataset.alexOffer;if(offer){offerLink.dataset.alexOffer=offer;offerLink.href=advisorOfferLink(offer,'inline');offerLink.textContent=salesLinks[offer].label;}
   answer.textContent=turn.text;
   if(!aiOn||!event.submitter?.hasAttribute('data-alex-ai-send')){session.clearRemote();return;}
   busy=true;buttons.forEach(b=>b.disabled=true);
   try{const remote=await turn.remote(true);if(remote){if(answer.textContent===turn.text)answer.textContent=remote;}else{aiOn=false;setAiMode(form,false);}}finally{busy=false;buttons.forEach(b=>b.disabled=false);}

  });
 }
 if(topic&&answer)topic.addEventListener('change',()=>{session.clearRemote();insightPanel.hidden=true;latestInsight=null;answer.textContent=topic.value?session.topic(topic.value):'';});
}
