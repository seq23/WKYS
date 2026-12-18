// Numbers print as text in tiles and a table (never only in a chart), so they read at 320 px and in a screen reader.
// Each number prints first and its source right after it. A number with no source is not shown.
const $=id=>document.getElementById(id);
const fmt=n=>Number(n).toLocaleString([],{maximumFractionDigits:2});
function cell(tag,text){const c=document.createElement(tag);c.textContent=text;return c;}
async function load(){
  let data;
  try{const r=await fetch('/api/totals',{cache:'no-store'});if(!r.ok)throw new Error(String(r.status));data=await r.json();}
  catch{$('status').textContent='The numbers could not be loaded. Reload the page; if it keeps happening, check the Worker’s logs.';return;}
  const latest=data.latest?.totals||null;
  $('status').textContent=latest?`Updated ${new Date(data.latest.at).toLocaleString()}.`:'No numbers yet: they appear after your first morning run.';
  const from=data.latest?.sources||{};
  for(const [name,value] of Object.entries(latest||{})){const li=document.createElement('li');li.append(cell('span',name));
    if(from[name])li.append(cell('strong',fmt(value)),cell('small','Source: '+from[name]));else li.append(cell('strong','—'),cell('small','Not shown: no source was sent with this number.'));
    $('tiles').append(li);}
  const days=Array.isArray(data.days)?data.days:[],names=[...new Set(days.flatMap(d=>Object.keys(d.totals||{})))];
  if(!days.length)return;
  const head=document.createElement('tr');head.append(cell('th','Day'),...names.map(n=>{const th=cell('th',n);th.scope='col';return th;}));$('days').tHead.append(head);
  for(const d of days){const tr=document.createElement('tr');const th=cell('th',d.day);th.scope='row';tr.append(th,...names.map(n=>{const td=cell('td',d.totals?.[n]==null||!d.sources?.[n]?'—':fmt(d.totals[n]));if(d.sources?.[n])td.title='Source: '+d.sources[n];return td;}));$('days').tBodies[0].append(tr);}
  const srcRow=document.createElement('tr'),sth=cell('th','Source');sth.scope='row';srcRow.append(sth,...names.map(n=>cell('td',days.find(d=>d.sources?.[n])?.sources[n]||'none sent')));$('days').tFoot.append(srcRow);
}
load();
