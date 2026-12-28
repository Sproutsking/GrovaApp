import React, { useCallback, useEffect, useState } from "react";
import { ArrowDownToLine, Building2, Search, Send, ShieldCheck, Wallet, X } from "lucide-react";
import { supabase } from "../../../services/config/supabase";
import { epTreasuryService } from "../../../services/wallet/epTreasuryService";
import pushService from "../../../services/notifications/pushService";
import TransactionPinModal from "../../Modals/TransactionPinModal";
import TwoFAModal from "../../Modals/TwoFAModal";
import TwoFactorSetupModal from "../../Modals/TwoFactorSetupModal";
import XevAvatar from "../../wallet/components/XevAvatar";
import { C } from "../AdminUI.jsx";
import { notifyAdminAction, notifyAdminActionFailed } from "../../../contexts/ToastContext";

const PARTITIONS = ["operations", "growth", "xev_rewards", "reserve", "unallocated"];
const SENDERS = {
  operations: {
    name: "Xeevia Treasury",
    label: "Operations",
    description: "Platform operations and service support",
  },
  growth: {
    name: "Xeevia Growth",
    label: "Growth",
    description: "Growth programs and platform expansion",
  },
  xev_rewards: {
    name: "Xeevia Rewards",
    label: "Community rewards",
    description: "Community recognition and rewards",
  },
  reserve: {
    name: "Xeevia Reserve",
    label: "Reserve",
    description: "Exceptional support from the reserve",
  },
  unallocated: {
    name: "Xeevia Treasury",
    label: "Unallocated",
    description: "Unallocated treasury funds",
  },
};
const fmt = (value) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function TreasuryWalletPanel({
  adminData,
  openSendRequest = false,
  onSendRequestHandled,
}) {
  const adminId = adminData?.user_id || adminData?.id;
  const [balances, setBalances] = useState({});
  const [categorySummary, setCategorySummary] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [recipient, setRecipient] = useState(null);
  const [amount, setAmount] = useState("");
  const [partition, setPartition] = useState("operations");
  const [notes, setNotes] = useState("");
  const [pinOpen, setPinOpen] = useState(false);
  const [twoFaOpen, setTwoFaOpen] = useState(false);
  const [twoFaSetupOpen, setTwoFaSetupOpen] = useState(false);
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [pendingPin, setPendingPin] = useState("");
  const [hasTwoFa, setHasTwoFa] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const load = useCallback(async () => {
    try {
      const [nextBalances, nextCategories, nextLedger, profile, wallet] = await Promise.all([
        epTreasuryService.getBalances(true),
        epTreasuryService.getCategorySummary(),
        epTreasuryService.getLedger({ limit: 12 }),
        supabase.from("profiles").select("require_2fa").eq("id", adminId).maybeSingle(),
        supabase.rpc("get_transaction_pin_status"),
      ]);
      if (profile.error) throw profile.error;
      if (wallet.error) throw wallet.error;
      setBalances(nextBalances || {});
      setCategorySummary(nextCategories || []);
      setLedger(nextLedger || []);
      setHasTwoFa(Boolean(profile.data?.require_2fa));
      setHasPin(Boolean(wallet.data?.has_pin));
    } catch (error) {
      setMessage({ ok: false, text: error.message });
    }
  }, [adminId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!openSendRequest) return;
    setSendModalOpen(true);
    onSendRequestHandled?.();
  }, [openSendRequest, onSendRequestHandled]);

  useEffect(() => {
    const term = query.replace(/^@/, "").trim();
    if (recipient || term.length < 2) { setResults([]); return undefined; }
    const timer = setTimeout(async () => {
      const { data, error } = await supabase.from("profiles")
        .select("id, username, full_name, account_status, avatar_id, avatar_metadata")
        .eq("account_status", "active")
        .ilike("username", `${term}%`)
        .neq("id", adminId)
        .limit(8);
      if (error) {
        setMessage({ ok: false, text: `Could not search users: ${error.message}` });
        return;
      }
      setResults(data || []);
    }, 250);
    return () => clearTimeout(timer);
  }, [query, recipient, adminId]);

  const submitSend = () => {
    const value = Number(amount);
    if (!recipient) {
      const text = "Select an active recipient.";
      setMessage({ ok: false, text });
      notifyAdminActionFailed(text, "Treasury transfer not started");
      return;
    }
    if (!Number.isFinite(value) || value <= 0) {
      const text = "Enter a positive EP amount.";
      setMessage({ ok: false, text });
      notifyAdminActionFailed(text, "Treasury transfer not started");
      return;
    }
    if (!hasPin) {
      const text = "Set your transaction PIN before using the treasury wallet.";
      setMessage({ ok: false, text });
      notifyAdminActionFailed(text, "Treasury transfer not started");
      return;
    }
    if (!hasTwoFa) {
      const text = "Set up 2FA on the CEO account before authorizing this transfer.";
      setMessage({ ok: false, text });
      setTwoFaSetupOpen(true);
      return;
    }
    setMessage(null);
    setPinOpen(true);
  };

  const confirmPin = async (pin) => {
    const { data, error } = await supabase.rpc("verify_withdrawal_pin", {
      p_user_id: adminId,
      p_pin: pin,
    });
    if (error) throw error;
    if (!data?.success) throw new Error(data?.error || "PIN verification failed.");
    setPendingPin(pin);
    setPinOpen(false);
    setTwoFaOpen(true);
  };

  const completeSecurity = async () => {
    setTwoFaOpen(false);
    setBusy(true);
    const sender = SENDERS[partition] || SENDERS.operations;
    let pushDelivered = false;
    try {
      const result = await epTreasuryService.sendToUser({
        recipientId: recipient.id,
        amount: Number(amount),
        pin: pendingPin,
        partition,
        notes,
      });
      const messageText = result?.message || `${sender.name} sent you ${fmt(amount)} EP.`;
      try {
        pushDelivered = await pushService.sendPushToUser({
          recipientUserId: recipient.id,
          type: "payment_confirmed",
          title: result?.sender_name || sender.name,
          message: messageText,
          entityId: null,
          metadata: {
            notification_id: result?.notification_id || `treasury-grant-${result?.disbursement_id}`,
            sender_name: result?.sender_name || sender.name,
            sender_logo_url: result?.sender_logo_url || "/logo192.png",
            url: "/account",
          },
        });
      } catch (pushError) {
        console.warn("[TreasuryWalletPanel] Push delivery failed after EP transfer:", pushError);
      }
      setMessage({
        ok: true,
        text: pushDelivered
          ? `Sent ${fmt(amount)} EP to @${recipient.username}; in-app and push notifications were sent.`
          : `Sent ${fmt(amount)} EP to @${recipient.username}. The in-app notification was saved, but push delivery was not confirmed.`,
      });
      setRecipient(null);
      setQuery("");
      setAmount("");
      setNotes("");
      setPendingPin("");
      setSendModalOpen(false);
      await load();
      notifyAdminAction("success", "Treasury transfer complete", `Sent ${fmt(amount)} EP to @${recipient.username}.`);
    } catch (error) {
      setMessage({ ok: false, text: error.message });
      notifyAdminActionFailed(error, "Treasury transfer failed");
    } finally {
      setBusy(false);
    }
  };

  const total = Object.values(balances).reduce((sum, row) => sum + Number(row?.balance || 0), 0);

  return (
    <section style={{ marginTop: 22, padding: 18, border: "1px solid #202820", borderRadius: 16, background: "#0b0f0b" }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 16 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: C.text, fontWeight: 900 }}><Wallet size={17} color={C.accent} /> Platform treasury wallet</div>
          <div style={{ color: C.muted, fontSize: 12, marginTop: 4 }}>Protocol fees, successful withdrawal fees, and platform commissions are tracked by source. Balances can only move through audited server RPCs.</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
          <div style={{ color: C.accent, fontWeight: 900, whiteSpace: "nowrap" }}>{fmt(total)} EP</div>
          <button
            type="button"
            onClick={() => setSendModalOpen(true)}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 12px", border: 0, borderRadius: 9, background: C.accent, color: "#071007", fontWeight: 850, cursor: "pointer" }}
          >
            <Send size={14} /> Send EP
          </button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 7, marginBottom: 18 }}>
        {PARTITIONS.map((name) => <div key={name} style={{ padding: "10px 8px", border: "1px solid #182018", borderRadius: 9 }}><div style={{ color: C.muted, fontSize: 10, textTransform: "uppercase" }}>{name.replace("_", " ")}</div><strong style={{ color: C.text, fontSize: 14 }}>{fmt(balances[name]?.balance)} EP</strong></div>)}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))", gap: 7, marginBottom: 16 }}>
        {categorySummary.map((row) => <div key={row.source_category} style={{ padding: "9px 10px", border: "1px solid #182018", borderRadius: 9 }}>
          <div style={{ color: C.muted, fontSize: 10, textTransform: "uppercase" }}>{row.source_category.replaceAll("_", " ")}</div>
          <strong style={{ color: C.text, fontSize: 13 }}>{fmt(row.credited_total)} EP</strong>
          <div style={{ color: C.muted, fontSize: 10 }}>credited · {Number(row.entry_count || 0).toLocaleString()} ledger entries</div>
        </div>)}
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 7, color: C.info, fontSize: 11, marginBottom: 12 }}><ShieldCheck size={14} /> CEO-only sending requires transaction PIN and enabled 2FA.</div>
      {message && <div style={{ marginTop: 10, color: message.ok ? C.success : C.danger, fontSize: 12 }}>{message.text}</div>}

      {sendModalOpen && (
        <div
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setSendModalOpen(false);
          }}
          style={{ position: "fixed", inset: 0, zIndex: 10020, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,.78)", backdropFilter: "blur(10px)" }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="treasury-send-title"
            style={{ width: "min(560px, 100%)", maxHeight: "min(760px, calc(100vh - 32px))", overflowY: "auto", padding: 22, border: "1px solid #293329", borderRadius: 20, background: "linear-gradient(150deg, #131913, #080a08 72%)", boxShadow: "0 30px 100px rgba(0,0,0,.65)" }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ width: 40, height: 40, display: "grid", placeItems: "center", borderRadius: 13, background: "rgba(163,230,53,.12)", border: "1px solid rgba(163,230,53,.24)" }}>
                    <Building2 size={19} color={C.accent} />
                  </div>
                  <div>
                    <h2 id="treasury-send-title" style={{ margin: 0, color: C.text, fontSize: 20, fontWeight: 900 }}>Send EP</h2>
                    <div style={{ marginTop: 3, color: C.muted, fontSize: 12 }}>A secure, audited treasury transfer</div>
                  </div>
                </div>
              </div>
              <button type="button" aria-label="Close Send EP dialog" disabled={busy} onClick={() => setSendModalOpen(false)} style={{ display: "grid", placeItems: "center", width: 34, height: 34, border: "1px solid #283028", borderRadius: 9, background: "#0b0e0b", color: C.muted, cursor: busy ? "wait" : "pointer" }}>
                <X size={16} />
              </button>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 20, padding: 13, border: "1px solid #252e25", borderRadius: 13, background: "rgba(255,255,255,.025)" }}>
              <img src="/logo192.png" alt="" style={{ width: 38, height: 38, borderRadius: 11 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ color: C.text, fontWeight: 850 }}>{SENDERS[partition]?.name || SENDERS.operations.name}</div>
                <div style={{ color: C.muted, fontSize: 11, marginTop: 2 }}>{SENDERS[partition]?.description || SENDERS.operations.description}</div>
              </div>
            </div>

            <label style={{ display: "block", marginTop: 18, color: C.muted, fontSize: 11, fontWeight: 800 }}>DELIVERY CHANNEL / PURPOSE</label>
            <select
              aria-label="Delivery channel and purpose"
              value={partition}
              onChange={(event) => setPartition(event.target.value)}
              style={{ width: "100%", marginTop: 7, padding: "12px 13px", background: "#080a08", color: C.text, border: "1px solid #303a30", borderRadius: 10 }}
            >
              {PARTITIONS.map((name) => <option key={name} value={name}>{SENDERS[name].name} · {SENDERS[name].label}</option>)}
            </select>

            <label htmlFor="treasury-recipient-search" style={{ display: "block", marginTop: 16, color: C.muted, fontSize: 11, fontWeight: 800 }}>RECIPIENT</label>
            <div style={{ position: "relative", marginTop: 7 }}>
              <Search size={15} style={{ position: "absolute", left: 12, top: 13, color: C.muted }} />
              <input
                id="treasury-recipient-search"
                value={recipient ? `@${recipient.username}` : query}
                onChange={(event) => { setRecipient(null); setQuery(event.target.value); }}
                placeholder="Search active users by username"
                autoComplete="off"
                style={{ width: "100%", padding: "11px 12px 11px 36px", background: "#080a08", color: C.text, border: "1px solid #303a30", borderRadius: 10 }}
              />
              {!recipient && results.length > 0 && (
                <div style={{ position: "absolute", zIndex: 4, top: "calc(100% + 5px)", left: 0, right: 0, background: "#111611", border: "1px solid #273527", borderRadius: 10, overflow: "hidden", boxShadow: "0 16px 35px rgba(0,0,0,.4)" }}>
                  {results.map((user) => (
                    <button key={user.id} type="button" onClick={() => { setRecipient(user); setResults([]); }} style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "10px 12px", textAlign: "left", background: "transparent", border: 0, color: C.text, cursor: "pointer" }}>
                      <XevAvatar profile={user} size={30} name={user.username || user.full_name || "User"} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 800, color: C.text, lineHeight: 1.2 }}>@{user.username}</div>
                        <div style={{ color: C.muted, fontSize: 11, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{user.full_name || "Active user"}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 150px", gap: 10, marginTop: 16 }}>
              <div>
                <label htmlFor="treasury-ep-amount" style={{ display: "block", color: C.muted, fontSize: 11, fontWeight: 800 }}>AMOUNT</label>
                <input id="treasury-ep-amount" type="number" min="1" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Enter EP" style={{ width: "100%", marginTop: 7, padding: "11px 12px", background: "#080a08", color: C.text, border: "1px solid #303a30", borderRadius: 10 }} />
              </div>
              <div style={{ padding: 11, alignSelf: "end", border: "1px solid #263126", borderRadius: 10, background: "rgba(163,230,53,.04)" }}>
                <div style={{ color: C.muted, fontSize: 10 }}>AVAILABLE</div>
                <strong style={{ display: "block", marginTop: 4, color: C.accent, fontSize: 14 }}>{fmt(balances[partition]?.balance)} EP</strong>
              </div>
            </div>

            <label htmlFor="treasury-audit-note" style={{ display: "block", marginTop: 16, color: C.muted, fontSize: 11, fontWeight: 800 }}>AUDIT NOTE</label>
            <input id="treasury-audit-note" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Why is this transfer being sent?" style={{ width: "100%", marginTop: 7, padding: "11px 12px", background: "#080a08", color: C.text, border: "1px solid #303a30", borderRadius: 10 }} />

            {!hasTwoFa ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 13, padding: "12px 13px", border: "1px solid rgba(251,191,36,.2)", borderRadius: 11, background: "rgba(251,191,36,.045)" }}>
                <div style={{ color: C.warn, fontSize: 11, lineHeight: 1.5 }}>
                  <strong style={{ display: "block", marginBottom: 2 }}>Secure the CEO account with 2FA</strong>
                  Treasury transfers require authenticator-based 2FA. EP cannot be sent until setup is completed.
                </div>
                <button type="button" onClick={() => setTwoFaSetupOpen(true)} style={{ flexShrink: 0, padding: "8px 10px", border: "1px solid rgba(251,191,36,.3)", borderRadius: 9, background: "rgba(251,191,36,.1)", color: C.warn, fontWeight: 800, cursor: "pointer" }}>Set up 2FA</button>
              </div>
            ) : (
              <div style={{ marginTop: 13, padding: "10px 12px", border: "1px solid rgba(96,165,250,.15)", borderRadius: 10, background: "rgba(96,165,250,.04)", color: C.info, fontSize: 11, lineHeight: 1.5 }}>
                The recipient will get a branded in-app notification. A push notification is attempted when a device is subscribed. PIN and 2FA verification are required to authorize the transfer.
              </div>
            )}

            {message && !message.ok && (
              <div role="alert" style={{ marginTop: 12, padding: "10px 12px", border: "1px solid rgba(248,113,113,.25)", borderRadius: 10, background: "rgba(248,113,113,.06)", color: C.danger, fontSize: 12 }}>
                {message.text}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 9, marginTop: 20 }}>
              <button type="button" disabled={busy} onClick={() => setSendModalOpen(false)} style={{ padding: "10px 14px", border: "1px solid #293129", borderRadius: 10, background: "transparent", color: C.muted, fontWeight: 750, cursor: busy ? "wait" : "pointer" }}>Cancel</button>
              <button type="button" disabled={busy} onClick={submitSend} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 16px", border: 0, borderRadius: 10, background: C.accent, color: "#071007", fontWeight: 900, cursor: busy ? "wait" : "pointer" }}>
                <ShieldCheck size={15} /> Continue securely
              </button>
            </div>
          </section>
        </div>
      )}

      <div style={{ marginTop: 18, borderTop: "1px solid #182018", paddingTop: 12 }}>
        <div style={{ color: C.text, fontSize: 12, fontWeight: 800, marginBottom: 8 }}>Recent treasury activity</div>
        {ledger.map((row) => <div key={row.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 0", color: C.muted, fontSize: 11 }}><span>{row.reason} · {row.source_category?.replaceAll("_", " ") || "other"} · {row.partition}</span><strong style={{ color: row.direction === "credit" ? C.success : C.warn }}>{row.direction === "credit" ? "+" : "-"}{fmt(row.amount)} EP</strong></div>)}
        {!ledger.length && <div style={{ color: C.muted, fontSize: 11 }}>No treasury ledger entries yet.</div>}
      </div>

      {pinOpen && <TransactionPinModal amount={amount} recipient={recipient?.username} transactionType="transfer" title="Authorize treasury send" description={`Send ${fmt(amount)} EP to @${recipient?.username}`} onConfirm={confirmPin} onClose={() => setPinOpen(false)} />}
      <TwoFactorSetupModal
        show={twoFaSetupOpen}
        userId={adminId}
        onClose={() => setTwoFaSetupOpen(false)}
        onSuccess={() => {
          setHasTwoFa(true);
          setTwoFaSetupOpen(false);
          setMessage({ ok: true, text: "2FA is enabled. Continue securely to authorize your transfer." });
        }}
      />
      <TwoFAModal show={twoFaOpen} context="sensitive" userId={adminId} onClose={() => setTwoFaOpen(false)} onSuccess={completeSecurity} />
    </section>
  );
}
