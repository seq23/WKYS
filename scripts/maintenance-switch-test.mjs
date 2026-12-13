// The maintenance notice is one switch, shown only at the Blueprint checkout form (her words 11 Dec 2026: "easy to
// switch on and off ----every page better not be hardcoded by hand and it needs to just be at the checkout form").
import fs from 'node:fs';import assert from 'node:assert/strict';
const pages=fs.readdirSync('.').filter(f=>f.endsWith('.html')).filter(f=>fs.readFileSync(f,'utf8').includes('maintenance-notice'));
assert.deepEqual(pages,[],'no page hard-codes the maintenance notice: '+pages.join(', '));
const js=fs.readFileSync('assets/direct-checkout.js','utf8');
const closed=js.indexOf('if(!d.checkout_enabled)'),notice=js.indexOf("className='maintenance-notice'"),placed=js.indexOf('form.before(notice)'),open=js.indexOf('button.disabled=false;',closed);
assert.ok(closed>=0&&notice>closed&&placed>notice&&placed<open,'the notice is added and placed at the checkout form only while checkout is closed, before the button can be enabled');
const css=fs.readFileSync('assets/purchase.css','utf8');
assert.ok(css.includes('.maintenance-notice{'),'assets/purchase.css must define the .maintenance-notice rule');
const checkoutPage=fs.readFileSync('ai-opportunity-assessment.html','utf8');
assert.match(checkoutPage,/id="direct-purchase"/,'ai-opportunity-assessment.html must include #direct-purchase');
assert.match(checkoutPage,/id="purchase-terms"/,'ai-opportunity-assessment.html must include #purchase-terms');
assert.match(checkoutPage,/id="purchase-status"/,'ai-opportunity-assessment.html must include #purchase-status');
assert.match(checkoutPage,/<link\b[^>]*\bhref=["']\/assets\/purchase\.css(?:\?[^"']*)?["']/i,'ai-opportunity-assessment.html must link /assets/purchase.css');
assert.match(checkoutPage,/<script\b[^>]*\bsrc=["']\/assets\/direct-checkout\.js(?:\?[^"']*)?["']/i,'ai-opportunity-assessment.html must load /assets/direct-checkout.js');
console.log('MAINTENANCE_SWITCH_PASS: no page hard-codes it; styled and wired at the Blueprint checkout form only while checkout is closed');
