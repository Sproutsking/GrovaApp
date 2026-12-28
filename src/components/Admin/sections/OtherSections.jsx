// ============================================================================
// src/components/Admin/sections/OtherSections.jsx — v6 UPGRADED
// - Fixed Communities suspend (async-in-object bug gone)
// - Transactions show correct Paystack NGN amounts
// - Invite section has category filter tabs + counts
// ============================================================================

import React, { useState, useEffect } from "react";
import {
  RefreshCw,
  DollarSign,
  CreditCard,
  Globe,
  Shield,
  Bell,
  Send,
  AlertTriangle,
  Unlock,
  CheckCircle2,
  Trash2,
  ArrowDownCircle,
  UserX,
  Award,
  Crown,
  RotateCcw,
  BadgeCheck,
  Layers,
  AlertCircle,
  CheckCheck,
  XCircle,
} from "lucide-react";
import {
  Section,
  DataTable,
  Btn,
  Badge,
  StatusBadge,
  Modal,
  Field,
  Input,
  Select,
  Alert,
  SearchBar,
  Pagination,
  C,
  ConfirmDialog,
} from "../AdminUI.jsx";
import { can, PERMISSIONS } from "../permissions.js";
import { notifyAdminAction, notifyAdminActionFailed } from "../../../contexts/ToastContext";
import {
  useTransactions,
  useCommunities,
  useNotifications,
} from "../useAdminData.js";

// ============================================================================
// TRANSACTIONS SECTION — Currency-correct
// ============================================================================
export function TransactionsSection({ adminData }) {
  const {
    transactions,
    total,
    page,
    setPage,
    loading,
    search,
    setSearch,
    reload,
    pageSize = 20,
    refundTransaction,
  } = useTransactions();
  const [actionAlert, setActionAlert] = useState(null);
  const [confirmRefund, setConfirmRefund] = useState(null);
  const [typeFilter, setTypeFilter] = useState("all");

  const handleRefund = async (tx) => {
    try {
      await refundTransaction(tx.id, "Admin refund");
      setActionAlert({ type: "success", msg: "Transaction refunded." });
      setConfirmRefund(null);
    } catch (e) {
      setActionAlert({ type: "error", msg: e.message });
    }
  };

  // Transaction type tabs — map payment types
  const TYPE_TABS = [
    { key: "all", label: "All", icon: Layers },
    { key: "deposit", label: "Deposits", icon: ArrowDownCircle },
    { key: "subscription", label: "Subscriptions", icon: CreditCard },
    { key: "refunded", label: "Refunds", icon: RotateCcw },
  ];

  const filtered =
    typeFilter === "all"
      ? transactions
      : transactions.filter((t) => {
          if (typeFilter === "deposit")
            return !["refunded"].includes(t.status) && t.type === "deposit";
          if (typeFilter === "refunded") return t.status === "refunded";
          return t.type === typeFilter;
        });

  const columns = [
    {
      label: "User",
      render: (t) => (
        <span style={{ fontSize: 13, color: C.text }}>
          {t.user_name}{" "}
          <span style={{ color: C.muted, fontSize: 12 }}>({t.user_email})</span>
        </span>
      ),
    },
    {
      label: "Amount",
      render: (t) => (
        <div>
          <div
            style={{
              fontWeight: 800,
              color: t.isNGN ? "#00c3ff" : C.success,
              fontSize: 14,
            }}
          >
            {t.displayLocal}
          </div>
          {t.isNGN && (
            <div style={{ fontSize: 11, color: C.muted, marginTop: 1 }}>
              ≈ {t.displayUSD} USD
            </div>
          )}
        </div>
      ),
    },
    {
      label: "Currency",
      render: (t) => (
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            padding: "2px 7px",
            borderRadius: 4,
            background: t.isNGN ? "rgba(0,195,255,0.1)" : "rgba(34,197,94,0.1)",
            color: t.isNGN ? "#00c3ff" : C.success,
            border: `1px solid ${t.isNGN ? "rgba(0,195,255,0.2)" : "rgba(34,197,94,0.2)"}`,
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          <DollarSign size={9} />
          {t.localCurrency}
        </span>
      ),
    },
    { label: "Status", render: (t) => <StatusBadge status={t.status} /> },
    {
      label: "Provider",
      render: (t) => (
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            padding: "2px 7px",
            borderRadius: 4,
            background: "rgba(255,255,255,0.05)",
            color: C.muted,
            textTransform: "capitalize",
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
          }}
        >
          <CreditCard size={9} />
          {t.method || "—"}
        </span>
      ),
    },
    {
      label: "Date",
      render: (t) => (
        <span style={{ fontSize: 13, color: C.muted }}>
          {new Date(t.created_at).toLocaleDateString()}
        </span>
      ),
    },
    {
      label: "Actions",
      render: (t) =>
        t.status === "completed" &&
        can(adminData, PERMISSIONS.REFUND_TRANSACTIONS) && (
          <Btn
            icon={RotateCcw}
            size="sm"
            label="Refund"
            danger
            onClick={() => setConfirmRefund(t)}
          />
        ),
    },
  ];

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 24,
        }}
      >
        <div>
          <h1
            style={{ fontSize: 27, fontWeight: 800, color: C.text, margin: 0 }}
          >
            Transactions
          </h1>
          <p style={{ color: C.muted, marginTop: 4, fontSize: 15 }}>
            {total.toLocaleString()} total
          </p>
        </div>
        <Btn icon={RefreshCw} onClick={reload} />
      </div>

      {actionAlert && (
        <Alert
          type={actionAlert.type}
          message={actionAlert.msg}
          onClose={() => setActionAlert(null)}
        />
      )}

      {/* Currency note */}
      <div
        style={{
          display: "flex",
          gap: 10,
          padding: "10px 14px",
          background: "rgba(0,195,255,0.04)",
          border: "1px solid rgba(0,195,255,0.15)",
          borderRadius: 10,
          fontSize: 13,
          color: "#9ca3af",
          marginBottom: 16,
          alignItems: "center",
        }}
      >
        <CreditCard size={14} color="#00c3ff" style={{ flexShrink: 0 }} />
        <span>
          <strong style={{ color: "#00c3ff" }}>Paystack (NGN)</strong> amounts
          in ₦ naira with USD equivalent.
          <strong style={{ color: C.success }}> Stripe (USD)</strong> in $. EP
          points are never treated as currency.
        </span>
      </div>

      {/* Type filter tabs */}
      <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
        {TYPE_TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTypeFilter(t.key)}
            style={{
              padding: "6px 14px",
              borderRadius: 8,
              border: `1px solid ${typeFilter === t.key ? `${C.accent}44` : C.border}`,
              background:
                typeFilter === t.key ? `${C.accent}12` : "transparent",
              color: typeFilter === t.key ? C.accent : C.muted,
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: "inherit",
              display: "flex",
              alignItems: "center",
              gap: 5,
            }}
          >
            <t.icon size={11} />
            {t.label}
          </button>
        ))}
      </div>

      <Section noPad>
        <div
          style={{
            padding: "14px 18px",
            borderBottom: `1px solid ${C.border}`,
          }}
        >
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search by reference key…"
          />
        </div>
        <DataTable
          columns={columns}
          rows={filtered}
          loading={loading}
          footer={
            <Pagination
              page={page}
              pageSize={pageSize}
              total={total}
              onPageChange={setPage}
            />
          }
        />
      </Section>

      <ConfirmDialog
        open={!!confirmRefund}
        onClose={() => setConfirmRefund(null)}
        title="Confirm Refund"
        danger
        message={`Refund ${confirmRefund?.displayLocal} (≈${confirmRefund?.displayUSD} USD) for ${confirmRefund?.user_name}? This cannot be undone.`}
        confirmLabel="Refund"
        onConfirm={() => handleRefund(confirmRefund)}
      />
    </div>
  );
}

// ============================================================================
// SECURITY SECTION
// ============================================================================
export function SecuritySection({ adminData, secData }) {
  const { recentEvents, suspiciousAccounts, load, unlockAccount } = secData;
  const [actionAlert, setActionAlert] = useState(null);

  const handleResolve = async (id) => {
    try {
      await unlockAccount(id);
      await load();
      setActionAlert({
        type: "success",
        msg: "Account unlocked / event resolved.",
      });
    } catch (e) {
      setActionAlert({ type: "error", msg: e.message });
    }
  };

  const SEVERITY_COLORS = { critical: C.danger, warning: C.warn, info: C.info };
  const SEVERITY_ICONS = {
    critical: AlertCircle,
    warning: AlertTriangle,
    info: Shield,
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 24,
        }}
      >
        <div>
          <h1
            style={{ fontSize: 27, fontWeight: 800, color: C.text, margin: 0 }}
          >
            Security
          </h1>
          <p style={{ color: C.muted, fontSize: 15, marginTop: 4 }}>
            Platform security events and locked accounts
          </p>
        </div>
        <Btn icon={RefreshCw} onClick={load} />
      </div>
      {actionAlert && (
        <Alert
          type={actionAlert.type}
          message={actionAlert.msg}
          onClose={() => setActionAlert(null)}
        />
      )}

      {suspiciousAccounts.length > 0 && (
        <Section
          title="Locked Accounts"
          subtitle={`${suspiciousAccounts.length} accounts locked`}
          accent={C.danger}
        >
          {suspiciousAccounts.map((acc) => (
            <div
              key={acc.id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 0",
                borderBottom: `1px solid ${C.border}`,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 8,
                    background: `${C.danger}14`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <UserX size={14} color={C.danger} />
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: C.text }}>
                    {acc.full_name}
                  </div>
                  <div style={{ fontSize: 12, color: C.muted }}>
                    {acc.email} · {acc.failed_login_attempts} failed attempts
                  </div>
                </div>
              </div>
              <Btn
                label="Unlock"
                icon={Unlock}
                size="sm"
                onClick={() => handleResolve(acc.id)}
              />
            </div>
          ))}
        </Section>
      )}

      <Section title="Recent Security Events" subtitle="Last 50 events">
        {recentEvents.length === 0 ? (
          <div
            style={{
              color: C.muted,
              textAlign: "center",
              padding: 24,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 8,
            }}
          >
            <CheckCheck size={32} color={C.success} />
            <span>No security events</span>
          </div>
        ) : (
          recentEvents.map((ev) => {
            const SevIcon = SEVERITY_ICONS[ev.severity] || Shield;
            const sevColor = SEVERITY_COLORS[ev.severity] || C.info;
            return (
              <div
                key={ev.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "10px 0",
                  borderBottom: `1px solid ${C.border}`,
                }}
              >
                <div
                  style={{ display: "flex", alignItems: "flex-start", gap: 10 }}
                >
                  <div
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 7,
                      background: `${sevColor}14`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      marginTop: 2,
                    }}
                  >
                    <SevIcon size={13} color={sevColor} />
                  </div>
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        marginBottom: 3,
                      }}
                    >
                      <Badge label={ev.severity} color={sevColor} />
                      <span
                        style={{ fontSize: 13, fontWeight: 600, color: C.text }}
                      >
                        {ev.type}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: C.muted }}>
                      {ev.user_email} · {ev.ip} ·{" "}
                      {new Date(ev.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
                {!ev.resolved && (
                  <Btn
                    size="sm"
                    label="Resolve"
                    icon={CheckCircle2}
                    onClick={() => handleResolve(ev.id)}
                  />
                )}
              </div>
            );
          })
        )}
      </Section>
    </div>
  );
}

const DEFAULT_NOTIFICATION_AGENTS = [
  { id: "system",      name: "System",      icon: "⚙️" },
  { id: "maintenance", name: "Maintenance", icon: "🛠️" },
  { id: "wallet",      name: "Money",       icon: "💰" },
  { id: "social",      name: "Social",      icon: "💬" },
  { id: "community",   name: "Community",   icon: "🌐" },
];

// ============================================================================
// NOTIFICATIONS SECTION
// ============================================================================
export function NotificationsSection({ adminData, broadcaster, platformSettings }) {
  const { sent, reload } = useNotifications();
  const [form, setForm] = useState({
    title: "",
    message: "",
    type: "info",
    agentId: "system",
    targetType: "all",
    specificEmails: "",
  });

  const notificationAgents = (() => {
    const raw = platformSettings?.settings?.notification_agents;
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string") {
      try { return JSON.parse(raw); } catch { return DEFAULT_NOTIFICATION_AGENTS; }
    }
    return DEFAULT_NOTIFICATION_AGENTS;
  })();
  const selectedAgent = notificationAgents.find((a) => a.id === form.agentId) || notificationAgents[0] || DEFAULT_NOTIFICATION_AGENTS[0];

  useEffect(() => {
    if (!form.agentId && notificationAgents.length > 0) {
      setForm((prev) => ({ ...prev, agentId: notificationAgents[0].id }));
    }
  }, [notificationAgents, form.agentId]);
  const [sending, setSending] = useState(false);
  const [alert, setAlert] = useState(null);

  const handleSend = async () => {
    if (!form.title || !form.message) {
      setAlert({ type: "error", msg: "Title and message are required." });
      return;
    }
    setSending(true);
    try {
      let targetEmails = [];
      if (form.targetType === "specific" && form.specificEmails) {
        targetEmails = form.specificEmails
          .split(",")
          .map((e) => e.trim())
          .filter(Boolean);
      }
      const result = await broadcaster.send({
        ...form,
        targetEmails,
        agentName: selectedAgent.name,
        agentIcon: selectedAgent.icon,
        sentByName: adminData?.full_name,
        sentById: adminData?.user_id || adminData?.id,
      });
      setForm({
        title: "",
        message: "",
        type: "info",
        agentId: "system",
        targetType: "all",
        specificEmails: "",
      });
      const reach = result?.reach ?? 0;
      setAlert({ type: "success", msg: `Notification sent to ${reach.toLocaleString()} user feeds.` });
      notifyAdminAction("success", "Notification sent", `Your message was sent to ${reach.toLocaleString()} user feeds.`);
      reload();
    } catch (e) {
      notifyAdminActionFailed(e, "Could not send notification");
      setAlert({ type: "error", msg: e.message });
    } finally {
      setSending(false);
    }
  };

  const TYPE_ICONS = {
    info: AlertCircle,
    success: CheckCircle2,
    warning: AlertTriangle,
    promo: Award,
  };
  const typeColors = {
    info: C.info,
    success: C.success,
    warning: C.warn,
    promo: "#f59e0b",
  };

  return (
    <div>
      <h1
        style={{
          fontSize: 27,
          fontWeight: 800,
          color: C.text,
          marginBottom: 24,
        }}
      >
        Notifications
      </h1>
      {alert && (
        <Alert
          type={alert.type}
          message={alert.msg}
          onClose={() => setAlert(null)}
        />
      )}

      <div
        style={{
          padding: "12px 16px",
          background: "rgba(59,130,246,0.06)",
          border: "1px solid rgba(59,130,246,0.2)",
          borderRadius: 10,
          marginBottom: 20,
          fontSize: 13,
          color: "#9ca3af",
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <Bell size={13} color={C.info} />
        Notifications are delivered to users' in-app notification feed in
        real-time.
      </div>

      <Section
        title="Send Notification"
        subtitle="Broadcast to users instantly"
      >
        <Field label="Title" required>
          <Input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Notification title"
          />
        </Field>
        <Field label="Message" required>
          <Input
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            placeholder="Notification body text"
            rows={3}
          />
        </Field>
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}
        >
          <Field label="Type">
            <Select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              options={[
                { value: "info", label: "ℹ Info" },
                { value: "success", label: "✓ Success" },
                { value: "warning", label: "⚠ Warning" },
                { value: "promo", label: "★ Promotion" },
              ]}
            />
          </Field>
          <Field label="Notification Agent">
            <Select
              value={form.agentId}
              onChange={(e) => setForm({ ...form, agentId: e.target.value })}
              options={notificationAgents.map((agent) => ({
                value: agent.id,
                label: `${agent.icon || "🔔"} ${agent.name || agent.id}`,
              }))}
            />
          </Field>
        </div>
        <div
          style={{ display: "grid", gridTemplateColumns: "1fr", gap: 12 }}
        >
          <Field label="Target Audience">
            <Select
              value={form.targetType}
              onChange={(e) => setForm({ ...form, targetType: e.target.value })}
              options={[
                { value: "all", label: "All Users" },
                { value: "vip", label: "VIP Only" },
                { value: "pro", label: "Pro Only" },
                { value: "specific", label: "Specific Users" },
              ]}
            />
          </Field>
        </div>
        {form.targetType === "specific" && (
          <Field label="User Emails (comma-separated)">
            <Input
              value={form.specificEmails}
              onChange={(e) =>
                setForm({ ...form, specificEmails: e.target.value })
              }
              placeholder="user1@example.com, user2@example.com"
              rows={2}
            />
          </Field>
        )}
        {form.title && form.message && (
          <div
            style={{
              padding: "12px 14px",
              background: `${typeColors[form.type] || C.info}08`,
              border: `1px solid ${typeColors[form.type] || C.info}22`,
              borderRadius: 10,
              marginBottom: 14,
            }}
          >
            <div
              style={{
                fontSize: 12,
                fontWeight: 800,
                color: typeColors[form.type] || C.info,
                marginBottom: 4,
              }}
            >
              PREVIEW
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: C.text }}>
              {form.title}
            </div>
            <div style={{ fontSize: 13, color: C.muted, marginTop: 2 }}>
              {form.message}
            </div>
          </div>
        )}
        <Btn
          label="Send Notification"
          icon={Send}
          variant="primary"
          loading={sending}
          onClick={handleSend}
        />
      </Section>

      <Section title="Sent Notifications" subtitle={`${sent.length} recent`}>
        {sent.length === 0 ? (
          <div
            style={{
              color: C.muted,
              textAlign: "center",
              padding: 24,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Bell size={28} />
            <span>No notifications sent yet</span>
          </div>
        ) : (
          sent.map((n) => {
            const TypeIcon = TYPE_ICONS[n.type] || AlertCircle;
            return (
              <div
                key={n.id}
                style={{
                  display: "flex",
                  gap: 12,
                  padding: "12px 0",
                  borderBottom: `1px solid ${C.border}`,
                }}
              >
                <div
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 8,
                    background: `${typeColors[n.type] || C.info}14`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <TypeIcon size={14} color={typeColors[n.type] || C.info} />
                </div>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      marginBottom: 3,
                    }}
                  >
                    <Badge
                      label={n.type || "info"}
                      color={typeColors[n.type] || C.info}
                    />
                    <Badge label={n.target_type} color={C.muted} />
                    <span
                      style={{ fontSize: 14, fontWeight: 600, color: C.text }}
                    >
                      {n.title}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: C.muted }}>{n.body}</div>
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 3 }}>
                    Sent by {n.sent_by_name || "Admin"} · {n.reach} users
                    reached · {new Date(n.sent_at).toLocaleString()}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </Section>
    </div>
  );
}

// ============================================================================
// COMMUNITIES SECTION — Fixed suspend
// ============================================================================
export function CommunitiesSection({ adminData }) {
  const {
    communities,
    total,
    page,
    setPage,
    loading,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    reload,
    pageSize = 20,
    suspend,
    restore,
    hardDelete,
  } = useCommunities();
  const [alert, setAlert] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [acting, setActing] = useState(false);

  const doAction = async (fn, successMsg) => {
    setActing(true);
    try {
      await fn();
      setAlert({ type: "success", msg: successMsg });
      setConfirmAction(null);
    } catch (e) {
      setAlert({ type: "error", msg: e.message });
    } finally {
      setActing(false);
    }
  };

  const STATUS_TABS = [
    { value: "active", label: "Active", color: C.success, icon: CheckCircle2 },
    { value: "suspended", label: "Suspended", color: C.danger, icon: XCircle },
    { value: "all", label: "All", color: C.muted, icon: Layers },
  ];

  const columns = [
    {
      label: "Community",
      render: (c) => (
        <div>
          <div
            style={{
              fontSize: 14,
              fontWeight: 600,
              color: C.text,
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            <Globe size={13} color={C.accent} />
            {c.name}
            {c.is_verified && <BadgeCheck size={13} color={C.accent} />}
            {c.is_premium && <Crown size={13} color="#f59e0b" />}
          </div>
          <div style={{ fontSize: 12, color: C.muted }}>
            Owner: {c.owner_name} · {c.owner_email}
          </div>
          {c.status === "suspended" && c.settings?.suspension_reason && (
            <div
              style={{
                fontSize: 11,
                color: C.danger,
                marginTop: 2,
                display: "flex",
                alignItems: "center",
                gap: 4,
              }}
            >
              <AlertTriangle size={10} /> {c.settings.suspension_reason}
            </div>
          )}
        </div>
      ),
    },
    {
      label: "Members",
      render: (c) => (
        <span style={{ color: C.accent, fontWeight: 700 }}>
          {(c.member_count || 0).toLocaleString()}
        </span>
      ),
    },
    {
      label: "Status",
      render: (c) => (
        <StatusBadge
          status={c.status === "suspended" ? "suspended" : "active"}
        />
      ),
    },
    {
      label: "Created",
      render: (c) => (
        <span style={{ fontSize: 12, color: C.muted }}>
          {new Date(c.created_at).toLocaleDateString()}
        </span>
      ),
    },
    {
      label: "Actions",
      render: (c) => (
        <div style={{ display: "flex", gap: 4 }}>
          {c.status === "active" ? (
            <Btn
              label="Suspend"
              size="sm"
              danger
              icon={XCircle}
              onClick={() => {
                setConfirmAction({ type: "suspend", community: c });
                setSuspendReason("");
              }}
            />
          ) : (
            <Btn
              label="Restore"
              size="sm"
              icon={RotateCcw}
              onClick={() =>
                setConfirmAction({ type: "restore", community: c })
              }
            />
          )}
          <Btn
            label="Delete"
            size="sm"
            danger
            icon={Trash2}
            onClick={() => setConfirmAction({ type: "delete", community: c })}
          />
        </div>
      ),
    },
  ];

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 24,
        }}
      >
        <div>
          <h1
            style={{ fontSize: 27, fontWeight: 800, color: C.text, margin: 0 }}
          >
            Communities
          </h1>
          <p style={{ color: C.muted, marginTop: 4, fontSize: 15 }}>
            {total.toLocaleString()} communities
          </p>
        </div>
        <Btn icon={RefreshCw} onClick={reload} />
      </div>

      {alert && (
        <Alert
          type={alert.type}
          message={alert.msg}
          onClose={() => setAlert(null)}
        />
      )}

      <Section noPad>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "14px 18px",
            borderBottom: `1px solid ${C.border}`,
            flexWrap: "wrap",
          }}
        >
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Search communities…"
          />
          <div style={{ display: "flex", gap: 4 }}>
            {STATUS_TABS.map((t) => (
              <button
                key={t.value}
                onClick={() => setStatusFilter(t.value)}
                style={{
                  padding: "6px 12px",
                  borderRadius: 7,
                  cursor: "pointer",
                  border: `1px solid ${statusFilter === t.value ? `${t.color}44` : C.border}`,
                  background:
                    statusFilter === t.value ? `${t.color}0a` : "transparent",
                  color: statusFilter === t.value ? t.color : C.muted,
                  fontSize: 12,
                  fontWeight: 700,
                  fontFamily: "inherit",
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <t.icon size={10} />
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <DataTable
          columns={columns}
          rows={communities}
          loading={loading}
          emptyMsg={
            statusFilter === "suspended"
              ? "No suspended communities."
              : "No communities found."
          }
          footer={
            <Pagination
              page={page}
              pageSize={pageSize}
              total={total}
              onPageChange={setPage}
            />
          }
        />
      </Section>

      {/* Suspend Modal */}
      <Modal
        open={confirmAction?.type === "suspend"}
        onClose={() => setConfirmAction(null)}
        title={`Suspend "${confirmAction?.community?.name}"`}
        danger
        width={440}
        footer={
          <>
            <Btn label="Cancel" onClick={() => setConfirmAction(null)} />
            <Btn
              label={acting ? "Suspending…" : "Suspend Community"}
              danger
              loading={acting}
              onClick={() =>
                doAction(
                  () => suspend(confirmAction.community.id, suspendReason),
                  `"${confirmAction?.community?.name}" suspended.`,
                )
              }
            />
          </>
        }
      >
        <Alert
          type="warn"
          message="Suspending sets deleted_at — hides the community from all users immediately."
        />
        <Field label="Reason (optional)">
          <Input
            value={suspendReason}
            onChange={(e) => setSuspendReason(e.target.value)}
            placeholder="e.g. Policy violation, spam…"
            rows={2}
          />
        </Field>
      </Modal>

      <ConfirmDialog
        open={confirmAction?.type === "restore"}
        onClose={() => setConfirmAction(null)}
        title="Restore Community"
        message={`Restore "${confirmAction?.community?.name}"? It will become visible to all members again.`}
        confirmLabel="Restore"
        onConfirm={() =>
          doAction(
            () => restore(confirmAction.community.id),
            `"${confirmAction?.community?.name}" restored.`,
          )
        }
      />

      <ConfirmDialog
        open={confirmAction?.type === "delete"}
        onClose={() => setConfirmAction(null)}
        title="Permanently Delete Community"
        danger
        message={`Delete "${confirmAction?.community?.name}" forever? This removes all channels and data. Cannot be undone.`}
        confirmLabel="Delete Permanently"
        onConfirm={() =>
          doAction(
            () => hardDelete(confirmAction.community.id),
            `"${confirmAction?.community?.name}" permanently deleted.`,
          )
        }
      />
    </div>
  );
}

// ============================================================================
// USERS SECTION — reexport placeholder (use UsersSection.jsx directly)
// ============================================================================
export { default as UsersSection } from "./UsersSection.jsx";
