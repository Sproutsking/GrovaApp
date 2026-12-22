import React, { useCallback, useEffect, useState } from "react";
import { Check, Edit3, Plus, RefreshCw, Save, X } from "lucide-react";
import { supabase } from "../../../services/config/supabase";
import { C } from "../AdminUI.jsx";
import { notifyAdminAction, notifyAdminActionFailed } from "../../../contexts/ToastContext";

const tiers = ["silver", "gold", "diamond"];
const card = { background: "#0f0f0f", border: "1px solid #1d1d1d", borderRadius: 14, padding: 18 };
const input = {
  width: "100%", boxSizing: "border-box", padding: "9px 11px", borderRadius: 8,
  border: "1px solid #292929", background: "#090909", color: C.text, font: "inherit",
};

function ActionButton({ children, onClick, disabled, quiet = false, type = "button" }) {
  return <button type={type} onClick={onClick} disabled={disabled} style={{
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
    padding: "8px 11px", borderRadius: 8, cursor: disabled ? "wait" : "pointer",
    border: `1px solid ${quiet ? "#303030" : `${C.accent}55`}`,
    background: quiet ? "transparent" : `${C.accent}12`,
    color: quiet ? C.muted : C.accent, fontWeight: 700, fontSize: 12, fontFamily: "inherit",
  }}>{children}</button>;
}

export default function PremiumReferralAdmin({ adminData }) {
  const isCEO = adminData?.role === "ceo_owner";
  const [config, setConfig] = useState(null);
  const [claims, setClaims] = useState([]);
  const [tierProofs, setTierProofs] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState("");
  const [tierRules, setTierRules] = useState({
    silver: { referrals: 3, days: 30 },
    gold: { referrals: 10, days: 30 },
    diamond: { referrals: 25, days: 30 },
  });
  const [creditLimit, setCreditLimit] = useState(25000);
  const [mission, setMission] = useState({
    id: null, title: "", description: "", proofInstructions: "",
    rewardTier: "silver", rewardDays: 30, isActive: true,
  });

  const reload = useCallback(async () => {
    setError("");
    try {
      const [configResult, claimResult, proofResult] = await Promise.all([
        supabase.rpc("get_ambassador_program_config"),
        supabase.from("ambassador_mission_claims")
          .select("id,mission_id,user_id,proof_url,proof_note,status,created_at,ambassador_missions(title,reward_tier,reward_days)")
          .order("created_at", { ascending: false }).limit(100),
        supabase.from("premium_referral_proofs")
          .select("id,user_id,shown_tier,next_tier,post_url,status,created_at")
          .order("created_at", { ascending: false }).limit(100),
      ]);
      const firstError = configResult.error || claimResult.error || proofResult.error;
      if (firstError) {
        setError(firstError.message);
        return;
      }
      const nextConfig = configResult.data;
      setConfig(nextConfig);
      setTierRules(nextConfig.tier_settings);
      setClaims(claimResult.data || []);
      setTierProofs(proofResult.data || []);
    } catch (loadError) {
      setError(loadError.message || "Could not load premium referral settings.");
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const saveSettings = async (event) => {
    event.preventDefault();
    setBusy("settings");
    setError("");
    setNotice("");
    try {
      const { error: rpcError } = isCEO
        ? await supabase.rpc("admin_set_ambassador_program_settings", {
          p_active_model: "premium_referral",
          p_tier_settings: tierRules,
          p_ceo_ep_credit_limit: Number(creditLimit),
        })
        : await supabase.rpc("admin_set_premium_referral_tiers", {
          p_tier_settings: tierRules,
        });
      if (rpcError) {
        setError(rpcError.message);
        notifyAdminActionFailed(rpcError, "Could not save referral settings");
      } else {
        setNotice("Premium referral milestones saved.");
        notifyAdminAction("success", "Referral settings saved", "Premium referral milestones were updated.");
        await reload();
      }
    } catch (saveError) {
      notifyAdminActionFailed(saveError, "Could not save referral settings");
      setError(saveError.message || "Could not save premium referral milestones.");
    } finally {
      setBusy("");
    }
  };

  const saveMission = async (event) => {
    event.preventDefault();
    setBusy("mission");
    setError("");
    setNotice("");
    try {
      const { error: rpcError } = await supabase.rpc("admin_save_ambassador_mission", {
        p_id: mission.id,
        p_title: mission.title,
        p_description: mission.description,
        p_proof_instructions: mission.proofInstructions,
        p_reward_tier: mission.rewardTier,
        p_reward_days: Number(mission.rewardDays),
        p_is_active: mission.isActive,
      });
      if (rpcError) {
        setError(rpcError.message);
        notifyAdminActionFailed(rpcError, "Could not save referral mission");
      } else {
        setNotice(mission.id ? "Mission updated." : "Mission created.");
        notifyAdminAction("success", mission.id ? "Mission updated" : "Mission created", "The referral mission was saved.");
        setMission({
          id: null, title: "", description: "", proofInstructions: "",
          rewardTier: "silver", rewardDays: 30, isActive: true,
        });
        await reload();
      }
    } catch (saveError) {
      notifyAdminActionFailed(saveError, "Could not save referral mission");
      setError(saveError.message || "Could not save the referral mission.");
    } finally {
      setBusy("");
    }
  };

  const review = async (kind, id, approve) => {
    const key = `${kind}:${id}`;
    setBusy(key);
    setError("");
    setNotice("");
    const rpc = kind === "mission"
      ? "admin_review_ambassador_mission_claim"
      : "admin_review_premium_referral_proof";
    const params = kind === "mission"
      ? { p_claim_id: id, p_approve: approve, p_note: "" }
      : { p_proof_id: id, p_approve: approve, p_note: "" };
    try {
      const { error: rpcError } = await supabase.rpc(rpc, params);
      if (rpcError) {
        setError(rpcError.message);
        notifyAdminActionFailed(rpcError, "Could not review referral submission");
      } else {
        setNotice(`${kind === "mission" ? "Mission submission" : "Tier proof"} ${approve ? "approved and funded" : "rejected"}.`);
        notifyAdminAction(
          "success",
          approve ? "Submission approved" : "Submission rejected",
          `${kind === "mission" ? "Mission submission" : "Tier proof"} ${approve ? "approved and funded" : "rejected"}.`,
        );
        await reload();
      }
    } catch (reviewError) {
      notifyAdminActionFailed(reviewError, "Could not review referral submission");
      setError(reviewError.message || "Could not review the referral submission.");
    } finally {
      setBusy("");
    }
  };

  const startEditingMission = (item) => setMission({
    id: item.id,
    title: item.title,
    description: item.description,
    proofInstructions: item.proof_instructions || "",
    rewardTier: item.reward_tier,
    rewardDays: item.reward_days,
    isActive: item.is_active,
  });

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {(error || notice) && <div role="status" style={{
        ...card, padding: "11px 14px", color: error ? C.danger : C.success,
        borderColor: error ? `${C.danger}44` : `${C.success}44`,
      }}>{error || notice}</div>}

      <section style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div>
            <h3 style={{ margin: "0 0 5px", color: C.text }}>Premium referral milestones</h3>
            <div style={{ color: C.muted, fontSize: 12 }}>Set the active referral counts and boost duration for each premium level.</div>
          </div>
          <ActionButton quiet onClick={reload}><RefreshCw size={13} /> Refresh</ActionButton>
        </div>
        <form onSubmit={saveSettings}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12, margin: "18px 0" }}>
            {isCEO && (
              <label style={{ color: C.muted, fontSize: 12 }}>CEO-only EP credit ceiling (max debt)
                <input type="number" min="0" max="25000" step="1" value={creditLimit}
                  onChange={(event) => setCreditLimit(event.target.value)} style={{ ...input, marginTop: 6 }} />
              </label>
            )}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
            {tiers.map((tier) => (
              <div key={tier} style={{ border: "1px solid #242424", borderRadius: 10, padding: 12 }}>
                <div style={{ color: C.text, textTransform: "capitalize", fontWeight: 800, marginBottom: 8 }}>{tier} milestone</div>
                <label style={{ color: C.muted, fontSize: 11 }}>Activated referrals
                  <input type="number" required min="1" max="100000" value={tierRules?.[tier]?.referrals ?? ""}
                    onChange={(event) => setTierRules((value) => ({ ...value, [tier]: { ...value[tier], referrals: Number(event.target.value) } }))}
                    style={{ ...input, marginTop: 5 }} />
                </label>
                <label style={{ display: "block", color: C.muted, fontSize: 11, marginTop: 8 }}>Premium boost days
                  <input type="number" required min="1" max="3650" value={tierRules?.[tier]?.days ?? ""}
                    onChange={(event) => setTierRules((value) => ({ ...value, [tier]: { ...value[tier], days: Number(event.target.value) } }))}
                    style={{ ...input, marginTop: 5 }} />
                </label>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 14 }}>
            <div style={{ color: C.muted, fontSize: 11 }}>
              Referral rewards remain separate from commissions and debit CEO EP at 100 EP per USD.
              {isCEO && <> They stop at the credit ceiling (max 25,000 EP / $250).</>}
            </div>
            <ActionButton type="submit" disabled={busy === "settings" || !config}><Save size={13} /> {busy === "settings" ? "Saving…" : "Save milestones"}</ActionButton>
          </div>
        </form>
      </section>

      <section style={{ ...card, display: "grid", gridTemplateColumns: "minmax(240px, .8fr) minmax(300px, 1.2fr)", gap: 20 }}>
        <form onSubmit={saveMission} style={{ display: "grid", alignContent: "start", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h3 style={{ margin: 0, color: C.text }}>{mission.id ? "Edit mission" : "Create a mission"}</h3>
            {mission.id && <ActionButton quiet onClick={() => setMission({
              id: null, title: "", description: "", proofInstructions: "",
              rewardTier: "silver", rewardDays: 30, isActive: true,
            })}><X size={13} /> Cancel</ActionButton>}
          </div>
          <input required minLength="3" maxLength="100" placeholder="Mission title" value={mission.title}
            onChange={(event) => setMission({ ...mission, title: event.target.value })} style={input} />
          <textarea required minLength="3" maxLength="1000" rows={3} placeholder="What should users do?"
            value={mission.description} onChange={(event) => setMission({ ...mission, description: event.target.value })}
            style={{ ...input, resize: "vertical" }} />
          <textarea maxLength="1000" rows={2} placeholder="What proof should they provide?"
            value={mission.proofInstructions} onChange={(event) => setMission({ ...mission, proofInstructions: event.target.value })}
            style={{ ...input, resize: "vertical" }} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <select value={mission.rewardTier} onChange={(event) => setMission({ ...mission, rewardTier: event.target.value })} style={input}>
              {tiers.map((tier) => <option key={tier} value={tier}>{tier}</option>)}
            </select>
            <input type="number" min="1" max="3650" required value={mission.rewardDays}
              onChange={(event) => setMission({ ...mission, rewardDays: event.target.value })} style={input} aria-label="Reward duration in days" />
          </div>
          <label style={{ color: C.muted, fontSize: 12, display: "flex", gap: 8, alignItems: "center" }}>
            <input type="checkbox" checked={mission.isActive} onChange={(event) => setMission({ ...mission, isActive: event.target.checked })} />
            Active and available to users
          </label>
          <ActionButton type="submit" disabled={busy === "mission"}><Plus size={13} /> {busy === "mission" ? "Saving…" : mission.id ? "Update mission" : "Create mission"}</ActionButton>
        </form>
        <div>
          <h3 style={{ margin: "0 0 10px", color: C.text }}>Configured missions</h3>
          <div style={{ display: "grid", gap: 8 }}>
            {(config?.missions || []).map((item) => (
              <div key={item.id} style={{ padding: 10, border: "1px solid #242424", borderRadius: 9, display: "flex", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 700, color: C.text }}>{item.title} {!item.is_active && <span style={{ color: C.danger }}>(inactive)</span>}</div>
                  <div style={{ color: C.muted, fontSize: 11 }}>{item.reward_tier} · {item.reward_days} days</div>
                </div>
                <ActionButton quiet onClick={() => startEditingMission(item)}><Edit3 size={12} /> Edit</ActionButton>
              </div>
            ))}
            {!config?.missions?.length && <div style={{ color: C.muted, fontSize: 12 }}>No missions configured.</div>}
          </div>
        </div>
      </section>

      <section style={card}>
        <h3 style={{ color: C.text, marginTop: 0 }}>Review mission proofs</h3>
        <ReviewQueue items={claims.filter((item) => item.status === "pending")} kind="mission" busy={busy} onReview={review} />
      </section>

      <section style={card}>
        <h3 style={{ color: C.text, marginTop: 0 }}>Review tier-gate X posts</h3>
        <ReviewQueue items={tierProofs.filter((item) => item.status === "pending")} kind="tier" busy={busy} onReview={review} />
      </section>
    </div>
  );
}

function ReviewQueue({ items, kind, busy, onReview }) {
  if (!items.length) return <div style={{ color: C.muted, fontSize: 12 }}>No pending submissions.</div>;
  return <div style={{ display: "grid", gap: 8 }}>
    {items.map((item) => (
      <div key={item.id} style={{ borderTop: "1px solid #222", paddingTop: 10, display: "grid", gridTemplateColumns: "minmax(150px, 1fr) minmax(150px, 1fr) auto", gap: 12, alignItems: "center" }}>
        <div style={{ color: C.text, fontSize: 12 }}>
          <div>{kind === "mission" ? item.ambassador_missions?.title || "Mission" : `${item.shown_tier} → ${item.next_tier} tier proof`}</div>
          <div style={{ color: C.muted, fontSize: 10, marginTop: 3 }}>User {item.user_id} · {new Date(item.created_at).toLocaleDateString()}</div>
        </div>
        <a href={item.proof_url || item.post_url} target="_blank" rel="noreferrer" style={{ color: C.accent, overflowWrap: "anywhere", fontSize: 11 }}>
          {item.proof_url || item.post_url}
        </a>
        <div style={{ display: "flex", gap: 6 }}>
          <ActionButton disabled={busy === `${kind === "mission" ? "mission" : "tier"}:${item.id}`}
            onClick={() => onReview(kind === "mission" ? "mission" : "tier", item.id, true)}><Check size={12} /> Approve</ActionButton>
          <ActionButton quiet disabled={busy === `${kind === "mission" ? "mission" : "tier"}:${item.id}`}
            onClick={() => onReview(kind === "mission" ? "mission" : "tier", item.id, false)}><X size={12} /> Reject</ActionButton>
        </div>
      </div>
    ))}
  </div>;
}
