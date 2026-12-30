import { supabase } from "../config/supabase";
import notificationService from "./notificationService";

jest.mock("../config/supabase", () => ({
  __esModule: true,
  supabase: {
    from: jest.fn(),
    removeChannel: jest.fn(),
  },
}));

jest.mock("../shared/mediaUrlService", () => ({
  __esModule: true,
  default: { resolveAvatarUrl: jest.fn() },
}));

describe("notificationService notification cache", () => {
  afterEach(() => {
    notificationService.destroy();
    jest.clearAllMocks();
  });

  it("uses the branded sender identity for treasury grant notifications", () => {
    const notification = notificationService._enrich({
      id: "grant-1",
      type: "payment_confirmed",
      message: "Xeevia Growth sent you 120 EP.",
      metadata: {
        sender_name: "Xeevia Growth",
        sender_logo_url: "/logo192.png",
      },
      created_at: "2026-12-27T12:00:00.000Z",
    });

    expect(notification.actor).toEqual({
      id: null,
      name: "Xeevia Growth",
      username: "user",
      avatar: "/logo192.png",
      verified: false,
    });
  });

  it("uses the selected Xeevia sender instead of the admin profile for broadcasts", () => {
    const notification = notificationService._enrich({
      id: "broadcast-1",
      type: "admin_broadcast",
      actor_user_id: "admin-1",
      message: "Platform update",
      metadata: {
        sender_name: "Xeevia Support",
        sender_logo_url: "/logo192.png",
      },
      actor: {
        id: "admin-1",
        full_name: "Admin User",
        avatar_id: "admin-avatar",
      },
      created_at: "2026-12-29T00:00:00.000Z",
    });

    expect(notification.actor).toEqual({
      id: null,
      name: "Xeevia Support",
      username: "user",
      avatar: "/logo192.png",
      verified: false,
    });
    expect(notification.actor_user_id).toBeNull();
  });

  it("removes repeated profile-view records from fetched notifications", async () => {
    const query = {
      select: jest.fn(),
      eq: jest.fn(),
      order: jest.fn(),
      limit: jest.fn(),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.order.mockReturnValue(query);
    query.limit.mockResolvedValue({
      data: [
        {
          id: "view-1",
          type: "profile_view",
          actor_user_id: "viewer-1",
          recipient_user_id: "owner-1",
          message: "Someone viewed your profile",
          created_at: "2026-12-12T12:04:00.000Z",
          actor: { id: "viewer-1", full_name: "Viewer" },
        },
        {
          id: "view-2",
          type: "profile_view",
          actor_user_id: "viewer-1",
          recipient_user_id: "owner-1",
          message: "Someone viewed your profile",
          created_at: "2026-12-12T12:00:00.000Z",
          actor: { id: "viewer-1", full_name: "Viewer" },
        },
        {
          id: "view-3",
          type: "profile_view",
          actor_user_id: "viewer-2",
          recipient_user_id: "owner-1",
          message: "Someone viewed your profile",
          created_at: "2026-12-12T12:00:00.000Z",
          actor: { id: "viewer-2", full_name: "Another viewer" },
        },
      ],
      error: null,
    });
    supabase.from.mockReturnValue(query);

    await expect(notificationService.getNotifications("owner-1", 50, true))
      .resolves.toEqual(expect.arrayContaining([
        expect.objectContaining({ id: "view-1" }),
        expect.objectContaining({ id: "view-3" }),
      ]));
    expect(notificationService._cache.map(({ id }) => id)).toEqual(["view-1", "view-3"]);
  });

  it("subtracts duplicate recent events from the notification badge count", async () => {
    notificationService._badgeClearedAt = "2026-12-11T00:00:00.000Z";
    const query = {
      select: jest.fn(),
      eq: jest.fn(),
      gt: jest.fn(),
      order: jest.fn(),
      limit: jest.fn(),
    };
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.gt.mockReturnValue(query);
    query.order.mockReturnValue(query);
    query.limit.mockResolvedValue({
      count: 3,
      error: null,
      data: [
        {
          type: "profile_view",
          actor_user_id: "viewer-1",
          recipient_user_id: "owner-1",
          created_at: "2026-12-12T12:04:00.000Z",
        },
        {
          type: "profile_view",
          actor_user_id: "viewer-1",
          recipient_user_id: "owner-1",
          created_at: "2026-12-12T12:00:00.000Z",
        },
        {
          type: "follow",
          actor_user_id: "viewer-2",
          recipient_user_id: "owner-1",
          created_at: "2026-12-12T12:00:00.000Z",
        },
      ],
    });
    supabase.from.mockReturnValue(query);

    await expect(notificationService.getHeaderBadgeCount("owner-1")).resolves.toBe(2);
  });
});
