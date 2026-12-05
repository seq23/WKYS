// Explicit, bounded URL attribution; no cookies, storage, visitor IDs, fingerprinting or beacons.
// Attribution is a self-reported navigation hint, never proof of identity, consent or causation.
const keys=['utm_source','utm_medium','utm_campaign','utm_content','utm_term'];
const valueOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(v)&&!/^\d{7,}$/.test(v)&&!/^([0-9a-f]{24,}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(v);
const safePath=v=>typeof v==='string'&&/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/?|questions\/[a-z0-9]+(?:-[a-z0-9]+)*\/|sample-blueprint\/[a-z0-9]+(?:-[a-z0-9]+)*\/?)?$/.test(v)&&v.length<=120&&!/^\/(?:client|founder|fulfillment|portal|assessment-return|marketing-preferences|api)(?:\/|$)/.test(v);
const hostOk=v=>typeof v==='string'&&/^[a-z0-9.-]{1,100}$/.test(v)&&!v.includes('..')&&v.includes('.')&&!/^\d+\.\d+\.\d+\.\d+$/.test(v);
export function readAttribution(href,referrer=''){
 const u=new URL(href),p=u.searchParams,out={};const landing=p.get('spry_landing');if(safePath(landing))out.landing=landing;else if(safePath(u.pathname))out.landing=u.pathname;
 for(const k of keys){const v=p.get(k);if(valueOk(v))out[k]=v;}
 // A referrer is only kept at host level; paths, query strings and fragments are discarded.
 const forwarded=p.get('spry_ref');if(hostOk(forwarded))out.referrer_host=forwarded;else if(referrer){try{const r=new URL(referrer);if(r.origin!==u.origin&&hostOk(r.hostname))out.referrer_host=r.hostname;}catch{}}
 return out;
}
export function forwardAttribution(target,current,referrer=''){
 const from=new URL(current),to=new URL(target,from);if(to.origin!==from.origin||!safePath(to.pathname)||to.pathname===from.pathname)return null;
 const a=readAttribution(current,referrer);if(a.landing&&!to.searchParams.has('spry_landing'))to.searchParams.set('spry_landing',a.landing);
 if(a.referrer_host&&!to.searchParams.has('spry_ref'))to.searchParams.set('spry_ref',a.referrer_host);
 for(const k of keys)if(a[k]&&!to.searchParams.has(k))to.searchParams.set(k,a[k]);return to.href;
}
export function spryAttribution(){return readAttribution(globalThis.location.href,globalThis.document.referrer);}
export function installAttribution(){
 if(globalThis.__spryAttributionInstalled||!globalThis.document)return;globalThis.__spryAttributionInstalled=true;
 document.addEventListener('click',e=>{const a=e.target?.closest?.('a[href]');if(!a||a.hasAttribute('download')||a.href.startsWith('mailto:'))return;try{const u=forwardAttribution(a.href,location.href,document.referrer);if(u)a.href=u;}catch{}},true);
}
export {valueOk,safePath,hostOk};
