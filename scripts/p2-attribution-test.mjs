import assert from 'node:assert/strict';
import {readAttribution,forwardAttribution} from '../assets/acquisition-attribution.js';
import {cleanAttribution} from '../server/funnel.mjs';
import {importDiscovery} from './p2-discovery-import.mjs';
let start='https://example.com/sample-blueprint?utm_source=google&utm_campaign=pilot';
let tools=forwardAttribution('/free-ai-tools',start,'https://search.example/query?q=private');
let calc=forwardAttribution('/ai-roi-calculator',tools);
let checkout=forwardAttribution('/blueprint',calc);
assert.deepEqual(readAttribution(checkout),{landing:'/sample-blueprint',utm_source:'google',utm_campaign:'pilot',referrer_host:'search.example'});
assert.equal(forwardAttribution('https://other.example/',start),null);
assert.equal(forwardAttribution('/client',start),null);
assert.deepEqual(readAttribution('https://example.com/?utm_source=a%40b.com&utm_campaign=123456789'),{landing:'/'});
// Actual ChatGPT links carry a hostname as the source; preserve only known aliases, not arbitrary domains.
for(const source of ['chatgpt.com','chat.openai.com','chatgpt','CHATGPT.COM','www.chatgpt.com']){
 const entry=`https://example.com/directory/start-here/?utm_source=${encodeURIComponent(source)}`;
 const next=forwardAttribution('/pricing',entry),paid=forwardAttribution('/blueprint',next);
 assert.deepEqual(cleanAttribution(readAttribution(paid)),{landing:'/directory/start-here/',utm_source:'chatgpt'});
}
const referred=readAttribution('https://example.com/directory/start-here/','https://chatgpt.com/c/private-id?hidden=true');
assert.deepEqual(referred,{landing:'/directory/start-here/',referrer_host:'chatgpt.com',utm_source:'chatgpt'});
assert.deepEqual(cleanAttribution({referrer_host:'chat.openai.com',landing:'/directory/start-here/'}),{landing:'/directory/start-here/',referrer_host:'chat.openai.com',utm_source:'chatgpt'});
assert.deepEqual(cleanAttribution({utm_source:'google',referrer_host:'chatgpt.com'}),{utm_source:'google',referrer_host:'chatgpt.com'});
assert.deepEqual(readAttribution('https://example.com/?utm_source=chatgpt.com.evil.test&utm_medium=chatgpt.com'),{landing:'/'});
assert.deepEqual(cleanAttribution({utm_source:'chatgpt.com.evil.test',referrer_host:'chatgpt.com.evil.test',landing:'/client/secret'}),{referrer_host:'chatgpt.com.evil.test'});
assert.deepEqual(cleanAttribution({utm_source:'chatgpt.com',utm_term:'chatgpt.com',landing:'/directory/start-here/'}),{utm_source:'chatgpt',landing:'/directory/start-here/'});
assert.deepEqual(readAttribution('https://example.com/blueprint'),{landing:'/blueprint'});
assert.equal(forwardAttribution('/directory/start-here/private','https://example.com/?utm_source=chatgpt.com'),null);
const raw={schema:'search-loop-targets-v1',site:'wkys',targets:[{query:'How can a controller test close exceptions?'},{query:'How can a controller test close exceptions?'},{query:'my password 12345678'},{query:'AI business case for CFO'}],strengthen:[]};
const imported=importDiscovery(raw,'wkys',['AI business case for CFO']);assert.equal(imported.discovered,1);assert.equal(imported.rejected,3);assert.equal(imported.items[0].fit_score,null);assert.throws(()=>importDiscovery(raw,'wrong'));
console.log('P2 attribution and pinned FIND import fixtures PASS');
