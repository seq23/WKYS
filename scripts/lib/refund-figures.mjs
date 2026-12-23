// Reads the refund figures a page states and compares each with the one constant (assets/offer-facts.js refundFacts).
// Figures: "$N refund", "less a flat $N", "N hours of purchase" / "N-hour pre-delivery cancellation".
const num=t=>Number(String(t).replace(/[^\d]/g,''));
export const refundFigureProblems=(html,f)=>{const text=html.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');const bad=[];let found=0;
 for(const m of text.matchAll(/\$([\d,]+) refund\b/g)){found++;if(num(m[1])!==f.amountDollars)bad.push(m[0]);}
 for(const m of text.matchAll(/less a flat \$([\d,]+)/g)){found++;if(num(m[1])!==f.feeDollars)bad.push(m[0]);}
 for(const m of text.matchAll(/(\d+)(?: hours? of purchase|[- ]hour pre-delivery cancel)/g)){found++;if(Number(m[1])!==f.cancelHours)bad.push(m[0]);}
 return {found,bad};};
