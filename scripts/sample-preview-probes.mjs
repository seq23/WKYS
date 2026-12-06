// Word-run probes: proves served text holds no run of 10+ words from a blurred page without storing that text.
// Every 8-word run starting at every 3rd word of the later pages is hashed (12 hex chars); runs that also appear on
// a readable page are left out. Any copied run of 10 or more consecutive words contains at least one probe.
import {createHash} from 'node:crypto';
export const RUN=8,STRIDE=3;
export const words=s=>String(s).toLowerCase().replace(/&[a-z]+;|&#\d+;/g,' ').replace(/<[^>]*>/g,' ').match(/[a-z0-9$%]+(?:[.,'’-][a-z0-9$%]+)*/g)||[];
const h=s=>createHash('sha256').update(s).digest('hex').slice(0,12);
export function runs(s,stride=1){const w=words(s),out=[];for(let i=0;i+RUN<=w.length;i+=stride)out.push(w.slice(i,i+RUN).join(' '));return out;}
export function probeHashes(laterPages,readableText){const shared=new Set(runs(readableText));return [...new Set(laterPages.flatMap(t=>runs(t,STRIDE)).filter(r=>!shared.has(r)).map(h))].sort();}
export function leaks(text,probes){const set=new Set(probes);return runs(text).filter(r=>set.has(h(r)));}
