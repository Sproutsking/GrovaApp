# Status platform integrations

Xeevia keeps status distribution separate from feed-post distribution.

## Instagram Professional accounts

Instagram publishing uses its direct Business Login flow. A linked Professional account can:

- Publish an Xeevia photo/video status as an Instagram Story.
- Continue publishing supported feed posts through the separate feed-post flow.

Importing the linked account's own active Stories uses Meta's Stories-read endpoint, which requires a separate Facebook Login token with Instagram/Page access. The Instagram Professional account must be linked to a Facebook Page that the authorized Facebook account can access. Imported media is copied into Xeevia storage and receives a new 24-hour Xeevia status lifetime. This does not import Stories from accounts the user follows.

Text-only Xeevia statuses, Xeevia overlays, music, and expiry styling are not transferred by the Instagram Story publishing API.

Configure the Meta app for Instagram Business Login with these scopes:

- `instagram_business_basic`
- `instagram_business_content_publish`

Register the exact callback URI for each deployment, for example:

```text
https://app.xeevia.com/auth-social-callback.html
```

Set `REACT_APP_INSTAGRAM_APP_ID` in the frontend build environment. Set the following as Supabase Edge Function secrets; never put the app secret or social-token encryption key in browser configuration or source control:

```text
INSTAGRAM_APP_ID
INSTAGRAM_APP_SECRET
INSTAGRAM_REDIRECT_URI
SOCIAL_TOKEN_ENCRYPTION_KEY
META_APP_ID
META_APP_SECRET
X_CLIENT_ID
X_CLIENT_SECRET
LINKEDIN_CLIENT_ID
LINKEDIN_CLIENT_SECRET
```

The Account → Identity Instagram button uses Instagram Business Login directly; Facebook Login is a separate Facebook connection used for Page publishing and eligible Story imports. If the Instagram button opens Facebook authorization, the deployed frontend is stale or the frontend build is missing `REACT_APP_INSTAGRAM_APP_ID`. Rebuild and deploy the frontend with the Meta-provided Instagram App ID, and register the exact `/auth-social-callback.html` URL in both the Instagram app and the server-side `INSTAGRAM_REDIRECT_URI`.

Generate `SOCIAL_TOKEN_ENCRYPTION_KEY` as a random 32-byte value encoded in Base64 (for example, `openssl rand -base64 32`). Xeevia uses it only inside Edge Functions to encrypt X, Facebook, Instagram, and LinkedIn access and refresh tokens at rest. Losing or rotating it without re-encrypting stored tokens requires affected users to reconnect.

Publishing credentials are stored through authenticated Edge Functions, encrypted at rest, and excluded from browser token-table access. Migration `165_secure_social_publishing_tokens.sql` revokes legacy plaintext X and LinkedIn credentials; users with those older links must authorize publishing once after deployment. Their account links remain in Xeevia and show that publishing access needs reconnection.

Facebook credentials are exchanged server-side for a long-lived token before storage. Facebook does not provide a general refresh-token flow, so eventual provider expiry or revocation can still require authorization again. X and LinkedIn refresh automatically when their OAuth app configuration returns a provider refresh token and the corresponding refresh credentials are configured. Provider approval and product eligibility determine whether refresh tokens are issued; if a provider refuses refresh, Xeevia keeps the account link and marks publishing as requiring reconnection.

For Story imports, the Facebook Login app must also request `instagram_basic`, `pages_show_list`, and `pages_read_engagement`. Xeevia's Facebook account connection requests those scopes; the user must authorize the Facebook account that manages the Page linked to the Instagram Professional account. The Instagram publishing link itself continues to open Instagram Business Login, not Facebook Login.

The Instagram Graph API version defaults to `v27.0`; set `INSTAGRAM_GRAPH_VERSION` only when intentionally pinning a different supported version.

Community Social Updates syncs provider posts/media into selected Xeevia community channels; it is distinct from importing Instagram Stories into the user's Xeevia Status tray. Instagram sync uses the connected Professional account's own API-visible media. Deploy `inbound-sync` after changes to the Meta credential format.

See Meta's [Business Login guide](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login), [Stories reference](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/stories), and [API version changelog](https://developers.facebook.com/docs/graph-api/changelog/) for current permissions and platform requirements.

Deploy the changed functions after configuring the secrets:

```sh
supabase functions deploy store-social-token
supabase functions deploy unlink-social-connection
supabase functions deploy instagram-oauth-exchange
supabase functions deploy store-facebook-token
supabase functions deploy publish-instagram-story
supabase functions deploy import-instagram-stories
supabase functions deploy sync-x-evidence
supabase functions deploy publish-social-post
supabase functions deploy inbound-sync
```

Apply migration `165_secure_social_publishing_tokens.sql` before deploying the client and Edge Functions. Configure the secrets above first. The Meta app must be in the appropriate live mode and have the required access/review for the accounts that will connect. Xeevia refreshes Instagram Login tokens shortly before expiry and refreshes X/LinkedIn when provider credentials permit it. X requires the `offline.access` scope; LinkedIn programmatic refresh requires an approved Marketing Developer Platform partner application. Reconnect if the provider has revoked access or no longer accepts refresh.

## Telegram and WhatsApp personal accounts

Personal Telegram Stories and WhatsApp Status are not available through supported APIs for automatic publishing or import. Xeevia uses an explicit device-share handoff for publishing. To bring media into Xeevia, users can select a photo or video already saved on their device. This is a user-initiated import, not background synchronization.
