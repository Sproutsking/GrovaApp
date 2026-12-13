# Xeevia Social Distribution System

A unified publishing engine that allows users to create content once and distribute it intelligently across multiple connected social platforms.

## 🎯 Core Principle

**Xeevia is the creation hub. External platforms are distribution nodes.**

- Content is created and stored in Xeevia (canonical version)
- Publishing is optional — posts work perfectly on Xeevia alone
- External platforms are distribution targets, never dependencies
- If external posting fails, Xeevia post remains intact

## 📦 System Architecture

### Shared account-linking experience

Account linking is opened through `useAccountLinking()` from the app-level
`AccountLinkingProvider`. Identity management, Create's Manage accounts route,
XRD sources, and community social-update tools use the same dialog.

- Supabase OAuth provider IDs are explicit: X uses `x` (OAuth 2.0, not the
  deprecated `twitter` OAuth 1.0a provider). GitLab, Bitbucket, Figma, Notion,
  Twitch, and Spotify each use their matching Supabase provider IDs.
- GitHub was already supported. These developer/design/workspace integrations
  establish an OAuth connection; provider setup and allowed scopes still
  determine whether any API data can be read. OAuth linking alone does not
  implement project, design, workspace, or page synchronization.
- Instagram uses its own Instagram Business Login authorization at
  `instagram.com`; it does not use Supabase's `facebook` provider and does not
  require a Facebook Page. The direct Instagram API supports Professional
  accounts (Business or Creator), not personal accounts. Facebook linking is a
  separate flow that selects a managed Facebook Page.
- Enable and configure each OAuth provider in Supabase Authentication >
  Providers and configure its provider-side callback URL. App code cannot
  enable dashboard providers or supply the provider client credentials.
- OAuth runs in an isolated popup and returns through
  `/auth-social-callback.html`; the current app view and session remain in place.
- Add `/auth-social-callback.html` to the Supabase Auth redirect URL allowlist
  for each deployment origin.
- For direct Instagram Business Login, set the public
  `REACT_APP_INSTAGRAM_APP_ID` to the Instagram App ID and set the matching
  `INSTAGRAM_APP_ID`, `INSTAGRAM_APP_SECRET`, and exact
  `INSTAGRAM_REDIRECT_URI` (`https://<your-origin>/auth-social-callback.html`)
  as Edge Function secrets. Register that same redirect URI in the Meta
  Instagram Business Login settings. The App Secret must never be exposed as
  a `REACT_APP_*` variable.
- OAuth providers prove control of the account that authorized the app. The
  requested scopes still determine whether the credential can publish.
- Profile-only connectors accept HTTPS URLs only from their configured
  platform hosts. These links are user-provided and are not proof of ownership;
  never treat them as publishing credentials or verified identity evidence.

### Auth session vs. X publishing connection

Signing into X and connecting X as a publishing destination are separate
grants, even though both use the same X OAuth 2.0 app:

- App sign-in uses Supabase provider `x` and establishes the user's persistent
  Xeevia session. The session should survive reloads and refresh until the user
  signs out or the session is revoked.
- The X publishing connection is a separate OAuth 2.0 authorization requesting
  `tweet.write` and `offline.access` in addition to the required profile/read
  scopes. It must not replace or sign out the Xeevia session.
- The X popup returns provider credentials to the authenticated
  `store-x-connection` Edge Function. It verifies the X account, encrypts both
  access and refresh tokens with the server-only `SOCIAL_TOKEN_ENCRYPTION_KEY`,
  and stores them outside browser access. The X token RLS policy denies
  authenticated clients direct read/write access.
- Publishing and X evidence/community sync use the server-only `xOAuth.ts`
  helper. It refreshes credentials shortly before expiry, encrypts and saves
  rotated refresh tokens, and uses a database lease to prevent parallel
  requests from consuming the same rotating refresh token.
- `disconnect-x-connection` disables the app connection, clears the stored
  credentials, and attempts to revoke both X tokens. If X cannot confirm
  revocation, Xeevia stays disconnected and the UI tells the user to remove
  Xeevia from X's **Settings → Security and account access → Apps and
  sessions**.
- A connection can remain usable until the user disconnects it, provided X
  continues to honor the grant and refresh requests. X can still revoke access
  independently; in that case the connection is marked expired and must be
  authorized again. Old X tokens saved before server-side encryption are not
  accepted as secure publishing credentials and require reconnecting.
- Deploy migration `145_secure_x_publishing_tokens.sql` and the
  `store-x-connection`, `disconnect-x-connection`, `publish-social-post`,
  `sync-x-evidence`, and `inbound-sync` Edge Functions together. Configure
  Edge Function secrets `SOCIAL_TOKEN_ENCRYPTION_KEY` and
  `X_OAUTH_CLIENT_ID`; add `X_OAUTH_CLIENT_SECRET` only when the X app is
  configured as a confidential client. The X OAuth client ID must match the
  one configured in Supabase Auth. Never expose these values as `REACT_APP_*`
  variables or commit them to the repository. X refresh tokens are single-use
  and rotate during refresh; X currently documents them as lasting about six
  months, so a provider-side expiry or revocation still requires the user to
  authorize again. `SOCIAL_TOKEN_ENCRYPTION_KEY` must be base64 encoding of
  exactly 32 random bytes; keep it stable because it also protects existing
  Meta credentials. Deploy using `supabase db push` and
  `supabase functions deploy` for each listed function after linking the
  intended project, then add the secrets in Supabase Edge Function settings.

### Facebook and Instagram token lifecycle

Facebook and Instagram credentials are also encrypted server-side, but they do
not yet have the complete X lifecycle. Instagram uses direct Instagram Business
Login for eligible Professional accounts, stores its long-lived token encrypted,
and refreshes it server-side near expiry. Facebook uses Facebook OAuth for Page
publishing and currently has no automatic token refresh. Neither platform yet
has the X-style server-side disconnect that revokes provider access and erases
the stored credential; do not assume either remains connected until explicit
disconnect or that the current unlink action erases its encrypted token.

The PWA source controls redirect behavior and session persistence; X Developer
Portal controls the OAuth 2.0 client settings and allowed scopes. The X app's
User authentication settings must use OAuth 2.0 and register the Supabase
callback URL. Supabase's provider settings must reference that same X OAuth 2.0
client. The app redirect allowlist must also include the Xeevia callback URL.

### Database Layer (`supabase/migrations/002_create_distribution_tables.sql`)

```
post_distribution
├─ Tracks each post's publishing status per platform
├─ Fields: post_id, platform, status, external_post_id, error_message, retry_count
└─ Status: 'pending' | 'publishing' | 'success' | 'failed'

platform_distribution_preferences
├─ User's per-platform distribution settings
├─ Fields: user_id, platform_preferences, global_default_enabled, auto_retry
└─ Allows fine-grained control over which platforms to publish to

distribution_queue
├─ Queue of posts pending cross-platform distribution
├─ Used for async processing and batch operations
└─ Tracks processing status and errors

distribution_deep_links
├─ Fallback URLs for manual posting if API publishing fails
├─ Platform-specific instructions for user
└─ Generated when automated publishing cannot complete
```

### Service Layer (`src/services/distribution/`)

#### `distributionService.js` - Main Orchestration Engine

**Core Methods:**

- `distributePost(postId, userId, selectedPlatforms)` - Main pipeline
  - Determines target platforms
  - Upserts per-platform distribution records
  - Calls the authenticated Edge Function for each selected provider
  - Reports provider errors and manual-share fallbacks

- `getPublishTargets(userId, selectedPlatforms, overrideDefaults)` - Smart platform selection
  - Respects user preferences
  - Filters to connected platforms only
  - Supports one-time overrides

- `publishToSinglePlatform(postId, userId, post, platform)` - Individual platform publishing
  - Invokes `publish-social-post`; provider credentials remain server-side
  - Falls back to deep link on failure

- `getDistributionStatus(postId)` - Status tracking
  - Returns summary: total, successful, failed, pending
  - Platform-specific details with external post IDs

- `retryFailedDistribution(postId, platform)` - Recovery mechanism
  - Resets failed distribution record
  - Executes publishing again

#### Platform Adapters (`src/services/distribution/adapters/`)

`BaseAdapter` implementations remain for platform deep links and older clients.
The current distribution orchestration does not call their browser-side
`publishPost()` implementations; provider API publishing is performed by
`supabase/functions/publish-social-post`.

**`BaseAdapter.js` - Common Patterns**
- `publishPost()` - Platform API publishing (must implement)
- `generateDeepLink()` - Fallback URL generation (must implement)
- `validatePost()` - Pre-publish validation
- `formatContent()` - Respect platform character limits
- `getMediaUrls()` - Extract all media from post
- `shouldRetry()` - Smart retry logic

**Platform-Specific Adapters:**

- **`XAdapter.js`** (X/Twitter)
  - 280 character limit
  - Media upload via separate endpoint
  - Deep link: twitter.com/intent/tweet

- **`FacebookAdapter.js`** (Facebook)
  - Multi-image support
  - Link sharing via graph API
  - Deep link: facebook.com/sharer

- **`InstagramAdapter.js`** (Instagram)
  - Reels (video)
  - Carousel (multiple images)
  - Single image posts
  - Deep link: instagram.com/create

- **`LinkedInAdapter.js`** (LinkedIn)
  - Professional text-focused
  - Media with metadata
  - 3000 character limit
  - Deep link: linkedin.com/feed

### React Components (`src/components/Distribution/`)

#### `PlatformSelector.jsx`
**Purpose:** Allow users to choose which platforms to distribute to

**Features:**
- Visual grid of connected platforms
- Toggle individual platforms or "Post Everywhere"
- Per-platform preference settings
- Settings panel for advanced options
- Real-time validation

**Props:**
```jsx
<PlatformSelector 
  userId={currentUser.id}
  onSelection={(platforms) => handleSelection(platforms)}
  initialSelection={["x", "instagram"]}
/>
```

**CSS:** `PlatformSelector.css`
- Grid layout responsive design
- Platform cards with status indicators
- Settings panel with toggle UI
- Loading and interactive states

#### `DistributionStatus.jsx`
**Purpose:** Show post distribution results and recovery options

**Features:**
- Real-time status for each platform
- Retry button for failed distributions
- Copy external post IDs
- Links to view posts on each platform
- Success/failure indicators
- Status polling (5-second intervals)

**Props:**
```jsx
<DistributionStatus 
  postId={post.id}
  isVisible={true}
/>
```

**CSS:** `DistributionStatus.css`
- Status badges with color coding
- Platform status cards
- Error messages and retry UI
- Success summary
- Responsive mobile layout

### Hooks (`src/hooks/`)

#### `useDistribution.js`
**Purpose:** Encapsulate distribution state and methods

**Hook API:**
```javascript
const distribution = useDistribution(userId);

// State
distribution.selectedPlatforms    // Array of selected platforms
distribution.isDistributing       // Publishing in progress
distribution.distributionError    // Error message if failed
distribution.distributionStatus   // Distribution result summary

// Methods
await distribution.distributePost(postId, platforms?)
await distribution.retryDistribution(postId, platform)
await distribution.getStatus(postId)
distribution.setPlatforms(platforms)
distribution.clearState()
```

### Data Models (`src/models/`)

#### `DistributionModel.js`
Low-level database operations for distribution tables:

- `getDistributionRecord(postId, platform)` - Fetch single record
- `getPostDistributions(postId)` - All platforms for a post
- `getUserDistributionHistory(userId)` - User's distribution history
- `createDistributionRecord()` - Initialize distribution
- `updateDistributionStatus()` - Update platform status
- `markSuccess()` / `markFailed()` - Status shortcuts
- `getPreferences()` / `savePreferences()` - User settings
- `getDistributionStats()` - Analytics aggregation

## 🔄 Publishing Flow

### Current execution and provider limits

The Create destination panel checks server-calculated connection readiness through
`get_distribution_connection_states`; it does not need to fetch provider tokens
to decide whether a destination can be selected. Publishing runs through the
authenticated `publish-social-post` Edge Function so provider credentials and
provider API calls stay on the server. Apply
`supabase/migrations/091_distribution_publish_support.sql` and deploy the
function before using this flow.

The publisher currently supports text-only posts on X and LinkedIn, text or a
single image on Facebook Pages, and one image on an Instagram Professional
account. It intentionally rejects unsupported media formats rather than
silently omitting media. Facebook and Instagram require exactly one authorized
publishing target; ambiguous account/page selection is reported as an error.
Provider scopes, approvals, and deployment configuration are still required.
The X budget and EP billing controls additionally require migration
`supabase/migrations/161_x_api_budget_and_publish_ep.sql` and the matching
`sync-x-evidence`, `inbound-sync`, and `publish-social-post` Edge Function
versions to be deployed together.

### X refresh and EP billing

X evidence refreshes are user-triggered through the authenticated
`sync-x-evidence` Edge Function. The browser sends the connection ID and makes
no direct X profile or timeline requests; the function reads the stored
provider credential server-side. Results are cached for 24 hours per linked X
account. Profile refreshes are included for users; the shared server-side meter
estimates a profile lookup plus up to five recent posts at $0.035 and enforces a
$10 global cap per UTC day. Community inbound sync shares that cap and is
estimated at $0.135 for a profile lookup plus up to 25 posts. Failed attempts
still count toward the estimated budget so provider errors cannot bypass the
cap. This meter covers app-managed reads; Supabase Auth's initial profile
lookup during OAuth is provider-managed and is not included.

Publishing to X reserves EP before the provider call. The server quotes from
the current pricing configuration and adds a 25% buffer: currently 2 EP for a
text post without a URL and 25 EP when a URL is included (100 EP = $1). EP is
refunded when X explicitly rejects the post. If X does not confirm whether it
accepted a post, the distribution stays pending and the reserved EP is held;
check the X account before retrying. Repeated attempts for the same content
cannot create a second active charge or post.

```
1. User creates content in CreateView
   ↓
2. User clicks "Publish"
   ↓
3. PlatformSelector shows connected platforms
   ↓
4. User selects platforms (or uses "Post Everywhere" default)
   ↓
5. Post created in Xeevia (guaranteed)
   ↓
6. Distribution pipeline starts (parallel, non-blocking):
   For each selected platform:
   ├─ Check connection & permissions
   ├─ Edge Function verifies the signed-in owner and active connection
   ├─ Edge Function reads the credential and calls the provider API
   └─ If publishing fails:
      ├─ Record the error and generate a manual-share link when available
      └─ Notify the user and allow a retry from distribution status
   ↓
7. DistributionStatus dashboard shows results
   ↓
8. User can retry failed platforms from UI
```

## 🛡️ Failure Handling

### Retry Strategy
- **Manual retry:** Users can retry failed destinations from distribution status.
- **Automatic provider retries:** Not currently enabled; transient provider failures require a manual retry.

### Fallback Deep Links
When API publishing fails:
1. Generate platform-specific deep link
2. Store in `distribution_deep_links` table
3. User can manually complete posting
4. Content never lost

### Error Tracking
All errors logged in `post_distribution` table:
- Error message
- Retry count
- Timestamp
- Platform-specific details

## 👤 User Control System

### Default Preferences
- **"Post Everywhere"** - Publish to all connected platforms automatically
- **Per-platform toggles** - Enable/disable specific platforms
- **Auto-retry** - Automatically retry failed distributions

### One-Time Overrides
```javascript
// Override default behavior for this post
await distribution.distributePost(postId, ["x", "instagram"]);
```

### View/Change Preferences
- Via PlatformSelector settings panel
- Persistent in `platform_distribution_preferences` table
- Per-user configuration

## 📊 Status Tracking

### Post Distribution Summary
```javascript
const status = await distribution.getDistributionStatus(postId);
// Returns:
{
  total: 4,
  successful: 3,
  failed: 1,
  pending: 0,
  byPlatform: {
    x: { status: "success", externalPostId: "123...", publishedAt: "..." },
    instagram: { status: "failed", error: "Reels require 15+ seconds", ... },
    facebook: { status: "success", externalPostId: "456...", ... },
    linkedin: { status: "success", externalPostId: "789...", ... }
  }
}
```

### Dashboard Features
- Real-time status updates (5s polling)
- Per-platform result indicators
- Retry buttons for failures
- Copy post ID functionality
- Links to view on each platform

## 🔌 Platform Integration

### Add a New Platform

1. **Create adapter:**
```javascript
// src/services/distribution/adapters/TikTokAdapter.js
import BaseAdapter from "./BaseAdapter";

class TikTokAdapter extends BaseAdapter {
  constructor() {
    super("TikTok", "https://open.tiktokapis.com/v1");
  }

  async publishPost(encryptedToken, post, platformUserId) {
    // Implementation
  }

  generateDeepLink(post) {
    return { url, instructions };
  }
}

export default TikTokAdapter;
```

2. **Register in factory:**
```javascript
// platformAdapterFactory.js
import TikTokAdapter from "./adapters/TikTokAdapter";

this.adapters.tiktok = new TikTokAdapter();
```

3. **Add to UI:**
```javascript
// PlatformSelector.jsx
const platforms = {
  // ... existing
  tiktok: {
    name: "TikTok",
    icon: Music,
    color: "#000000",
    description: "Short-form video",
  },
};
```

## 🚀 Deployment Considerations

### Token Management
- Tokens stored encrypted in database
- Decryption handled by adapters
- Token rotation supported via `tokens` table

### Scaling
For high-volume publishing:
1. Move distribution to Supabase Edge Functions (serverless)
2. Use background job queue for retries
3. Implement webhook handlers for platform events
4. Add queue monitoring/metrics

### API Rate Limiting
- Respect platform rate limits
- Implement backoff strategies
- Queue excess requests
- Monitor quota usage

### Security
- Never log full tokens
- Validate token permissions before publishing
- Sanitize user content before sending to platforms
- Audit distribution access
- Implement permission checks

## 📝 Configuration

### Environment Variables (if needed)
```
XEEVIA_ENABLE_DISTRIBUTION=true
DISTRIBUTION_RETRY_ATTEMPTS=3
DISTRIBUTION_RETRY_BACKOFF_MS=1000
DISTRIBUTION_POLL_INTERVAL=5000
```

### Database Setup
```sql
-- Run migration
psql -U postgres -d xeevia -f supabase/migrations/002_create_distribution_tables.sql
```

## 🧪 Testing

### Mock Adapter
```javascript
import BaseAdapter from "./BaseAdapter";

class MockAdapter extends BaseAdapter {
  async publishPost(token, post, userId) {
    await new Promise(r => setTimeout(r, 500));
    return `mock-${Date.now()}`;
  }

  generateDeepLink(post) {
    return { url: "https://mock.test", instructions: [] };
  }
}

platformAdapterFactory.registerAdapter("mock", new MockAdapter());
```

### Test Distribution Flow
```javascript
const result = await distribution.distributePost(
  postId,
  userId,
  ["mock", "x"]  // Use mock adapter
);
```

## 📚 Related Files

**Database:**
- `supabase/migrations/002_create_distribution_tables.sql`

**Services:**
- `src/services/distribution/distributionService.js`
- `src/services/distribution/platformAdapterFactory.js`
- `src/services/distribution/adapters/*.js`

**Components:**
- `src/components/Distribution/PlatformSelector.jsx`
- `src/components/Distribution/DistributionStatus.jsx`

**Hooks:**
- `src/hooks/useDistribution.js`

**Models:**
- `src/models/DistributionModel.js`

## 🤝 Integration Checklist

- [ ] Run migration: `002_create_distribution_tables.sql`
- [ ] Import PlatformSelector in CreateView
- [ ] Import DistributionStatus in CreateView
- [ ] Add useDistribution hook to CreateView
- [ ] Modify publish handler to call distribution
- [ ] Test with mock adapter first
- [ ] Connect real platforms (X, Facebook, Instagram, LinkedIn)
- [ ] Test deep link fallback
- [ ] Verify error handling and retries
- [ ] Monitor distribution status in production

## 🔐 Non-Negotiable Rules

1. **Xeevia is always the origin** - Post created in Xeevia first
2. **Never lose content** - Always stored locally before external distribution
3. **Preserve canonical version** - Xeevia post is the source of truth
4. **Optional distribution** - External posting doesn't block local publishing
5. **User control** - Always respect user's platform preferences
6. **Graceful fallback** - Deep links provide manual posting option
7. **Transparent status** - Users always know where their post was published

---

Built with ❤️ for Xeevia - Publish Once. Reach Everywhere.
