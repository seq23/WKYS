// A tested sheet design (server/sheet-designs.mjs) as a real .xlsx with its formulas in place, ready for the kit: it
// opens in Excel and uploads to Google Sheets as it is. No package: the same stored ZIP the other downloads use.
import {storedZip} from './assessment-exports.mjs';
import {colLetter,sheetsOf,sheetName} from './sheet-designs.mjs';

const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG='http://schemas.openxmlformats.org/package/2006';
const DOC='application/vnd.openxmlformats-officedocument.spreadsheetml';
const esc=v=>String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
// Cell styles by the order of cellXfs below.
const STYLE={text:0,head:1,date:2,datetime:3,ratio:4,percent:5,number:0};
const styles=XML+`<styleSheet xmlns="${NS}"><numFmts count="3"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm"/><numFmt numFmtId="166" formatCode="0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6">`+
 [[0,0],[0,1],[164,0],[165,0],[166,0],[9,0]].map(([n,f])=>`<xf numFmtId="${n}" fontId="${f}" fillId="0" borderId="0" xfId="0"${n?' applyNumberFormat="1"':''}/>`).join('')+'</cellXfs></styleSheet>';

function cell(ref,value,fmt){
 const s=STYLE[fmt]??0,at=`r="${ref}" s="${s}"`;
 if(typeof value==='number')return `<c ${at}><v>${value}</v></c>`;
 const v=String(value??'');
 if(!v)return '';
 if(v.startsWith('='))return `<c ${at}><f>${esc(v.slice(1))}</f></c>`;
 return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}
const place=ref=>{const m=/^([A-Z]+)(\d+)$/.exec(ref);return {col:[...m[1]].reduce((a,c)=>a*26+c.charCodeAt(0)-64,0),row:+m[2]};};

// typed: what a person would have entered. A log tab takes rows keyed by column key; a fixed tab takes values by cell.
function sheetXML(tab,typed){
 const rows=new Map(),put=(ref,value,fmt)=>{const {col,row}=place(ref);const xml=cell(ref,value,fmt);if(!xml)return;if(!rows.has(row))rows.set(row,new Map());rows.get(row).set(col,xml);};
 let cols='',validations='';
 if(tab.columns){
  const given=Array.isArray(typed)?typed:[],last=Math.max(tab.fill,given.length)+1;
  tab.columns.forEach((c,i)=>{
   const letter=colLetter(i);put(letter+'1',c.name,'head');
   for(let r=2;r<=last;r++){const v=c.f?c.f(r):given[r-2]?.[c.key];if(v!==undefined)put(letter+r,v,c.fmt);}
   if(c.choices)validations+=`<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${letter}2:${letter}${Math.max(last,1000)}"><formula1>${esc('"'+c.choices.map(x=>x.replace(/[",]/g,' ')).join(',')+'"')}</formula1></dataValidation>`;
  });
  cols=tab.columns.map((c,i)=>`<col min="${i+1}" max="${i+1}" width="${c.f?22:18}" style="${STYLE[c.fmt]??0}" customWidth="1"/>`).join('');
 }else{
  for(const c of tab.cells)put(c.ref,c.f??c.v,c.fmt);
  for(const [ref,v] of Object.entries(typed||{}))put(ref,v,tab.cells.find(c=>c.ref===ref)?.fmt??(tab.name==='Settings'?'datetime':'number'));
  cols='<col min="1" max="1" width="44" customWidth="1"/><col min="2" max="12" width="18" customWidth="1"/>';
 }
 const data=[...rows.keys()].sort((a,b)=>a-b).map(r=>`<row r="${r}">${[...rows.get(r).keys()].sort((a,b)=>a-b).map(k=>rows.get(r).get(k)).join('')}</row>`).join('');
 const freeze=tab.columns?'<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>':'';
 return XML+`<worksheet xmlns="${NS}">${freeze}${cols?'<cols>'+cols+'</cols>':''}<sheetData>${data}</sheetData>${validations?'<dataValidations>'+validations+'</dataValidations>':''}</worksheet>`;
}

export function sheetXlsx(design,typed={}){
 const tabs=design.tabs;
 const files={
  '[Content_Types].xml':XML+`<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${DOC}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${DOC}.styles+xml"/>${tabs.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="${DOC}.worksheet+xml"/>`).join('')}</Types>`,
  '_rels/.rels':XML+`<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  'xl/workbook.xml':XML+`<workbook xmlns="${NS}" xmlns:r="${REL}"><sheets>${tabs.map((t,i)=>`<sheet name="${esc(t.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`,
  'xl/_rels/workbook.xml.rels':XML+`<Relationships xmlns="${PKG}/relationships">${tabs.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${REL}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${tabs.length+1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
  'xl/styles.xml':styles
 };
 tabs.forEach((t,i)=>{files[`xl/worksheets/sheet${i+1}.xml`]=sheetXML(t,typed[t.name]);});
 return storedZip(files);
}

// Ready for the kit builder: the files to add, one workbook per workflow whose sheet uses a tested design, named as the
// plan names it. Two workflows with one sheet name: the later one carries its workflow id.
export const sheetFiles=decisions=>{const seen=new Set();return sheetsOf(decisions).map(d=>{let n=sheetName(d.file);
 if(seen.has(n.toLowerCase()))n=n.replace(/\.xlsx$/,` (${d.workflow_id}).xlsx`);
 seen.add(n.toLowerCase());
 return {workflow_id:d.workflow_id,name:`workflows/${n}`,bytes:sheetXlsx(d)};
});};
