// Every text file in every buyer type's kit reads as text. 26 Dec 2026: INTERVIEW-ME.md shipped one character per line
// in every kit, and the sign-up table printed "None: uses ... recurring", because nothing read the finished files.
// Each check looks at the shape of a broken page, never at how long a file is.
import assert from 'node:assert/strict';
import {BUYER_FIXTURES,fixtureKits} from './kit-fixture-kits.mjs';

for(const b of ['solo','multi-venture','functional','ai-leader','owner','pe','champion','individual','combined','division','technology'])
 assert.ok(BUYER_FIXTURES.includes('buyer-'+b),'a TEST buyer for '+b);

const outsideCode=t=>t.replace(/^```[\s\S]*?^```[^\n]*$/gm,'CODE');
export function textFaults(name,text,names){
 const out=[],rows=text.split('\n').map(l=>l.trim()).filter(Boolean);
 if(!rows.length)return ['empty file'];
 // A string spread into a list prints one character a line: eight single letters in ten lines is not writing.
 for(let i=0;i+10<=rows.length;i++)if(rows.slice(i,i+10).filter(l=>/^\p{L}$/u.test(l)).length>=8){out.push('one letter per line');break;}
 if(name.endsWith('.json')){try{JSON.parse(text);}catch{out.push('not readable JSON');}return out;}
 const prose=outsideCode(text);
 const hole=/\[object Object\]|\bundefined\b|\bNaN\b|\{\{\s*\w|\$\{\w|\|\s*null\s*\||:\s+null\b/.exec(prose);
 if(hole)out.push(`unfilled value "${hole[0]}"`);
 // A plan field glued under a second label: "None: uses ... recurring".
 const glued=/\bNone:\s[^|\n]*|[.!?]\s+(?:setup;|recurring\b)[^|\n]*/.exec(prose);
 if(glued)out.push(`glued field "${glued[0].slice(0,80)}"`);
 if(/\.(md|mdc)$/.test(name)){
  const lines=prose.split('\n').filter(l=>l.trim()),level=l=>/^(#{1,6}) /.exec(l||'')?.[1].length||0;
  lines.forEach((l,i)=>{if(level(l)&&(i===lines.length-1||level(lines[i+1])&&level(lines[i+1])<=level(l)))out.push(`heading with nothing under it "${l}"`);});
  // A file whose whole body sends the reader to another file is a shell.
  const body=lines.filter(l=>!level(l));
  const to=body.length===1&&/\bOpen ([\w./-]+\.(?:md|txt))\.\s*$/.exec(body[0]);
  if(to&&names.has(to[1]))out.push(`only points to ${to[1]}`);
 }
 return out;
}

// The check itself sees each fault it is here for.
const seen=(t,name='A.md')=>textFaults(name,t,new Set(['B.md'])).join('; ');
assert.match(seen('# Title\n\n'+[...'Part 1: your work'].join('\n\n')),/one letter per line/);
assert.match(seen('# Title\n\nHello [object Object] there.'),/unfilled value/);
assert.match(seen('# Title\n\n| Name | None: uses a seat you pay for recurring |'),/glued field/);
assert.match(seen('# Title\n\n## Steps\n\n## Web\n\n1. Do it.'),/heading with nothing under it "## Steps"/);
assert.match(seen('# Title\n\nThis list moved. Open B.md.'),/only points to B\.md/);
assert.equal(seen('# Title\n\n## Steps\n\n### Web\n\n```\nfind . >/dev/null\n{\n}\n```\n\nOpen B.md when you are done.\n\nThen reply OK.'),'');

const faults=[];
let files=0;
for(const buyer of BUYER_FIXTURES){
 for(const {lane,files:kit} of (await fixtureKits(buyer)).kits){
  const names=new Set(Object.keys(kit));
  for(const [name,body] of Object.entries(kit)){
   files++;
   for(const f of textFaults(name,typeof body==='string'?body:Buffer.from(body).toString('utf8'),names))faults.push(`${buyer}${lane?'/'+lane:''} ${name}: ${f}`);
  }
 }
}
assert.ok(files>=BUYER_FIXTURES.length*30,'the kits were read');
assert.deepEqual(faults,[],`${faults.length} broken kit file(s):\n${faults.slice(0,25).join('\n')}`);
console.log(`kit reads as text: ${files} files across ${BUYER_FIXTURES.length} TEST buyers, none broken`);
