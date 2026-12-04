# Push Delivery Incident Report

## Current status

I confirmed that legacy Web Push delivers notifications in production. I have
not yet confirmed a successful Firebase Cloud Messaging (FCM) registration or
delivery, so FCM is not complete and should not be described as production-ready.

The browser client currently loads Firebase JavaScript SDK compat version
`10.14.1`. When FCM registration fails, the app attempts legacy Web Push as a
fallback. A notification received on desktop therefore does not, by itself,
prove that FCM is working.

The latest FCM auth-recovery change has been built locally and still needs to
be deployed before it can be verified on `app.xeevia.com`.

## What I investigated and fixed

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
6. I updated notification preference defaults and added migration 149 so the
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
- No active FCM registration or real FCM notification has been confirmed yet.
- The latest auth-recovery change has not yet been deployed or validated
  as a frontend bundle on `app.xeevia.com` or validated against the live FCM
  endpoint.

## Remaining FCM checks

### API enablement and API-key restrictions

I confirmed that both Firebase Installations API and FCM Registration API are
enabled in the `Xeevia-app` Google Cloud project. I also checked the Firebase
browser key's API restrictions list and found both APIs in its allowlist.
This section is different from **Application restrictions**:

- “Chrome browser” or HTTP referrers is an application restriction.
- The API restrictions allowlist must include both **Firebase Installations
  API** (`firebaseinstallations.googleapis.com`) and **FCM Registration API**
  (`fcmregistrations.googleapis.com`) when the key is restricted.

API enablement, the API restriction allowlist, and application restrictions
are therefore not the current known blockers. I still need the current
client-side FCM error details to identify why FCM Registration is rejecting
the request.

### Locate the failing Firebase Installations request

On desktop Chrome, open the app, press **F12**, select **Network**, and filter
for `firebaseinstallations`. Reproduce the registration attempt, select the
failed request, and look under **Headers → General → Request URL**. The path
after `/installations/` identifies whether the failure is during
`authTokens:generate` or installation creation. Share only the request path
with the installation ID removed and its HTTP status. Never share request
headers, tokens, query parameters, or request bodies.

Firebase SDK `10.14.1` removes its cached installation entry after a 401/404
during installation auth-token generation. A subsequent token request should
create a fresh installation. I still need a successful subsequent request and
FCM token persistence to consider this fixed.

### Verify end to end

1. Confirm the API restrictions above.
2. In the app, trigger push permission from its notification settings button.
3. Verify FCM registration succeeds and an active `provider = 'fcm'` row is
   saved for that device.
4. Send a real authorized test notification and verify it arrives on that
   device.
5. Repeat on each supported mobile platform. Keep legacy fallback enabled
   until these checks pass.

## Mobile platform requirements

FCM Web requires HTTPS, a browser with the Push API, a working service worker,
and notification permission granted from an explicit user action. Android
Chrome supports Web Push when these conditions are met.

On iPhone and iPad, Web Push requires iOS/iPadOS 16.4 or later and the website
must be added to the Home Screen and launched as a web app before requesting
notification permission. A page opened in a regular Safari tab or an in-app
browser is not an equivalent test. I have not yet confirmed which mobile OS,
browser, and launch mode failed.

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
