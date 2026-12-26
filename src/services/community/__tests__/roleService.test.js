import roleService from "../roleService";
import { supabase } from "../../config/supabase";

jest.mock("../../config/supabase", () => ({
  supabase: { from: jest.fn(), rpc: jest.fn() },
}));

describe("RoleService.reorderRoles", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it("rejects role data without community IDs instead of reporting a false success", async () => {
    jest.spyOn(roleService, "hasPermission").mockResolvedValue(true);

    await expect(roleService.reorderRoles(
      [{ id: "member-role", name: "Member", position: 1 }],
      "community-1",
      "owner-1",
    )).rejects.toThrow("No roles for this community could be reordered.");

    expect(supabase.from).not.toHaveBeenCalled();
  });

  it("persists contiguous positions for roles belonging to the community", async () => {
    jest.spyOn(roleService, "hasPermission").mockResolvedValue(true);
    jest.spyOn(roleService, "getUserRole").mockResolvedValue(null);
    const updateQuery = {
      update: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
    };
    supabase.from.mockReturnValue(updateQuery);

    await expect(roleService.reorderRoles([
      { id: "default-role", community_id: "community-1", name: "Novice", position: 1, is_default: true },
      { id: "member-role", community_id: "community-1", name: "Member", position: 1 },
      { id: "owner-role", community_id: "community-1", name: "Owner", position: 4 },
      { id: "other-community-role", community_id: "community-2", name: "Other", position: 0 },
    ], "community-1", "owner-1")).resolves.toBe(true);

    expect(supabase.from).toHaveBeenCalledTimes(3);
    expect(updateQuery.update).toHaveBeenNthCalledWith(1, expect.objectContaining({ position: 0 }));
    expect(updateQuery.update).toHaveBeenNthCalledWith(2, expect.objectContaining({ position: 1 }));
    expect(updateQuery.update).toHaveBeenNthCalledWith(3, expect.objectContaining({ position: 2 }));
    expect(updateQuery.eq.mock.calls.filter(([column]) => column === "id"))
      .toEqual([["id", "owner-role"], ["id", "member-role"], ["id", "default-role"]]);
  });

  it("removes only the requested member role assignment", async () => {
    supabase.rpc.mockResolvedValue({
      data: { success: true, effective_role_id: "remaining-role" },
      error: null,
    });

    await expect(roleService.removeMemberRole("community-1", "user-1", "role-to-remove"))
      .resolves.toEqual({ success: true, effective_role_id: "remaining-role" });

    expect(supabase.rpc).toHaveBeenCalledWith("remove_community_member_role", {
      p_community_id: "community-1",
      p_user_id: "user-1",
      p_role_id: "role-to-remove",
    });
  });

  it("reports unsuccessful role removal responses", async () => {
    supabase.rpc.mockResolvedValue({
      data: { success: false, error: "The role assignment is protected." },
      error: null,
    });

    await expect(roleService.removeMemberRole("community-1", "user-1", "protected-role"))
      .rejects.toThrow("The role assignment is protected.");
  });

  it("resolves all channel permissions using one shared role and access lookup", async () => {
    jest.spyOn(roleService, "getUserRole").mockResolvedValue({
      id: "member-role",
      name: "Member",
      permissions: {
        viewChannels: true,
        sendMessages: true,
        addReactions: true,
        attachFiles: true,
        sendVoiceNotes: true,
        mentionEveryone: false,
        manageMessages: false,
      },
    });
    jest.spyOn(roleService, "getAccessRulesForCommunity").mockResolvedValue([]);

    const queryFor = (data) => {
      const query = {
        select: jest.fn(() => query),
        eq: jest.fn(() => query),
        in: jest.fn(() => query),
        then: (resolve, reject) => Promise.resolve({ data, error: null }).then(resolve, reject),
      };
      return query;
    };
    supabase.from.mockImplementation((table) => queryFor(
      table === "channel_permission_overrides"
        ? [{ permission: "sendMessages", state: "deny" }]
        : [
          { permission: "attachFiles", state: "deny" },
          { permission: "sendVoiceNotes", state: "deny" },
          { permission: "mentionEveryone", state: "allow" },
        ],
    ));

    await expect(roleService.getChannelPermissions(
      "community-1",
      "user-1",
      { id: "channel-1", category_id: "category-1", is_private: false },
      ["sendMessages", "addReactions", "attachFiles", "sendVoiceNotes", "mentionEveryone", "manageMessages"],
    )).resolves.toEqual({
      sendMessages: false,
      addReactions: true,
      attachFiles: false,
      sendVoiceNotes: false,
      mentionEveryone: true,
      manageMessages: false,
    });

    expect(supabase.from).toHaveBeenCalledTimes(2);
  });

  it("keeps category-granted legacy channels visible when category_id is missing", async () => {
    jest.spyOn(roleService, "getUserRole").mockResolvedValue({
      id: "member-role",
      name: "Member",
      permissions: { viewChannels: false },
    });
    jest.spyOn(roleService, "getAccessRulesForCommunity").mockResolvedValue([
      {
        community_id: "community-1",
        target_type: "category",
        target_id: "category-1",
        role_id: "member-role",
        can_view: true,
        can_send: true,
      },
    ]);

    const queryFor = (data) => {
      const query = {
        select: jest.fn(() => query),
        eq: jest.fn(() => query),
        order: jest.fn(() => query),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
        then: (resolve, reject) => Promise.resolve({ data, error: null }).then(resolve, reject),
      };
      return query;
    };
    supabase.from.mockImplementation((table) => queryFor(
      table === "community_channel_categories"
        ? [{ id: "category-1", name: "General" }]
        : [],
    ));
    supabase.rpc.mockResolvedValue({
      data: { configured: false, completions: [] },
      error: null,
    });

    await expect(roleService.getVisibleChannels(
      "community-1",
      "user-1",
      [{ id: "channel-1", name: "general", category: "General", category_id: null, is_private: true }],
    )).resolves.toEqual([
      { id: "channel-1", name: "general", category: "General", category_id: null, is_private: true },
    ]);
  });

  it("keeps the standalone rules panel channel visible to members without viewChannels", async () => {
    jest.spyOn(roleService, "getUserRole").mockResolvedValue({
      id: "novice-role",
      name: "Novice",
      permissions: { viewChannels: false },
    });
    jest.spyOn(roleService, "getAccessRulesForCommunity").mockResolvedValue([]);

    const queryFor = (data) => {
      const query = {
        select: jest.fn(() => query),
        eq: jest.fn(() => query),
        in: jest.fn(() => query),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
        then: (resolve, reject) => Promise.resolve({ data, error: null }).then(resolve, reject),
      };
      return query;
    };
    supabase.from.mockImplementation(() => queryFor([]));
    supabase.rpc.mockResolvedValue({
      data: {
        configured: false,
        config: {
          rulesPanelEnabled: true,
          rulesPanelChannelId: "rules-channel",
        },
        completions: [],
      },
      error: null,
    });

    const rulesChannel = { id: "rules-channel", name: "rules", is_private: true };
    await expect(roleService.getVisibleChannels("community-1", "user-1", [rulesChannel]))
      .resolves.toEqual([rulesChannel]);
  });

  it("uses configured Novice grants and denies unassigned, private, and explicitly denied channels", async () => {
    jest.spyOn(roleService, "getUserRole").mockResolvedValue({
      id: "novice-role",
      name: "Novice",
      is_default: true,
      permissions: { viewChannels: true, sendMessages: false },
    });
    jest.spyOn(roleService, "getAccessRulesForCommunity").mockResolvedValue([
      {
        target_type: "category",
        target_id: "category-1",
        role_id: "verified-role",
        can_view: true,
        can_send: true,
      },
      {
        target_type: "channel",
        target_id: "public-channel",
        role_id: "novice-role",
        can_view: true,
        can_send: false,
      },
      {
        target_type: "channel",
        target_id: "blocked-channel",
        role_id: "novice-role",
        can_view: false,
        can_send: false,
      },
    ]);

    const queryFor = (data) => {
      const query = {
        select: jest.fn(() => query),
        eq: jest.fn(() => query),
        in: jest.fn(() => query),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
        then: (resolve, reject) => Promise.resolve({ data, error: null }).then(resolve, reject),
      };
      return query;
    };
    supabase.from.mockImplementation((table) => queryFor(
      table === "community_channel_categories"
        ? [{ id: "category-1", name: "General" }]
        : [],
    ));
    supabase.rpc.mockResolvedValue({
      data: { configured: false, completions: [] },
      error: null,
    });

    const channels = [
      { id: "public-channel", category_id: "category-1", is_private: false },
      { id: "private-channel", category_id: "category-1", is_private: true },
      { id: "unassigned-channel", category_id: "category-1", is_private: false },
      { id: "blocked-channel", category_id: "category-1", is_private: false },
    ];

    await expect(roleService.getVisibleChannels("community-1", "user-1", channels))
      .resolves.toEqual([channels[0]]);
    await expect(roleService.getChannelPermissions(
      "community-1",
      "user-1",
      channels[0],
      ["viewChannel", "sendMessages"],
    )).resolves.toEqual({ viewChannel: true, sendMessages: false });
  });
});
