import { deliverAdminNotification } from "../../services/notifications/adminNotificationDelivery";

let uuidCounter = 0;
beforeEach(() => {
  uuidCounter = 0;
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: {
      randomUUID: () => `00000000-0000-4000-8000-${String(++uuidCounter).padStart(12, "0")}`,
    },
  });
});

function createSupabaseMock({ profiles = [], notificationInsertError = null, profileError = null, acknowledgedCount } = {}) {
  const inserts = [];
  const queries = [];
  const rpcCalls = [];

  const client = {
    rpc: jest.fn(async (name, args) => {
      rpcCalls.push({ name, args });
      if (notificationInsertError) return { data: null, error: notificationInsertError };
      return { data: acknowledgedCount ?? args.p_notifications.length, error: null };
    }),
    from: (table) => {
      const query = { table, action: "select", filters: {}, payload: null, range: null };
      queries.push(query);
      const builder = {
        select: jest.fn(() => builder),
        order: jest.fn(() => builder),
        limit: jest.fn(() => builder),
        eq: jest.fn((key, value) => {
          query.filters[key] = value;
          return builder;
        }),
        is: jest.fn((key, value) => {
          query.filters[key] = value;
          return builder;
        }),
        in: jest.fn((key, value) => {
          query.filters[key] = value;
          return builder;
        }),
        range: jest.fn((from, to) => {
          query.range = [from, to];
          return builder;
        }),
        insert: jest.fn((payload) => {
          query.action = "insert";
          query.payload = payload;
          inserts.push({ table, payload });
          return builder;
        }),
        then: (resolve, reject) => {
          let result = { data: [], error: null };
          if (table === "profiles" && query.action === "select") {
            if (profileError) {
              result = { data: null, error: profileError };
            } else {
              const rows = profiles.filter((profile) => Object.entries(query.filters).every(([key, value]) => {
                if (key === "email") return value.includes(profile.email?.toLowerCase());
                return profile[key] === value;
              }));
              const [from = 0, to = rows.length - 1] = query.range || [];
              result = { data: rows.slice(from, to + 1), error: null };
            }
          }
          return Promise.resolve(result).then(resolve, reject);
        },
      };
      return builder;
    },
  };

  return { client, inserts, queries, rpcCalls };
}

describe("deliverAdminNotification", () => {
  it("resolves specific email targets to active profile IDs before delivery", async () => {
    const { client, inserts, rpcCalls } = createSupabaseMock({
      profiles: [
        { id: "profile-1", email: "user@example.com", account_status: "active", deleted_at: null },
      ],
    });
    await deliverAdminNotification(client, {
      title: "Service update",
      message: "We have an update.",
      targetType: "specific",
      targetEmails: [" USER@example.com "],
      sentById: "admin-1",
    });

    expect(rpcCalls[0].name).toBe("admin_insert_broadcast_notifications");
    const [delivery] = rpcCalls[0].args.p_notifications;
    expect(delivery.recipient_user_id).toBe("profile-1");
    expect(inserts.find((entry) => entry.table === "push_notifications").payload.reach).toBe(1);
  });

  it("uses the is_pro profile flag for the Pro audience", async () => {
    const { client, queries } = createSupabaseMock({
      profiles: [{ id: "pro-1", is_pro: true, account_status: "active", deleted_at: null }],
    });
    await deliverAdminNotification(client, { title: "Pro notice", message: "Details", targetType: "pro" });

    expect(queries.find((query) => query.table === "profiles" && query.filters.is_pro === true))
      .toBeDefined();
  });

  it("passes a fresh broadcast ID and the selected sender identity to delivery", async () => {
    const { client, rpcCalls } = createSupabaseMock({
      profiles: [{ id: "profile-1", account_status: "active", deleted_at: null }],
    });
    const notification = {
      title: "Security update",
      message: "Review your account settings.",
      targetType: "all",
      agentId: "security",
      agentName: "Xeevia Security",
      agentIcon: "🛡️",
    };

    await deliverAdminNotification(client, notification);
    await deliverAdminNotification(client, notification);

    expect(rpcCalls[0].args.p_broadcast_id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(rpcCalls[1].args.p_broadcast_id).not.toBe(rpcCalls[0].args.p_broadcast_id);
    expect(rpcCalls[0].args.p_notifications[0].metadata.sender_name).toBe("Xeevia Security");
  });

  it("does not count notifications the RPC did not acknowledge", async () => {
    const { client } = createSupabaseMock({
      profiles: [{ id: "profile-1", account_status: "active", deleted_at: null }],
      acknowledgedCount: 0,
    });

    await expect(deliverAdminNotification(client, {
      title: "Update",
      message: "Details",
      targetType: "all",
    })).rejects.toThrow("Database acknowledged 0 of 1 notifications.");
  });

  it("surfaces batch insert errors instead of reporting successful delivery", async () => {
    const { client, inserts, rpcCalls } = createSupabaseMock({
      profiles: [{ id: "profile-1", account_status: "active", deleted_at: null }],
      notificationInsertError: { message: "insert denied" },
    });
    await expect(deliverAdminNotification(client, {
      title: "Important notice",
      message: "Please read.",
      targetType: "all",
    })).rejects.toThrow("Notification delivery stopped after 0 of 1 users: insert denied");

    expect(rpcCalls).toHaveLength(1);
    expect(inserts.find((entry) => entry.table === "push_notifications").payload.reach).toBe(0);
  });
});
