// "Buying for" at checkout (design v7 PD97, IF31, IF56, V5): who the contracting customer is. Shared by the checkout
// page, the intake's first-screen switch and the server, so the three never drift. Every caller is treated as lying:
// cleanBuyingFor() is the only way a choice is accepted, on the server, whatever the page sent.
export const BUYING_FOR=Object.freeze([
 Object.freeze({id:'myself',label:'Myself'}),
 Object.freeze({id:'company',label:'My company (I’m authorised to approve this)'}),
 Object.freeze({id:'portfolio',label:'A portfolio company, for its PE sponsor'})
]);
export const BUYING_FOR_DEFAULT='myself';
// Pinned wording (V5: "Under the third, PE reads exactly").
export const PE_LINE='Bill to: the portfolio company. I’m authorised to approve this purchase for it.';
export const COMPANY_AUTHORITY='I’m authorised to approve this purchase for my company.';
export const NO_AUTHORITY_LINE='Need an invoice instead? Email us your billing details. The person who approves it accepts the terms, and asking for an invoice is not a purchase.';
export const INVOICE_URL='mailto:hello@wekeepyouspry.com?subject=Invoice%20request%3A%20SPRY%20AI%20Blueprint&body=Company%20name%20and%20billing%20address%3A%0D%0AWho%20the%20invoice%20goes%20to%20(name%20and%20email)%3A%0D%0APO%20number%2C%20if%20you%20have%20one%3A%0D%0AWho%20will%20answer%20the%20questions%20about%20the%20department%3A%0D%0AWhen%20you%20need%20it%3A%0D%0A';
export const MYSELF_EMPLOYEE_LINE='You’re buying this yourself: enter only what your employer lets you share.';
export const PE_BLOCK_MESSAGE='A PE purchase is made for the portfolio company, not for you personally. Record it for the portfolio company at the top of this form, then submit.';
// Buyer types that get the first-screen switch when checkout said "myself" (PD97: inside-company types and pe).
export const SWITCH_TYPES=Object.freeze(['functional','ai_leader','technology','champion','division','pe']);
// Where the billing address is (PD31, her yes 12 Dec 2026: stop a non-US buyer before payment, never charge and refund).
// The Blueprint is written for US law; outside the US the page stops checkout and the server refuses it before Stripe.
export const BILL_COUNTRIES=Object.freeze([Object.freeze({id:'US',label:'United States'}),Object.freeze({id:'other',label:'Outside the United States'})]);
export const NON_US_STOP='The Blueprint is written for US law, so it isn’t available outside the United States yet. Nothing has been charged.';
export const BILL_COUNTRY_MISSING='Choose where your billing address is.';
const CTRL=/[\u0000-\u001f\u007f]/;
export class BuyingForError extends Error{constructor(message){super(message);this.status=400;}}
const cleanName=s=>typeof s==='string'?s.trim().replace(/\s+/g,' '):'';

/** The one accepted shape: {buying_for, bill_to?, po?}. Missing choice = "myself" (the default); any other value,
 * a company or portfolio choice without a legal name, or without the authority tick, is refused. */
export function cleanBuyingFor(b={}){
 const id=b.buying_for===undefined||b.buying_for===null||b.buying_for===''?BUYING_FOR_DEFAULT:b.buying_for;
 if(!BUYING_FOR.some(x=>x.id===id))throw new BuyingForError('Choose who you’re buying for.');
 if(id==='myself')return {buying_for:'myself'};
 const name=cleanName(b.legal_name);
 if(name.length<2||name.length>160||CTRL.test(name))throw new BuyingForError(id==='portfolio'?'Enter the portfolio company’s legal name.':'Enter your company’s legal name.');
 if(b.authority!==true)throw new BuyingForError(id==='portfolio'?'Confirm you’re authorised to approve this purchase for the portfolio company.':'Confirm you’re authorised to approve this purchase, or email us for an invoice instead.');
 const out={buying_for:id,bill_to:name};
 const po=cleanName(b.po);
 if(po){if(po.length>40||!/^[\w\-/ .#]+$/.test(po))throw new BuyingForError('PO number: up to 40 letters, numbers, spaces or - / . #');out.po=po;}
 return out;
}
/** Only a US billing address goes on to checkout; "outside the US" and no answer are refused with the reason. */
export function cleanBillCountry(b={}){
 if(b?.bill_country==='US')return 'US';
 throw new BuyingForError(b?.bill_country==='other'?NON_US_STOP:BILL_COUNTRY_MISSING);
}
/** Stripe metadata for the billing record ("the legal name lives only on the billing record", V5). */
export function buyingForMetadata(p){const m={buying_for:p.buying_for};if(p.bill_to)m.bill_to=p.bill_to;if(p.po)m.po_number=p.po;return m;}
/** A `pe` intake can't be submitted while the purchase is recorded as "myself", or while it can't be read (PD97). */
export function peSubmitBlocked(type,buyingFor){return type==='pe'&&buyingFor!=='portfolio'&&buyingFor!=='company';}
/** The switch is offered to inside-company types and pe whose purchase is recorded as "myself". */
export function offersSwitch(type,buyingFor){return SWITCH_TYPES.includes(type)&&buyingFor==='myself';}
/** The page side, shared by checkout and the assessment start page (one wiring, so the two never drift): shows the
 * detail only for a company or portfolio choice, swaps in the PE line and the portfolio wording, and returns the body
 * the server's cleanBuyingFor() reads. `root` holds the #buying-for fieldset; nothing runs until a page calls it. */
export function wireBuyingFor(root){
 const q=s=>root.querySelector(s),detail=q('#buying-for-detail'),name=q('#buying-for-name'),auth=q('#buying-for-authority'),po=q('[name="po"]');
 const choice=()=>root.querySelector('input[name="buying_for"]:checked')?.value||BUYING_FOR_DEFAULT;
 function sync(){
  if(!detail)return;
  const v=choice(),pe=v==='portfolio';
  detail.hidden=v==='myself';name.required=auth.required=v!=='myself';
  q('#buying-for-pe').hidden=!pe;q('#buying-for-request').hidden=pe;
  q('#buying-for-name-label').textContent=pe?'The portfolio company’s legal name':'Your company’s legal name';
  q('#buying-for-authority-text').textContent=pe?'I’m authorised to approve this purchase for the portfolio company.':COMPANY_AUTHORITY;
 }
 const country=()=>root.querySelector('input[name="bill_country"]:checked')?.value||'',stop=q('#bill-country-stop'),pay=root.closest('form')?.querySelector('[data-pay]')||document.querySelector('[data-pay]');
 // Only undoes its own block: a button the page turned off (checkout paused, a payment being prepared) stays off (#145).
 let blockedHere=false;
 function syncCountry(){const out=country()==='other';if(stop){stop.hidden=!out;stop.textContent=out?NON_US_STOP:'';}if(!pay)return;if(out){if(!pay.disabled)pay.disabled=blockedHere=true;}else if(blockedHere)pay.disabled=blockedHere=false;}
 root.addEventListener('change',e=>{if(e.target?.name==='buying_for')sync();if(e.target?.name==='bill_country')syncCountry();});
 sync();syncCountry();
 return {sync,body(){const v=choice(),c={bill_country:country()};return v==='myself'?{buying_for:'myself',...c}:{buying_for:v,legal_name:(name?.value||'').trim(),authority:!!auth?.checked,po:(po?.value||'').trim(),...c};}};
}
