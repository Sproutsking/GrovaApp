# XCoC Research and Vision

**Status:** Research direction and staged engineering proposal; not a deployed protocol specification.

## Executive summary

XRC is the wider record, evidence, and provenance infrastructure. **XCoC (XRC Chain of Chains)** is the proposed coordination layer that would make separate XRC streams independently checkable as one evolving system.

The central idea is to keep application data and event streams off public blockchains, while periodically committing to the state of those streams in a compact, verifiable way. That could reduce public-chain transaction costs and avoid publishing personal data. It does not, by itself, make XRC decentralized or make a claim true. Stronger trust requires explicit event rules, verifiable checkpoints, independently operated witnesses, privacy-safe proofs, and a governance model that users and institutions can inspect.

The supplied research is a useful product and protocol hypothesis. It should guide experiments, not be described as a completed standard or proven blockchain-equivalent system.

## First principles

1. **Keep the statement separate from the proof of its history.** A student’s degree claim, an institution’s response, and the XRC event that records that response are different objects.
2. **Integrity is not truth.** A hash can detect a change relative to a known commitment. It cannot establish that the original event was accurate, authorized, or honestly reported.
3. **Record only what is needed.** Personal data and provider payloads stay off public chains. Public verification should reveal a minimal receipt, not a private event or the identity of every participant.
4. **Consent and permissions govern access.** A public commitment must not silently publish an event, its subjects, its contents, or the fact that a sensitive interaction occurred.
5. **Make trust assumptions visible.** A system controlled by one service and database remains dependent on that operator, even if its records are hash-linked.
6. **Let different streams evolve independently.** Engagement, account, content, permission, system, transaction, and XRD lifecycle events have different meaning and sensitivity.
7. **Build in stages.** Keep today’s integrity guarantees precise while designing toward stronger independent verification.

## What XCoC means in this project

XRC currently organizes records into typed streams. XCoC is the proposed layer above those streams:

- **Stream:** an ordered sequence of events of one registered type, such as XERC engagement events or XDRC XRD claim/evidence lifecycle events.
- **Stream head:** the latest committed hash and sequence for one stream.
- **Checkpoint:** a versioned statement of the stream heads included at a particular point in time.
- **Root of roots:** a cryptographic commitment to the checkpoint’s stream-head set, potentially represented as a Merkle root.
- **Inclusion proof:** evidence that a specific event or stream head was included in a checkpoint, without requiring the verifier to trust a screenshot or a live database query.
- **Witness:** an independent party that validates and signs a checkpoint according to published rules.
- **Anchor:** an independently timestamped or externally recorded checkpoint commitment. An anchor can make later rewriting detectable after that point; it does not validate the underlying claims.
- **Receipt:** a minimal, audience-appropriate proof that an allowed event or claim reference was included in a checkpoint. A receipt is not the event’s private payload.

The exact checkpoint interval, tree construction, signing format, witness quorum, anchor mechanism, retention policy, and receipt format remain design decisions. They must be specified and tested before any of these terms are used as shipped capabilities.

## Proposed architecture

### 1. Domain event

An application action creates a typed event with a stable identifier, actor, affected entity references, event schema version, and timestamp. The event should contain only the fields needed to explain the transition. Large files and raw provider responses remain in access-controlled storage, referenced by private identifiers or carefully designed commitments.

An event can truthfully mean “the system recorded that an action occurred.” It must not be phrased as “the system proved the person’s real-world claim” unless a separate source and verification method justify that statement.

### 2. Per-stream append and integrity

The server validates the event envelope, assigns or checks its idempotency key, canonicalizes the payload, and appends it to the correct stream. The record commits to the previous record and receives an ordered sequence. Retrying an identical event must not silently create a second logical action.

Current code already has stream types, a server-computed v4 append path, transactional database capture for selected domain events, and per-stream hash/sequence tracking. These are useful foundations for XCoC, but they are not global coordination or independent witnessing.

### 3. Checkpoint coordinator — future

A coordinator periodically captures a deterministic snapshot of the current stream heads. The checkpoint must identify:

- protocol and schema versions;
- checkpoint sequence and time;
- the exact stream set and each included head/sequence;
- the canonicalization and hashing algorithms;
- the previous checkpoint reference;
- any missing, paused, or newly introduced streams.

The checkpoint itself should be append-only and reproducible by independent implementations. Changing the included streams or serialization rules must produce a different verifiable commitment.

### 4. Merkle commitment and inclusion proof — future

The coordinator can build a Merkle tree over the checkpoint entries and publish its root. A verifier should be able to check:

1. the event’s own stream-chain relationship;
2. the event or stream head’s inclusion in a particular checkpoint;
3. the checkpoint’s place in the checkpoint history;
4. any witness signatures and external anchors required by policy.

Proof formats need test vectors and cross-language implementations. A Merkle proof demonstrates inclusion in the committed set; it does not prove that the set was complete, that the event was valid, or that its source was honest.

### 5. Independent witnesses and anchors — future

One operator can rewrite a database and recompute every later hash before publishing a commitment. Independent witnesses can make this harder by fetching or receiving checkpoints, validating continuity and protocol rules, and signing only what they accept. External timestamping or anchoring can make a checkpoint’s existence at a point in time independently observable.

The system must document who can operate witnesses, how they are selected, what quorum is needed, how equivocation is detected, how keys are rotated or revoked, and what users can do if witnesses disagree. An anchor should be optional and privacy-preserving; putting every event on a public blockchain is neither necessary nor desirable.

### 6. Selective, privacy-safe receipts — future

XRD, an institution, an employer, or a verifier may need proof of one fact without access to the full history. A receipt should disclose only the minimum agreed claim, provenance, checkpoint reference, and proof needed for its audience.

Do not treat a plain hash of personal or low-entropy data as private: a verifier may guess candidate values and compare their hashes. Prefer commitments designed for the disclosure requirement, with randomization and well-defined key handling. Zero-knowledge proofs or selective-disclosure credentials may be evaluated later, but should not be promised before implementation, security review, and interoperable test coverage.

### 7. XRC Oracle and XRD presentation

XRD is the user-facing surface for claims, evidence, sources, permissions, and verification history. XRC Oracle is a permission-aware query surface over available records and event history. XCoC proofs may eventually let either surface explain the integrity path behind a record.

Oracle answers must distinguish:

- an owner assertion;
- evidence imported from a provider;
- an institution-authenticated response;
- an XRC event recording an action;
- a hash-chain integrity check;
- a checkpoint inclusion proof;
- an independent witness or anchor.

These are different assurance statements. One must never be rendered as another.

## Trust model: current and target

| Property | Current foundation | XCoC target |
|---|---|---|
| Stream separation | Registered typed streams, including XDRC for XRD lifecycle. | Versioned stream contracts with documented event schemas and migrations. |
| Event ordering | Database-backed per-stream append and sequence. | Independently reproducible order and checkpoint continuity across streams. |
| Tamper evidence | Server-computed hash-linked records and verification helpers. | Event-to-stream and stream-to-checkpoint inclusion proofs, checked by independent software. |
| Resistance to operator rewrite | Limited: an operator with database control can alter unanchored history and rebuild its hashes. | Rewrite attempts become detectable after independent witnesses and/or anchors have observed a checkpoint. |
| Claim truth | Not provided by a hash chain. It depends on source evidence, authority, and verification method. | Still not provided by a checkpoint; source and issuer verification remain separate. |
| Privacy | Database access policies and application projections constrain reads. | Minimal receipts and selective disclosure in addition to access controls. |
| Decentralization | Not established by off-chain storage or stream count. | A measured property based on independent witness control, key custody, and governance. |

It is therefore not accurate today to describe XRC/XCoC as having the same trust properties as a public blockchain. The goal is to make the cost, privacy, and integrity trade-offs better suited to real product data, then earn stronger trust through independently verifiable commitments.

## XRD and engagement stream boundaries

The correct mapping follows event meaning:

- **XDRC:** XRD claim creation, Education category changes, visibility changes, evidence relationships, and other XRD record lifecycle events.
- **XERC:** internal engagement actions such as likes, comments, replies, shares, follows, and view-count events that the platform itself records.
- **XARC:** account and identity-binding lifecycle events.
- **XCRC:** content creation and lifecycle events.
- **XPRC:** permission and access changes.
- **XSRC:** system-level actions.
- **XTRC / XWRC:** transaction and wallet state, subject to their own strict event schemas.

An XERC event is not the external social comment itself. External provider activity belongs in owner-scoped evidence with source, permission, capture time, and provider context. A connected Facebook account does not mean its comments were imported. XRC must not scrape, reconstruct, or display text that the provider or current evidence record did not actually supply.

## Required design and operational safeguards

- Define an event-schema registry and reject unknown or malformed fields at the append boundary.
- Use deterministic canonicalization and publish test vectors for every supported language.
- Keep PII, tokens, private comment text, education records, and provider payloads out of public checkpoints and receipts.
- Define idempotency, retries, clock handling, ordering, deletion, correction, and retention behavior.
- Treat correction, revocation, and permission changes as new events; do not rewrite previously committed history.
- Make authorization checks server-side. A proof of integrity is not an access grant.
- Use key rotation, revocation, backup, incident response, and recovery procedures for coordinator and witness keys.
- Monitor checkpoint liveness and publish detectable alerts for gaps, equivocation, or invalid signatures.
- Keep provenance and source verification separate from chain integrity in API responses and UX copy.
- Measure checkpoint size, proof size, latency, operating cost, and recovery time against explicit service targets.
- Obtain independent cryptographic and privacy reviews before issuing public receipts or calling a checkpoint “trustless.”

## Delivery path and acceptance gates

### Gate 0 — Correct stream semantics and honest UI

Route XRD lifecycle events to XDRC, preserve XERC for internal engagement, and render only the data that the current user is authorized to see. Clearly distinguish internal event history from imported external activity.

**Pass when:** focused tests prove event routing and owner scoping; no UI labels a connection or chain hash as independent verification.

### Gate 1 — Versioned protocol specification

Publish event envelopes, canonicalization, hash input, idempotency, sequence, and stream migration rules. Add golden test vectors and compatibility tests.

**Pass when:** at least two independent implementations produce the same hashes and reject the same invalid vectors.

### Gate 2 — Checkpoint prototype

Build a deterministic checkpoint over configured stream heads and a chained checkpoint history. Keep it private and non-authoritative while testing replay, missing streams, restart, and duplicate jobs.

**Pass when:** a clean verifier can reconstruct and validate checkpoints from exported test data without reading application tables.

### Gate 3 — Inclusion proofs

Add a Merkle commitment and event/stream inclusion proofs with published test fixtures and size/latency measurements.

**Pass when:** an independent verifier detects a changed event, omitted head, reordered leaf, wrong checkpoint, and invalid proof.

### Gate 4 — Independent witnesses and anchoring

Operate at least two independently controlled witnesses, define their validation and signature rules, and test disagreement and key-revocation scenarios. Evaluate external anchoring only where it materially improves the threat model.

**Pass when:** the operator cannot silently replace a witnessed checkpoint without producing a detectable conflict, and recovery steps are documented.

### Gate 5 — Selective receipts and public verification

Design audience-specific receipts, consent/revocation semantics, anti-enumeration protections, and privacy tests. Keep public routes limited to explicit server projections.

**Pass when:** a verifier can validate the intended commitment while tests prove that private payloads, identifiers, and hidden records are not exposed through direct reads, search, counts, errors, or graph expansion.

### Gate 6 — Governance and production operations

Document protocol upgrades, witness onboarding/removal, incident response, audits, service-level objectives, and dispute handling. Engage institutions and other ecosystem participants with a clear data/consent contract.

**Pass when:** responsibilities and failure modes are accepted by the organizations expected to operate or rely on the system.

## Open research questions

1. What is the smallest useful checkpoint unit: all stream heads, selected stream families, or per-tenant subsets?
2. How are new streams, paused streams, and schema migrations represented without creating ambiguous checkpoint history?
3. Which witnesses are genuinely independent of Xeevia’s operational and legal control?
4. Which events should support public integrity receipts, and whose consent is required when more than one person is involved?
5. How can users revoke future access while understanding that a previously disclosed receipt cannot be recalled?
6. What cryptographic commitment protects low-entropy private fields without making verification impractical?
7. What retention and correction rules apply to records that must be deleted or restricted for legal or safety reasons?
8. What measurable latency and cost targets justify checkpoint frequency and any optional external anchor?
9. How should Oracle expose integrity evidence without presenting cryptographic vocabulary as proof of real-world truth?

## Decision

Continue building XRC as a permissioned, off-chain record and evidence infrastructure, with typed streams and explicit provenance. Treat XCoC as the next protocol research track: first specify and test deterministic checkpoints, then add independent proofs, witnesses, and selective receipts only after their trust and privacy properties are demonstrated.

The near-term product claim should remain modest and precise: XRC can record and check the integrity of selected event histories under its current database trust model. The long-term ambition is stronger, portable verification across streams and institutions—not a claim that the current system is already a blockchain replacement.
