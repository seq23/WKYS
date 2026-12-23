// "Not a real flag" key (her ask, c1qnmy, 22 Dec 2026). Pure, no DOM: the founder page uses it to show which flags are already
// marked, and server/not-a-flag.mjs uses it to store and group the marks. The same flag on two orders gets the same key:
// kind, section, and the text with digits folded, so "held 5 days" and "held 9 days" are one flag.
const fnv=s=>{let h=0x811c9dc5;for(const ch of String(s)){h^=ch.codePointAt(0);h=Math.imul(h,0x01000193)>>>0;}return h.toString(16).padStart(8,'0');};
const norm=s=>String(s??'').toLowerCase().replace(/\d+/g,'#').replace(/[^a-z#\s]/g,' ').replace(/\s+/g,' ').trim();
const slug=s=>norm(s).replace(/#/g,'n').replace(/\s/g,'-').slice(0,40)||'general';
export const flagKey=({kind,where,text})=>`${String(kind).replace(/[^a-z_]/g,'')}:${slug(where)}:${fnv(norm(text))}`.slice(0,120);
