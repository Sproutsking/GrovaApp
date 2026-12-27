import React, { useEffect, useState } from "react";
import {
  ArrowLeft, BadgeCheck, Clock3, Fingerprint, Network, ShieldCheck, X,
} from "lucide-react";
import adCampaignService from "../../services/ads/adCampaignService";

const EVENT_TYPES = [
  ["impression", "Viewable impressions"],
  ["click", "Clicks"],
  ["follow", "Follows"],
  ["community_join", "Community joins"],
];

const formatCount = (value) => Number(value || 0).toLocaleString();
const formatEp = (value) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 4 });
const formatPercent = (value) => `${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 4 })}%`;
const shortId = (value) => value ? `${value.slice(0, 8)}…${value.slice(-4)}` : "Not captured";

export default function AdRecordDashboard({ campaignId, onClose }) {
  const [dossier, setDossier] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setDossier(null);
    setError("");
    setLoading(true);
    adCampaignService.getCampaignDossier(campaignId)
      .then((result) => {
        if (active) setDossier(result);
      })
      .catch((loadError) => {
        if (active) setError(loadError?.message || "The campaign record could not be loaded.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [campaignId]);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  const campaign = dossier?.campaign;
  const events = dossier?.events;
  const xrc = dossier?.xrc;
  const settlement = dossier?.settlement;
  const captured = Number(xrc?.event_records_captured || 0);
  const expected = Number(xrc?.event_records_expected || 0);
  const coverage = expected ? Math.min(100, (captured / expected) * 100) : 0;
  const canSeeCreators = Boolean(dossier?.access?.is_owner || dossier?.access?.is_accepted_creator);
  const isViewerParticipant = Boolean(dossier?.access?.is_viewer_participant);

  return (
    <div className="ard-backdrop" role="dialog" aria-modal="true" aria-label="Ad campaign record">
      <section className="ard-shell">
        <header className="ard-header">
          <button type="button" className="ard-icon" onClick={onClose} aria-label="Back to Ads Centre"><ArrowLeft size={17} /></button>
          <div className="ard-brand"><Network size={17} /><span><b>Campaign record</b><small>XRC Oracle dossier</small></span></div>
          <button type="button" className="ard-icon ard-close" onClick={onClose} aria-label="Close campaign record"><X size={17} /></button>
        </header>

        <main className="ard-main">
          {loading && <div className="ard-state" role="status">Tracing campaign activity and XRC provenance…</div>}
          {error && <div className="ard-error" role="alert">{error}</div>}
          {!loading && dossier && <>
            <section className="ard-hero">
              <div className="ard-kicker"><span /> AD RECORD / {String(campaign?.objective || "campaign").replaceAll("_", " ")}</div>
              <h1>{campaign?.name || "Campaign record"}</h1>
              <p>One campaign. Tracked events, rule-based shares, and settlement history—kept distinct and inspectable.</p>
              <div className="ard-hero-meta">
                <span><BadgeCheck size={14} /> {campaign?.status || "Campaign"}</span>
                <span><Clock3 size={14} /> {campaign?.starts_at ? new Date(campaign.starts_at).toLocaleDateString() : "Start not recorded"} – {campaign?.ends_at ? new Date(campaign.ends_at).toLocaleDateString() : "End not recorded"}</span>
              </div>
            </section>

            <section className="ard-section">
              <div className="ard-section-heading"><div><span className="ard-kicker">{isViewerParticipant ? "YOUR CONTRIBUTION" : "CAMPAIGN ACTIVITY"}</span><h2>{isViewerParticipant ? "Measured event shares." : "Tracked event totals."}</h2></div><Fingerprint size={19} /></div>
              <p className="ard-copy">{isViewerParticipant
                ? "Your percentage is your recorded events divided by all recorded events of the same type. Different actions are not blended into a single score."
                : "These totals count server-recorded events. Creator shares and settlement allocations are shown separately below."}</p>
              <div className="ard-event-grid">
                {EVENT_TYPES.map(([type, label]) => {
                  const yourCount = events?.mine?.[type] || 0;
                  const totalCount = events?.totals?.[type] || 0;
                  const share = events?.my_shares_pct?.[type] || 0;
                  return (
                    <article className="ard-event-card" key={type}>
                      <span>{label}</span>
                      {isViewerParticipant ? <>
                        <strong>{formatCount(yourCount)} <small>of {formatCount(totalCount)}</small></strong>
                        <div className="ard-share-line"><i style={{ width: `${Math.min(100, Number(share) || 0)}%` }} /></div>
                        <b>{formatPercent(share)} <small>of tracked {type.replaceAll("_", " ")}</small></b>
                      </> : <>
                        <strong>{formatCount(totalCount)}</strong>
                        <b>Tracked {type.replaceAll("_", " ")}</b>
                      </>}
                    </article>
                  );
                })}
              </div>
            </section>

            <section className="ard-section ard-oracle">
              <div className="ard-section-heading"><div><span className="ard-kicker">XRC / XTRC PROVENANCE</span><h2>Recorded, not overstated.</h2></div><ShieldCheck size={19} /></div>
              <div className="ard-provenance-grid">
                <div><span>Unique audience participants</span><strong>{formatCount(events?.totals?.unique_viewers)}</strong></div>
                <div><span>Event records captured</span><strong>{formatCount(captured)} <small>/ {formatCount(expected)}</small></strong></div>
                <div><span>Settlement records captured</span><strong>{formatCount(xrc?.settlement_records_captured)}</strong></div>
                <div><span>Settlement rule</span><strong>{settlement?.rule_version || "creator-market-v1"}</strong></div>
              </div>
              <div className="ard-share-line ard-coverage"><i style={{ width: `${coverage}%` }} /></div>
              <p className="ard-copy">Ad events are written to XTRC. Capture coverage links each tracked event to its XRC record; this view does not cryptographically verify the whole stream, prove human attention, or independently validate an action.</p>
            </section>

            {canSeeCreators && <section className="ard-section">
              <div className="ard-section-heading"><div><span className="ard-kicker">CREATOR ATTRIBUTION</span><h2>Who delivered the reach.</h2></div><Network size={19} /></div>
              <p className="ard-copy">Viewers remain anonymous here. Event shares are per event type. The current settlement rule allocates 70% to reach and 30% to outcomes; pool shares use actual settled EP against each original pool.</p>
              {dossier.creator_attribution?.length ? <div className="ard-table-wrap">
                <table className="ard-table">
                  <thead><tr><th>Creator</th><th>Impressions</th><th>Clicks</th><th>Follows</th><th>Community joins</th><th>Reach payout</th><th>Outcome payout</th><th>Creator pool</th></tr></thead>
                  <tbody>{dossier.creator_attribution.map((creator, index) => <tr key={`${creator.creator_name}-${index}`}>
                    <td>{creator.creator_name}</td>
                    <td>{formatCount(creator.events?.impression)} <small>{formatPercent(creator.event_shares_pct?.impression)}</small></td>
                    <td>{formatCount(creator.events?.click)} <small>{formatPercent(creator.event_shares_pct?.click)}</small></td>
                    <td>{formatCount(creator.events?.follow)} <small>{formatPercent(creator.event_shares_pct?.follow)}</small></td>
                    <td>{formatCount(creator.events?.community_join)} <small>{formatPercent(creator.event_shares_pct?.community_join)}</small></td>
                    <td>{settlement?.settled ? `${formatEp(creator.settlement_ep?.reach)} EP` : "Pending"} <small>{settlement?.settled ? `${formatPercent(creator.settlement_shares_pct?.reach_pool)} of reach pool` : "Not settled"}</small></td>
                    <td>{settlement?.settled ? `${formatEp(creator.settlement_ep?.outcome)} EP` : "Pending"} <small>{settlement?.settled ? `${formatPercent(creator.settlement_shares_pct?.outcome_pool)} of outcome pool` : "Not settled"}</small></td>
                    <td>{settlement?.settled ? `${formatEp(creator.settlement_ep?.total)} EP` : "Pending"} <small>{settlement?.settled ? `${formatPercent(creator.settlement_shares_pct?.creator_pool)} of creator pool` : "Not settled"}</small></td>
                  </tr>)}</tbody>
                </table>
              </div> : <div className="ard-empty">No accepted creators have recorded campaign activity yet.</div>}
              <div className="ard-pool-summary">
                <span>Reach pool <b>{formatEp(settlement?.reach_pool_ep)} EP</b></span>
                <span>Outcome pool <b>{formatEp(settlement?.outcome_pool_ep)} EP</b></span>
                <span>Creator pool paid <b>{formatEp(settlement?.creator_paid_ep)} EP</b></span>
                <span>Commission / refund <b>{formatEp(settlement?.commission_ep)} / {formatEp(settlement?.refund_ep)} EP</b></span>
                <span>Settlement <b>{settlement?.settled ? "Complete" : "Pending"}</b></span>
              </div>
            </section>}

            <section className="ard-section">
              <div className="ard-section-heading"><div><span className="ard-kicker">YOUR EVIDENCE</span><h2>Recent recorded activity.</h2></div><Clock3 size={19} /></div>
              {events?.my_recent_events?.length ? <div className="ard-timeline">
                {events.my_recent_events.map((event, index) => (
                  <article className="ard-timeline-row" key={`${event.event_type}-${event.created_at}-${index}`}>
                    <i />
                    <div><strong>{event.event_type.replaceAll("_", " ")}</strong><span>Through {event.creator_name} · {new Date(event.created_at).toLocaleString()}</span></div>
                    <small
                      className={event.xrc_captured ? "captured" : "pending"}
                      title={event.xrc_record_hash || undefined}
                    >
                      {event.xrc_captured
                        ? `XTRC #${event.xrc_sequence || "—"} · ${shortId(event.xrc_record_id)} · hash ${shortId(event.xrc_record_hash)}`
                        : "XRC capture pending"}
                    </small>
                  </article>
                ))}
              </div> : <div className="ard-empty">Your campaign events will appear here after they are recorded.</div>}
            </section>

            <footer className="ard-footer"><ShieldCheck size={15} /> Access is limited to the advertiser, accepted creators, and authenticated viewers with a recorded campaign event. Viewer identities are never shown to other participants.</footer>
          </>}
        </main>
      </section>
      <style>{`
        .ard-backdrop{position:fixed;inset:0;z-index:120010;display:grid;place-items:center;padding:clamp(0px,2vw,24px);background:rgba(1,5,3,.78);backdrop-filter:blur(16px);color:#eff5ed;font-family:Manrope,Inter,system-ui,sans-serif}
        .ard-shell{position:relative;width:min(1080px,100%);height:min(94vh,900px);display:flex;flex-direction:column;overflow:hidden;border:1px solid rgba(206,255,190,.18);border-radius:24px;background:radial-gradient(ellipse at 82% 0,rgba(142,213,74,.12),transparent 30%),linear-gradient(145deg,#0b1510,#070d0a 60%,#090e11);box-shadow:0 40px 130px rgba(0,0,0,.62),inset 0 1px rgba(255,255,255,.05)}
        .ard-header{height:64px;flex:none;display:flex;align-items:center;gap:12px;padding:0 20px;border-bottom:1px solid rgba(221,255,224,.09);background:rgba(8,15,11,.78)}
        .ard-icon{width:35px;height:35px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.13);border-radius:11px;background:rgba(255,255,255,.04);color:inherit;cursor:pointer}.ard-icon:hover{background:rgba(255,255,255,.1)}
        .ard-brand{display:flex;align-items:center;gap:10px;color:#b8ee88}.ard-brand span{display:grid;gap:2px}.ard-brand b{color:#eef5e9;font-size:12px}.ard-brand small{color:#819187;font-size:9px}.ard-close{margin-left:auto}
        .ard-main{width:min(920px,100%);margin:0 auto;padding:24px clamp(16px,4vw,36px) 46px;overflow:auto;scrollbar-color:#40563d #0a110d}
        .ard-hero{position:relative;overflow:hidden;padding:clamp(24px,4vw,42px);border:1px solid rgba(189,239,130,.2);border-radius:22px;background:radial-gradient(circle at 88% 12%,rgba(180,237,120,.16),transparent 30%),linear-gradient(130deg,rgba(26,42,29,.9),rgba(8,17,12,.94));box-shadow:inset 0 1px rgba(255,255,255,.05)}
        .ard-hero:after{position:absolute;content:"";width:240px;height:240px;right:-80px;bottom:-170px;border:1px solid rgba(190,245,145,.18);border-radius:50%;box-shadow:0 0 0 28px rgba(190,245,145,.025),0 0 0 60px rgba(190,245,145,.018);pointer-events:none}
        .ard-kicker{display:flex;align-items:center;gap:8px;color:#b7e88b;font-size:9px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}.ard-kicker>span{width:6px;height:6px;border-radius:50%;background:#c2f384;box-shadow:0 0 12px rgba(194,243,132,.65)}
        .ard-hero h1{position:relative;z-index:1;margin:15px 0 9px;font-size:clamp(30px,5vw,52px);line-height:1.04;letter-spacing:-.055em}.ard-hero p,.ard-copy{max-width:760px;color:#9eada1;font-size:11px;line-height:1.75}.ard-hero p{margin:0}
        .ard-hero-meta{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}.ard-hero-meta span{display:flex;align-items:center;gap:7px;padding:8px 10px;border:1px solid rgba(255,255,255,.1);border-radius:999px;background:rgba(0,0,0,.16);color:#b4c3b4;font-size:10px;text-transform:capitalize}.ard-hero-meta svg{color:#b9ed8e}
        .ard-section{margin-top:16px;padding:clamp(17px,3vw,26px);border:1px solid rgba(218,255,223,.1);border-radius:18px;background:linear-gradient(145deg,rgba(17,29,21,.78),rgba(8,14,11,.78));box-shadow:0 18px 50px rgba(0,0,0,.14),inset 0 1px rgba(255,255,255,.025)}
        .ard-section-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}.ard-section-heading>svg{color:#b4e881}.ard-section-heading h2{margin:7px 0 0;font-size:19px;letter-spacing:-.03em}.ard-copy{margin:10px 0 16px}
        .ard-event-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}.ard-event-card{min-width:0;padding:14px;border:1px solid rgba(255,255,255,.09);border-radius:13px;background:rgba(4,10,7,.38)}.ard-event-card>span,.ard-provenance-grid span{display:block;color:#9aa99d;font-size:9px;line-height:1.5}.ard-event-card>strong{display:block;margin:10px 0 8px;font-size:21px;letter-spacing:-.04em}.ard-event-card>strong small{color:#718176;font-size:10px;font-weight:500;letter-spacing:0}.ard-share-line{height:4px;overflow:hidden;border-radius:8px;background:rgba(255,255,255,.09)}.ard-share-line i{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#9bd75d,#5bc6a3);box-shadow:0 0 12px rgba(137,217,106,.3)}.ard-event-card>b{display:block;margin-top:8px;color:#bfe994;font-size:10px}.ard-event-card>b small{color:#78877c;font-size:9px;font-weight:500}
        .ard-oracle{border-color:rgba(103,201,160,.18);background:linear-gradient(135deg,rgba(16,35,27,.76),rgba(8,14,12,.85))}.ard-provenance-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:17px 0}.ard-provenance-grid>div{padding:12px;border:1px solid rgba(123,218,170,.13);border-radius:12px;background:rgba(3,10,8,.35)}.ard-provenance-grid strong{display:block;margin-top:7px;color:#d9f4d0;font-size:17px}.ard-provenance-grid strong small{color:#81968a;font-size:11px;font-weight:500}.ard-coverage{height:5px}.ard-oracle .ard-copy{margin-bottom:0}
        .ard-table-wrap{overflow:auto;border:1px solid rgba(255,255,255,.08);border-radius:12px}.ard-table{width:100%;border-collapse:collapse;min-width:900px}.ard-table th,.ard-table td{padding:12px 13px;border-bottom:1px solid rgba(255,255,255,.06);text-align:left;font-size:10px}.ard-table th{color:#8e9f91;font-weight:700;letter-spacing:.06em;text-transform:uppercase;background:rgba(0,0,0,.15)}.ard-table td{color:#dce7dc}.ard-table td small{display:block;margin-top:4px;color:#a8dd80;font-size:9px}.ard-table tr:last-child td{border-bottom:0}.ard-pool-summary{display:flex;flex-wrap:wrap;gap:10px;margin-top:12px}.ard-pool-summary span{display:flex;gap:7px;padding:8px 10px;border:1px solid rgba(255,255,255,.08);border-radius:9px;color:#8fa092;font-size:9px}.ard-pool-summary b{color:#d6e8d1}
        .ard-timeline{display:grid;gap:0;margin-top:15px}.ard-timeline-row{position:relative;display:grid;grid-template-columns:12px minmax(0,1fr) auto;align-items:center;gap:11px;padding:11px 0;border-bottom:1px solid rgba(255,255,255,.06)}.ard-timeline-row:last-child{border-bottom:0}.ard-timeline-row>i{width:7px;height:7px;border-radius:50%;background:#b4e881;box-shadow:0 0 12px rgba(180,232,129,.35)}.ard-timeline-row>div{display:grid;gap:4px}.ard-timeline-row strong{color:#e2ece0;font-size:10px;text-transform:capitalize}.ard-timeline-row span,.ard-timeline-row>small{color:#849487;font-size:9px}.ard-timeline-row>small{max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ard-timeline-row>small.captured{color:#a6d980}.ard-timeline-row>small.pending{color:#c6a86e}.ard-empty{padding:14px;border:1px dashed rgba(255,255,255,.13);border-radius:11px;color:#87968a;font-size:10px}
        .ard-footer{display:flex;align-items:flex-start;gap:9px;margin:15px 4px 0;color:#7f9084;font-size:9px;line-height:1.65}.ard-footer svg{flex:none;color:#a4d47b}.ard-state,.ard-error{padding:25px;border:1px solid rgba(255,255,255,.1);border-radius:13px;color:#aebcaf;font-size:12px}.ard-error{border-color:rgba(255,125,115,.25);background:rgba(255,92,79,.07);color:#ffb5ad}
        @media(max-width:680px){.ard-backdrop{padding:0}.ard-shell{height:100vh;border-radius:0;border-left:0;border-right:0}.ard-main{padding:15px 13px 34px}.ard-header{padding:0 13px}.ard-event-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.ard-provenance-grid{grid-template-columns:1fr}.ard-provenance-grid>div{display:flex;align-items:center;justify-content:space-between;gap:12px}.ard-provenance-grid strong{margin:0;text-align:right}.ard-timeline-row{grid-template-columns:10px minmax(0,1fr)}.ard-timeline-row>small{grid-column:2}.ard-hero-meta{gap:7px}.ard-hero-meta span{font-size:9px}}
        @media(prefers-reduced-motion:reduce){.ard-icon{transition:none}}
        /* Keep the record view on the same solid-black, etched-linework system as Ads Centre. */
        .ard-backdrop{background:#000;backdrop-filter:none}
        .ard-shell{background-color:#030303;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='180' viewBox='0 0 220 180'%3E%3Cpath d='M220 22h-30v20h-26v18h-32M220 146h-24v-20h-30M0 94h24V74h22V54h28M78 0v18h18v18' fill='none' stroke='%239cff00' stroke-opacity='.14'/%3E%3Ccircle cx='132' cy='60' r='2' fill='%239cff00' fill-opacity='.26'/%3E%3Ccircle cx='46' cy='74' r='2' fill='%23d7e4d2' fill-opacity='.22'/%3E%3C/svg%3E");background-repeat:repeat;border-color:#9cff0033}
        .ard-header{background:#030303;border-color:#ffffff16}
        .ard-hero,.ard-section,.ard-oracle{background-color:#050505;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='150' viewBox='0 0 200 150'%3E%3Cpath d='M200 20h-26v20h-24v20h-18M200 118h-18V98h-20M20 150v-20h20v-18h20' fill='none' stroke='%239cff00' stroke-opacity='.12'/%3E%3Ccircle cx='132' cy='60' r='2' fill='%239cff00' fill-opacity='.22'/%3E%3C/svg%3E");background-position:right top;background-repeat:no-repeat;background-size:200px 150px;border-color:#ffffff19;box-shadow:inset 0 1px #ffffff08}
        .ard-hero:after{box-shadow:0 0 0 28px #9cff0008,0 0 0 60px #9cff0005}
        .ard-event-card,.ard-provenance-grid>div,.ard-table th{background-color:#030303}
        .ard-share-line i{background:#9cff00;box-shadow:0 0 10px #9cff0040}
        @media(max-width:680px){.ard-shell{background-repeat:repeat}}
      `}</style>
    </div>
  );
}
