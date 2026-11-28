import postService from "./postService";
import { supabase } from "../config/supabase";

jest.mock("../config/supabase", () => ({
  __esModule: true,
  supabase: {
    auth: { getUser: jest.fn() },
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
  XRC_EVENTS: { postDeleted: jest.fn(() => ({})) },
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
    require("../shared/cacheService").default.get.mockReturnValue(null);
  });

  it("keeps culture posts out of the default home feed query", async () => {
    await postService.getPosts();

    expect(supabase.from).toHaveBeenCalledWith("posts");
    expect(supabase.from.mock.results[0].value.or).toHaveBeenCalledWith("category.is.null,category.neq.Culture");
  });

  it("allows explicit culture-category queries to include culture posts", async () => {
    await postService.getPosts({ category: "Culture" });

    const query = supabase.from.mock.results[0].value;
    expect(query.eq).toHaveBeenCalledWith("category", "Culture");
    expect(query.or).not.toHaveBeenCalled();
  });
});
