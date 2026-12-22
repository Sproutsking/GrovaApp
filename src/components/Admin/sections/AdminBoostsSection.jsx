import React, { useEffect, useState } from "react";
import { Crown, Search, Sparkles } from "lucide-react";
import { supabase } from "../../../services/config/supabase";
import { C } from "../AdminUI.jsx";
import { notifyAdminActionFailed, notifySavedSuccessfully } from "../../../contexts/ToastContext";

const TIERS = ["silver", "gold", "diamond"];

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px",
  color: C.text,
  background: C.bg,
  border: `1px solid ${C.border2}`,
  borderRadius: 8,
  font: "inherit",
};

function userLabel(user) {
  return user.full_name || user.username || user.email || "Unnamed user";
}

export default function AdminBoostsSection({ adminData }) {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [tier, setTier] = useState("silver");
  const [days, setDays] = useState("30");
  const [reason, setReason] = useState("");
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const durationDays = Number(days);
    if (
      adminData?.role !== "ceo_owner" ||
      !selectedUser ||
      !Number.isInteger(durationDays) ||
      durationDays < 1 ||
      durationDays > 3650
    ) {
      setQuote(null);
      setQuoting(false);
      setQuoteError("");
      return undefined;
    }

    let cancelled = false;
    setQuote(null);
    setQuoteError("");
    setResult(null);
    const timer = setTimeout(async () => {
      setQuoting(true);
      try {
        const { data, error } = await supabase.rpc("admin_grant_profile_boost", {
          p_user_id: selectedUser.id,
          p_tier: tier,
          p_days: durationDays,
          p_reason: null,
          p_confirm: false,
        });
        if (error) throw error;
        if (!data?.success || !data.quote) throw new Error(data?.error || "Could not calculate boost price.");
        if (!cancelled) setQuote(data);
      } catch (error) {
        if (!cancelled) setQuoteError(error.message || "Could not calculate boost price.");
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [adminData?.role, selectedUser, tier, days]);

  useEffect(() => {
    const term = query.trim().replace(/[,%()]/g, " ").replace(/\s+/g, " ").trim();
    if (selectedUser || term.length < 2) {
      setUsers([]);
      setSearchError("");
      setSearching(false);
      return undefined;
    }

    let cancelled = false;
    setUsers([]);
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError("");
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("id, full_name, username, email")
          .is("deleted_at", null)
          .eq("account_status", "active")
          .or(`full_name.ilike.%${term}%,username.ilike.%${term}%,email.ilike.%${term}%`)
          .order("full_name", { ascending: true })
          .limit(10);
        if (error) throw error;
        if (!cancelled) setUsers(data || []);
      } catch (error) {
        if (!cancelled) {
          setUsers([]);
          setSearchError(error.message || "Could not search users.");
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, selectedUser]);

  const submitGrant = async (event) => {
    event.preventDefault();
    setResult(null);
    if (adminData?.role !== "ceo_owner") {
      setResult({ error: "Only the CEO can grant premium boosts." });
      return;
    }
    if (!selectedUser) {
      setResult({ error: "Select a user first." });
      return;
    }

    const durationDays = Number(days);
    const trimmedReason = reason.trim();
    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650) {
      setResult({ error: "Duration must be between 1 and 3650 days." });
      return;
    }
    if (trimmedReason.length < 4) {
      setResult({ error: "Enter a grant reason of at least 4 characters." });
      return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.rpc("admin_grant_profile_boost", {
        p_user_id: selectedUser.id,
        p_tier: tier,
        p_days: durationDays,
        p_reason: trimmedReason,
        p_confirm: true,
        p_expected_ep_cost: quote.ep_cost,
      });
      if (error) throw error;
      if (!data?.success || data.quote) throw new Error(data?.error || "The boost grant was not completed.");
      setQuote(data);
      setResult({
        success: true,
        expiresAt: data.expires_at,
        tier: data.tier,
        epCost: data.ep_cost,
        usdCost: data.price_usd,
      });
      notifySavedSuccessfully("The profile boost was granted successfully.");
      setReason("");
    } catch (error) {
      notifyAdminActionFailed(error, "Could not grant profile boost");
      setResult({ error: error.message || "Could not grant this boost." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: 850, display: "grid", gap: 18 }}>
      <header>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Crown size={22} color={C.warn} />
          <h1 style={{ margin: 0, color: C.text, fontSize: 21 }}>Premium Boosts</h1>
        </div>
        <p style={{ margin: "8px 0 0", color: C.muted, fontSize: 13, lineHeight: 1.5 }}>
          Gift Silver, Gold, or Diamond access to any active user for a custom number of days.
          Each grant is recorded with the CEO account and reason.
        </p>
      </header>

      <form onSubmit={submitGrant} style={{ display: "grid", gap: 16, padding: 18, background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 14 }}>
        <div>
          <label htmlFor="boost-user-search" style={{ display: "block", marginBottom: 7, color: C.text2, fontSize: 12, fontWeight: 700 }}>
            Find a user
          </label>
          {selectedUser ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 12px", border: `1px solid ${C.accent}55`, borderRadius: 8, background: `${C.accent}08` }}>
              <span style={{ color: C.text }}>
                {userLabel(selectedUser)}
                {selectedUser.email && <span style={{ marginLeft: 8, color: C.muted, fontSize: 12 }}>{selectedUser.email}</span>}
              </span>
              <button type="button" onClick={() => { setSelectedUser(null); setQuery(""); setResult(null); }} style={{ border: 0, background: "transparent", color: C.accent, cursor: "pointer", fontWeight: 700 }}>
                Change
              </button>
            </div>
          ) : (
            <>
              <div style={{ position: "relative" }}>
                <Search size={15} color={C.muted} style={{ position: "absolute", left: 11, top: 12 }} />
                <input
                  id="boost-user-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search name, username, or email"
                  autoComplete="off"
                  style={{ ...inputStyle, paddingLeft: 34 }}
                />
              </div>
              {searching && <div role="status" style={{ color: C.muted, fontSize: 12, marginTop: 7 }}>Searching users…</div>}
              {searchError && <div role="alert" style={{ color: C.danger, fontSize: 12, marginTop: 7 }}>{searchError}</div>}
              {users.length > 0 && (
                <div style={{ display: "grid", gap: 4, marginTop: 7 }}>
                  {users.map((user) => (
                    <button
                      type="button"
                      key={user.id}
                      onClick={() => { setSelectedUser(user); setResult(null); }}
                      style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 11px", border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg3, color: C.text2, textAlign: "left", cursor: "pointer" }}
                    >
                      <span>{userLabel(user)}</span>
                      <span style={{ color: C.muted, fontSize: 12 }}>{user.email || (user.username ? `@${user.username}` : "")}</span>
                    </button>
                  ))}
                </div>
              )}
              {query.trim().length >= 2 && !searching && !searchError && users.length === 0 && (
                <div style={{ color: C.muted, fontSize: 12, marginTop: 7 }}>No matching active users.</div>
              )}
            </>
          )}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
          <label style={{ color: C.text2, fontSize: 12, fontWeight: 700 }}>
            Boost tier
            <select value={tier} onChange={(event) => { setQuote(null); setResult(null); setTier(event.target.value); }} style={{ ...inputStyle, display: "block", marginTop: 7 }}>
              {TIERS.map((boostTier) => <option key={boostTier} value={boostTier}>{boostTier[0].toUpperCase() + boostTier.slice(1)}</option>)}
            </select>
          </label>
          <label style={{ color: C.text2, fontSize: 12, fontWeight: 700 }}>
            Duration (days)
            <input type="number" min="1" max="3650" step="1" value={days} onChange={(event) => { setQuote(null); setResult(null); setDays(event.target.value); }} style={{ ...inputStyle, display: "block", marginTop: 7 }} />
          </label>
        </div>

        <label style={{ color: C.text2, fontSize: 12, fontWeight: 700 }}>
          Grant reason
          <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} placeholder="e.g. Creator partnership reward" style={{ ...inputStyle, display: "block", marginTop: 7 }} />
        </label>

        {quoting && <div role="status" style={{ color: C.muted, fontSize: 13 }}>Checking the current USD-equivalent price…</div>}
        {quoteError && <div role="alert" style={{ color: C.danger, fontSize: 13 }}>{quoteError}</div>}
        {quote && (
          <div style={{ color: C.text2, fontSize: 13, padding: 11, border: `1px solid ${C.border}`, borderRadius: 8, background: C.bg3 }}>
            Charge to your CEO EP balance: <strong style={{ color: C.accent }}>{Number(quote.ep_cost).toLocaleString()} EP</strong>
            <span style={{ color: C.muted }}> · USD-equivalent ${Number(quote.price_usd).toFixed(2)} at $1 = 100 EP</span>
          </div>
        )}
        {result?.error && <div role="alert" style={{ color: C.danger, fontSize: 13 }}>{result.error}</div>}
        {result?.success && (
          <div role="status" style={{ color: C.success, fontSize: 13 }}>
            <Sparkles size={14} style={{ verticalAlign: "middle", marginRight: 6 }} />
            {result.tier[0].toUpperCase() + result.tier.slice(1)} boost granted to {userLabel(selectedUser)} for {result.epCost.toLocaleString()} CEO EP (${Number(result.usdCost).toFixed(2)} USD-equivalent), through {new Date(result.expiresAt).toLocaleString()}.
          </div>
        )}

        <button type="submit" disabled={!selectedUser || !quote || quoting || submitting || result?.success} style={{ justifySelf: "start", padding: "10px 16px", border: 0, borderRadius: 9, background: C.accent, color: "#111", fontWeight: 800, cursor: !selectedUser || !quote || quoting || submitting || result?.success ? "not-allowed" : "pointer", opacity: !selectedUser || !quote || quoting || submitting || result?.success ? 0.6 : 1 }}>
          {submitting ? "Granting…" : quote ? `Charge ${Number(quote.ep_cost).toLocaleString()} EP & Gift Boost` : "Gift Premium Boost"}
        </button>
      </form>
    </div>
  );
}
