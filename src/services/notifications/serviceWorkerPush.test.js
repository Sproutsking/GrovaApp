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
