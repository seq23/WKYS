import assert from 'node:assert/strict';import {totp} from './e2e/totp.mjs';
// RFC 6238 appendix B, SHA-1 seed "12345678901234567890" (base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ), 8 digits there; last 6 here.
assert.equal(totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',59000),'287082');assert.equal(totp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',1111111109000),'081804');console.log('totp ok');
