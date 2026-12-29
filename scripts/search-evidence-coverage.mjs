// Search Loop indexed is the engine-managed page count, not total sitewide index coverage.
export function sitewideCoverageNote(snapshot) {
 const counts=snapshot?.counts, total=snapshot?.sitemap_total, date=snapshot?.collected_at;
 const names=['indexed','discovered','crawled-not-indexed','unknown'];
 if(!counts||!Number.isInteger(total)||total<=0||typeof date!=='string'||!Number.isFinite(Date.parse(date))||names.some(n=>!Number.isInteger(counts[n]??0)||(counts[n]??0)<0)||names.reduce((n,k)=>n+(counts[k]??0),0)!==total) return 'Sitewide sitemap coverage: not read (current URL Inspection snapshot unavailable). Weekly indexed counts only Search Loop-managed pages.';
 return `Sitewide sitemap coverage (snapshot ${date.slice(0,10)}): ${counts.indexed??0}/${total} indexed; ${counts.discovered??0} discovered; ${counts['crawled-not-indexed']??0} crawled-not-indexed; ${counts.unknown??0} unknown. Weekly indexed counts only Search Loop-managed pages.`;
}
