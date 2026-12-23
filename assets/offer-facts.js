// Approved public price facts; server checkout still verifies order-bound amounts.
export const offerFacts=Object.freeze({
 assessment:Object.freeze({name:'SPRY AI Blueprint',price:1500,display:'$1,500'}),
 install:Object.freeze({name:'SPRY AI Transformation',price:10000,display:'$10,000'}),
 engagement:Object.freeze({name:'SPRY AI Partnership',price:25000,display:'from $25,000'})
});
// The ONE refund constant: the /refund-policy page (build tokens <!--@refund:...-->), the contract text, the checkout notice, the
// founder's refund buttons and Alex all read it, so the page and Alex can never say different figures (WKYS #309, 22 Dec 2026).
const REFUND_FEE=50,REFUND_AMOUNT=offerFacts.assessment.price-REFUND_FEE,money=n=>'$'+n.toLocaleString('en-US');
export const refundFacts=Object.freeze({cancelHours:24,feeDollars:REFUND_FEE,amountDollars:REFUND_AMOUNT,fee:money(REFUND_FEE),amount:money(REFUND_AMOUNT)});
export const assessmentCredit=offerFacts.assessment.price;
export const eligibleInstallBalance=offerFacts.install.price-assessmentCredit;
