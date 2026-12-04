import {advisorOfferLink,salesLinks} from './concierge-sales.js';
// Shared owner-approved, DOM-safe Alex fit presentation for floating and inline surfaces.
export function showAlexInsight(container,insight,prefs, surface='widget'){
 container.replaceChildren();
 if(!insight)return;
 const heading=document.createElement('strong');heading.textContent='Your implementation path · preliminary';
 const summary=document.createElement('p');summary.textContent=insight.summary;
 const explanation=document.createElement('p');
 const noSales=['blueprint','transformation','partnership'].every(x=>prefs.rejected.includes(x));
 explanation.textContent=noSales?'You can discuss AI workflows and risks without seeing paid recommendations.':insight.explanation;
 container.append(heading,summary);
 if(insight.role){const responsibility=document.createElement('p');responsibility.textContent='Responsibility shared: '+insight.role;container.append(responsibility);}
 container.append(explanation);
 if(!noSales&&insight.offer&&!prefs.rejected.includes(insight.offer)){
  const link=document.createElement('a');link.href=advisorOfferLink(insight.offer,surface);link.dataset.alexOffer=insight.offer;
  link.textContent=salesLinks[insight.offer].label;link.className='alex-insight-cta';container.append(link);
 }
 if(insight.route==='human_review'&&!noSales){
  const human=document.createElement('a');human.href='/#inquire';human.textContent='Request human scoping';container.append(human);
 }
 if(insight.question){const question=document.createElement('p');question.className='alex-next-question';question.textContent=insight.question;container.append(question);}
 const disclaimer=document.createElement('small');disclaimer.textContent='Based only on what you shared. No scope, eligibility, budget, quote or outcome is verified here.';
 container.append(disclaimer);
}
