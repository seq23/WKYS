// Numbers print as text in tiles and a table (never only in a chart), so they read at 320 px and in a screen reader.
// Each number prints first and its source right after it. A number with no source is not shown.
const $=id=>document.getElementById(id);
const fmt=n=>Number(n).toLocaleString([],{maximumFractionDigits:2});
function cell(tag,text){const c=document.createElement(tag);c.textContent=text;return c;}
// A name written "Venture | metric" goes in that venture's own section.
const sections=new Map();
const parts=name=>{const i=name.indexOf('|'),v=i<0?'':name.slice(0,i).trim(),m=i<0?'':name.slice(i+1).trim();return v&&m?[v,m]:null;};
function place(name){
  const [venture,metric]=parts(name)||[];
  if(!venture)return [$('tiles'),name];
  if(!sections.has(venture)){const list=document.createElement('ul');list.className='tiles';$('ventures').append(cell('h3',venture),list);sections.set(venture,list);}
  return [sections.get(venture),metric];
}
async function load(){
  let data;
  try{const r=await fetch('/api/totals',{cache:'no-store'});if(!r.ok)throw new Error(String(r.status));data=await r.json();}
  catch{$('status').textContent='The numbers could not be loaded. Reload the page; if it keeps happening, check the Worker’s logs.';return;}
  const latest=data.latest?.totals||null;
  $('status').textContent=latest?`Updated ${new Date(data.latest.at).toLocaleString()}.`:'No numbers yet: they appear after your first morning run.';
  // Amber when nothing has been posted for 7 days; a time that cannot be read counts as old, never as fresh.
  if(latest&&!(Date.now()-Date.parse(data.latest.at)<7*864e5)){$('stale').textContent='No new numbers for 7 days or more. Ask your AI: “Did my morning run stop, and how do I turn it back on?”';$('stale').hidden=false;}
  const from=data.latest?.sources||{};
  for(const [name,value] of Object.entries(latest||{})){const li=document.createElement('li'),[list,label]=place(name);li.append(cell('span',label));
    if(from[name])li.append(cell('strong',fmt(value)),cell('small','Source: '+from[name]));else li.append(cell('strong','—'),cell('small','Not shown: no source was sent with this number.'));
    list.append(li);}
  const days=Array.isArray(data.days)?data.days:[],names=[...new Set(days.flatMap(d=>Object.keys(d.totals||{})))];
  if(!days.length)return;
  const head=document.createElement('tr');head.append(cell('th','Day'),...names.map(n=>{const th=cell('th',parts(n)?.join(': ')||n);th.scope='col';return th;}));$('days').tHead.append(head);
  for(const d of days){const tr=document.createElement('tr');const th=cell('th',d.day);th.scope='row';tr.append(th,...names.map(n=>{const td=cell('td',d.totals?.[n]==null||!d.sources?.[n]?'—':fmt(d.totals[n]));if(d.sources?.[n])td.title='Source: '+d.sources[n];return td;}));$('days').tBodies[0].append(tr);}
  const srcRow=document.createElement('tr'),sth=cell('th','Source');sth.scope='row';srcRow.append(sth,...names.map(n=>cell('td',days.find(d=>d.sources?.[n])?.sources[n]||'none sent')));$('days').tFoot.append(srcRow);
}
load();
