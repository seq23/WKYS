// The agreement a founder sends with an invoice: the PDF holds the exact published text, and the panel offers the current version.
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {agreementPdf,wrap} from '../assets/agreement-pdf.js';
import {agreementPanel,invoiceAgreementLine} from '../assets/commercial-founder.js';
const measure=t=>[...t].length*0.5;
const BACK={0x97:'—',0x92:'’',0x93:'“',0x94:'”'};
const read=bytes=>{const s=new TextDecoder().decode(bytes);return [...s.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map(m=>m[1].split('\nET\n')[0].split('\n').slice(1).map(l=>l==='T*'?'':l.match(/^<([0-9a-f]*)>/)[1].match(/../g).map(h=>BACK[parseInt(h,16)]||String.fromCharCode(parseInt(h,16))).join('')));};
const body='SPRY AI Blueprint Agreement\n\nPAYMENT. The price is $1,500 — once (no (nested) trick \\ here). The buyer’s “work” café.\n\n'+Array.from({length:400},(_,i)=>'Clause '+i+' says the same thing again.').join(' ')+'\n'+'x'.repeat(400);
const bytes=agreementPdf({body,version:4},measure),doc=await PDFDocument.load(bytes,{throwOnInvalidObject:true});
const pages=read(bytes);assert.ok(doc.getPageCount()>1&&doc.getPageCount()===pages.length);
const squash=t=>t.replace(/\s+/g,'');
assert.equal(squash(pages.flat().join('')),squash(body),'every character of the published text is in the PDF, in order');
assert.ok(pages.flat().every(l=>measure(l)<=(612-128)/10.5+1e-9),'no line runs off the page');
assert.deepEqual(wrap('one two three',7,t=>t.length),['one two','three']);
assert.throws(()=>agreementPdf({body:'price 1,500 円',version:4},measure),/cannot show/,'a character it cannot show is refused, never dropped');

const node=tag=>({tag,children:[],listeners:{},textContent:'',append(...c){this.children.push(...c);},setAttribute(){},addEventListener(k,f){this.listeners[k]=f;}});
globalThis.document={createElement:t=>t==='canvas'?{getContext:()=>({measureText:x=>({width:x.length*50})})}:node(t)};
const all=n=>[n,...n.children.flatMap(all)],button=(box,t)=>all(box).find(n=>n.tag==='button'&&n.textContent===t),text=box=>all(box).map(n=>n.textContent).join('\n');
const versions=[{id:'new-implementation',kind:'implementation',version:9,published_at:'2026-12-20'},{id:'v3',kind:'assessment',version:3,published_at:'2026-12-08'},{id:'v4',kind:'assessment',version:4,published_at:'2026-12-12T01:00:00Z'}];
const asked=[],saved=[],copied=[];
let box=agreementPanel('token',versions,async(_t,path,b)=>{asked.push([path,b]);return {required:true,terms:{id:'v4',version:4,body}};},(b,name)=>saved.push([b.length,name]),async t=>copied.push(t));
await button(box,'Download the agreement (PDF)').listeners.click();
assert.deepEqual(asked,[['terms?kind=assessment',undefined]],'the public Blueprint agreement: no founder-only route, so no second sign-in step');
assert.equal(saved[0][1],'SPRY-AI-Blueprint-Agreement-v4.pdf');assert.ok(saved[0][0]>1000);assert.match(text(box),/Version 4 downloaded/);
await button(box,'Copy this line').listeners.click();assert.deepEqual(copied,[invoiceAgreementLine(4)]);assert.match(copied[0],/version 4.*accepts it/);
box=agreementPanel('token',versions,async()=>{throw Error('Service unavailable.');},()=>assert.fail('nothing to save'),async()=>{throw Error('refused');});
await button(box,'Download the agreement (PDF)').listeners.click();assert.match(text(box),/Service unavailable/);
await button(box,'Copy this line').listeners.click();assert.match(text(box),/Could not copy/);
for(const terms of [null,{id:'v3',version:3,body}]){box=agreementPanel('token',versions,async()=>({terms}),()=>assert.fail('an old or missing agreement is never saved'));await button(box,'Download the agreement (PDF)').listeners.click();assert.match(text(box),/could not be read/);}
box=agreementPanel('token',[versions[0]]);assert.match(text(box),/No Blueprint agreement is published/);assert.equal(button(box,'Download the agreement (PDF)'),undefined);
delete globalThis.document;
console.log('founder agreement: exact text in the PDF, current version, memo line, refusals OK');
