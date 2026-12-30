// Display only: reads the stored, published Blueprint text (canonical, hash-bound) and lays it out as a
// readable deliverable. The stored text, the .txt download and every export stay byte-for-byte unchanged.
// The text is machine-written in one fixed shape (server/assessment-qa.mjs publicationDetails):
//   <Section heading>
//   <n>. <Section heading> record
//   <field name>: <value>
//   Intake evidence (<key>): <value>
//   Unknowns / assumptions: <value>
// plus one financial block between "--- SPRY FINANCIAL MODEL v1 ---" and "--- END SPRY FINANCIAL MODEL ---".
// Anything that does not fit that shape makes parseBlueprint return null, and the caller shows the plain text.
const RECORD=/^(\d+)\. (.+) record$/;
// Digits allowed after the first letter: the elevation fields "check at 30 days" and "baseline this week" (6 Dec 2026).
const FIELD=/^([a-z][a-z0-9 /()-]{0,40}): (.*)$/;
const EVIDENCE=/^Intake evidence \(([a-z0-9_]{1,40})\): (.*)$/;
const UNKNOWNS=/^Unknowns \/ assumptions: (.*)$/;
const FIN_BEGIN=/^--- SPRY FINANCIAL MODEL v\d+ ---$/;
const FIN_END=/^--- END SPRY FINANCIAL MODEL ---$/;
const APPENDIX=/^Research evidence \((.+)\)$/;
// "Tools to check": the code-written block of sourced suggestions after the whole report (server/outside-suggestion.mjs).
export const OUTSIDE_HEADING='Tools to check';
export const OUTSIDE_NOTE='Suggestions outside the tools you named. Each line is quoted from the vendor page shown, with the date it was checked. Not part of the plan, costs or totals above.';
const OPTION=/(?:^|(?<=[.;])\s*)(BUY|CONFIGURE|BUILD|HYBRID): /g;
const PICK=/(?:^|(?<=[.;])\s+)RECOMMENDED: (BUY|CONFIGURE|BUILD|HYBRID)\.?$/;

// Field names a reader should never see raw get a plain label; any other is shown with a capital first letter.
const LABELS={'ai work':'Work the AI does','one number':'The one number to watch','deliverable kind':'Type of deliverable','tool data rules':'What each tool may see','failure path':'If it fails','failure action':'If the test fails','human gate':'Human approval gate','exit gate':'Exit gate','input boundary':'What it may see','output format':'Output','prohibited actions':'Never allowed','data classification':'Data class','setup cost':'Setup cost','recurring cost':'Recurring cost','access boundary':'Access boundary','data flow':'Data flow','unknowns':'Still unknown'};
// The field that names a record, when it has one; it becomes the card title instead of a row.
const TITLE_FIELDS=['name','role','skill','asset','tool','option','system','purpose','alternative','action'];
const OPTION_LABELS={BUY:'Buy',CONFIGURE:'Configure',BUILD:'Build',HYBRID:'Hybrid'};

// A cost the writer had to leave as Unknown (no vendor price verified). Read of the on-ddf341c batch: "Not yet quoted"
// beside a Costs and capacity (formerly Financial scenarios) cost read as a contradiction to 4 of 4 buyers. One wording for the web view and the PDF.
export const NOT_QUOTED='Quote needed: no public price was found, so it is not in the totals; the costs and capacity figures use the budget you entered';
// Founder walk (20 Dec 2026): the buyer sees plain headings, never an internal id or how the Blueprint was made
// ("Move id G2", "Expert kind"). The workflow id still becomes the card's tag; these never print as a row.
export const HIDDEN_FIELDS=Object.freeze(['workflow id','move id','expert kind','intake workflow','fact key','fact quote']);
const shownFields=fields=>fields.filter(f=>!HIDDEN_FIELDS.includes(f.key));
export const fieldLabel=key=>LABELS[key]||key.charAt(0).toUpperCase()+key.slice(1);
const slug=s=>'bp-'+s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

// Splits "BUY: x; CONFIGURE: y; BUILD: z; HYBRID: w. RECOMMENDED: CONFIGURE" into labelled options (the closing
// RECOMMENDED label marks the writer's pick), or null if it is not that shape.
export function splitApproach(value){
 const pick=PICK.exec(value),body=pick?value.slice(0,pick.index):value;
 const marks=[...body.matchAll(OPTION)];
 if(marks.length<2||marks[0].index!==0)return null;
 return marks.map((m,i)=>({label:OPTION_LABELS[m[1]],recommended:pick?.[1]===m[1],text:body.slice(m.index+m[0].length,i+1<marks.length?marks[i+1].index:body.length).trim().replace(/[.;]$/,'').trim()}));
}

// Financial lines: version tags are internal ("spry-financial-v1"), scenario headings arrive in capitals.
function financialLine(line){
 const clean=line.replace(/\s*\(spry-[a-z0-9-]+-v\d+\)/g,'').replace(/^(Method: )spry-[a-z0-9-]+-v\d+;\s*/,(m,p)=>p);
 const scenario=clean.match(/^([A-Z][A-Z -]{2,30}) \((.+)\)$/);
 if(scenario)return {kind:'scenario',text:scenario[1].charAt(0)+scenario[1].slice(1).toLowerCase()+' ('+scenario[2]+')'};
 const pair=clean.match(/^([A-Z][A-Za-z /-]{2,40}): (.+)$/);
 if(pair)return {kind:'pair',label:pair[1].replace(/^Method$/,'How it was calculated'),text:pair[2].replace(/^[a-z]/,c=>c.toUpperCase())};
 return {kind:'text',text:clean};
}

const APPENDIX_LABEL=/^(Source|Retrieved|Source type|Approval|Corroboration|Corroborated)$/;
export function parseBlueprint(text,{firstStepEarly=false}={}){
 if(typeof text!=='string'||!text.trim())return null;
 const all=text.replace(/\r\n/g,'\n'),mark='\n\n'+OUTSIDE_HEADING+'\n'+OUTSIDE_NOTE+'\n',outside=all.lastIndexOf(mark);
 const lines=(outside<0?all:all.slice(0,outside)).split('\n');
 const sections=[];let section=null,record=null,financial=null,appendix=null;
 for(let i=0;i<lines.length;i++){
  const line=lines[i].trim();
  // Only the labels the appendix itself writes are fields: a price line ("Microsoft Power BI Pro seat: USD 14 ...") has
  // the same "Words: rest" shape, and read as a field it never reached the price on the source card.
  // Research appendix: entries split by blank lines; first line names the source, then labelled lines and notes.
  if(appendix){if(!line){appendix=null;continue;}const entry=section.appendix[section.appendix.length-1];const pair=line.match(/^([A-Z][A-Za-z0-9 -]{1,30}): (.+)$/);if(pair&&/SHA-256$/.test(pair[1]))continue;if(pair&&APPENDIX_LABEL.test(pair[1]))entry.pairs.push({label:pair[1],text:pair[2]});else entry.lines.push(line);continue;}
  if(section?.appendix&&line){appendix=true;section.appendix.push({title:line,pairs:[],lines:[]});continue;}
  if(financial){if(FIN_END.test(line)){financial=null;continue;}if(line)section.financial.push(financialLine(line));else section.financial.push({kind:'gap'});continue;}
  if(!line){record=null;continue;}
  const app=line.match(APPENDIX);if(app){section={heading:'Research evidence',note:app[1].charAt(0).toUpperCase()+app[1].slice(1)+'.',records:[],financial:null,appendix:[]};sections.push(section);record=null;continue;}
  if(FIN_BEGIN.test(line)){if(!section)return null;financial=section.financial=[];record=null;continue;}
  const rec=line.match(RECORD);
  if(rec){if(!section||rec[2]!==section.heading)return null;record={n:Number(rec[1]),fields:[],evidence:[],unknowns:[]};section.records.push(record);continue;}
  if(record){
   const ev=line.match(EVIDENCE);if(ev){record.evidence.push(ev[2]);continue;}
   const un=line.match(UNKNOWNS);if(un){record.unknowns.push(un[1]);continue;}
   const f=line.match(FIELD);if(f){record.fields.push({key:f[1],value:/^(setup|recurring) cost$/.test(f[1])?f[2].replace(/^Unknown(?: pending (?:scope|provider verification))?$/i,NOT_QUOTED):f[2]});continue;}
   return null;
  }
  // A heading is a line on its own, outside a record, followed by its first record, the financial block or a blank.
  const next=(lines[i+1]||'').trim();
  if(!FIELD.test(line)&&line.length<=80&&(RECORD.test(next)||FIN_BEGIN.test(next)||next==='')){section={heading:line,records:[],financial:null};sections.push(section);continue;}
  return null;
 }
 if(financial||!sections.length||!sections.some(s=>s.records.length))return null;
 // Its own property, not `appendix`: suggestions are never numbered or cited as the plan's sources.
 if(outside>=0)sections.push({heading:OUTSIDE_HEADING,note:OUTSIDE_NOTE,records:[],financial:null,suggestions:all.slice(outside+mark.length).trim().split(/\n\n+/).map(part=>{
  const [title,...rows]=part.trim().split('\n'),entry={title,pairs:[],lines:[]};
  for(const row of rows){const pair=row.match(/^([A-Z][A-Za-z0-9 -]{1,30}): (.+)$/);if(pair)entry.pairs.push({label:pair[1],text:pair[2]});else entry.lines.push(row);}
  return entry;
 })});
 const sourceIds=citeSources(sections,firstStepEarly);
 // Workflow names (from the workflow inventory) title every card that refers to that workflow.
 const names={};
 for(const s of sections)for(const r of s.records){const id=r.fields.find(f=>f.key==='workflow id')?.value,name=r.fields.find(f=>f.key==='name')?.value;if(id&&name&&!names[id])names[id]=name;}
 return {sections,workflowNames:names,sourceIds};
}

// Sources (her read of the sample's last page, 5 Dec 2026: "what is this last page e3 its confusing"). The research
// step numbers vendor pages E1..En in the order it fetched them, and the writer cites those IDs. A reader meets them
// in the text, so they are renumbered 1..N in the order first cited; every citation names the vendor and its number,
// and the appendix gives what a reader needs: vendor, link, date checked, the price the page showed and what this
// Blueprint used it for. Display only: the stored, hashed text and every other export keep the IDs.
export const plainDate=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})$/.test(v)||!Number.isFinite(Date.parse(v)))return v||'Date not recorded';return new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',day:'numeric',month:'long',year:'numeric'}).format(new Date(v));};
// The Central calendar day of a timestamp as a day number, so "days left" counts calendar days the way the dates print
// (a file deleted at 9 am on the 23rd has 3 days left on the 20th at 11 pm). null when the text is not a date.
export const centralDayNumber=v=>{const ms=typeof v==='number'?v:Date.parse(v);if(!Number.isFinite(ms))return null;const p=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));return Math.round(Date.UTC(Number(p.year),Number(p.month)-1,Number(p.day))/86400000);};
export const daysUntil=(v,now=Date.now())=>{const a=centralDayNumber(v),b=centralDayNumber(now);return a===null||b===null?null:a-b;};
// Her ask 20 Dec 2026: "The 14 days to download needs to be prominent on the client side in their portal". The banner at the top
// of the delivered page. From spry_order_windows only; null (no banner) when the files are gone, the order is on earlier terms,
// the date is unreadable, or something makes the order wait (no deletion date is promised then).
export function downloadBanner(w,now=Date.now()){
 if(!w||w.applies!==true||typeof w.files_delete_on!=='string'||w.waiting)return null;
 const d=daysUntil(w.files_delete_on,now);if(d===null||d<0)return null;
 const date=plainDate(w.files_delete_on);
 return d>=2?{tone:'normal',days:d,headline:`Download by ${date} — ${d} days left.`,detail:'After that your files are deleted for good.'}
  :{tone:'last',days:d,headline:`Last day to download your files — they are deleted on ${date}.`,detail:'After that they are deleted for good.'};
}
// The "Something wrong in your Blueprint?" box. open: the free revision is still unused and its date has not passed (a hold or a
// revision already on its way does not close it; only the server's own window does). unreadable: the portal could not read the
// dates, so it says so and never guesses "open" or "closed". none: no window to speak of (files gone, earlier terms): the plain help ask.
// The client's one revision box (supabase/revision-box-one-text.sql holds the same limits).
export const REVISION_WRONG_MIN=10,REVISION_TEXT_MAX=5000;
export function revisionBoxState(a,now=Date.now()){
 if(!a||a.deletion_live===false)return {state:'unreadable'};
 const w=a.windows;if(!w||w.applies!==true||typeof w.revision_until!=='string'||!Number.isFinite(Date.parse(w.revision_until)))return {state:'none'};
 const date=plainDate(w.revision_until);
 if(w.revision_used===true)return {state:'used',date};
 return Date.parse(w.revision_until)>now?{state:'open',date}:{state:'closed',date};
}
// PD65 step 3 / PD66: what the portal says once the 14-day download window has closed and the files are deleted. Literally
// true about backups (counsel, 12 Dec 2026): the nightly database backups expire within 7 days (docs/DB-BACKUP.md), so
// the line never says the files are gone from everywhere, only from the live system, and never offers a restore.
export const filesDeletedNotice=v=>({title:'Your files were deleted',status:'Delivered, files deleted',deleted:`Your files were deleted from the live system on ${plainDate(v)}; backup copies expire within 7 days. The copy you saved is the only copy we can give you.`,kept:'What we still keep: a record of your order with no contents (the order and delivery dates, fingerprints of the Blueprint we delivered and the terms you accepted), for tax and legal claims. Payment records stay with Stripe.'});
// PD66/PD67/PD144/V27: what the portal says about a delivered order's dates, from spry_order_windows only (null before
// the deletion routine is in the database, so no date is promised until the job that keeps it runs). The pinned lines
// (the tick, its warning, the hold notice) come from the server (server/line-sets.mjs); without them there is no card.
// Earlier-terms orders get no card. While something makes the order wait, no deletion date shows and no early delete.
export const SUBMITTED_DELETION_LINE='We delete your answers 7 days after delivery and your files 14 days after delivery; save your files when they arrive.';
export const EARLY_DELETE_BUTTON='Delete my files now';
export function downloadWindowCopy(w,lines,now=Date.now()){
 if(!w||w.applies!==true||typeof w.files_delete_on!=='string')return null;
 if(!lines||!['early_delete_tick','early_delete_warning','legal_hold_notice'].every(k=>typeof lines[k]==='string'&&lines[k]))return null;
 if(w.waiting==='revision in progress'||w.waiting==='assessment job pending')return {title:'Your revised Blueprint is on its way',lines:['When it arrives, it gets its own 14 days to download, starting that day.'],revision:null,tick:null};
 if(w.waiting)return {title:'Your files are kept for now',lines:[lines.legal_hold_notice],revision:null,tick:null};
 const files=plainDate(w.files_delete_on),out=[`Your files stay available to download until ${files}. Then we delete them from the live system (backup copies expire within 7 days), and the copy you saved is the only copy we can give you.`];
  if(typeof w.intake_deleted_at==='string')out.push(`We deleted your intake answers on ${plainDate(w.intake_deleted_at)}.`);
 else if(typeof w.intake_delete_on==='string')out.push(`We delete your intake answers on ${plainDate(w.intake_delete_on)}.`);
 if(typeof w.downloaded_at==='string')out.push(`You downloaded your files on ${plainDate(w.downloaded_at)}.`);
 // Founder walk item 48 (20 Dec 2026): the revision deadline is its own block by the downloads, not a line in this card.
 // One free revision (supabase/free-revision-once.sql): used once a client revision was started; the date is the first delivery's.
 const revision=typeof w.revision_until==='string'?{open:w.revision_used!==true&&Date.parse(w.revision_until)>now,used:w.revision_used===true,date:plainDate(w.revision_until)}:null;
 return {title:`Save your files by ${files}`,lines:out,revision,tick:{label:lines.early_delete_tick,warning:lines.early_delete_warning,button:EARLY_DELETE_BUTTON}};
}
// Founder walk item 52 (20 Dec 2026): the portal greets the buyer by the name they typed in the intake (enteredName on the
// server, sent as business_name), never the workspace record ("TEST post-land-check"); without it the workspace name stays.
export function portalGreeting({businessName,status,filesDeleted}={}){
 const name=typeof businessName==='string'?businessName.trim():'';
 const subtitle=filesDeleted?'Your Blueprint was delivered':status==='published'?'Your Blueprint is ready':status==='review'?'Your Blueprint is in final review':status==='submitted'?'Your intake is in and your Blueprint is in preparation':'';
 return {welcome:name?'Welcome, '+name+'.':'',subtitle};
}
// Founder walk item 51: a source link reads as its site and page ("help.openai.com: Pricing"), never the raw address.
export function sourceLinkLabel(href){
 let u;try{u=new URL(href);}catch{return 'Vendor page';}
 const host=u.hostname.replace(/^www\./,'');
 let seg='';for(const raw of u.pathname.split('/').filter(Boolean).reverse()){let d=raw;try{d=decodeURIComponent(raw);}catch{}d=d.replace(/\.(html?|php|aspx?)$/i,'').replace(/^\d+[-_]?/,'');if(/[A-Za-z]/.test(d)){seg=d;break;}}
 const page=seg.replace(/[-_+]+/g,' ').replace(/\s+/g,' ').trim();
 return page?host+': '+page.charAt(0).toUpperCase()+page.slice(1):host+': home page';
}
const CITE=/^(E[1-9][0-9]*): (.+)$/,SOURCE_TITLE=/^(E[1-9][0-9]*) — (.+)$/;
const NO_SOURCE='We found no public vendor page to cite for this Blueprint, so no price or feature in it rests on one. Confirm costs and features with each vendor before you buy.';
const SOURCES_NOTE='The public vendor pages our team read for this Blueprint, numbered in the order the text cites them. Prices and features are as each page showed them on the date checked; confirm with the vendor before you buy.';
// One sentence: only its first word is capitalised (a "; The setup cost" read as a fresh sentence mid-line).
const sentenceCase=t=>t.charAt(0).toUpperCase()+t.slice(1);
const quoted=list=>list.map(t=>'“'+t+'”').join(', ');
// firstStepEarly: the PDF prints the one-record Executive summary and then the first quick win ("Your first step this
// week", page 4) before every other section, so it numbers sources in that printed order (a reader never meets source 2
// before source 1). The web view keeps the stored order.
// Paid TEST p1 on 0d713fa (10 Dec 2026): a source whose page gave no price fragment printed a "Not listed" price row for
// ChatGPT Plus, which read as a gap in the research. A source states only the prices it showed; with none, the row is left out.
// Evidence IDs left anywhere in the buyer's text ("seat listed in E3", "(E1, E2)") read as the appendix's source numbers:
// the ONE rewrite for the web view, the PDF, the proposal and the AI handoff (server/buyer-voice.mjs buyerSourceCitations).
// An ID with no appendix source is dropped with its parenthetical or its "in"/"from" phrase; alone it reads "a vendor page".
const EID='E[1-9]\\d?';
const ELIST=new RegExp(`\\b${EID}(?:\\s*(?:,|and|&|/|or)\\s*${EID})*\\b`,'g');
const EANY=new RegExp(`\\b${EID}\\b`);
const EPREP=new RegExp(`\\s+(?:in|on|from|per|at|via|under)\\s+(${EID}(?:\\s*(?:,|and|&|/|or)\\s*${EID})*)\\b`,'gi');
const ESOURCE_WORD=new RegExp(`\\bsources?\\s+(${EID}(?:\\s*(?:,|and|&|/|or)\\s*${EID})*)\\b`,'gi');
const listText=(ids,map)=>{const ns=[...new Set(ids.map(i=>map.get(i)).filter(Boolean))].sort((a,b)=>a-b);
 return !ns.length?'':ns.length===1?'source '+ns[0]:'sources '+ns.slice(0,-1).join(', ')+' and '+ns.at(-1);};
const eids=s=>s.match(/E[1-9]\d?/g)||[];
// License SKUs like "Microsoft 365 E3", "Office 365 E5", or "E5 licensing/plan/agreement/seat" are product names, never evidence IDs.
const SKU=/\b(?:(?:(?:Microsoft|Office)\s+365|(?:M|O)365)\s*(?:[\/(]\s*)?E[1-9]\d?|(?<=\b(?:included|covered|licensed)\s+(?:on|under|with|in)\s+)E[35]|E[1-9]\d?(?=\s+(?:licen[cs](?:e|es|ing)|plans?|tiers?|agreements?|tenants?|subscriptions?|seats?|users?|skus?)\b))\b/gi;
// Spreadsheet cells and ranges ("E2:E1000", "$E2", "=E2") are never evidence IDs: a kit step read "select source 2:E1000".
// A cell reference is never a source id (hostile read 15 Dec 2026: "TODAY()-E2" became "TODAY()-source 2"): after an operator or a
// function's open paren or a comma with no space, as in formulas; around a colon range; after the word cell; or where the
// words say to work in it ("in E2 paste =IF(...", "copy E2 down"; solo read 9 printed "in source 1 paste").
const CELL=/\$E\$?[1-9]\d*\b|\bE[1-9]\d*(?=:\$?[A-Z])|(?<=:\$?)E[1-9]\d*\b|(?<=[=(,+*\/-]\s?)E[1-9]\d*(?=[*+\/<>=-])|(?<=[=+*\/<>&^-]|[A-Za-z0-9_]\(|,)E[1-9]\d*\b|(?<=\bcells?\s)E[1-9]\d*\b|\bE[1-9]\d*(?=,?\s+(?:paste|type|enter|down|across)\b)|\bE[1-9]\d*(?=[^.!?\n]{0,30}?=\s?[A-Z]{2,}\()|(?<==[A-Z]{2,}\([^\n]{0,200}\)\s{1,3}(?:in|into)\s)E[1-9]\d*\b/gi;
export const maskLicenseSkus=text=>typeof text==='string'?text.replace(SKU,'M365_SKU'):text;
// Every spreadsheet formula in a text, as [start,end]: from its "=" through the bracket that closes it, with quoted
// strings and quoted sheet names skipped, calls nested, and spaces after commas or not. The one formula reader for the
// source numbering here and for the checker's cell mask (server/buyer-voice.mjs maskCellRefs). A bracket left open is
// not a formula, so a broken one never hides the rest of its line.
export function formulaSpans(text){
 const spans=[];
 for(let i=0;i<text.length;i++){
  if(text[i]!=='='||!/[A-Za-z0-9($+\-"']/.test(text[i+1]||'')||(i&&!/[\s("'`:|[{¶]/.test(text[i-1])))continue;
  let depth=0,quote='',j=i+1;
  for(;j<text.length&&text[j]!=='\n';j++){const c=text[j];
   if(quote){if(c===quote)quote='';continue;}
   if(c==='"'||(c==="'"&&(depth>0||text[j-1]==='=')&&/[=(,+*\/&<>\s-]/.test(text[j-1])))quote=c;
   else if(c==='(')depth++;
   else if(c===')'){if(--depth<0)break;}
   // Outside every bracket a space ends it, unless an operator carries it on ("=D2 - E2").
   else if(depth===0&&/\s/.test(c)&&!/^\s*[+*\/&<>=^-]+\s*(?:\$?[A-Z]{1,3}\$?\d|\d|"|\(|[A-Z][A-Z.]*\()/.test(text.slice(j,j+40)))break;
  }
  if(depth<=0&&!quote){spans.push([i,j]);i=j-1;}
 }
 return spans;
}
// Spreadsheet text: it holds a formula, or names a cell in columns A to D or F to K, which no source can be ("type each
// baseline into E1 and E2, then read F2"). A half year (H1, H2) is not a cell. The checker's cell mask reads the same
// column rule (server/buyer-voice.mjs maskCellRefs).
export const OTHER_COLUMN=/\b(?!H[12]\b)[A-DF-K][1-9]\d{0,2}\b/;
// In spreadsheet text an E and a number is a cell, unless it is written the way a source is cited: alone in brackets
// "(E2, E5)", or after "see" or "source".
const IDS=`${'E[1-9]\\d?'}(?:\\s*(?:,|and|&|/|or)\\s*E[1-9]\\d?)*`;
const CITED=new RegExp(`\\(\\s*${IDS}\\s*\\)|\\b(?:see|sources?)\\s+${IDS}\\b`,'gi');
function sheetCells(text,formulas){
 if(!formulas.length&&!OTHER_COLUMN.test(text))return [];
 const cited=[...text.matchAll(CITED)].map(m=>[m.index,m.index+m[0].length]);
 return [...text.matchAll(/\bE[1-9]\d?\b/g)].filter(m=>!cited.some(([a,z])=>m.index>=a&&m.index<z)).map(m=>[m.index,m.index+m[0].length]);
}
// Formulas and cell references, all found on the untouched text, then set aside as one piece each.
// The buyer's own words are never a citation (paid division read 29 Dec 2026: the intake answer "Microsoft 365 / E3"
// printed as "Microsoft 365 / source 1" 18 times): every intake quote the report carries is set aside whole, wherever it
// is printed, and an E-number the buyer wrote is their product name, so a bare one in prose stays as written. Citations
// keep their own shapes: "(E3)", "source E3", "per E3".
function setAside(text,kept,quotes=[]){
 const spans=formulaSpans(text);
 for(const q of quotes)for(let i=text.indexOf(q);i>=0;i=text.indexOf(q,i+q.length))spans.push([i,i+q.length]);
 spans.push(...sheetCells(text,spans));
 for(const re of [SKU,CELL])for(const m of text.matchAll(re))spans.push([m.index,m.index+m[0].length]);
 spans.sort((a,b)=>a[0]-b[0]||b[1]-a[1]);
 let out='',at=0;
 for(let k=0;k<spans.length;){const [from]=spans[k];let [,to]=spans[k];
  for(k++;k<spans.length&&spans[k][0]<to;k++)to=Math.max(to,spans[k][1]);
  out+=text.slice(at,from)+`\u0000KEPT${kept.push(text.slice(from,to))-1}\u0000`;at=to;}
 return out+text.slice(at);
}
// The buyer's own quoted words in a report ("Intake evidence (key): …") that hold an E-number, longest first, and those
// E-numbers: what setAside keeps whole and citeIds leaves as the buyer wrote them.
let lastWords={report:undefined,words:null};
export function buyerWords(report){
 if(lastWords.words&&lastWords.report===report)return lastWords.words;
 const quotes=typeof report==='string'?[...new Set([...report.matchAll(/^Intake evidence \([a-z0-9_]+\): (.+)$/gm)].map(m=>m[1].trim()).filter(q=>EANY.test(q)))]:[];
 const words={quotes:quotes.sort((a,b)=>b.length-a.length),buyerIds:new Set(quotes.flatMap(q=>q.match(/\bE[1-9]\d?\b/g)))};
 lastWords={report,words};return words;
}
export function citeIds(text,map,{quotes=[],buyerIds=new Set()}={}){
 if(typeof text!=='string'||!EANY.test(text))return text;
 const kept=[];
 const masked=setAside(text,kept,quotes);
 if(!EANY.test(masked))return text;
 let out=masked.replace(ESOURCE_WORD,(all,list)=>listText(eids(list),map)||'a vendor page');
 out=out.replace(/\s*\(([^()]*)\)/g,(all,inner)=>{if(!EANY.test(inner))return all;const kept=eids(inner).some(i=>map.has(i));
  return kept?all.replace(ELIST,m=>listText(eids(m),map)||'a vendor page'):'';});
 out=out.replace(EPREP,(all,list)=>{const t=listText(eids(list),map);return t?all.replace(list,t):'';});
 out=out.replace(ELIST,(m,at,whole)=>{if(eids(m).every(i=>buyerIds.has(i)))return m;const t=listText(eids(m),map)||'a vendor page';const start=at===0||/[.!?:]\s*$/.test(whole.slice(0,at));return start?t.charAt(0).toUpperCase()+t.slice(1):t;});
 // Tidy the prose first, then put the formulas and names back, so they come out byte for byte.
 return out.replace(/ {2,}/g,' ').replace(/ +([.,;:])/g,'$1').replace(/\u0000KEPT(\d+)\u0000/g,(_,i)=>kept[Number(i)]);
}
function citeSources(sections,firstStepEarly=false){
 const app=sections.find(s=>s.appendix),found=new Map();
 for(const e of app?.appendix||[]){const m=SOURCE_TITLE.exec(e.title);if(!m)continue;const pair=l=>e.pairs.find(p=>p.label===l)?.text;const prices=[];let mode=null;
  for(const l of e.lines){if(/^Explicit USD pricing fragments/.test(l)){mode='price';continue;}if(/^Observed capability fragments|^No vendor price verified/.test(l)){mode=null;continue;}if(mode==='price')prices.push(l);}
  found.set(m[1],{vendor:m[2],url:pair('Source'),checked:pair('Retrieved'),also:pair('Corroboration'),prices,uses:[]});}
 const order=[],summary=sections.find(s=>s.heading==='Executive summary'),wins=sections.find(s=>s.heading==='Three quick wins');
 const lead=firstStepEarly&&summary?.records.length===1&&wins?.records.length?[[summary,summary.records[0]],[wins,wins.records[0]]]:[];
 const visits=[...lead,...sections.filter(s=>!s.appendix).flatMap(s=>s.records.map(r=>[s,r]))].filter(([,r],i,all)=>all.findIndex(([,x])=>x===r)===i);
 for(const [s,r] of visits)for(const f of r.fields){const m=CITE.exec(f.value);if(!m)continue;const src=found.get(m[1]),cost=/^(setup|recurring) cost$/.test(f.key);
  if(!src){f.value=cost?m[2]:'Seen on a vendor’s public page: “'+m[2]+'”';continue;}
  if(!order.includes(src))order.push(src);const n=order.indexOf(src)+1;src.uses.push({cost:cost?f.key.split(' ')[0]:null,text:m[2],where:s.heading});
  f.value=cost?m[2]+' ('+src.vendor+' public page, source '+n+')':src.vendor+' lists “'+m[2]+'” on its public page (source '+n+').';}
 // Batch B item 22: a source nothing cites is not listed (the old "checked for this Blueprint; not cited in the text" rows).
 // One whose number the text still names (inside a sentence, an unknown, a list) stays, so that number has an entry to point to.
 for(const s of sections){if(s.appendix)continue;const texts=[...s.records.flatMap(r=>[...r.fields.map(f=>f.value),...r.evidence,...r.unknowns]),...(s.financial||[]).map(l=>typeof l==='string'?l:JSON.stringify(l))];
  for(const t of texts)for(const id of eids(String(t))){const src=found.get(id);if(!src)continue;if(!order.includes(src))order.push(src);(src.named??=new Set()).add(s.heading);}}
 // Any ID still in the text (inside a sentence, an unknown, a list) reads as its source number, never "E3".
 const ids=new Map();for(const [id,src] of found)ids.set(id,order.indexOf(src)+1);
 if(!app)return ids;
 app.heading='Sources we checked';app.note=order.length?SOURCES_NOTE:NO_SOURCE;
 app.appendix=order.map((src,i)=>{const feats=src.uses.filter(u=>!u.cost).map(u=>u.text),costs=src.uses.filter(u=>u.cost),where=[...new Set(src.uses.map(u=>u.where))];
  const used=[feats.length?'confirming that '+src.vendor+' offers '+quoted(feats):'',...costs.map(u=>(u.cost==='setup'?'the setup cost ':'the running cost ')+'“'+u.text+'”')].filter(Boolean);
  return {n:i+1,title:(i+1)+'. '+src.vendor,pairs:[{label:'Link',text:src.url||'Not recorded'},{label:'Checked',text:plainDate(src.checked)},...(src.also?[{label:'Also checked',text:src.also}]:[]),...(src.prices.length?[{label:'Price on the page',text:src.prices.join('; ')}]:[]),{label:'Used for',text:used.length?sentenceCase(used.join('; '))+' ('+where.join(', ')+').':'Named in the text ('+[...(src.named||[])].join(', ')+').'}],lines:[]};});
 return ids;
}

function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}

function card(record,section,names){
 const fields=[...record.fields];
 const take=key=>{const i=fields.findIndex(f=>f.key===key);return i<0?null:fields.splice(i,1)[0].value;};
 const workflow=take('workflow id'),priority=take('priority');
 fields.splice(0,fields.length,...shownFields(fields));
 let title=null;for(const k of TITLE_FIELDS){const v=fields.find(f=>f.key===k)?.value;if(v&&v.length<=90){title=take(k);break;}}
 if(!title&&workflow&&names[workflow])title=names[workflow];
 if(!title)title=section.heading+' '+record.n;
 const box=el('article','bp-card');const head=el('div','bp-card-head');
 const tags=el('div','bp-tags');
 if(workflow)tags.append(el('span','bp-tag','Workflow '+workflow.replace(/^W/,'')));
 if(priority)tags.append(el('span','bp-tag bp-tag-strong','Priority '+priority));
 if(tags.childNodes.length)head.append(tags);
 head.append(el('h5','bp-card-title',title));box.append(head);
 const list=el('dl','bp-fields');
 for(const f of fields){
  const options=f.key==='approach'?splitApproach(f.value):null;
  if(options){const wrap=el('div','bp-options');for(const o of options){const opt=el('div',o.recommended?'bp-option bp-option-pick':'bp-option');if(o.recommended)opt.append(el('p','bp-option-tag','Recommended'));opt.append(el('p','bp-option-label',o.label),el('p','bp-option-text',o.text));wrap.append(opt);}const row=el('div','bp-row bp-row-wide');row.append(el('dt',null,'Options considered'));const dd=el('dd');dd.append(wrap);row.append(dd);list.append(row);continue;}
  const row=el('div','bp-row');
  if(f.key==='prompt'){
   const dd=el('dd','bp-prompt');
   dd.append(el('span','bp-prompt-text',f.value));
   const copyBtn=el('button','bp-copy-btn','Copy prompt');
   copyBtn.type='button';
   if(typeof copyBtn.addEventListener==='function'){
    copyBtn.addEventListener('click',async()=>{
     let ok=false;
     try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(f.value);ok=true;}}catch{}
     if(!ok){try{const ta=document.createElement('textarea');ta.value=f.value;ta.style.position='fixed';ta.style.opacity='0';document.body.append(ta);ta.select();ok=document.execCommand('copy');ta.remove();}catch{}}
     copyBtn.textContent=ok?'Copied!':'Select & copy';
     setTimeout(()=>{copyBtn.textContent='Copy prompt';},2000);
    });
   }
   dd.append(copyBtn);
   row.append(el('dt',null,fieldLabel(f.key)),dd);
  }else{
   row.append(el('dt',null,fieldLabel(f.key)),el('dd',null,f.value));
  }
  list.append(row);
 }
 box.append(list);
 const notes=record.unknowns.filter(u=>!/^none\.?$/i.test(u.trim()));
 if(record.evidence.length||notes.length){const foot=el('div','bp-card-foot');
  if(record.evidence.length){const p=el('p','bp-note');p.append(el('strong',null,'From your intake: '),document.createTextNode(record.evidence.join(' · ')));foot.append(p);}
  if(notes.length){const p=el('p','bp-note bp-note-confirm');p.append(el('strong',null,'To confirm: '),document.createTextNode(notes.join(' ')));foot.append(p);}
  box.append(foot);}
 return box;
}

function summary(record){
 const box=el('div','bp-summary');
 for(const f of shownFields(record.fields)){const p=el('div','bp-summary-row');p.append(el('h5',null,fieldLabel(f.key)),el('p',null,f.value));box.append(p);}
 const notes=record.unknowns.filter(u=>!/^none\.?$/i.test(u.trim()));
 if(record.evidence.length){const p=el('p','bp-note');p.append(el('strong',null,'From your intake: '),document.createTextNode(record.evidence.join(' · ')));box.append(p);}
 if(notes.length){const p=el('p','bp-note bp-note-confirm');p.append(el('strong',null,'To confirm: '),document.createTextNode(notes.join(' ')));box.append(p);}
 return box;
}

function financialBlock(items){
 const box=el('div','bp-financial');let list=null;
 for(const it of items){
  if(it.kind==='gap'){list=null;continue;}
  if(it.kind==='scenario'){box.append(el('h5','bp-scenario',it.text));list=null;continue;}
  if(it.kind==='pair'){if(!list){list=el('dl','bp-fields');box.append(list);}const row=el('div','bp-row');const parts=it.text.replace(/\.$/,'').split('; ');let dd;if(parts.length>=3){dd=el('dd');const ul=el('ul','bp-list');for(const x of parts)ul.append(el('li',null,x));dd.append(ul);}else dd=el('dd',null,it.text);row.append(el('dt',null,it.label),dd);list.append(row);continue;}
  list=null;box.append(el('p','bp-fin-text',it.text));
 }
 return box;
}

function ownerNoteBox(note){
 const sec=el('section','bp-section bp-owner-note');sec.id='bp-note-from-our-team';
 sec.append(el('p','bp-owner-note-eyebrow','Personal memo'),el('h4','bp-section-title','A note from our team'));
 const body=el('div','bp-owner-note-body');
 for(const para of String(note).replace(/\r\n/g,'\n').split(/\n{2,}/)){
  const t=para.trim();if(t)body.append(el('p',null,t));
 }
 sec.append(body);return sec;
}

// Returns the laid-out Blueprint, or null when the text is not in the known shape (the caller then shows it plain).
export function renderBlueprint(text,{ownerNotes=''}={}){
 const parsed=parseBlueprint(text);if(!parsed)return null;
 const words=buyerWords(text);
 // Display only: an evidence ID left inside a sentence reads as its source number (the PDF does the same with citeDeep).
 for(const s of parsed.sections)for(const r of s.records){for(const f of r.fields)f.value=citeIds(f.value,parsed.sourceIds||new Map(),words);r.unknowns=r.unknowns.map(u=>citeIds(u,parsed.sourceIds||new Map(),words));}
 const note=typeof ownerNotes==='string'?ownerNotes.trim():'';
 const root=el('div','bp');
 const toc=el('nav','bp-toc');toc.setAttribute('aria-label','Blueprint contents');toc.append(el('p','bp-toc-title','Contents'));
 const ol=el('ol');
 let notePlacedInToc=false;
 for(const s of parsed.sections){
  const li=el('li');const a=el('a',null,s.heading);a.href='#'+slug(s.heading);li.append(a);ol.append(li);
  if(note&&s.heading==='First five weeks'){const nli=el('li');const na=el('a',null,'A note from our team');na.href='#bp-note-from-our-team';nli.append(na);ol.append(nli);notePlacedInToc=true;}
 }
 if(note&&!notePlacedInToc){const nli=el('li');const na=el('a',null,'A note from our team');na.href='#bp-note-from-our-team';nli.append(na);ol.append(nli);}
 toc.append(ol);root.append(toc);
 let notePlaced=false;
 for(const s of parsed.sections){
  const sec=el('section','bp-section');sec.id=slug(s.heading);sec.append(el('h4','bp-section-title',s.heading));
  if(s.heading==='Executive summary'&&s.records.length===1)sec.append(summary(s.records[0]));
  else{const grid=el('div','bp-cards');for(const r of s.records)grid.append(card(r,s,parsed.workflowNames));if(s.records.length)sec.append(grid);}
  if(s.financial)sec.append(financialBlock(s.financial));
  const listed=s.appendix||s.suggestions;
  if(listed){sec.append(el('p','bp-fin-text',s.note));const grid=el('div','bp-cards');for(const e of listed){const box=el('article','bp-card');box.append(el('h5','bp-card-title',e.title));const dl=el('dl','bp-fields');for(const p of e.pairs){const row=el('div','bp-row');let dd=null;if(typeof p.text==='string'&&p.text.startsWith('https://')){try{const u=new URL(p.text);if(u.protocol==='https:'&&!u.username&&!u.password){dd=el('dd');const a=el('a','bp-source-link',sourceLinkLabel(u.href));a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';dd.append(a);}}catch{}}row.append(el('dt',null,p.label),dd||el('dd',null,p.text));dl.append(row);}box.append(dl);for(const t of e.lines)box.append(el('p','bp-fin-text',t));grid.append(box);}sec.append(grid);}
  if(!s.records.length&&!s.financial&&!listed)sec.append(el('p','bp-empty','Nothing recorded for this section.'));
  root.append(sec);
  if(note&&s.heading==='First five weeks'){root.append(ownerNoteBox(note));notePlaced=true;}
 }
 if(note&&!notePlaced)root.append(ownerNoteBox(note));
 return root;
}
