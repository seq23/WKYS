// Strict, deliberately small CSV format. Import only aggregate, reconciled USD cents;
// no customer names, bank credentials, formulas, vendor accounts or raw invoices.
export function parseExpenseCsv(text){
 if(typeof text!=='string'||text.length>32768)throw Error('CSV must be at most 32 KB.');
 const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
 if(lines.shift()!=='month,category,cents,receipt_ref'||!lines.length||lines.length>200)throw Error('Use month,category,cents,receipt_ref; 1–200 rows.');
 const categories=['blueprint_cost','implementation_cost','acquisition'];
 const totals=Object.fromEntries(categories.map(k=>[k,0])),seen=new Set();let month;
 const counts=Object.fromEntries(categories.map(k=>[k,0]));
 for(const line of lines){
  const cols=line.split(',');if(cols.length!==4)throw Error('Use four unquoted columns per row.');
  const [m,k,cents,ref]=cols;
  if(!/^20\d\d-(0[1-9]|1[0-2])$/.test(m)||m>=new Date().toISOString().slice(0,7)||month&&month!==m)throw Error('Use one closed UTC month.');month=m;
  if(!categories.includes(k)||!/^\d{1,13}$/.test(cents)||! /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(ref)||/(?:sk[-_]|secret|password|api.?key)/i.test(ref)||seen.has(ref))throw Error('Invalid category, cents or duplicate/private receipt reference.');
  seen.add(ref);const sum=totals[k]+Number(cents);if(!Number.isSafeInteger(sum)||sum>1_000_000_000_000)throw Error('Expense total exceeds limit.');totals[k]=sum;counts[k]++;
 }
 if(categories.some(k=>counts[k]===0))throw Error('Include all three categories; explicitly use zero for a reconciled zero-cost category.');
 return {month,totals,counts,rows:seen.size};
}

// Each row is the complete invoice-reconciled direct cost of one order, not a delta.
// References remain opaque; no invoice contents, customer details or bank data.
export function parseOrderCostCsv(text,eligible){
 if(typeof text!=='string'||text.length>32768||!Array.isArray(eligible))throw Error('CSV must be at most 32 KB and use the displayed eligible orders.');
 const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);if(lines.shift()!=='order_id,direct_cost_cents,receipt_ref'||!lines.length||lines.length>50)throw Error('Use order_id,direct_cost_cents,receipt_ref; 1–50 rows.');
 const allowed=new Map(eligible.map(x=>[x.order_id,x])),orders=new Set(),refs=new Set();return lines.map(line=>{const a=line.split(',');if(a.length!==3)throw Error('Use three unquoted columns.');const [order_id,cents,evidence_ref]=a;const item=allowed.get(order_id);if(!item||orders.has(order_id)||refs.has(evidence_ref)||!/^\d{1,13}$/.test(cents)||Number(cents)>1_000_000_000_000||! /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(evidence_ref)||/(?:sk[-_]|secret|password|api.?key)/i.test(evidence_ref))throw Error('Unknown/duplicate order, duplicate/private receipt or invalid cost.');orders.add(order_id);refs.add(evidence_ref);return {order_id,direct_cost:Number(cents),evidence_ref,expected:item.evidence_id??null};});
}
