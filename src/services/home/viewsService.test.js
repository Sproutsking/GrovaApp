import { supabase } from "../config/supabase";
import viewsService from "./viewsService";

jest.mock("../config/supabase", () => ({
  supabase: {
    rpc: jest.fn(),
  },
}));

async function advanceTimersByTime(milliseconds) {
  jest.advanceTimersByTime(milliseconds);
  for (let index = 0; index < 10; index += 1) await Promise.resolve();
}

describe("viewsService", () => {
  let observerCallback;
  let visibilityDescriptor;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    visibilityDescriptor = Object.getOwnPropertyDescriptor(document, "visibilityState");
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    global.IntersectionObserver = jest.fn((callback) => {
      observerCallback = callback;
      return { observe: jest.fn(), disconnect: jest.fn() };
    });
    supabase.rpc.mockResolvedValue({ data: true, error: null });
  });

  afterEach(() => {
    viewsService.resetSession();
    jest.useRealTimers();
    if (visibilityDescriptor) {
      Object.defineProperty(document, "visibilityState", visibilityDescriptor);
    } else {
      delete document.visibilityState;
    }
  });

  it("counts only after the content has stayed visible for its full dwell threshold", async () => {
    const onCounted = jest.fn();
    viewsService.startTracking("post", "post-1", "viewer-1", "author-1", {
      element: document.createElement("article"),
      onCounted,
    });
    observerCallback([{ isIntersecting: true, intersectionRatio: 0.5 }]);

    await advanceTimersByTime(4999);
    expect(supabase.rpc).not.toHaveBeenCalled();
    await advanceTimersByTime(1);
    expect(supabase.rpc).not.toHaveBeenCalled();
    observerCallback([{ isIntersecting: false, intersectionRatio: 0 }]);
    for (let index = 0; index < 10; index += 1) await Promise.resolve();

    expect(supabase.rpc).toHaveBeenCalledWith("record_qualified_content_view", {
      p_content_type: "post",
      p_content_id: "post-1",
      p_dwell_seconds: 5,
    });
    expect(onCounted).toHaveBeenCalledTimes(1);
  });

  it("pauses dwell while the item leaves the viewport", async () => {
    viewsService.startTracking("reel", "reel-1", "viewer-2", "author-2", {
      element: document.createElement("article"),
    });
    observerCallback([{ isIntersecting: true, intersectionRatio: 0.5 }]);
    await advanceTimersByTime(3000);
    observerCallback([{ isIntersecting: false, intersectionRatio: 0 }]);
    await advanceTimersByTime(5000);
    expect(supabase.rpc).not.toHaveBeenCalled();

    observerCallback([{ isIntersecting: true, intersectionRatio: 0.5 }]);
    await advanceTimersByTime(1999);
    expect(supabase.rpc).not.toHaveBeenCalled();
    await advanceTimersByTime(1);
    expect(supabase.rpc).not.toHaveBeenCalled();
    observerCallback([{ isIntersecting: false, intersectionRatio: 0 }]);
    for (let index = 0; index < 10; index += 1) await Promise.resolve();
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
  });
});
