import {
  createXrdLiveDataService,
  mapXrdClaimToPrototypeRecord,
  mapXrdConnectionToIdentity,
  mapXrdEvidenceToPrototypeEvidence,
  mapXrcEngagementRecord,
  mapExternalEngagementEvidence,
} from "./xrdLiveData";

describe("XRD live Education and Portfolio projection", () => {
  const educationClaim = {
    id: "education-1",
    record_type: "education",
    title: "BSc Computer Science",
    claim_text: "I completed a Bachelor of Science in Computer Science.",
    structured_claim: { institution: "Federal University", award: "BSc", startDate: "2020", endDate: "2024" },
    lifecycle_status: "published",
    visibility: "public",
    created_at: "2026-10-02T00:00:00.000Z",
    evidence_links: [{ evidence_item_id: "registry-item", relation: "supports" }],
  };
  const evidenceItem = {
    id: "registry-item",
    provider: "Federal University",
    evidence_type: "education",
    title: "Registry response",
    summary: "Award confirmed by the registry.",
    verified: true,
    metadata: { institution: "Federal University", visibility: "PUBLIC" },
    created_at: "2026-10-01T00:00:00.000Z",
  };
  const externalComment = {
    id: "external-comment-1",
    provider: "facebook",
    evidence_type: "activity",
    title: "Comment",
    summary: "A saved external comment",
    url: "https://www.facebook.com/example/posts/123",
    metadata: { kind: "comment_added" },
    raw: { access_token: "must not reach the projection" },
    created_at: "2026-10-02T00:00:00.000Z",
  };

  it("maps education and project claims without upgrading self-authored claims to verified", () => {
    const education = mapXrdClaimToPrototypeRecord(educationClaim, [evidenceItem]);
    const project = mapXrdClaimToPrototypeRecord({ ...educationClaim, id: "project-1", record_type: "project" });

    expect(education).toMatchObject({
      id: "education-1",
      k: "Academia",
      t: "BSc Computer Science",
      iss: "Federal University",
      st: "SELF-ASSERTED",
      ok: false,
      v: "PUBLIC",
      evidence_links: educationClaim.evidence_links,
    });
    expect(project).toMatchObject({ id: "project-1", k: "Projects", st: "SELF-ASSERTED" });
    expect(mapXrdClaimToPrototypeRecord({ ...educationClaim, record_type: "employment" })).toBeNull();
  });

  it("projects Education categories while keeping older unclassified claims readable", () => {
    expect(mapXrdClaimToPrototypeRecord({
      ...educationClaim,
      education_level: "secondary",
      structured_claim: { examBoard: "Example Board", examYear: "2025" },
    })).toMatchObject({
      educationLevel: "secondary",
      educationLevelLabel: "Secondary",
      s: expect.stringContaining("Secondary"),
    });
    expect(mapXrdClaimToPrototypeRecord(educationClaim)).toMatchObject({
      educationLevel: null,
      educationLevelLabel: "",
    });
  });

  it("projects linked evidence with its source and privacy metadata", () => {
    expect(mapXrdEvidenceToPrototypeEvidence(evidenceItem, educationClaim)).toMatchObject({
      id: "e-live-registry-item",
      evidenceId: "registry-item",
      rec: "education-1",
      src: "Federal University",
      acc: "PUBLIC",
      verified: true,
    });
  });

  it("labels institution-signed evidence precisely without changing the Education claim status", () => {
    const institutionResponse = {
      ...evidenceItem,
      provider: "north-valley-university",
      evidence_type: "institutional_verification",
      title: "Institution response — North Valley University",
      metadata: { institution: "North Valley University", visibility: "PRIVATE" },
    };

    expect(mapXrdEvidenceToPrototypeEvidence(institutionResponse, educationClaim)).toMatchObject({
      src: "North Valley University",
      acc: "PRIVATE",
      verified: true,
      verificationLabel: "Institution signature validated",
    });
    expect(mapXrdClaimToPrototypeRecord(educationClaim, [institutionResponse])).toMatchObject({
      st: "SELF-ASSERTED",
      ok: false,
    });
  });

  it("does not label a persisted binding as a currently connected account", () => {
    expect(mapXrdConnectionToIdentity(null, {
      id: "binding-1",
      provider: "github",
      status: "bound",
      assurance_scope: "account_control",
    })).toMatchObject({
      s: "Bound",
      lv: "Account-control binding",
      a: "Account identifier unavailable",
    });
  });

  it("keeps live authorization state distinct from a revoked binding", () => {
    expect(mapXrdConnectionToIdentity({
      id: "connection-1",
      provider: "github",
      auth_status: "active",
    }, {
      id: "binding-1",
      status: "revoked",
    })).toMatchObject({
      s: "Connected",
      bindingStatus: "revoked",
    });
  });

  it("projects only owner-related XERC event metadata and never exposes comment payloads", () => {
    const record = {
      record_id: "event-1",
      stream_type: "XERC",
      actor_id: "other-user",
      timestamp: "2026-10-02T00:00:00.000Z",
      event: "comment_added",
      subject_id: "profile-1",
    };

    expect(mapXrcEngagementRecord(record, "profile-1")).toMatchObject({
      id: "event-1",
      label: "A comment was added",
      direction: "On your content",
    });
    expect(mapXrcEngagementRecord({ ...record, stream_type: "XCRC" }, "profile-1")).toBeNull();
    expect(mapXrcEngagementRecord({ ...record, subject_id: "someone-else" }, "profile-1")).toBeNull();
    expect(mapXrcEngagementRecord(record, "profile-1")).not.toHaveProperty("comment_text");
  });

  it("projects external interaction evidence into a safe, allowlisted view", () => {
    expect(mapExternalEngagementEvidence({
      id: "external-1",
      provider: "facebook",
      evidence_type: "activity",
      title: "Comment",
      summary: "A saved comment",
      url: "http://www.facebook.com/example/posts/123",
      metadata: { kind: "comment_added", secret: "do not project" },
      raw: { access_token: "do not project" },
      created_at: "2026-10-02T00:00:00.000Z",
    })).toMatchObject({
      id: "external-1",
      provider: "Facebook",
      interaction: "comment",
      text: "A saved comment",
      postUrl: null,
    });
    expect(mapExternalEngagementEvidence({
      id: "profile-evidence",
      evidence_type: "profile",
      provider: "facebook",
    })).toBeNull();
  });

  it("loads owner records with linked evidence and portfolio links, and uses the public projection for visitors", async () => {
    const dependencies = {
      records: {
        listClaims: jest.fn().mockResolvedValue([educationClaim, { ...educationClaim, id: "draft-1", lifecycle_status: "draft" }]),
        listIdentityBindings: jest.fn().mockResolvedValue([
          { id: "new-binding", connection_id: "connection-1", provider: "github", status: "bound", created_at: "2026-10-02" },
          { id: "old-binding", connection_id: "connection-1", provider: "github", status: "revoked", created_at: "2026-09-01" },
        ]),
      },
      evidence: { getEvidenceForProfile: jest.fn().mockResolvedValue([evidenceItem, externalComment]) },
      connections: { listConnections: jest.fn().mockResolvedValue([
        { id: "connection-1", provider: "github", auth_status: "active", platform_user_id: "octocat" },
      ]) },
      links: { listOwnerXrdLinks: jest.fn().mockResolvedValue([
        { id: "portfolio-private", category: "portfolio", label: "Private portfolio", url: "https://example.test/private", visibility: "private" },
        { id: "portfolio-public", category: "portfolio", label: "Portfolio", url: "https://example.test", visibility: "public" },
      ]) },
      xrc: { listAuthorizedEngagementRecords: jest.fn().mockResolvedValue([{
        record_id: "event-1",
        stream_type: "XERC",
        actor_id: "profile-1",
        timestamp: "2026-10-02T00:00:00.000Z",
        event: "post_liked",
      }]) },
    };
    const service = createXrdLiveDataService(dependencies);

    await expect(service.load("profile-1", { isOwner: true })).resolves.toMatchObject({
      records: [expect.objectContaining({ id: "education-1" })],
      evidence: [expect.objectContaining({ evidenceId: "registry-item" })],
      portfolioLinks: [
        expect.objectContaining({ id: "portfolio-private" }),
        expect.objectContaining({ id: "portfolio-public" }),
      ],
      ownerLinks: [
        expect.objectContaining({ id: "portfolio-private" }),
        expect.objectContaining({ id: "portfolio-public" }),
      ],
      identities: [expect.objectContaining({ id: "new-binding", s: "Connected" })],
      identityBindings: expect.arrayContaining([expect.objectContaining({ id: "new-binding" })]),
      internalEngagement: [expect.objectContaining({ id: "event-1", direction: "By you" })],
      externalEngagement: [expect.objectContaining({
        id: "external-comment-1",
        interaction: "comment",
        text: "A saved external comment",
        postUrl: "https://www.facebook.com/example/posts/123",
      })],
    });
    expect(dependencies.xrc.listAuthorizedEngagementRecords).toHaveBeenCalledWith("profile-1", 500);
    expect(dependencies.records.listClaims).toHaveBeenCalledWith("profile-1", { includePrivateChecks: true });

    const publicSnapshot = {
      claims: [
        educationClaim,
        { ...educationClaim, id: "private-education", visibility: "private" },
      ],
      evidenceItems: [
        evidenceItem,
        { ...evidenceItem, id: "unverified-item", verified: false },
      ],
      links: [
        { id: "portfolio-public", category: "portfolio", label: "Portfolio", url: "https://example.test", visibility: "public" },
        { id: "portfolio-private", category: "portfolio", label: "Private portfolio", url: "https://example.test/private", visibility: "private" },
        { id: "social-public", category: "social", label: "GitHub", url: "https://github.com/ada", visibility: "public" },
        { id: "report-private", category: "report", label: "Private report", url: "https://example.test/private-report", visibility: "private" },
      ],
      identityDetails: { headline: "Engineer", privateField: "Do not expose" },
    };
    await expect(service.load("profile-1", { isOwner: false, publicSnapshot })).resolves.toMatchObject({
      records: [expect.objectContaining({ id: "education-1" })],
      portfolioLinks: [expect.objectContaining({ id: "portfolio-public" })],
      identityDetails: { headline: "Engineer" },
      publicLinks: [expect.objectContaining({ id: "social-public" })],
    });
    expect(dependencies.records.listClaims).toHaveBeenCalledTimes(1);
    expect(dependencies.links.listOwnerXrdLinks).toHaveBeenCalledTimes(1);
    await expect(service.load("profile-1", { isOwner: false })).rejects.toThrow("public Education and Portfolio snapshot is unavailable");
  });

  it("keeps successfully loaded records when an independent owner source fails", async () => {
    const service = createXrdLiveDataService({
      records: {
        listClaims: jest.fn().mockResolvedValue([educationClaim]),
        listIdentityBindings: jest.fn().mockResolvedValue([]),
      },
      evidence: { getEvidenceForProfile: jest.fn().mockRejectedValue(new Error("Evidence service offline")) },
      connections: { listConnections: jest.fn().mockResolvedValue([]) },
      links: { listOwnerXrdLinks: jest.fn().mockResolvedValue([]) },
      xrc: { listAuthorizedEngagementRecords: jest.fn().mockRejectedValue(new Error("XERC query unavailable")) },
    });

    await expect(service.load("profile-1", { isOwner: true })).resolves.toMatchObject({
      records: [expect.objectContaining({ id: "education-1", live: true })],
      evidence: [],
      errors: ["Evidence: Evidence service offline", "Internal engagement: XERC query unavailable"],
    });
  });
});
