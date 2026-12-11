import { getPushEnableErrorMessage } from "./PushPermissionNudge";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import PushPermissionNudge from "./PushPermissionNudge";
import { pushService } from "../../services/notifications/pushService";
import { isPromptDue } from "../../services/notifications/appPromptManager";
import { ToastProvider } from "../../contexts/ToastContext";

jest.mock("../../services/notifications/pushService", () => ({
  pushService: {
    enablePushNotifications: jest.fn(),
    getPermission: jest.fn(),
    getProvider: jest.fn(),
    getStatus: jest.fn(),
    isSupported: jest.fn(),
    requestPermission: jest.fn(),
  },
}));

jest.mock("../../services/notifications/appPromptManager", () => ({
  isPromptDue: jest.fn(() => true),
  setPromptNever: jest.fn(),
}));

describe("push permission failure messages", () => {
  it("explains the browser push-service registration failure", () => {
    expect(
      getPushEnableErrorMessage(
        "granted",
        "FCM token generation failed: Registration failed - push service error",
      ),
    ).toContain("Use Google services for push messaging");
  });

  it("keeps the permission-denied guidance", () => {
    expect(getPushEnableErrorMessage("denied")).toBe(
      "Notifications are blocked in your browser settings.",
    );
  });

  it("uses a generic message for unrelated registration errors", () => {
    expect(getPushEnableErrorMessage("granted", "Firebase config unavailable")).toBe(
      "Push notifications could not be enabled. Please try again or use Settings.",
    );
  });

  it("explains how to recover from a push setup timeout", () => {
    expect(getPushEnableErrorMessage("granted", "FCM token generation timed out")).toBe(
      "Push setup timed out while preparing this browser. Check your connection, reload the page, and try again.",
    );
  });

  it("identifies missing server-side Firebase configuration", () => {
    expect(
      getPushEnableErrorMessage("granted", "Firebase public configuration is incomplete"),
    ).toContain("not configured correctly on the server");
  });

  it("identifies when the browser token could not be saved to the account", () => {
    expect(
      getPushEnableErrorMessage(
        "granted",
        "Could not save this device's push subscription: database unavailable",
      ),
    ).toContain("could not be linked to your account");
  });
});

describe("PushPermissionNudge enable flow", () => {
  let originalNotification;

  beforeEach(() => {
    jest.useFakeTimers();
    isPromptDue.mockReturnValue(true);
    originalNotification = Object.getOwnPropertyDescriptor(global, "Notification");
    Object.defineProperty(global, "Notification", {
      configurable: true,
      value: { permission: "default" },
    });
    pushService.isSupported.mockReturnValue(true);
    pushService.getProvider.mockResolvedValue("fcm");
    pushService.getPermission.mockReturnValue("granted");
    pushService.getStatus.mockReturnValue({ firebaseLastError: "" });
    pushService.requestPermission.mockResolvedValue(true);
  });

  afterEach(() => {
    jest.useRealTimers();
    if (originalNotification) {
      Object.defineProperty(global, "Notification", originalNotification);
    } else {
      delete global.Notification;
    }
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  async function showPrompt() {
    render(
      <ToastProvider>
        <PushPermissionNudge userId="user-1" />
      </ToastProvider>,
    );
    await act(async () => {
      window.dispatchEvent(new Event("push:needs_permission"));
      jest.advanceTimersByTime(4000);
      await Promise.resolve();
      await Promise.resolve();
    });
    return screen.getByRole("button", { name: "Enable" });
  }

  it("shows a success confirmation after enabling notifications", async () => {
    pushService.enablePushNotifications.mockResolvedValue(true);
    const enableButton = await showPrompt();

    await act(async () => {
      fireEvent.click(enableButton);
      await Promise.resolve();
    });

    expect(screen.getByText("Notifications enabled")).toBeInTheDocument();
    expect(screen.getByText("Push notifications are ready on this device.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enable" })).not.toBeInTheDocument();
  });

  it("shows a clear failure instead of leaving the prompt loading", async () => {
    pushService.enablePushNotifications.mockResolvedValue(false);
    const enableButton = await showPrompt();

    await act(async () => {
      fireEvent.click(enableButton);
      await Promise.resolve();
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Push notifications could not be enabled",
    );
    expect(screen.getByText("Notifications couldn't be enabled")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enable" })).toBeInTheDocument();
  });

  it("shows setup progress after browser permission is granted", async () => {
    let finishRegistration;
    pushService.enablePushNotifications.mockReturnValue(new Promise((resolve) => {
      finishRegistration = resolve;
    }));
    const enableButton = await showPrompt();

    await act(async () => {
      fireEvent.click(enableButton);
      await Promise.resolve();
    });

    expect(screen.getByText("Setting up notifications")).toBeInTheDocument();
    expect(screen.getByText("Permission received. Linking this device…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Setting up…" })).toBeDisabled();

    await act(async () => {
      finishRegistration(true);
      await Promise.resolve();
    });
    expect(screen.getByText("Notifications enabled")).toBeInTheDocument();
  });

  it("shows a timeout failure if device registration never finishes", async () => {
    pushService.enablePushNotifications.mockReturnValue(new Promise(() => {}));
    const enableButton = await showPrompt();
    jest.spyOn(console, "error").mockImplementation(() => {});

    await act(async () => {
      fireEvent.click(enableButton);
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      jest.advanceTimersByTime(75000);
      await Promise.resolve();
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enabling notifications took too long",
    );
  });
});
