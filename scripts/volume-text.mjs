// Test helper: the text a buyer reads in each volume, taken from the HTML each volume is printed from
// (server/blueprint-html.mjs), and a stand-in BLUEPRINT_RENDER binding that keeps the HTML it was asked to print.
import {blueprintVolumes} from '../server/blueprint-html.mjs';
import {shownText} from '../server/render-records.mjs';
import {publicationExport} from '../server/assessment-exports.mjs';
import {hash} from '../server/commercial.mjs';
// A fixture with a plain report (no export_json) gets its true fingerprint, as a real publication has.
// extra: fields set on the publication data after export (e.g. blueprint_id, not yet carried by publicationExport).
export async function volumeText(pub,answers={},opts={},extra={}){
 if(!pub.export_json)pub={...pub,report_sha256:await hash(pub.report)};
 const data={...await publicationExport(pub,answers),...extra},volumes=blueprintVolumes(data,{answers,...opts});
 return {data,volumes,blueprint:shownText(volumes.blueprint.html),workbook:shownText(volumes.workbook.html)};
}
export function captureRender(){
 const pdf=Buffer.concat([Buffer.from('%PDF-1.7\n'),Buffer.alloc(2000,32)]);
 const b={html:'',calls:0,fetch:async(u,init)=>{b.calls++;b.html=JSON.parse(init.body).html;return new Response(pdf,{status:200,headers:{'Content-Type':'application/pdf'}});}};
 return b;
}
