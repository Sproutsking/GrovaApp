# Xeevia Ads Engine Foundation

## Purpose

The Ads Centre is the product surface for Xeevia's advertising economy. This document records the implemented first release, its safety boundaries, and what remains unproven.

## Trust Equation

`Trust = Identity + Economic Cost + Reputation + Behavioral Consistency + Attributable History`

The equation is a system model, not a marketing slogan:

- **Identity**: a participant has a persistent, verifiable account and relationship context.
- **Economic cost**: actions carry a small EP cost that makes mass automated behavior less attractive while preserving normal use.
- **Reputation**: contribution quality and verified participation accumulate over time.
- **Behavioral consistency**: repeated behavior is evaluated for relevance, authenticity, and manipulation patterns.
- **Attributable history**: campaign events and settlements are captured in XTRC and presented in a permission-checked campaign record.

No single factor is sufficient. EP cost alone is not proof of trust; identity alone is not proof of contribution.

## Product Principle

Xeevia should feel like everyday social life on the surface and like accountable economic infrastructure underneath.

- Reading and ordinary conversation must remain fast and familiar.
- Campaign participation must be explicit and clearly labeled.
- Users must not be exposed to private-message advertising.
- Profile Boost, verification, reputation, and sponsorship must remain separate concepts.
- The platform must never reward volume alone when quality, relevance, or outcome can be measured.

## Campaign Value Model

A campaign creator pool is allocated with versioned, measurable rules:

```text
70% of creator pool -> proportional to deduplicated viewable impressions
30% of creator pool -> proportional to deduplicated qualified outcomes
```

Current outcomes are campaign clicks, new follows of the advertiser after a campaign click, and joins to the advertiser's community after a campaign click. Follow and community outcomes are attributed in the source-action transaction when they occur within seven days of a campaign-period click, including after the campaign ends. Impressions are limited to one per campaign, viewer, and UTC day. These signals support proportional allocation but are not proof of attention or fraud-free behavior.

## Implemented Marketplace Foundation

Migration `107_creator_ads_marketplace.sql` and the Ads Centre implement a controlled first release:

- Advertisers upload a video, choose a goal, declared creator topics, a minimum follower count, creator invitation count, HTTPS destination, dates, and EP budget.
- The 10% commission is either included in the stated amount or added to the creator budget. The creator pool is divided 70% by viewable impressions and 30% by attributed outcomes.
- Campaign creation and escrow debit are atomic. Matching is limited to creators who opted in and selected matching topics; invitations do not publish ads.
- Creators can review the creative, terms, and campaign pool, then accept or decline. Only accepted campaigns can appear in the Home feed, and only to followers of participating creators.
- The Home feed places one eligible, labeled sponsored card before the news strip and organic posts. Video does not autoplay: the viewer chooses to play it. Starting an ad pauses other feed video; starting other feed video pauses the ad. The card offers hide, a separate report flow, and a clear reason for the placement.
- Impressions are limited to one per campaign/viewer/UTC day. The client reports a viewable impression after at least 50% visibility for one second. Clicks are recorded on user action and do not depend on the impression arriving first.
- Once an impression or action is recorded, the viewer can open the ad record and later reopen it from **My ad records**. Follow and community-join outcomes are written transactionally with the social action when a campaign-period click occurred in the previous seven days. Settlement waits until this attribution window closes.
- Creators can preview a secure destination before accepting and withdraw an accepted offer while its campaign is still delivering. Advertisers can pause/resume delivery or cancel a funded campaign before creator acceptance; cancellation refunds escrow.
- Report records are separate from viewer hide controls and can be reviewed by CEO/super-admin roles in the admin report queue.
- Settlement is an owner-authorized, idempotent database operation. It pays creators, credits the configured platform treasury commission, refunds unused escrow, and records the settlement rule version.
- Age targeting remains disabled. No age or inferred demographic data is used for eligibility.

The impression event is a client-reported viewability signal (at least 50% visibility for one second), not proof of attention or a fraud-proof view. The current delivery surface is the unified Home feed; Reels, community promotion, Discovery/live inventory, and the creative-editor marketplace remain staged until they have equivalent policy, attribution, and reporting coverage.

## Campaign Record and Attribution

The campaign dossier is available to the advertiser, accepted creators, and authenticated viewers with a recorded campaign event. Viewers see their own event history and anonymized campaign totals; the advertiser and accepted creators can inspect creator-level attribution. The database enforces these access rules through `get_ad_campaign_dossier` and `get_my_ad_campaign_records`; clients do not receive other viewers' identities or raw event rows.

Viewer percentages are calculated separately for impressions, clicks, follows, and community joins: the viewer's recorded events of that type divided by all campaign events of the same type. This is a share of tracked activity, not a blended score or causal measure of ad effectiveness. Creator event shares use the same per-type denominator. After settlement, payout shares compare actual creator EP against the applicable original 70% reach pool, 30% outcome pool, and total creator pool.

XRC event-to-record coverage is shown separately from those activity and payout percentages. Campaign events and settlement rows are captured in XTRC; a matching XRC record confirms capture, not human attention, fraud-free behavior, or the truth of an action. The dossier does not claim that the full XTRC stream has been cryptographically verified.

## Engine Sequence

1. **Campaign briefs**: implemented with objective, declared creator topics, duration, budget, video, and secure destination.
2. **Eligibility graph**: opt-in, topic match, and follower minimum implemented; reputation, geography, and safety scoring are future work.
3. **Evidence stream**: viewable impression, click, follow, community join, and seven-day attribution implemented; fraud detection and independent verification remain future work.
4. **Escrow and settlement**: 10% commission, 70/30 creator allocation, payout ledger, and unused-budget refund implemented.
5. **Reporting**: campaign and settlement counts exposed; advertiser ROI, retention, advanced fraud signals, and community benefit analysis remain future work.

## Proof Required Before Scale

Xeevia must compare campaigns against an advertiser's existing channel using:

- Cost per qualified action.
- Conversion and retention.
- Fraud and bot rate.
- Hide/report rate.
- Creator and community payout.
- Attribution completeness.
- Advertiser return.

The architecture is a foundation, not a claim of market superiority. Before broad production rollout, add campaign-content moderation and advertiser policy review, live fraud monitoring, privacy/legal review, external-link risk controls, and measurement against advertiser alternatives. Apply and validate migrations 107, 122, 148, and 182 before enabling campaign delivery and its XRC record dossier in a deployed environment. Repository presence does not establish that these migrations are deployed or that the end-to-end flows are operationally verified.

## Engine Graph

```mermaid
flowchart TD
	U[Authenticated advertiser] --> C[Ads Centre]
	C --> B[Campaign brief]
	B --> R[create_ad_campaign RPC]
	R --> W[Lock wallet row]
	W --> V{Enough EP?}
	V -- No --> E[Return insufficient balance]
	V -- Yes --> D[Debit EP and write ep_transactions]
	D --> F[Create funded ad_campaigns row]
	F --> M[Match opted-in creators]
	M --> O[Private creator offer]
	O --> A{Creator accepts?}
	A -- No --> L[No delivery]
	A -- Yes --> Q[Accepted placement in follower feed]
	Q --> X[Viewable impression and attributed actions]
	X --> S[Settlement after attribution window]
	S --> P[10% commission]
	S --> K[Creator pool]
	S --> Z[Versioned settlement ledger]
	Z --> T[Advertiser and participant reporting]
```

Campaign delivery, evidence events, eligibility, and settlement are separately recorded; the reporting interface distinguishes campaign status, measured outcomes, creator payouts, commission, and returned reserve.
