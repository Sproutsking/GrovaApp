jest.mock("../config/supabase", () => ({
  supabase: { functions: { invoke: jest.fn() } },
}));

describe("firebaseService runtime configuration", () => {
  let originalServiceWorker;
  let originalNotification;
  let originalFirebase;
  let originalPushManager;
  let originalIsSecureContext;

  beforeEach(() => {
    jest.resetModules();
    originalServiceWorker = Object.getOwnPropertyDescriptor(navigator, "serviceWorker");
    originalNotification = Object.getOwnPropertyDescriptor(window, "Notification");
    originalFirebase = window.firebase;
    originalPushManager = Object.getOwnPropertyDescriptor(window, "PushManager");
    originalIsSecureContext = Object.getOwnPropertyDescriptor(window, "isSecureContext");

    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { ready: Promise.resolve({}) },
    });
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: { permission: "default" },
    });
    Object.defineProperty(window, "PushManager", {
      configurable: true,
      value: function PushManager() {},
    });
    Object.defineProperty(window, "isSecureContext", {
      configurable: true,
      value: true,
    });
    window.firebase = {
      apps: [],
      initializeApp: jest.fn((options) => {
        const app = { name: "[DEFAULT]", options };
        window.firebase.apps.push(app);
        return app;
      }),
      messaging: jest.fn(() => ({})),
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalServiceWorker) {
      Object.defineProperty(navigator, "serviceWorker", originalServiceWorker);
    } else {
      delete navigator.serviceWorker;
    }

    if (originalNotification) {
      Object.defineProperty(window, "Notification", originalNotification);
    } else {
      delete window.Notification;
    }
    if (originalPushManager) {
      Object.defineProperty(window, "PushManager", originalPushManager);
    } else {
      delete window.PushManager;
    }
    if (originalIsSecureContext) {
      Object.defineProperty(window, "isSecureContext", originalIsSecureContext);
    } else {
      delete window.isSecureContext;
    }

    if (originalFirebase === undefined) delete window.firebase;
    else window.firebase = originalFirebase;
    delete window.__firebaseDebug;
  });

  it("loads only public Firebase settings from the authenticated Edge Function", async () => {
    const { supabase } = require("../config/supabase");
    supabase.functions.invoke.mockResolvedValue({
      data: {
        firebase: {
          apiKey: "public-api-key",
          projectId: "xeevia-project",
          messagingSenderId: "123456",
          appId: "app-id",
        },
        vapidKey: "public-vapid-key",
      },
      error: null,
    });

    const { initializeFirebase, isFirebaseConfigured } = await import("./firebaseService");
    await expect(initializeFirebase("user-1")).resolves.toBe(true);

    expect(supabase.functions.invoke).toHaveBeenCalledWith("get-push-config", {
      body: {},
    });
    expect(window.firebase.initializeApp).toHaveBeenCalledWith({
      apiKey: "public-api-key",
      projectId: "xeevia-project",
      messagingSenderId: "123456",
      appId: "app-id",
    });
    expect(isFirebaseConfigured()).toBe(true);
  });

  it("refuses to initialize when runtime configuration is incomplete", async () => {
    const { supabase } = require("../config/supabase");
    supabase.functions.invoke.mockResolvedValue({
      data: { firebase: { projectId: "xeevia-project" } },
      error: null,
    });
    jest.spyOn(console, "error").mockImplementation(() => {});

    const { initializeFirebase } = await import("./firebaseService");
    await expect(initializeFirebase("user-1")).resolves.toBe(false);
    expect(window.firebase.initializeApp).not.toHaveBeenCalled();
  });

  it("refuses to reuse a Firebase app with a different API key", async () => {
    const { supabase } = require("../config/supabase");
    supabase.functions.invoke.mockResolvedValue({
      data: {
        firebase: {
          apiKey: "current-api-key",
          projectId: "xeevia-project",
          messagingSenderId: "123456",
          appId: "app-id",
        },
        vapidKey: "public-vapid-key",
      },
      error: null,
    });
    window.firebase.apps.push({
      name: "[DEFAULT]",
      options: {
        apiKey: "stale-api-key",
        projectId: "xeevia-project",
        messagingSenderId: "123456",
        appId: "app-id",
      },
    });
    jest.spyOn(console, "error").mockImplementation(() => {});

    const { getFirebaseLastError, initializeFirebase } = await import("./firebaseService");
    await expect(initializeFirebase("user-1")).resolves.toBe(false);

    expect(getFirebaseLastError()).toMatch(/apiKey/);
    expect(window.firebase.messaging).not.toHaveBeenCalled();
  });

  it("refreshes Firebase Installation auth once after FCM rejects it", async () => {
    const { supabase } = require("../config/supabase");
    supabase.functions.invoke.mockResolvedValue({
      data: {
        firebase: {
          apiKey: "public-api-key",
          projectId: "xeevia-project",
          messagingSenderId: "123456",
          appId: "app-id",
        },
        vapidKey: "public-vapid-key",
      },
      error: null,
    });

    const installationGetToken = jest.fn().mockResolvedValue("refreshed-auth-token");
    window.firebase.installations = jest.fn(() => ({
      getToken: installationGetToken,
    }));
    const fcmGetToken = jest
      .fn()
      .mockRejectedValueOnce(
        Object.assign(
          new Error("Request is missing required authentication credential"),
          { code: "messaging/token-subscribe-failed" },
        ),
      )
      .mockResolvedValueOnce("fcm-registration-token");
    window.firebase.messaging.mockReturnValue({ getToken: fcmGetToken });

    const { getFcmToken, initializeFirebase } = await import("./firebaseService");
    await expect(initializeFirebase("user-1")).resolves.toBe(true);
    await expect(getFcmToken("user-1")).resolves.toBe("fcm-registration-token");

    expect(installationGetToken).toHaveBeenCalledWith(true);
    expect(fcmGetToken).toHaveBeenCalledTimes(2);
  });

  it("requests browser permission before starting asynchronous Firebase setup", async () => {
    const { supabase } = require("../config/supabase");
    supabase.functions.invoke.mockResolvedValue({
      data: {
        firebase: {
          apiKey: "public-api-key",
          projectId: "xeevia-project",
          messagingSenderId: "123456",
          appId: "app-id",
        },
        vapidKey: "public-vapid-key",
      },
      error: null,
    });

    let grantPermission;
    window.Notification.requestPermission = jest.fn(
      () => new Promise((resolve) => {
        grantPermission = resolve;
      }),
    );

    const { requestPermission } = await import("./firebaseService");
    const permissionRequest = requestPermission("user-1");

    expect(window.Notification.requestPermission).toHaveBeenCalledTimes(1);
    expect(supabase.functions.invoke).not.toHaveBeenCalled();

    grantPermission("granted");
    await expect(permissionRequest).resolves.toBe(true);
    expect(supabase.functions.invoke).toHaveBeenCalledWith("get-push-config", {
      body: {},
    });
  });

  it("fails FCM token generation instead of hanging when Firebase never returns a token", async () => {
    const { supabase } = require("../config/supabase");
    supabase.functions.invoke.mockResolvedValue({
      data: {
        firebase: {
          apiKey: "public-api-key",
          projectId: "xeevia-project",
          messagingSenderId: "123456",
          appId: "app-id",
        },
        vapidKey: "public-vapid-key",
      },
      error: null,
    });
    window.firebase.messaging.mockReturnValue({
      getToken: jest.fn(() => new Promise(() => {})),
    });

    const { getFcmToken, getFirebaseLastError, initializeFirebase } = await import("./firebaseService");
    await expect(initializeFirebase("user-1")).resolves.toBe(true);

    jest.useFakeTimers();
    const tokenRequest = getFcmToken("user-1");
    try {
      for (let i = 0; i < 10; i += 1) await Promise.resolve();
      jest.advanceTimersByTime(15000);
      for (let i = 0; i < 10; i += 1) await Promise.resolve();

      await expect(tokenRequest).resolves.toBeNull();
      expect(getFirebaseLastError()).toMatch(/FCM token generation timed out/);
    } finally {
      jest.useRealTimers();
    }
  });
});
