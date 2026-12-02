import React, { useEffect, useState } from "react";
import {
  ArrowLeft, CheckCircle, Clock3, Fingerprint, GitBranch, ShieldCheck, Sparkles, X,
} from "lucide-react";

const shortReference = (value) => {
  if (!value) return "Not recorded";
  const text = String(value);
  return text.length > 22 ? `${text.slice(0, 10)}…${text.slice(-8)}` : text;
};

const isStoredXrcRecord = (record) => (
  Boolean(record?.record_hash && record?.record_id && !record?._matchType)
);

export default function XrdRecordDossier({ record, xrcService, accessError = "", onClose }) {
  const [integrity, setIntegrity] = useState(null);
  const [checking, setChecking] = useState(false);
  const [integrityError, setIntegrityError] = useState("");
  const payload = record?.payload || {};
  const isPlatformMatch = ["post", "reel", "story"].includes(record?._matchType);
  const eventName = payload.event || (isPlatformMatch ? `${record._matchType}_match` : null);
  const title = isPlatformMatch
    ? `${record._matchType[0].toUpperCase()}${record._matchType.slice(1)}`
    : eventName
      ? String(eventName).replaceAll("_", " ")
      : record?.stream_type || "XRC record";
  const storedXrc = isStoredXrcRecord(record);

  useEffect(() => {
    setIntegrity(null);
    setIntegrityError("");
  }, [record?.record_id]);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  const checkIntegrity = async () => {
    if (!storedXrc || !xrcService?.verifyRecord || checking) return;
    setChecking(true);
    setIntegrityError("");
    try {
      const result = await xrcService.verifyRecord(record.record_id);
      setIntegrity(result);
      if (result?.error) setIntegrityError(result.error);
    } catch (error) {
      setIntegrityError(error?.message || "The XRC hash check could not be completed.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="xrd-record-backdrop" role="dialog" aria-modal="true" aria-label="XRD record">
      <section className="xrd-record-shell">
        <header className="xrd-record-header">
          <button type="button" aria-label="Back to Oracle results" onClick={onClose}><ArrowLeft size={16} /></button>
          <span className="xrd-record-mark"><Sparkles size={16} /></span>
          <div><strong>XRD · RECORD VIEW</strong><small>{record?.stream_type || "Platform evidence"}</small></div>
          <button type="button" aria-label="Close XRD record" onClick={onClose}><X size={16} /></button>
        </header>

        <main className="xrd-record-content">
          {accessError ? (
            <div className="xrd-record-error" role="alert">{accessError}</div>
          ) : (
            <>
              <section className="xrd-record-hero">
                <div className="xrd-record-orbit" aria-hidden="true">
                  <i /><i /><i />
                  <span><Sparkles size={21} /></span>
                </div>
                <div className="xrd-record-kicker"><span /> RECORD DOSSIER · {record?.stream_type || "PLATFORM"}</div>
                <h1>{title}</h1>
                {isPlatformMatch && payload.text && <p className="xrd-record-summary">{payload.text}</p>}
                <div className="xrd-record-meta">
                  <span><Clock3 size={13} />{record?.timestamp ? new Date(record.timestamp).toLocaleString() : "Time unavailable"}</span>
                  <span><Fingerprint size={13} />{shortReference(record?.record_id)}</span>
                </div>
              </section>

              <section className="xrd-record-panel">
                <div className="xrd-record-panel-heading"><h2>Record provenance</h2><GitBranch size={16} /></div>
                <dl>
                  <div><dt>Event</dt><dd>{title}</dd></div>
                  <div><dt>Stream</dt><dd>{record?.stream_type || "Platform match"}</dd></div>
                  <div><dt>Actor reference</dt><dd>{shortReference(record?.actor_id)}</dd></div>
                  <div><dt>Entity type</dt><dd>{payload.entity_type || (isPlatformMatch ? record._matchType : "Not recorded")}</dd></div>
                  <div><dt>Entity reference</dt><dd>{shortReference(payload.entity_id || payload.post_id || payload.reel_id || payload.story_id)}</dd></div>
                  <div><dt>Previous hash</dt><dd>{shortReference(record?.previous_hash)}</dd></div>
                  <div><dt>Record hash</dt><dd>{shortReference(record?.record_hash)}</dd></div>
                </dl>
              </section>

              <section className="xrd-record-integrity">
                <div className="xrd-record-panel-heading">
                  <div><span className="xrd-record-kicker">XRC INTEGRITY</span><h2>{integrity?.status ? integrity.status.replaceAll("_", " ") : "Not checked"}</h2></div>
                  {integrity?.status === "valid" ? <CheckCircle size={18} /> : <ShieldCheck size={18} />}
                </div>
                <p>A hash check concerns stored-record integrity only; it does not prove the event's underlying claim or human intent.</p>
                {integrityError && <div className="xrd-record-error" role="alert">{integrityError}</div>}
                {storedXrc && <button type="button" disabled={checking} onClick={checkIntegrity}>
                  <ShieldCheck size={14} />{checking ? "Checking…" : integrity ? "Check again" : "Check XRC integrity"}
                </button>}
                {!storedXrc && <span className="xrd-record-not-chain">This is a source search result, not a stored XRC-chain event.</span>}
              </section>
            </>
          )}
        </main>
      </section>
      <style>{`
        .xrd-record-backdrop{position:fixed;inset:0;z-index:120020;display:grid;place-items:center;padding:clamp(0px,2vw,22px);background:rgba(1,5,4,.82);backdrop-filter:blur(14px);color:#e8eee8;font-family:Manrope,Inter,system-ui,sans-serif}
        .xrd-record-shell{position:relative;width:min(820px,100%);height:min(92vh,820px);display:flex;flex-direction:column;overflow:hidden;border:1px solid rgba(163,230,53,.28);border-radius:20px;background:radial-gradient(ellipse at 70% 8%,rgba(16,185,129,.1),transparent 36%),linear-gradient(145deg,#060b08,#070b0b 60%,#050807);box-shadow:0 36px 110px rgba(0,0,0,.65),inset 0 1px rgba(255,255,255,.04)}
        .xrd-record-header{height:56px;flex:none;display:flex;align-items:center;gap:10px;padding:0 14px;border-bottom:1px solid rgba(255,255,255,.08);background:rgba(0,0,0,.55)}
        .xrd-record-header>button{width:32px;height:32px;display:grid;place-items:center;border:1px solid rgba(255,255,255,.1);border-radius:9px;background:rgba(255,255,255,.035);color:#d5e0d3;cursor:pointer}
        .xrd-record-header>button:last-child{margin-left:auto}
        .xrd-record-header>div{display:grid;gap:2px}.xrd-record-header strong{font:700 10px ui-monospace,monospace;letter-spacing:.1em;color:#d9f99d}.xrd-record-header small{font-size:10px;color:#879286}
        .xrd-record-mark{width:30px;height:30px;display:grid;place-items:center;border:1px solid rgba(163,230,53,.4);border-radius:9px;color:#a3e635;background:rgba(163,230,53,.06)}
        .xrd-record-content{position:relative;overflow:auto;padding:20px clamp(14px,4vw,30px) 28px}
        .xrd-record-content:before{position:absolute;content:"";pointer-events:none;inset:0;background-image:linear-gradient(rgba(163,230,53,.025) 1px,transparent 1px),linear-gradient(90deg,rgba(163,230,53,.025) 1px,transparent 1px);background-size:28px 28px;mask-image:linear-gradient(to bottom,#000,transparent 80%)}
        .xrd-record-hero,.xrd-record-panel,.xrd-record-integrity{position:relative;z-index:1}
        .xrd-record-hero{overflow:hidden;padding:18px;border:1px solid rgba(163,230,53,.2);border-radius:16px;background:radial-gradient(ellipse at 72% 45%,rgba(16,185,129,.11),transparent 45%),linear-gradient(120deg,rgba(132,204,22,.055),rgba(255,255,255,.018))}
        .xrd-record-orbit{position:absolute;right:26px;top:50%;width:115px;height:115px;transform:translateY(-50%);display:grid;place-items:center;opacity:.72}
        .xrd-record-orbit i{position:absolute;inset:0;border:1px solid rgba(163,230,53,.2);border-radius:50%;animation:xrdRecordOrbit 18s linear infinite}
        .xrd-record-orbit i:nth-child(2){inset:12px;border-style:dashed;animation-direction:reverse;animation-duration:24s}
        .xrd-record-orbit i:nth-child(3){inset:25px;border-color:rgba(16,185,129,.4);box-shadow:0 0 25px rgba(16,185,129,.08)}
        .xrd-record-orbit span{width:38px;height:38px;display:grid;place-items:center;border:1px solid #a3e635;border-radius:12px;color:#a3e635;background:#050a07;box-shadow:0 0 24px rgba(132,204,22,.22)}
        .xrd-record-kicker{display:flex;align-items:center;gap:7px;color:#a9c49b;font:700 9px ui-monospace,monospace;letter-spacing:.13em;text-transform:uppercase}
        .xrd-record-kicker>span{width:5px;height:5px;border-radius:50%;background:#a3e635;box-shadow:0 0 9px #a3e635}
        .xrd-record-hero h1{position:relative;max-width:70%;margin:12px 0 8px;font-size:clamp(22px,4vw,34px);line-height:1.1;letter-spacing:-.04em;text-transform:capitalize}
        .xrd-record-summary{max-width:65%;margin:0;color:#a7b3a5;font-size:12px;line-height:1.6;white-space:pre-wrap}
        .xrd-record-meta{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}.xrd-record-meta span{display:inline-flex;align-items:center;gap:6px;padding:6px 8px;border:1px solid rgba(255,255,255,.1);border-radius:8px;background:rgba(0,0,0,.25);color:#a6b1a3;font-size:10px}.xrd-record-meta svg{color:#a3e635}
        .xrd-record-panel,.xrd-record-integrity{margin-top:10px;padding:15px;border:1px solid rgba(255,255,255,.09);border-radius:14px;background:rgba(5,9,7,.82)}
        .xrd-record-panel-heading{display:flex;align-items:center;justify-content:space-between;gap:10px}.xrd-record-panel-heading>svg{color:#a3e635}
        .xrd-record-panel-heading h2{margin:0;font-size:14px;text-transform:capitalize}.xrd-record-panel dl{margin:12px 0 0}.xrd-record-panel dl>div{display:grid;grid-template-columns:minmax(110px,.5fr) minmax(0,1.5fr);gap:10px;padding:8px 0;border-top:1px solid rgba(255,255,255,.055)}.xrd-record-panel dt{color:#788578;font:600 9px ui-monospace,monospace;text-transform:uppercase;letter-spacing:.06em}.xrd-record-panel dd{margin:0;overflow-wrap:anywhere;color:#d3ddd0;font-size:11px}
        .xrd-record-integrity{background:linear-gradient(130deg,rgba(132,204,22,.04),rgba(16,185,129,.035))}
        .xrd-record-integrity h2{margin:4px 0 0;font-size:14px;text-transform:capitalize}.xrd-record-integrity p{margin:9px 0;color:#909c8e;font-size:10px;line-height:1.6}.xrd-record-integrity button{display:inline-flex;align-items:center;gap:7px;padding:8px 10px;border:1px solid rgba(163,230,53,.35);border-radius:9px;background:rgba(132,204,22,.09);color:#d9f99d;font-size:11px;font-weight:700;cursor:pointer}.xrd-record-integrity button:disabled{opacity:.55;cursor:wait}.xrd-record-not-chain{color:#879286;font-size:10px}
        .xrd-record-error{position:relative;z-index:2;padding:12px;border:1px solid rgba(248,113,113,.25);border-radius:10px;background:rgba(248,113,113,.06);color:#fecaca;font-size:12px}
        @keyframes xrdRecordOrbit{to{transform:rotate(360deg)}}
        @media(max-width:600px){.xrd-record-backdrop{padding:0}.xrd-record-shell{width:100%;height:100dvh;border-radius:0;border-left:0;border-right:0}.xrd-record-content{padding:13px 11px 22px}.xrd-record-hero{padding:14px}.xrd-record-orbit{right:7px;width:78px;height:78px;opacity:.5}.xrd-record-orbit span{width:30px;height:30px}.xrd-record-hero h1{max-width:75%;font-size:22px}.xrd-record-summary{max-width:72%;font-size:11px}.xrd-record-meta{gap:5px}.xrd-record-meta span{font-size:9px}.xrd-record-panel,.xrd-record-integrity{padding:12px}.xrd-record-panel dl>div{grid-template-columns:100px minmax(0,1fr)}}
        @media(prefers-reduced-motion:reduce){.xrd-record-orbit i{animation:none}}
      `}</style>
    </div>
  );
}
