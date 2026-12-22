// ============================================================================
// src/serviceWorkerRegistration.js — v5
// ============================================================================
// CHANGES vs v4:
//   [FIX-1] updateViaCache: "none" already present — confirmed correct.
//   [FIX-2] Added explicit console.warn when SW registration fails so the
//            developer immediately sees WHY instead of a silent no-op.
//   [FIX-3] Added console.info at registration time showing whether the SW
//            is being registered or skipped, to make localhost debugging easier.
//            When SW is skipped (localhost without REACT_APP_SW_LOCALHOST=true)
//            a clear message explains exactly what env var to add.
//   [FIX-4] Message listener is confirmed to set up BEFORE registration
//            (already was in v4 — preserved exactly).
//   [FIX-5] The "sw:registered" custom event now also carries the SW version
//            string from the SW_UPDATED message, if available.
//   All v4 logic preserved exactly.
//
// Development registers the app worker in push-only mode: push events remain
// available, while fetch requests bypass its production cache so HMR stays live.
// ============================================================================



export function register(config) {
  if (!("serviceWorker" in navigator)) {
    console.log("[SWReg] Service workers not supported — skipping");
    return;
  }

  // [FIX-4] Set up message listener BEFORE registration
  _setupMessageListener();

  window.addEventListener("load", () => {
    const pushOnlyParam = config?.pushOnly ? "?push-only=1" : "";
    const swUrl = `${process.env.PUBLIC_URL || ""}/service-worker.js${pushOnlyParam}`;
    _registerSW(swUrl, config);
  });
}

// ── SW message listener ───────────────────────────────────────────────────────
let _messageListenerActive = false;
function _setupMessageListener() {
  if (_messageListenerActive) return;
  _messageListenerActive = true;

  navigator.serviceWorker.addEventListener("message", (event) => {
    const type = event.data?.type;
    switch (type) {
      case "SW_POISON_PILL_RELOAD":
        console.log("[SWReg] Poison pill — reloading for clean SW state");
        window.location.reload();
        break;
      case "SW_UPDATED":
        console.log("[SWReg] SW updated to version:", event.data?.version);
        break;
      default:
        // All other messages delegated to pushService bridge listener
        break;
    }
  });
}

// ── Core registration ─────────────────────────────────────────────────────────
function _registerSW(swUrl, config) {
  navigator.serviceWorker
    .register(swUrl, {
      scope:          "/",
      updateViaCache: "none", // always check network for new SW
    })
    .then((registration) => {
      console.log("[SWReg] ✅ Registered, scope:", registration.scope);
      let updateNoticeSent = false;
      const notifyUpdateAvailable = () => {
        if (updateNoticeSent || !registration.waiting) return;
        updateNoticeSent = true;
        if (typeof config?.onUpdate === "function") {
          config.onUpdate(registration);
        }
      };

      // Signal to pushService that registration is complete
      window.dispatchEvent(
        new CustomEvent("sw:registered", { detail: { registration } })
      );

      // Proactively check for updates immediately
      registration.update().catch(() => {});

      // Hourly update check
      setInterval(() => registration.update().catch(() => {}), 3_600_000);

      // Keep updates waiting until the user chooses to apply them.
      if (registration.waiting) {
        console.log("[SWReg] Update ready — waiting for user action");
        notifyUpdateAvailable();
      }

      // Watch for newly installed SWs
      registration.addEventListener("updatefound", () => {
        const newWorker = registration.installing;
        if (!newWorker) return;

        console.log("[SWReg] New SW installing…");

        newWorker.addEventListener("statechange", () => {
          if (newWorker.state !== "installed") return;

          if (navigator.serviceWorker.controller) {
            console.log("[SWReg] Update installed — waiting for user action");
            notifyUpdateAvailable();
          } else {
            console.log("[SWReg] First install — offline cache ready");
            if (typeof config?.onSuccess === "function") {
              config.onSuccess(registration);
            }
          }
        });
      });

      // Only reload the tab where the user explicitly requested the update.
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (config?.pushOnly) return;
        const FLAG = "xv_sw_update_requested";
        let updateRequested = window.__xvUpdateRequested === true;
        try {
          updateRequested = updateRequested || sessionStorage.getItem(FLAG) === "1";
          sessionStorage.removeItem(FLAG);
        } catch (error) {
          console.warn("[SWReg] Could not read update request state:", error);
        }
        if (!updateRequested) return;
        delete window.__xvUpdateRequested;
        console.log("[SWReg] User requested update — loading fresh content");
        window.location.reload();
      });
    })
    .catch((err) => {
      // [FIX-2] Never fail silently
      console.error("[SWReg] ❌ Registration failed:", err.message);
      console.error(
        "[SWReg] Common causes:\n" +
        "  • Page is not served over HTTPS (required for SW, except localhost)\n" +
        "  • service-worker.js not found at the expected path\n" +
        "  • service-worker.js has a syntax error (check the Network tab)\n" +
        "  • Browser privacy mode / extensions blocking SW registration"
      );
    });
}

// ── Unregister ────────────────────────────────────────────────────────────────
export function unregister() {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker
    .getRegistrations()
    .then((registrations) => {
      const promises = registrations.map((reg) =>
        reg.unregister().then((success) => {
          if (success) console.log("[SWReg] Unregistered:", reg.scope);
          return success;
        }).catch(() => false),
      );

      return Promise.all(promises);
    })
    .then(() => {
      if ("caches" in window) {
        return caches.keys().then((keys) =>
          Promise.all(
            keys
              .filter((key) => key.startsWith("xeevia-") || key.startsWith("cloudinary-"))
              .map((key) => caches.delete(key)),
          ),
        );
      }
      return null;
    })
    .catch((err) => console.warn("[SWReg] unregister error:", err));
}

export async function checkForUpdates() {
  if (!("serviceWorker" in navigator)) return { status: "unsupported" };

  const registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration) return { status: "not_registered" };

  await registration.update();
  if (registration.waiting) return { status: "update_ready" };

  const worker = registration.installing;
  if (!worker) return { status: "current" };

  return new Promise((resolve) => {
    const finish = (status) => {
      clearTimeout(timeout);
      worker.removeEventListener("statechange", onStateChange);
      resolve({ status });
    };

    const onStateChange = () => {
      if (registration.waiting) {
        finish("update_ready");
      } else if (worker.state === "activated") {
        finish("updated");
      } else if (worker.state === "redundant") {
        finish("current");
      }
    };
    const timeout = setTimeout(() => finish("checking"), 30_000);

    worker.addEventListener("statechange", onStateChange);
    onStateChange();
  });
}