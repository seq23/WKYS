// The facts Alex may state about refunds, privacy, samples and the offers, in ONE place (her order 22 Dec 2026, after the live
// questions showed Alex saying "30 days" for a refund that is really 24 hours). Prices come from assets/offer-facts.js, the one
// price source; the approval sentence comes from server/line-sets.mjs (counsel's wording of 11 Dec 2026). The refund and privacy
// facts below are the words of /refund-policy and /privacy; scripts/alex-facts-test.mjs fails the build when either page stops saying them.
import {offerFacts,refundFacts} from '../assets/offer-facts.js';
import {line} from './line-sets.mjs';
export {ALEX_LINK_PATHS} from '../assets/alex-links.js';
export const REFUND_CANCEL_HOURS=refundFacts.cancelHours;
export const REFUND_FEE_DOLLARS=refundFacts.feeDollars;
export const usd=n=>'$'+n.toLocaleString('en-US');
export const REFUND_DOLLARS=refundFacts.amountDollars;
// The published refund amounts Alex may quote besides the prices (each one a fact of /refund-policy).
export const FACT_AMOUNTS=()=>[usd(REFUND_DOLLARS),usd(REFUND_FEE_DOLLARS)];
export const APPROVAL_LINE=line('email_assessment_welcome');
export const alexFactsText=()=>[
 `Refunds (asked about refunds: state these terms in one sentence, then give the link /refund-policy; never say 30 days): cancel within ${REFUND_CANCEL_HOURS} hours of purchase, before delivery, for ${usd(REFUND_DOLLARS)} (${offerFacts.assessment.display} less a flat ${usd(REFUND_FEE_DOLLARS)} fee); after that or after delivery, generally no change-of-mind refund.`,
 `Privacy (link /privacy): paid intake goes only to commercial AI providers that do not train on customer inputs, with consent; we never sell information; Stripe takes payment, we never see card numbers; Cloudflare Workers AI, which runs this chat, says it keeps no inputs or outputs once the reply is delivered; type no confidential details.`,
 `Transformation (${offerFacts.install.display}, link /solutions): done for you, not a plan only and not self-service. For an eligible, separately agreed, bounded scope we build, test, document and train, then hand over the working system, under a target 30-day plan that is not a guarantee. You can skip the Blueprint and inquire directly. A person decides whether a Blueprint payment counts toward it; never promise it.`,
 `Partnership (${offerFacts.engagement.display}, link /solutions): custom, for complex or larger work, owner-reviewed, scoped and quoted by a person. Only the Blueprint is self-service. Several companies or departments, or ongoing work: Partnership. Asked to build it for them: Transformation. A plan only: Blueprint.`,
 `Sample: /sample-blueprint. Timing: we aim to have your Blueprint ready within 72 hours of your intake answers; that is a target, not a guarantee.`,
 `HOW IT IS MADE: if asked whether AI writes it, who writes it or how, say exactly: "I can't share how a Blueprint is produced. ${APPROVAL_LINE} You can see what you receive at /sample-blueprint." Add nothing else.`
].join('\n');
