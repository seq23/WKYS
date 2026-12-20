// Every CSS variable the client stylesheet uses is defined in :root. 20 Dec 2026: --forest lived only inside
// .cockpit-root, so the buyer portal's first download button (The Blueprint PDF, .btn-primary) had no background
// behind its white text and was invisible.
import {readFileSync} from 'node:fs';import assert from 'node:assert/strict';
const s=readFileSync('assets/client.css','utf8');
const root=new Set([...(/:root\{([^}]*)\}/.exec(s)?.[1]||'').matchAll(/(--[\w-]+):/g)].map(m=>m[1]));
const missing=[...new Set([...s.matchAll(/var\((--[\w-]+)/g)].map(m=>m[1]))].filter(v=>!root.has(v));
assert.deepEqual(missing,[],'client.css uses variables not defined in :root: '+missing.join(', '));
console.log('client-css-vars-test: PASS');
