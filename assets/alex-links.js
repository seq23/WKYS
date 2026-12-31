// Alex answers are plain text. The pages he may point to (the only ones his facts name) are turned into real links here,
// built as DOM nodes (never as markup), so a model answer can never inject markup or a link to anywhere else.
export const ALEX_LINK_PATHS=Object.freeze(['/blueprint','/refund-policy','/privacy','/sample-blueprint','/solutions','/free-ai-tools','/ai-for-medical-practices','/agency-ai-assessment-vs-ai-blueprint']);
// Or one of the site's own free guides (/directory/<name>/); the server has already checked that the guide exists.
const pattern=new RegExp('(?<![\\w/.-])('+[...ALEX_LINK_PATHS.map(p=>p.replace(/[/-]/g,'\\$&')),'\\/directory\\/[a-z0-9-]+\\/?'].join('|')+')(?![\\w/-])','g');
export function linkAlexPaths(el){
 const text=el.textContent,parts=[];let last=0;
 for(const m of text.matchAll(pattern)){
  if(m.index>last)parts.push(document.createTextNode(text.slice(last,m.index)));
  const a=document.createElement('a');a.href=m[1];
  // A guide reads as its name, not as an address.
  a.textContent=m[1]==='/agency-ai-assessment-vs-ai-blueprint'?'agency comparison':m[1].startsWith('/directory/')?m[1].split('/')[2].replace(/-/g,' ').replace(/\b(?:ai|pi|hvac|crm|hr|cpa|faq|roi)\b/g,x=>x.toUpperCase()):m[1];parts.push(a);last=m.index+m[1].length;
 }
 if(!parts.length)return el;
 if(last<text.length)parts.push(document.createTextNode(text.slice(last)));
 el.replaceChildren(...parts);return el;
}
