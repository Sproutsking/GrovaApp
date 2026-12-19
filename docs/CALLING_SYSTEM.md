# Calling System: Technology, Strengths, and Gaps

This document describes the calling implementation in this repository. It is an
engineering overview, not a penetration-test report or proof that the deployed
Supabase project has the same configuration. Database migrations must be applied
and tested in the target project before relying on the controls described here.

## Technology and call flow

- **Cloudflare RealtimeKit** provides managed multiparty audio/video rooms. The
  browser requests a participant token from the authenticated
  `realtimekit-call-token` Edge Function; provider credentials remain
  server-side. The function verifies active-call membership before issuing a
  token and stores one provider meeting per call.
- **Supabase Realtime Broadcast** carries call invitations and lifecycle
  notifications over private `user_calls:<user-id>` and `call:<call-id>`
  channels. Media is transported by RealtimeKit, not by those broadcasts.
- **Supabase Postgres** stores `active_calls`. Migration
  [`157_secure_call_signaling.sql`](../supabase/migrations/157_secure_call_signaling.sql)
  limits call-channel reads and writes to authenticated participants.
  Migration
  [`158_server_authorized_call_lifecycle.sql`](../supabase/migrations/158_server_authorized_call_lifecycle.sql)
  adds participant-scoped reads and database RPCs for call creation,
  acceptance, decline, and termination. Migration 166 supports multiple
  group-call acceptances, migration 167 records an invitee declining or leaving
  without ending the room for everyone, and migration 168 records and validates
  the group context.
- **Provider room metadata** is stored in the service-role-only
  `call_provider_rooms` table (migration 165). Concurrent first joins use a
  short provisioning lease so they reuse one provider meeting.
- **Push notifications and the service worker** let a user open an incoming
  call from a notification. Cold-start acceptance checks the active call and
  participant before opening the call UI.
- **Group chat calling** invites the group's current members. A participant can
  leave without ending the call for everyone; the call owner can end it.
- **Community voice rooms** open a managed room for members of the selected
  voice channel. Membership, channel access, and voice-role permissions are
  checked by the database and again by the token function.
- The legacy `get-call-ice-config` function and peer-signaling code remain in
  the repository for older call paths; they do not supply media for the current
  `ActiveCall` RealtimeKit room.

## What makes the design strong

1. **The media plane is purpose-built for multiparty calls.** RealtimeKit
   handles the managed room rather than requiring each browser to maintain
   separate peer connections to every group member.
2. **Call membership is checked on the server.** Realtime policies consult the
   active call record, and lifecycle RPCs derive the caller from `auth.uid()`
   instead of accepting a caller ID from the browser.
3. **Call state transitions are constrained.** Database functions validate
   call participants and allowed status transitions, including group-call
   acceptance and participant departure.
4. **Database writes have a narrow interface.** Once migration 158 is applied,
   authenticated clients get participant-filtered reads and no direct
   insert/update/delete permissions on `active_calls`; lifecycle changes go
   through RPCs.
5. **Provider credentials stay server-side.** The token Edge Function checks
   call membership and excludes participants who have left before issuing a
   RealtimeKit participant token. Recording, livestream, chat persistence,
   transcription, and summarization are disabled during meeting creation.
6. **The client fails closed on call authorization errors.** An invitation is
   not accepted in the UI when the server refuses the acceptance RPC.

## Weaknesses and boundaries

- **Deployment is part of the security boundary.** The repository cannot prove
  that the call lifecycle and provider-room migrations were applied, that
  Realtime RLS is active, or that `realtimekit-call-token` is deployed with its
  required secrets. The current RealtimeKit media path will not work until
  migrations 165-168 and the function are deployed.
- **This is not application-level end-to-end encryption with verified
  identities.** Media transport is encrypted in transit, but the application
  does not provide independently verified identity keys or key transparency.
  The managed media provider is part of the trust boundary.
- **Call eligibility and abuse controls are limited.** The lifecycle function
  checks that recipient profiles exist and limits the recipient count, but it
  does not itself enforce blocks, contact/privacy settings, per-user rate
  limits, or anti-spam rules. Those need explicit product and server-side
  policies.
- **Live invitation identity fields need care.** Treat names and avatars from
  client-originated signaling as untrusted until resolved from an authenticated
  profile.
- **Recovery and production behavior still need real-device testing.** Unit
  tests do not verify provider preset configuration, browser media permissions,
  concurrent room provisioning, multi-device acceptance, notification cold
  starts, audio autoplay, or reconnect behavior on real networks.

## Deployment and verification checklist

Before calling the live system production-verified:

1. Apply all pending migrations in order, including migrations 157-169, to the
   intended Supabase project.
2. Confirm `active_calls` has RLS enabled, participant-only `SELECT`, and no
   direct authenticated `INSERT`, `UPDATE`, or `DELETE` grants.
3. Confirm only authenticated callers can execute lifecycle RPCs and that
   nonparticipants cannot join or publish on call topics.
4. Configure these Supabase Edge Function secrets through the project's secure
   secret-management workflow: `CLOUDFLARE_ACCOUNT_ID`,
   `CLOUDFLARE_REALTIMEKIT_APP_ID`, `CLOUDFLARE_API_TOKEN`, and
   `CLOUDFLARE_REALTIMEKIT_PRESET_NAME`. The preset must exist in the RealtimeKit
   app and allow the required audio/video capabilities. Never put these values
   in browser environment variables or source control. The function also needs
   Supabase's normal `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and
   `SUPABASE_SERVICE_ROLE_KEY` server secrets.
5. Deploy `realtimekit-call-token`; committing its source does not deploy it.
6. Test caller/callee, group invitations, a callee leaving while others remain,
   owner-ended calls, declined/ended calls, notification acceptance with the
   app closed, unauthorized participant attempts, and audio/video permissions
   in staging on desktop and mobile.
7. Decide whether the product requires application-level end-to-end identity
   verification and encryption, plus call rate limits, block/privacy checks,
   community voice-room authorization, and provider cost controls.

**Current interpretation:** this repository contains the RealtimeKit room
integration and server authorization foundation, but it has not been deployed
or tested against a configured provider account. It should be described as
*incomplete and pending live deployment and end-to-end staging verification*,
not as fully audited or production-ready calling.
