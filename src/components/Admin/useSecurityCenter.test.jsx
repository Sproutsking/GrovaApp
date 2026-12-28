import {
  loadSecurityAlertState,
  persistSecurityAlertDismissal,
} from "./securityAlertDismissals.js";

function makeQuery(result) {
  const query = {
    select: jest.fn(() => query),
    order: jest.fn(() => query),
    limit: jest.fn(() => query),
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  };
  return query;
}

describe("security alert dismissals", () => {
  test("loads visible alerts and the current admin's persisted dismissals", async () => {
    const alerts = [{ id: "alert-1", status: "open" }];
    const client = {
      from: jest.fn((table) => makeQuery(table === "security_alerts"
        ? { data: alerts, error: null }
        : { data: [{ alert_id: "alert-0" }], error: null })),
    };

    await expect(loadSecurityAlertState(client)).resolves.toEqual({
      alerts,
      dismissedAlertIds: ["alert-0"],
    });
  });

  test("persists dismissal through the admin-scoped RPC", async () => {
    const client = { rpc: jest.fn().mockResolvedValue({ error: null }) };

    await expect(persistSecurityAlertDismissal(client, "alert-1")).resolves.toBeUndefined();
    expect(client.rpc).toHaveBeenCalledWith("dismiss_security_alert", {
      p_alert_id: "alert-1",
    });
  });

  test("surfaces persistence failures instead of treating the alert as dismissed", async () => {
    const client = {
      rpc: jest.fn().mockResolvedValue({ error: { message: "Permission denied" } }),
    };

    await expect(persistSecurityAlertDismissal(client, "alert-1")).rejects.toThrow(
      "Permission denied",
    );
  });
});
