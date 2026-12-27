// A recommended tool we have no record of becomes a normal evidence row (provenance version 5), so the writer can cite it, the
// totals can count its price and the reviewer can check it. Only picks the live search confirmed on the vendor's own page get one.
import {hash} from './commercial.mjs';
import {officialURL,explicitPriceLines,explicitCapabilityLines} from './assessment-research.mjs';
import {validateModelInput} from './assessment-qa.mjs';
import {vendorOwnSite} from './live-tool-research.mjs';
import {priceListEntry} from './vendor-prices.mjs';

export const LIVE_CHECK='live_tool_check';
const ROWS_MAX=15;
// spry_save_assessment_research returns nothing above 100,000 bytes; its own text form is a little longer than ours.
const SNAPSHOT_BYTES=98000;
const bytes=rows=>new TextEncoder().encode(JSON.stringify(rows)).length;
const NAME=/^[A-Za-z][A-Za-z0-9 .&+-]{2,79}$/;
const DOLLARS=/\bUSD\b|\p{Sc}/iu;

export function liveCheckIdentity(row){
 const p=row?.provenance,u=officialURL(row?.source_url);
 return !!u&&p?.version===5&&p.source_type===LIVE_CHECK&&p.retrieval_provider==='gemini_grounded'&&p.origin===u.origin&&NAME.test(row.product||'')&&vendorOwnSite(u.hostname.replace(/^www\./,''),row.product)&&Number.isFinite(Date.parse(row.checked_at));
}

// Vendor and model text reaches the writer only if it passes the same check as any other research fragment.
function safeLine(line){
 if(line.length<3||line.length>240)return false;
 try{validateModelInput({},[{excerpt:line}]);return true;}catch{return false;}
}

// One dollar figure per record, the confirmed one: everything else is dropped if it mentions money, so it can never be counted.
function priceLine(item){
 if(item.is_estimate!==false||!item.price_usd||!item.price_unit)return '';
 const plan=/^[A-Za-z][A-Za-z +-]{0,30}$/.test(item.plan)?' '+item.plan.replace(/\s*\bplan$/i,'')+' plan':'';
 const amount=Number.isInteger(item.price_usd)?String(item.price_usd):item.price_usd.toFixed(2);
 const basis=item.price_unit==='one_time'?'one-time':item.price_unit!=='month'?'per '+item.price_unit:item.per_seat?'per month per seat':'per month';
 const line=`${item.pick}${plan}: USD ${amount} ${basis}`;
 return explicitPriceLines(line).length===1&&safeLine(line)?line:'';
}

function evidenceText(item){
 const name=item.pick;
 const head=[`${name} checked live on ${item.checked_date} on the vendor's page: ${item.source_url}`,
  `${name} is a product not on our own list; this record comes from a live check of the vendor's page, not from our dated price list.`];
 const does=item.does.map(d=>`${name} vendor page says it offers ${d.replace(/[.\s]+$/,'')}`).filter(l=>!DOLLARS.test(l)&&explicitCapabilityLines(l).length===1);
 const data=item.business_data_controls
  ?`${name} business plan with data controls, as the vendor page states: ${item.business_data_controls.replace(/[.\s]+$/,'')}.`
  :`Business data controls are not confirmed for ${name}: use synthetic data until the vendor's data settings page is checked.`;
 const phone=item.phone_app?`${name} has a phone app.`:`No phone app was confirmed for ${name}.`;
 const price=priceLine(item);
 // The excerpt the writer reads is 1200 characters: price, data controls and phone go first, "does" lines give way.
 const lines=[...head,...(price?[price]:[]),...[data,phone,...does].filter(l=>!DOLLARS.test(l))].filter(safeLine);
 while(lines.length&&lines.join('\n').length>1200)lines.pop();
 return lines.join('\n');
}

export async function liveToolRows(items,now=Date.now()){
 const rows=new Map();
 for(const item of items){
  if(!item?.outside||!item.confirmed)continue;
  const product=item.pick.trim(),key=product.toLowerCase();
  if(rows.has(key))continue;
  let url;try{url=new URL(item.source_url);}catch{continue;}
  url.search='';url.hash='';
  const evidence=evidenceText({...item,pick:product,source_url:url.href});
  const row={product,source_url:url.href,evidence,evidence_hash:await hash(evidence),checked_at:new Date(now).toISOString(),provenance:{version:5,source_type:LIVE_CHECK,retrieval_provider:'gemini_grounded',origin:url.origin}};
  // The name and source lines must both have survived, and the record must hold up like any other.
  if(liveCheckIdentity(row)&&evidence.includes(url.href)&&evidence.length>100&&evidence.length<=1200)rows.set(key,row);
 }
 return [...rows.values()].slice(0,ROWS_MAX);
}

// The rows the research already holds, plus one per confirmed outside pick, within the fifteen an order stores.
export async function withLiveTools(rows,items,now=Date.now()){
 // The price list reads "QuickBooks" for "QuickBooks Online": one product, one record, or publication refuses the snapshot.
 const name=product=>(priceListEntry(product)?.product||product).toLowerCase();
 const held=new Set(rows.map(r=>name(r.product)));
 // A stored snapshot holds one record per vendor site (our own price-list rows aside); a second one would stop the Blueprint publishing.
 const sites=new Set(rows.filter(r=>r.provenance?.source_type!=='dated_price_list').map(r=>new URL(r.source_url).origin));
 const outside=[];
 for(const r of await liveToolRows(items||[],now)){
  if(held.has(name(r.product))||sites.has(r.provenance.origin))continue;
  // The database refuses a snapshot over its byte limit and the paid Blueprint would stop: a record that does not fit is left out.
  if(bytes([...rows.slice(0,ROWS_MAX-outside.length-1),...outside,r])>SNAPSHOT_BYTES)continue;
  sites.add(r.provenance.origin);outside.push(r);
 }
 return outside.length?[...rows.slice(0,ROWS_MAX-outside.length),...outside]:rows;
}
