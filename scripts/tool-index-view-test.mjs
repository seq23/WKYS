// docs/tool-index.html is the tool index as a person reads it. It must hold every row of data/tool-index.json with
// its price, date, advice and price page, count each group right, and never fall behind the data unnoticed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {INDEX_FILE,SHARD_DIR,readIndex,indexText} from './tool-index.mjs';
import {VIEW_FILE,render,view} from './tool-index-view.mjs';

const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const said=[],log=m=>said.push(m);

// The committed page matches the committed data.
assert.equal(view({check:true,log}),0,said.join('\n'));
const data=readIndex(INDEX_FILE),page=fs.readFileSync(VIEW_FILE,'utf8');
assert.ok(data.rows.length>100,`too few rows to judge (${data.rows.length})`);
assert.match(page,/<meta name="robots" content="noindex,nofollow">/);
assert.doesNotMatch(page,/<script|<link |@import|url\(/i,'the page is one self-contained file with no script');

// Every row has its own entry with everything a reader needs, and its own A to Z line.
const entries=new Map([...page.matchAll(/<article class="t" id="t-[^"]*"><h4>(.*?)<\/h4>(.*?)<\/article>/g)].map(m=>[m[1],m[2]]));
assert.equal(entries.size,data.rows.length,'one entry per row');
const az=page.slice(page.indexOf('<h2 id="az">'));
for(const r of data.rows){
 const e=entries.get(esc(r.product));
 assert.ok(e,`${r.product}: no entry on the page`);
 const price=r.quote_only===true?['price on request']:r.price_lines;
 assert.ok(price.length,`${r.product}: a row with no price and not quote only`);
 for(const want of [...price,r.category.slice(1),r.buy_when,r.instead_when,r.free_tier,r.source_url])assert.ok(e.includes(esc(want)),`${r.product}: entry is missing "${want}"`);
 assert.match(e,/Checked \d{1,2} [A-Z][a-z]{2} \d{4}/,`${r.product}: no checked date`);
 const line=az.split('<li>').find(l=>l.includes(`>${esc(r.product)}</a>`));
 assert.ok(line&&price.every(p=>line.includes(esc(p)))&&/checked \d/.test(line),`${r.product}: no full A to Z line`);
}
for(const name of Object.keys(data.verdicts))assert.ok(az.includes(`>${esc(name)}</a>`),`${name}: not in the A to Z list`);

// Each group heading counts the entries under it, the contents list says the same, and the groups add up.
const sections=page.split('<section>').slice(1).map(s=>s.split('</section>')[0]).filter(s=>s.startsWith('<h2 id="g-'));
let sum=0;
for(const s of sections){
 const [,id,name,n]=/^<h2 id="(g-[^"]*)">(.*) \((\d+)\)<\/h2>/.exec(s);
 assert.equal((s.match(/<article /g)||[]).length,+n,`${name}: heading count is wrong`);
 assert.ok(page.includes(`<a href="#${id}">${name} (${n})</a>`),`${name}: not in the contents with its count`);
 sum+=+n;
}
assert.equal(sum,data.rows.length,'group counts add up to every row');

// Every in-page link lands somewhere, and no id is used twice.
const ids=[...page.matchAll(/ id="([^"]*)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'an id is used twice');
for(const [,to] of page.matchAll(/href="#([^"]*)"/g))assert.ok(ids.includes(to),`link to #${to} goes nowhere`);

// Made-up data in a scratch folder: a new row makes the page stale, hostile text stays text, a bad link is no link.
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'tool-view-'));
try{
 const dir=path.join(tmp,'shards'),file=path.join(tmp,'index.json'),out=path.join(tmp,'view.html');
 fs.mkdirSync(dir);
 const row=(product,more={})=>({product,category:'booking',source_url:'https://example.com/p',checked_on:'2026-12-01',price_lines:[`${product}: USD 5 per month`],buy_when:'a',instead_when:'b',...more});
 const put=rows=>{const index={rows,verdicts:{},data_handling:{},left_out:[]};fs.writeFileSync(path.join(dir,'home-services.json'),indexText(index));fs.writeFileSync(file,indexText(index));};
 const run=check=>view({dir,file,out,check,log});
 put([row('One')]);
 assert.equal(run(true),1,'a page never written is not a pass');
 assert.equal(run(false),0);
 assert.equal(run(true),0);
 put([row('One'),row('<img src=x>',{source_url:'javascript:alert(1)'}),row('Ask',{quote_only:true,price_lines:[]})]);
 said.length=0;
 assert.equal(run(true),1);
 assert.match(said.join(),/VIEW_STALE/);
 assert.equal(run(false),0);
 const made=fs.readFileSync(out,'utf8');
 assert.ok(!made.includes('<img')&&made.includes('&lt;img src=x&gt;'),'data is escaped');
 assert.ok(!made.includes('href="javascript'),'only https links');
 assert.ok(made.includes('price on request'));
 assert.ok(made.includes('<h2 id="g-home-services">Home services (3)</h2>'));
 // A row no shard holds, no rows, and unreadable data all stop, never pass.
 fs.writeFileSync(file,indexText({rows:[row('One'),row('Stray')],verdicts:{},data_handling:{},left_out:[]}));
 said.length=0;
 assert.equal(run(false),1);
 assert.match(said.join(),/VIEW_NO_GROUP.*Stray/);
 assert.equal(view({dir,file:path.join(tmp,'absent.json'),out,log}),1,'a missing index is not a pass');
 fs.writeFileSync(file,'{broken');
 assert.equal(run(false),1,'a broken index is not a pass');
 assert.throws(()=>render({rows:[],verdicts:{}},[]),/VIEW_EMPTY/);
}finally{fs.rmSync(tmp,{recursive:true,force:true});}

console.log(`Tool index page: all ${data.rows.length} rows listed with price, date and advice; group counts and links hold.`);
