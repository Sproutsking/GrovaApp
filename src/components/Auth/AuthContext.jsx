// ============================================================================
// src/components/Auth/AuthContext.jsx — v15 IRON-CLAD + ACCOUNT ENFORCEMENT
// ============================================================================
//
// WHAT CHANGED FROM v14:
//   [NEW] Account enforcement layer added — banned/deleted users are
//         force-signed-out even if their Supabase JWT is still valid.
//         This is the fix for "deleted user can still use the app."
//
//         Implementation:
//           - enforceAccountStatus() calls get_session_profile() RPC
//             (SECURITY DEFINER function in admin-enforcement-SAFE.sql)
//           - Called once after every successful profile load
//           - Called every 5 minutes while app is open, plus on focus
//           - Called on window focus (catches bans while tab was backgrounded)
//           - On ACCOUNT_SUSPENDED → signs out, sets kickReason state
//           - On ACCOUNT_DELETED   → signs out, sets kickReason state
//           - kickReason is exposed in context so UI can show a message
//           - All enforcement calls are try/catch — network errors NEVER
//             cause a sign-out (fail open, not fail closed)
//           - Enforcement is SKIPPED if explicitSignOutRef is already true
//             (avoid double sign-out race)
//
//   Everything from v14 is UNCHANGED:
//   [1] SIGNED_OUT ignored unless explicitSignOutRef = true
//   [2] onAuthStateChange never clears user/profile spuriously
//   [3] TOKEN_REFRESHED does not touch profile state
//   [4] sessionGuardInterval every 90s
//   [5] Dual paid cache (sessionStorage + localStorage)
//   [6] lastGoodUser ref never wiped except on explicit sign-out
//   [7] Profile errors NEVER touch user state
//   [8] signOut() uses scope:"local"
//   [9] Spurious SIGNED_OUT → silent recovery
// ============================================================================

import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from "react";
import { supabase } from "../../services/config/supabase";
import { isAbortError } from "../../services/shared/abortHandler";
import sessionRefreshManager from "../../services/auth/sessionRefresh";
import { grantSignupEP } from "../../services/economy/epEconomyService";

const AuthContext = createContext(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

const PROFILE_TIMEOUT_MS = 15_000;
const PROFILE_RETRY_DELAYS = [2000, 5000, 10000, 20000];
const PROFILE_MAX_RETRIES = PROFILE_RETRY_DELAYS.length;
const SESSION_GUARD_MS = 90_000;
const ENFORCEMENT_INTERVAL_MS = 5 * 60_000;

// ── Dual paid cache ───────────────────────────────────────────────────────────
const PAID_SS_KEY = "xv_paid";
const PAID_LS_KEY = "xv_paid_ls";

export const ADMIN_ROLE_MAP = {
  ceo_owner: { label: "CEO / Owner", level: 100, color: "#a3e635" },
  super_admin: { label: "Super Admin", level: 90, color: "#f59e0b" },
  a_admin: { label: "Admin A", level: 80, color: "#60a5fa" },
  b_admin: { label: "Admin B", level: 70, color: "#818cf8" },
  admin: { label: "Admin", level: 60, color: "#94a3b8" },
  support: { label: "Support", level: 10, color: "#6ee7b7" },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function isNetworkError(err) {
  if (!err) return false;
  const msg = String(err?.message || err).toLowerCase();
  return (
    msg.includes("timeout") ||
    msg.includes("timed out") ||
    msg.includes("aborted") ||
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("err_connection") ||
    msg.includes("load failed") ||
    msg.includes("network request failed")
  );
}

function cleanOAuthErrorParams() {
  try {
    const url = new URL(window.location.href);
    const hasError =
      url.searchParams.has("error") || url.searchParams.has("error_code");
    if (!hasError) return null;
    const message = (url.searchParams.get("error_description")
      || url.searchParams.get("error_code")
      || url.searchParams.get("error")
      || "OAuth sign-in was not completed.").replace(/\+/g, " ");
    ["error", "error_code", "error_description", "state"].forEach((k) => {
      url.searchParams.delete(k);
    });
    window.history.replaceState({}, "", url.toString());
    return message;
  } catch {}
  return null;
}

function cleanPKCEParams() {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has("code")) {
      url.searchParams.delete("code");
      url.searchParams.delete("state");
      window.history.replaceState({}, "", url.toString());
    }
  } catch {}
}

function readPaidCache() {
  try {
    if (sessionStorage.getItem(PAID_SS_KEY) === "1") return true;
    if (localStorage.getItem(PAID_LS_KEY) === "1") return true;
    return false;
  } catch {
    return false;
  }
}

function writePaidCache(val) {
  try {
    if (val) {
      sessionStorage.setItem(PAID_SS_KEY, "1");
      localStorage.setItem(PAID_LS_KEY, "1");
    } else {
      sessionStorage.removeItem(PAID_SS_KEY);
      localStorage.removeItem(PAID_LS_KEY);
    }
  } catch {}
}

// ── Profile cache (dual storage) ───────────────────────────────────────────
const PROFILE_LS_KEY = "xv_profile";

function readProfileCache() {
  try {
    const raw = localStorage.getItem(PROFILE_LS_KEY) || sessionStorage.getItem(PROFILE_LS_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeProfileCache(profile) {
  try {
    if (!profile) {
      localStorage.removeItem(PROFILE_LS_KEY);
      sessionStorage.removeItem(PROFILE_LS_KEY);
      return;
    }
    const str = JSON.stringify(profile);
    try { sessionStorage.setItem(PROFILE_LS_KEY, str); } catch {}
    try { localStorage.setItem(PROFILE_LS_KEY, str); } catch {}
  } catch {}
}

function clearProfileCache() {
  try {
    localStorage.removeItem(PROFILE_LS_KEY);
  } catch {}
  try {
    sessionStorage.removeItem(PROFILE_LS_KEY);
  } catch {}
}

async function bootstrapOAuthProfile(userId, authUser) {
  if (!userId || !authUser) return null;

  const metadata = authUser.user_metadata || {};
  const email = authUser.email || `${userId}@users.xeevia.local`;
  const fallbackName = authUser.email
    ? authUser.email.split("@")[0]
    : "Xeevia Member";
  const fullName = String(
    metadata.full_name || metadata.name || fallbackName || "Xeevia User",
  ).trim().slice(0, 120) || "Xeevia User";
  const rawUsername = String(
    metadata.username || metadata.user_name || metadata.preferred_username
      || (authUser.email ? authUser.email.split("@")[0] : `member_${userId.replace(/-/g, "").slice(0, 8)}`)
      || "user",
  );
  let username = rawUsername.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 24);
  if (username.length < 3) username = `user_${userId.replace(/-/g, "").slice(0, 8)}`;

  const avatarUrl = metadata.avatar_url || metadata.picture || metadata.profile_image_url || null;
  const avatarMetadata = avatarUrl
    ? {
        url: avatarUrl,
        publicUrl: avatarUrl,
        provider: authUser.app_metadata?.provider || metadata.provider || "oauth",
        source: "oauth",
      }
    : {};
  const profile = {
    id: userId,
    email,
    full_name: fullName,
    username,
    avatar_metadata: avatarMetadata,
  };

  const { data: rpcProfile, error: rpcError } = await supabase.rpc(
    "bootstrap_oauth_profile",
    {
      p_user_id: userId,
      p_email: email,
      p_full_name: fullName,
      p_username: username,
      p_avatar_metadata: avatarMetadata,
    },
  );
  if (!rpcError && rpcProfile) return rpcProfile;

  let { data, error } = await supabase
    .from("profiles")
    .upsert(profile, { onConflict: "id" })
    .select("*")
    .maybeSingle();

  if (error?.code === "23505") {
    profile.username = `${username.slice(0, 20)}_${userId.replace(/-/g, "").slice(0, 8)}`.slice(0, 30);
    ({ data, error } = await supabase
      .from("profiles")
      .upsert(profile, { onConflict: "id" })
      .select("*")
      .maybeSingle());
  }

  if (error) throw error;
  return data;
}

// ── Provider ──────────────────────────────────────────────────────────────────
export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminData, setAdminData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState(null);
  const [authError, setAuthError] = useState(null);
  // [NEW] Populated when admin bans/deletes this user while they're logged in
  const [kickReason, setKickReason] = useState(null); // { reason, message } | null

  const isMounted = useRef(true);
  const explicitSignOutRef = useRef(false);
  const lastGoodProfile = useRef(null);
  const lastGoodUser = useRef(null);
  const lastFetchedUserId = useRef(null);
  const paidCacheRef = useRef(readPaidCache());
  const initDoneRef = useRef(false);
  const profileRetryTimer = useRef(null);
  const profileRetryCount = useRef(0);
  const fetchInFlight = useRef(false);
  const sessionGuardInterval = useRef(null);
  // [NEW] Refs for enforcement
  const enforcementInterval = useRef(null);
  const enforcementBusy = useRef(false); // Prevent concurrent checks

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      clearTimeout(profileRetryTimer.current);
      clearInterval(sessionGuardInterval.current);
      // [NEW] Clean up enforcement interval on unmount
      clearInterval(enforcementInterval.current);
      window.removeEventListener("focus", handleWindowFocus.current);
    };
  }, []);

  useEffect(() => {
    const callbackError = cleanOAuthErrorParams();
    if (callbackError) setAuthError(callbackError);
  }, []);

  // ── Set paid ──────────────────────────────────────────────────────────────
  const setPaid = useCallback((val) => {
    paidCacheRef.current = val;
    writePaidCache(val);
  }, []);

  // ── [NEW] Account enforcement ─────────────────────────────────────────────
  // Calls get_session_profile() RPC. If the account is suspended or deleted,
  // forces sign-out immediately. Fails open on any network/RPC error.
  //
  // IMPORTANT: This NEVER fires for admin users. Admins are exempt from
  // enforcement checks to prevent accidental self-lockout.
  const enforceAccountStatus = useCallback(
    async (userId) => {
      if (!userId) return;
      if (!isMounted.current) return;
      if (explicitSignOutRef.current) return; // Already signing out
      if (enforcementBusy.current) return; // Previous check still running
      if (isAdmin) return; // Admins are exempt

      enforcementBusy.current = true;
      try {
        const { data, error } = await supabase.rpc("get_session_profile", {
          p_user_id: userId,
        });

        // RPC error (function not deployed yet, or network issue) → fail open
        if (error) {
          if (process.env.NODE_ENV === "development") {
            console.warn(
              "[AuthContext] enforcement RPC error (non-fatal):",
              error.message,
            );
          }
          return;
        }

        if (!data) return; // No data → fail open

        // Account is fine — data is the full profile object, no action needed
        if (!data.error) return;

        // ── Account suspended ─────────────────────────────────────────────────
        if (data.error === "ACCOUNT_SUSPENDED") {
          if (!isMounted.current || explicitSignOutRef.current) return;
          console.warn("[AuthContext] Account suspended — forcing sign-out");

          const reason = {
            reason: "suspended",
            message:
              data.reason ||
              "Your account has been suspended. Please contact support.",
          };

          // Set flag before signOut so SIGNED_OUT handler knows this is intentional
          explicitSignOutRef.current = true;
          clearTimeout(profileRetryTimer.current);
          clearInterval(sessionGuardInterval.current);
          clearInterval(enforcementInterval.current);
          sessionRefreshManager.cleanup();

          // Clear all state
          setUser(null);
          setProfile(null);
          setIsAdmin(false);
          setAdminData(null);
          setPaid(false);
          setKickReason(reason); // ← UI can read this to show a message
          lastGoodProfile.current = null;
          lastGoodUser.current = null;
          lastFetchedUserId.current = null;

          await supabase.auth.signOut({ scope: "local" }).catch(() => {});
          return;
        }

        // ── Account deleted/deactivated ───────────────────────────────────────
        if (
          data.error === "ACCOUNT_DELETED" ||
          data.error === "PROFILE_NOT_FOUND"
        ) {
          if (!isMounted.current || explicitSignOutRef.current) return;
          console.warn("[AuthContext] Account deleted — forcing sign-out");

          const reason = {
            reason: "deleted",
            message: "This account has been removed.",
          };

          explicitSignOutRef.current = true;
          clearTimeout(profileRetryTimer.current);
          clearInterval(sessionGuardInterval.current);
          clearInterval(enforcementInterval.current);
          sessionRefreshManager.cleanup();

          setUser(null);
          setProfile(null);
          setIsAdmin(false);
          setAdminData(null);
          setPaid(false);
          setKickReason(reason); // ← UI can read this to show a message
          lastGoodProfile.current = null;
          lastGoodUser.current = null;
          lastFetchedUserId.current = null;

          await supabase.auth.signOut({ scope: "local" }).catch(() => {});
          return;
        }
      } catch (err) {
        // Any unexpected error → fail open, never sign out
        if (process.env.NODE_ENV === "development") {
          console.warn(
            "[AuthContext] enforcement unexpected error (non-fatal):",
            err?.message,
          );
        }
      } finally {
        enforcementBusy.current = false;
      }
    },
    [isAdmin, setPaid],
  );

  // [NEW] Stable ref for the window focus handler so we can remove it on cleanup
  const handleWindowFocus = useRef(() => {});

  // ── [NEW] Start enforcement loop ──────────────────────────────────────────
  // Called once after a successful profile load. Sets up:
  //   - setInterval every 5 minutes
  //   - window focus listener
  const startEnforcement = useCallback(
    (userId) => {
      // Don't enforce for admin users
      if (isAdmin) return;

      clearInterval(enforcementInterval.current);
      window.removeEventListener("focus", handleWindowFocus.current);

      // Create stable focus handler for this userId
      handleWindowFocus.current = () => {
        if (isMounted.current && !explicitSignOutRef.current) {
          enforceAccountStatus(userId);
        }
      };

      // Check periodically while open; focus checks cover returning users.
      enforcementInterval.current = setInterval(() => {
        if (isMounted.current && !explicitSignOutRef.current) {
          enforceAccountStatus(userId);
        }
      }, ENFORCEMENT_INTERVAL_MS);

      // Focus check — catches bans while tab was backgrounded
      window.addEventListener("focus", handleWindowFocus.current);
    },
    [isAdmin, enforceAccountStatus],
  );

  // ── Admin role loader ─────────────────────────────────────────────────────
  const fetchAdminRole = useCallback(async (userId) => {
    if (!userId) return null;

    const buildAdminInfo = (role, permissions = []) => {
      if (!role) return null;
      const roleInfo = ADMIN_ROLE_MAP[role] ?? {
        label: role,
        level: 50,
        color: "#94a3b8",
      };
      return {
        id: userId,
        role,
        roleLabel: roleInfo.label,
        roleLevel: roleInfo.level,
        roleColor: roleInfo.color,
        permissions,
        isCEO: role === "ceo_owner",
        isSuperAdmin: role === "super_admin" || role === "ceo_owner",
      };
    };

    // This SECURITY DEFINER RPC bypasses client-side admin_team RLS while
    // still resolving only the role belonging to auth.uid().
    const { data: rpcRole, error: rpcError } = await supabase.rpc("current_admin_role");
    if (!rpcError && rpcRole) return buildAdminInfo(rpcRole);

    const { data, error } = await supabase
      .from("admin_team")
      .select("role, permissions, status")
      .eq("user_id", userId)
      .eq("status", "active")
      .maybeSingle();
    if (error) {
      if (process.env.NODE_ENV === "development") {
        console.warn("[AuthContext] Admin membership lookup failed:", rpcError?.message || error.message);
      }
      return null;
    }

    return buildAdminInfo(data?.role, data?.permissions || []);
  }, []);

  // Resolve admin membership as soon as the auth session is known. Admin access
  // must not wait for the profile query, which can be slower or independently fail.
  useEffect(() => {
    let active = true;
    const userId = user?.id;

    if (!userId) {
      setIsAdmin(false);
      setAdminData(null);
      return undefined;
    }

    setIsAdmin(false);
    setAdminData(null);
    fetchAdminRole(userId).then((adminInfo) => {
      if (!active) return;
      setIsAdmin(Boolean(adminInfo));
      setAdminData(adminInfo);
    });

    return () => {
      active = false;
    };
  }, [user?.id, fetchAdminRole]);

  // ── Profile loader ────────────────────────────────────────────────────────
  const loadProfile = useCallback(
    async (userId, { force = false, retryIndex = 0 } = {}) => {
      if (!userId || !isMounted.current) return;
      if (retryIndex === 0) setProfileLoadError(null);
      if (
        !force &&
        lastFetchedUserId.current === userId &&
        lastGoodProfile.current &&
        adminData && adminData.id === userId
      ) {
        // Keep the auth state fresh even when the profile object is cached.
        // We must still re-check live admin membership so the sidebar can switch
        // instantly without waiting for stale profile flags to settle.
        const adminInfo = await fetchAdminRole(userId);
        if (adminInfo) {
          setIsAdmin(true);
          setAdminData(adminInfo);
        } else {
          setIsAdmin(false);
          setAdminData(null);
        }
        return;
      }
      if (fetchInFlight.current && !force) return;

      fetchInFlight.current = true;
      if (retryIndex === 0) setProfileLoading(true);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), PROFILE_TIMEOUT_MS);

      try {
        let query = supabase
          .from("profiles")
          .select("*")
          .eq("id", userId)
          .maybeSingle();
        if (typeof query.abortSignal === "function") {
          query = query.abortSignal(controller.signal);
        }

        const { data, error } = await query;
        clearTimeout(timer);
        if (!isMounted.current) return;
        if (error) throw error;

        profileRetryCount.current = 0;
        clearTimeout(profileRetryTimer.current);
        lastFetchedUserId.current = userId;
        fetchInFlight.current = false;

        if (data) {
          lastGoodProfile.current = data;
          setProfile(data);
          writeProfileCache(data);

          grantSignupEP(userId).catch((error) => {
            if (process.env.NODE_ENV === "development") {
              console.warn("[AuthContext] Welcome EP allocation deferred:", error?.message);
            }
          });

          if (isPaidProfileData(data)) setPaid(true);

          // Canonical source of truth: live admin membership in `admin_team`.
          // Any profile-level admin flag is treated as stale legacy data and ignored.
          const adminInfo = await fetchAdminRole(userId);

          if (adminInfo) {
            if (isMounted.current) {
              setIsAdmin(true);
              setAdminData(adminInfo);
            }
          } else {
            if (isMounted.current) {
              setIsAdmin(false);
              setAdminData(null);
            }
          }

          // [NEW] Start enforcement after successful profile load
          // Non-admin users get their account status monitored from this point.
          // This is the earliest safe point — we now know if they're admin or not.
          if (!adminInfo && !explicitSignOutRef.current) {
            // Run one immediate check, then start the interval
            enforceAccountStatus(userId);
            startEnforcement(userId);
          }
        } else if (retryIndex === 0) {
          const { data: authData, error: authError } = await supabase.auth.getUser();
          if (authError) throw authError;
          const bootstrappedProfile = await bootstrapOAuthProfile(userId, authData?.user);
          if (bootstrappedProfile) {
            lastGoodProfile.current = bootstrappedProfile;
            setProfile(bootstrappedProfile);
            writeProfileCache(bootstrappedProfile);
            lastFetchedUserId.current = userId;
          } else {
            throw new Error("The profile record could not be created.");
          }
        } else if (lastGoodProfile.current) {
          setProfile(lastGoodProfile.current);
        } else {
          throw new Error("The profile record could not be found.");
        }
      } catch (err) {
        clearTimeout(timer);
        fetchInFlight.current = false;
        if (!isMounted.current) return;

        if (!isAbortError(err)) {
          console.warn(
            `[AuthContext] Profile fetch error (retry ${retryIndex}):`,
            err?.message,
          );
        }

        if (lastGoodProfile.current) {
          setProfile(lastGoodProfile.current);
          lastFetchedUserId.current = userId;
        }

        if (retryIndex >= PROFILE_MAX_RETRIES) {
          if (!lastGoodProfile.current) {
            setProfileLoadError(err?.message || "The profile service could not be reached.");
          }
          return;
        }

        const delay =
          PROFILE_RETRY_DELAYS[
            Math.min(retryIndex, PROFILE_RETRY_DELAYS.length - 1)
          ];
        profileRetryTimer.current = setTimeout(() => {
          if (isMounted.current && userId) {
            loadProfile(userId, { force: true, retryIndex: retryIndex + 1 });
          }
        }, delay);
      } finally {
        clearTimeout(timer);
        fetchInFlight.current = false;
        if (isMounted.current) setProfileLoading(false);
      }
    },
    [fetchAdminRole, setPaid, enforceAccountStatus, startEnforcement, adminData],
  );

  // ── Session guard ─────────────────────────────────────────────────────────
  const startSessionGuard = useCallback((userId) => {
    clearInterval(sessionGuardInterval.current);
    sessionGuardInterval.current = setInterval(async () => {
      if (!isMounted.current || !userId || explicitSignOutRef.current) return;
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user) {
          if (isMounted.current) {
            lastGoodUser.current = session.user;
            setUser(session.user);
          }
        } else {
          console.warn(
            "[AuthContext] Session guard: session missing, recovering...",
          );
          sessionRefreshManager.getValidSession().then((recovered) => {
            if (!isMounted.current || explicitSignOutRef.current) return;
            if (recovered?.user) {
              lastGoodUser.current = recovered.user;
              setUser(recovered.user);
            } else if (lastGoodUser.current) {
              setUser(lastGoodUser.current);
            }
            if (lastGoodProfile.current) setProfile(lastGoodProfile.current);
          });
        }
      } catch {
        /* Non-fatal */
      }
    }, SESSION_GUARD_MS);
  }, []);

  // ── Auth state machine ─────────────────────────────────────────────────────
  useEffect(() => {
    let resolved = false;
    const resolve = () => {
      if (!resolved) {
        resolved = true;
        if (isMounted.current) setLoading(false);
      }
    };

    const isIdentityCallback = window.location.pathname === "/auth/link-callback";
    const hasPKCECode = !isIdentityCallback && new URLSearchParams(window.location.search).has("code");
    const pkceCode = hasPKCECode ? new URLSearchParams(window.location.search).get("code") : null;

    // ── PKCE retry logic: OAuth callback can take 600-1500ms ─────────────────
    const waitForPKCESession = async () => {
      let exchangeError = null;
      if (pkceCode) {
        try {
          const { data, error } = await supabase.auth.exchangeCodeForSession(pkceCode);
          if (!error && data?.session?.user) return data.session;
          if (error) exchangeError = error;
        } catch (error) {
          exchangeError = error;
        }
        if (process.env.NODE_ENV === "development" && exchangeError) {
          console.warn("[AuthContext] PKCE exchange deferred to session polling:", exchangeError.message);
        }
      }

      const maxRetries = 10;
      const delays = [200, 300, 400, 500, 600, 700, 800, 900, 1000, 1500];

      for (let i = 0; i < maxRetries; i++) {
        if (!isMounted.current) return null;

        await new Promise((r) => setTimeout(r, delays[i] || 1500));

        const { data: { session }, error } = await supabase.auth.getSession();

        if (error) {
          if (process.env.NODE_ENV === "development") {
            console.warn(
              `[AuthContext] PKCE getSession error (retry ${i + 1}):`,
              error.message
            );
          }
          continue;
        }

        if (session?.user) {
          if (process.env.NODE_ENV === "development") {
            console.log(
              `[AuthContext] PKCE session found after retry ${i + 1} (delay: ${delays[i]}ms)`
            );
          }
          return session;
        }

        if (process.env.NODE_ENV === "development" && i === 0) {
          console.log("[AuthContext] PKCE code detected, waiting for session...");
        }
      }

      console.warn(
        "[AuthContext] PKCE session not found after 10 retries — OAuth may have failed"
      );
      setAuthError(exchangeError?.message || "OAuth sign-in could not be completed. Please try again.");
      return null;
    };

    const init = async () => {
      try {
        if (hasPKCECode) {
          const session = await waitForPKCESession();
          if (session?.user && isMounted.current) {
            cleanPKCEParams();
            lastGoodUser.current = session.user;
            setUser(session.user);
            loadProfile(session.user.id);
            startSessionGuard(session.user.id);
            if (!initDoneRef.current) {
              initDoneRef.current = true;
              sessionRefreshManager.initialize().catch(() => {});
            }
            resolve();
            return;
          }
          // PKCE code existed but session couldn't be recovered — fall through to regular flow
        }

        const {
          data: { session },
          error,
        } = await supabase.auth.getSession();
        if (!isMounted.current) {
          resolve();
          return;
        }

        if (error) {
          console.warn(
            "[AuthContext] Startup getSession error:",
            error.message,
          );
          const recovered = await sessionRefreshManager.getValidSession();
          if (recovered?.user && isMounted.current) {
            lastGoodUser.current = recovered.user;
            setUser(recovered.user);
            loadProfile(recovered.user.id);
            startSessionGuard(recovered.user.id);
            if (!initDoneRef.current) {
              initDoneRef.current = true;
              sessionRefreshManager.initialize().catch(() => {});
            }
          }
          resolve();
          return;
        }

        if (session?.user) {
          lastGoodUser.current = session.user;
          setUser(session.user);

          const cachedProfile = readProfileCache();
          if (cachedProfile && cachedProfile.id === session.user.id) {
            lastGoodProfile.current = cachedProfile;
            setProfile(cachedProfile);
          }

          loadProfile(session.user.id);
          startSessionGuard(session.user.id);
          if (!initDoneRef.current) {
            initDoneRef.current = true;
            sessionRefreshManager.initialize().catch(() => {});
          }
        }
        resolve();
      } catch (err) {
        console.warn("[AuthContext] Init exception:", err?.message);
        if (lastGoodUser.current && isMounted.current) {
          setUser(lastGoodUser.current);
          if (lastGoodProfile.current) setProfile(lastGoodProfile.current);
        }
        resolve();
      }
    };

    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted.current) return;

      // ── SIGNED_OUT ──────────────────────────────────────────────────────────
      if (event === "SIGNED_OUT") {
        if (!explicitSignOutRef.current) {
          console.warn(
            "[AuthContext] Ignoring spurious SIGNED_OUT — recovering silently",
          );
          setTimeout(() => {
            if (!isMounted.current || explicitSignOutRef.current) return;
            if (lastGoodUser.current) setUser(lastGoodUser.current);
            if (lastGoodProfile.current) setProfile(lastGoodProfile.current);
            sessionRefreshManager.getValidSession().then((recovered) => {
              if (!isMounted.current || explicitSignOutRef.current) return;
              if (recovered?.user) {
                lastGoodUser.current = recovered.user;
                setUser(recovered.user);
                if (
                  recovered.user.id !== lastFetchedUserId.current ||
                  !lastGoodProfile.current
                ) {
                  loadProfile(recovered.user.id, { force: true });
                } else if (lastGoodProfile.current) {
                  setProfile(lastGoodProfile.current);
                }
              }
            });
          }, 100);
          resolve();
          return;
        }

        // Legitimate explicit sign-out — clear everything
        explicitSignOutRef.current = false;
        clearTimeout(profileRetryTimer.current);
        clearInterval(sessionGuardInterval.current);
        // [NEW] Also clear enforcement on explicit sign-out
        clearInterval(enforcementInterval.current);
        window.removeEventListener("focus", handleWindowFocus.current);
        setUser(null);
        setProfile(null);
        setProfileLoadError(null);
        setIsAdmin(false);
        setAdminData(null);
        setPaid(false);
        lastFetchedUserId.current = null;
        lastGoodProfile.current = null;
        lastGoodUser.current = null;
        profileRetryCount.current = 0;
        initDoneRef.current = false;
        resolve();
        return;
      }

      // ── TOKEN_REFRESHED ─────────────────────────────────────────────────────
      if (event === "TOKEN_REFRESHED") {
        if (session?.user) {
          lastGoodUser.current = session.user;
          setUser(session.user);
        }
        resolve();
        return;
      }

      // ── SIGNED_IN / USER_UPDATED ────────────────────────────────────────────
      if (session?.user) {
        lastGoodUser.current = session.user;
        setUser(session.user);
        if (
          session.user.id !== lastFetchedUserId.current ||
          !lastGoodProfile.current
        ) {
          profileRetryCount.current = 0;
          loadProfile(session.user.id);
        }
        if (!initDoneRef.current) {
          initDoneRef.current = true;
          sessionRefreshManager.initialize().catch(() => {});
          startSessionGuard(session.user.id);
        }
        resolve();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [loadProfile, setPaid, startSessionGuard]);

  // ── Explicit sign-out ─────────────────────────────────────────────────────
  const signOut = useCallback(async () => {
    explicitSignOutRef.current = true;
    clearTimeout(profileRetryTimer.current);
    clearInterval(sessionGuardInterval.current);
    // [NEW] Clean up enforcement on sign-out
    clearInterval(enforcementInterval.current);
    window.removeEventListener("focus", handleWindowFocus.current);
    sessionRefreshManager.cleanup();
    initDoneRef.current = false;

    if (isMounted.current) {
      setUser(null);
      setProfile(null);
      setProfileLoadError(null);
      setIsAdmin(false);
      setAdminData(null);
      setPaid(false);
      setKickReason(null); // [NEW] Clear any kick reason on manual sign-out
      lastGoodProfile.current = null;
      lastGoodUser.current = null;
      lastFetchedUserId.current = null;
    }
    clearProfileCache();

    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch (err) {
      console.warn("[AuthContext] signOut error:", err?.message);
    }
  }, [setPaid]);

  // ── signOutAllDevices ─────────────────────────────────────────────────────
  const signOutAllDevices = useCallback(async () => {
    explicitSignOutRef.current = true;
    clearTimeout(profileRetryTimer.current);
    clearInterval(sessionGuardInterval.current);
    // [NEW] Clean up enforcement
    clearInterval(enforcementInterval.current);
    window.removeEventListener("focus", handleWindowFocus.current);
    sessionRefreshManager.cleanup();
    initDoneRef.current = false;

    if (isMounted.current) {
      setUser(null);
      setProfile(null);
      setIsAdmin(false);
      setAdminData(null);
      setPaid(false);
      setKickReason(null); // [NEW]
      lastGoodProfile.current = null;
      lastGoodUser.current = null;
      lastFetchedUserId.current = null;
    }
    clearProfileCache();

    try {
      await supabase.auth.signOut({ scope: "global" });
    } catch (err) {
      console.warn("[AuthContext] signOutAllDevices error:", err?.message);
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {}
    }
  }, [setPaid]);

  // ── Force refresh profile ─────────────────────────────────────────────────
  const refreshProfile = useCallback(async () => {
    const userId = lastGoodUser.current?.id || profile?.id;
    if (!userId) return;
    clearTimeout(profileRetryTimer.current);
    profileRetryCount.current = 0;
    lastFetchedUserId.current = null;
    setProfileLoadError(null);
    await loadProfile(userId, { force: true });
  }, [profile?.id, loadProfile]);

  const getIsPaidCached = useCallback(() => {
    const stored = readPaidCache();
    if (stored && !paidCacheRef.current) paidCacheRef.current = true;
    return paidCacheRef.current;
  }, []);
  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        adminData,
        loading,
        profileLoading,
        profileLoadError,
        authError,
        clearAuthError,
        signOut,
        signOutAllDevices,
        refreshProfile,
        getIsPaidCached,
        kickReason, // [NEW] { reason: "suspended"|"deleted", message: string } | null
        clearKickReason: () => setKickReason(null), // [NEW] Call this after showing the message
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function isPaidProfileData(profile) {
  if (!profile) return false;
  return (
    profile.account_activated === true ||
    profile.payment_status === "paid" ||
    profile.payment_status === "vip" ||
    profile.payment_status === "free" ||
    profile.subscription_tier === "standard" ||
    profile.subscription_tier === "pro" ||
    profile.subscription_tier === "vip" ||
    profile.subscription_tier === "whitelist"
  );
}
