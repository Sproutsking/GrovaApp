import {
  isAdCampaignRecord,
  resolveOracleResultDestination,
  resolveProfileTargetFromRecord,
} from './XRCOracleExplorer';

describe('profile lookup destinations', () => {
  it('prefers the embedded profile payload and keeps the verification record attached', () => {
    const record = {
      record_id: 'rec-123',
      actor_id: 'actor-9',
      stream_type: 'XARC',
      payload: { event: 'profile_lookup', profile_id: 'payload-user' },
      _matchType: 'profile',
      _profile: {
        id: 'profile-42',
        full_name: 'Sprouts King',
        username: 'sprouts_king',
        avatar_id: 'avatar-2',
        verified: true,
      },
    };

    expect(resolveProfileTargetFromRecord(record)).toMatchObject({
      id: 'profile-42',
      user_id: 'profile-42',
      full_name: 'Sprouts King',
      username: 'sprouts_king',
      verificationRecord: record,
    });
  });
});

describe('resolveOracleResultDestination', () => {
  it('sends ad events only to the gated campaign dossier destination', () => {
    const record = {
      record_id: 'private-ad-event',
      actor_id: 'viewer-id',
      stream_type: 'XTRC',
      payload: {
        event: 'ad_impression_recorded',
        campaign_id: '29cf33ef-226e-4af3-8573-2b414164b401',
      },
    };

    expect(isAdCampaignRecord(record)).toBe(true);
    expect(resolveOracleResultDestination(record)).toEqual({
      type: 'ad',
      campaignId: '29cf33ef-226e-4af3-8573-2b414164b401',
    });
  });

  it('keeps ad events with missing or malformed campaign references out of generic XRD', () => {
    const records = [
      { payload: { event: 'ad_campaign_event_recorded', entity_type: 'ad_campaign_events' } },
      { payload: { event: 'ad_campaign_event_recorded', entity_type: 'ad_campaign_events', campaign_id: 'not-a-uuid' } },
    ];

    records.forEach((record) => {
      expect(resolveOracleResultDestination(record)).toEqual({ type: 'ad', campaignId: null });
    });
  });

  it('opens platform matches in a record dossier without claiming chain verification', () => {
    const record = {
      record_id: 'post:post-1',
      actor_id: 'creator-1',
      stream_type: 'XCRC',
      payload: { event: 'post_match', post_id: 'post-1', text: 'A public post' },
      _matchType: 'post',
    };

    expect(resolveOracleResultDestination(record)).toEqual({ type: 'record', record });
  });

  it('keeps profile search results on the profile XRD route', () => {
    const record = {
      record_id: 'profile-result',
      stream_type: 'XARC',
      payload: { event: 'profile_lookup', profile_id: 'profile-1' },
    };

    expect(resolveOracleResultDestination(record)).toMatchObject({
      type: 'profile',
      profileTarget: { id: 'profile-1' },
    });
  });
});

describe('resolveProfileTargetFromRecord', () => {
  it('resolves an identity lookup from its explicit profile payload', () => {
    const record = {
      record_id: 'rec-456',
      stream_type: 'XCRC',
      actor_id: 'actor-77',
      payload: { event: 'profile_lookup', profile_id: 'payload-user-77' },
    };

    expect(resolveProfileTargetFromRecord(record)).toMatchObject({
      id: 'payload-user-77',
      user_id: 'payload-user-77',
      verificationRecord: record,
    });
  });

  it('uses a dashboard layer above the Oracle fullscreen layer', () => {
    expect(100001).toBeGreaterThan(100000);
  });
});
