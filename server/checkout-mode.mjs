import {ASSESSMENT_CREDIT_CENTS,UPGRADE_BALANCE_CENTS,IMPLEMENTATION_TOTAL_CENTS} from './prices.mjs';
// Live mode is the deployed default. A local acceptance capability is an in-process
// object identity, not a request parameter, header, environment flag or deploy setting.
// Only the local test runner constructs it; it cannot target a hosted backend.
const localEnvironments=new WeakSet();
const loopback=value=>{
 try{const u=new URL(value);return u.protocol==='http:'&&u.hostname==='127.0.0.1'&&!!u.port&&u.origin===value&&!u.username&&!u.password;}catch{return false;}
};
export const isLocalAcceptance=env=>localEnvironments.has(env);
export const checkoutLiveMode=env=>!isLocalAcceptance(env);
export const stripeKeyReady=env=>isLocalAcceptance(env)?/^(sk|rk)_test_[A-Za-z0-9_]+$/.test(env.SPRY_STRIPE_SECRET||''):/^(sk|rk)_live_/.test(env.SPRY_STRIPE_SECRET||'');
// Upgrade/direct purchase opens with a live key in production, or a test key ONLY inside the in-process
// local acceptance capability. A copied or hand-built env object is production: test keys are refused.
export const implementationCheckoutOpen=env=>env.SPRY_CHECKOUT_ENABLED==='true'&&stripeKeyReady(env);
// Amounts a TEST-mode payment may carry on the disposable stack: Blueprint, credited upgrade ($10,000 - $1,500), direct install.
export const ACCEPTANCE_TEST_AMOUNTS=Object.freeze([ASSESSMENT_CREDIT_CENTS,UPGRADE_BALANCE_CENTS,IMPLEMENTATION_TOTAL_CENTS]);
export const checkoutReady=env=>env.SPRY_FUNNEL_ENABLED==='true'&&env.SPRY_CHECKOUT_ENABLED==='true'&&env.SPRY_AUTOMATION_ENABLED==='true'&&env.SPRY_COMMERCIAL_ENABLED==='true'&&stripeKeyReady(env)&&typeof env.SPRY_STRIPE_WEBHOOK_SECRET==='string'&&env.SPRY_STRIPE_WEBHOOK_SECRET.length>0;
export const sessionIdMatches=(id,live=true)=>typeof id==='string'&&(live?/^cs_live_[A-Za-z0-9]+$/:/^cs_test_[A-Za-z0-9]+$/).test(id);
export const backendAllowed=(env,base)=>isLocalAcceptance(env)?loopback(base):/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base||'');
export const publicKeyAllowed=(env,key)=>typeof key==='string'&&(key.startsWith('sb_publishable_')||(isLocalAcceptance(env)&&/^eyJ[A-Za-z0-9_.-]+$/.test(key)));
export const returnURLAllowed=(env,url)=>isLocalAcceptance(env)?url===env.WKYS_ACCEPTANCE_ORIGIN+'/client':typeof url==='string'&&/^https:\/\/(wekeepyouspry\.com|[a-z0-9-]+\.wkys-ejt\.pages\.dev)\/client$/.test(url);
export const acceptanceEmail=(env,email)=>!isLocalAcceptance(env)||typeof email==='string'&&new RegExp('^(buyer|other|unpaid|comp)-'+env.WKYS_ACCEPTANCE_RUN+'@example\\.invalid$').test(email.toLowerCase());
// The synthetic owner (founder) of one isolated run. Only account() accepts it, so the owner can release a
// Blueprint; it is never a buyer, checkout or booking address. Production: never matches.
export const acceptanceOwnerEmail=(env,email)=>isLocalAcceptance(env)&&/^[a-f0-9]{24}$/.test(env.WKYS_ACCEPTANCE_RUN||'')&&typeof email==='string'&&email.toLowerCase()==='owner-'+env.WKYS_ACCEPTANCE_RUN+'@example.invalid';
// $8,500 credited upgrade on the disposable stack: SignWell runs in TEST MODE (a real test_mode document, really signed,
// read back and archived to the run's own local bucket). Only the in-process capability built with {upgrade} carries it;
// a hosted copy (any other env object, a copied env, or a forged WKYS_ACCEPTANCE_UPGRADE or SIGNWELL_WKYS_TEST_MODE on a
// production env) is live-only: allowed() demands SIGNWELL_WKYS_TEST_MODE==='false' there and every document is test_mode:false.
export const acceptanceSignwellTestMode=env=>isLocalAcceptance(env)&&env.WKYS_ACCEPTANCE_UPGRADE===true;
// The SignWell API base. Production (any env that is not the in-process upgrade capability) is always the real API,
// whatever SIGNWELL_WKYS_API_BASE says. Only the local acceptance run may point at its loopback stand-in
// (scripts/e2e/signwell-fake.mjs), so a CI push never spends one of SignWell's 50 TEST documents a day.
export const SIGNWELL_API='https://www.signwell.com/api/v1';
export const signwellApiBase=env=>acceptanceSignwellTestMode(env)&&loopback(env.SIGNWELL_WKYS_API_BASE)?env.SIGNWELL_WKYS_API_BASE+'/api/v1':SIGNWELL_API;
// Owner routes on the disposable stack (AI key present) are the ones production's owner uses on a paid run, regenerate
// included: paid TEST p1 on ab3ffb2 (11 Dec 2026) lost a solo Blueprint when its owner-QA repair round got a 404 here.
export const acceptanceRoute=(env,path,method,origin)=>!isLocalAcceptance(env)||origin===env.WKYS_ACCEPTANCE_ORIGIN&&(
 (method==='POST'&&['direct-checkout','webhook','claim','email-login','email-code','checkout-recovery','assessment'].includes(path))||
 (typeof env.SPRY_AI_KEY==='string'&&((method==='POST'&&['admin/blueprints/action','admin/blueprints/edit','admin/blueprints/qa','admin/blueprints/regenerate'].includes(path))||(method==='GET'&&path==='admin/blueprints/detail')))||
 (env.WKYS_ACCEPTANCE_UPGRADE===true&&((method==='POST'&&path==='upgrade')||(method==='GET'&&path==='upgrade-status')))||
 (env.WKYS_ACCEPTANCE_DELIVERY===true&&((method==='POST'&&['automation/tick','automation/notifications','email/webhook','assessment/cal-confirm'].includes(path))||(method==='GET'&&path==='assessment/cal-status')))||
 (method==='GET'&&['terms','direct-transformation/availability','diagnostic-reuse-availability','assessment','assessment/agreement','assessment/export'].includes(path))
);
export function createLocalAcceptanceEnvironment({backend,origin,publishableKey,serviceKey,stripeSecret,webhookSecret,runId,rateToken,ai=null,routeSecret=null,routeGeminiFingerprint=null,research=null,delivery=null,testPromotion=null,upgrade=null}){
 if(!loopback(backend)||!loopback(origin)||backend===origin||!/^([a-f0-9]{24})$/.test(runId||'')||!(/^(sk|rk)_test_[A-Za-z0-9_]+$/.test(stripeSecret||''))||!/^whsec_[A-Za-z0-9]+$/.test(webhookSecret||'')||typeof rateToken!=='string'||rateToken.length<32||typeof serviceKey!=='string'||!serviceKey||typeof publishableKey!=='string'||!publishableKey||serviceKey===publishableKey)throw Error('Unsafe or incomplete isolated acceptance environment');
 if(ai!==null&&(!ai||typeof ai.key!=='string'||!/^sk-[A-Za-z0-9_-]{20,}$/.test(ai.key)||typeof ai.model!=='string'||!(/^[A-Za-z0-9._:-]{1,100}$/.test(ai.model))))throw Error('Unsafe isolated AI configuration');
 if(ai?.encryptionSecret!==undefined&&!/^[a-f0-9]{64}$/.test(ai.encryptionSecret))throw Error('Unsafe isolated provider-key encryption secret');
 // Runs without --fulfillment still save fixture writer/reviewer routes (checkout needs them): only the sealing secret and the
 // fixture Gemini key's fingerprint are set, never an AI key; model hosts stay blocked by the run's network guard.
 if(routeSecret!==null&&(ai!==null||!/^[a-f0-9]{64}$/.test(routeSecret)||!/^[a-f0-9]{64}$/.test(routeGeminiFingerprint||'')))throw Error('Unsafe isolated route sealing secret');
 if(routeGeminiFingerprint!==null&&routeSecret===null)throw Error('Unsafe isolated route fingerprint');
 if(research!==null&&(!ai||typeof research.key!=='string'||!/^fc-[A-Za-z0-9_-]{16,}$/.test(research.key)))throw Error('Unsafe isolated catalog research configuration');
 if(delivery!==null&&(!ai||!/^local-only-[a-f0-9]{48}$/.test(delivery.key||'')||!/^whsec_[A-Za-z0-9+/]{43}=$/.test(delivery.emailSecret||'')||!(/^[a-f0-9]{64}$/.test(delivery.calSecret||''))))throw Error('Unsafe isolated delivery configuration');
 // TEST100 on the disposable stack: the run's own Stripe TEST promotion code (blueprintPromotionEnabled still demands a TEST key).
 if(testPromotion!==null&&!/^promo_[A-Za-z0-9]+$/.test(testPromotion))throw Error('Unsafe isolated TEST100 promotion');
 if(upgrade!==null&&(!/^wkys-acceptance-[a-f0-9]{24}$/.test(upgrade?.bucket||'')||typeof upgrade.signwellKey!=='string'||!/^[A-Za-z0-9_-]{16,200}$/.test(upgrade.signwellKey)||(upgrade.signwellBase!==undefined&&!loopback(upgrade.signwellBase))))throw Error('Unsafe isolated upgrade configuration');
 const env=Object.freeze({...(upgrade?{WKYS_ACCEPTANCE_UPGRADE:true,SPRY_SIGNATURE_ARCHIVE_BUCKET:upgrade.bucket,SIGNWELL_WKYS_ENABLED:'true',SIGNWELL_WKYS_TEST_MODE:'true',SIGNWELL_WKYS_IMPLEMENTATION_APPROVED:'true',SIGNWELL_WKYS_API_KEY:upgrade.signwellKey,...(upgrade.signwellBase?{SIGNWELL_WKYS_API_BASE:upgrade.signwellBase}:{}),SIGNWELL_WKYS_DAILY_DOCUMENT_LIMIT:'5'}:{}),...(testPromotion?{SPRY_BLUEPRINT_TEST100_ENABLED:'true',SPRY_BLUEPRINT_TEST100_PROMOTION_ID:testPromotion}:{}),...(delivery?{WKYS_ACCEPTANCE_DELIVERY:true,SPRY_RESEND_KEY:delivery.key,SPRY_RESEND_WEBHOOK_SECRET:delivery.emailSecret,SPRY_EMAIL_FROM:'acceptance@wekeepyouspry.com',SPRY_CAL_ENABLED:'true',SPRY_CAL_WEBHOOK_SECRET:delivery.calSecret,SPRY_CAL_STRATEGY_SLUG:'wkys-test-strategy',SPRY_CAL_PRESALES_SLUG:'wkys-test-presales',SPRY_CAL_STRATEGY_URL:'https://cal.com/wkys-acceptance/wkys-test-strategy',SPRY_CAL_PRESALES_URL:'https://cal.com/wkys-acceptance/wkys-test-presales'}:{}),...(research?{SPRY_FIRECRAWL_KEY:research.key}:{}),...(routeSecret?{SPRY_PROVIDER_KEY_ENCRYPTION_SECRET:routeSecret,SPRY_GEMINI_PAID_KEY_SHA256:routeGeminiFingerprint}:{}),...(ai?{SPRY_AI_KEY:ai.key,SPRY_AI_MODEL:ai.model,...(ai.encryptionSecret?{SPRY_PROVIDER_KEY_ENCRYPTION_SECRET:ai.encryptionSecret}:{}),...(ai.paidGeminiFingerprint?{SPRY_GEMINI_PAID_KEY_SHA256:ai.paidGeminiFingerprint}:{})}:{}),SPRY_FUNNEL_ENABLED:'true',SPRY_AUTOMATION_ENABLED:'true',SPRY_COMMERCIAL_ENABLED:'true',SPRY_CHECKOUT_ENABLED:'true',SPRY_SUPABASE_URL:backend,SPRY_SUPABASE_PUBLISHABLE_KEY:publishableKey,SPRY_FUNNEL_SERVICE_KEY:serviceKey,SPRY_STRIPE_SECRET:stripeSecret,SPRY_STRIPE_WEBHOOK_SECRET:webhookSecret,SPRY_AUTOMATION_TOKEN:rateToken,SPRY_CLIENT_RETURN_URL:origin+'/client',WKYS_ACCEPTANCE_ORIGIN:origin,WKYS_ACCEPTANCE_RUN:runId});
 localEnvironments.add(env);return env;
}
