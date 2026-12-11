import React, { useMemo, useState } from "react";
import ReactDOM from "react-dom";
import {
  Activity, ArrowLeft, ArrowUpRight, Eye, Heart, MessageCircle, Share2,
  ShieldCheck, Users, X,
} from "lucide-react";

const SOCIAL_PROVIDERS = new Set([
  "x", "twitter", "facebook", "instagram", "linkedin", "tiktok", "threads",
  "reddit", "youtube", "twitch", "kick", "telegram", "pinterest",
]);

const getSafeExternalUrl = (value) => {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};

const facebookEmbedUrl = (value) => {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["www.facebook.com", "m.facebook.com", "facebook.com"].includes(url.hostname)) return null;
    return `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(url.href)}&show_text=true&width=500`;
  } catch {
    return null;
  }
};

const interactionIcon = (interaction) => ({
  comment: MessageCircle,
  reply: MessageCircle,
  like: Heart,
  reaction: Heart,
  share: Share2,
  repost: Share2,
  mention: Users,
}[interaction] || Activity);

function EngagementSection({ engagement, onBack, onOpenXRC }) {
  const [stream, setStream] = useState(null);
  const [previewId, setPreviewId] = useState(null);
  const internal = engagement?.internal || [];
  const external = engagement?.external || [];
  const selectedItems = stream === "internal" ? internal : external;

  return (
    <section className="vdp-engagement">
      <div className="vdp-subnav">
        <button type="button" onClick={stream ? () => { setStream(null); setPreviewId(null); } : onBack}>
          <ArrowLeft size={14} /> {stream ? "Engagement" : "Evidence map"}
        </button>
        <span className="vdp-private"><ShieldCheck size={13} /> Private</span>
      </div>
      <h2>Engagement</h2>
      {!stream ? (
        <div className="vdp-engagement-grid">
          <button type="button" className="vdp-stream-card" onClick={() => setStream("internal")}>
            <Activity size={18} /><strong>Internal</strong><span>{internal.length}</span>
          </button>
          <button type="button" className="vdp-stream-card" onClick={() => setStream("external")}>
            <Eye size={18} /><strong>External</strong><span>{external.length}</span>
          </button>
        </div>
      ) : (
        <>
          <div className="vdp-stream-heading">
            <h3>{stream === "internal" ? "Internal" : "External"}</h3>
            <span>{selectedItems.length}</span>
          </div>
          {stream === "internal" && (
            <div className="vdp-private-note">Owner-only XERC records · {onOpenXRC && (
              <button type="button" onClick={() => onOpenXRC(null, "XRC Oracle")}>Ask Oracle</button>
            )}</div>
          )}
          {engagement?.error?.includes("Internal engagement") && stream === "internal" && (
            <div className="vdp-inline-error" role="alert">Internal engagement could not be loaded: {engagement.error}</div>
          )}
          {selectedItems.length === 0 ? (
            <div className="vdp-empty" role="status">No {stream} engagement records.</div>
          ) : stream === "internal" ? (
            <div className="vdp-event-list">
              {internal.map((event) => (
                <article className="vdp-event-row" key={event.id}>
                  <strong>{event.label}</strong><span>{event.direction}</span><time>{event.date}</time>
                </article>
              ))}
            </div>
          ) : (
            <div className="vdp-event-list">
              {external.map((item) => {
                const Icon = interactionIcon(item.interaction);
                const embedUrl = facebookEmbedUrl(item.postUrl);
                const previewOpen = previewId === item.id;
                return (
                  <article className="vdp-external-row" key={item.id}>
                    <div className="vdp-external-title"><Icon size={16} /><strong>{item.title}</strong><span>{item.provider}</span></div>
                    <time>{item.date}</time>
                    {item.text && <p>{item.text}</p>}
                    {item.postUrl && (
                      <div className="vdp-external-actions">
                        <button type="button" onClick={() => setPreviewId(previewOpen ? null : item.id)}>
                          <Eye size={13} /> {previewOpen ? "Close preview" : "Preview post"}
                        </button>
                        <a href={item.postUrl} target="_blank" rel="noopener noreferrer">Go to post <ArrowUpRight size={13} /></a>
                      </div>
                    )}
                    {previewOpen && (
                      <div className="vdp-post-preview">
                        {embedUrl
                          ? <iframe title={`${item.provider} post preview`} src={embedUrl} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups" />
                          : <span>Preview unavailable for this source.</span>}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function ManagePublicSection({ items, loading, error, onBack, onVisibilityChange }) {
  const [savingKey, setSavingKey] = useState(null);
  const [saveError, setSaveError] = useState("");
  const groups = [
    ["Records", items.filter((item) => item.kind === "record")],
    ["Evidence", items.filter((item) => item.kind === "evidence")],
    ["Identities", items.filter((item) => item.kind === "identity")],
    ["Links", items.filter((item) => item.kind === "link")],
  ].filter(([, rows]) => rows.length);

  const toggle = async (item) => {
    setSavingKey(item.key);
    setSaveError("");
    try {
      await onVisibilityChange(item, !item.isPublic);
    } catch (visibilityError) {
      setSaveError(visibilityError?.message || "Visibility could not be saved.");
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <section className="vdp-manage">
      <div className="vdp-subnav">
        <button type="button" onClick={onBack}><ArrowLeft size={14} /> Evidence map</button>
        <span className="vdp-private"><ShieldCheck size={13} /> Owner controls</span>
      </div>
      <h2>Manage XRD public</h2>
      {loading && <div className="vdp-empty" role="status">Loading XRD content…</div>}
      {error && <div className="vdp-inline-error" role="alert">Some XRD content could not be loaded: {error}</div>}
      {saveError && <div className="vdp-inline-error" role="alert">{saveError}</div>}
      {!loading && groups.length === 0 && <div className="vdp-empty">No public XRD content available to manage.</div>}
      {groups.map(([group, rows]) => (
        <div className="vdp-visibility-group" key={group}>
          <h3>{group}</h3>
          {rows.map((item) => (
            <div className="vdp-visibility-row" key={item.key}>
              <div><strong>{item.title}</strong><span>{item.category}</span></div>
              <button
                type="button"
                role="switch"
                aria-checked={item.isPublic}
                aria-label={`Show ${item.title} publicly`}
                disabled={savingKey === item.key || item.disabled}
                className={`vdp-switch${item.isPublic ? " on" : ""}`}
                onClick={() => toggle(item)}
              >
                <span />
              </button>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

const VerificationDashboardPage = ({
  profile,
  dashboard,
  verificationItems = [],
  isOwner = false,
  engagement = null,
  visibilityItems = [],
  visibilityLoading = false,
  visibilityError = "",
  onVisibilityChange,
  loading,
  notice = "",
  title = "Xeevia Record Dashboard (XRD)",
  onBack,
  onOpenXRC,
  onClose,
}) => {
  const [selectedSection, setSelectedSection] = useState(null);
  const [managePublic, setManagePublic] = useState(false);
  const selected = dashboard?.sections?.find(section => section.id === selectedSection);
  const verifiedCount = verificationItems.filter(item => item?.verified).length;
  const highTrustCount = verificationItems.filter(item => {
    const level = item?.metadata?.verificationLevel || item?.metadata?.verification_level;
    return item?.verified && (level === "high" || level === "critical");
  }).length;
  const evidenceSourceCount = new Set(verificationItems.map(item => item?.provider).filter(Boolean)).size;
  const connectedSourceCount = new Set(verificationItems
    .filter(item => SOCIAL_PROVIDERS.has(String(item?.provider || "").toLowerCase()) && !item?.metadata?.firstParty)
    .map(item => item.provider)).size;
  const platformProfiles = useMemo(() => {
    const seen = new Set();
    return verificationItems
      .filter((item) => SOCIAL_PROVIDERS.has(String(item?.provider || "").toLowerCase()) && !item?.metadata?.firstParty && !seen.has(item.provider) && seen.add(item.provider))
      .slice(0, 8)
      .map((item) => ({
        provider: item.provider,
        title: item.title || item.provider,
        avatarUrl: item.metadata?.avatarUrl || item.metadata?.avatar_url || item.raw?.avatar_url || item.raw?.profile_image_url || null,
      }));
  }, [verificationItems]);

  const mainAvatar = profile?.avatarUrl || profile?.avatar_url || null;
  const profileName = dashboard?.profileSummary?.displayName || profile?.fullName || "This profile";
  const getSectionTitle = (section) => section.id === "bio" ? `${profileName}'s bio` : section.title;
  const renderAvatar = (avatar, label, className = "") => avatar
    ? <img className={className} src={avatar} alt={`${label} profile`} />
    : <span className={`${className} vdp-platform-fallback`}>{label.charAt(0).toUpperCase()}</span>;

  const renderSectionPage = () => (
    <div className={`vdp-section-page vdp-section-${selected.id}`} style={{ "--section-accent": selected.accent || "#84cc16" }}>
      <div className="vdp-nav">
        <button type="button" onClick={() => setSelectedSection(null)}><ArrowLeft size={15}/> Back to evidence map</button>
        <button type="button" onClick={onClose} aria-label="Close dashboard"><X size={15}/> Close</button>
      </div>
      <div className="vdp-section-hero" style={{ "--section-accent": selected.accent || "#84cc16" }}>
        <div className="vdp-hero-grid" aria-hidden="true" />
        <div className="vdp-hero-orbit" aria-hidden="true" />
        <h1 className="vdp-title">{getSectionTitle(selected)}</h1>
        <p className="vdp-sub">{selected.subtitle}</p>
        <div className="vdp-section-meta"><ShieldCheck size={16} color="#84cc16"/> {selected.items.length} evidence records · {selected.items.filter(item => item.verified).length} verified</div>
      </div>
      <section className="vdp-records">
        <div className="vdp-heading"><div><h2>Verified records</h2><p>{selected.summary}</p></div></div>
        {selected.items.length === 0 ? <div className="vdp-empty"><span className="vdp-empty-seal">◇</span><span>No verified evidence found for this section yet.</span><small>This chamber is ready for its first proof record.</small></div> : <div className="vdp-evidence">{selected.items.map((item, index) => <article className="vdp-evidence-item" key={item.id || item.title}><div className="vdp-evidence-seal" aria-hidden="true"><span>{item.verified ? "✓" : "·"}</span></div><div className="vdp-evidence-topline"><div className="vdp-evidence-index">PROOF {String(index + 1).padStart(2, "0")}</div><span className={`vdp-evidence-status${item.verified ? " verified" : ""}`}>{item.verified ? "Verified" : item.proofLabel === "Public link" ? "Public link" : "Tracked"}</span></div><div className="vdp-evidence-title"><strong>{item.title}</strong><span className="vdp-evidence-type">{item.evidence_type || "profile"}</span></div><div className="vdp-evidence-meta"><span className="vdp-provider-mark">{String(item.provider || "unknown").charAt(0).toUpperCase()}</span><span>{item.provider || "Unknown source"}</span><span className="vdp-meta-dot">·</span><span>{item.proofLabel || "Evidence record"}</span></div>{item.summary && <div className="vdp-evidence-summary">{item.summary}</div>}{item.proofLabel === "Public link" && getSafeExternalUrl(item.url) && <a href={getSafeExternalUrl(item.url)} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", marginTop: 10, color: "#bef264", fontSize: 12, fontWeight: 800, textDecoration: "none" }}>Open {item.title}<span aria-hidden="true"> ↗</span></a>}<div className="vdp-evidence-foot"><span>Confidence <b>{item.confidence || "medium"}</b></span><span>Trust <b>{item.verificationLevel || "standard"}</b></span><span className="vdp-evidence-sealed">{item.verified ? "Sealed proof" : item.proofLabel === "Public link" ? "Owner-published link" : "Open record"}</span></div></article>)}</div>}
      </section>
    </div>
  );

  return ReactDOM.createPortal(
    <div className={`vdp-root${selected ? " has-selection" : ""}`}>
      <style>{`
        .vdp-root{position:fixed;inset:0;z-index:100001;overflow-y:auto;background:#07080b;color:#f8fafc;font-family:inherit}
        .vdp-bg{position:fixed;inset:0;pointer-events:none;background:radial-gradient(circle at 15% 0%,rgba(132,204,22,.13),transparent 34%),radial-gradient(circle at 85% 15%,rgba(96,165,250,.1),transparent 30%),linear-gradient(135deg,#08090b,#10131b 55%,#08090b)}
        .vdp-shell{position:relative;max-width:1120px;margin:0 auto;padding:22px 24px 60px}
        .vdp-nav{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px 16px;margin-bottom:26px}
        .vdp-nav button{display:inline-flex;align-items:center;gap:8px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);color:#fff;border-radius:10px;padding:10px 13px;font-size:calc((12px) + 1px);font-weight:800;cursor:pointer}
        .vdp-kicker{color:#84cc16;font-size:calc((10px) + 1px);font-weight:900;letter-spacing:.14em;text-transform:uppercase}
        .vdp-hero{display:grid;grid-template-columns:auto minmax(0,1fr);gap:28px;align-items:center;padding:28px;border:1px solid rgba(132,204,22,.2);border-radius:22px;background:linear-gradient(135deg,rgba(132,204,22,.1),rgba(255,255,255,.035) 48%,rgba(96,165,250,.08));box-shadow:0 24px 80px rgba(0,0,0,.28)}
        .vdp-title{font-size:calc((clamp(28px,4vw,48px)) + 1px);line-height:1.02;margin:8px 0 8px;font-weight:950;letter-spacing:-.03em;text-align:left}
        .vdp-sub{margin:0;color:#aeb8c7;font-size:calc((14px) + 1px);line-height:1.6;max-width:620px;text-align:left}
        .vdp-avatar-frame{width:130px;height:130px;border-radius:50%;display:grid;place-items:center;border:1px solid rgba(132,204,22,.28);box-shadow:0 0 0 9px rgba(132,204,22,.08),0 0 30px rgba(132,204,22,.12);justify-self:start}
        .vdp-avatar{width:112px;height:112px;border-radius:50%;object-fit:cover;border:3px solid rgba(132,204,22,.55);image-rendering:auto;display:block}
        .vdp-avatar-fallback{width:112px;height:112px;border-radius:50%;display:grid;place-items:center;background:#17220c;color:#84cc16;font-size:calc((42px) + 1px);font-weight:950;border:3px solid rgba(132,204,22,.55)}
        .vdp-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:22px}
        .vdp-stat{padding:14px 16px;border:1px solid rgba(255,255,255,.1);border-radius:14px;background:rgba(0,0,0,.2)}
        .vdp-stat strong{display:block;font-size:calc((24px) + 1px);color:#84cc16}.vdp-stat span{font-size:calc((10px) + 1px);color:#9aa5b5;text-transform:uppercase;letter-spacing:.08em;font-weight:800}
        .vdp-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:30px 0 12px}.vdp-heading h2{margin:0;font-size:calc((17px) + 1px)}.vdp-heading p{margin:0;color:#8994a4;font-size:calc((12px) + 1px)}
        .vdp-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.vdp-card{position:relative;overflow:hidden;border:1px solid rgba(255,255,255,.1);border-radius:16px;background:linear-gradient(145deg,rgba(255,255,255,.075),rgba(255,255,255,.025));padding:18px;text-align:left;cursor:pointer;color:#fff;min-height:132px;transition:transform .2s,border-color .2s,background .2s,box-shadow .2s}.vdp-card::after{content:"";position:absolute;right:-26px;bottom:-36px;width:100px;height:100px;border-radius:50%;background:radial-gradient(circle,rgba(132,204,22,.2),transparent 68%);pointer-events:none}.vdp-card:hover{transform:translateY(-4px);border-color:rgba(132,204,22,.58);background:linear-gradient(145deg,rgba(132,204,22,.13),rgba(255,255,255,.04));box-shadow:0 14px 40px rgba(0,0,0,.3),0 0 0 1px rgba(132,204,22,.08)}.vdp-card-top{display:flex;align-items:center;justify-content:space-between;gap:10px}.vdp-card h3{font-size:calc((15px) + 1px);margin:0}.vdp-card p{font-size:calc((11px) + 1px);color:#9ca8b8;line-height:1.5;margin:18px 0 0}.vdp-count{font-size:calc((11px) + 1px);color:#84cc16;font-weight:900;border:1px solid rgba(132,204,22,.28);background:rgba(132,204,22,.1);padding:4px 7px;border-radius:8px}
        .vdp-section-page{animation:vdpIn .3s ease both}.vdp-section-hero{padding:30px;border:1px solid rgba(132,204,22,.24);border-radius:22px;background:linear-gradient(135deg,rgba(132,204,22,.14),rgba(96,165,250,.07) 55%,rgba(255,255,255,.035));box-shadow:0 24px 80px rgba(0,0,0,.28)}.vdp-section-meta{display:flex;align-items:center;gap:8px;margin-top:20px;color:#aeb8c7;font-size:calc((12px) + 1px);font-weight:700}.vdp-records{max-width:860px;margin:0 auto}.vdp-empty{padding:26px;border:1px dashed rgba(255,255,255,.16);border-radius:16px;color:#8f9aaa;background:rgba(255,255,255,.03);font-size:calc((13px) + 1px)}@keyframes vdpIn{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
        .vdp-detail{margin-top:16px;padding:20px;border:1px solid rgba(132,204,22,.25);border-radius:18px;background:rgba(0,0,0,.24)}.vdp-detail-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}.vdp-detail h3{margin:0 0 5px;font-size:calc((18px) + 1px)}.vdp-detail-head p{margin:0;color:#9ca8b8;font-size:calc((12px) + 1px)}.vdp-detail-close{border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.06);color:#fff;border-radius:9px;padding:8px;cursor:pointer}.vdp-evidence{display:grid;gap:10px;margin-top:18px}.vdp-evidence-item{padding:14px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}.vdp-evidence-title{display:flex;justify-content:space-between;gap:12px;font-size:calc((13px) + 1px);font-weight:800}.vdp-evidence-meta{color:#8f9aaa;font-size:calc((11px) + 1px);margin-top:5px}.vdp-evidence-summary{color:#cbd5e1;font-size:calc((12px) + 1px);line-height:1.5;margin-top:9px}
        @media(max-width:700px){.vdp-shell{padding:16px 14px 44px}.vdp-hero{grid-template-columns:1fr;padding:20px}.vdp-section-hero{padding:22px 18px}.vdp-avatar-frame{width:102px;height:102px}.vdp-avatar,.vdp-avatar-fallback{width:84px;height:84px}.vdp-avatar-fallback{font-size:calc((32px) + 1px)}.vdp-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.vdp-stats{grid-template-columns:repeat(2,1fr);gap:6px}.vdp-stat{padding:12px 8px}.vdp-stat strong{font-size:calc((20px) + 1px)}}
      `}</style>
      <style>{`
        .vdp-root{isolation:isolate}.vdp-root::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:0;opacity:.22;background-image:linear-gradient(rgba(255,255,255,.035) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.035) 1px,transparent 1px);background-size:56px 56px;mask-image:linear-gradient(to bottom,black,transparent 88%);animation:vdpGridDrift 24s linear infinite}.vdp-shell{z-index:2}.vdp-data-rain{position:fixed;inset:0;pointer-events:none;z-index:1;overflow:hidden;opacity:.3}.vdp-data-rain i{position:absolute;top:-12%;left:var(--stream);width:1px;height:120px;background:linear-gradient(to bottom,transparent,var(--accent,#84cc16),transparent);box-shadow:0 0 12px var(--accent,#84cc16);animation:vdpDataFall 8s linear var(--delay) infinite}.vdp-data-rain i:nth-child(3n){height:64px;opacity:.5}.vdp-data-rain i:nth-child(4n){height:180px;opacity:.25}.vdp-hero,.vdp-section-hero{isolation:isolate}.vdp-hero-grid,.vdp-hero-scan,.vdp-hero-orbit{position:absolute;inset:0;pointer-events:none;z-index:-1}.vdp-hero-grid{opacity:.26;background-image:linear-gradient(rgba(255,255,255,.08) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.08) 1px,transparent 1px);background-size:34px 34px;mask-image:linear-gradient(90deg,black,transparent 78%);animation:vdpGridPulse 7s ease-in-out infinite}.vdp-hero-scan{background:linear-gradient(115deg,transparent 20%,rgba(255,255,255,.08) 48%,transparent 72%);background-size:240% 100%;animation:vdpScan 9s ease-in-out infinite}.vdp-hero-orbit{inset:18% 8%;border:1px solid color-mix(in srgb,var(--section-accent) 38%,transparent);border-radius:50%;transform:rotate(-12deg);box-shadow:0 0 30px color-mix(in srgb,var(--section-accent) 12%,transparent);animation:vdpOrbit 13s linear infinite}.vdp-section-hero{overflow:hidden}.vdp-section-hero::after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(135deg,transparent 0 14px,color-mix(in srgb,var(--section-accent) 8%,transparent) 15px 16px);opacity:.35;mix-blend-mode:screen}.vdp-section-bio .vdp-hero-orbit{border-radius:50%;transform:rotate(18deg) scale(1.2)}.vdp-section-socials .vdp-hero-orbit{border-radius:18px;transform:rotate(-18deg) scale(1.2)}.vdp-section-portfolio .vdp-hero-orbit{border-radius:8px;transform:rotate(45deg) scale(1.15)}.vdp-section-reports .vdp-hero-orbit{border-radius:4px;transform:skewX(-18deg) scale(1.2)}.vdp-section-comments .vdp-hero-orbit{border-radius:50%;border-style:dashed}.vdp-section-replies .vdp-hero-orbit{border-radius:30% 70%;transform:rotate(28deg) scale(1.2)}.vdp-section-likes .vdp-hero-orbit{border-radius:50%;border-width:2px;transform:rotate(-35deg) scale(1.15)}.vdp-evidence{perspective:1000px}.vdp-evidence-item{position:relative;overflow:hidden;padding:20px 20px 16px 64px;border-color:color-mix(in srgb,var(--section-accent) 24%,rgba(255,255,255,.08));background:linear-gradient(145deg,rgba(255,255,255,.075),rgba(255,255,255,.025));box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 14px 30px rgba(0,0,0,.14);transition:transform .25s,border-color .25s,box-shadow .25s}.vdp-evidence-item::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--section-accent);box-shadow:0 0 18px var(--section-accent)}.vdp-evidence-item::after{content:"";position:absolute;right:-34px;bottom:-45px;width:150px;height:150px;border-radius:50%;border:1px solid color-mix(in srgb,var(--section-accent) 20%,transparent);box-shadow:0 0 0 18px color-mix(in srgb,var(--section-accent) 3%,transparent),0 0 0 38px color-mix(in srgb,var(--section-accent) 2%,transparent)}.vdp-evidence-item:hover{transform:translateY(-3px) rotateX(1deg);border-color:color-mix(in srgb,var(--section-accent) 65%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 20px 44px rgba(0,0,0,.26),0 0 24px color-mix(in srgb,var(--section-accent) 10%,transparent)}.vdp-evidence-seal{position:absolute;left:18px;top:22px;width:32px;height:32px;display:grid;place-items:center;border:1px solid color-mix(in srgb,var(--section-accent) 65%,transparent);border-radius:50%;color:var(--section-accent);background:color-mix(in srgb,var(--section-accent) 10%,rgba(0,0,0,.4));box-shadow:0 0 0 5px color-mix(in srgb,var(--section-accent) 6%,transparent),0 0 20px color-mix(in srgb,var(--section-accent) 20%,transparent);font-weight:950}.vdp-evidence-index{margin-bottom:7px;color:color-mix(in srgb,var(--section-accent) 80%,#fff);font:800 9px/1 inherit;letter-spacing:.15em}.vdp-evidence-foot{display:flex;gap:14px;margin-top:13px;color:#768294;font-size:calc((9px) + 1px);text-transform:uppercase;letter-spacing:.08em}.vdp-empty{display:flex;align-items:center;gap:12px;flex-wrap:wrap;min-height:100px}.vdp-empty small{width:100%;padding-left:42px;color:#687486;font-size:calc((10px) + 1px)}.vdp-empty-seal{width:30px;height:30px;display:grid;place-items:center;border:1px solid color-mix(in srgb,var(--section-accent) 55%,transparent);border-radius:50%;color:var(--section-accent);font-size:calc((20px) + 1px);box-shadow:0 0 18px color-mix(in srgb,var(--section-accent) 15%,transparent)}
        @keyframes vdpGridDrift{from{transform:translate3d(0,0,0)}to{transform:translate3d(28px,28px,0)}}@keyframes vdpDataFall{0%{transform:translateY(-10vh);opacity:0}15%{opacity:.8}85%{opacity:.45}100%{transform:translateY(120vh);opacity:0}}@keyframes vdpGridPulse{0%,100%{opacity:.12;transform:scale(1)}50%{opacity:.32;transform:scale(1.03)}}@keyframes vdpScan{0%,100%{background-position:180% 0}50%{background-position:-60% 0}}@keyframes vdpOrbit{from{transform:rotate(-12deg) scale(1.05)}to{transform:rotate(348deg) scale(1.05)}}
        .vdp-evidence-topline{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}.vdp-evidence-status{display:inline-flex;align-items:center;padding:4px 8px;border:1px solid rgba(255,255,255,.14);border-radius:999px;color:#9ca3af;font-size:calc((9px) + 1px);font-weight:900;letter-spacing:.06em;text-transform:uppercase;background:rgba(255,255,255,.04)}.vdp-evidence-status.verified{border-color:color-mix(in srgb,var(--section-accent) 45%,transparent);color:var(--section-accent);background:color-mix(in srgb,var(--section-accent) 9%,transparent)}.vdp-evidence-title{display:flex;align-items:center;justify-content:space-between;gap:12px}.vdp-evidence-title strong{min-width:0;overflow:hidden;text-overflow:ellipsis;color:#f1f5f9;font-size:calc((15px) + 1px);line-height:1.25}.vdp-evidence-type{flex-shrink:0;padding:4px 7px;border:1px solid rgba(255,255,255,.1);border-radius:6px;color:#8290a2;font-size:calc((9px) + 1px);font-weight:800;text-transform:uppercase;letter-spacing:.05em}.vdp-evidence-meta{display:flex;align-items:center;gap:6px;margin-top:8px}.vdp-provider-mark{display:inline-grid;place-items:center;width:18px;height:18px;border:1px solid color-mix(in srgb,var(--section-accent) 45%,transparent);border-radius:50%;color:var(--section-accent);background:color-mix(in srgb,var(--section-accent) 8%,transparent);font-size:calc((9px) + 1px);font-weight:900}.vdp-meta-dot{color:#4d5968}.vdp-evidence-foot{align-items:center}.vdp-evidence-foot b{color:#b8c5d3;font-weight:900}.vdp-evidence-sealed{margin-left:auto;color:var(--section-accent)!important;font-weight:800}.vdp-evidence-sealed:before{content:"";display:inline-block;width:5px;height:5px;margin-right:5px;border-radius:50%;background:currentColor;box-shadow:0 0 8px currentColor}.vdp-evidence-item{--section-accent:#84cc16}
        @media(max-width:700px){.vdp-data-rain{opacity:.18}.vdp-evidence-item{padding-left:58px}.vdp-evidence-foot{flex-wrap:wrap;gap:7px}.vdp-evidence-sealed{margin-left:0}.vdp-evidence-title{align-items:flex-start;flex-direction:column;gap:6px}.vdp-evidence-type{align-self:flex-start}.vdp-hero-grid{background-size:24px 24px}}
      `}</style>
      <style>{`
        .vdp-bg{background:radial-gradient(circle at 12% 8%,rgba(132,204,22,.18),transparent 30%),radial-gradient(circle at 88% 14%,rgba(96,165,250,.14),transparent 30%),radial-gradient(circle at 54% 92%,rgba(167,139,250,.1),transparent 34%),linear-gradient(135deg,#070a0b,#111722 52%,#08090d);background-size:140% 140%;animation:vdpBgDrift 18s ease-in-out infinite alternate}
        .vdp-hero{grid-template-columns:minmax(260px,.9fr) minmax(0,1.65fr);gap:0;padding:0;overflow:hidden}
        .vdp-visual-column{position:relative;min-height:292px;display:flex;align-items:center;justify-content:center;padding:24px;border-right:1px solid rgba(255,255,255,.16);background:radial-gradient(circle at 30% 50%,rgba(132,204,22,.14),transparent 58%),linear-gradient(145deg,rgba(0,0,0,.18),rgba(96,165,250,.06))}
        .vdp-platform-orbit{position:relative;width:100%;height:230px;display:flex;align-items:center}.vdp-main-avatar{position:relative;z-index:3;width:132px;height:132px;border-radius:50%;display:grid;place-items:center;padding:6px;border:1px solid rgba(132,204,22,.55);background:rgba(8,14,10,.9);box-shadow:0 0 0 9px rgba(132,204,22,.08),0 0 34px rgba(132,204,22,.25)}
        .vdp-avatar{width:100%;height:100%;border-radius:50%;object-fit:cover;border:3px solid rgba(132,204,22,.65);display:block}.vdp-platform-fallback{display:grid;place-items:center;background:linear-gradient(145deg,#203b16,#111b24);color:#b8f276;font-size:calc((42px) + 1px);font-weight:950}
        .vdp-platform-pyramid{position:absolute;left:104px;right:-4px;top:18px;height:194px}.vdp-platform-chip{position:absolute;display:flex;align-items:center;gap:5px;padding:4px 7px 4px 4px;border:1px solid rgba(255,255,255,.16);border-radius:999px;background:rgba(10,15,18,.9);box-shadow:0 8px 20px rgba(0,0,0,.3);font-size:calc((8px) + 1px);color:#b7c4d0;text-transform:capitalize}.vdp-platform-avatar{width:27px;height:27px;border-radius:50%;object-fit:cover;border:1px solid rgba(132,204,22,.45);font-size:calc((11px) + 1px)}.vdp-platform-chip-0{left:0;top:80px}.vdp-platform-chip-1{left:42px;top:40px}.vdp-platform-chip-2{left:42px;top:120px}.vdp-platform-chip-3{left:84px;top:0}.vdp-platform-chip-4{left:84px;top:80px}.vdp-platform-chip-5{left:84px;top:160px}.vdp-platform-chip-6{left:126px;top:40px}.vdp-platform-chip-7{left:126px;top:120px}
        .vdp-hero-data{display:flex;flex-direction:column;justify-content:center;padding:34px 36px}.vdp-card{--card-accent:#84cc16;background:linear-gradient(145deg,color-mix(in srgb,var(--card-accent) 10%,rgba(255,255,255,.045)),rgba(255,255,255,.025))}.vdp-card::after{background:radial-gradient(circle,color-mix(in srgb,var(--card-accent) 35%,transparent),transparent 68%)}.vdp-card:hover{border-color:var(--card-accent);background:linear-gradient(145deg,color-mix(in srgb,var(--card-accent) 18%,rgba(255,255,255,.05)),rgba(255,255,255,.04));box-shadow:0 14px 40px rgba(0,0,0,.3),0 0 0 1px color-mix(in srgb,var(--card-accent) 25%,transparent)}
        .vdp-section-page{min-height:calc(100dvh - 44px);padding-bottom:40px}.vdp-section-hero{position:relative;--section-accent:#84cc16;border-color:color-mix(in srgb,var(--section-accent) 45%,transparent);background:radial-gradient(circle at 86% 18%,color-mix(in srgb,var(--section-accent) 22%,transparent),transparent 36%),linear-gradient(135deg,color-mix(in srgb,var(--section-accent) 16%,rgba(255,255,255,.035)),rgba(96,165,250,.07) 55%,rgba(255,255,255,.035));box-shadow:0 24px 80px rgba(0,0,0,.32),inset 0 0 60px color-mix(in srgb,var(--section-accent) 8%,transparent)}
        @keyframes vdpBgDrift{from{background-position:0% 0%}to{background-position:100% 100%}}
        @media(max-width:700px){.vdp-hero{grid-template-columns:1fr}.vdp-visual-column{min-height:250px;border-right:0;border-bottom:1px solid rgba(255,255,255,.16);padding:18px}.vdp-platform-orbit{height:210px;justify-content:center;align-items:flex-start}.vdp-main-avatar{width:112px;height:112px}.vdp-platform-pyramid{left:50%;right:auto;top:102px;transform:translateX(-50%);width:210px;height:100px}.vdp-platform-chip{transform:scale(.9);transform-origin:top left}.vdp-platform-chip-0{left:0;top:38px}.vdp-platform-chip-1{left:42px;top:0}.vdp-platform-chip-2{left:42px;top:76px}.vdp-platform-chip-3{left:84px;top:-38px}.vdp-platform-chip-4{left:84px;top:38px}.vdp-platform-chip-5{left:84px;top:114px}.vdp-platform-chip-6{left:126px;top:0}.vdp-platform-chip-7{left:126px;top:76px}.vdp-hero-data{padding:24px 20px}}
      `}</style>
      <style>{`.vdp-hero,.vdp-section-hero{position:relative;overflow:hidden}.vdp-hero{--section-accent:#84cc16}.vdp-visual-column,.vdp-hero-data,.vdp-section-hero>.vdp-kicker,.vdp-section-hero>.vdp-title,.vdp-section-hero>.vdp-sub,.vdp-section-hero>.vdp-section-meta{position:relative;z-index:1}.vdp-hero-grid,.vdp-hero-scan,.vdp-hero-orbit{z-index:0}.vdp-hero-grid,.vdp-hero-scan,.vdp-hero-orbit{animation:none}.vdp-hero-grid{opacity:.2;animation:vdpGridPulseCalm 11s ease-in-out infinite}.vdp-hero-scan{animation:vdpScanCalm 14s ease-in-out infinite}.vdp-hero-orbit{z-index:0;animation:vdpOrbitGlow 7s ease-in-out infinite}.vdp-data-rain{opacity:.18}.vdp-data-rain i{animation-duration:12s;opacity:.32}@keyframes vdpGridPulseCalm{0%,100%{opacity:.12}50%{opacity:.22}}@keyframes vdpScanCalm{0%,100%{background-position:180% 0}50%{background-position:-60% 0}}@keyframes vdpOrbitGlow{0%,100%{opacity:.42;box-shadow:0 0 24px color-mix(in srgb,var(--section-accent) 10%,transparent)}50%{opacity:.78;box-shadow:0 0 40px color-mix(in srgb,var(--section-accent) 22%,transparent)}}`}</style>
      <style>{`
        @media(max-width:700px){
          .vdp-shell{padding:10px 10px 24px}
          .vdp-nav{gap:8px;margin-bottom:12px}
          .vdp-nav button{padding:8px 10px}
          .vdp-data-rain,.vdp-hero-grid,.vdp-hero-scan,.vdp-hero-orbit,.vdp-section-hero::after{display:none}
          .vdp-visual-column{min-height:136px;padding:10px;border-bottom:1px solid rgba(255,255,255,.1)}
          .vdp-platform-orbit{height:112px;align-items:center}
          .vdp-main-avatar{width:84px;height:84px}
          .vdp-platform-pyramid{display:none}
          .vdp-hero-data{padding:12px 14px}
          .vdp-kicker{display:none}
          .vdp-title{font-size:clamp(14px,4.5vw,19px);line-height:1.2;letter-spacing:-.02em;white-space:nowrap;margin:0}
          .vdp-sub{display:none}
          .vdp-stats{margin-top:12px;gap:6px}
          .vdp-stat{padding:9px 10px;border-radius:11px}
          .vdp-stat strong{font-size:18px}
          .vdp-stat span{font-size:9px;letter-spacing:.05em}
          .vdp-heading{margin:18px 0 8px}
          .vdp-heading p{margin-top:2px;line-height:1.35}
          .vdp-grid{gap:9px}
          .vdp-card{min-height:0;padding:13px;border-radius:14px}
          .vdp-card h3{font-size:14px}
          .vdp-card p{font-size:11px;line-height:1.4;margin:9px 0 0}
          .vdp-section-page{min-height:calc(100dvh - 34px);padding-bottom:20px}
          .vdp-section-hero{padding:16px 14px;border-radius:16px;box-shadow:0 10px 28px rgba(0,0,0,.2)}
          .vdp-section-meta{margin-top:10px;font-size:11px}
          .vdp-records{width:100%}
          .vdp-records .vdp-heading{margin-top:16px}
          .vdp-evidence{gap:8px;margin-top:12px}
          .vdp-evidence-item{padding:12px 10px 11px 44px;border-radius:11px}
          .vdp-evidence-seal{left:10px;top:15px;width:25px;height:25px}
          .vdp-evidence-foot{font-size:9px}
          .vdp-empty{padding:16px}
        }
        @media(max-width:360px){.vdp-title{font-size:14px}.vdp-card{padding:11px}.vdp-card h3{font-size:13px}}
      `}</style>
      <style>{`
        .vdp-shell{max-width:1040px;padding:12px 16px 34px}
        .vdp-nav{gap:8px;margin-bottom:14px}
        .vdp-nav button{padding:8px 11px}
        .vdp-hero{grid-template-columns:220px minmax(0,1fr)}
        .vdp-visual-column{min-height:178px;padding:12px}
        .vdp-platform-orbit{height:150px}
        .vdp-main-avatar{width:100px;height:100px}
        .vdp-platform-pyramid{transform:scale(.82);transform-origin:left center}
        .vdp-hero-data{padding:16px 20px}
        .vdp-stats{gap:7px;margin-top:12px}
        .vdp-stat{padding:10px 12px}
        .vdp-heading{margin:18px 0 9px}
        .vdp-heading p{margin-top:3px}
        .vdp-grid{gap:9px}
        .vdp-card{min-height:98px;padding:13px;border-radius:13px}
        .vdp-card p{margin-top:8px}
        .vdp-subnav{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
        .vdp-subnav button,.vdp-external-actions button,.vdp-external-actions a{display:inline-flex;align-items:center;gap:6px;border:1px solid rgba(255,255,255,.13);border-radius:9px;padding:7px 10px;background:rgba(255,255,255,.045);color:#e5e7eb;font-size:12px;font-weight:600;text-decoration:none;cursor:pointer}
        .vdp-private{display:inline-flex;align-items:center;gap:5px;color:#a8b6a0;font-size:11px}
        .vdp-engagement,.vdp-manage{max-width:820px;margin:0 auto}
        .vdp-engagement h2,.vdp-manage h2{margin:0 0 14px;font-size:22px}
        .vdp-engagement-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
        .vdp-stream-card{display:flex;align-items:center;gap:10px;min-height:62px;padding:13px;border:1px solid rgba(255,255,255,.11);border-radius:13px;background:linear-gradient(145deg,rgba(255,255,255,.065),rgba(255,255,255,.02));color:#dbe5d4;text-align:left;cursor:pointer}
        .vdp-stream-card svg{color:#84cc16}.vdp-stream-card strong{flex:1}.vdp-stream-card span,.vdp-stream-heading span{padding:3px 8px;border:1px solid rgba(132,204,22,.3);border-radius:8px;color:#bef264;font-size:12px}
        .vdp-stream-heading{display:flex;align-items:center;justify-content:space-between;margin:14px 0 8px}.vdp-stream-heading h3{margin:0;font-size:16px}
        .vdp-private-note{margin:4px 0 10px;color:#8f9aaa;font-size:11px}.vdp-private-note button{border:0;background:none;color:#bef264;text-decoration:underline;cursor:pointer}
        .vdp-event-list{display:grid;gap:7px}
        .vdp-event-row,.vdp-external-row{padding:12px;border:1px solid rgba(255,255,255,.09);border-radius:12px;background:rgba(255,255,255,.035)}
        .vdp-event-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:12px;align-items:center}
        .vdp-event-row strong,.vdp-external-title strong{font-size:13px}.vdp-event-row span,.vdp-event-row time,.vdp-external-row time{color:#97a2b1;font-size:11px}
        .vdp-external-title{display:flex;align-items:center;gap:8px}.vdp-external-title svg{color:#84cc16}.vdp-external-title strong{flex:1}.vdp-external-title span{color:#9ba5b3;font-size:11px}
        .vdp-external-row p{margin:8px 0;color:#d0d5dc;font-size:13px;white-space:pre-wrap}
        .vdp-external-actions{display:flex;flex-wrap:wrap;gap:7px;margin-top:9px}
        .vdp-external-actions button,.vdp-external-actions a{padding:5px 8px;font-size:11px}
        .vdp-post-preview{margin-top:10px;overflow:auto;border:1px solid rgba(255,255,255,.09);border-radius:10px}
        .vdp-post-preview iframe{display:block;width:min(100%,500px);min-height:420px;border:0;background:#050505}
        .vdp-post-preview span{display:block;padding:12px;color:#9ca3af;font-size:12px}
        .vdp-inline-error{margin:8px 0;padding:9px 11px;border:1px solid rgba(248,113,113,.25);border-radius:10px;color:#fecaca;font-size:12px}
        .vdp-visibility-group{margin:12px 0;border:1px solid rgba(255,255,255,.09);border-radius:12px;background:rgba(255,255,255,.025);overflow:hidden}
        .vdp-visibility-group h3{margin:0;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.08);font-size:12px;color:#a3e635;text-transform:uppercase;letter-spacing:.08em}
        .vdp-visibility-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.055)}
        .vdp-visibility-row:last-child{border-bottom:0}
        .vdp-visibility-row>div{display:grid;gap:2px;min-width:0}.vdp-visibility-row strong{overflow:hidden;text-overflow:ellipsis;font-size:12px;white-space:nowrap}.vdp-visibility-row>div span{color:#8f9aaa;font-size:10px;text-transform:capitalize}
        .vdp-switch{width:38px;height:22px;flex:none;padding:2px;border:1px solid #49504a;border-radius:999px;background:#171a18;cursor:pointer;transition:background .15s,border-color .15s}
        .vdp-switch span{display:block;width:16px;height:16px;border-radius:50%;background:#cbd5e1;transition:transform .15s}
        .vdp-switch.on{border-color:#84cc16;background:#365314}.vdp-switch.on span{transform:translateX(16px);background:#d9f99d}.vdp-switch:disabled{opacity:.55;cursor:wait}
        @media(max-width:700px){
          .vdp-shell{padding:10px 10px 24px}
          .vdp-nav{justify-content:flex-start;gap:7px}
          .vdp-nav button{font-size:11px;padding:7px 9px}
          .vdp-nav button:last-child{margin-left:auto}
          .vdp-hero{grid-template-columns:112px minmax(0,1fr)}
          .vdp-visual-column{min-height:130px;padding:8px;border-right:1px solid rgba(255,255,255,.1);border-bottom:0}
          .vdp-platform-orbit{height:108px;justify-content:center}
          .vdp-main-avatar{width:80px;height:80px}
          .vdp-platform-pyramid{display:none}
          .vdp-hero-data{padding:11px 10px}
          .vdp-title{font-size:clamp(14px,4.2vw,18px);white-space:normal}
          .vdp-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin-top:8px}
          .vdp-stat{padding:7px 6px}
          .vdp-stat strong{font-size:16px}
          .vdp-stat span{font-size:8px}
          .vdp-card{padding:10px;min-height:78px}
          .vdp-card h3{font-size:12px}
          .vdp-card p{font-size:10px;margin-top:5px}
          .vdp-engagement h2,.vdp-manage h2{font-size:19px}
          .vdp-event-row{grid-template-columns:minmax(0,1fr) auto;gap:4px 8px}
          .vdp-event-row time{grid-column:1/-1}
        }
        @media(max-width:380px){.vdp-hero{grid-template-columns:88px minmax(0,1fr)}.vdp-visual-column{min-height:118px}.vdp-platform-orbit{height:96px}.vdp-main-avatar{width:68px;height:68px}.vdp-stat span{font-size:7px}}
      `}</style>
      <div className="vdp-bg" /><div className="vdp-data-rain" aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <i key={index} style={{ "--stream": `${index * 7}%`, "--delay": `${index * -0.7}s` }} />)}</div>
      <main className="vdp-shell">
        {!selected && !managePublic && <div className="vdp-nav">
          <button type="button" onClick={onBack || onClose}><ArrowLeft size={15}/> Back to profile</button>
          {isOwner && <button type="button" onClick={() => setManagePublic(true)}>Manage XRD public</button>}
          <button type="button" onClick={onClose} aria-label="Close dashboard"><X size={15}/> Close</button>
        </div>}
        {notice && <div role="status" style={{ marginBottom: 16, padding: "11px 14px", border: "1px solid rgba(132,204,22,.24)", borderRadius: 12, background: "rgba(132,204,22,.06)", color: "#d9f99d", fontSize: 13, lineHeight: 1.5 }}>{notice}</div>}
        {managePublic ? (
          <ManagePublicSection
            items={visibilityItems}
            loading={visibilityLoading}
            error={visibilityError}
            onBack={() => setManagePublic(false)}
            onVisibilityChange={onVisibilityChange}
          />
        ) : selectedSection === "engagement" ? (
          <EngagementSection
            engagement={engagement}
            onBack={() => setSelectedSection(null)}
            onOpenXRC={onOpenXRC}
          />
        ) : selected ? renderSectionPage() : <>
        <section className="vdp-hero">
          <div className="vdp-hero-grid" aria-hidden="true" /><div className="vdp-hero-scan" aria-hidden="true" />
          <div className="vdp-visual-column">
            <div className="vdp-platform-orbit" aria-label="Connected platform profiles">
              <div className="vdp-main-avatar">{renderAvatar(mainAvatar, profileName, "vdp-avatar")}</div>
              <div className="vdp-platform-pyramid">
                {platformProfiles.map((platform, index) => <div className={`vdp-platform-chip vdp-platform-chip-${index}`} key={platform.provider} title={platform.title}>{renderAvatar(platform.avatarUrl, platform.title, "vdp-platform-avatar")}<span>{platform.provider}</span></div>)}
              </div>
            </div>
          </div>
          <div className="vdp-hero-data">
            <h1 className="vdp-title">{title}</h1>
            <div className="vdp-stats">
              <div className="vdp-stat"><strong>{verifiedCount}</strong><span>Verified signals</span></div>
              <div className="vdp-stat"><strong>{highTrustCount}</strong><span>High trust</span></div>
              <div className="vdp-stat"><strong>{connectedSourceCount}</strong><span>Connected sources</span></div>
              <div className="vdp-stat"><strong>{evidenceSourceCount}</strong><span>Proof layers</span></div>
            </div>
          </div>
        </section>
        <div className="vdp-heading"><div><h2>Evidence map</h2><p>{loading ? "Loading verified evidence..." : "Select a section to inspect its proof records."}</p></div><ShieldCheck size={20} color="#84cc16" /></div>
        <section className="vdp-grid">
          {(dashboard?.sections || []).map(section => (
            <button className="vdp-card" style={{ "--card-accent": section.accent || "#84cc16" }} type="button" key={section.id} onClick={() => setSelectedSection(section.id)}>
              <div className="vdp-card-top"><h3>{getSectionTitle(section)}</h3><span className="vdp-count">{section.items.length}</span></div>
              <p>{section.subtitle}</p>
            </button>
          ))}
          {isOwner && (
            <button className="vdp-card vdp-engagement-card" style={{ "--card-accent": "#38bdf8" }} type="button" onClick={() => setSelectedSection("engagement")}>
              <div className="vdp-card-top"><h3>Engagement</h3><span className="vdp-count">{(engagement?.internal?.length || 0) + (engagement?.external?.length || 0)}</span></div>
              <p>Internal · External</p>
            </button>
          )}
        </section>
        {selected && <section className="vdp-detail">
          <div className="vdp-detail-head"><div><h3>{selected.title}</h3><p>{selected.summary}</p></div><button className="vdp-detail-close" type="button" onClick={() => setSelectedSection(null)} aria-label="Close section"><X size={15}/></button></div>
          {selected.items.length === 0 ? <p className="vdp-evidence-meta">No verified evidence found for this section yet.</p> : <div className="vdp-evidence">{selected.items.map(item => <article className="vdp-evidence-item" key={item.id || item.title}><div className="vdp-evidence-title"><span>{item.title}</span><span style={{color:item.verified ? "#84cc16" : "#9ca3af"}}>{item.verified ? "Verified" : item.proofLabel === "Public link" ? "Public link" : "Tracked"}</span></div><div className="vdp-evidence-meta">{item.provider} · {item.evidence_type}</div>{item.summary && <div className="vdp-evidence-summary">{item.summary}</div>}{item.proofLabel === "Public link" && getSafeExternalUrl(item.url) && <a href={getSafeExternalUrl(item.url)} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", marginTop: 10, color: "#bef264", fontSize: 12, fontWeight: 800, textDecoration: "none" }}>Open {item.title}<span aria-hidden="true"> ↗</span></a>}</article>)}</div>}
        </section>}
        </>}
      </main>
    </div>,
    document.body
  );
};

export default VerificationDashboardPage;
