describe("service worker registration modes", () => {
  let originalServiceWorker;

  beforeEach(() => {
    jest.resetModules();
    originalServiceWorker = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");
    const registration = {
      update: jest.fn().mockResolvedValue(),
      waiting: null,
      installing: null,
      addEventListener: jest.fn(),
    };
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        addEventListener: jest.fn(),
        register: jest.fn().mockResolvedValue(registration),
      },
    });
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
    if (originalServiceWorker) {
      Object.defineProperty(navigator, "serviceWorker", originalServiceWorker);
    } else {
      delete navigator.serviceWorker;
    }
  });

  it("registers a push-only worker for development without caching app requests", async () => {
    jest.useFakeTimers();
    const { register } = await import("./serviceWorkerRegistration");

    register({ pushOnly: true });
    window.dispatchEvent(new Event("load"));
    await Promise.resolve();
    await Promise.resolve();

    expect(navigator.serviceWorker.register).toHaveBeenCalledWith(
      "/service-worker.js?push-only=1",
      expect.objectContaining({ scope: "/", updateViaCache: "none" }),
    );
  });
});
