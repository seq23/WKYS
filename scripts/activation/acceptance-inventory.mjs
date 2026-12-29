// Shared source migration order; no provider calls. Existing activation order unchanged.
export const baseMigrations=["schema.sql", "portal-mvp.sql", "portal-founder.sql"];
export const additiveMigrations=[
  [
    "funnel",
    "funnel.sql"
  ],
  [
    "automation",
    "funnel-automation.sql"
  ],
  [
    "commercial",
    "commercial-operations.sql"
  ],
  [
    "launch",
    "launch-completion.sql"
  ],
  [
    "hardening",
    "hostile-hardening.sql"
  ],
  [
    "fulfillment",
    "white-label-fulfillment.sql"
  ],
  [
    "growth",
    "growth-revenue.sql"
  ],
  [
    "concierge_attribution",
    "concierge-attribution.sql"
  ],
  [
    "concierge_attribution_v2",
    "concierge-attribution-v2.sql"
  ],
  [
    "concierge_workload",
    "concierge-workload.sql"
  ],
  [
    "signwell",
    "commercial-autonomy-signwell.sql"
  ],
  [
    "signed_checkout",
    "implementation-signing.sql"
  ],
  [
    "assessment_recovery",
    "assessment-job-recovery.sql"
  ],
  [
    "assessment_fulfillment",
    "assessment-fulfillment.sql"
  ],
  [
    "assessment_notice_payload",
    "assessment-notification-payload.sql"
  ],
  [
    "assessment_reconciliation",
    "assessment-reconciliation.sql"
  ],
  [
    "assessment_review_integrity",
    "assessment-review-integrity.sql"
  ],
  [
    "assessment_publication_binding",
    "assessment-publication-binding.sql"
  ],
  [
    "assessment_cost_comparison",
    "assessment-cost-comparison.sql"
  ],
  [
    "assessment_notice_recovery",
    "assessment-notice-recovery.sql"
  ],
  [
    "diagnostic_reuse",
    "diagnostic-reuse.sql"
  ],
  [
    "diagnostic_withdrawal",
    "diagnostic-withdrawal.sql"
  ],
  [
    "diagnostic_revocation",
    "diagnostic-revocation.sql"
  ],
  [
    "diagnostic_privacy_request",
    "diagnostic-privacy-request.sql"
  ],
  [
    "diagnostic_privacy_disposition",
    "diagnostic-privacy-disposition.sql"
  ],
  [
    "diagnostic_privacy_hold",
    "diagnostic-privacy-hold.sql"
  ],
  [
    "diagnostic_privacy_resolution",
    "diagnostic-privacy-resolution.sql"
  ],
  [
    "checkout_recovery",
    "checkout-recovery.sql"
  ],
  [
    "checkout_event_reconciliation",
    "checkout-event-reconciliation.sql"
  ],
  [
    "checkout_event_receipts",
    "checkout-event-receipts.sql"
  ],
  [
    "checkout_exception_receipts",
    "checkout-exception-receipts.sql"
  ],
  [
    "checkout_hold_reviews",
    "checkout-hold-reviews.sql"
  ],
  [
    "lifecycle_payload",
    "lifecycle-payload.sql"
  ],
  [
    "strategy_booking_receipts",
    "strategy-booking-receipts.sql"
  ],
  [
    "strategy_calendar_verifications",
    "strategy-calendar-verification.sql"
  ],
  [
    "invitation_recovery",
    "invitation-recovery.sql"
  ],
  [
    "lifecycle_delivery_receipts",
    "lifecycle-delivery-receipts.sql"
  ],
  [
    "lifecycle_exception_alerts",
    "lifecycle-exception-alerts.sql"
  ],
  [
    "unified_service_delivery",
    "unified-service-delivery.sql"
  ],
  [
    "blueprint_ready_notice",
    "blueprint-ready-notification.sql"
  ],
  [
    "unified_service_alerts",
    "unified-service-alerts.sql"
  ],
  [
    "invitation_access_evidence",
    "invitation-access-evidence.sql"
  ],
  [
    "cal_bookings",
    "cal-booking.sql"
  ],
  [
    "cal_lifecycle",
    "cal-lifecycle.sql"
  ],
  [
    "cal_ownership",
    "cal-ownership.sql"
  ],
  [
    "cal_reconciliation",
    "cal-reconciliation.sql"
  ],
  [
    "assessment_auto_publication",
    "assessment-auto-publication.sql"
  ],
  [
    "lean_customer_recovery",
    "lean-customer-recovery.sql"
  ],
  [
    "lean_cal_reschedule",
    "lean-cal-reschedule.sql"
  ],
  [
    "lean_implementation_credit",
    "lean-implementation-credit.sql"
  ],
  [
    "lean_contract_library",
    "lean-contract-library.sql"
  ],
  [
    "lean_credit_cancellation",
    "lean-credit-cancellation.sql"
  ],
  [
    "lean_payment_observation",
    "lean-payment-observation.sql"
  ],
  [
    "lean_payment_event_guard",
    "lean-payment-event-guard.sql"
  ],
  [
    "lean_direct_transformation",
    "lean-direct-transformation.sql"
  ],
  [
    "lean_direct_order",
    "lean-direct-order.sql"
  ],
  [
    "lean_direct_signing",
    "lean-direct-signing.sql"
  ],
  [
    "lean_direct_payment",
    "lean-direct-payment.sql"
  ],
  [
    "lean_direct_kickoff",
    "lean-direct-kickoff.sql"
  ],
  [
    "lean_kickoff_booking",
    "lean-kickoff-booking.sql"
  ],
  [
    "lean_provider_cancellation",
    "lean-provider-cancellation.sql"
  ],
  ["p0_blueprint_activation", "p0-blueprint-activation.sql"],
  ["p0_fulfillment", "p0-fulfillment.sql"],
  ["blueprint_editorial", "p1-4a-founder-editorial.sql"],
  ["ai_provider_routing", "p1-4a-model-provider-routing.sql"],
  ["ai_budget_fallback", "p1-4a-ai-cloudflare-fallback-and-budget.sql"],
  ["blueprint_test100", "p1-7-blueprint-test100.sql"],
  ["corporate_procurement", "p1-7-corporate-procurement.sql"],
  ["blueprint_human_review", "p1-8-human-review-and-batch.sql"],
  ["optional_consultation", "p1-8-optional-consultation.sql"],
  ["p2_acquisition_attribution", "p2-acquisition-attribution.sql"],
  ["p2_acquisition_lifecycle", "p2-acquisition-lifecycle.sql"],
  ["p2_acquisition_engagement", "p2-acquisition-engagement.sql"],
  ["p3_conversion_operations", "p3-conversion-operations.sql"],
  ["p3_conversion_experiments", "p3-conversion-experiments.sql"],
  ["p3_measurement", "p3-measurement.sql"],
  ["p3_observed_economics", "p3-observed-economics.sql"],
  ["p3_lean_finance", "p3-lean-finance.sql"],
  ["p3_provider_digest", "p3-provider-digest.sql"],
  ["p3_final_closure", "p3-final-closure.sql"],
  ["p4_partner_commercial", "p4-partner-commercial.sql"],
  ["p4_private_code_auth", "p4-private-code-auth.sql"],
  ["p4_private_relay", "p4-private-relay.sql"],
  ["p4_structured_packet", "p4-structured-packet.sql"],
  ["p4_delivery_closeout", "p4-delivery-closeout.sql"],
  ["p4_commercial_amendments", "p4-commercial-amendments.sql"],
  ["p4_partnership_proposals", "p4-partnership-proposals.sql"],
  ["p4_partnership_signing", "p4-partnership-signing.sql"],
  ["p4_partnership_payment", "p4-partnership-payment.sql"],
  ["p4_negotiated_amendments", "p4-negotiated-amendments.sql"],
  ["pre_release_fulfillment_hardening", "pre-release-fulfillment-hardening.sql"],
  ["acceptance_function_repairs", "acceptance-function-repairs.sql"],
  ["upgrade_after_release", "upgrade-after-release.sql"],
  ["claude_writer_output", "claude-writer-output-reservation.sql"],
  ["review_receipt_providers", "review-receipt-providers.sql"],
  ["customer_welcome_emails", "customer-welcome-emails.sql"],
  ["blueprint_generous_urgent", "blueprint-generous-urgent.sql"],
  ["blueprint_richer_limits", "blueprint-richer-limits.sql"],
  ["blueprint_finishing_part", "blueprint-finishing-part.sql"],
  ["blueprint_retry_allowance", "blueprint-retry-allowance.sql"],
  ["intake_retention", "intake-retention.sql"],
  ["blueprint_save_flagged_drafts", "blueprint-save-flagged-drafts.sql"],
  ["blueprint_founder_cockpit", "blueprint-founder-cockpit.sql"],
  ["blueprint_founder_team_access", "blueprint-founder-team-access.sql"],
  ["order_financials_refunds", "order-financials-refunds.sql"],
  ["founder_privacy_controls", "founder-privacy-controls.sql"],
  ["founder_fulfillment_access", "founder-fulfillment-access.sql"],
  ["post_purchase_drip_referral", "post-purchase-drip-referral.sql"],
  ["blueprint_review_rounds", "blueprint-review-rounds.sql"],
  ["blueprint_writer_room", "blueprint-writer-room.sql"],
  ["blueprint_writer_resume", "blueprint-writer-resume.sql"],
  ["blueprint_72h_aim", "blueprint-72h-aim.sql"],
  ["blueprint_three_tries", "blueprint-three-tries.sql"],
  ["blueprint_comped_fulfillment", "blueprint-comped-fulfillment.sql"],
  ["blueprint_comped_lifecycle", "blueprint-comped-lifecycle.sql"],
  ["blueprint_paid_tries", "blueprint-paid-tries.sql"],
  ["blueprint_ai_calls_cap_hold", "blueprint-ai-calls-cap-hold.sql"],
  ["blueprint_no_call_cap", "blueprint-no-call-cap.sql"],
  ["blueprint_watch_alerts", "blueprint-watch-alerts.sql"],
  ["blueprint_founder_resume", "blueprint-founder-resume.sql"],
  ["blueprint_founder_rewrite_cap", "blueprint-founder-rewrite-cap.sql"],
  ["blueprint_writer_progress", "blueprint-writer-progress.sql"],
  ["email_claims_v7", "email-claims-v7.sql"],
  ["retention_v7", "retention-v7.sql"],
  ["file_deletion_v7", "file-deletion-v7.sql"],
  ["deletion_routine_v7", "deletion-routine-v7.sql"],
  ["deletion_emails_v7", "deletion-emails-v7.sql"],
  ["blueprint_founder_no_budget_refusal", "blueprint-founder-no-budget-refusal.sql"],
  ["review_high_thinking", "review-high-thinking.sql"],
  ["directory_reader", "directory-reader.sql"],
  ["buyer_open_link", "buyer-open-link.sql"],
  ["free_revision_once", "free-revision-once.sql"],
  ["revision_request_and_drip", "revision-request-and-drip.sql"],
  ["revision_box_unlimited", "revision-box-unlimited.sql"],
  ["revision_request_customer", "revision-request-customer.sql"],
  ["revision_box_one_text", "revision-box-one-text.sql"],
  ["founder_queue_customer", "founder-queue-customer.sql"],
  ["portal_request_message_wider", "portal-request-message-wider.sql"],
  ["gift150_permanent", "gift150-permanent.sql"],
  ["referral_gift_email", "referral-gift-email.sql"],
  ["education_emails_v2", "education-emails-v2.sql"],
  ["auto_revision", "auto-revision.sql"],
  ["autorev_restart_after_dead_draft", "autorev-restart-after-dead-draft.sql"],
  ["comped_service_emails", "comped-service-emails.sql"],
  ["revision_requests_close", "revision-requests-close.sql"],
  ["written_intake_emails", "written-intake-emails.sql"],
  ["not_a_flag", "not-a-flag.sql"],
  ["directory_suggest", "directory-suggestions.sql"],
  ["blueprint_tool_rows", "blueprint-tool-rows.sql"],
  ["review_findings_40", "review-findings-40.sql"],
  ["read_usage_ledger", "read-usage-ledger.sql"],
  ["invoice_paid", "invoice-paid.sql"],
  ["grid_welcome_email", "grid-welcome-email.sql"],
  ["payment_notice_per_event", "payment-notice-per-event.sql"],
  ["checkout_amount_mismatch", "checkout-amount-mismatch.sql"],
  ["paid_order_refused", "paid-order-refused.sql"],
  ["notice_payload_keep", "notice-payload-keep.sql"]
];
// All rollback-only fixtures, ordered with the repaired launch journey first.
// The rollback fixtures `shared-wkys.mjs --apply --db-smoke` runs on the live database, in the order it
// runs them. CI runs the same list against a disposable database put into the live one's configured state
// (stage-a-db-acceptance.mjs --configured), so a fixture that assumes an empty database fails there first.
export const dbSmokeFixtures=[
 'commercial-smoke.sql','lean-credit-cancellation-smoke.sql','launch-smoke.sql','hostile-smoke.sql',
 'white-label-smoke.sql','assessment-job-recovery-smoke.sql','assessment-notification-payload-smoke.sql',
 'assessment-reconciliation-smoke.sql','diagnostic-reuse-smoke.sql','assessment-cost-comparison-smoke.sql',
 'lean-direct-order-smoke.sql','lean-direct-payment-smoke.sql','lean-implementation-activation-smoke.sql',
 'lean-provider-cancellation-smoke.sql','p0-fulfillment-smoke.sql',
];
export const smokeFixtures=[
  "launch-smoke.sql",
  "commercial-smoke.sql",
  "lean-credit-cancellation-smoke.sql",
  "hostile-smoke.sql",
  "white-label-smoke.sql",
  "assessment-job-recovery-smoke.sql",
  "claude-writer-output-smoke.sql",
  "blueprint-urgent-smoke.sql",
  "blueprint-richer-limits-smoke.sql",
  "blueprint-finishing-part-smoke.sql",
  "blueprint-review-rounds-smoke.sql",
  "blueprint-writer-room-smoke.sql",
  "invoice-paid-smoke.sql",
  "blueprint-retry-allowance-smoke.sql",
  "blueprint-writer-resume-smoke.sql",
  "blueprint-no-call-cap-smoke.sql",
  "blueprint-founder-resume-smoke.sql",
  "blueprint-founder-rewrite-cap-smoke.sql",
  "blueprint-founder-no-budget-refusal-smoke.sql",
  "buyer-open-link-smoke.sql",
  "blueprint-save-flagged-drafts-smoke.sql",
  "blueprint-founder-cockpit-smoke.sql",
  "blueprint-founder-team-access-smoke.sql",
  "review-receipt-providers-smoke.sql",
  "customer-welcome-emails-smoke.sql",
  "assessment-notification-payload-smoke.sql",
  "assessment-reconciliation-smoke.sql",
  "diagnostic-reuse-smoke.sql",
  "assessment-cost-comparison-smoke.sql",
  "lean-direct-order-smoke.sql",
  "lean-direct-payment-smoke.sql",
  "lean-implementation-activation-smoke.sql",
  "lean-provider-cancellation-smoke.sql",
  "blueprint-ready-notification-smoke.sql",
  "diagnostic-privacy-disposition-smoke.sql",
  "diagnostic-withdrawal-smoke.sql",
  "lifecycle-delivery-receipts-smoke.sql",
  "p0-blueprint-activation-smoke.sql",
  "p0-fulfillment-smoke.sql",
  "p2-acquisition-lifecycle-smoke.sql",
  "p2-acquisition-engagement-smoke.sql",
  "p3-conversion-operations-smoke.sql",
  "p3-conversion-experiments-smoke.sql",
  "p3-measurement-smoke.sql",
  "p3-observed-economics-smoke.sql",
  "p3-lean-finance-smoke.sql",
  "p3-provider-digest-smoke.sql",
  "p3-final-closure-smoke.sql",
  "p4-partner-commercial-smoke.sql",
  "p4-private-access-smoke.sql",
  "p4-structured-packet-smoke.sql",
  "p4-delivery-closeout-smoke.sql",
  "p4-commercial-amendments-smoke.sql",
  "p4-partnership-proposals-smoke.sql",
  "p4-partnership-signing-smoke.sql",
  "p4-partnership-payment-smoke.sql",
  "p4-negotiated-amendments-smoke.sql",
  "pre-release-fulfillment-hardening-smoke.sql",
  "intake-retention-smoke.sql",
  "retention-v7-smoke.sql",
  "file-deletion-v7-smoke.sql",
  "deletion-routine-v7-smoke.sql",
  "deletion-emails-v7-smoke.sql",
  "order-financials-refunds-smoke.sql",
  "founder-privacy-controls-smoke.sql",
  "founder-fulfillment-access-smoke.sql",
  "post-purchase-drip-referral-smoke.sql",
  "review-high-thinking-smoke.sql",
  "directory-reader-smoke.sql",
  "revision-request-and-drip-smoke.sql",
  "revision-box-unlimited-smoke.sql",
  "revision-request-customer-smoke.sql",
  "revision-box-one-text-smoke.sql",
  "gift150-permanent-smoke.sql",
  "referral-gift-email-smoke.sql",
  "education-emails-v2-smoke.sql",
  "auto-revision-smoke.sql",
  "comped-service-emails-smoke.sql",
  "revision-requests-close-smoke.sql",
  "not-a-flag-smoke.sql",
  "directory-suggestions-smoke.sql",
  "blueprint-tool-rows-smoke.sql",
  "review-findings-40-smoke.sql",
  "read-usage-ledger-smoke.sql",
  "turn-on-switches-smoke.sql",
  "grid-welcome-email-smoke.sql",
  "checkout-rotation-smoke.sql",
  "payment-notice-per-event-smoke.sql",
  "checkout-amount-mismatch-smoke.sql",
  "paid-order-refused-smoke.sql",
  "notice-payload-keep-smoke.sql"
];

// One row of booleans, one per additiveMigrations probe field. shared-wkys applies a migration only while
// its field is false, so after a migration runs its field must read true or it would be applied again.
export const schemaProbeSQL="select to_regclass('public.spry_ai_provider_keys') is not null and to_regclass('public.spry_ai_model_roles') is not null as ai_provider_routing,exists(select 1 from information_schema.columns where table_schema='public' and table_name='spry_ai_provider_keys' and column_name='account_id') as ai_budget_fallback,exists(select 1 from pg_constraint where conrelid=to_regclass('public.spry_orders') and conname='spry_orders_comped_evidence_check') as blueprint_test100,to_regclass('public.spry_corporate_request_reviews') is not null as corporate_procurement,position('#variable_conflict use_column' in coalesce(pg_get_functiondef(to_regprocedure('spry_private.wl_action_before_relay(text,jsonb)')),''))>0 and position(':'',1)' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_p4_notice_recipient(uuid,uuid)')),''))>0 and position('xr.event_id' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_finalize_implementation_cancellation(uuid,uuid,uuid,text,text,bigint,text,text)')),''))>0 as acceptance_function_repairs,position('r.proposal,v.approved_proposal,auth.uid()' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_blueprint_release(uuid,integer)')),''))>0 as upgrade_after_release,position('p_output>6000 and not (p_provider=''anthropic'' and role_name=''blueprint_generation'')' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),''))>0 as claude_writer_output,to_regprocedure('public.spry_claim_blueprint_urgent()') is not null and (position('interval ''14 minutes''' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_claim_job()')),''))>0 or position('interval ''30 minutes''' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_claim_job()')),''))>0) and (position('p_output not between 1 and 64000' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),''))>0 or position('p_output not between 1 and 96000' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),''))>0) and position('blueprint-urgent:review-waiting:' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_enqueue_blueprint_stalls()')),''))>0 as blueprint_generous_urgent,position('when ''generation_part'' then ' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),''))>0 and coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),'') ~ ' when ''repair'' then [0-9]+ ' and coalesce(pg_get_functiondef(to_regprocedure('public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb)')),'') ~ 'j\\.attempts<3[^\\n]* and j\\.ai_calls< ?(30|1000000)' and (position('100 and 340000' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_blueprint_save_revision(uuid,integer,text,jsonb,text,text)')),''))>0 or position('100 and 560000' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_blueprint_save_revision(uuid,integer,text,jsonb,text,text)')),''))>0 or position('100 and 610000' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_blueprint_save_revision(uuid,integer,text,jsonb,text,text)')),''))>0) as blueprint_richer_limits,coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),'') ~ 'when ''generation_part'' then ([7-9]|[1-9][0-9]) when ''repair'' then [0-9]+ ' and position('lease_until=greatest(lease_until,clock_timestamp()+interval ''15 minutes'')' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),''))>0 and position('interval ''30 minutes''' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_claim_job()')),''))>0 as blueprint_finishing_part,position('when ''draft_review'' then 2 when ''repair_review'' then 4 else 1 end' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),''))>0 as blueprint_review_rounds,position('p_output not between 1 and 96000 or (p_output>6000 and' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),''))>0 as blueprint_writer_room,to_regclass('public.spry_blueprint_writer_steps') is not null and to_regprocedure('public.spry_pause_assessment_job(uuid,uuid,text)') is not null and to_regprocedure('public.spry_save_writer_step(uuid,uuid,text,text,jsonb)') is not null and to_regprocedure('public.spry_writer_checkpoint(uuid,uuid)') is not null and coalesce(pg_get_functiondef(to_regprocedure('public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb)')),'') ~ 'j\\.attempts<3\\+j\\.writer_pauses\\+j\\.cap_waits[^\\n]* and j\\.ai_calls< ?(30|1000000)' and coalesce(pg_get_functiondef(to_regprocedure('public.spry_claim_job()')),'') ~ 'attempts<3\\+writer_pauses\\+cap_waits(\\+free_tries)? and ai_calls< ?(30|1000000)' and position('set cap_blocked_attempt=j.attempts where id=p_job' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),''))>0 and coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),'') ~ 'j\\.attempts not between 1 and 3\\+j\\.writer_pauses\\+j\\.cap_waits(\\+j\\.free_tries)? then' and exists(select 1 from pg_constraint where conname='spry_ai_reservations_assessment_attempt_check' and pg_get_constraintdef(oid) like '%<= 53%') and position('WRITER_PAUSE_GUARD constant integer:=20' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_pause_assessment_job(uuid,uuid,text)')),''))>0 and position('''held''' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_blueprint_urgent_details(uuid,uuid)')),''))>0 as blueprint_writer_resume,not exists(select 1 from public.spry_campaign_templates where position('Your Blueprint will be ready within 72 hours' in body)>0 or position('72-hour delivery clock' in body)>0 or position('72-hour Blueprint clock' in subject)>0) as blueprint_72h_aim,exists(select 1 from public.spry_schema_version where migration='blueprint-three-tries') as blueprint_three_tries,exists(select 1 from public.spry_schema_version where migration='blueprint-comped-fulfillment') as blueprint_comped_fulfillment,exists(select 1 from public.spry_schema_version where migration='blueprint-comped-lifecycle') as blueprint_comped_lifecycle,exists(select 1 from public.spry_schema_version where migration='blueprint-ai-calls-cap-hold') as blueprint_ai_calls_cap_hold,exists(select 1 from public.spry_schema_version where migration='blueprint-paid-tries') and exists(select 1 from information_schema.columns where table_schema='public' and table_name='spry_automation_jobs' and column_name='free_tries') as blueprint_paid_tries,exists(select 1 from public.spry_schema_version where migration='blueprint-writer-progress') as blueprint_writer_progress,not exists(select 1 from public.spry_campaign_templates where position('senior member of our team' in body)>0 or position('senior member of our team' in subject)>0 or position('financial workbook' in body)>0 or position('drag-and-drop AI setup file' in body)>0) as email_claims_v7,to_regclass('public.spry_retention_policy') is not null as retention_v7,to_regprocedure('public.spry_purge_files(boolean)') is not null as file_deletion_v7,to_regprocedure('public.spry_restore_gate()') is not null and to_regclass('public.spry_proof_records') is not null as deletion_routine_v7,exists(select 1 from public.spry_campaign_templates where kind='files_reminder_daily') and to_regclass('public.spry_intake_autosave_eligible') is not null as deletion_emails_v7,position('then reported_microusd else reserved_microusd end),0) into life from' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),''))>0 and position('then reported_microusd else reserved_microusd end),0) into life from' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_ai_cloudflare_fallback(uuid,text,bigint,bigint,uuid)')),''))>0 as blueprint_retry_allowance,position('r.provider not in (''openai'',''anthropic'',''gemini'',''cloudflare'')' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_validate_review_receipt()')),''))>0 as review_receipt_providers,(select count(*) from public.spry_campaign_templates where kind in ('assessment_welcome','implementation_welcome') and enabled and not marketing and subject like 'Payment received:%')=2 as customer_welcome_emails,to_regprocedure('spry_private.wl_entitled(uuid)') is not null and exists(select 1 from information_schema.columns where table_schema='public' and table_name='spry_commercial_settings' and column_name='fulfillment_access_enabled') as pre_release_fulfillment_hardening,to_regprocedure('spry_private.p4_work_amendment_capacity(public.spry_wl_projects,bigint)') is not null as p4_negotiated_amendments,to_regprocedure('public.spry_p4_partnership_signature_ready(uuid)') is not null and exists(select 1 from information_schema.columns where table_schema='public' and table_name='spry_commercial_settings' and column_name='p4_partnership_checkout_enabled') as p4_partnership_payment,to_regprocedure('public.spry_p4_authorize_partnership_order(uuid,text,uuid,text,text,uuid,uuid)') is not null and to_regprocedure('public.spry_p4_reserve_partnership_signature(uuid,uuid,text,uuid,integer)') is not null and exists(select 1 from information_schema.columns where table_schema='public' and table_name='spry_orders' and column_name='p4_partnership_request_id') as p4_partnership_signing,to_regprocedure('public.spry_p4_issue_partnership_quote(uuid,integer,bigint,bigint,jsonb,date,uuid)') is not null and to_regprocedure('public.spry_p4_save_daily_digest(date,jsonb,jsonb)') is not null as p4_partnership_proposals,to_regprocedure('spry_private.p4_expense_capacity(public.spry_wl_projects,bigint)') is not null as p4_commercial_amendments,to_regprocedure('public.spry_p4_notice_recipient(uuid,uuid)') is not null as p4_delivery_closeout,to_regprocedure('spry_private.p4_packet_candidate(text,text[])') is not null as p4_structured_packet,to_regprocedure('public.spry_p4_code_email_allowed(text,text)') is not null as p4_private_code_auth,to_regprocedure('spry_private.wl_action_before_relay(text,jsonb)') is not null as p4_private_relay,to_regprocedure('spry_private.wl_p4_paid(uuid,uuid)') is not null and exists(select 1 from pg_indexes where schemaname='public' and indexname='spry_wl_p4_active_invoice_stage') as p4_partner_commercial,to_regprocedure('public.spry_p3_closeout_summary()') is not null and to_regprocedure('public.spry_p3_enqueue_escalation()') is not null as p3_final_closure,to_regprocedure('public.spry_p3_save_provider_digest(date,jsonb)') is not null as p3_provider_digest,position('qualified_contacts_30d' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_p3_measurement_summary()')),''))>0 as p3_lean_finance,to_regprocedure('public.spry_p3_record_order_cost(uuid,uuid,uuid,bigint,text,uuid)') is not null as p3_observed_economics,to_regprocedure('public.spry_p3_measurement_summary()') is not null as p3_measurement,to_regprocedure('public.spry_p3_experiment_summary()') is not null as p3_conversion_experiments,to_regprocedure('public.spry_p3_conversion_summary()') is not null as p3_conversion_operations,to_regprocedure('public.spry_p2_engagement_summary()') is not null as p2_acquisition_engagement,to_regprocedure('public.spry_p2_lifecycle_version()') is not null as p2_acquisition_lifecycle,to_regprocedure('public.spry_acquisition_summary()') is not null as p2_acquisition_attribution,to_regprocedure('public.spry_optional_consultation_version()') is not null as optional_consultation,to_regprocedure('public.spry_save_p0_intake(uuid,uuid,integer,jsonb,boolean)') is not null as p0_fulfillment,to_regprocedure('public.spry_apply_p0_checkout_event(uuid,text,integer,text,text,text)') is not null as p0_blueprint_activation,to_regprocedure('public.spry_finalize_implementation_cancellation(uuid,uuid,uuid,text,text,bigint,text,text)') is not null as lean_provider_cancellation,to_regprocedure('public.spry_kickoff_booking(uuid,uuid,text)') is not null as lean_kickoff_booking,position('implementation_ever_paid' in coalesce(pg_get_viewdef(to_regclass('public.spry_lifecycle_eligible')),''))>0 as lean_direct_kickoff,position('direct payment mismatch' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_apply_payment(uuid,text,integer,text)')),''))>0 as lean_direct_payment,position('direct scope or owner mismatch' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_implementation_signature(uuid,uuid,text,uuid,integer)')),''))>0 as lean_direct_signing,to_regprocedure('public.spry_authorize_direct_order(uuid,text,integer,uuid)') is not null as lean_direct_order,to_regclass('public.spry_direct_transformations') is not null and to_regprocedure('public.spry_direct_intake(uuid,text,text,text,jsonb,integer)') is not null and to_regprocedure('public.spry_approve_direct_scope(uuid,uuid,integer,jsonb)') is not null as lean_direct_transformation,to_regprocedure('public.spry_observe_payment_versioned(uuid,text,bigint,bigint,bigint,text,timestamptz,bigint)') is not null and to_regprocedure('public.spry_defer_payment_reconciliation(uuid,timestamptz,bigint)') is not null and exists(select 1 from pg_trigger where tgrelid=to_regclass('public.spry_payment_exceptions') and tgname='spry_invalidate_payment_observation' and tgenabled='O') as lean_payment_event_guard,to_regprocedure('public.spry_observe_payment_if_current(uuid,text,bigint,bigint,bigint,text,timestamptz)') is not null as lean_payment_observation,to_regprocedure('public.spry_cancel_unattempted_implementation(uuid,uuid,uuid,text)') is not null and exists(select 1 from pg_indexes where schemaname='public' and indexname='spry_one_blueprint_credit' and indexdef like '%canceled%') as lean_credit_cancellation,exists(select 1 from pg_trigger where tgrelid=to_regclass('public.spry_agreement_templates') and tgname='spry_validate_agreement_version' and tgenabled='O') as lean_contract_library,coalesce((select pg_get_functiondef(to_regprocedure('public.spry_record_cal_booking(text,text,text,text,text,text,timestamptz,timestamptz,timestamptz)')) like '%Transfer only a previously verified receipt%'),false) as lean_cal_reschedule,exists(select 1 from pg_trigger where tgrelid=to_regclass('public.spry_orders') and tgname='spry_bind_blueprint_credit' and tgenabled='O') as lean_implementation_credit,exists(select 1 from information_schema.columns where table_schema='public' and table_name='spry_orders' and column_name='checkout_recovery_hash') and coalesce((select pg_get_functiondef(to_regprocedure('public.spry_reuse_diagnostic(uuid,uuid,uuid,text,jsonb,text,integer)')) like '%ai-time-savings-audit%'),false) as lean_customer_recovery,to_regprocedure('public.spry_finish_and_publish_assessment(uuid,uuid,text,text,uuid,uuid,jsonb)') is not null as assessment_auto_publication,to_regclass('public.spry_blueprint_policy_versions') is not null as blueprint_editorial,to_regprocedure('public.spry_blueprint_approve_batch(jsonb,boolean)') is not null and to_regclass('public.spry_blueprint_owner_notes') is not null as blueprint_human_review,to_regclass('public.spry_cal_reconcile_state') is not null as cal_reconciliation,to_regclass('public.spry_cal_ownership') is not null as cal_ownership,to_regprocedure('public.spry_cal_scheduled_summary()') is not null as cal_lifecycle,to_regclass('public.spry_cal_bookings') is not null as cal_bookings,to_regclass('public.spry_strategy_calendar_verifications') is not null as strategy_calendar_verifications,to_regclass('public.spry_invitation_access_evidence') is not null as invitation_access_evidence,to_regclass('public.spry_blueprint_notice_config') is not null as blueprint_ready_notice,to_regprocedure('public.spry_unified_service_alerts_version()') is not null as unified_service_alerts,to_regclass('public.spry_service_delivery_overview') is not null as unified_service_delivery,to_regclass('public.spry_lifecycle_delivery_receipts') is not null as lifecycle_delivery_receipts,to_regprocedure('public.spry_enqueue_lifecycle_alerts()') is not null as lifecycle_exception_alerts,to_regprocedure('public.spry_next_paid_invitation()') is not null as invitation_recovery,to_regprocedure('public.spry_strategy_booking_receipt(uuid,uuid,timestamptz)') is not null as strategy_booking_receipts,to_regprocedure('public.spry_log_concierge_workload(uuid,uuid,date,text,integer)') is not null as concierge_workload,to_regprocedure('public.spry_bind_lifecycle_payload(uuid,uuid,text)') is not null as lifecycle_payload,to_regprocedure('public.spry_record_payment_hold_review(uuid,text,integer,text,text)') is not null as checkout_hold_reviews,to_regclass('public.spry_checkout_exception_receipts') is not null as checkout_exception_receipts,to_regclass('public.spry_checkout_event_receipts') is not null as checkout_event_receipts,to_regclass('public.spry_checkout_rotations') is not null as checkout_recovery,to_regprocedure('public.spry_apply_checkout_event(uuid,text,integer,text,text,text)') is not null as checkout_event_reconciliation,to_regclass('public.spry_founders') is not null as portal,to_regclass('public.spry_contacts') is not null as funnel,to_regclass('public.spry_automation_jobs') is not null as automation,to_regclass('public.spry_commercial_settings') is not null as commercial,to_regclass('public.spry_launch_settings') is not null as launch,to_regclass('public.spry_ai_budget') is not null as hardening,to_regclass('public.spry_wl_projects') is not null as fulfillment,to_regprocedure('public.spry_growth_summary()') is not null as growth,to_regprocedure('public.spry_concierge_summary()') is not null as concierge_attribution,to_regprocedure('public.spry_concierge_attribution_version()') is not null as concierge_attribution_v2,to_regclass('public.spry_external_signatures') is not null as signwell,to_regprocedure('public.spry_prepare_signed_checkout(uuid)') is not null as signed_checkout,to_regprocedure('public.spry_reserve_assessment_ai(uuid,uuid,text,bigint,bigint)') is not null as assessment_recovery,to_regclass('public.spry_assessment_reviews') is not null as assessment_fulfillment,to_regprocedure('public.spry_bind_assessment_notice_payload(uuid,uuid,text)') is not null as assessment_notice_payload,to_regprocedure('public.spry_assessment_reconciliation_allowed()') is not null as assessment_reconciliation,to_regprocedure('public.spry_validate_review_receipt()') is not null as assessment_review_integrity,to_regclass('public.spry_publication_review_bindings') is not null as assessment_publication_binding,to_regclass('public.spry_assessment_notice_replacements') is not null as assessment_notice_recovery,to_regclass('public.spry_assessment_cost_comparisons') is not null as assessment_cost_comparison,to_regprocedure('public.spry_reuse_diagnostic(uuid,uuid,uuid,text,jsonb,text,integer)') is not null as diagnostic_reuse,to_regclass('public.spry_diagnostic_withdrawals') is not null as diagnostic_withdrawal,to_regprocedure('public.spry_revoke_diagnostic_code(uuid,text)') is not null as diagnostic_revocation,to_regprocedure('public.spry_request_diagnostic_privacy(uuid,uuid)') is not null as diagnostic_privacy_request,to_regprocedure('public.spry_record_privacy_disposition(uuid,uuid,uuid,integer,text,text)') is not null as diagnostic_privacy_disposition,exists(select 1 from pg_trigger where tgrelid=to_regclass('public.spry_assessments') and tgname='spry_diagnostic_privacy_hold' and tgenabled='O') and exists(select 1 from pg_trigger where tgrelid=to_regclass('public.spry_diagnostic_privacy_requests') and tgname='spry_apply_diagnostic_privacy_hold' and tgenabled='O') as diagnostic_privacy_hold,exists(select 1 from pg_constraint where conrelid=to_regclass('public.spry_diagnostic_privacy_dispositions') and conname='spry_diagnostic_privacy_dispositions_outcome_check' and pg_get_constraintdef(oid) like '%provider_reconciled%') as diagnostic_privacy_resolution,to_regprocedure('public.spry_purge_intake(uuid,boolean)') is not null as intake_retention,position('Flagged draft (REVIEW_UNRESOLVED) saved for founder review' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_finish_assessment_job(uuid,uuid,text,text,text,text,jsonb)')),''))>0 as blueprint_save_flagged_drafts,to_regclass('public.spry_founder_flag_feedback') is not null and to_regprocedure('public.spry_blueprint_release_due()') is not null and to_regprocedure('public.spry_blueprint_schedule_release(uuid,integer,text,timestamptz,text)') is not null and to_regprocedure('public.spry_blueprint_override_flag(uuid,integer,text,text,boolean)') is not null as blueprint_founder_cockpit,to_regclass('public.spry_founder_team_events') is not null and to_regprocedure('public.spry_founder_team_list()') is not null and to_regprocedure('public.spry_founder_team_grant(uuid,boolean,text)') is not null and to_regprocedure('public.spry_founder_team_revoke(uuid,text)') is not null as blueprint_founder_team_access,to_regclass('public.spry_order_refunds') is not null and to_regclass('public.spry_order_notices') is not null and to_regprocedure('spry_private.goodwill_refunded_cents(uuid)') is not null as order_financials_refunds,exists(select 1 from information_schema.columns where table_schema='public' and table_name='spry_clients' and column_name='retention_hold') and to_regclass('public.spry_privacy_deletion_events') is not null and to_regprocedure('public.spry_delete_delivered_blueprint(uuid,text,uuid)') is not null as founder_privacy_controls,position('p_role in (''founder'',''agency'')' in coalesce(pg_get_functiondef(to_regprocedure('spry_private.spry_p4_code_email_allowed(text,text)')),''))>0 as founder_fulfillment_access,to_regclass('public.spry_referral_codes') is not null and to_regprocedure('public.spry_bind_referral_code(uuid,uuid,text,text)') is not null and exists(select 1 from public.spry_campaign_templates where kind='blueprint_momentum_check' and enabled and not marketing) as post_purchase_drip_referral,position($s$role_name='independent_review' and p_output<=48000)$s$ in coalesce(pg_get_functiondef(to_regprocedure('public.spry_reserve_assessment_provider(text,text,text,bigint,bigint,uuid,uuid,uuid,integer,uuid)')),''))>0 as review_high_thinking,position('''directory_reader''' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_capture(uuid,text,text,text,text,jsonb)')),''))>0 and position('''directory_reader''' in coalesce(pg_get_functiondef(to_regprocedure('public.spry_claim_assessment_notice()')),''))>0 as directory_reader,exists(select 1 from public.spry_schema_version where migration='buyer-open-link') as buyer_open_link,exists(select 1 from public.spry_schema_version where migration='blueprint-no-call-cap') as blueprint_no_call_cap,exists(select 1 from public.spry_schema_version where migration='blueprint-watch-alerts') as blueprint_watch_alerts,exists(select 1 from public.spry_schema_version where migration='blueprint-founder-resume') as blueprint_founder_resume,exists(select 1 from public.spry_schema_version where migration='free-revision-once') as free_revision_once,exists(select 1 from public.spry_schema_version where migration='revision-request-and-drip') as revision_request_and_drip,exists(select 1 from public.spry_schema_version where migration='revision-box-unlimited') as revision_box_unlimited,exists(select 1 from public.spry_schema_version where migration='revision-request-customer') as revision_request_customer,exists(select 1 from public.spry_schema_version where migration='revision-box-one-text') as revision_box_one_text,exists(select 1 from public.spry_schema_version where migration='founder-queue-customer') as founder_queue_customer,exists(select 1 from public.spry_schema_version where migration='portal-request-message-wider') as portal_request_message_wider,exists(select 1 from public.spry_schema_version where migration='blueprint-founder-rewrite-cap') as blueprint_founder_rewrite_cap,exists(select 1 from public.spry_schema_version where migration='gift150-permanent') as gift150_permanent,exists(select 1 from public.spry_schema_version where migration='referral-gift-email') as referral_gift_email,exists(select 1 from public.spry_schema_version where migration='auto-revision') as auto_revision,exists(select 1 from public.spry_schema_version where migration='autorev-restart-after-dead-draft') as autorev_restart_after_dead_draft,exists(select 1 from public.spry_schema_version where migration='education-emails-v2') as education_emails_v2,exists(select 1 from public.spry_schema_version where migration='blueprint-founder-no-budget-refusal') as blueprint_founder_no_budget_refusal,exists(select 1 from public.spry_schema_version where migration='comped-service-emails') as comped_service_emails,exists(select 1 from public.spry_schema_version where migration='written-intake-emails') as written_intake_emails,exists(select 1 from public.spry_schema_version where migration='revision-requests-close') as revision_requests_close,exists(select 1 from public.spry_schema_version where migration='not-a-flag') as not_a_flag,exists(select 1 from public.spry_schema_version where migration='directory-suggestions') as directory_suggest,exists(select 1 from public.spry_schema_version where migration='blueprint-tool-rows') as blueprint_tool_rows,exists(select 1 from public.spry_schema_version where migration='review-findings-40') as review_findings_40,exists(select 1 from public.spry_schema_version where migration='read-usage-ledger') as read_usage_ledger,exists(select 1 from public.spry_schema_version where migration='invoice-paid') as invoice_paid,exists(select 1 from public.spry_schema_version where migration='grid-welcome-email') as grid_welcome_email,exists(select 1 from public.spry_schema_version where migration='payment-notice-per-event') as payment_notice_per_event,exists(select 1 from public.spry_schema_version where migration='checkout-amount-mismatch') as checkout_amount_mismatch,exists(select 1 from public.spry_schema_version where migration='paid-order-refused') as paid_order_refused,exists(select 1 from public.spry_schema_version where migration='notice-payload-keep') as notice_payload_keep";

// Her ruling 5 Dec 2026: Blueprint writing is generous; the We Keep You Spry Claude workspace's $100/month provider limit
// is the only stop for a runaway loop. Microdollars: a rolling day $100 and $100 per Blueprint lifetime (the engine
// ceiling, her order 20 Dec 2026; was $80 since 10 Dec, when the writer's output cap rose to 96,000 tokens). Research:
// $22 a rolling day, the engine's own worst-case research for one Blueprint ($10.86M) doubled and rounded up to a whole
// dollar, and a test keeps it from drifting. It was $0 on 19 Dec 2026, which refused every research call and (waiting
// an hour at a time) killed every Blueprint. Applied with greatest(): a higher owner setting is never lowered.
// Cost never blocks a Blueprint (her ruling 20 Dec 2026: "i dont want cost to block a blueprint ... i would like to not cap it"):
// every budget is the database's own maximum ($1,000; the columns check 0..1e9 microusd). One Blueprint's worst-case
// reservation is about $393 (server/blueprint-spend.mjs worstCase), so none of these binds on a Blueprint; cost is watched
// by alerts (spend past $250, margin under 50%), never by a stop.
export const GENEROUS_BUDGET=Object.freeze({daily:1000000000,blueprint:1000000000,research:1000000000});
export const generousBudgetSQL=()=>`update public.spry_ai_budget set daily_microusd=greatest(daily_microusd,${GENEROUS_BUDGET.daily}),assessment_microusd=greatest(assessment_microusd,${GENEROUS_BUDGET.blueprint}),research_daily_microusd=greatest(research_daily_microusd,${GENEROUS_BUDGET.research}) where id`;
export const generousBudgetReadback=row=>Number(row?.daily_microusd)>=GENEROUS_BUDGET.daily&&Number(row?.assessment_microusd)>=GENEROUS_BUDGET.blueprint&&Number(row?.research_daily_microusd)>=GENEROUS_BUDGET.research;
