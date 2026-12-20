import createService from "./createService";
import { supabase } from "../config/supabase";
import xrcService from "../xrc";

jest.mock("../config/supabase", () => ({
  __esModule: true,
  supabase: { from: jest.fn() },
}));

jest.mock("../upload/uploadService", () => ({
  __esModule: true,
  default: { uploadImage: jest.fn(), uploadVideo: jest.fn() },
}));

jest.mock("../shared/cacheService", () => ({
  __esModule: true,
  default: { invalidate: jest.fn() },
}));

jest.mock("../xrc", () => ({
  __esModule: true,
  default: { writeRecord: jest.fn(() => Promise.resolve()) },
  XRC_EVENTS: {
    postCreated: jest.fn(() => ({})),
    reelCreated: jest.fn(() => ({})),
  },
  STREAM_TYPES: { XCRC: "xrc" },
}));

function createQuery(singleResult) {
  const query = {
    insert: jest.fn(() => query),
    select: jest.fn(() => query),
    eq: jest.fn(() => query),
    single: jest.fn(() => Promise.resolve(singleResult)),
  };
  return query;
}

describe("createService.createPost audience", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    xrcService.writeRecord = jest.fn().mockResolvedValue(null);
  });

  it("persists a private audience for regular posts", async () => {
    const insertQuery = createQuery({ data: { id: "post-1" }, error: null });
    const profileQuery = createQuery({
      data: { id: "post-1", user_id: "owner-1", content: "Private note" },
      error: null,
    });
    supabase.from
      .mockReturnValueOnce(insertQuery)
      .mockReturnValueOnce(profileQuery);

    await createService.createPost(
      { content: "Private note", audience: "private" },
      "owner-1",
    );

    expect(insertQuery.insert).toHaveBeenCalledWith(
      expect.objectContaining({ audience: "private", user_id: "owner-1" }),
    );
    expect(profileQuery.select).toHaveBeenCalledWith(
      expect.stringContaining("profiles!posts_user_id_fkey"),
    );
  });
});

describe("createService.createReel soundtrack", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    xrcService.writeRecord = jest.fn().mockResolvedValue(null);
  });

  it("persists selected audio and mix settings in reel metadata", async () => {
    const insertQuery = createQuery({ data: { id: "reel-1" }, error: null });
    const profileQuery = createQuery({
      data: { id: "reel-1", user_id: "owner-1", music: "Track One" },
      error: null,
    });
    supabase.from
      .mockReturnValueOnce(insertQuery)
      .mockReturnValueOnce(profileQuery);
    const soundtrack = {
      url: "https://cdn.example/track.mp3",
      startSec: 8,
      songVol: 0.7,
      videoVol: 0.25,
    };

    await createService.createReel({
      video: "https://cdn.example/reel.mp4",
      music: "Track One",
      soundtrack,
    }, "owner-1");

    expect(insertQuery.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        music: "Track One",
        video_metadata: expect.objectContaining({ soundtrack }),
      }),
    );
  });
});
