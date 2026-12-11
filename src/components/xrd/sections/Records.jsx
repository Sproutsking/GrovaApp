import React from "react";
import { FileText, Fingerprint, GitBranch, Network, ShieldCheck, MessageSquareQuote, Clock, Lock, Link2, AlertTriangle, Ban, ScrollText, Layers, Settings as SettingsIcon, ChevronDown, ArrowLeft, ChevronRight, Share2, Sparkles, Plus, X, Copy } from "lucide-react";
import { useState, useEffect } from "react";
import { ST, HEX, St, TYPES } from "../data/xrdData.js";
import { Banner, Dd, Head, pl, tc } from "../shared/PrototypeShared.jsx";
import { runOf } from "../data/xrcService.js";
import { RecRow } from "./Overview.jsx";
import { LiveClaimComposer } from "./LiveClaimComposer.jsx";
import { InstitutionVerificationPanel } from "./InstitutionVerificationPanel.jsx";
import { buildXrcDeepLink } from "../../../services/evidence/xrdPublicShareService";
import { XRD_EDUCATION_LEVELS } from "../../../services/evidence/xrdEducationLevels";

export const SECI = { Claim: FileText, "Subject, issuer and source": Fingerprint, Provenance: GitBranch, Evidence: FileText, Relationships: Network, Verification: ShieldCheck, Remarks: MessageSquareQuote, History: Clock, Permissions: Lock, Chain: Link2, "Verification checks": ShieldCheck, Discrepancy: AlertTriangle, "Issuer status": Ban, "Run details": ScrollText, "Evidence used": FileText, "Source information": Link2, "Verification history": Clock, "Source identity": Fingerprint, Capabilities: Layers, Manage: SettingsIcon, "Connection history": Clock };

export const Sec = ({ t, n, open = false, tone = "", children }) => {
  const [o, setO] = useState(open), [ov, setOv] = useState(open), I = SECI[t] || Layers;
  useEffect(() => { if (!o) { setOv(false); return; } const x = setTimeout(() => setOv(true), 320); return () => clearTimeout(x); }, [o]);
  return (<section className={`sec ${o ? "open" : ""} ${ov ? "ov" : ""} ${tone ? "st-" + tone : ""}`}><button className="sec-h" onClick={() => setO(!o)} aria-expanded={o}><span className="sec-i"><I size={15} /></span><span className="b fl">{t}</span>{n != null && <span className="chip mono">{n}</span>}<span className="sec-x"><ChevronDown size={14} /></span></button><div className="sec-b"><div><div className="sec-p">{children}</div></div></div></section>);
};

export const KT = (v) => (typeof v !== "string" ? null : /^(Revoked|Failed|Expired|Mismatch)/i.test(v) ? "r" : /^(Verified|Active|Valid|Signature valid|Passed|Intact|Connected)/i.test(v) ? "g" : /^(Pending|Contested|Disputed|Sync failed)/i.test(v) ? "o" : null);

export const KV = ({ v }) => <div className="kvl">{v.map(([k, x]) => { const t = KT(x); return <div key={k} className="kvr"><span className="kvk mono">{k}</span><span className="kvd" /><span className="kvv">{t ? <span className={`chip ${t}`}><i className="kdot" />{x}</span> : x}</span></div>; })}</div>;

export function Records({ own, vis, hid, ev, vr, sel, go, back, setShare, liveLoading = false, liveError = "", liveNotice = "", evidenceChoices = [], onCreateClaim, onVisibilityChange, onEducationLevelChange, onInstitutionRequestCreated, profileId, subjectName = "Profile owner", profileHandle = "profile" }) {
  const [f, setF] = useState("All"), [sf, setSf] = useState("All");
  const [composeType, setComposeType] = useState(null);
  const [actionError, setActionError] = useState("");
  const [showInstitutionFlow, setShowInstitutionFlow] = useState(false);
  const [educationLevelSelection, setEducationLevelSelection] = useState("");
  const kinds = ["All", ...new Set(vis.map((r) => r.k))];
  const r = vis.find((x) => x.id === sel);
  const educationRecords = vis.filter((record) => record.k === "Academia");
  const existingEducationLevels = educationRecords.map((record) => record.educationLevel).filter(Boolean);
  const hasUncategorizedEducation = educationRecords.some((record) => !record.educationLevel);
  useEffect(() => {
    setShowInstitutionFlow(false);
    setEducationLevelSelection(r?.educationLevel || "");
    setActionError("");
  }, [sel, r?.educationLevel]);
  const updateVisibility = async (record, visibility) => {
    setActionError("");
    try {
      await onVisibilityChange(record, visibility);
    } catch (error) {
      setActionError(error?.message || "Record visibility could not be updated.");
    }
  };
  const updateEducationLevel = async (record) => {
    setActionError("");
    try {
      await onEducationLevelChange(record, educationLevelSelection);
    } catch (error) {
      setActionError(error?.message || "The Education category could not be saved.");
    }
  };
  if (r) {
    const re = ev.filter((e) => e.rec === r.id), rm = vr.filter((m) => m.rec === r.id), x = ST[r.st], sourceCheck = runOf(r);
    const rel = [["subject", subjectName], ["record source", r.src], ...rm.map((m) => ["remark", m.by + " (" + m.type.toLowerCase() + ")"])];
    return (<div className="fsv" style={{ position: "static", padding: 0, background: "none" }}>
      <button className="btn s" onClick={back} style={{ marginBottom: 14 }}><ArrowLeft size={13} />Back</button>
      <div className="pn bg-grid" style={{ padding: 20, marginBottom: 10 }}>
        <div className="row"><div className="hexf" style={{ "--t": HEX[x.c] }}><div><r.ic size={22} /></div></div><div className="fl"><div className="row" style={{ flexWrap: "wrap", gap: 6 }}><span className="chip">{r.k}</span><span className="chip mono">{r.id}</span></div><h1 style={{ margin: "6px 0 0", fontSize: 24, letterSpacing: "-.02em" }}>{r.t}</h1><div className="mu sm">{r.s}</div></div></div>
        <div style={{ marginTop: 16 }}><Banner r={r} /></div>
        {actionError && <div className="sys sm" role="alert" style={{ marginTop: 10 }}>{actionError}</div>}
        <button className="vbtn" onClick={() => go("Verification", r.id)}><span className="vbtn-i"><ShieldCheck size={22} /></span><span className="fl"><b>View source check</b><small>OPEN SAVED RESULTS ONLY</small></span><ChevronRight size={18} /></button>
        <div className="dock" style={{ marginTop: 10 }}>{[[FileText, "Evidence", () => go("Evidence", r.id), re.length], [GitBranch, "Chain", () => go("Chains", r.id)], [MessageSquareQuote, "Remarks", () => go("Remarks"), rm.length], [Share2, "Share", () => setShare(r)], [Sparkles, "Ask Oracle", () => go("XRC Oracle")]].map(([I, l, fn, cnt]) => <button key={l} className="act" onClick={fn}><I size={17} />{l}{cnt != null && <span className="chip mono nb">{cnt}</span>}</button>)}</div>
      </div>
      <Sec t="Claim" open><p style={{ margin: 0, fontSize: 15 }}>{r.claim}</p><div className="xs mu" style={{ marginTop: 8 }}>Owner-authored claim. An institution response confirms only the requested fields; it does not automatically verify the entire record.</div></Sec>
      <Sec t="Subject, issuer and source" open><KV v={[
        ["Subject", subjectName],
        ...(r.k === "Academia" ? [["Education category", r.educationLevelLabel || "Not categorized"]] : []),
        ...(r.structured_claim?.examBoard ? [["Examination board", r.structured_claim.examBoard]] : []),
        ...(r.structured_claim?.examYear ? [["Examination year", String(r.structured_claim.examYear)]] : []),
        ...(r.structured_claim?.resultStatus ? [["Result status claimed", r.structured_claim.resultStatus]] : []),
        ["Issuer or institution reported", r.iss],
        ["Source", r.src],
        ["Record type", r.k],
        ["Record ID", r.id],
        ["Created", r.d],
      ]} />
        {own && r.k === "Academia" && !r.educationLevel && <div className="pn col" style={{ marginTop: 12 }}>
          <div className="sm mu">This older Education record needs a category before XRC can enforce one Primary and one Secondary entry.</div>
          <label className="col xs mu">Categorize this record
            <select className="in" value={educationLevelSelection} onChange={(event) => setEducationLevelSelection(event.target.value)}>
              <option value="">Choose category</option>
              {XRD_EDUCATION_LEVELS.map(({ id, label }) => (
                <option key={id} value={id} disabled={existingEducationLevels.includes(id)}>{label}</option>
              ))}
            </select>
          </label>
          <button className="btn s" type="button" disabled={!educationLevelSelection} onClick={() => updateEducationLevel(r)}>Save category</button>
        </div>}</Sec>
      <Sec t="Provenance"><div className="chain" style={{ marginTop: 6 }}>{[["Record source", r.src], ["Saved source-check result", sourceCheck.resp], ["Linked evidence", `${re.length} item${re.length !== 1 ? "s" : ""}`], ["XRD record", r.id]].map(([k, v]) => <div key={k}><div className="xs mu">{k.toUpperCase()}</div><div>{v}</div></div>)}</div></Sec>
      <Sec t="Evidence" n={re.length}>{re.map((e) => <button key={e.id} className="mini" onClick={() => go("Evidence", e.id)}><FileText size={13} className="ac" /><span className="fl tr">{e.t}</span><span className="chip">{e.src}</span><ChevronRight size={14} className="mu" /></button>)}{!re.length && <span className="mu">No evidence visible to you.</span>}</Sec>
      <Sec t="Relationships" n={rel.length}>{rel.map(([a, b], i) => <div key={i} className="row" style={{ padding: "6px 0" }}><span className="chip mono">{a}</span><span className="fl">{b}</span></div>)}</Sec>
      <Sec t="Verification" open><div className="row" style={{ flexWrap: "wrap" }}><St s={r.st} full /><span className="fl" /><button className="btn s" onClick={() => go("Verification", r.id)}>Open source check</button></div><div className="sm mu" style={{ marginTop: 8 }}>{x.m}</div>
        {re.some((e) => e.type === "institutional_verification") && <div className="sys sm" style={{ marginTop: 10 }}>
          A signed institution response is linked as evidence. Its confirmation applies only to the fields requested and does not change the overall claim status.
        </div>}
        {own && r.k === "Academia" && r.educationLevel && r.educationLevel !== "tertiary" && <div className="sys sm" style={{ marginTop: 10 }}>
          {r.educationLevel === "secondary"
            ? "No approved examination-board connection is configured for this record yet. WAEC or another board can only be offered after an authorized source agreement and supported verification method are in place. Submitted documents remain evidence, not board verification."
            : "No approved Primary education source is configured for this record yet. Link relevant evidence if you have it; XRC will not label a document or self-authored claim as institution-verified."}
        </div>}
        {own && r.live && r.k === "Academia" && <div style={{ marginTop: 12 }}>
          <button className="btn p s" type="button" onClick={() => setShowInstitutionFlow((visible) => !visible)}>
            <ShieldCheck size={13} />{showInstitutionFlow ? "Close source flow" : "Connect education source"}
          </button>
          {showInstitutionFlow && <div style={{ marginTop: 12 }}>
            <InstitutionVerificationPanel
              key={`${r.id}-${r.educationLevel || "uncategorized"}`}
              profileId={profileId}
              record={r}
              onRequestCreated={onInstitutionRequestCreated}
            />
          </div>}
        </div>}
      </Sec>
      <Sec t="Remarks" n={rm.length}>{rm.map((m) => <div key={m.id} className="row" style={{ padding: "6px 0" }}><span className={`chip ${TYPES[m.type][0]}`}>{m.type}</span><span className="fl tr sm">{m.by} · {m.auth}</span></div>)}{!rm.length && <span className="mu">No remarks are available for this record.</span>}<div style={{ marginTop: 10 }}><button className="btn s" onClick={() => go("Remarks")}>Open remarks</button></div></Sec>
      <Sec t="History" n={r.hist.length}><div className="chain" style={{ marginTop: 6 }}>{r.hist.map(([d, e], i) => <div key={i}><div className="xs mu">{d}</div><div>{e}</div></div>)}</div></Sec>
      <Sec t="Permissions"><KV v={[["Who can see it", r.v], ["Evidence visibility", [...new Set(re.map((e) => e.acc))].join(", ") || "No linked evidence"]]} />
        {own && r.live && <div style={{ marginTop: 12 }}><Dd label="Visibility" v={r.v} o={[["PRIVATE", "PRIVATE"], ["PUBLIC", "PUBLIC"]]} set={(v) => updateVisibility(r, v.toLowerCase())} /></div>}</Sec>
      <Sec t="Chain"><p className="mu" style={{ marginTop: 0 }}>Trace this record from its source to its current status.</p><button className="btn p s" onClick={() => go("Chains", r.id)}><GitBranch size={13} />Open chain</button></Sec>
      <div className="stkpad" /><div className="stk"><button className="btn p" onClick={() => go("Verification", r.id)}>View source check</button><button className="btn" onClick={() => setShare(r)}>Share</button></div>
    </div>);
  }
  const list = vis.filter((x) => (f === "All" || x.k === f) && (sf === "All" || x.st === sf));
  return (<>
    <Head t="Records" s={own ? "Saved Education and Project records. Visibility is shown on each record." : "Education and Project records the owner has made public."}
      right={own && onCreateClaim && <div className="row" style={{ flexWrap: "wrap" }}><button className="btn s" onClick={() => setComposeType("education")}><Plus size={12} />Education</button><button className="btn p s" onClick={() => setComposeType("project")}><Plus size={12} />Project</button></div>} />
    {liveNotice && <div className="sys sm" role="status">{liveNotice}</div>}
    {composeType && <LiveClaimComposer
      recordType={composeType}
      evidenceChoices={evidenceChoices}
      existingEducationLevels={existingEducationLevels}
      hasUncategorizedEducation={hasUncategorizedEducation}
      onSave={onCreateClaim}
      onCancel={() => setComposeType(null)}
    />}
    <div className="ddr"><Dd filter label="Type" v={f} o={kinds.map((k) => [k, k === "All" ? "All records" : k, pl(vis.filter((r) => k === "All" || r.k === k).length, "record")])} set={setF} />
      <Dd filter label="Status" v={sf} o={[["All", "Any status", pl(vis.length, "record")], ...Object.keys(ST).filter((k) => k === sf || vis.some((r) => r.st === k)).map((k) => [k, tc(k), pl(vis.filter((r) => r.st === k).length, "record"), HEX[ST[k].c]])]} set={setSf} /></div>
    {(f !== "All" || sf !== "All") && <div className="fsum"><span>Showing <b>{list.length}</b> of {vis.length} records</span><button className="btn s" onClick={() => { setF("All"); setSf("All"); }}><X size={12} />Clear filters</button></div>}
    <div className="col">{list.map((x) => <RecRow key={x.id} r={x} own={own} onClick={() => go("Records", x.id)} />)}{!list.length && !liveLoading && !liveError && <div className="pn mu">{vis.length ? "No records match these filters." : "No live records are available yet."}</div>}</div>
    {!own && hid > 0 && <div className="sys row" style={{ marginTop: 14 }}><Lock size={16} /><span className="fl sm">{hid} restricted record{hid > 1 ? "s" : ""} not shown.</span></div>}
  </>);
}

export function ShareSheet({ r, profileHandle, profileId, onClose }) {
  const [copyState, setCopyState] = useState("");
  const shareUrl = profileHandle && profileId
    ? new URL(buildXrcDeepLink({ username: profileHandle, profileId, section: "Records", xrdRecordId: r.id }), window.location.origin).toString()
    : null;
  const copyLink = async () => {
    setCopyState("");
    try {
      if (!shareUrl || !navigator.clipboard?.writeText) throw new Error("A shareable record link is unavailable in this browser.");
      await navigator.clipboard.writeText(shareUrl);
      setCopyState("Record link copied.");
    } catch (error) {
      setCopyState(error.message || "The record link could not be copied.");
    }
  };
  return (<div className="mod fsm" onClick={onClose}><div onClick={(e) => e.stopPropagation()}><div className="row"><h3 className="fl" style={{ margin: 0, fontSize: 18 }}>Share record</h3><button className="ib" onClick={onClose}><X size={16} /></button></div>
    <div className="b" style={{ margin: "16px 0 4px" }}>{r.t}</div><div className="sm mu">{r.k} · {r.id}</div>
    {shareUrl && <div className="row mono sm" style={{ margin: "14px 0", padding: 12, border: "1px solid var(--bd)", borderRadius: 12 }}><span className="fl tr">{shareUrl}</span><button className="btn s" onClick={copyLink}><Copy size={12} />Copy link</button></div>}
    {copyState && <div className="sys sm" role="status">{copyState}</div>}
    {r.v !== "PUBLIC" ? <div className="sys sm row"><Lock size={16} /><span className="fl">This record is {r.v.toLowerCase()} and is not included in the public view.</span></div> : <div className="sys sm">The public view contains only records and evidence the owner has made public.</div>}</div></div>);
}

export function Kind(k, title, I) { return function KindView(c) { const l = c.vis.filter((r) => r.k === k); return (<><Head t={title} s={`${l.length} ${title.toLowerCase()} on this record.`} /><div className="col">{l.map((r) => <RecRow key={r.id} r={r} own={c.own} onClick={() => c.go("Records", r.id)} />)}{!l.length && <div className="pn mu">Nothing to show here yet.</div>}</div></>); }; }
