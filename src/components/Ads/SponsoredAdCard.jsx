import React, { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Flag, MoreHorizontal, ShieldCheck } from "lucide-react";
import adCampaignService from "../../services/ads/adCampaignService";
import GlobalVideoState from "../../services/video/GlobalVideoState";
import AdRecordDashboard from "./AdRecordDashboard";

const REPORT_REASONS = [
  "Misleading",
  "Inappropriate",
  "Unsafe destination",
  "Other",
];

export default function SponsoredAdCard({ ad, onHidden }) {
  const cardRef = useRef(null);
  const videoRef = useRef(null);
  const playbackId = `ad:${ad.campaign_id}`;
  const [menuOpen, setMenuOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [whyExpanded, setWhyExpanded] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState("");
  const [reportSaving, setReportSaving] = useState(false);
  const [hasParticipation, setHasParticipation] = useState(false);
  const [showRecord, setShowRecord] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    return GlobalVideoState.register(playbackId, video);
  }, [playbackId]);

  useEffect(() => GlobalVideoState.subscribe(({ play, mute, activeVideoId }) => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = mute;
    if ((!play || activeVideoId !== playbackId) && !video.paused) video.pause();
  }), [playbackId]);

  useEffect(() => {
    const node = cardRef.current;
    if (!node || !("IntersectionObserver" in window)) return undefined;
    let timer;
    let recorded = false;
    let visible = false;
    const clearTimer = () => {
      if (timer) window.clearTimeout(timer);
      timer = undefined;
    };
    const tryRecord = () => {
      clearTimer();
      if (recorded || !visible || document.visibilityState !== "visible") return;
      timer = window.setTimeout(async () => {
        try {
          await adCampaignService.recordEvent(ad.campaign_id, ad.creator_id, "impression");
          recorded = true;
          setHasParticipation(true);
        } catch (error) {
          console.error("[Ads] Could not record viewable impression:", error);
        }
      }, 1000);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting && entry.intersectionRatio >= 0.5);
      if (!visible) videoRef.current?.pause();
      tryRecord();
    }, { threshold: [0, 0.5, 1] });
    const onVisibilityChange = () => tryRecord();
    observer.observe(node);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearTimer();
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [ad.campaign_id, ad.creator_id]);

  const handleAdPlay = useCallback(() => {
    GlobalVideoState.claimPlayback(playbackId);
  }, [playbackId]);

  const handleClick = useCallback(() => {
    window.open(ad.destination_url, "_blank", "noopener,noreferrer");
    adCampaignService.recordEvent(ad.campaign_id, ad.creator_id, "click")
      .then(() => setHasParticipation(true))
      .catch((error) => {
        console.error("[Ads] Could not record campaign click:", error);
      });
  }, [ad.campaign_id, ad.creator_id, ad.destination_url]);

  const control = async (action) => {
    if (action === "reported") {
      setMenuOpen(false);
      setReportOpen(true);
      return;
    }
    try {
      await adCampaignService.setViewerControl(ad.campaign_id, action);
      setMenuOpen(false);
      onHidden?.(ad.campaign_id);
    } catch (error) {
      console.error("[Ads] Could not save viewer feedback:", error);
      setMessage(error?.message || "Your feedback could not be saved.");
    }
  };

  const submitReport = async (event) => {
    event.preventDefault();
    setReportSaving(true);
    setMessage("");
    try {
      const reason = reportDetails.trim()
        ? `${reportReason}: ${reportDetails.trim()}`
        : reportReason;
      await adCampaignService.setViewerControl(ad.campaign_id, "reported", reason);
      setReportOpen(false);
      setReportDetails("");
      setMessage("Report sent. Thank you for helping keep campaigns accountable.");
    } catch (error) {
      console.error("[Ads] Could not submit campaign report:", error);
      setMessage(error?.message || "Your report could not be submitted.");
    } finally {
      setReportSaving(false);
    }
  };

  return (
    <>
    <article ref={cardRef} className="sac-card" aria-label="Sponsored campaign">
      <header className="sac-header">
        <div className="sac-sponsor"><span className="sac-label">Sponsored</span><strong>{ad.creator_name || "Creator"}</strong><small>Paid for by {ad.advertiser_name || "Xeevia advertiser"}</small></div>
        <div className="sac-menu-wrap">
          <button type="button" className="sac-menu-button" onClick={() => setMenuOpen((open) => !open)} aria-label="Campaign options"><MoreHorizontal size={19} /></button>
          {menuOpen && <div className="sac-menu">
            <button type="button" onClick={() => { setWhyExpanded((expanded) => !expanded); setMenuOpen(false); }}><ShieldCheck size={14} /> Why am I seeing this?</button>
            <button type="button" onClick={() => control("hidden")}><ShieldCheck size={14} /> Hide this campaign</button>
            <button type="button" onClick={() => control("reported")}><Flag size={14} /> Report campaign</button>
          </div>}
        </div>
      </header>
      {whyExpanded && <p className="sac-why" role="status">
        You see this because you follow {ad.creator_name || "a creator"} who accepted this campaign. Your private messages and sensitive personal details are not used to select this placement.
      </p>}
      <div className="sac-video-wrap"><video
        ref={videoRef}
        src={ad.creative_url}
        controls
        playsInline
        preload="metadata"
        muted={GlobalVideoState.getGlobalMuteState()}
        onPlay={handleAdPlay}
        aria-label={`${ad.campaign_name} sponsored video`}
      /></div>
      <div className="sac-body">
        <div className="sac-caption"><strong>{ad.campaign_name}</strong><span>{ad.objective?.replaceAll("_", " ")}</span></div>
        <button type="button" className="sac-cta" onClick={handleClick}>Learn more <ExternalLink size={14} /></button>
        {hasParticipation && <button type="button" className="sac-record-button" onClick={() => setShowRecord(true)}><ShieldCheck size={14} /> Open ad record</button>}
        {message && <small className="sac-message" role="status">{message}</small>}
        {reportOpen && <form className="sac-report-form" onSubmit={submitReport}>
          <label>Why are you reporting this campaign?
            <select value={reportReason} onChange={(event) => setReportReason(event.target.value)}>
              {REPORT_REASONS.map((reason) => <option key={reason} value={reason}>{reason}</option>)}
            </select>
          </label>
          <textarea
            value={reportDetails}
            onChange={(event) => setReportDetails(event.target.value)}
            maxLength={400}
            placeholder="Optional details"
            aria-label="Optional report details"
          />
          <div><button type="button" className="sac-report-cancel" onClick={() => setReportOpen(false)}>Cancel</button><button type="submit" disabled={reportSaving}>{reportSaving ? "Sending…" : "Send report"}</button></div>
        </form>}
      </div>
      <style>{`
        .sac-card{position:relative;overflow:visible;border:1px solid #c1e69024;border-radius:16px;background:#0d1711;color:#eef4eb;margin-bottom:8px}.sac-header{display:flex;justify-content:space-between;align-items:flex-start;padding:14px 15px 10px}.sac-sponsor{display:grid;gap:4px}.sac-label{width:max-content;border:1px solid #b5e88355;border-radius:4px;padding:2px 5px;color:#c5ed9b;font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.08em}.sac-sponsor strong{font-size:12px}.sac-sponsor small{color:#87968a;font-size:10px}.sac-menu-wrap{position:relative}.sac-menu-button{width:30px;height:30px;border:0;border-radius:8px;background:#ffffff0b;color:#b8c5ba;cursor:pointer}.sac-menu{position:absolute;right:0;top:34px;z-index:4;display:grid;min-width:180px;padding:5px;border:1px solid #ffffff20;border-radius:10px;background:#111b14;box-shadow:0 12px 30px #000a}.sac-menu button{display:flex;align-items:center;gap:8px;padding:9px;border:0;border-radius:7px;background:transparent;color:#dce5dc;font-size:11px;text-align:left;cursor:pointer}.sac-menu button:hover{background:#ffffff0c}.sac-video-wrap{background:#000}.sac-video-wrap video{display:block;width:100%;max-height:520px;aspect-ratio:16/9;object-fit:contain}.sac-body{padding:12px 15px 15px}.sac-caption{display:flex;justify-content:space-between;gap:10px;align-items:center}.sac-caption strong{font-size:13px}.sac-caption span{color:#91a096;font-size:10px;text-transform:capitalize}.sac-cta{margin-top:12px;min-height:36px;width:100%;display:flex;align-items:center;justify-content:center;gap:7px;border:0;border-radius:9px;background:#b9ef76;color:#10200b;font-size:11px;font-weight:800;cursor:pointer}.sac-message{display:block;margin-top:8px;color:#bedf9a;font-size:10px}
        .sac-why{margin:0;padding:10px 15px;border-top:1px solid #ffffff12;border-bottom:1px solid #ffffff12;background:#ffffff06;color:#b7c5b8;font-size:11px;line-height:1.55}
        .sac-report-form{display:grid;gap:9px;margin-top:12px;padding:12px;border:1px solid #ef777744;border-radius:11px;background:#ef77770b}.sac-report-form label{display:grid;gap:6px;color:#e7eee7;font-size:11px}.sac-report-form select,.sac-report-form textarea{width:100%;box-sizing:border-box;border:1px solid #ffffff20;border-radius:8px;padding:9px;background:#08100b;color:#eff4ed;font:inherit}.sac-report-form textarea{min-height:64px;resize:vertical}.sac-report-form>div{display:flex;justify-content:flex-end;gap:8px}.sac-report-form button{min-height:34px;border:1px solid #ef777744;border-radius:8px;padding:0 11px;background:#ef777714;color:#ffb1ab;font:700 10px inherit;cursor:pointer}.sac-report-form button.sac-report-cancel{border-color:#ffffff25;background:#ffffff08;color:#e5eee4}
        .sac-card{overflow:visible;border-color:rgba(193,230,144,.2);background:linear-gradient(145deg,rgba(18,30,22,.96),rgba(7,13,10,.98));box-shadow:0 20px 50px rgba(0,0,0,.24),inset 0 1px rgba(255,255,255,.05)}
        .sac-card:before{position:absolute;inset:0 0 auto;height:1px;content:"";z-index:1;background:linear-gradient(90deg,transparent,rgba(201,255,165,.6),rgba(94,203,166,.4),transparent);pointer-events:none}
        .sac-header{background:radial-gradient(ellipse at 0 0,rgba(146,218,87,.09),transparent 58%)}
        .sac-label{border-radius:999px;background:rgba(173,239,113,.08);padding:4px 8px;letter-spacing:.1em}
        .sac-menu-button{transition:background .18s ease,color .18s ease}.sac-menu-button:hover{background:#ffffff17;color:#fff}
        .sac-menu{backdrop-filter:blur(16px);background:rgba(12,21,15,.96)}
        .sac-header{border-radius:15px 15px 0 0}
        .sac-video-wrap{overflow:hidden;background:radial-gradient(ellipse at 50% 40%,#17251b,#030504 72%)}
        .sac-video-wrap video{max-height:580px}
        .sac-caption strong{letter-spacing:-.02em}
        .sac-cta{transition:transform .18s ease,box-shadow .18s ease,background .18s ease}.sac-cta:hover{transform:translateY(-1px);background:#caf692;box-shadow:0 8px 20px rgba(185,239,118,.16)}
        .sac-record-button{width:100%;min-height:34px;margin-top:8px;display:flex;align-items:center;justify-content:center;gap:7px;border:1px solid rgba(185,239,118,.2);border-radius:9px;background:rgba(185,239,118,.06);color:#c4e99f;font-size:10px;font-weight:700;cursor:pointer}.sac-record-button:hover{background:rgba(185,239,118,.13)}
        @media(prefers-reduced-motion:reduce){.sac-menu-button,.sac-cta{transition:none}}
      `}</style>
    </article>
    {showRecord && <AdRecordDashboard campaignId={ad.campaign_id} onClose={() => setShowRecord(false)} />}
    </>
  );
}
