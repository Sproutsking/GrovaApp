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

  it("notifies the app about a waiting update without activating it automatically", async () => {
    jest.useFakeTimers();
    const waitingWorker = { postMessage: jest.fn() };
    const registration = {
      scope: "/",
      update: jest.fn().mockResolvedValue(),
      waiting: waitingWorker,
      installing: null,
      addEventListener: jest.fn(),
    };
    navigator.serviceWorker.register.mockResolvedValue(registration);
    const onUpdate = jest.fn();
    const { register } = await import("./serviceWorkerRegistration");

    register({ onUpdate });
    window.dispatchEvent(new Event("load"));
    await Promise.resolve();
    await Promise.resolve();

    expect(onUpdate).toHaveBeenCalledWith(registration);
    expect(waitingWorker.postMessage).not.toHaveBeenCalled();
  });
});
