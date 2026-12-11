# XRC Education Verification: Status and Roadmap

## Executive status

XRC now has a code foundation for category-based Education records and a consented, field-scoped institution verification lifecycle. It is not yet a live institution verification network.

The current system can collect and organize an Education claim, preserve its category and evidence links, prepare a request for selected fields, and accept a signed response from an institution that has been configured by an operator. The institution registry starts empty. No school login, institution API, request delivery, WAEC connection, or live partnership is configured by this work.

Until a real source is authorized, connected, deployed, and tested end to end, Education claims remain self-asserted. Uploaded evidence can support a claim but does not make it issuer-verified.

## What is implemented in the code

### Education records

- The owner chooses **Primary**, **Secondary**, or **Tertiary** when adding an Education record.
- A profile can have one published Primary record and one published Secondary record. A Tertiary record can be added for each separate program or qualification.
- A single Primary or Secondary record can retain multiple schools attended. Secondary records can also retain examination board, qualification, examination year, and result status.
- New Education records require a category in the application and database. Existing records are left uncategorized rather than guessed; owners can categorize them in XRC.
- Both the current XRC Records composer and the older claims-entry surface pass the category through to persistence.
- Categories and approved public Education details are carried through the live profile and portable credential projections. Private institution responses are not placed in the public share projection.

### Evidence and verification

- Claims, supporting evidence, source observations, and institution responses remain distinct. A claim is not upgraded merely because a file was uploaded, evidence was linked, or an institution signed a response.
- Institution requests record the owner, record, selected fields, consent version, consent time, and lifecycle history.
- Requested fields are restricted by Education category. The UI shows only active sources that explicitly support that category.
- The source registry has no seeded institutions. The interface explains that requests are prepared, not sent, and that XRC does not ask for a school password.
- A server-side Edge Function validates Ed25519-signed responses against the configured institution key, request scope, request/record identity, and response time window.
- A valid response and its comparison result are retained as private evidence and history. Field matches, discrepancies, and insufficient claim detail have distinct outcomes; even a match confirms only the requested fields.
- Owners can cancel a prepared request before it is sent.
- The response protocol and category rules are documented in the Edge Function README.

### Relevant implementation

- Schema and request lifecycle: `supabase/migrations/145_xrd_institution_verification.sql` and `supabase/migrations/146_xrd_education_levels.sql`
- Education rules and fields: `src/services/evidence/xrdEducationLevels.js`
- Record persistence: `src/services/evidence/xrdRecordService.js`
- Owner workflow: `src/components/xrd/sections/LiveClaimComposer.jsx`, `Records.jsx`, and `InstitutionVerificationPanel.jsx`
- Signed response endpoint and protocol: `supabase/functions/xrd-institution-response/`
- Protocol details: `supabase/functions/xrd-institution-response/README.md`

## What is not implemented or confirmed

These are material launch dependencies, not implied capabilities:

1. **Database deployment:** The two migrations have not been applied to or validated against the target Supabase database as part of this work.
2. **Edge Function deployment:** The response function has not been type-checked with Deno or deployed to the target project.
3. **Institution onboarding:** There are no confirmed institutions, agreements, keys, endpoints, or enabled source records.
4. **Request delivery and authorization:** There is no institution search/authentication redirect, OAuth/OIDC consent with an issuer, API dispatch, delivery status, retry workflow, or institution-facing integration.
5. **Issuer-specific adapters:** The signed-response protocol is a shared contract, not an adapter for a particular school, registry, or examination board.
6. **Production operational controls:** Institution key provisioning/rotation/revocation, alerting, response support, integration monitoring, and incident procedures need to be established before production use.
7. **Issuer-specific comparison and correction:** Data normalization, name/identity matching, aliases, transfer histories, changed records, appeals, and issuer corrections need to be agreed and tested with each source.
8. **Automated refresh:** No periodic refresh, re-verification, revocation feed, or credential-expiry workflow is configured.
9. **Primary and Secondary pathways:** The record categories and field lists exist, but no primary/secondary registry, school, or examination authority has been connected.
10. **Upload extraction:** This foundation does not add document OCR or automatic extraction. If added later, extracted details must remain a draft for owner review and submitted documents must remain evidence rather than proof of authenticity.

## What participating institutions must provide

An institution or authorized data provider must agree to the scope and operating model before being listed as active. At minimum, onboarding needs:

- **Authority and agreement:** Proof that the organization may disclose the specified records; a signed data-sharing/processing agreement; named technical and operational contacts; jurisdiction, retention, deletion, breach, and support terms.
- **Student-controlled permission:** A reliable way to authenticate the student at the institution and obtain consent for the exact fields and purpose. Students must never provide their school password to XRC. The institution should return only fields the student authorized.
- **Authoritative data semantics:** A field-by-field definition of what the source can attest to, source-of-truth rules, identifier requirements, date/result formats, and how corrections or revoked/changed awards are represented.
- **Secure transport and identity:** A documented API or callback, TLS, request authentication, replay/idempotency behavior, rate limits, test and production environments, and a way to correlate a response to a consented XRC request.
- **Signed response keys:** An institution-controlled Ed25519 signing key, secure private-key custody, public-key registration, key rotation and emergency revocation contacts, plus test vectors. Private keys must never be given to the browser or committed to the repository.
- **Service expectations:** Expected response times, availability, maintenance notices, failure codes, retry rules, escalation path, and a way to investigate a disputed or unrecognized result.
- **Permitted scope and cost:** Explicitly documented fees, restrictions, and acceptable-use terms. XRC must not imply a source is free or bypass its verification/payment controls.

### Special case: WAEC or another examination authority

The current application can record examination-board details and can model a source that supports Secondary records. That is not a WAEC connection. Before offering WAEC verification, Xeevia must obtain an authorized route and confirm what candidate identifiers, consent, fees, limits, and response semantics WAEC permits. No board should be represented as connected until the integration is authorized, tested, and activated.

## Remaining work, ownership, and recommended order

| Priority | Work | Primary owner | Completion evidence |
|---|---|---|---|
| 0 — deployment readiness | Review migrations against the target schema; apply 145 then 146 in a non-production environment; confirm existing rows, RLS, grants, indexes, and RPC behavior; deploy the Edge Function and verify required secrets/configuration without exposing them. | Xeevia engineering / Supabase operator | Migration output, schema checks, deployed function health, and smoke-test results. |
| 1 — honest test connector | Build a visibly labeled **Test only — not real verification** path using test keys and synthetic records. Exercise consent, prepared/cancelled states, signed matched/discrepant/indeterminate responses, bad signatures, expiry, replay, and private/public views. Never seed the production directory with a fake partner. | Xeevia engineering + QA | Automated integration tests and a test environment walkthrough; no test result can be mistaken for an issuer result. |
| 2 — select one real partner | Choose one institution with a clear legal route and a manageable read-only API. Agree on fields, identity matching, authorization, security, cost, retention, and support. Prefer a tertiary institution/provider for the first pilot because it aligns with the currently modeled digital source fields; selection must be based on actual partner readiness. | Xeevia partnerships/product + institution | Signed agreement, approved data-flow diagram, field mapping, named contacts, test credentials, and production approval. |
| 3 — implement that partner | Add an issuer-specific authorization and dispatch adapter, delivery/awaiting state transitions, retries/idempotency, callback or polling, request cancellation/expiry behavior, mapping to the signed response contract, and operator key lifecycle. Keep credentials server-side. | Xeevia engineering + institution IT/security | End-to-end test from owner consent through issuer authentication, source response, stored provenance, and owner-visible result. |
| 4 — controlled pilot | Start with a small, consented user cohort. Monitor latency, error rates, unmatched identities, disputes, and support cases. Reconcile results with the issuer and pause the source quickly if key or data integrity is questioned. | Xeevia operations + institution support | Pilot review, signed operational runbook, acceptable accuracy/latency, and go/no-go approval. |
| 5 — expand by evidence | Add additional tertiary sources, then evaluate Secondary/exam-board sources, then Primary registries where there is an authorized route. Add refresh/revocation and document extraction only with their own consent, safety, and provenance requirements. | Xeevia product/partnerships + each source | Separate authorization, adapter tests, deployment approval, and support ownership for every source. |

### Product and engineering completion checklist

- [ ] Confirm migrations 145 and 146 apply cleanly to a copy of the actual target schema and do not conflict with current data.
- [ ] Verify owner-only reads/writes, public projection exclusions, and request/response retention in a deployed Supabase environment.
- [ ] Type-check and deploy the Edge Function; test Ed25519 key import and response handling in the deployed runtime.
- [ ] Add end-to-end coverage for request creation, cancel/expiry, signed response, repeat response, wrong issuer/record, invalid scope, mismatch, and insufficient claim details.
- [ ] Decide and implement the explicit transition from prepared to awaiting delivery as part of the first real connector; a prepared request is not evidence that an institution was contacted.
- [ ] Add a test-only connector that cannot be mistaken for a real institution or verification.
- [ ] Add owner-facing wording for the exact fields verified, the source, timestamp, comparison result, and any limitations.
- [ ] Establish operator controls for activating/suspending a source and rotating/revoking its signing key.
- [ ] Complete an accessibility pass and manual UI review for category creation, legacy categorization, consent selection, error states, and mobile layouts.
- [ ] Keep WAEC, school, and other source claims out of marketing/UI until that source is contracted and live.

## How XRC should position this

XRC is best positioned as a portable, permissioned evidence and verification layer—not as a central database that silently collects every student record. A user can start with a self-asserted claim or private document evidence; XRC organizes it, links it to provenance, and upgrades confidence only when an authorized source returns an attributable result. Institutions retain control of their records and disclosure rules, while the student chooses what to request and what to share.

The durable differentiator is the complete, inspectable chain: **claim → consented fields → source response → validation/comparison → private evidence and history → user-controlled sharing**. Automation should reduce repeated manual work without hiding uncertainty or turning an uploaded file into a false verification badge.

## Validation completed for the current code

- Focused Education and institution verification tests: **10 suites, 91 tests passed**.
- ESLint on the changed application/service paths: **0 errors**; it reported 7 warnings in `EvidenceProfileWorkspace.jsx` (hook dependencies and a loop closure).
- `git diff --check`: passed.
- `npm run build`: exited with status 1 during optimized production build after the environment checks, without a compiler diagnostic. The build is therefore **not confirmed passing**.
- Supabase CLI, Deno, and PostgreSQL CLI were unavailable; migrations and Edge Function deployment/type-check remain unverified.

The current worktree also contains unrelated existing changes. Those have been left untouched.
