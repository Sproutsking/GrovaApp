import {
  INSTITUTION_CONSENT_VERSION,
  createXrdInstitutionVerificationService,
} from "./xrdInstitutionVerificationService";

describe("XRD institution verification service", () => {
  it("returns only the configured active institution directory without inventing entries", async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      contains: jest.fn().mockReturnThis(),
      order: jest.fn().mockResolvedValue({ data: [], error: null }),
    };
    const service = createXrdInstitutionVerificationService({ from: jest.fn(() => query) });

    await expect(service.listActiveInstitutions("tertiary")).resolves.toEqual([]);
    expect(query.eq).toHaveBeenCalledWith("status", "active");
    expect(query.contains).toHaveBeenCalledWith("supported_education_levels", ["tertiary"]);
  });

  it("requires explicit consent and a valid non-empty field scope before calling the RPC", async () => {
    const rpc = jest.fn().mockResolvedValue({ data: "request-1", error: null });
    const service = createXrdInstitutionVerificationService({ rpc });
    const baseRequest = {
      profileId: "profile-1",
      recordId: "record-1",
      educationLevel: "tertiary",
      institutionId: "institution-1",
      requestedFields: ["institution"],
      consentConfirmed: true,
    };

    await expect(service.createRequest({ ...baseRequest, consentConfirmed: false }))
      .rejects.toThrow("Confirm consent");
    await expect(service.createRequest({ ...baseRequest, requestedFields: ["unknown"] }))
      .rejects.toThrow("valid Education field");
    await expect(service.createRequest({ ...baseRequest, requestedFields: ["institution", "institution"] }))
      .rejects.toThrow("valid Education field");
    await expect(service.createRequest({ ...baseRequest, requestedFields: ["exam_board"] }))
      .rejects.toThrow("valid Education field");
    expect(rpc).not.toHaveBeenCalled();

    await expect(service.createRequest(baseRequest)).resolves.toBe("request-1");
    expect(rpc).toHaveBeenCalledWith("create_xrd_institution_verification_request", {
      p_record_id: "record-1",
      p_institution_id: "institution-1",
      p_requested_fields: ["institution"],
      p_consent_version: INSTITUTION_CONSENT_VERSION,
      p_consent_confirmed: true,
    });

    await expect(service.createRequest({
      ...baseRequest,
      educationLevel: "secondary",
      requestedFields: ["exam_board", "exam_year"],
    })).resolves.toBe("request-1");
    expect(rpc).toHaveBeenLastCalledWith("create_xrd_institution_verification_request", expect.objectContaining({
      p_requested_fields: ["exam_board", "exam_year"],
    }));
  });

  it("only reports cancellation when the owner-scoped cancellation RPC succeeds", async () => {
    const rpc = jest.fn().mockResolvedValue({ data: true, error: null });
    const service = createXrdInstitutionVerificationService({ rpc });

    await expect(service.cancelPreparedRequest("profile-1", "request-1")).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith("cancel_xrd_institution_verification_request", {
      p_request_id: "request-1",
    });

    rpc.mockResolvedValueOnce({ data: false, error: null });
    await expect(service.cancelPreparedRequest("profile-1", "request-1"))
      .rejects.toThrow("was not cancelled");
  });
});
