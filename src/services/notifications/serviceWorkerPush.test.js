import fs from "fs";
import path from "path";
import vm from "vm";

const serviceWorkerSource = fs.readFileSync(
  path.resolve(__dirname, "../../../public/service-worker.js"),
  "utf8",
);

function runDmPush(client) {
  const listeners = {};
  const showNotification = jest.fn().mockResolvedValue(undefined);
  const self = {
    location: new URL("https://app.xeevia.com/service-worker.js"),
    addEventListener: jest.fn((eventName, listener) => {
      listeners[eventName] = listener;
    }),
    registration: { showNotification },
    clients: { matchAll: jest.fn().mockResolvedValue([client]) },
  };
  const workerConsole = {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  };

  vm.runInNewContext(serviceWorkerSource, {
    self,
    URL,
    console: workerConsole,
    setTimeout,
    clearTimeout,
  });

  let pushWork;
  listeners.push({
    data: {
      json: () => ({
        title: "Xeevia",
        body: "A new message",
        data: { type: "dm", conversation_id: "conversation-1" },
      }),
    },
    waitUntil: (promise) => { pushWork = promise; },
  });

  return pushWork.then(() => showNotification);
}

async function runNotificationClick(client, notificationData, action = "") {
  const listeners = {};
  const self = {
    location: new URL("https://app.xeevia.com/service-worker.js"),
    registration: { scope: "https://app.xeevia.com/" },
    addEventListener: jest.fn((eventName, listener) => {
      listeners[eventName] = listener;
    }),
    clients: {
      matchAll: jest.fn().mockResolvedValue(client ? [client] : []),
      openWindow: jest.fn().mockResolvedValue(client),
    },
  };
  const workerConsole = {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
  };

  vm.runInNewContext(serviceWorkerSource, {
    self,
    URL,
    console: workerConsole,
    setTimeout,
    clearTimeout,
  });

  let clickWork;
  listeners.notificationclick({
    action,
    notification: {
      data: notificationData,
      close: jest.fn(),
    },
    waitUntil: (promise) => { clickWork = promise; },
  });
  await clickWork;
}

describe("service worker foreground push notifications", () => {
  it("shows a notification for a visible but unfocused app window", async () => {
    const showNotification = await runDmPush({
      visibilityState: "visible",
      focused: false,
      postMessage: jest.fn(),
    });

    expect(showNotification).toHaveBeenCalledWith(
      "Xeevia",
      expect.objectContaining({
        body: "A new message",
        vibrate: [120, 70, 120, 70, 280],
      }),
    );
  });

  it("does not show an OS notification while the app window is focused", async () => {
    const showNotification = await runDmPush({
      visibilityState: "visible",
      focused: true,
      postMessage: jest.fn(),
    });

    expect(showNotification).not.toHaveBeenCalled();
  });
});

describe("service worker notification navigation", () => {
  it("focuses the open app and sends an in-app route instead of reloading its tab", async () => {
    const client = {
      url: "https://app.xeevia.com/#home",
      focus: jest.fn().mockResolvedValue(),
      navigate: jest.fn(),
      postMessage: jest.fn(),
    };
    await runNotificationClick(client, {
      type: "dm",
      url: "/messages?openUser=sender-1",
    });

    expect(client.focus).toHaveBeenCalledTimes(1);
    expect(client.navigate).not.toHaveBeenCalled();
    expect(client.postMessage).toHaveBeenCalledWith({
      type: "NOTIFICATION_CLICKED",
      url: "/messages?openUser=sender-1",
      data: { type: "dm", url: "/messages?openUser=sender-1" },
    });
  });

  it("accepts a call in the awake app without navigating its existing window", async () => {
    const client = {
      url: "https://app.xeevia.com/#home",
      focus: jest.fn().mockResolvedValue(),
      navigate: jest.fn(),
      postMessage: jest.fn(),
    };
    await runNotificationClick(
      client,
      { type: "incoming_call", call_id: "call-7" },
      "accept",
    );

    expect(client.navigate).not.toHaveBeenCalled();
    expect(client.postMessage).toHaveBeenCalledWith({
      type: "CALL_ACCEPTED_FROM_NOTIFICATION",
      data: { call_id: "call-7" },
    });
  });
});
