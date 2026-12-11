# Push Delivery Incident Report

## Current status

I confirmed that a direct-message notification reaches the user's Android
installed web app while it is backgrounded. I have not yet confirmed delivery
after swiping the app away or rebooting the phone, and I have not yet confirmed
that likes and comments reach the device. The device result alone does not
identify whether FCM or the legacy Web Push fallback delivered the message.

The installed Android app is the web app, not a native Android application.
After a user opens Xeevia, grants notification permission, and registers a
subscription, the service worker is designed to process pushes without an open
app window. A first launch is required for that initial permission and
registration.

I found that the server required each notification preference to be explicitly
`true`. The settings UI defaults missing preferences to enabled, but existing
profiles may not have those keys until they save settings or migration 150 is
applied. That mismatch could suppress likes and comments even while messages
work. I am aligning the server default while preserving explicit `false`
opt-outs.

## What I investigated and fixed

### Community messages and per-community controls (2026-12-05)

- Added authenticated push delivery for newly sent community messages to
  other community members. The edge function verifies the message, community
  membership, channel visibility, notification preferences, and the sender
  before attempting FCM or legacy Web Push delivery.
- Added a per-member, per-community setting for all messages, mentions only,
  or off, plus per-channel overrides for inherit, all, mentions, or off. An
  "Mute all except active" shortcut keeps channels explicitly set to all
  active while muting the rest.
- Connected the channel context-menu mute to a personal channel override;
  moderators can still separately mute a channel for everyone.
- Added migration 155 for the preference table and a service-role-only helper
  that checks channel visibility before a push can disclose message content.
- Added migration 159 for per-channel overrides and an authenticated RPC that
  saves the community default and channel changes atomically. Legacy per-user
  channel modes for mentions or off are migrated to the new override table.
- Push authorization now resolves channel override before community default,
  honors the moderator channel-wide mute, and routes notification clicks to the
  matching accessible channel.
- Fanout is still initiated by the sending client and is best-effort; durable
  retries and server-side queueing remain a reliability follow-up.
- These changes are local code only until migrations 155 and 159 and the
  updated `send-push-fcm` function are deployed. Device delivery still needs
  live Android, iOS Home Screen PWA, and desktop browser verification.

1. I traced a real direct-message notification through the push function. The
   function found six legacy subscriptions, no FCM subscriptions, and initially
   failed to send to every legacy endpoint.
2. I added stage-specific Web Push diagnostics. This separated payload
   encryption failures from VAPID signing failures without logging private key
   material or subscription secrets.
3. I checked the active legacy subscription key shapes and confirmed that the
   stored keys could be used for encryption. I then traced the remaining error
   to VAPID signing.
4. I normalized the VAPID private key for Web Crypto signing and corrected the
   live VAPID key pair so its public and private keys match. Production health
   then reported `legacySigningValid: true`.
5. I sent a real direct-message notification. The function reported two
   accepted deliveries and four expired subscriptions; I confirmed the
   notification arrived. Expired subscriptions were deactivated.
6. I updated notification preference defaults and added migration 150 so the
   notification categories are enabled by default for new and existing
   profiles.
7. I checked the FCM browser registration flow. Google returned HTTP 401 with
   `UNAUTHENTICATED`. The Google Cloud API dashboard later showed Firebase
   Installations API with 2 requests and 0% errors, and FCM Registration API
   with 9 requests and 100% errors. This narrows the current failure to FCM
   registration rather than Firebase Installations.
8. I fixed a local configuration gap: an existing Firebase app is now rejected
   if its API key, project ID, sender ID, or app ID differs from the runtime
   configuration. The diagnostic hook reports only whether configuration
   values are present; it never prints the API key.
9. After confirming that both Firebase APIs are enabled and allowed by the
   browser key, with no application restriction, I added a bounded recovery:
   when FCM specifically rejects installation authentication, the client
   refreshes the Firebase Installation auth token once and retries FCM once.
   The failed auth condition is then surfaced and legacy Web Push remains
   available.
10. I deployed the active push configuration and delivery functions,
    `get-push-config` and `send-push-fcm`, to the Xeevia production Supabase
    project. I did not deploy the unused legacy OneSignal `send-push` function.
11. I traced likes and comments to the server's preference gate. It treated
    missing `notify_likes` or `notify_comments` keys as disabled, contrary to
    the settings UI's enabled-by-default behavior. I am aligning that gate so
    missing or null preferences default to enabled and explicit `false`
    remains disabled.

## Current code and test status

- The FCM client script is loaded from Firebase compat SDK `10.14.1`.
- The existing service worker handles push events and notification clicks.
- FCM is attempted first; legacy Web Push remains the fallback.
- Focused Firebase client tests pass: 6 tests after adding the one-time
  installation-auth refresh.
- Focused Web Push tests passed after the signing fix: 5 tests.
- The production build completes with `CI=false` and emits a Webpack
  “Critical dependency: the request of a dependency is an expression” warning.
  With `CI=true`, that warning is treated as an error and the build exits
  unsuccessfully.
- Direct messages have been observed on Android while the installed web app is
  backgrounded.
- Delivery after swiping the app away or rebooting, and delivery of likes and
  comments, still require live-device verification.

## Remaining end-to-end checks

### API enablement and API-key restrictions

I confirmed that both Firebase Installations API and FCM Registration API are
enabled in the `Xeevia-app` Google Cloud project. I also checked the Firebase
browser key's API restrictions list and found both APIs in its allowlist.
The earlier browser FCM registration returned HTTP 401. The client now includes
a one-time Firebase Installation auth refresh and retry. A direct message has
since arrived on Android, but I have not verified which provider delivered it
or confirmed an active `provider = 'fcm'` row.

1. Confirm that the Android device has an active push subscription and identify
   whether it uses FCM or legacy Web Push.
2. Deploy the notification-preference default fix, then test likes and comments
   with the app backgrounded and fully closed.
3. After the initial permission and registration, swipe Xeevia away and repeat
   the tests; then repeat after restarting the phone.
4. Preserve explicit opt-outs and keep legacy Web Push enabled while validating
   FCM delivery.

## Mobile platform requirements

FCM Web requires HTTPS, a browser with the Push API, a working service worker,
and notification permission granted from an explicit user action. The current
test device is an Android phone running Xeevia as an installed web app. Android
Chrome supports Web Push when these conditions are met. The worker's push
handler displays a notification when no app window is open.

On iPhone and iPad, Web Push requires iOS/iPadOS 16.4 or later and the website
must be added to the Home Screen and launched as a web app before requesting
notification permission. A page opened in a regular Safari tab or an in-app
browser is not an equivalent test. iOS delivery has not yet been verified.

References:

- [Firebase Cloud Messaging for Web](https://firebase.google.com/docs/cloud-messaging/web/get-started)
- [Firebase API key restrictions](https://firebase.google.com/docs/projects/api-keys)
- [Apple Web Push for web apps](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers)

## Credential hygiene

I did not include any credentials, bearer tokens, API key values, or
subscription secrets in this report. A Firebase Installation credential was
exposed during troubleshooting; I should invalidate that installation or clear
the app's site data and allow Firebase to create a fresh installation. I should
also revoke and remove the temporary Supabase Management API token used for
debugging.
