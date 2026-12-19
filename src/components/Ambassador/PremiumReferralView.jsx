import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Award,
  Check,
  Copy,
  ExternalLink,
  Gift,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { supabase } from "../../services/config/supabase";
import { useAuth } from "../Auth/AuthContext";
import { useJoinAmbassadorProgram } from "./useAmbassadorData";
import "./PremiumReferralView.css";

function TierLabel({ tier }) {
  return <span className={`pa-tier-name${tier ? ` pa-tier-${tier}` : ""}`}>{tier || "None"}</span>;
}

function formatAwardDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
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
    try {
      const { data: result, error: rpcError } = await supabase.rpc("get_my_premium_referral_status");
      if (rpcError) setError(rpcError.message);
      else setData(result);
    } catch (loadError) {
      setError(loadError.message || "Could not load your premium referral progress.");
    } finally {
      setLoading(false);
    }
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
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch (copyError) {
      setError(copyError.message || "Could not copy your referral link.");
    }
  };

  const submitMission = async (mission) => {
    setBusy(mission.id);
    setError("");
    setNotice("");
    try {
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
    } catch (submitError) {
      setError(submitError.message || "Could not submit mission proof.");
    } finally {
      setBusy("");
    }
  };

  const submitTierProof = async (event) => {
    event.preventDefault();
    setBusy("tier-proof");
    setError("");
    setNotice("");
    try {
      const { error: rpcError } = await supabase.rpc("submit_premium_referral_tier_proof", {
        p_post_url: tierProofUrl,
      });
      if (rpcError) setError(rpcError.message);
      else {
        setTierProofUrl("");
        setNotice("Your X post is queued for review. Referrals for the next tier unlock after approval.");
        await reload();
      }
    } catch (submitError) {
      setError(submitError.message || "Could not submit your X proof.");
    } finally {
      setBusy("");
    }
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
    <main className="premium-ambassador">
      <div className="pa-shell">
        <header className="pa-hero">
          <div className="pa-kicker"><span className="pa-live-dot" /> XEEVIA / AMBASSADOR PROGRAM</div>
          <h1>Refer. Complete missions. Earn Premium.</h1>
          <p className="pa-hero-copy">
            Invite people who activate their accounts to unlock Silver, Gold, and Diamond premium boosts.
          </p>
          <div className="pa-tier-rail" aria-label="Premium referral tiers">
            <span className="pa-tier-step" data-tier="silver">Silver</span>
            <span className="pa-tier-step" data-tier="gold">Gold</span>
            <span className="pa-tier-step" data-tier="diamond">Diamond</span>
          </div>
        </header>

        {error && <div className="pa-alert pa-alert-error" role="alert">{error}</div>}
        {notice && <div className="pa-alert pa-alert-success" role="status">{notice}</div>}

        {loading ? (
          <div className="pa-panel pa-loading" role="status">Loading your premium referral progress…</div>
        ) : !data?.invite_code ? (
          <section className="pa-panel pa-join">
            <Users className="pa-join-icon" size={32} aria-hidden="true" />
            <h2>Start your premium journey</h2>
            <p>Join the program to get your unique referral link and track premium milestones.</p>
            <button className="pa-button pa-button-primary" type="button" onClick={handleJoin} disabled={joining}>
              {joining ? "Joining…" : "Join Premium Referrals"}
            </button>
          </section>
        ) : (
          <>
            <section className="pa-panel pa-invite" aria-label="Your referral link">
              <div>
                <div className="pa-label">Your referral link</div>
                <div className="pa-link">{shareUrl}</div>
              </div>
              <div className="pa-actions">
                <button className="pa-button" type="button" onClick={copyLink}>
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? "Copied" : "Copy link"}
                </button>
                <a className="pa-button pa-button-primary" href={xShareUrl} target="_blank" rel="noreferrer">
                  <ArrowUpRight size={15} /> Share on X
                </a>
              </div>
            </section>

            <section className="pa-stats" aria-label="Referral summary">
              <div className="pa-panel pa-stat">
                <div className="pa-label">Qualified referrals</div>
                <div className="pa-stat-value">{data.referral_count || 0}</div>
                <div className="pa-stat-copy">Activated accounts attributed once</div>
              </div>
              <div className="pa-panel pa-stat">
                <div className="pa-label">Current premium tier</div>
                <div className="pa-stat-value pa-stat-tier"><TierLabel tier={progress?.current_tier} /></div>
                <div className="pa-stat-copy">
                  {progress?.gate_status === "proof_required" && "Post proof of this tier on X to unlock the next milestone."}
                  {progress?.gate_status === "proof_pending" && "Your tier proof is awaiting Admin review."}
                  {progress?.gate_status === "complete" && "You have completed all referral tiers."}
                  {progress?.gate_status === "open" && "Your next referral milestone is open."}
                </div>
              </div>
              <div className="pa-panel pa-stat">
                <div className="pa-label">Next reward</div>
                <div className="pa-stat-value pa-stat-tier">
                  {progress?.gate_status === "complete" ? "Complete" : <TierLabel tier={milestone.tier || progress?.progress_tier} />}
                </div>
                <div className="pa-stat-copy">
                  {progress?.gate_status === "complete"
                    ? "All configured referral tiers earned"
                    : `${data.tier_settings?.[milestone.tier || progress?.progress_tier]?.reward_days || "—"} days of Premium`}
                </div>
              </div>
            </section>

            {progress?.reward_pending && (
              <div className="pa-alert" role="status">
                Your milestone is complete. Its premium reward is pending CEO EP funding and will be retried automatically.
              </div>
            )}

            {progress?.gate_status === "open" && milestone.tier && (
              <section className="pa-panel pa-milestone pa-cornered" aria-label="Next referral milestone">
                <div className="pa-milestone-top">
                  <div>
                    <div className="pa-label">Current target</div>
                    <strong>Next milestone: <TierLabel tier={milestone.tier} /></strong>
                  </div>
                  <span className="pa-milestone-count">{milestone.count} / {milestone.target} referrals</span>
                </div>
                <div
                  className="pa-progress-track"
                  role="progressbar"
                  aria-label={`${milestone.tier} referral progress`}
                  aria-valuemin={0}
                  aria-valuemax={Math.max(milestone.target, 1)}
                  aria-valuenow={Math.min(milestone.count, Math.max(milestone.target, 1))}
                >
                  <div className="pa-progress-fill" style={{ width: `${progressPct}%` }} />
                </div>
                <p className="pa-milestone-note">
                  Each referral counts once after account activation. Milestones: {["silver", "gold", "diamond"].map((tier) =>
                    `${tier[0].toUpperCase()}${tier.slice(1)} ${data.tier_settings?.[tier]?.referrals || "—"}`
                  ).join(" · ")}.
                </p>
              </section>
            )}

            {progress?.gate_status === "proof_required" && (
              <section className="pa-panel pa-proof-panel">
                <h2><ShieldCheck size={19} aria-hidden="true" /> Unlock your next tier</h2>
                <p>
                  Post a screenshot showing your {progress.current_tier} premium tier on X, then submit the public post link below.
                  Admin approval opens referral progress for {progress.progress_tier}.
                </p>
                <form className="pa-proof-form" onSubmit={submitTierProof}>
                  <input
                    className="pa-input"
                    aria-label="X post URL"
                    type="url"
                    required
                    value={tierProofUrl}
                    onChange={(event) => setTierProofUrl(event.target.value)}
                    placeholder="https://x.com/yourname/status/…"
                  />
                  <button className="pa-button pa-button-primary" type="submit" disabled={busy === "tier-proof"}>
                    {busy === "tier-proof" ? "Submitting…" : "Submit X proof"}
                  </button>
                </form>
              </section>
            )}

            <section className="pa-section">
              <div className="pa-section-heading">
                <span className="pa-section-icon"><Target size={17} aria-hidden="true" /></span>
                <div>
                  <span className="pa-section-index">01 / ACTIONS</span>
                  <h2>Ambassador missions</h2>
                </div>
              </div>
              <p className="pa-section-copy">
                Complete a mission and submit its proof link. Rewards are reviewed and funded from the CEO EP balance.
              </p>
              {!data.missions?.length ? (
                <div className="pa-panel pa-empty">
                  <span className="pa-empty-icon"><Gift size={17} aria-hidden="true" /></span>
                  <div><strong>No missions are live</strong>Check back soon for new ways to earn Premium.</div>
                </div>
              ) : (
                <div className="pa-mission-list">
                  {data.missions.map((mission) => {
                    const claim = mission.claim;
                    return (
                      <article className="pa-panel pa-mission" data-tier={mission.reward_tier} key={mission.id}>
                        <div className="pa-mission-top">
                          <div>
                            <h3>{mission.title}</h3>
                            <div className="pa-mission-description">{mission.description}</div>
                          </div>
                          <span className="pa-reward-chip" data-tier={mission.reward_tier}>
                            <Sparkles size={12} aria-hidden="true" />
                            {mission.reward_tier} · {mission.reward_days} days
                          </span>
                        </div>
                        {mission.proof_instructions && (
                          <p className="pa-proof-instructions">Proof: {mission.proof_instructions}</p>
                        )}
                        {claim?.status === "pending" || claim?.status === "approved" ? (
                          <div className="pa-proof-instructions" role="status">
                            Submission {claim.status}{claim.review_note ? ` · ${claim.review_note}` : ""}
                          </div>
                        ) : (
                          <div className="pa-form">
                            <input
                              className="pa-input"
                              aria-label={`${mission.title} proof URL`}
                              type="url"
                              value={proofUrls[mission.id] || ""}
                              onChange={(event) => setProofUrls((value) => ({ ...value, [mission.id]: event.target.value }))}
                              placeholder="https://… proof link"
                            />
                            <input
                              className="pa-input"
                              aria-label={`${mission.title} proof note`}
                              value={proofNotes[mission.id] || ""}
                              onChange={(event) => setProofNotes((value) => ({ ...value, [mission.id]: event.target.value }))}
                              placeholder="Optional note for the reviewer"
                            />
                            <div>
                              <button
                                className="pa-button"
                                type="button"
                                disabled={busy === mission.id}
                                onClick={() => submitMission(mission)}
                              >
                                {busy === mission.id ? "Submitting…" : "Submit mission proof"}
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {data.awards?.length > 0 && (
              <section className="pa-section">
                <div className="pa-section-heading">
                  <span className="pa-section-icon"><Award size={17} aria-hidden="true" /></span>
                  <div>
                    <span className="pa-section-index">02 / REWARDS</span>
                    <h2>Premium earned</h2>
                  </div>
                </div>
                <p className="pa-section-copy">Your awarded Premium boosts and the EP value used to fund them.</p>
                <div className="pa-reward-list">
                  {data.awards.map((award) => (
                    <article className="pa-panel pa-earned" key={award.id}>
                      <span className="pa-earned-icon"><Award size={16} aria-hidden="true" /></span>
                      <div className="pa-earned-main">
                        <div className="pa-earned-title">{award.award_tier} Premium · {award.reward_days} days</div>
                        <div className="pa-earned-meta">
                          {award.source === "mission" ? "Mission reward" : "Referral milestone"}
                          {" · "}{formatAwardDate(award.created_at)}
                          {" · "}{Number(award.ep_cost).toLocaleString()} EP funded
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {data.tier_proofs?.length > 0 && (
              <section className="pa-section">
                <div className="pa-section-heading">
                  <span className="pa-section-icon"><ShieldCheck size={17} aria-hidden="true" /></span>
                  <div>
                    <span className="pa-section-index">03 / REVIEW</span>
                    <h2>Your X tier-proof history</h2>
                  </div>
                </div>
                <div className="pa-proof-history">
                  {data.tier_proofs.map((proof) => (
                    <div className="pa-panel pa-proof-history-row" key={proof.id}>
                      <span>{proof.shown_tier} → {proof.next_tier}</span>
                      <a href={proof.post_url} target="_blank" rel="noreferrer">
                        Open X post <ExternalLink size={13} aria-hidden="true" />
                      </a>
                      <span className="pa-status-chip" data-status={proof.status}>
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
          <button className="pa-button pa-refresh" type="button" onClick={reload} disabled={loading}>
            <RefreshCw size={14} aria-hidden="true" /> {loading ? "Refreshing…" : "Refresh progress"}
          </button>
        )}
      </div>
    </main>
  );
}
