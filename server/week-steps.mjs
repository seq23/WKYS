// The week-by-week plan arrives as one paragraph per week. This reads the shape the text already has (its sentences, and the
// numbered steps where the writer numbered them) so the page can set it as lines a person can follow and tick. It only cuts
// the text; it never adds, drops or rewords a word, and it decides nothing about what a sentence means.
const SENTENCES=new Intl.Segmenter('en',{granularity:'sentence'});
// A full stop that does not end a sentence, or one inside a bracket or a quoted formula: the piece stays with what follows.
const ABBREVIATION=/\b(?:Mr|Mrs|Ms|Dr|Prof|Jr|Sr|St|vs|etc|e\.g|i\.e|approx)\.\s*$/;
const count=(text,char)=>text.split(char).length-1;
const open=text=>count(text,'(')>count(text,')')||count(text,'“')>count(text,'”')||count(text,'"')%2===1;

export function sentences(text){
 const out=[];let held='';
 for(const {segment} of SENTENCES.segment(String(text??''))){
  held+=segment;
  if(ABBREVIATION.test(held)||open(held))continue;
  if(held.trim())out.push(held.trim());
  held='';
 }
 if(held.trim())out.push(held.trim());
 return out;
}

// Where numbered steps start: "Step 1:" / "Step 1, Monday:", or "1 check…; 2 create…" (three or more), at the start of the
// text or of a line, or after a sentence, colon or semicolon, and counting up from 1. Anything else ("4 pm", "3.5 hours") is prose.
const MARKERS=[[/(?<=^|[.:;]\s|\n)Step (\d{1,2})(?=[,:])/g,1],[/(?<=^|[.:;]\s|\n)(\d{1,2})[.)]? (?=[A-Za-z])/g,3]];
function stepStarts(text){
 for(const [pattern,least] of MARKERS){
  const at=[];
  for(const m of text.matchAll(pattern))if(Number(m[1])===at.length+1)at.push(m.index);
  if(at.length>=least)return at;
 }
 return [];
}

const DONE=/^(?:(?:this week|the week) is |you are )?done (?:when|means)\b/i;

// The last step. Written one to a line (the shape the writer is asked for), it is its line and the formula lines under it;
// in a paragraph it ends with its first sentence. What follows belongs to the week, not to that step.
function lastStep(text,ownLine){
 if(!ownLine){const [first,...rest]=sentences(text);return [first,rest];}
 const [first,...after]=text.split('\n');
 const plain=after.findIndex(x=>!x.startsWith('=')),formulas=plain<0?after.length:plain;
 return [[first,...after.slice(0,formulas)].join('\n'),after.slice(formulas).flatMap(sentences)];
}

// {lead, steps, rest, done}: lead and rest are plain lines, steps are the writer's numbered steps, done is the closing
// "Done when…" sentence when the week has one. Read in that order, they are the whole text.
export function weekParts(text){
 const lines=String(text??'').split(/\s*¶\s*|\\n|\n+/).map(x=>x.trim()).filter(Boolean);
 const last=lines.length?sentences(lines.at(-1)):[];
 const done=last.length&&DONE.test(last.at(-1))?last.pop():'';
 if(done){if(last.length)lines[lines.length-1]=lines.at(-1).slice(0,lines.at(-1).lastIndexOf(done)).trim();else lines.pop();}
 const body=lines.join('\n');
 const starts=stepStarts(body);
 if(!starts.length)return {lead:lines.flatMap(sentences),steps:[],rest:[],done};
 const steps=starts.map((from,i)=>body.slice(from,starts[i+1]).trim().replace(/;$/,''));
 const [final,rest]=lastStep(steps.pop(),body[starts.at(-1)-1]==='\n'||(starts.at(-1)===0&&body.includes('\n')));
 return {lead:sentences(body.slice(0,starts[0])),steps:[...steps,final],rest,done};
}
