// A local stand-in for the private render Worker's service binding (BLUEPRINT_RENDER), for TEST Blueprints only (the
// free runs, the saved-draft replay, the sample preview): the SAME request handling as render/worker.mjs
// (render/render-request.mjs: the volume and bookmark checks, scripts off, every non-data: request aborted, the print
// options and the PDF checks of server/pdf-check.mjs), with Playwright's Chromium on this Mac in place of Browser
// Rendering. A client's Blueprint never renders here (frozen design PD86: buyer Blueprints print only on Browser
// Rendering in the engine's own account). exportResponse(pub,answers,format,{render:localRender()}) is then the real
// download route end to end.
import {readFileSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {dirname,basename,join} from 'node:path';
import {chromium} from 'playwright';
import {renderRequest} from '../../render/render-request.mjs';
import {FONT_FILES} from '../../server/blueprint-html.mjs';

let fonts=null;
export const fontsFromDisk=()=>fonts??=Object.fromEntries(Object.entries(FONT_FILES).map(([k,f])=>[k,readFileSync(new URL('../../render/fonts/'+f,import.meta.url)).toString('base64')]));

// The part of Puppeteer's page API render-request.mjs uses, on Playwright. Scripts are off for the whole context
// (render-request turns them off before any content loads, so the effect is the same).
export async function playwrightBrowser(launch=()=>chromium.launch()){
 const browser=await launch();
 return {
  async newPage(){
   const ctx=await browser.newContext({javaScriptEnabled:false}),p=await ctx.newPage();
   return {
    setJavaScriptEnabled:async on=>{if(on)throw Error('the local renderer never runs page scripts');},
    setRequestInterception:async()=>{},
    on:(event,fn)=>{if(event==='request')return p.route('**/*',route=>{const url=route.request().url();fn({url:()=>url,continue:()=>route.continue(),abort:()=>route.abort()});});},
    setContent:(html,o)=>p.setContent(html,o),evaluate:f=>p.evaluate(f),pdf:o=>p.pdf(o)};
  },
  close:()=>browser.close()};
}
export function localRender({launch}={}){
 return {fetch:(url,init)=>renderRequest(new Request(url,init),{BROWSER:'local-playwright'},{launch:()=>playwrightBrowser(launch),fonts:fontsFromDisk})};
}
// Page images of a rendered PDF (TEST output only), for reading a volume as its buyer: <prefix>-<n>.png, one per page
// (first..last), via poppler's pdftoppm. Returns the files written; no pdftoppm is a named stop, never zero shots silently.
export function pageShots(pdfPath,prefix,{first=1,last=99,dpi=60}={}){
 const r=spawnSync('pdftoppm',['-png','-r',String(dpi),'-f',String(first),'-l',String(last),pdfPath,prefix],{encoding:'utf8'});
 if(r.error||r.status!==0)throw Error('NAMED STOP SHOTS_UNAVAILABLE: pdftoppm '+(r.error?.code||r.stderr||r.status));
 const dir=dirname(prefix),base=basename(prefix);
 return readdirSync(dir).filter(f=>f.startsWith(base+'-')&&f.endsWith('.png')).map(f=>join(dir,f));
}
