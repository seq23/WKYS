// Post-purchase $100 peer referral code engine + branded executive email layout.
// Never discloses how Blueprints are made; never blocks Blueprint delivery if Stripe promo creation fails.
import {remote,rest,uuid} from './funnel.mjs';
import {REPLY_TO} from './contact.mjs';

export const REFERRAL_DISCOUNT_CENTS=10000;
export const REFERRAL_BLUEPRINT_AMOUNT_CENTS=140000;
export const REFERRAL_MAX_REDEMPTIONS=3;
export const REFERRAL_TTL_DAYS=60;
export const REFERRAL_CODE_RE=/^SPRY-[A-Z0-9]{6}$/;
export const GIFT150_CODE='GIFT150';
export const GIFT150_DISCOUNT_CENTS=15000;
export const GIFT150_BLUEPRINT_AMOUNT_CENTS=135000;
// Her ask 20 Dec 2026: "make GIFT150 a code that runs permanently so i can just offer 10% off to who i want when iw ant
// indefinitely". No end date here, in the database or in Stripe (a new 10% coupon with no redeem_by; the old code is off).
export const GIFT150_EXPIRES_AT=null;
export const GIFT150_STRIPE_PROMO_TEST='promo_1UosOZKA44z1DaYEYDxHzmkW';
export const GIFT150_STRIPE_PROMO_LIVE='promo_1UosPUK78yHPHllJn25ZYM5y';
export const gift150StripePromoId=live=>live?GIFT150_STRIPE_PROMO_LIVE:GIFT150_STRIPE_PROMO_TEST;
// Retired 28 Dec 2026: a one-off tied to a moment on X. Set to false to bring it back; the code, its price and
// its Stripe ids stay, so an order that already holds it still prices and settles as before.
export const CHARLESTON100_RETIRED=true;
export const CHARLESTON100_CODE='CHARLESTON100';
export const CHARLESTON100_DISCOUNT_CENTS=10000;
export const CHARLESTON100_BLUEPRINT_AMOUNT_CENTS=140000;
export const CHARLESTON100_STRIPE_PROMO_TEST='promo_1UkhY1KA44z1DaYEAxoUgKKJ';
export const CHARLESTON100_STRIPE_PROMO_LIVE='promo_1UkhY2K78yHPHllJ3d7WzY9Q';
export const isPublicPromoCode=code=>code===GIFT150_CODE||code===CHARLESTON100_CODE;
export const publicPromoStripePromoId=(code,live)=>code===CHARLESTON100_CODE?(live?CHARLESTON100_STRIPE_PROMO_LIVE:CHARLESTON100_STRIPE_PROMO_TEST):gift150StripePromoId(live);
export const DEFAULT_PHYSICAL_ADDRESS='Redwood Reserve Holdings LLC d/b/a Spry Labs · 3055 Lombard St #471024, San Francisco, CA 94147';
export const POST_PURCHASE_DRIP_KINDS=new Set([
  'assessment_welcome',
  'intake_reminder',
  'intake_received',
  'blueprint_in_review',
  'blueprint_ready',
  'blueprint_momentum_check',
]);

const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ORIGIN='https://wekeepyouspry.com';
const one=async(call,table,query)=>(await rest(call,table,{...query,limit:'1'}))?.[0];

export function normalizeReferralCode(raw){
  if(typeof raw!=='string')return '';
  const cleaned=raw.trim().toUpperCase();
  return REFERRAL_CODE_RE.test(cleaned)?cleaned:'';
}

export function generateReferralCode(){
  const bytes=new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out='SPRY-';
  for(let i=0;i<6;i++)out+=ALPHABET[bytes[i]%ALPHABET.length];
  return out;
}

export function isReferralEligibleOrder(order){
  if(!order||order.kind!=='assessment'||order.status!=='paid')return false;
  if(order.comped_code||order.blueprint_test_promotion_id)return false;
  const amount=Number(order.amount??order.amount_cents);
  return Number.isSafeInteger(amount)&&amount>=100000;
}

function stripeKey(env){
  const key=env?.SPRY_STRIPE_SECRET||env?.SPRY_STRIPE_SECRET_KEY||'';
  return /^(sk|rk)_(live|test)_[A-Za-z0-9_]+$/.test(key)?key:'';
}

async function createStripeReferralPromo(key,code,expiresUnix,orderId,request=remote){
  const headers={Authorization:'Bearer '+key,'Content-Type':'application/x-www-form-urlencoded'};
  const couponBody=new URLSearchParams({
    amount_off:String(REFERRAL_DISCOUNT_CENTS),
    currency:'usd',
    duration:'once',
    name:'SPRY Peer Referral ($100 Off)',
    'metadata[source_order_id]':orderId,
    'metadata[referral_code]':code,
  });
  const coupon=await request('https://api.stripe.com/v1/coupons',{
    method:'POST',
    headers:{...headers,'Idempotency-Key':'spry-ref-coupon-'+orderId},
    body:couponBody,
  });
  if(!coupon?.id)return {stripe_coupon_id:null,stripe_promo_id:null};
  const promoBody=new URLSearchParams({
    'promotion[type]':'coupon',
    'promotion[coupon]':coupon.id,
    code,
    active:'true',
    max_redemptions:String(REFERRAL_MAX_REDEMPTIONS),
    expires_at:String(expiresUnix),
    'metadata[source_order_id]':orderId,
    'metadata[referral_code]':code,
  });
  const promo=await request('https://api.stripe.com/v1/promotion_codes',{
    method:'POST',
    headers:{...headers,'Idempotency-Key':'spry-ref-promo-'+orderId},
    body:promoBody,
  });
  return {stripe_coupon_id:coupon.id,stripe_promo_id:promo?.id||null};
}

export async function ensureReferralCode(env,call,order,contactEmail=null,request=remote){
  if(!isReferralEligibleOrder(order)||!uuid.test(order.id||''))return null;
  const existing=await one(call,'spry_referral_codes',{source_order_id:'eq.'+order.id});
  if(existing?.code)return existing;

  let sourceEmail=(contactEmail||order.source_email||'').trim().toLowerCase();
  if(!sourceEmail&&uuid.test(order.contact_id||'')){
    const contact=await one(call,'spry_contacts',{id:'eq.'+order.contact_id});
    sourceEmail=(contact?.email||'').trim().toLowerCase();
  }
  if(!sourceEmail||!uuid.test(order.contact_id||''))return null;

  const code=generateReferralCode();
  const expiresAtDate=new Date(Date.now()+REFERRAL_TTL_DAYS*86400000);
  const expiresAt=expiresAtDate.toISOString();
  const expiresUnix=Math.floor(expiresAtDate.getTime()/1000);

  let stripeIds={stripe_coupon_id:null,stripe_promo_id:null};
  const key=stripeKey(env);
  if(key){
    try{
      stripeIds=await createStripeReferralPromo(key,code,expiresUnix,order.id,request);
    }catch{
      // Gracefully persist DB row even if Stripe promo creation fails so Blueprint delivery never blocks.
      stripeIds={stripe_coupon_id:null,stripe_promo_id:null};
    }
  }

  try{
    const inserted=await rest(call,'spry_referral_codes',{},'POST',{
      source_order_id:order.id,
      source_contact_id:order.contact_id,
      source_email:sourceEmail,
      code,
      stripe_coupon_id:stripeIds.stripe_coupon_id,
      stripe_promo_id:stripeIds.stripe_promo_id,
      discount_cents:REFERRAL_DISCOUNT_CENTS,
      max_redemptions:REFERRAL_MAX_REDEMPTIONS,
      expires_at:expiresAt,
      active:true,
    });
    if(inserted?.[0]?.code)return inserted[0];
  }catch{
    const race=await one(call,'spry_referral_codes',{source_order_id:'eq.'+order.id});
    if(race?.code)return race;
  }
  return null;
}

export async function validateReferralCode(call,code,buyerEmail,now=Date.now()){
  const normalized=normalizeReferralCode(code);
  if(!normalized)return {ok:false,reason:'INVALID_FORMAT'};
  const row=await one(call,'spry_referral_codes',{code:'eq.'+normalized});
  if(!row)return {ok:false,reason:'NOT_FOUND'};
  if(row.active!==true)return {ok:false,reason:'INACTIVE'};
  const exp=Date.parse(row.expires_at||'');
  if(!Number.isFinite(exp)||exp<=now)return {ok:false,reason:'EXPIRED'};
  if(Number(row.redemptions_used)>=Number(row.max_redemptions))return {ok:false,reason:'EXHAUSTED'};
  const buyer=(buyerEmail||'').trim().toLowerCase();
  const source=(row.source_email||'').trim().toLowerCase();
  if(buyer&&source&&buyer===source)return {ok:false,reason:'SELF_REFERRAL'};
  return {ok:true,row};
}

export function validatePublicPromoCode(code,now=Date.now()){
  if(typeof code!=='string')return {ok:false,reason:'INVALID_FORMAT'};
  const normalized=code.trim().toUpperCase();
  if(normalized===CHARLESTON100_CODE){
    if(CHARLESTON100_RETIRED)return {ok:false,reason:'RETIRED',message:'The code CHARLESTON100 has ended. Nothing was charged. Remove the code and press the button again, or email hello@wekeepyouspry.com.'};
    return {
      ok:true,
      kind:'public_promo',
      code:CHARLESTON100_CODE,
      discount_cents:CHARLESTON100_DISCOUNT_CENTS,
      amount_cents:CHARLESTON100_BLUEPRINT_AMOUNT_CENTS,
      expires_at:null,
    };
  }
  if(normalized!==GIFT150_CODE)return {ok:false,reason:'NOT_FOUND'};
  return {
    ok:true,
    kind:'public_promo',
    code:GIFT150_CODE,
    discount_cents:GIFT150_DISCOUNT_CENTS,
    amount_cents:GIFT150_BLUEPRINT_AMOUNT_CENTS,
    expires_at:GIFT150_EXPIRES_AT,
  };
}

export async function resolveBlueprintPromoDiscount(call,rawCode,buyerEmail,now=Date.now()){
  const cleaned=typeof rawCode==='string'?rawCode.trim().toUpperCase():'';
  if(!cleaned)return {ok:false,reason:'EMPTY'};
  if(isPublicPromoCode(cleaned))return validatePublicPromoCode(cleaned,now);
  const res=await validateReferralCode(call,cleaned,buyerEmail,now);
  if(!res.ok)return res;
  return {
    ok:true,
    kind:'referral',
    code:res.row.code,
    discount_cents:Number(res.row.discount_cents)||REFERRAL_DISCOUNT_CENTS,
    amount_cents:150000-(Number(res.row.discount_cents)||REFERRAL_DISCOUNT_CENTS),
    row:res.row,
  };
}

// Her ask 20 Dec 2026: the gift code "needs to be in the P.S. of every email we send". One lookup for every sender:
// the buyer's latest paid Blueprint order gives the code. A failed read returns no P.S. and never holds an email.
export async function buyerGiftPs(env,call,contactId,email=null,request=remote){
  try{
    if(!uuid.test(contactId||''))return {text:'',html:''};
    const o=(await rest(call,'spry_orders',{contact_id:'eq.'+contactId,kind:'eq.assessment',status:'eq.paid',order:'paid_at.desc,id.desc',limit:'1'}))?.[0];
    const row=o?await ensureReferralCode(env,call,o,email,request):null;
    return row?.code?formatReferralBlock(row.code):{text:'',html:''};
  }catch{console.warn('WKYS_REFERRAL_UNREADABLE');return {text:'',html:''};}
}

export function formatReferralBlock(code){
  const normalized=normalizeReferralCode(code);
  if(!normalized)return {text:'',html:''};
  const shareUrl=`${ORIGIN}/blueprint?ref=${encodeURIComponent(normalized)}`;
  const text=`P.S. Share with a friend or colleague ($100 off): Give up to 3 peers $100 off their own SPRY AI Blueprint with code ${normalized} (valid for 60 days): ${shareUrl}`;
  const html=`<div style="margin:24px 0 0;padding:16px 18px;background:#f8fafc;border:1px solid #e2e8f0;border-left:3px solid #84cc16;border-radius:8px;font-size:14px;line-height:1.55;color:#1e293b;"><strong style="color:#0f172a;">P.S. Share with a friend or colleague ($100 off)</strong><br>Give up to 3 peers $100 off their own SPRY AI Blueprint with code <span style="display:inline-block;padding:2px 7px;background:#0f172a;color:#b5f23d;border-radius:4px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:13px;letter-spacing:0.04em;">${escapeHtml(normalized)}</span> (valid for 60 days): <a href="${escapeHtml(shareUrl)}" style="color:#0f172a;font-weight:600;text-decoration:underline;">${escapeHtml(shareUrl)}</a></div>`;
  return {text,html};
}

export function escapeHtml(s){
  return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

export function resolveMailingAddress(configured){
  const trimmed=typeof configured==='string'?configured.trim():'';
  return trimmed.length>=10?trimmed:DEFAULT_PHYSICAL_ADDRESS;
}

export function renderBrandedEmailHtml({subject,bodyText,ctaUrl=`${ORIGIN}/client`,ctaLabel='Open My Private Workspace →',referralHtml='',unsubUrl=null,mailingAddress='',ctaAfterBlocks=null}){
  const address=resolveMailingAddress(mailingAddress);
  // A chunk is a paragraph, or an optional "Heading:" line followed by "- " bullets or "1. " steps. A web address in a
  // line becomes a link (a "Name: https://..." bullet links the name), so no email shows a bare run-on address.
  const P='margin:0 0 16px;color:#1e293b;font-size:15px;line-height:1.6;';
  const linked=line=>{
    const named=line.match(/^(.{1,120}):\s+(https?:\/\/\S+)$/);
    if(named)return `<a href="${escapeHtml(named[2])}" style="color:#0f172a;font-weight:600;text-decoration:underline;">${escapeHtml(named[1])}</a>`;
    return escapeHtml(line).replace(/https?:\/\/[^\s<]+/g,u=>`<a href="${u}" style="color:#0f172a;text-decoration:underline;">${u}</a>`);
  };
  const blocks=String(bodyText||'').trim().split(/\n{2,}/).filter(Boolean).map(chunk=>{
    const lines=chunk.split('\n').map(l=>l.trim()).filter(Boolean);
    const head=lines.length>1&&lines[0].endsWith(':')&&!/^(- |\d+\. )/.test(lines[0])?lines[0]:null;
    const rest=head?lines.slice(1):lines;
    const title=head?`<p style="margin:0 0 6px;color:#0f172a;font-size:15px;font-weight:700;">${escapeHtml(head)}</p>`:'';
    if(rest.every(l=>l.startsWith('- '))){
      const items=rest.map(l=>`<li style="margin:0 0 6px;">${linked(l.slice(2))}</li>`).join('');
      return title+`<ul style="margin:0 0 16px;padding-left:20px;color:#1e293b;font-size:15px;line-height:1.6;">${items}</ul>`;
    }
    if(rest.every(l=>/^\d+\. /.test(l))){
      const items=rest.map(l=>`<li style="margin:0 0 6px;">${linked(l.replace(/^\d+\. /,''))}</li>`).join('');
      return title+`<ol style="margin:0 0 16px;padding-left:22px;color:#1e293b;font-size:15px;line-height:1.6;">${items}</ol>`;
    }
    return `<p style="${P}">${lines.map(linked).join('<br>')}</p>`;
  });

  // ctaAfterBlocks puts the button after that many paragraphs, so a long email still shows it on the first screen.
  const cut=Number.isInteger(ctaAfterBlocks)&&ctaAfterBlocks>=0?ctaAfterBlocks:blocks.length;
  const top=blocks.slice(0,cut).join(''),rest=blocks.slice(cut).join('');

  const ctaBlock=ctaUrl
    ?`<div style="margin:24px 0 8px;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#0f172a;color:#b5f23d;font-weight:700;font-size:15px;line-height:1.2;text-decoration:none;padding:13px 22px;border-radius:8px;">${escapeHtml(ctaLabel)}</a></div><p style="margin:8px 0 ${rest?'20px':'0'};font-size:12px;color:#64748b;">Or copy this link into your browser: <a href="${escapeHtml(ctaUrl)}" style="color:#334155;text-decoration:underline;">${escapeHtml(ctaUrl)}</a></p>`
    :'';

  const unsubBlock=unsubUrl
    ?`<p style="margin:8px 0 0;font-size:11px;color:#94a3b8;"><a href="${escapeHtml(unsubUrl)}" style="color:#64748b;text-decoration:underline;">Unsubscribe from optional updates</a></p>`
    :'';

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background:#0f172a;padding:20px 28px;">
              <span style="font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#ffffff;">spry<span style="color:#b5f23d;">.</span></span>
              <span style="float:right;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#94a3b8;line-height:24px;">We Keep You Spry</span>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 24px;">
              ${top}
              ${ctaBlock}
              ${rest}
              ${referralHtml||''}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px 22px;background:#f8fafc;border-top:1px solid #e2e8f0;">
              <p style="margin:0;font-size:11px;line-height:1.55;color:#64748b;">${escapeHtml(address)} · Questions: <a href="mailto:${escapeHtml(REPLY_TO)}" style="color:#475569;text-decoration:underline;">${escapeHtml(REPLY_TO)}</a></p>
              ${unsubBlock}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
