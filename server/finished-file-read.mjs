// The last check reads the finished files, not the draft alone (study 2026-12-28, section 4.3). Every file the buyer
// downloads is built from the same record, its text is taken line by line, a repeated line is listed once, and each line
// carries every place it appears, so the checker's model can see two places that disagree and name them. Code only builds
// and lays out the text: whether two lines clash, and how badly, is the model's reading.
import {publicationExport} from './assessment-exports.mjs';
import {renderLLMHandoff} from './assessment-llm-handoff.mjs';
import {blueprintVolumes} from './blueprint-html.mjs';
import {volumeSpec} from './blueprint-render.mjs';
import {handoffZip} from './handoff-zip.mjs';
import {planTracker,leadershipSlidesFile} from './plan-tracker.mjs';
import {shownText} from './render-records.mjs';
import {isCombined} from './blueprint-lanes.mjs';
import {buyerFamily} from './assessment-structure.mjs';

const decoder=new TextDecoder();
const squash=s=>String(s??'').replace(/\s+/g,' ').trim();
// Program code in the kit is the same for every buyer and nobody reads it as their plan.
const PROGRAM=/\.(?:m?js|cjs|jsonc?|sql|css|toml|ya?ml)$/i;

// One printed volume: a block is a line, table cells stay on their row, and the last heading names the place.
export function htmlLines(html){
 const marked=String(html||'').replace(/<(style|script)[\s\S]*?<\/\1>/gi,' ')
  .replace(/<h[1-4]\b/gi,'\n\u0001$&').replace(/<\/t[dh]>/gi,' | ')
  .replace(/<\/?(?:p|li|h[1-6]|tr|div|br|table|section|ul|ol|header|footer|article|aside|figure|figcaption|dt|dd|pre|blockquote|text)\b[^>]*>/gi,'\n$&');
 const out=[];let at='';
 for(const piece of marked.split('\n')){
  const heading=piece.startsWith('\u0001'),text=squash(shownText(piece.replace('\u0001','')));
  if(!text)continue;
  if(heading)at=text.slice(0,60);
  out.push({at,text});
 }
 return out;
}
export function plainLines(text){
 const out=[];let at='';
 for(const raw of String(text||'').split(/\r?\n/)){
  const line=squash(raw);if(!line)continue;
  const heading=/^#{1,4} (.+)$/.exec(line);if(heading)at=heading[1].slice(0,60);
  out.push({at,text:line});
 }
 return out;
}
// The tracker, the slides and any sheet inside a kit are zip packages written stored (assessment-exports.mjs storedZip).
export function zipEntries(bytes){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),out=new Map();let at=0;
 while(at+30<=bytes.length&&view.getUint32(at,true)===0x04034b50){
  if(view.getUint16(at+8,true)!==0)throw new Error('compressed zip entry');
  const size=view.getUint32(at+18,true),named=view.getUint16(at+26,true),extra=view.getUint16(at+28,true),start=at+30+named+extra;
  out.set(decoder.decode(bytes.subarray(at+30,at+30+named)),bytes.subarray(start,start+size));
  at=start+size;
 }
 if(!out.size)throw new Error('unreadable zip');
 return out;
}
const xmlText=s=>shownText(String(s).replace(/<[^>]*>/g,'')).trim();
const inside=(xml,tag)=>[...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`,'g'))].map(m=>m[1]);
function officeLines(bytes){
 const files=zipEntries(bytes),read=name=>decoder.decode(files.get(name)),numbered=pattern=>[...files.keys()].map(n=>[pattern.exec(n),n]).filter(([m])=>m).sort((a,b)=>a[0][1]-b[0][1]);
 const out=[];
 if(files.has('xl/workbook.xml')){
  const names=[...read('xl/workbook.xml').matchAll(/<sheet [^>]*name="([^"]*)"/g)].map(m=>xmlText(m[1]));
  for(const [m,name] of numbered(/^xl\/worksheets\/sheet(\d+)\.xml$/))for(const row of inside(read(name),'row')){
   const cells=inside(row,'c').map(c=>squash([...inside(c,'t'),...inside(c,'v'),...inside(c,'f').map(f=>'='+f)].map(xmlText).join(' '))).filter(Boolean);
   if(cells.length)out.push({at:names[m[1]-1]||'sheet '+m[1],text:cells.join(' | ')});
  }
 }
 for(const [m,name] of numbered(/^ppt\/(?:slides|notesSlides)\/(?:slide|notesSlide)(\d+)\.xml$/)){
  const xml=read(name),at=(name.includes('notes')?'notes ':'slide ')+m[1],rows=inside(xml,'a:tr');
  const para=p=>squash(inside(p,'a:t').map(xmlText).join(''));
  for(const row of rows){const text=inside(row,'a:tc').map(c=>inside(c,'a:p').map(para).join(' ').trim()).filter(Boolean).join(' | ');if(text)out.push({at,text});}
  for(const p of inside(xml.replace(/<a:tbl>[\s\S]*?<\/a:tbl>/g,''),'a:p')){const text=para(p);if(text)out.push({at,text});}
 }
 return out;
}
function kitLines(files){
 const out=[];
 for(const [name,value] of Object.entries(files)){
  if(PROGRAM.test(name))continue;
  const zipped=value instanceof Uint8Array&&value[0]===0x50&&value[1]===0x4b;
  const lines=zipped?officeLines(value):plainLines(value instanceof Uint8Array?decoder.decode(value):value);
  out.push(...lines.map(l=>({at:name+(l.at?' › '+l.at:''),text:l.text})));
 }
 return out;
}

// Each file the buyer can download, as [name, lines]. A file that cannot be built is named in unread, never skipped quietly.
export async function finishedFiles({report,exportJson,answers,preparedFor=''}){
 const files=[],unread=[];
 const add=async(name,build)=>{try{const lines=await build();if(!lines.length)throw new Error('no text');files.push([name,lines]);}catch(e){unread.push(name);console.warn('FINISHED_FILE_UNREAD',name,String(e?.message||e).slice(0,160));}};
 let data;
 try{data=await publicationExport({report,export_json:exportJson,proposal:'',published_at:new Date().toISOString(),preview:true},answers);data.llm_handoff=renderLLMHandoff(data,answers,{preparedFor});}
 catch(e){console.warn('FINISHED_FILES_UNREAD',String(e?.message||e).slice(0,160));return {files,unread:['every file']};}
 const combined=isCombined(answers),decisions=exportJson?.decisions,lanes=combined?['business','personal']:[''];
 for(const volume of ['blueprint','workbook',...(combined?['personal']:[])])await add({blueprint:'Blueprint',workbook:'Workbook',personal:'Personal Workbook'}[volume],()=>{const spec=volumeSpec(volume,answers);return htmlLines(blueprintVolumes(data,{answers,preparedFor,lane:spec.lane})[spec.key].html);});
 for(const lane of lanes){
  const side=lane==='personal'?', personal':'';
  await add('Setup kit'+side,async()=>kitLines((await handoffZip(data,answers,{preparedFor,decisions,...(lane==='personal'?{lane}:{})})).files));
  await add('Plan tracker'+side,()=>officeLines(planTracker({...data,decisions},answers,{lane})));
 }
 if(buyerFamily(answers)!=='personal')await add('Leadership slides',()=>officeLines(leadershipSlidesFile({...data,decisions,prepared_for:exportJson?.prepared_for},answers,{preparedFor})));
 await add('AI handoff file',()=>plainLines(renderLLMHandoff(data,answers,{preparedFor,setupFiles:true})));
 return {files,unread};
}

// A repeated line is listed once, with every place it appears. Lines with no letter or digit say nothing.
export function labelledLines(files){
 const seen=new Map();
 files.forEach(([,lines],i)=>{for(const {at,text} of lines){
  if(!/[\p{L}\p{N}]/u.test(text))continue;
  let places=seen.get(text);if(!places)seen.set(text,places=new Set());
  places.add('F'+(i+1)+(at?' '+at:''));
 }});
 return [...seen].map(([text,places])=>({text,places:[...places]}));
}
// The text the checker reads, cut only where the message limit forces it; what was cut is counted, never hidden.
export function filesText(files,room){
 const legend=files.map(([name],i)=>'F'+(i+1)+' = '+name).join('; '),lines=labelledLines(files);
 let text='FILES: '+legend+'\n',kept=0;
 for(const l of lines){
  const row='['+l.places.join('; ')+'] '+l.text+'\n';
  // Measured as it will travel: escaped inside the JSON message.
  const cost=new TextEncoder().encode(JSON.stringify(row)).byteLength-2;
  if(cost>room-4000)break;
  room-=cost;text+=row;kept++;
 }
 return {text,lines:lines.length,dropped:lines.length-kept};
}
