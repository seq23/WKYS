// Validate an owner-approved evidence attestation supplied through protected CI configuration.
import {execFileSync} from 'node:child_process';
const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
// Release scope (repo variable SPRY_RELEASE_SCOPE, set by shared-wkys.mjs --deploy after her authorization line passes).
// 'launch' = payments, signing, sign-in and transactional email (her ruling 5 Dec 2026): the 15-item attestation below
// is for the Blueprint-report and booking release, so it is not required here; the accepted commit must still be this one.
// Any other value, or none, keeps the full attestation (fail closed).
if(process.env.SPRY_RELEASE_SCOPE==='launch'){
 if(!/^[0-9a-f]{40}$/.test(commit)||process.env.SPRY_ACCEPTED_RELEASE_SHA!==commit)throw Error('LAUNCH_RELEASE_NOT_ACCEPTED_FOR_THIS_COMMIT');
 console.log('Launch scope (payments, signing, email): accepted commit matches checkout. Stage A 15-item attestation applies to Blueprint and booking releases only.');
 process.exit(0);
}
const raw=process.env.SPRY_STAGE_A_ACCEPTANCE_ATTESTATION;
if(!raw||raw.length>32768)throw Error('A12_ATTESTATION_REQUIRED');
const a=JSON.parse(raw);
const required=['build','local_behavior','sql_two_tenant','browser','hosted_synthetic','provider_checkout','direct_purchase_journey','optional_presales_journey','publication_exports','delivery_booking','security_reconciliation','p4_fulfillment_isolation','p4_commercial_recovery','p4_delivery_handover','p4_privacy_and_otp'];
if(a.schema!==1||a.commit!==commit||a.approved!==true||a.openP0!==0||a.openP1!==0)throw Error('A12_RELEASE_NOT_APPROVED');
if(!a.evidence||required.some(k=>a.evidence[k]?.status!=='passed'||!/^[a-f0-9]{64}$/.test(a.evidence[k]?.sha256||'')))throw Error('A12_REQUIRED_EVIDENCE_MISSING');
console.log('Stage A owner attestation matches checked-out commit. Evidence hashes are references, not independently verified test results.');
