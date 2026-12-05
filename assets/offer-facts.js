// Approved public price facts; server checkout still verifies order-bound amounts.
export const offerFacts=Object.freeze({
 assessment:Object.freeze({name:'SPRY AI Blueprint',price:1500,display:'$1,500'}),
 install:Object.freeze({name:'SPRY AI Transformation',price:10000,display:'$10,000'}),
 engagement:Object.freeze({name:'SPRY AI Partnership',price:25000,display:'from $25,000'})
});
export const assessmentCredit=offerFacts.assessment.price;
export const eligibleInstallBalance=offerFacts.install.price-assessmentCredit;
