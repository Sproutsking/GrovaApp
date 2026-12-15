import uploadService from "./uploadService";

describe("message attachment uploads", () => {
  const originalFetch = global.fetch;
  const originalCloudName = uploadService.cloudName;
  let logUpload;

  beforeEach(() => {
    uploadService.cloudName = "test-cloud";
    jest.spyOn(uploadService, "checkAuth").mockResolvedValue({ id: "user-1" });
    jest.spyOn(uploadService, "checkRateLimit").mockImplementation(() => {});
    logUpload = jest.spyOn(uploadService, "logUpload").mockResolvedValue();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        secure_url: "https://res.cloudinary.com/example/video/upload/voice.webm",
        public_id: "messages/user-1/voice",
        bytes: 1200,
      }),
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    global.fetch = originalFetch;
    uploadService.cloudName = originalCloudName;
  });

  it("sends audio bytes to Cloudinary and skips the per-upload Supabase log row", async () => {
    const audio = new File([new Uint8Array(1200)], "voice.webm", { type: "audio/webm" });

    const result = await uploadService.uploadMessageAttachment(audio, "grova/messages", {
      duration: 12,
      waveform: [20, 40, 60],
      voiceNote: true,
    });

    expect(global.fetch).toHaveBeenCalledWith(
      "https://api.cloudinary.com/v1_1/test-cloud/video/upload",
      expect.objectContaining({ method: "POST" }),
    );
    expect(logUpload).not.toHaveBeenCalled();
    expect(result).toEqual(expect.objectContaining({
      type: "audio",
      bytes: 1200,
      duration: 12,
      waveform: [20, 40, 60],
      voiceNote: true,
      url: "https://res.cloudinary.com/example/video/upload/voice.webm",
    }));
  });
});
