// ============================================================================
// src/components/Shared/PushPermissionNudge.jsx — v1
// ============================================================================
// Handles Bug 7: if the user never granted push permission, the app is
// completely silent. This component listens for the "push:needs_permission"
// event dispatched by pushService.start() and shows a non-blocking banner
// that the user can accept or dismiss. It only shows once per session.
//
// Mount this inside MainApp, anywhere in the tree (it uses fixed positioning).
// Example in App.jsx:
//   import PushPermissionNudge from "./components/Shared/PushPermissionNudge";
//   // Inside MainApp return, after InAppNotificationToast:
//   <PushPermissionNudge userId={user?.id} />
// ============================================================================

import React, { useState, useEffect, useCallback, memo } from "react";
import { pushService } from "../../services/notifications/pushService";
import { isPromptDue, setPromptNever } from "../../services/notifications/appPromptManager";

const PUSH_ENABLE_TIMEOUT_MS = 75000;
const PUSH_RESULT_DURATION_MS = 4500;

export function getPushEnableErrorMessage(permission, firebaseError = "") {
  if (permission === "denied") {
    return "Notifications are blocked in your browser settings.";
  }
  if (/not configured|configuration is incomplete|projects do not match/i.test(firebaseError)) {
    return "Push notifications are not configured correctly on the server. Please contact support.";
  }
  if (/failed to load Firebase SDK|Loading Firebase SDK script timed out/i.test(firebaseError)) {
    return "Could not reach Firebase's push service. Check your connection or try another browser.";
  }
  if (/Could not save this device|Could not save the push subscription|authentication required|permission denied/i.test(firebaseError)) {
    return "Your browser was reached, but this device could not be linked to your account. Sign in again and retry.";
  }
  if (/service worker registration|active push service worker/i.test(firebaseError)) {
    return "This browser's notification service is not ready. Reload the app and try again.";
  }
  if (/registration failed - push service error/i.test(firebaseError)) {
    return "Your browser's push service rejected registration. Try Chrome, or in Brave enable “Use Google services for push messaging” in brave://settings/privacy, restart Brave, and try again.";
  }
  if (/timed out|timeout/i.test(firebaseError)) {
    return "Push setup timed out while preparing this browser. Check your connection, reload the page, and try again.";
  }
  return "Push notifications could not be enabled. Please try again or use Settings.";
}

const PushPermissionNudge = memo(({ userId }) => {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const resultTimerRef = React.useRef(null);

  const showSuccess = useCallback(() => {
    setErrorMessage("");
    setSuccessMessage("Notifications enabled on this device.");
    setVisible(true);
    clearTimeout(resultTimerRef.current);
    resultTimerRef.current = setTimeout(() => setVisible(false), PUSH_RESULT_DURATION_MS);
  }, []);

  useEffect(() => {
    if (!pushService.isSupported()) return;
    if (Notification.permission !== "default") return;
    if (!isPromptDue("push")) return;

    const showNudge = async () => {
      const provider = await pushService.getProvider(userId || window.__pushUserId);
      if (provider !== "none") setVisible(true);
    };

    const handler = () => {
      setTimeout(showNudge, 4000);
    };

    window.addEventListener("push:needs_permission", handler);

    // If the app already knows the user ID or the event fired before this
    // component mounted, still show the nudge on refresh.
    if (userId || window.__pushUserId) {
      setTimeout(showNudge, 4000);
    }

    const grantHandler = showSuccess;
    window.addEventListener("push:permission_granted", grantHandler);

    return () => {
      window.removeEventListener("push:needs_permission", handler);
      window.removeEventListener("push:permission_granted", grantHandler);
      clearTimeout(resultTimerRef.current);
    };
  }, [showSuccess, userId]);

  const effectiveUserId = userId || window.__pushUserId || null;

  const handleEnable = useCallback(async () => {
    if (requesting) return;
    if (!effectiveUserId) {
      setErrorMessage("Could not identify your account. Please refresh and try again.");
      return;
    }
    setRequesting(true);
    setErrorMessage("");
    setSuccessMessage("");
    clearTimeout(resultTimerRef.current);
    try {
      const permissionGranted = await pushService.requestPermission();
      if (!permissionGranted) {
        const { firebaseLastError, pushLastError } = pushService.getStatus();
        setErrorMessage(
          getPushEnableErrorMessage(
            pushService.getPermission(),
            pushLastError || firebaseLastError,
          ),
        );
        return;
      }

      const granted = await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          const error = new Error("Push registration timed out");
          error.name = "PushEnableTimeoutError";
          reject(error);
        }, PUSH_ENABLE_TIMEOUT_MS);
        pushService.enablePushNotifications(effectiveUserId).then(
          (result) => {
            clearTimeout(timeout);
            resolve(result);
          },
          (error) => {
            clearTimeout(timeout);
            reject(error);
          },
        );
      });
      if (granted) {
        showSuccess();
      } else {
        const { firebaseLastError, pushLastError } = pushService.getStatus();
        setErrorMessage(
          getPushEnableErrorMessage(
            pushService.getPermission(),
            pushLastError || firebaseLastError,
          ),
        );
      }
    } catch (error) {
      console.error("[PushPermissionNudge] Could not enable notifications:", error);
      const { firebaseLastError, pushLastError } = pushService.getStatus();
      setErrorMessage(error?.name === "PushEnableTimeoutError"
        ? "Enabling notifications took too long. Check your connection and try again."
        : getPushEnableErrorMessage(
          pushService.getPermission(),
          pushLastError || firebaseLastError,
        ));
    } finally {
      setRequesting(false);
    }
  }, [effectiveUserId, requesting, showSuccess]);

  const handleDismiss = useCallback(() => {
    setVisible(false);
    setDismissed(true);
  }, []);

  const handleNever = useCallback(() => {
    setPromptNever("push");
    handleDismiss();
  }, [handleDismiss]);

  if (!visible || dismissed) return null;

  return (
    <>
      <div
        style={{
          position: "fixed",
          bottom: "calc(env(safe-area-inset-bottom, 0px) + 72px)",
          left: "16px",
          right: "16px",
          maxWidth: "420px",
          margin: "0 auto",
          zIndex: 99989,
          background: "rgba(8, 8, 8, 0.98)",
          border: "1px solid rgba(132, 204, 22, 0.25)",
          borderRadius: "18px",
          padding: "14px 16px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          backdropFilter: "blur(20px)",
          WebkitBackdropFilter: "blur(20px)",
          boxShadow: "0 8px 32px rgba(0,0,0,0.7)",
          animation: "pushNudgeIn 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)",
        }}
      >
        <div
          style={{
            width: "38px",
            height: "38px",
            borderRadius: "50%",
            background: "rgba(132, 204, 22, 0.1)",
            border: "1px solid rgba(132, 204, 22, 0.3)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            fontSize: "calc((18px) + 1px)",
          }}
        >
          🔔
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: "calc((13px) + 1px)",
              fontWeight: "700",
              color: "#fff",
              marginBottom: "2px",
            }}
          >
            {successMessage ? "Notifications enabled" : "Stay in the loop"}
          </div>
          <div
            role={successMessage ? "status" : undefined}
            aria-live={successMessage ? "polite" : undefined}
            style={{ fontSize: "calc((11px) + 1px)", color: successMessage ? "#a3e635" : "#8a8a8a", lineHeight: 1.4 }}
          >
            {successMessage || "Enable notifications for messages, calls and activity"}
          </div>
          {errorMessage && (
            <div role="alert" style={{ fontSize: "11px", color: "#fca5a5", marginTop: "5px" }}>
              {errorMessage}
            </div>
          )}
        </div>

        <button
          onClick={successMessage ? handleDismiss : handleEnable}
          disabled={requesting}
          style={{
            padding: "8px 14px",
            borderRadius: "12px",
            border: "none",
            background:
              "linear-gradient(135deg, rgba(132, 204, 22, 0.9), rgba(101, 163, 13, 0.9))",
            color: "#061000",
            fontSize: "calc((12px) + 1px)",
            fontWeight: "800",
            cursor: requesting ? "not-allowed" : "pointer",
            flexShrink: 0,
            opacity: requesting ? 0.6 : 1,
            transition: "opacity 0.15s",
            fontFamily: "inherit",
          }}
        >
          {requesting ? "…" : successMessage ? "Done" : "Enable"}
        </button>

        <button
          onClick={handleDismiss}
          style={{
            width: "26px",
            height: "26px",
            borderRadius: "50%",
            background: "rgba(255, 255, 255, 0.05)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            color: "#444",
            fontSize: "calc((14px) + 1px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            flexShrink: 0,
            fontFamily: "inherit",
          }}
          aria-label="Dismiss"
        >
          ×
        </button>
        <button
          onClick={handleNever}
          style={{ background: "transparent", border: "none", color: "#687564", fontSize: "calc((10px) + 1px)", fontWeight: "700", cursor: "pointer", padding: "4px 0", flexShrink: 0, fontFamily: "inherit" }}
        >
          Never
        </button>
      </div>

      <style>{`
        @keyframes pushNudgeIn {
          from { opacity: 0; transform: translateY(20px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </>
  );
});

PushPermissionNudge.displayName = "PushPermissionNudge";
export default PushPermissionNudge;
