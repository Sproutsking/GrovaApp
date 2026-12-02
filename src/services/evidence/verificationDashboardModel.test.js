import { buildVerificationDashboardSections } from "./verificationDashboardModel";

describe("buildVerificationDashboardSections", () => {
  it("groups evidence into a verification dashboard structure with verified social anchors", () => {
    const items = [
      {
        id: "bio-1",
        provider: "x",
        evidence_type: "profile",
        title: "Alex Morgan",
        summary: "Founder and builder",
        verified: true,
        metadata: { username: "alex", platform: "x" },
      },
      {
        id: "social-1",
        provider: "github",
        evidence_type: "activity",
        title: "Open source contributions",
        summary: "Shipping reusable platform tooling",
        verified: true,
        metadata: { kind: "contribution" },
      },
      {
        id: "report-1",
        provider: "wallet",
        evidence_type: "report",
        title: "Client delivery report",
        summary: "Completed a complex product launch",
        verified: true,
        metadata: { kind: "report" },
      },
      {
        id: "comment-1",
        provider: "x",
        evidence_type: "comment",
        title: "Comment on launch",
        summary: "Great work on the product",
        verified: false,
        metadata: { kind: "comment" },
      },
    ];

    const sections = buildVerificationDashboardSections(items, { username: "alex", isOwner: true });

    expect(sections.find((section) => section.id === "bio")).toBeDefined();
    expect(sections.find((section) => section.id === "socials").items[0]).toMatchObject({
      provider: "x",
      verified: true,
    });
    expect(sections.find((section) => section.id === "reports").items[0].title).toBe("Client delivery report");
    expect(sections.find((section) => section.id === "comments").items[0].evidence_type).toBe("comment");
  });

  it("publishes verified engagement only when explicitly visible", () => {
    const sections = buildVerificationDashboardSections([
      { id: "public-social", provider: "x", evidence_type: "profile", verified: true, metadata: { visibility: "PUBLIC" } },
      { id: "private-social", provider: "github", evidence_type: "profile", verified: true, metadata: { visibility: "PRIVATE" } },
      { id: "public-comment", provider: "x", evidence_type: "activity", verified: true, metadata: { kind: "comment", visibility: "PUBLIC" } },
      { id: "private-comment", provider: "x", evidence_type: "activity", verified: true, metadata: { kind: "comment_added", visibility: "PRIVATE" } },
      { id: "public-like", provider: "x", evidence_type: "like", verified: true, metadata: { visibility: "PUBLIC" } },
    ], { isOwner: false });

    expect(sections.map((section) => section.id)).toEqual(expect.arrayContaining(["comments", "likes"]));
    expect(sections.find((section) => section.id === "comments").items.map((item) => item.id)).toEqual(["public-comment"]);
    expect(sections.find((section) => section.id === "socials").items.map((item) => item.id)).toEqual(["public-social"]);
  });

  it("adds proof labels for identity evidence", () => {
    const sections = buildVerificationDashboardSections([
      {
        id: "identity-1",
        provider: "email",
        evidence_type: "identity",
        title: "Primary email verified",
        summary: "Verified ownership of the account email",
        verified: true,
        metadata: { proofType: "email", verificationLevel: "high" },
      },
    ], { username: "alex" });

    expect(sections.find((section) => section.id === "bio").items[0].proofLabel).toBe("Email verification");
  });

  it("does not present email or first-party evidence as connected social sources", () => {
    const sections = buildVerificationDashboardSections([
      { id: "email-1", provider: "email", evidence_type: "identity", verified: true },
      { id: "xeevia-1", provider: "Xeevia", evidence_type: "profile", verified: true, metadata: { firstParty: true } },
      { id: "x-1", provider: "x", evidence_type: "profile", verified: true },
    ]);

    expect(sections.find((section) => section.id === "socials").items).toHaveLength(1);
    expect(sections.find((section) => section.id === "socials").items[0].provider).toBe("x");
  });
});
