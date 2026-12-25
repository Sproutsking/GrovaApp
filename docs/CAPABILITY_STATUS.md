# Xeevia Capability Status

**Status date:** 2026-11-08

This document is the source of truth for whether a capability is shipped, partial, planned, or dependent on external configuration. A feature is not considered production-ready merely because a component or guide exists.

## Shipped or Operationally Present

| Capability | Current state | Evidence in repository |
|---|---|---|
| React application shell | Shipped | `src/App.jsx`, lazy-loaded views, service worker support |
| Supabase authentication | Shipped with provider configuration dependency | `src/services/config/supabase.js`, Auth components |
| EVM, Solana, and Cardano wallet authentication | EVM and Solana use Supabase-verified SIWE/SIWS; Cardano uses a server-verified CIP-8 challenge and one-time Supabase session exchange. Hosted provider settings, Edge Function secrets/deployment, and migrations `118`–`119` are required before production use | `src/services/auth/authService.js`, `src/components/Auth/AuthWall.jsx`, `supabase/functions/cardano-auth/index.ts`, `supabase/config.toml`, `supabase/migrations/118_web3_signup_bonus_guard.sql`, `supabase/migrations/119_cardano_wallet_auth_challenges.sql` |
| Xeevia social publishing surface | Shipped | Create, feed, explore, community, messaging components |
| Wallet and local payment workflows | Broadly implemented; provider deployment still required | Wallet services, Supabase functions, Paystack/OPay guides |
| Identity connection records | Shipped | `connections`, `tokens`, identity and linking services |
| Platform account linking | Shared OAuth/profile-link UI is implemented. Linkability is not equivalent to publishing or inbound sync: each provider needs its own configured OAuth client, scopes, app review, and feature adapter. Instagram uses direct Instagram Business Login; Facebook is a separate Meta connection. | Verify each configured provider's callback, requested scopes, actual selected identity, token readiness, reconnect, and unlink against the deployed frontend |
| Token-gated distribution destinations | Shipped in application logic | Distribution service, adapter factory, platform selector |
| Evidence item and edge storage | Shipped in schema and services | `evidence_items`, `evidence_edges`, evidence services |
| Complete declared-platform connector registration | Shipped | Native connectors plus connected-identity fallback connectors |
| Human-readable verification dashboard | Shipped | Verification dashboard components and model |
| XRC record verification utilities | Present and usable where records are written correctly | `src/services/xrc/verificationService.js`, hashing and chain services |
| Ripple engagement genealogy | First settlement slice implemented in migration and client service; deployment and hardening required | `supabase/migrations/052_recursive_engagement_economy.sql`, `src/services/economy/epEconomyService.js` |

## Partial or Limited

| Capability | Current limitation | Required proof before calling it complete |
|---|---|---|
| Native multi-platform evidence ingestion | Native coverage is narrower than the platform registry; many providers currently produce identity-level evidence | Provider-specific connectors, fixtures, scopes, rate-limit handling, and live sync metrics |
| Cross-platform publishing | Create uses a readiness RPC and authenticated `publish-social-post` Edge Function. Current feed-post support: X/LinkedIn text; Facebook Page text or one image; Instagram Professional one image. Status publishing is separate: Instagram Stories support eligible Professional accounts; Facebook, WhatsApp, and personal Telegram use manual handoff. Provider approval, credentials, frontend configuration, migration/function deployment, and live testing are still required. | Provider sandbox tests, explicit Page/account selection for multi-target users, refresh/revocation handling, broader media support, retries, and failure recovery |
| Community verification and role rewards | Quick, picture, rules, and letter-choice reaction flows are implemented locally. Role grants enforce hierarchy and permission checks. The new reaction and bot-manager migrations still require database deployment; live RPC behavior has not been verified. | Apply migrations `092` and `093`, exercise each verification flow against a test community, and verify role-choice completion and authorization in the deployed project |
| Community social updates | This is provider-post/media ingestion into selected Xeevia community channels, not story ingestion. Adapters exist for X, Facebook, Instagram, YouTube, Twitch, LinkedIn, GitHub, Reddit, and Xeevia; social-update routing does not ingest Discord or Telegram posts. Instagram uses the direct-login token and API. Live operation still depends on deployed functions, provider scopes/secrets, and a real routed-channel test. | Deploy `inbound-sync`, test each enabled provider and Meta token refresh, and confirm media, route delivery, failures, and retry behavior |
| Community bots | Discord/Telegram bots support Xeevia-to-platform delivery. Telegram can mirror bot-visible group/channel messages into a selected Xeevia channel through its webhook. Discord inbound accepts events from a separate Gateway bridge worker; that worker is not included in this repository. Bot tokens, webhook/bridge secrets, database migration, permissions, and live delivery remain external operational dependencies. | Apply the community bot/inbound migrations, configure secrets, deploy `community-bot` and `community-bot-inbound`, provide and deploy the Discord bridge worker, then test bidirectional routing with a permitted manager |
| Evidence verification | Some records are tracked rather than verified; confidence is not yet a full policy engine | Source-specific verification rules, freshness, revocation, contradiction handling, and explainable decisions |
| XRC integrity | Migrations `111` and `122` define transactional capture for account/content, wallet/EP, transactions, boosts, social engagement, and stored ad events/settlements. Production coverage still requires applying migrations and exercising each source write against the deployed database. View events reflect counter changes, not each individual render. | Apply and test migrations `111`/`116`/`122`; exercise and verify each event family; add tamper/concurrency tests. A global checkpoint, public receipt path, and external anchor remain unimplemented. |
| Advertising engine | Social-feed placement, shared video-playback arbitration, creator consent controls, campaign lifecycle controls, report triage, transactional follow/community attribution, and settlement logic are implemented in repository code. The database migration and live flows have not been deployed or verified; attention proof and fraud scoring remain incomplete. | Apply migrations `107`, `122`, `148`, and `182` in a confirmed test environment; exercise consent, delivery, reports, attribution, cancellation/refund, settlement, and XRC capture end to end; add live measurement and fraud monitoring |
| Reputation | Product language describes reputation, but a complete, tested policy model is not established | Context-specific scoring, anti-gaming rules, appeals, decay, and outcome validation |
| Recursive impact and settlement | Atomic events and direct/root allocation exist in the first slice; quality propagation, reversals, and anti-farming are not complete | Concurrency tests, reversal rules, anti-farming, reconciliation, and live measurement |
| Privacy controls | RLS and connection boundaries exist, but evidence visibility and raw payload retention need a full privacy review | Public/private policy matrix, deletion flow, consent logs, and security review |
| Partner relationships | Provider APIs and OAuth settings are external dependencies | Named provider approvals, terms, scopes, and operational contacts |

## Planned

- Provider-native evidence connectors for high-value platforms beyond current native coverage.
- Evidence freshness and decay policies.
- Contradiction and dispute handling.
- User-facing evidence export and selective disclosure.
- Privacy-preserving proofs for narrow eligibility claims.
- Measured creator qualification and campaign attribution.
- Evidence-backed settlement records connected to XRC audit events.
- Provider health dashboards and connector observability.

## Status Language

Use these terms consistently:

- **Connected:** The user has an active relationship or supplied profile reference.
- **Evidence-capable:** The system can create a record from the connection.
- **Verified:** A defined source-specific method supports the claim.
- **Publishable:** A valid provider credential and adapter can perform the requested action.
- **Production-ready:** Deployed configuration, real-provider testing, security review, monitoring, and recovery behavior are complete.

Never use “fully complete,” “certified,” “zero risk,” or “production-ready” without the corresponding operational evidence.
