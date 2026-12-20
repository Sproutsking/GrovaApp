import postService from "./postService";
import { supabase } from "../config/supabase";
import xrcService, { XRC_EVENTS } from "../xrc";

jest.mock("../config/supabase", () => ({
  __esModule: true,
  supabase: {
    auth: { getUser: jest.fn(), getSession: jest.fn() },
    rpc: jest.fn(),
    from: jest.fn(),
  },
}));

jest.mock("../shared/cacheService", () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), invalidate: jest.fn(), invalidatePattern: jest.fn() },
}));

jest.mock("../notifications/pushService", () => ({
  __esModule: true,
  default: { sendPushToUser: jest.fn() },
}));

jest.mock("../xrc", () => ({
  __esModule: true,
  default: { writeRecord: jest.fn(() => Promise.resolve()) },
  XRC_EVENTS: {
    postDeleted: jest.fn(() => ({})),
    postEdited: jest.fn((postId, userId, fields) => ({ event: "post_edited", postId, userId, fields })),
  },
  STREAM_TYPES: { XCRC: "xrc" },
}));

describe("postService.deletePost", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: "owner-1" } }, error: null });
  });

  it("calls the database's authenticated-owner delete function", async () => {
    supabase.rpc.mockResolvedValue({ data: true, error: null });

    await expect(postService.deletePost("post-1")).resolves.toMatchObject({ success: true, postId: "post-1" });
    expect(supabase.rpc).toHaveBeenCalledWith("delete_own_post", { p_post_id: "post-1" });
  });

  it("does not claim success when the database rejects the caller's ownership", async () => {
    supabase.rpc.mockResolvedValue({ data: false, error: null });

    await expect(postService.deletePost("post-1")).rejects.toThrow("You do not have permission to perform this action");
  });

  it("surfaces database errors rather than hiding a failed deletion", async () => {
    supabase.rpc.mockResolvedValue({ data: null, error: new Error("permission denied") });

    await expect(postService.deletePost("post-1")).rejects.toThrow("You do not have permission to perform this action");
  });
});

describe("postService.getPosts", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const query = {};
    ["select", "is", "order", "range", "eq", "neq", "or"].forEach((method) => {
      query[method] = jest.fn(() => query);
    });
    query.then = (resolve, reject) => Promise.resolve({ data: [], error: null }).then(resolve, reject);
    supabase.from.mockReturnValue(query);
    supabase.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    require("../shared/cacheService").default.get.mockReturnValue(null);
  });

  it("keeps culture posts out of the default home feed query", async () => {
    await postService.getPosts();

    expect(supabase.from).toHaveBeenCalledWith("posts");
    const query = supabase.from.mock.results[0].value;
    expect(query.or).toHaveBeenCalledWith("category.is.null,category.neq.Culture");
    expect(query.select.mock.calls[0][0]).toContain("category, audience, likes");
  });

  it("allows explicit culture-category queries to include culture posts", async () => {
    await postService.getPosts({ category: "Culture" });

    const query = supabase.from.mock.results[0].value;
    expect(query.eq).toHaveBeenCalledWith("category", "Culture");
    expect(query.or).not.toHaveBeenCalled();
  });

  it("does not reuse another viewer's cached feed posts", async () => {
    const cache = require("../shared/cacheService").default;
    cache.get.mockImplementation((key) =>
      key === "posts:all:all:without-culture:0:20" ? [{ id: "private-post" }] : null,
    );
    supabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: "viewer-2" } } },
      error: null,
    });

    await postService.getPosts();

    expect(cache.get).toHaveBeenCalledWith(
      "posts:viewer-2:all:all:without-culture:0:20",
    );
    expect(supabase.from).toHaveBeenCalledWith("posts");
  });

  it("does not reuse another viewer's cached single post", async () => {
    const cache = require("../shared/cacheService").default;
    cache.get.mockImplementation((key) =>
      key === "post:post-1" ? { id: "private-post" } : null,
    );
    supabase.auth.getSession.mockResolvedValue({
      data: { session: { user: { id: "viewer-2" } } },
      error: null,
    });
    const query = {};
    ["select", "eq", "is"].forEach((method) => {
      query[method] = jest.fn(() => query);
    });
    query.single = jest.fn().mockResolvedValue({ data: { id: "post-1" }, error: null });
    supabase.from.mockReturnValue(query);

    await postService.getPost("post-1");

    expect(cache.get).toHaveBeenCalledWith("post:viewer-2:post-1");
    expect(supabase.from).toHaveBeenCalledWith("posts");
  });
});

describe("postService.updatePost audience", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: "owner-1" } }, error: null });
    xrcService.writeRecord.mockResolvedValue({ success: true });
    XRC_EVENTS.postEdited.mockImplementation(
      (postId, userId, fields) => ({ event: "post_edited", postId, userId, fields }),
    );
  });

  it("persists valid audience changes and records the edited field in XRC", async () => {
    const query = {};
    ["select", "eq", "update"].forEach((method) => {
      query[method] = jest.fn(() => query);
    });
    query.single = jest.fn()
      .mockResolvedValueOnce({ data: { user_id: "owner-1" }, error: null })
      .mockResolvedValueOnce({ data: { id: "post-1", audience: "private" }, error: null });
    supabase.from.mockReturnValue(query);

    await expect(postService.updatePost("post-1", { audience: "private" }))
      .resolves.toMatchObject({ audience: "private" });

    expect(query.update).toHaveBeenCalledWith({
      audience: "private",
      updated_at: expect.any(String),
    });
    expect(XRC_EVENTS.postEdited).toHaveBeenCalledWith("post-1", "owner-1", ["audience"]);
    expect(xrcService.writeRecord).toHaveBeenCalledWith(
      "xrc",
      { event: "post_edited", postId: "post-1", userId: "owner-1", fields: ["audience"] },
      "owner-1",
    );
  });

  it("rejects unsupported audience values before attempting a database update", async () => {
    await expect(postService.updatePost("post-1", { audience: "close_friends" }))
      .rejects.toThrow("Choose a valid post audience.");

    expect(supabase.from).not.toHaveBeenCalled();
    expect(xrcService.writeRecord).not.toHaveBeenCalled();
  });
});
