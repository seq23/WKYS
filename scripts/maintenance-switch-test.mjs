// The maintenance notice is one switch, shown only at the Blueprint checkout form (her words 11 Dec 2026: "easy to
// switch on and off ----every page better not be hardcoded by hand and it needs to just be at the checkout form").
import fs from 'node:fs';import assert from 'node:assert/strict';
const pages=fs.readdirSync('.').filter(f=>f.endsWith('.html')).filter(f=>fs.readFileSync(f,'utf8').includes('maintenance-notice'));
assert.deepEqual(pages,[],'no page hard-codes the maintenance notice: '+pages.join(', '));
const js=fs.readFileSync('assets/direct-checkout.js','utf8');
const closed=js.indexOf('if(!d.checkout_enabled)'),notice=js.indexOf("className='maintenance-notice'"),open=js.indexOf('button.disabled=false;',closed);
assert.ok(closed>0&&notice>closed&&notice<open,'the notice is added only while checkout is closed, before the button can be enabled');
assert.match(js,/form\.before\(notice\)/,'the notice sits at the checkout form');
console.log('MAINTENANCE_SWITCH_PASS: no page hard-codes it; shown at the Blueprint checkout form only while checkout is closed');
