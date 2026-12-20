// The Pages side of the Blueprint renderer: builds one volume's HTML (server/blueprint-html.mjs) and asks the private
// render Worker (render/worker.mjs, service binding BLUEPRINT_RENDER) to print and check it. No binding, a refusal or
// anything that is not a PDF is an error with a status, never an empty or unchecked file.
import {need} from './funnel.mjs';
import {blueprintVolumes} from './blueprint-html.mjs';
import {isCombined} from './blueprint-lanes.mjs';
import {noticeFindings} from './blueprint-notices.mjs';
import {shownText} from './render-records.mjs';
export const VOLUME_FILES=Object.freeze({blueprint:'SPRY-AI-Blueprint.pdf',workbook:'SPRY-AI-Blueprint-Workbook.pdf',personal:'SPRY-AI-Personal-Workbook.pdf'});
// The volume and the lane it prints: a combined buyer's Workbook is the business lane; the Personal Workbook is theirs only.
export function volumeSpec(volume,answers){
 need(Object.hasOwn(VOLUME_FILES,volume),400,'Invalid Blueprint volume.');
 const combined=isCombined(answers);
 if(volume==='personal'){need(combined,409,'Only a combined buyer has a Personal Workbook.');return {key:'workbook',lane:'personal'};}
 return {key:volume,lane:combined&&volume==='workbook'?'business':''};
}
// R4 read-back: the HTML a volume is printed from must carry all 11 notices (and the never-relax line for everyone),
// word for word, in order, once, or it is refused before printing (500, named by notice), never sent to the buyer.
// opts.build replaces blueprintVolumes (scripts/notices-publication-test.mjs passes one that drops a notice).
export async function renderVolume(render,data,volume,{build=blueprintVolumes,detail=false,...opts}={}){
 const spec=volumeSpec(volume,opts.answers);
 need(render&&typeof render.fetch==='function',503,'The PDF renderer is not connected yet. Please try again later.');
 const vols=build(data,{...opts,lane:spec.lane}),vol=vols[spec.key];
 const dropped=noticeFindings(shownText(vol?.html),vols.notices);
 need(!dropped.length,500,'Notice dropped from the '+VOLUME_FILES[volume]+': '+dropped.map(f=>f.id).join(', '));
 let res;
 try{res=await render.fetch('https://blueprint-render.internal/pdf',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({html:vol.html,bookmarks:vol.outline.length})});}
 catch{need(false,503,'The PDF renderer did not answer. Please try again shortly.');}
 if(res.status===422){const r=await res.json().catch(()=>({}));need(false,500,'The PDF failed its print checks: '+(r.findings||[]).map(f=>f.id).join(', '));}
 if(!res.ok){
  // The renderer's own reason (a browser launch or print error, never buyer text) is logged and, on the founder's
  // private preview only (detail), shown, so a failing printer names its cause instead of a bare "unavailable".
  const why=String((await res.json().catch(()=>({})))?.error||('HTTP '+res.status)).replace(/[^\x20-\x7e]/g,'').slice(0,160);
  console.error('BLUEPRINT_RENDER_FAILED',res.status,why);
  need(false,503,'The PDF renderer is unavailable. Please try again shortly.'+(detail?' (Renderer said: '+why+')':''));
 }
 const bytes=new Uint8Array(await res.arrayBuffer());
 need(bytes.length>1000&&String.fromCharCode(...bytes.subarray(0,5))==='%PDF-',502,'The PDF renderer returned something that is not a PDF.');
 return bytes;
}
