// The last code row of study 5a: the files a buyer opens are whole. Every supplied formula calculates in a spreadsheet
// program, no placeholder is left empty, every link points somewhere, and no test text of ours is in them. No network:
// a web address is read for its shape only, never opened.
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,posix} from 'node:path';
import {pathToFileURL} from 'node:url';
import {sheetsOf} from '../../server/sheet-designs.mjs';
import {NotRun,readParts,zipEntries} from './row-plan.mjs';

const arr=v=>Array.isArray(v)?v:[];
const isZip=b=>b.length>3&&b.readUInt32LE(0)===0x04034b50;

// Every file a buyer can open: a ZIP is opened (and ZIPs inside it), an office file stays one file with its parts.
export function unpack(files,prefix=''){
 return arr(files).flatMap(f=>{
  const body=Buffer.from(f.body),name=prefix+f.name;
  if(!isZip(body))return [{name,body,office:null}];
  const inner=zipEntries(body);
  return inner.some(e=>e.name==='[Content_Types].xml')?[{name,body,office:inner}]:unpack(inner,name+'/');
 });
}

const SOFFICE=()=>process.env.SOFFICE||['/opt/homebrew/bin/soffice','/usr/bin/soffice'].find(p=>existsSync(p))||'soffice';
const CSV='csv:Text - txt - csv (StarCalc):44,34,76,1,,1033,false,true,false,false,false,-1';
// Each workbook opened and calculated by LibreOffice: for each, its sheets as CSV text.
export function calculate(books){
 const dir=mkdtempSync(join(tmpdir(),'wkys-row-sheets-'));
 try{
  const input=join(dir,'in'),out=join(dir,'out');mkdirSync(input);mkdirSync(out);
  const paths=books.map((b,i)=>{const p=join(input,`book${i}.xlsx`);writeFileSync(p,b.body);return p;});
  try{execFileSync(SOFFICE(),['--headless','--norestore',`-env:UserInstallation=${pathToFileURL(join(dir,'profile')).href}`,'--convert-to',CSV,'--outdir',out,...paths],{stdio:'pipe',timeout:180000});}
  catch(e){throw new NotRun('no spreadsheet program could open the workbooks: '+String(e.message||e).slice(0,200));}
  const written=readdirSync(out);
  return books.map((b,i)=>written.filter(f=>f.startsWith(`book${i}-`)||f===`book${i}.csv`).map(f=>({sheet:f,text:readFileSync(join(out,f),'utf8')})));
 }finally{rmSync(dir,{recursive:true,force:true});}
}

// A whole cell that is an error value.
const CELL_ERROR=/(?:^|,)"?(#REF!|#VALUE!|#NAME\?|#DIV\/0!|#NUM!|#NULL!|#N\/A|Err:\d+)"?(?=,|\r?$)/m;
const EMPTY_PLACEHOLDER=/\{\{[^}\n]{0,80}\}\}|\[object Object\]|\bundefined\b|\bNaN\b/;
const TEST_TEXT=/\bTODO\b|\bFIXME\b|\bTKTK\b|Zzq[a-z]*|lorem ipsum/i;
const formulasIn=book=>book.office.filter(e=>/worksheets\/[^/]+\.xml$/.test(e.name)).reduce((n,e)=>n+(e.body.toString('utf8').match(/<f[ >]/g)||[]).length,0);

// Every link a file holds: web and markdown links in text files, external targets in office files.
function linksOf(file){
 if(file.office)return file.office.filter(e=>/\.rels$/.test(e.name)).flatMap(e=>[...e.body.toString('utf8').matchAll(/<Relationship [^>]*>/g)].filter(([r])=>r.includes('TargetMode="External"')).map(([r])=>/Target="([^"]*)"/.exec(r)?.[1]||''));
 return [...file.body.toString('utf8').matchAll(/(?:href|src)="([^"]*)"|\]\(([^)\s]*)\)/g)].map(m=>m[1]??m[2]);
}
// '' when the link points somewhere, or why it does not.
function broken(link,from,names){
 if(/^(mailto:|tel:|data:|#)/.test(link))return '';
 if(/^https?:/i.test(link)){try{return new URL(link).hostname.includes('.')?'':'not a web address';}catch{return 'not a web address';}}
 if(!link)return 'empty';
 const path=posix.normalize(posix.join(posix.dirname(from),decodeURI(link.split(/[?#]/)[0])));
 return names.has(path)?'':'no such file in the set';
}

export async function finishedFiles(plan,{files=plan.base.files,decisions=plan.decided?.decisions,engine=calculate}={}){
 const out={items:0,passed:0,misses:[],lacking:[],notes:[]},all=unpack(files),names=new Set(all.map(f=>f.name));
 if(!all.length)throw Error('the plan delivered no file, so nothing was checked');
 const item=(label,bad)=>{out.items++;if(bad.length)out.misses.push(`${label}: ${bad.slice(0,3).join('; ')}${bad.length>3?` (and ${bad.length-3} more)`:''}`);else out.passed++;};
 const books=all.filter(f=>f.office&&/\.xlsx$/i.test(f.name)),designs=sheetsOf(decisions);
 const supplied=books.reduce((n,b)=>n+formulasIn(b),0);
 // A workflow with a code-built spreadsheet on record must deliver it with its formulas in it.
 const absent=designs.filter(d=>!books.some(b=>b.name.endsWith('/'+d.name)&&formulasIn(b))).map(d=>`${d.name} is on record and delivered with no formula, or not at all`);
 if(!designs.length&&!supplied)out.lacking.push('a spreadsheet with formulas');
 if(books.length){
  const read=engine(books);
  const errors=books.flatMap((b,i)=>!read[i]?.length?[`${b.name} did not open`]:read[i].flatMap(s=>{const m=CELL_ERROR.exec(s.text);return m?[`${b.name} shows ${m[1]}`]:[];}));
  if(designs.length||supplied)item('every formula calculates',[...absent,...errors]);
  else if(errors.length)item('every workbook opens',errors);
 }else if(designs.length)item('every formula calculates',absent);
 const parts=readParts(files);
 const found=re=>parts.flatMap(p=>{const m=re.exec(p.text);return m?[`${p.name}: "${p.text.slice(Math.max(0,m.index-30),m.index+m[0].length+30).trim()}"`]:[];});
 item('no empty placeholder',found(EMPTY_PLACEHOLDER));
 const links=all.flatMap(f=>linksOf(f).map(link=>({from:f.name,link})));
 if(!links.length)out.lacking.push('a link');
 else item('every link points somewhere',links.flatMap(l=>{const why=broken(l.link,l.from,names);return why?[`${l.from} -> ${l.link||'(empty)'}: ${why}`]:[];}));
 item('no test text of ours',found(TEST_TEXT));
 out.notes.push(`${all.length} files read, ${books.length} workbooks calculated with ${supplied} formulas, ${links.length} links (web addresses read for shape only, never opened)`);
 return out;
}
