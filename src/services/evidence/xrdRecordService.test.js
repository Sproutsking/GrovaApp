import { compareEvidenceSnapshot, createXrdRecordService } from "./xrdRecordService";

describe("XRD source snapshot comparison", () => {
  const previous = {
    title: "Merged pull request #18",
    summary: "Added pagination support",
    url: "https://github.com/example/project/pull/18",
    external_id: "pr-18",
    evidence_type: "activity",
  };

  it("reports a match when the selected source fields are unchanged", () => {
    expect(compareEvidenceSnapshot(previous, { ...previous })).toEqual({
      resultStatus: "matched",
      changedFields: [],
    });
  });

  describe("XRD identity-binding reads", () => {
    const createService = () => {
      const query = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue({ data: [], error: null }),
      };
      const supabase = { from: jest.fn(() => query) };
      return { query, service: createXrdRecordService(supabase, {}) };
    };

    it("selects only public binding details for public viewers", async () => {
      const { query, service } = createService();
      await service.listIdentityBindings("profile-1");

      expect(query.select).toHaveBeenCalledWith(
        "id,provider,binding_method,assurance_scope,status,visibility,evidence_id,created_at,updated_at,revoked_at",
      );
    });

    it("includes private binding details only for the owner view", async () => {
      const { query, service } = createService();
      await service.listIdentityBindings("profile-1", { includePrivateDetails: true });

      expect(query.select).toHaveBeenCalledWith("*");
    });
  });

  it("reports changed fields without upgrading the evidence status", () => {
    expect(compareEvidenceSnapshot(previous, { ...previous, summary: "Updated pagination support" })).toEqual({
      resultStatus: "changed",
      changedFields: ["summary"],
    });
  });

  it("keeps absence separate from mismatch", () => {
    expect(compareEvidenceSnapshot(previous, null)).toEqual({
      resultStatus: "not_found",
      changedFields: [],
    });
  });

  it("persists structured professional fields on the XRD record", async () => {
    const savedRecord = { id: "record-1", profile_id: "profile-1" };
    const recordQuery = {
      insert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: savedRecord, error: null }),
    };
    const auditQuery = {
      insert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: { id: "audit-1" }, error: null }),
    };
    const supabase = {
      from: jest.fn((table) => table === "xrd_records" ? recordQuery : auditQuery),
    };
    const xrc = { writeRecord: jest.fn().mockResolvedValue({ skipped: true }) };
    const service = createXrdRecordService(supabase, xrc);
    const structuredClaim = {
      role: "Product Lead",
      organization: "Northstar Tools",
      startDate: "2023-01-01",
      endDate: "2025-01-01",
    };

    await service.createClaim({
      profileId: "profile-1",
      actorId: "profile-1",
      recordType: "employment",
      title: "Product lead",
      claimText: "Led the product team.",
      structuredClaim,
    });

    expect(recordQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      profile_id: "profile-1",
      structured_claim: structuredClaim,
    }));
    expect(xrc.writeRecord).toHaveBeenCalledTimes(1);
    expect(xrc.writeRecord).toHaveBeenCalledWith(
      "XDRC",
      expect.objectContaining({ event: "xrd_claim_created" }),
      "profile-1",
    );
  });

  it("saves the Education level and prevents a duplicate Primary or Secondary stage", async () => {
    const savedRecord = { id: "education-1", profile_id: "profile-1", education_level: "primary" };
    const recordQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue({ data: [], error: null }),
      insert: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: savedRecord, error: null }),
    };
    const auditQuery = {
      insert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: { id: "audit-1" }, error: null }),
    };
    const supabase = { from: jest.fn((table) => table === "xrd_records" ? recordQuery : auditQuery) };
    const service = createXrdRecordService(supabase, { writeRecord: jest.fn().mockResolvedValue({ skipped: true }) });

    await service.createClaim({
      profileId: "profile-1",
      actorId: "profile-1",
      recordType: "education",
      educationLevel: "primary",
      title: "Primary education",
      claimText: "Completed primary education.",
      structuredClaim: { schoolsAttended: ["First School"] },
    });

    expect(recordQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      record_type: "education",
      education_level: "primary",
      structured_claim: { schoolsAttended: ["First School"], educationLevel: "primary" },
    }));

    recordQuery.limit.mockResolvedValueOnce({ data: [{ id: "existing-primary" }], error: null });
    await expect(service.createClaim({
      profileId: "profile-1",
      actorId: "profile-1",
      recordType: "education",
      educationLevel: "primary",
      title: "Another primary record",
      claimText: "A duplicate stage.",
    })).rejects.toThrow("A primary education record already exists");
    expect(recordQuery.insert).toHaveBeenCalledTimes(1);
  });

  it("allows additional Tertiary claims and requires a category for every new Education claim", async () => {
    const recordQuery = {
      insert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: { id: "tertiary-1" }, error: null }),
    };
    const auditQuery = {
      insert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: { id: "audit-1" }, error: null }),
    };
    const supabase = { from: jest.fn((table) => table === "xrd_records" ? recordQuery : auditQuery) };
    const service = createXrdRecordService(supabase, { writeRecord: jest.fn().mockResolvedValue({ skipped: true }) });

    await expect(service.createClaim({
      profileId: "profile-1",
      actorId: "profile-1",
      recordType: "education",
      educationLevel: "tertiary",
      title: "Master of Science",
      claimText: "Completed postgraduate study.",
    })).resolves.toMatchObject({ id: "tertiary-1" });
    await expect(service.createClaim({
      profileId: "profile-1",
      actorId: "profile-1",
      recordType: "education",
      title: "Uncategorized education",
      claimText: "This must require an explicit category.",
    })).rejects.toThrow("Choose Primary, Secondary, or Tertiary");
  });

  it("persists visibility changes and records the before-and-after values in the audit event", async () => {
    const recordQuery = {
      select: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn()
        .mockResolvedValueOnce({ data: { visibility: "private" }, error: null })
        .mockResolvedValueOnce({ data: { id: "record-1", visibility: "public" }, error: null }),
    };
    const auditQuery = {
      insert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: { id: "audit-1" }, error: null }),
    };
    const supabase = { from: jest.fn((table) => table === "xrd_records" ? recordQuery : auditQuery) };
    const xrc = { writeRecord: jest.fn().mockResolvedValue({ skipped: true }) };
    const service = createXrdRecordService(supabase, xrc);

    await expect(service.updateClaimVisibility({
      profileId: "profile-1",
      actorId: "profile-1",
      recordId: "record-1",
      visibility: "public",
    })).resolves.toMatchObject({ id: "record-1", visibility: "public" });

    expect(recordQuery.update).toHaveBeenCalledWith(expect.objectContaining({ visibility: "public" }));
    expect(auditQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      event_type: "xrd_claim_visibility_changed",
      details: { previous_visibility: "private", visibility: "public" },
    }));
    expect(xrc.writeRecord).toHaveBeenCalledWith(
      "XDRC",
      expect.objectContaining({ event: "xrd_claim_visibility_changed" }),
      "profile-1",
    );
    await expect(service.updateClaimVisibility({
      profileId: "profile-1",
      actorId: "profile-1",
      recordId: "record-1",
      visibility: "CONNECTIONS ONLY",
    })).rejects.toThrow("Choose a valid record visibility.");
  });

  it("audits identity-binding visibility changes", async () => {
    const bindingQuery = {
      select: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      single: jest.fn()
        .mockResolvedValueOnce({ data: { visibility: "private" }, error: null })
        .mockResolvedValueOnce({ data: { id: "binding-1", visibility: "public" }, error: null }),
    };
    const auditQuery = {
      insert: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      single: jest.fn().mockResolvedValue({ data: { id: "audit-1" }, error: null }),
    };
    const supabase = { from: jest.fn((table) => table === "xrd_identity_bindings" ? bindingQuery : auditQuery) };
    const xrc = { writeRecord: jest.fn().mockResolvedValue({ skipped: true }) };
    const service = createXrdRecordService(supabase, xrc);

    await expect(service.updateIdentityBindingVisibility({
      profileId: "profile-1",
      actorId: "profile-1",
      bindingId: "binding-1",
      visibility: "public",
    })).resolves.toMatchObject({ id: "binding-1", visibility: "public" });

    expect(auditQuery.insert).toHaveBeenCalledWith(expect.objectContaining({
      event_type: "xrd_identity_visibility_changed",
      details: { previous_visibility: "private", visibility: "public" },
    }));
    expect(xrc.writeRecord).toHaveBeenCalledWith(
      "XDRC",
      expect.objectContaining({ event: "xrd_identity_visibility_changed" }),
      "profile-1",
    );
  });
});