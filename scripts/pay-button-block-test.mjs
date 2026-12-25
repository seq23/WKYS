// #145: picking a billing country only undoes its own block on the pay button. A button the page turned off for another
// reason (checkout paused, a payment being prepared) stays off.
import assert from 'node:assert/strict';
import {wireBuyingFor} from '../assets/buying-for.js';
function page(disabled){
 let country='',change;const stop={hidden:true,textContent:''},pay={disabled};
 const root={querySelector:s=>s==='#bill-country-stop'?stop:s==='input[name="bill_country"]:checked'?(country?{value:country}:null):null,closest:()=>({querySelector:()=>pay}),addEventListener:(t,f)=>{change=f;}};
 wireBuyingFor(root);return {pay,stop,pick:v=>{country=v;change({target:{name:'bill_country'}});}};
}
let p=page(true);assert.equal(p.pay.disabled,true,'loading the page never turns on a button that is off');
p.pick('US');assert.equal(p.pay.disabled,true,'picking United States never turns on a paused checkout');
p.pick('other');p.pick('US');assert.equal(p.pay.disabled,true,'nor does changing the answer back');
p=page(false);p.pick('US');assert.equal(p.pay.disabled,false,'a US buyer can pay');
p.pick('other');assert.equal(p.pay.disabled,true,'outside the US cannot');assert.equal(p.stop.hidden,false,'and is told why');
p.pick('US');assert.equal(p.pay.disabled,false,'a US buyer who fixes the answer can pay again');assert.equal(p.stop.hidden,true);
console.log('pay-button-block-test: PASS');
