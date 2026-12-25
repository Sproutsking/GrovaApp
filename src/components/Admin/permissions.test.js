import { getVisibleSections } from "./permissions";

describe("Community Premium admin access", () => {
  test("shows the section to the CEO", () => {
    expect(getVisibleSections({ role: "ceo_owner" })).toContain("premium");
  });

  describe("Ad report review access", () => {
    test("limits the report queue to CEO and super admins", () => {
      expect(getVisibleSections({ role: "ceo_owner" })).toContain("adReports");
      expect(getVisibleSections({ role: "super_admin" })).toContain("adReports");
      expect(getVisibleSections({ role: "super_admin", permissions: ["all"] })).toContain("adReports");
      expect(getVisibleSections({ role: "admin", permissions: ["all"] })).not.toContain("adReports");
      expect(getVisibleSections({ role: "a_admin" })).not.toContain("adReports");
    });
  });

  describe("Founders Cards admin access", () => {
    test("shows the section only to the CEO", () => {
      expect(getVisibleSections({ role: "ceo_owner" })).toContain("foundersCards");
      expect(getVisibleSections({ role: "super_admin", permissions: ["all"] })).not.toContain("foundersCards");
      expect(getVisibleSections({ role: "admin", permissions: ["manage_settings"] })).not.toContain("foundersCards");
    });
  });

  test("does not grant the section to other roles, including admins with all permissions", () => {
    expect(getVisibleSections({ role: "super_admin", permissions: ["all"] })).not.toContain("premium");
    expect(getVisibleSections({ role: "admin", permissions: ["manage_settings"] })).not.toContain("premium");
  });

  test("limits premium boost management to the CEO", () => {
    expect(getVisibleSections({ role: "ceo_owner" })).toContain("boosts");
    expect(getVisibleSections({ role: "super_admin", permissions: ["all"] })).not.toContain("boosts");
    expect(getVisibleSections({ role: "admin", permissions: ["manage_settings"] })).not.toContain("boosts");
  });

  test("limits home feed model controls to the CEO", () => {
    expect(getVisibleSections({ role: "ceo_owner" })).toContain("feedModels");
    expect(getVisibleSections({ role: "super_admin", permissions: ["all"] })).not.toContain("feedModels");
    expect(getVisibleSections({ role: "admin", permissions: ["manage_settings"] })).not.toContain("feedModels");
  });

  test("keeps referral and ambassador access independently permissioned", () => {
    const referralManager = getVisibleSections({ role: "admin", permissions: ["manage_referrals"] });
    const ambassadorManager = getVisibleSections({ role: "admin", permissions: ["manage_ambassador"] });

    expect(referralManager).toContain("referrals");
    expect(referralManager).not.toContain("ambassador");
    expect(ambassadorManager).toContain("ambassador");
    expect(ambassadorManager).not.toContain("referrals");
  });
});
