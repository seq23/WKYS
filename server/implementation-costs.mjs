// Owner-only inputs. Never serialize these objects into customer publication or exported derivatives.
import {need} from './funnel.mjs';
export const COST_CATEGORIES=Object.freeze(['implementation_labor','partners','ai_usage','infrastructure','qa','support_reserve','contingency','blueprint_fulfillment','other_attributable']);
export const MONEY_CAP=Number.MAX_SAFE_INTEGER;
export const validCents=n=>Number.isSafeInteger(n)&&n>=0;
export function validatedMargin(bps){need(Number.isSafeInteger(bps)&&bps>=0&&bps<=9999,400,'Margin policy unavailable or invalid.');return bps;}
export function costCeiling(revenueCents,marginBps){need(validCents(revenueCents),400,'Invalid revenue.');validatedMargin(marginBps);return Number(BigInt(revenueCents)*BigInt(10000-marginBps)/10000n);}
export function minimumPrice(costCents,marginBps){need(validCents(costCents),400,'Invalid costs.');validatedMargin(marginBps);const numerator=BigInt(costCents)*10000n,denominator=BigInt(10000-marginBps),result=(numerator+denominator-1n)/denominator;need(result<=BigInt(MONEY_CAP),400,'Price exceeds safe bounds.');return Number(result);}
export function quoteRecommendation(minimumCents){need(validCents(minimumCents),400,'Invalid quote floor.');const n=BigInt(Math.max(2500000,minimumCents)),round=100000n,rounded=(n+round-1n)/round*round;need(rounded<=BigInt(MONEY_CAP),400,'Quote exceeds safe bounds.');return Number(rounded);}
export function validateCostEvidence(items,{clientId,revision,currency='USD'}={}){
 need(Array.isArray(items)&&items.length>=COST_CATEGORIES.length&&items.length<=180,400,'Nine cost categories need documented evidence.');
 need(typeof clientId==='string'&&clientId.length>=8&&Number.isSafeInteger(revision)&&revision>=0,400,'Cost evidence needs exact client and revision.');
 const groups=new Map(COST_CATEGORIES.map(k=>[k,[]])),dedupe=new Set();
 for(const item of items){need(item&&typeof item==='object'&&!Array.isArray(item)&&groups.has(item.category),400,'Invalid cost category.');
  need(item.client_id===clientId&&item.proposal_revision===revision,400,'Cross-client or stale cost evidence.');
  need(item.currency===currency&&currency==='USD',400,'Non-USD costs must be converted with documented evidence.');
  const identity=String(item.attribution_id||'');need(/^[A-Za-z0-9_.:-]{3,120}$/.test(identity)&&!dedupe.has(identity),400,'Duplicate or absent cost attribution.');dedupe.add(identity);
  need(typeof item.responsible_party==='string'&&item.responsible_party.trim().length>=2&&item.responsible_party.length<=180,400,'Cost responsibility missing.');
  need(/^\d{4}-\d{2}-\d{2}$/.test(item.evidence_date||'')&&!Number.isNaN(Date.parse(item.evidence_date+'T00:00:00Z')),400,'Cost evidence date invalid.');
  need(['quote','invoice','contract','documented_estimate','not_applicable'].includes(item.evidence_status),400,'Cost evidence status invalid.');
  need(typeof item.source==='string'&&item.source.trim().length>=10&&item.source.length<=1500,400,'Cost evidence source/justification absent.');
  need(['high','medium','low','unknown'].includes(item.confidence),400,'Cost confidence invalid.');
  if(item.evidence_status==='not_applicable')need(item.applicable===false&&item.quantity===0&&item.unit_rate_cents===0&&item.total_cents===0&&item.upper_bound_cents===0,400,'Zero requires justified non-applicability.');
  else{need(item.applicable===true&&Number.isSafeInteger(item.quantity)&&item.quantity>0&&validCents(item.unit_rate_cents)&&item.unit_rate_cents>0&&validCents(item.total_cents)&&item.total_cents>0&&validCents(item.upper_bound_cents),400,'Missing/negative/noninteger cost is not zero.');
   const exact=BigInt(item.quantity)*BigInt(item.unit_rate_cents);need(exact<=BigInt(MONEY_CAP)&&BigInt(item.total_cents)===exact&&item.upper_bound_cents>=item.total_cents,400,'Cost arithmetic or upper-bound evidence invalid.');}
  groups.get(item.category).push(item);
 }
 for(const [category,rows] of groups){need(rows.length>0,400,`Missing cost evidence: ${category}`);need(!(rows.some(r=>r.applicable===false)&&rows.some(r=>r.applicable===true)),400,`Conflicting applicability: ${category}`);}
 const total=items.reduce((n,r)=>n+BigInt(r.upper_bound_cents),0n);need(total<=BigInt(MONEY_CAP),400,'Cost total overflow.');
 return Object.freeze({status:'READY',currency,costCents:Number(total),categories:COST_CATEGORIES.length,items:items.length});
}
export function validateCostInput(costs){need(costs&&typeof costs==='object'&&!Array.isArray(costs),400,'Cost evidence missing.');let sum=0n;for(const k of COST_CATEGORIES){need(validCents(costs[k]),400,`Cost evidence missing: ${k}`);sum+=BigInt(costs[k]);}need(sum<=BigInt(MONEY_CAP),400,'Cost total overflow.');return Number(sum);}
