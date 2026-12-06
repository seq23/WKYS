// The signing harness must not wait for "network idle" on SignWell's page: that page keeps connections open, so the
// wait can time out while the document is ready (p5 on ddf341c, TimeoutError at signwell-sign.mjs:5).
import assert from 'node:assert/strict';
import {signEmbedded} from './e2e/signwell-sign.mjs';
const url='https://www.signwell.com/docs/abc123/';
const calls=[];
const page={
 async goto(u,opts){calls.push(opts);if(opts?.waitUntil==='networkidle')throw Object.assign(Error('page.goto: Timeout 30000ms exceeded'),{name:'TimeoutError'});},
 async waitForTimeout(){},
 locator(){return {innerText:async()=>'Document complete! Thanks for signing.',first(){return {isVisible:async()=>false,click:async()=>{}};}};},
 getByRole(){return {first(){return {isVisible:async()=>false};}};},
 getByText(){return {first(){return {isVisible:async()=>false};}};},
};
assert.equal(await signEmbedded(page,url),'complete','a page that never goes network-idle still signs');
assert.equal(calls.length,1);
assert.notEqual(calls[0].waitUntil,'networkidle');
assert(calls[0].timeout>=60000,'goto allows a slow third-party page 60 s');
await assert.rejects(signEmbedded(page,'https://evil.example/docs/x'),/SIGNWELL_URL_UNSAFE/);
console.log('SignWell signing harness waits for the document, not network idle: PASS');
