// ============================================================================
// src/components/Admin/sections/TeamSection.jsx
// Admin team management — visible only to super_admin+
// XA-ID (xa_id from admin_team) shown as a badge on every team member row.
// The DB trigger auto-assigns xa_id on insert; we just display it here.
// ============================================================================

import React, { useEffect, useState } from "react";
import {
  Shield, UserPlus, Trash2, Edit2, RefreshCw, Crown,
  Users, CheckCircle2, Star, Save, Search, X,
} from "lucide-react";
import {
  Section, DataTable, Btn, Badge, StatusBadge, Modal,
  Field, Input, Select, Alert, SearchBar, C, Avatar,
  ConfirmDialog, EmptyState,
} from "../AdminUI.jsx";
import {
  can, PERMISSIONS, ROLE_META, ROLE_PERMISSIONS, getVisibleSections,
} from "../permissions.js";
import { notifyAdminAction, notifyAdminActionFailed } from "../../../contexts/ToastContext";

// ─── XA Badge component — used across TeamSection ─────────────────────────
// Displays the admin's permanent Xeevia ID (XA-01, XA-02 ...)
function XABadge({ xaId, size = "md" }) {
  const label  = xaId ? `XA-${String(xaId).padStart(2, "0")}` : "XA-??";
  const isLg   = size === "lg";
  const isSm   = size === "sm";

  return (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: isSm ? 3 : 5,
      padding: isSm ? "2px 7px" : isLg ? "5px 12px" : "3px 9px",
      borderRadius: 20,
      background: "linear-gradient(135deg, rgba(132,204,22,0.12), rgba(132,204,22,0.06))",
      border: "1.5px solid rgba(132,204,22,0.30)",
      flexShrink: 0,
    }}>
      <Shield size={isSm ? 9 : isLg ? 13 : 10} style={{ color: "#a3e635" }} />
      <span style={{
        fontSize: isSm ? 11 : isLg ? 14 : 12,
        fontWeight: 800,
        color: "#a3e635",
        letterSpacing: "0.5px",
        fontFamily: "monospace",
      }}>
        {label}
      </span>
    </div>
  );
}

// ─── Permissions list ──────────────────────────────────────────────────────
const ALL_PERMISSIONS_LIST = [
  { id: "view_users",          label: "View Users" },
  { id: "edit_users",          label: "Edit Users" },
  { id: "ban_users",           label: "Ban / Suspend Users" },
  { id: "delete_users",        label: "Delete Users" },
  { id: "restore_users",       label: "Restore Users" },
  { id: "view_content",        label: "View Content" },
  { id: "remove_content",      label: "Remove Content" },
  { id: "feature_content",     label: "Feature Content" },
  { id: "view_reports",        label: "View Reports" },
  { id: "resolve_reports",     label: "Resolve Reports" },
  { id: "view_transactions",   label: "View Transactions" },
  { id: "refund_transactions", label: "Refund Transactions" },
  { id: "view_revenue",        label: "View Revenue" },
  { id: "manage_wallets",      label: "Manage Wallets" },
  { id: "adjust_balance",      label: "Adjust Balances" },
  { id: "view_invites",        label: "View Invites" },
  { id: "create_invites",      label: "Create Invites" },
  { id: "edit_invites",        label: "Edit Invites" },
  { id: "delete_invites",      label: "Delete Invites" },
  { id: "create_vip_invites",  label: "Create VIP Invites" },
  { id: "view_communities",    label: "View Communities" },
  { id: "manage_communities",  label: "Manage Communities" },
  { id: "view_team",           label: "View Team" },
  { id: "add_team",            label: "Add Team Members" },
  { id: "remove_team",         label: "Remove Team Members" },
  { id: "view_analytics",      label: "View Analytics" },
  { id: "export_data",         label: "Export Data" },
  { id: "view_system",         label: "View System" },
  { id: "edit_settings",       label: "Edit Platform Settings" },
  { id: "platform_freeze",     label: "Platform Freeze" },
  { id: "view_audit_logs",     label: "View Audit Logs" },
  { id: "manage_security",     label: "Manage Security" },
  { id: "manage_ambassador",   label: "Manage Ambassadors" },
  { id: "manage_referrals",    label: "Manage Premium Referrals" },
  { id: "send_notifications",  label: "Send Notifications" },
  { id: "view_support",        label: "View Support" },
  { id: "resolve_support",     label: "Resolve Support" },
  { id: "assign_support",      label: "Assign Support" },
];

const ROLE_OPTIONS = [
  { value: "super_admin", label: "Super Admin" },
  { value: "a_admin",     label: "Admin A" },
  { value: "admin",       label: "Admin" },
  { value: "b_admin",     label: "Admin B" },
  { value: "support",     label: "Support" },
];

const PRESET_ADMINS = [
  { email: "mikesonsmith88@gmail.com",  role: "a_admin", name: "Mikeson Ethers" },
  { email: "sproutsking007@gmail.com",  role: "a_admin", name: "Sprouts King" },
  { email: "donaldbernard044@gmail.com",role: "b_admin", name: "Donald Ethers" },
  { email: "queendinaries@gmail.com",   role: "b_admin", name: "Sol Queen" },
];

// ─── Main TeamSection ──────────────────────────────────────────────────────
export default function TeamSection({ adminData, teamMgmt }) {
  const {
    team = [],
    loading,
    error,
    load,
    searchUsers,
    addMember,
    removeMember,
    updateRole,
  } = teamMgmt;

  const isCEO     = adminData?.role === "ceo_owner";
  const canAdd    = isCEO;
  const canRemove = can(adminData, PERMISSIONS.REMOVE_TEAM);

  const [search, setSearch]           = useState("");
  const [showAdd, setShowAdd]         = useState(false);
  const [editMember, setEditMember]   = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [newMember, setNewMember]     = useState({ userId: "", email: "", role: "b_admin", permissions: [] });
  const [userSearch, setUserSearch]   = useState("");
  const [userResults, setUserResults] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [userSearchError, setUserSearchError] = useState("");
  const [adding, setAdding]           = useState(false);
  const [addError, setAddError]       = useState("");
  const [alert, setAlert]             = useState(null);

  useEffect(() => {
    const query = userSearch.trim();
    if (!showAdd || newMember.userId || query.length < 2) {
      setUserResults([]);
      setSearchingUsers(false);
      setUserSearchError("");
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearchingUsers(true);
      setUserSearchError("");
      try {
        const results = await searchUsers(query);
        if (!cancelled) setUserResults(results);
      } catch (searchError) {
        if (!cancelled) {
          setUserResults([]);
          setUserSearchError(searchError.message || "Could not search users.");
        }
      } finally {
        if (!cancelled) setSearchingUsers(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [showAdd, userSearch, newMember.userId, searchUsers]);

  const filtered = team.filter((m) => {
    const q = search.toLowerCase();
    return !q ||
      m.email?.toLowerCase().includes(q) ||
      m.full_name?.toLowerCase().includes(q) ||
      m.username?.toLowerCase().includes(q) ||
      m.xa_id?.toString().includes(q);
  });
  const activeAdminIds = new Set(team.map((member) => member.user_id));
  const availableUserResults = userResults.filter((user) => !activeAdminIds.has(user.id));

  const handleAdd = async (e) => {
    e.preventDefault();
    setAddError("");
    if (!newMember.userId && !newMember.email.trim()) {
      setAddError("Select an existing user or enter their account email.");
      notifyAdminAction("error", "Add team member failed", "Select an existing user or enter their account email.", 7000);
      return;
    }
    setAdding(true);
    try {
      await addMember(newMember);
      setShowAdd(false);
      setNewMember({ userId: "", email: "", role: "b_admin", permissions: [] });
      setUserSearch("");
      setSelectedUser(null);
      setAlert({ type: "success", msg: "Team member added. XA-ID auto-assigned by the database." });
    } catch (err) {
      const message = err?.message || "Failed to add team member.";
      setAddError(message);
      notifyAdminActionFailed(err, "Add team member failed");
    } finally {
      setAdding(false);
    }
  };

  const closeAddModal = () => {
    setShowAdd(false);
    setAddError("");
    setUserSearch("");
    setUserResults([]);
    setSelectedUser(null);
    setNewMember({ userId: "", email: "", role: "b_admin", permissions: [] });
  };

  const handleRemove = async () => {
    try {
      await removeMember(confirmRemove.id);
      setConfirmRemove(null);
      setAlert({ type: "success", msg: "Member removed. Their XA-ID is preserved if they are re-added." });
    } catch (err) {
      setAlert({ type: "error", msg: err.message });
      setConfirmRemove(null);
    }
  };

  const handleSeedPresets = async () => {
    let seeded = 0;
    const failures = [];
    for (const p of PRESET_ADMINS) {
      try { await addMember({ email: p.email, name: p.name, role: p.role, permissions: [] }); seeded++; }
      catch (e) { failures.push(`${p.email}: ${e.message}`); }
    }
    setAlert({
      type: failures.length ? "error" : "success",
      msg: failures.length
        ? `${seeded} added; ${failures.length} could not be added. ${failures.join(" ")}`
        : `Preset admins synced (${seeded} added). XA-IDs auto-assigned.`,
    });
    notifyAdminAction(
    failures.length ? "error" : "success",
    failures.length ? "Preset admins partially added" : "Preset admins synced",
    failures.length
      ? `${seeded} added; ${failures.length} failed. ${failures.join(" ")}`
      : `${seeded} preset admins are active.`,
    7000,
    );
  };

  const handleSaveEdit = async () => {
    try {
      if (editMember?.user_id === adminData?.user_id) {
        throw new Error("You cannot change your own admin role or permissions while signed in.");
      }
      const permissions = editMember.permissions?.length
        ? editMember.permissions
        : ROLE_PERMISSIONS[editMember.role] || [];
      await updateRole(editMember.id, editMember.role, permissions);
      setEditMember(null);
      setAlert({ type: "success", msg: "Member updated." });
    } catch (err) {
      setAlert({ type: "error", msg: err.message });
    }
  };

  const togglePerm = (perm) => {
    setEditMember((m) => ({
      ...m,
      permissions: m.permissions.includes(perm)
        ? m.permissions.filter((p) => p !== perm)
        : [...m.permissions, perm],
    }));
  };

  return (
    <div>
      {/* ── Page header ── */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 27, fontWeight: 800, color: C.text, margin: 0 }}>Admin Team</h1>
          <p style={{ color: C.muted, marginTop: 4, fontSize: 15 }}>
            {error
              ? "Admin roster unavailable"
              : loading && team.length === 0
                ? "Loading admin roster…"
                : `${team.length} active member${team.length !== 1 ? "s" : ""} · XA-IDs are permanent and auto-assigned`}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {isCEO   && <Btn icon={UserPlus} label="Seed Presets" onClick={handleSeedPresets} />}
          {canAdd  && <Btn icon={UserPlus} label="Add Member" variant="primary" onClick={() => setShowAdd(true)} />}
        </div>
      </div>

      {alert && <Alert type={alert.type} message={alert.msg} onClose={() => setAlert(null)} />}
      {error && <Alert type="error" message={`Could not load the admin roster: ${error}`} />}

      {/* ── Role summary cards ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12, marginBottom: 24 }}>
        {Object.entries(ROLE_META).map(([key, role]) => {
          const count = team.filter((m) => m.role === key).length;
          return (
            <div key={key} style={{ background: C.bg2, border: `1px solid ${C.border}`, borderLeft: `3px solid ${role.color}`, borderRadius: 12, padding: "14px 16px" }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: role.color }}>{role.label}</div>
            <div style={{ fontSize: 25, fontWeight: 800, color: C.text, marginTop: 4 }}>
              {error || (loading && team.length === 0) ? "—" : count}
            </div>
              {!error && !(loading && team.length === 0) && (
                <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>
                  {count === 1 ? "member" : "members"}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── Team table ── */}
      <Section noPad>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 18px", borderBottom: `1px solid ${C.border}` }}>
          <SearchBar value={search} onChange={setSearch} placeholder="Search by name or email…" />
          <Btn icon={RefreshCw} onClick={load} size="sm" />
        </div>

        {error ? (
          <div role="alert" style={{ padding: 32, textAlign: "center", color: C.danger }}>
            Could not load the admin roster. Use refresh to try again.
          </div>
        ) : loading && team.length === 0 ? (
          <div style={{ padding: 40, textAlign: "center", color: C.muted }}>Loading team…</div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={search ? "No matching admins" : "No team members"}
            description={search ? "Try a different name, email, username, or XA-ID." : "Add the first admin team member to get started."}
            action={canAdd && <Btn label="Add Member" variant="primary" onClick={() => setShowAdd(true)} />}
          />
        ) : (
          filtered.map((member) => {
            const roleMeta = ROLE_META[member.role] || ROLE_META.support;
            const isOwn    = member.user_id === adminData?.user_id;
            const isCEORole= member.role === "ceo_owner";
            const lastActiveDate = member.last_active ? new Date(member.last_active) : null;
            const lastActiveLabel = member.is_online
              ? "Online now"
              : lastActiveDate && Number.isFinite(lastActiveDate.getTime())
                ? `Last seen ${lastActiveDate.toLocaleString()}`
                : "Offline";

            return (
              <div
                key={member.id}
                style={{
                  display: "flex", alignItems: "center", gap: 14,
                  padding: "14px 18px", borderBottom: `1px solid ${C.border}`,
                  background: isOwn ? `${C.accent}06` : "transparent",
                }}
              >
                <Avatar name={member.full_name} size={40} color={roleMeta.color} />

                <div style={{ flex: 1, minWidth: 0 }}>
                  {/* Name row */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                    <span style={{ fontSize: 15, fontWeight: 700, color: C.text }}>
                      {member.full_name}
                    </span>
                    {/* ── XA-ID badge — the key addition ── */}
                    <XABadge xaId={member.xa_id} />
                    {isOwn  && <Badge label="You"            color={C.accent} />}
                    <Badge label={roleMeta.label} color={roleMeta.color} />
                    <StatusBadge status={member.status} />
                    <Badge label={member.is_online ? "Online" : "Offline"} color={member.is_online ? C.success : C.muted} />
                  </div>

                  {/* Email */}
                  <div style={{ fontSize: 13, color: C.muted, marginBottom: 6 }}>{member.email}</div>

                  {/* Permissions pills */}
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                    {member.permissions?.includes("all") ? (
                      <Badge label="All Permissions" color={C.accent} />
                    ) : (
                      member.permissions?.slice(0, 4).map((p) => (
                        <span key={p} style={{ padding: "2px 7px", background: C.bg3, border: `1px solid ${C.border2}`, borderRadius: 4, fontSize: 11, color: C.muted }}>
                          {p.replace(/_/g, " ")}
                        </span>
                      ))
                    )}
                    {(member.permissions?.length || 0) > 4 && (
                      <span style={{ padding: "2px 7px", background: C.bg3, borderRadius: 4, fontSize: 11, color: C.muted }}>
                        +{member.permissions.length - 4} more
                      </span>
                    )}
                  </div>
                </div>

                {/* Last active */}
                <div style={{ fontSize: 12, color: C.muted, textAlign: "right", flexShrink: 0 }}>
                  {lastActiveLabel}
                </div>

                {/* Action buttons */}
                <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                  {isCEO && !isCEORole && !isOwn && (
                    <Btn icon={Edit2} size="sm" title="Edit permissions" onClick={() => setEditMember({ ...member })} />
                  )}
                  {canRemove && !isCEORole && !isOwn && (
                    <Btn icon={Trash2} size="sm" danger title="Remove" onClick={() => setConfirmRemove(member)} />
                  )}
                </div>
              </div>
            );
          })
        )}
      </Section>

      {/* ── Add Member Modal ── */}
      <Modal
        open={showAdd}
        onClose={closeAddModal}
        title="Add Team Member"
        width={560}
        footer={
          <>
            <Btn label="Cancel" onClick={closeAddModal} />
            <Btn icon={UserPlus} label="Add Member" variant="primary" loading={adding} onClick={handleAdd} />
          </>
        }
      >
        {addError && <Alert type="error" message={addError} />}
        {userSearchError && <Alert type="error" message={`User search failed: ${userSearchError}`} />}

        {/* XA-ID info notice */}
        <div style={{ padding: "10px 14px", background: "rgba(132,204,22,0.06)", border: "1px solid rgba(132,204,22,0.18)", borderRadius: 10, marginBottom: 16, display: "flex", alignItems: "center", gap: 10 }}>
          <Shield size={14} style={{ color: "#a3e635", flexShrink: 0 }} />
          <div style={{ fontSize: 13, color: "#9ca3af" }}>
            A <span style={{ color: "#a3e635", fontWeight: 700 }}>Xeevia Admin ID (XA-##)</span> will be automatically assigned by the database when this member is added. IDs are sequential and permanent.
          </div>
        </div>

        <Field label="Find an existing user" hint="Search by name, username, or email.">
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: C.muted, marginBottom: 8 }}>
            <Search size={15} />
            <Input
              value={userSearch}
              onChange={(event) => {
                setSelectedUser(null);
                setNewMember((member) => ({ ...member, userId: "", email: "" }));
                setUserSearch(event.target.value);
              }}
              placeholder="Search users…"
              aria-label="Search users to add to the admin team"
            />
          </div>
          {searchingUsers && <div style={{ color: C.muted, fontSize: 12, padding: "4px 0 8px" }}>Searching users…</div>}
          {availableUserResults.length > 0 && !newMember.userId && (
            <div style={{ maxHeight: 180, overflowY: "auto", border: `1px solid ${C.border}`, borderRadius: 8, marginBottom: 10 }}>
              {availableUserResults.map((user) => (
                <button
                  type="button"
                  key={user.id}
                  onClick={() => {
                    setSelectedUser(user);
                    setNewMember((member) => ({
                      ...member,
                      userId: user.id,
                      email: user.email || "",
                    }));
                    setUserResults([]);
                  }}
                  style={{ display: "block", width: "100%", padding: "9px 11px", border: 0, borderBottom: `1px solid ${C.border}`, background: "transparent", color: C.text, textAlign: "left", cursor: "pointer" }}
                >
                  <span style={{ display: "block", fontSize: 13, fontWeight: 700 }}>{user.full_name || user.username || "Unnamed user"}</span>
                  <span style={{ display: "block", fontSize: 11, color: C.muted }}>
                    {user.username ? `@${user.username}` : user.email}
                    {user.username && user.email ? ` · ${user.email}` : ""}
                  </span>
                </button>
              ))}
            </div>
          )}
          {!searchingUsers && userSearch.trim().length >= 2 && !userSearchError && availableUserResults.length === 0 && !newMember.userId && (
            <div style={{ fontSize: 12, color: C.muted, padding: "4px 0 8px" }}>No eligible users found.</div>
          )}
        </Field>
        {selectedUser ? (
          <Field label="Selected account">
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 10, border: `1px solid ${C.accent}40`, borderRadius: 9, background: `${C.accent}08` }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: C.text, fontSize: 13, fontWeight: 700 }}>{selectedUser.full_name || selectedUser.username || "Unnamed user"}</div>
                <div style={{ color: C.muted, fontSize: 12 }}>{selectedUser.email || "No email on account"}</div>
              </div>
              <button type="button" onClick={() => {
                setSelectedUser(null);
                setNewMember((member) => ({ ...member, userId: "", email: "" }));
              }} aria-label="Clear selected user" style={{ border: 0, background: "transparent", color: C.muted, cursor: "pointer" }}>
                <X size={16} />
              </button>
            </div>
          </Field>
        ) : (
          <Field label="Or use an account email" required hint="The email must belong to an existing Xeevia account.">
            <Input
              value={newMember.email}
              onChange={(event) => setNewMember((member) => ({ ...member, userId: "", email: event.target.value }))}
              type="email"
              placeholder="admin@example.com"
            />
          </Field>
        )}
        <Field label="Role" required>
          <Select
            value={newMember.role}
            onChange={(e) => setNewMember({ ...newMember, role: e.target.value, permissions: [] })}
            options={ROLE_OPTIONS.filter((r) => r.value !== "super_admin" || isCEO)}
          />
          {ROLE_META[newMember.role] && (
            <div style={{ fontSize: 12, color: C.muted, marginTop: 5 }}>{ROLE_META[newMember.role].description}</div>
          )}
        </Field>
        <Field label="Custom Permissions Override" hint="Leave blank to use role defaults.">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 6, maxHeight: 220, overflowY: "auto" }}>
            {ALL_PERMISSIONS_LIST.map((p) => (
              <label key={p.id} style={{ display: "flex", alignItems: "center", gap: 7, padding: "7px 10px", background: C.bg3, border: `1px solid ${C.border2}`, borderRadius: 7, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={newMember.permissions.includes(p.id)}
                  onChange={(e) => {
                    const perms = e.target.checked
                      ? [...newMember.permissions, p.id]
                      : newMember.permissions.filter((x) => x !== p.id);
                    setNewMember({ ...newMember, permissions: perms });
                  }}
                  style={{ accentColor: C.accent }}
                />
                <span style={{ fontSize: 12, color: C.muted }}>{p.label}</span>
              </label>
            ))}
          </div>
        </Field>
      </Modal>

      {/* ── Edit Permissions Modal ── */}
      <Modal
        open={!!editMember}
        onClose={() => setEditMember(null)}
        title={
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span>Edit — {editMember?.full_name}</span>
            {editMember && <XABadge xaId={editMember.xa_id} size="sm" />}
          </div>
        }
        width={600}
        footer={
          <>
            <Btn label="Cancel" onClick={() => setEditMember(null)} />
            <Btn label="Save Changes" variant="primary" onClick={handleSaveEdit} />
          </>
        }
      >
        {editMember && (
          <div>
            {/* XA-ID display in edit modal */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: "rgba(132,204,22,0.04)", border: "1px solid rgba(132,204,22,0.12)", borderRadius: 10, marginBottom: 16 }}>
              <Shield size={13} style={{ color: "#a3e635" }} />
              <span style={{ fontSize: 13, color: "#9ca3af" }}>Permanent Xeevia Admin ID:</span>
              <XABadge xaId={editMember.xa_id} />
              <span style={{ fontSize: 12, color: C.muted, marginLeft: "auto" }}>This cannot be changed</span>
            </div>

            {isCEO && (
              <Field label="Role">
                <Select
                  value={editMember.role}
                  onChange={(e) => setEditMember({ ...editMember, role: e.target.value, permissions: ROLE_PERMISSIONS[e.target.value] || [] })}
                  options={ROLE_OPTIONS}
                />
              </Field>
            )}
            <Field label="Permissions">
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 6, maxHeight: 340, overflowY: "auto" }}>
                {ALL_PERMISSIONS_LIST.map((p) => (
                  <label key={p.id} style={{ display: "flex", alignItems: "center", gap: 7, padding: "8px 10px", background: editMember.permissions?.includes(p.id) ? `${C.accent}10` : C.bg3, border: `1px solid ${editMember.permissions?.includes(p.id) ? C.accent + "40" : C.border2}`, borderRadius: 7, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={editMember.permissions?.includes(p.id) || editMember.permissions?.includes("all")}
                      onChange={() => togglePerm(p.id)}
                      style={{ accentColor: C.accent }}
                    />
                    <span style={{ fontSize: 12, color: editMember.permissions?.includes(p.id) ? C.text : C.muted }}>
                      {p.label}
                    </span>
                  </label>
                ))}
              </div>
            </Field>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!confirmRemove}
        onClose={() => setConfirmRemove(null)}
        title="Remove Team Member"
        danger
        message={
          confirmRemove
            ? `Remove ${confirmRemove.full_name} (${confirmRemove.xa_id ? `XA-${String(confirmRemove.xa_id).padStart(2,"0")}` : "no XA-ID"}) from the admin team? Their XA-ID is preserved for if they are ever re-added.`
            : ""
        }
        confirmLabel="Remove"
        onConfirm={handleRemove}
      />
    </div>
  );
}

const DEFAULT_NOTIFICATION_AGENTS = [
  { id: "system",      name: "System",      icon: "⚙️" },
  { id: "maintenance", name: "Maintenance", icon: "🛠️" },
  { id: "wallet",      name: "Money",       icon: "💰" },
  { id: "social",      name: "Social",       icon: "💬" },
  { id: "community",   name: "Community",   icon: "🌐" },
];

function normalizeNotificationAgents(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === "string") {
    try { return JSON.parse(raw); } catch { return null; }
  }
  return null;
}

// ============================================================================
// CEO Panel
// ============================================================================
export function CEOPanel({ adminData, stats, teamMgmt, platformSettings }) {
  const { settings, update } = platformSettings;
  const [saving, setSaving]  = useState(false);
  const [alert, setAlert]    = useState(null);
  const [agents, setAgents]  = useState(() => normalizeNotificationAgents(settings.notification_agents) || DEFAULT_NOTIFICATION_AGENTS);

  useEffect(() => {
    const parsed = normalizeNotificationAgents(settings.notification_agents);
    setAgents(parsed || DEFAULT_NOTIFICATION_AGENTS);
  }, [settings.notification_agents]);

  const handleSave = async (key, value) => {
    setSaving(true);
    try {
      await update(key, value);
      setAlert({ type: "success", msg: "Platform setting updated." });
    } catch (e) {
      setAlert({ type: "error", msg: e.message });
    } finally {
      setSaving(false);
    }
  };

  const effectiveAgents = Array.isArray(agents) ? agents : DEFAULT_NOTIFICATION_AGENTS;

  const handleAgentFieldChange = (index, field, value) => {
    setAgents((current) => {
      const next = [...current];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleAddAgent = () => {
    setAgents((current) => [
      ...current,
      {
        id: `agent_${Date.now()}`,
        name: "New Agent",
        icon: "🔔",
      },
    ]);
  };

  const handleSaveAgents = async () => {
    setSaving(true);
    try {
      const payload = Array.isArray(agents) ? JSON.stringify(agents) : agents;
      await update("notification_agents", payload);
      setAlert({ type: "success", msg: "Notification agents saved." });
    } catch (e) {
      setAlert({ type: "error", msg: e.message });
    } finally {
      setSaving(false);
    }
  };

  const activeMembers = (teamMgmt.team || []).filter((m) => m.status === "active");
  const s = stats || {};

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
          <div style={{ width: 38, height: 38, borderRadius: 10, background: "linear-gradient(135deg, #f59e0b20, #d97706)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Crown size={20} color="#f59e0b" />
          </div>
          <h1 style={{ fontSize: 27, fontWeight: 800, color: C.text, margin: 0 }}>CEO Panel</h1>
        </div>
        <p style={{ color: C.muted, fontSize: 15 }}>Exclusive control panel. Highest-privilege operations only.</p>
      </div>

      {alert && <Alert type={alert.type} message={alert.msg} onClose={() => setAlert(null)} />}
      {teamMgmt.error && <Alert type="error" message={`Could not load the admin roster: ${teamMgmt.error}`} />}

      {/* Platform vitals */}
      <Section title="Platform Vitals" subtitle="Live snapshot">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12 }}>
          {[
            { label: "Total Users",       value: (s.totalUsers || 0).toLocaleString(), color: C.accent },
            { label: "Total Revenue",     value: `$${(s.totalRevenue || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: C.success },
            { label: "Revenue Today",     value: `$${(s.revenueToday || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: "#34d399" },
            { label: "Total XEV Circulating", value: (s.totalXEVCirculating || 0).toLocaleString(), color: "#f59e0b" },
          ].map((c) => (
            <div key={c.label} style={{ padding: "16px", background: `${c.color}10`, border: `1px solid ${c.color}25`, borderRadius: 12, textAlign: "center" }}>
              <div style={{ fontSize: 27, fontWeight: 900, color: c.color }}>{c.value}</div>
              <div style={{ fontSize: 13, color: C.muted, marginTop: 4 }}>{c.label}</div>
            </div>
          ))}
        </div>
      </Section>

      {/* Team breakdown with XA-IDs */}
      <Section title="Admin Team — XA Directory" subtitle="All active admins with their permanent IDs">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
          {Object.entries(ROLE_META).map(([key, role]) => {
            const members = activeMembers.filter((m) => m.role === key);
            return (
              <div key={key} style={{ padding: "14px 16px", background: C.bg3, border: `1px solid ${role.color}30`, borderRadius: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
                  <div style={{ width: 6, height: 6, borderRadius: "50%", background: role.color }} />
                  <span style={{ fontSize: 13, fontWeight: 700, color: role.color }}>{role.label}</span>
                  <span style={{ fontSize: 19, fontWeight: 800, color: C.text, marginLeft: "auto" }}>
                    {teamMgmt.error || (teamMgmt.loading && !teamMgmt.team.length) ? "—" : members.length}
                  </span>
                </div>
                {members.map((m) => (
                  <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, padding: "6px 8px", background: "rgba(255,255,255,0.02)", borderRadius: 7 }}>
                    <Avatar name={m.full_name} size={22} color={role.color} />
                    <span style={{ fontSize: 12, color: C.muted, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.full_name}</span>
                    <XABadge xaId={m.xa_id} size="sm" />
                  </div>
                ))}
                {members.length === 0 && (
                  <div style={{ fontSize: 12, color: C.muted, textAlign: "center", padding: "8px 0" }}>
                    {teamMgmt.error ? "Roster unavailable" : teamMgmt.loading ? "Loading…" : "No members"}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Section>

      {/* Platform configuration */}
      <Section title="Platform Configuration" subtitle="Global platform behaviour settings">
        <div style={{ display: "grid", gap: 10 }}>
          {[
            { key: "maintenance_mode",   label: "Maintenance Mode",    hint: "Blocks all non-admin logins" },
            { key: "new_registrations",  label: "New Registrations",   hint: "Toggle ability to create new accounts" },
            { key: "require_invite_code",label: "Require Invite Code", hint: "All new users must use an invite code" },
            { key: "paywall_enabled",    label: "Paywall Active",      hint: "Enforce payment before platform access" },
          ].map((setting) => {
            const currentVal = settings[setting.key];
            const isOn = currentVal === true || currentVal?.enabled === true;
            return (
              <div key={setting.key} style={{ display: "flex", alignItems: "center", gap: 16, padding: "14px 16px", background: C.bg3, border: `1px solid ${C.border}`, borderRadius: 10 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: C.text }}>{setting.label}</div>
                  <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>{setting.hint}</div>
                </div>
                <button
                  onClick={() => handleSave(setting.key, !isOn)}
                  disabled={saving}
                  style={{ width: 48, height: 26, borderRadius: 13, border: "none", cursor: "pointer", background: isOn ? C.accent : C.border2, position: "relative", transition: "background .2s" }}
                >
                  <div style={{ position: "absolute", top: 3, left: isOn ? 24 : 3, width: 20, height: 20, borderRadius: "50%", background: "#fff", transition: "left .2s" }} />
                </button>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Notification Agents" subtitle="Edit carrier names and icons for admin broadcasts">
        <div style={{ display: "grid", gap: 12 }}>
          <div style={{ color: C.muted, fontSize: 13, lineHeight: 1.6 }}>
            These agents are used in the admin notification sender. Change the display name or emoji icon for each channel.
          </div>
          {Array.isArray(effectiveAgents)
            ? effectiveAgents.map((agent, index) => (
              <div key={agent.id || index} style={{ display: "grid", gridTemplateColumns: "72px 1fr 1fr", gap: 10, alignItems: "center", padding: "12px 14px", background: C.bg3, border: `1px solid ${C.border}`, borderRadius: 10 }}>
                <div style={{ fontSize: 25, textAlign: "center" }}>{agent.icon || "🔔"}</div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.text }}>Name</div>
                  <Input
                    value={agent.name || ""}
                    onChange={(e) => handleAgentFieldChange(index, "name", e.target.value)}
                    placeholder="Agent name"
                  />
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.text }}>Icon</div>
                  <Input
                    value={agent.icon || ""}
                    onChange={(e) => handleAgentFieldChange(index, "icon", e.target.value)}
                    placeholder="Emoji or icon"
                  />
                </div>
              </div>
            ))
            : null}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Btn
              label="Add Agent"
              icon={UserPlus}
              size="sm"
              onClick={handleAddAgent}
            />
            <Btn
              label="Save Agents"
              icon={Save}
              size="sm"
              variant="primary"
              loading={saving}
              onClick={handleSaveAgents}
            />
          </div>
        </div>
      </Section>

      {/* Danger zone */}
      <Section title="⚠️ Danger Zone" subtitle="Irreversible operations — think twice">
        <div style={{ padding: "16px", background: `${C.danger}06`, border: `1px solid ${C.danger}25`, borderRadius: 10 }}>
          <div style={{ fontSize: 14, color: C.danger, fontWeight: 700, marginBottom: 12 }}>
            These operations affect all users and cannot be undone without database intervention.
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Btn label="Export All User Data" icon={Shield} danger onClick={() => alert("Export initiated. Check server logs.")} />
            <Btn label="Clear Rate Limits"    icon={RefreshCw} danger onClick={() => alert("Rate limits cleared.")} />
          </div>
        </div>
      </Section>
    </div>
  );
}