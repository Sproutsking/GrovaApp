# Calling System: Technology, Strengths, and Gaps

This document describes the calling implementation in this repository. It is an
engineering overview, not a penetration-test report or proof that the deployed
Supabase project has the same configuration. Database migrations must be applied
and tested in the target project before relying on the controls described here.

## Technology and call flow

- **WebRTC in the browser** uses `RTCPeerConnection`, `getUserMedia`, SDP
  offer/answer exchange, and ICE candidates for audio/video transport.
- **Supabase Realtime Broadcast** carries invitations and call signaling over
  private `user_calls:<user-id>` and `call:<call-id>` channels.
- **Supabase Postgres** stores `active_calls`. Migration
  [`157_secure_call_signaling.sql`](../supabase/migrations/157_secure_call_signaling.sql)
  limits call-channel reads and writes to authenticated participants.
  Migration
  [`158_server_authorized_call_lifecycle.sql`](../supabase/migrations/158_server_authorized_call_lifecycle.sql)
  adds participant-scoped reads and database RPCs for call creation,
  acceptance, decline, and termination. The client should use these RPCs rather
  than write call rows directly.
- **Supabase Edge Function `get-call-ice-config`** authenticates the user and
  requests time-limited ICE server credentials from Twilio. The client also has
  public STUN servers as a fallback. The function source is
  [`get-call-ice-config/index.ts`](../supabase/functions/get-call-ice-config/index.ts).
- **Push notifications and the service worker** let a user open an incoming
  call from a notification. Cold-start acceptance checks the active call and
  participant before opening the call UI.
- **Connection feedback** uses WebRTC statistics such as round-trip time,
  jitter, and packet loss rather than random quality indicators. Calls attempt
  ICE restart after network loss and show a reconnecting state.

## What makes the design strong

1. **The main media path uses a mature standard.** WebRTC negotiates encrypted
   media transport with DTLS-SRTP. Audio/video is not sent as ordinary
   unencrypted HTTP content.
2. **Call membership is checked on the server.** Realtime policies consult the
   active call record, and the lifecycle RPCs derive the caller from
   `auth.uid()` instead of accepting a caller ID from the browser.
3. **Call state transitions are constrained.** The database functions validate
   call participants and allowed status transitions. They also validate
   recipient IDs, call type, and recipient count at call creation.
4. **Database writes have a narrow interface.** Once migration 158 is applied,
   authenticated clients get participant-filtered reads and no direct
   insert/update/delete permissions on `active_calls`; lifecycle changes go
   through the RPCs.
5. **TURN credentials are short-lived.** The ICE configuration function
   authenticates callers and obtains time-limited relay credentials rather than
   embedding Twilio secrets in the browser.
6. **The client fails closed on call authorization errors.** An invitation is
   not accepted in the UI when the server refuses the acceptance RPC.

## Weaknesses and boundaries

- **Deployment is part of the security boundary.** The repository cannot prove
  that migrations 157 and 158 were applied, that Realtime RLS is active, or that
  `get-call-ice-config` is deployed with the required Twilio secrets. In
  particular, the client version using the new RPCs requires migration 158.
- **This is not application-level end-to-end encryption with verified
  identities.** WebRTC encrypts media in transit, but the application does not
  provide independently verified identity keys or key transparency. Supabase
  carries signaling metadata and SDP/ICE information; a compromised signaling
  path could undermine peer identity unless peers verify one another's
  fingerprints out of band.
- **Call eligibility and abuse controls are limited.** The lifecycle function
  checks that recipient profiles exist and limits the recipient count, but it
  does not itself enforce blocks, contact/privacy settings, per-user rate
  limits, or anti-spam rules. Those need explicit product and server-side
  policies.
- **Live invitation identity fields need care.** Some incoming-call display
  details are included in client-originated signaling. Treat names and avatars
  from that payload as untrusted until resolved from the authenticated profile.
- **ICE can reveal network information.** The default configuration permits
  direct ICE paths and uses public STUN fallback. Depending on browser and
  network behavior, peers or STUN providers may learn connection-address
  information. Relay-only ICE can reduce peer address exposure, with additional
  latency and TURN bandwidth cost.
- **Recovery and production behavior still need real-device testing.** Unit
  tests do not verify Supabase Realtime RLS payload behavior, concurrent
  acceptance from multiple devices, TURN fallback, notification cold starts, or
  reconnect behavior on real networks.

## Deployment and verification checklist

Before calling the live system production-verified:

1. Apply migrations 157 and 158 to the intended Supabase project.
2. Confirm `active_calls` has RLS enabled, participant-only `SELECT`, and no
   direct authenticated `INSERT`, `UPDATE`, or `DELETE` grants.
3. Confirm only authenticated callers can execute the four lifecycle RPCs and
   that nonparticipants cannot join or publish on either call topic.
4. Deploy `get-call-ice-config` separately and configure its Twilio secrets.
   The Edge Function is not deployed merely by committing its source.
5. Test caller/callee, declined/ended calls, notification acceptance with the
   app closed, unauthorized participant attempts, reconnects, and relay fallback
   in staging on desktop and mobile.
6. Decide whether the product requires application-level end-to-end identity
   verification and encryption, plus call rate limits, block/privacy checks,
   and relay-only privacy mode.

**Current interpretation:** the architecture uses appropriate mainstream
browser calling technology and has server-side authorization controls in the
repository, but it should be described as *partially hardened, pending live
deployment and end-to-end staging verification*—not as fully audited or
high-assurance calling.
