describe('pushService firebase config gating', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.resetModules();
    delete process.env.REACT_APP_FIREBASE_API_KEY;
    delete process.env.REACT_APP_FIREBASE_PROJECT_ID;
    delete process.env.REACT_APP_FIREBASE_SENDER_ID;
    delete process.env.REACT_APP_FIREBASE_APP_ID;
    delete process.env.REACT_APP_FIREBASE_MESSAGING_VAPID_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('does not treat missing Firebase env vars as configured', async () => {
    const { pushService } = await import('./pushService');

    expect(pushService.getStatus().firebaseConfigured).toBe(false);
  });

  it("delivers notification clicks received before the app subscribed", async () => {
    const originalServiceWorker = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");
    const listeners = {};
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        ready: new Promise(() => {}),
        addEventListener: jest.fn((eventName, listener) => {
          listeners[eventName] = listener;
        }),
        controller: null,
      },
    });

    try {
      jest.resetModules();
      const { pushService } = await import("./pushService");
      pushService.attachBridgeEarly();
      listeners.message({
        data: {
          type: "NOTIFICATION_CLICKED",
          url: "/messages?openUser=sender-1",
          data: { type: "dm" },
        },
      });

      const onClick = jest.fn();
      pushService.on("notification_clicked", onClick);

      expect(onClick).toHaveBeenCalledWith({
        url: "/messages?openUser=sender-1",
        data: { type: "dm" },
      });
    } finally {
      if (originalServiceWorker) {
        Object.defineProperty(navigator, "serviceWorker", originalServiceWorker);
      } else {
        delete navigator.serviceWorker;
      }
    }
  });
});
