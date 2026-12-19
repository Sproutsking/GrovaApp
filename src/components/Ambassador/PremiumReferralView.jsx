import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Check, Copy, ExternalLink, Gift, RefreshCw, ShieldCheck, Users } from "lucide-react";
import { supabase } from "../../services/config/supabase";
import { useAuth } from "../Auth/AuthContext";
import { useJoinAmbassadorProgram } from "./useAmbassadorData";

const colors = {
  silver: "#cbd5e1",
  gold: "#fbbf24",
  diamond: "#67e8f9",
  accent: "#a3e635",
  muted: "#8b91a6",
};

const cardStyle = {
  background: "linear-gradient(145deg, #151725, #0d0f18)",
  border: "1px solid #25283a",
  borderRadius: 18,
  padding: 20,
};

function TierLabel({ tier }) {
  const color = colors[tier] || colors.muted;
  return <span style={{ color, textTransform: "capitalize", fontWeight: 800 }}>{tier || "None"}</span>;
}

export default function PremiumReferralView() {
  const { user, profile } = useAuth();
  const { join, joining } = useJoinAmbassadorProgram();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [proofUrls, setProofUrls] = useState({});
  const [proofNotes, setProofNotes] = useState({});
  const [tierProofUrl, setTierProofUrl] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    const { data: result, error: rpcError } = await supabase.rpc("get_my_premium_referral_status");
    if (rpcError) setError(rpcError.message);
    else setData(result);
    setLoading(false);
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const milestone = useMemo(() => {
    const progress = data?.progress;
    const tier = progress?.progress_tier;
    const target = Number(data?.tier_settings?.[tier]?.referrals || 0);
    return { tier, target, count: Number(progress?.progress_count || 0) };
  }, [data]);

  const handleJoin = async () => {
    setError("");
    try {
      await join(user.id, profile, { premiumOnly: true });
      await reload();
    } catch (joinError) {
      setError(joinError.message || "Could not join the referral program.");
    }
  };

  const copyLink = async () => {
    const url = new URL(data.invite_url, window.location.origin).toString();
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const submitMission = async (mission) => {
    setBusy(mission.id);
    setError("");
    setNotice("");
    const { error: rpcError } = await supabase.rpc("submit_ambassador_mission_claim", {
      p_mission_id: mission.id,
      p_proof_url: proofUrls[mission.id] || "",
      p_proof_note: proofNotes[mission.id] || "",
    });
    if (rpcError) setError(rpcError.message);
    else {
      setNotice("Proof submitted for review.");
      await reload();
    }
    setBusy("");
  };

  const submitTierProof = async (event) => {
    event.preventDefault();
    setBusy("tier-proof");
    setError("");
    setNotice("");
    const { error: rpcError } = await supabase.rpc("submit_premium_referral_tier_proof", {
      p_post_url: tierProofUrl,
    });
    if (rpcError) setError(rpcError.message);
    else {
      setTierProofUrl("");
      setNotice("Your X post is queued for review. Referrals for the next tier unlock after approval.");
      await reload();
    }
    setBusy("");
  };

  const shareUrl = data?.invite_url
    ? new URL(data.invite_url, window.location.origin).toString()
    : "";
  const xShareUrl = shareUrl
    ? `https://x.com/intent/post?text=${encodeURIComponent("Join me on Xeevia and earn Xeevia Premium with me:")}&url=${encodeURIComponent(shareUrl)}`
    : "";
  const progress = data?.progress;
  const progressPct = milestone.target
    ? Math.min(100, (milestone.count / milestone.target) * 100)
    : 0;

  return (
    <main style={{
      minHeight: "100vh", color: "#f4f5fb", background: "#080910",
      padding: "32px 18px 70px", fontFamily: "'DM Sans','Inter',system-ui,sans-serif",
    }}>
      <div style={{ maxWidth: 920, margin: "0 auto" }}>
        <header style={{ marginBottom: 24 }}>
          <div style={{ color: colors.accent, fontSize: 11, letterSpacing: 2, fontWeight: 900, textTransform: "uppercase" }}>
            Xeevia Premium Ambassador
          </div>
          <h1 style={{ fontSize: "clamp(28px, 5vw, 42px)", margin: "8px 0", letterSpacing: -1 }}>
            Refer. Complete missions. Earn Premium.
          </h1>
          <p style={{ color: colors.muted, margin: 0, lineHeight: 1.6 }}>
            Invite people who activate their accounts to unlock Silver, Gold, and Diamond premium boosts.
          </p>
        </header>

        {(error || notice) && (
          <div role="status" style={{
            ...cardStyle, marginBottom: 16, padding: "12px 16px",
            color: error ? "#fca5a5" : "#86efac", borderColor: error ? "#7f1d1d" : "#166534",
          }}>{error || notice}</div>
        )}

        {loading ? (
          <div style={cardStyle}>Loading your premium referral progress…</div>
        ) : !data?.invite_code ? (
          <section style={{ ...cardStyle, textAlign: "center", padding: 32 }}>
            <Users size={34} color={colors.accent} />
            <h2>Start your premium journey</h2>
            <p style={{ color: colors.muted, lineHeight: 1.6 }}>
              Join the program to get your unique referral link and track premium milestones.
            </p>
            <button type="button" onClick={handleJoin} disabled={joining} style={buttonStyle}>
              {joining ? "Joining…" : "Join Premium Referrals"}
            </button>
          </section>
        ) : (
          <>
            <section style={{ ...cardStyle, marginBottom: 16 }}>
              <div style={{ display: "flex", gap: 12, justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap" }}>
                <div>
                  <div style={{ color: colors.muted, fontSize: 12, marginBottom: 6 }}>YOUR REFERRAL LINK</div>
                  <div style={{ overflowWrap: "anywhere", color: "#e5e7eb", fontWeight: 700 }}>{shareUrl}</div>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" onClick={copyLink} style={buttonStyle}>
                    {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copied" : "Copy"}
                  </button>
                  <a href={xShareUrl} target="_blank" rel="noreferrer" style={{ ...buttonStyle, textDecoration: "none" }}>
                    <ArrowUpRight size={16} /> Share on X
                  </a>
                </div>
              </div>
            </section>

            <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 12, marginBottom: 16 }}>
              <div style={cardStyle}>
                <div style={{ color: colors.muted, fontSize: 12 }}>QUALIFIED REFERRALS</div>
                <div style={{ fontSize: 32, fontWeight: 900, marginTop: 6 }}>{data.referral_count || 0}</div>
                <div style={{ color: colors.muted, fontSize: 12 }}>Activated accounts attributed once</div>
              </div>
              <div style={cardStyle}>
                <div style={{ color: colors.muted, fontSize: 12 }}>CURRENT PREMIUM TIER</div>
                <div style={{ fontSize: 25, marginTop: 9 }}><TierLabel tier={progress?.current_tier} /></div>
                <div style={{ color: colors.muted, fontSize: 12 }}>
                  {progress?.gate_status === "proof_required" && "Post proof of this tier on X to unlock the next milestone."}
                  {progress?.gate_status === "proof_pending" && "Your tier proof is awaiting Admin review."}
                  {progress?.gate_status === "complete" && "You have completed all referral tiers."}
                  {progress?.gate_status === "open" && "Your next referral milestone is open."}
                </div>
              </div>
            </section>

            {progress?.reward_pending && (
              <div style={{ ...cardStyle, marginBottom: 16, borderColor: "#b45309", color: "#fcd34d" }}>
                Your milestone is complete. Its premium reward is pending CEO EP funding and will be retried automatically.
              </div>
            )}

            {progress?.gate_status === "open" && milestone.tier && (
              <section style={{ ...cardStyle, marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 10 }}>
                  <strong>Next milestone: <TierLabel tier={milestone.tier} /></strong>
                  <span>{milestone.count} / {milestone.target} referrals</span>
                </div>
                <div style={{ height: 8, background: "#242637", borderRadius: 10 }}>
                  <div style={{ width: `${progressPct}%`, height: "100%", borderRadius: 10, background: colors[milestone.tier] }} />
                </div>
                <p style={{ color: colors.muted, fontSize: 13, marginBottom: 0 }}>
                  Each referral counts once after account activation. Milestones: {["silver", "gold", "diamond"].map((tier) =>
                    `${tier[0].toUpperCase()}${tier.slice(1)} ${data.tier_settings?.[tier]?.referrals || "—"}`
                  ).join(" · ")}.
                </p>
              </section>
            )}

            {progress?.gate_status === "proof_required" && (
              <section style={{ ...cardStyle, marginBottom: 16 }}>
                <h2 style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 8 }}>
                  <ShieldCheck color={colors.accent} /> Unlock your next tier
                </h2>
                <p style={{ color: colors.muted, lineHeight: 1.6 }}>
                  Post a screenshot showing your {progress.current_tier} premium tier on X, then submit the public post link below. Admin approval opens referral progress for {progress.progress_tier}.
                </p>
                <form onSubmit={submitTierProof} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input aria-label="X post URL" type="url" required value={tierProofUrl}
                    onChange={(event) => setTierProofUrl(event.target.value)} placeholder="https://x.com/yourname/status/…"
                    style={inputStyle} />
                  <button type="submit" disabled={busy === "tier-proof"} style={buttonStyle}>
                    {busy === "tier-proof" ? "Submitting…" : "Submit X proof"}
                  </button>
                </form>
              </section>
            )}

            <section style={{ marginTop: 28 }}>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}><Gift color={colors.accent} /> Missions</h2>
              <p style={{ color: colors.muted, marginTop: -4 }}>Complete a mission and submit its proof link. Rewards are reviewed and funded from the CEO EP balance.</p>
              {!data.missions?.length ? (
                <div style={cardStyle}>No missions are available right now. Check back soon.</div>
              ) : (
                <div style={{ display: "grid", gap: 12 }}>
                  {data.missions.map((mission) => {
                    const claim = mission.claim;
                    return (
                      <article key={mission.id} style={cardStyle}>
                        <div style={{ display: "flex", gap: 10, justifyContent: "space-between", flexWrap: "wrap" }}>
                          <div>
                            <h3 style={{ margin: "0 0 6px" }}>{mission.title}</h3>
                            <div style={{ color: colors.muted, fontSize: 13, lineHeight: 1.6 }}>{mission.description}</div>
                          </div>
                          <span style={{ color: colors[mission.reward_tier], fontWeight: 800 }}>
                            {mission.reward_tier} · {mission.reward_days} days
                          </span>
                        </div>
                        {mission.proof_instructions && <p style={{ color: colors.muted, fontSize: 12 }}>Proof: {mission.proof_instructions}</p>}
                        {claim?.status === "pending" || claim?.status === "approved" ? (
                          <div style={{ marginTop: 12, color: claim.status === "approved" ? "#86efac" : "#fcd34d" }}>
                            Submission {claim.status}{claim.review_note ? ` · ${claim.review_note}` : ""}
                          </div>
                        ) : (
                          <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
                            <input aria-label={`${mission.title} proof URL`} type="url" value={proofUrls[mission.id] || ""}
                              onChange={(event) => setProofUrls((value) => ({ ...value, [mission.id]: event.target.value }))}
                              placeholder="https://… proof link" style={inputStyle} />
                            <input aria-label={`${mission.title} proof note`} value={proofNotes[mission.id] || ""}
                              onChange={(event) => setProofNotes((value) => ({ ...value, [mission.id]: event.target.value }))}
                              placeholder="Optional note for the reviewer" style={inputStyle} />
                            <button type="button" disabled={busy === mission.id} onClick={() => submitMission(mission)} style={buttonStyle}>
                              {busy === mission.id ? "Submitting…" : "Submit mission proof"}
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {data.tier_proofs?.length > 0 && (
              <section style={{ marginTop: 26 }}>
                <h2>Your X tier-proof history</h2>
                <div style={{ display: "grid", gap: 8 }}>
                  {data.tier_proofs.map((proof) => (
                    <div key={proof.id} style={{ ...cardStyle, padding: 14, display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <span>{proof.shown_tier} → {proof.next_tier}</span>
                      <a href={proof.post_url} target="_blank" rel="noreferrer" style={{ color: colors.accent }}>
                        Open X post <ExternalLink size={13} />
                      </a>
                      <span style={{ color: proof.status === "approved" ? "#86efac" : proof.status === "rejected" ? "#fca5a5" : "#fcd34d" }}>
                        {proof.status}{proof.review_note ? ` · ${proof.review_note}` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
        {data && (
          <button type="button" onClick={reload} style={{ ...buttonStyle, marginTop: 22 }}><RefreshCw size={15} /> Refresh progress</button>
        )}
      </div>
    </main>
  );
}

const buttonStyle = {
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7,
  border: "1px solid #52632d", borderRadius: 10, padding: "10px 14px",
  background: "#a3e635", color: "#10140a", fontWeight: 800, cursor: "pointer",
};

const inputStyle = {
  minWidth: 220, flex: 1, border: "1px solid #34374a", borderRadius: 9,
  padding: "10px 12px", background: "#090a11", color: "#f4f5fb",
};
