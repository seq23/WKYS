import {advisorOfferLink,salesLinks} from './concierge-sales.js';
// Which offer fits, from what they have said: DOM-safe, shared by the floating chat and the box on the page.
// Closed until they open it (the site owner, Dec 30, 2026: it "pops up over the answer ... maybe it should be collapsed by default"), and left as they had it when the next
// answer redraws it. The answer stays the thing they read.
export function showAlexInsight(container,insight,prefs, surface='widget'){
 const wasOpen=Boolean(container.querySelector?.('details')?.open);
 container.replaceChildren();
 if(!insight)return;
 const box=document.createElement('details');box.className='alex-insight-box';box.open=wasOpen;
 const heading=document.createElement('summary');heading.textContent='Which option fits you?';
 const summary=document.createElement('p');summary.textContent=insight.summary;
 const explanation=document.createElement('p');
 const noSales=['blueprint','transformation','partnership'].every(x=>prefs.rejected.includes(x));
 explanation.textContent=noSales?'You can discuss AI workflows and risks without seeing paid recommendations.':insight.explanation;
 box.append(heading,summary);container.append(box);
 if(insight.role){const responsibility=document.createElement('p');responsibility.textContent='Your role: '+insight.role;box.append(responsibility);}
 box.append(explanation);
 if(!noSales&&insight.offer&&!prefs.rejected.includes(insight.offer)){
  const link=document.createElement('a');link.href=advisorOfferLink(insight.offer,surface);link.dataset.alexOffer=insight.offer;
  link.textContent=salesLinks[insight.offer].label;link.className='alex-insight-cta';box.append(link);
 }
 if(insight.route==='human_review'&&!noSales){
  const human=document.createElement('a');human.href='/#inquire';human.textContent='Ask a person about your scope';box.append(human);
 }
 if(insight.question){const question=document.createElement('p');question.className='alex-next-question';question.textContent=insight.question;box.append(question);}
 const disclaimer=document.createElement('small');disclaimer.textContent='A first guess from what you typed. No scope, eligibility, budget, quote or outcome is verified here.';
 box.append(disclaimer);
}
