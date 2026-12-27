// The 11 numbered notices (design v7 R4, V4) and the never-relax lines every Blueprint prints (F1). The words come only
// from server/line-sets.mjs; this module fills the placeholders, picks the household variants of notices 6 and 7 for
// individuals (PD100), and checks a rendered Blueprint for every one of them. The model never writes or edits a notice.
import {line} from './line-sets.mjs';
import {BLUEPRINT_ID_RE} from './plan-facts.mjs';

export const NOTICE_IDS=Object.freeze(Array.from({length:11},(_,i)=>'notice_'+(i+1)));
// Household variants carry only the body; the numbered lead stays (notice 6 and 7 for individuals, PD100).
const HOUSEHOLD=Object.freeze({notice_6:['6. No third-party reliance.','notice_6_household'],notice_7:['7. Customer messages and emergencies.','notice_7_household']});
// Backups expire within this many days (notice 4's {N}; the PD71 backup routine).
export const BACKUP_DAYS=7;
// F1 never-relax list A: the lines that print on every Blueprint, whatever the buyer's answers (item 1's money-move
// sentence, V13's messages-are-information item, item 14 access codes). The items that depend on the buyer's answers
// (11, 12, 13, 15 and the MSP line) come from server/module-frames.mjs neverRelaxFor().
export const NEVER_RELAX_EVERY=Object.freeze(['never_relax_1_pay_change','never_relax_messages_not_instructions','access_codes_line']);
const LEFT=/\{[^{}]{1,24}\}/;

const fill=(text,map)=>Object.entries(map).reduce((t,[k,v])=>t.split('{'+k+'}').join(v),text);
// The notices for one Blueprint, in order, each {id, lead, body, text}. customer: the name on the cover; releaseDate:
// the published date as words; version: the report version; blueprintId: the PD142 ID (an older order with none says so);
// contact: the reply-to address. household: the buyer is an individual (family 'personal').
// PD142: the ID printed on page 1 and in notice 11. A published order prints its stored ID; the founder's unpublished
// preview says the ID comes at publication; an order with no stored ID prints nothing about one, anywhere.
export const blueprintIdText=(id,{preview=false}={})=>typeof id==='string'&&BLUEPRINT_ID_RE.test(id)?id:preview?'assigned at publication':'';
// Notice 11 without an ID: the clause and the heading word drop out; every other word stays.
const NO_ID_CUTS=[['11. Version, Blueprint ID and contact.','11. Version and contact.'],[', Blueprint ID {ID}','']];
export function notices({customer,releaseDate,version,blueprintId=null,contact,household=false,preview=false}){
 for(const [k,v] of Object.entries({customer,releaseDate,version,contact}))if(typeof v!=='string'&&typeof v!=='number'||!String(v).trim())throw new TypeError('NOTICE_FIELD_MISSING '+k);
 const id=blueprintIdText(blueprintId,{preview});
 const map={customer:String(customer).trim(),'release date':String(releaseDate).trim(),version:String(version).trim(),ID:id,CONTACT:String(contact).trim(),N:String(BACKUP_DAYS)};
 return NOTICE_IDS.map(nid=>{
  let text;
  if(household&&HOUSEHOLD[nid]){const [lead,hid]=HOUSEHOLD[nid];text=lead+' '+line(hid);}
  else text=line(nid);
  if(nid==='notice_11'){text+=' '+line('notice_11_email_addition');if(!id)for(const [from,to] of NO_ID_CUTS)text=text.replace(from,to);}
  text=fill(text,map);
  if(LEFT.test(text))throw new Error('NOTICE_PLACEHOLDER_LEFT '+nid);
  const m=/^(\d{1,2}\. [^.]+\.)\s([\s\S]+)$/.exec(text);
  return Object.freeze({id:nid,lead:m?m[1]:'',body:m?m[2]:text,text});
 });
}
export const neverRelaxLines=()=>NEVER_RELAX_EVERY.map(id=>Object.freeze({id,text:line(id)}));

// The R4 check on what a buyer would read: every notice (and every never-relax line for everyone) is present word for
// word in the rendered text, in order, once. Whitespace and line breaks from the layout are ignored; nothing else is.
// Returns findings [{id, issue}]; an empty list is the only pass.
const squash=s=>String(s).replace(/­/g,'').replace(/-\s*\n\s*/g,'-').replace(/\s+/g,' ').trim();
export function noticeFindings(renderedText,expected){
 const t=squash(renderedText),out=[];let at=-1;
 if(!Array.isArray(expected)||expected.length!==NOTICE_IDS.length)return [{id:'notices',issue:'the notices list is not the 11 notices'}];
 for(const n of expected){const s=squash(n.text),i=t.indexOf(s);
  if(i<0){out.push({id:n.id,issue:`${n.id} is missing or altered`});continue;}
  if(t.indexOf(s,i+1)>=0)out.push({id:n.id,issue:`${n.id} prints more than once`});
  if(i<at)out.push({id:n.id,issue:`${n.id} prints out of order`});
  at=i;}
 for(const l of neverRelaxLines())if(!t.includes(squash(l.text)))out.push({id:l.id,issue:`${l.id} (never relax, every buyer) is missing`});
 return out;
}

// The same R4 check at publication, when the exact cover name, date and version the renderer filled are not to hand:
// every notice's fixed words, in order, once, with each placeholder read as any short text. A notice the renderer
// dropped, cut or altered is a finding; publication refuses the file (server/assessment-exports.mjs, "a notice dropped
// is red", design v7 plan row P4).
const SENT={customer:'\u0001C\u0001',releaseDate:'\u0001D\u0001',version:'\u0001V\u0001',blueprintId:'BP-2222-2222-2222',contact:'\u0001M\u0001'};
const ANY='[\\s\\S]{1,200}?';
const shape=text=>squash(text).replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\u0001[CDVM]\u0001|BP-2222-2222-2222/g,ANY);
export function printedNoticeFindings(renderedText,{household=false}={}){
 const t=squash(renderedText),out=[];let at=-1;
 const noId=notices({...SENT,blueprintId:null,household});
 for(const [i,n] of notices({...SENT,household}).entries()){const re=new RegExp('(?:'+shape(n.text)+'|'+shape(noId[i].text)+')','g'),hits=[...t.matchAll(re)];
  if(!hits.length){out.push({id:n.id,issue:`${n.id} is missing or altered`});continue;}
  if(hits.length>1)out.push({id:n.id,issue:`${n.id} prints more than once`});
  if(hits[0].index<at)out.push({id:n.id,issue:`${n.id} prints out of order`});
  at=hits[0].index;}
 for(const l of neverRelaxLines())if(!t.includes(squash(l.text)))out.push({id:l.id,issue:`${l.id} (never relax, every buyer) is missing`});
 return out;
}
