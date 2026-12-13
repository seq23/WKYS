// Numbers print as text in tiles and a table (never only in a chart), so they read at 320 px and in a screen reader.
const $=id=>document.getElementById(id);
const fmt=n=>Number(n).toLocaleString([],{maximumFractionDigits:2});
function cell(tag,text){const c=document.createElement(tag);c.textContent=text;return c;}
async function load(){
  let data;
  try{const r=await fetch('/api/totals',{cache:'no-store'});if(!r.ok)throw new Error(String(r.status));data=await r.json();}
  catch{$('status').textContent='The numbers could not be loaded. Reload the page; if it keeps happening, check the Worker’s logs.';return;}
  const latest=data.latest?.totals||null;
  $('status').textContent=latest?`Updated ${new Date(data.latest.at).toLocaleString()}.`:'No numbers yet: they appear after your first morning run.';
  for(const [name,value] of Object.entries(latest||{})){const li=document.createElement('li');li.append(cell('span',name),cell('strong',fmt(value)));$('tiles').append(li);}
  const days=Array.isArray(data.days)?data.days:[],names=[...new Set(days.flatMap(d=>Object.keys(d.totals||{})))];
  if(!days.length)return;
  const head=document.createElement('tr');head.append(cell('th','Day'),...names.map(n=>{const th=cell('th',n);th.scope='col';return th;}));$('days').tHead.append(head);
  for(const d of days){const tr=document.createElement('tr');const th=cell('th',d.day);th.scope='row';tr.append(th,...names.map(n=>cell('td',d.totals?.[n]==null?'—':fmt(d.totals[n]))));$('days').tBodies[0].append(tr);}
}
load();
