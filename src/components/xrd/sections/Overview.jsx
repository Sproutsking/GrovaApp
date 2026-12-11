import React from "react";
import { Ring, VC } from "../shared/PrototypeShared.jsx";
import { Fingerprint, ScrollText, Clock, Link2, Users, FileText, ShieldCheck, GitBranch, BadgeCheck, Sparkles, Lock, ChevronRight } from "lucide-react";
import { TYPES, HEX, ST, St } from "../data/xrdData.js";

export function Overview({ own, vis, hid, vr, ev, go, subjectName = "Profile owner", liveLoading = false, liveError = "" }) {
  const ver = vis.filter((r) => r.ok).length, pct = vis.length ? Math.round((ver / vis.length) * 100) : null;
  const initial = subjectName.trim().charAt(0).toUpperCase() || "?";
  const Q = [["WHO?", "Identity & connected accounts", "Identity", Fingerprint], ["WHAT?", "Records and what they claim", "Records", ScrollText], ["WHEN?", "History and activity", "Activity", Clock], ["WHERE FROM?", "Source of every record", "Graph", Link2], ["WHO CAN ATTEST?", "Authority & permissions", "Remarks", Users], ["WHAT EVIDENCE EXISTS?", "Evidence linked to available records", "Evidence", FileText], ["IS IT VERIFIED?", "See saved verification status", "Verification", ShieldCheck], ["CAN IT BE TRACED?", "Follow any chain", "Chains", GitBranch]];
  return (<>
    <div className="pn row bg-grid glow ovh">
      <div className="ovp">
        <div className="ova"><span className="ova-ring" /><span className="ova-in">{initial}</span></div>
        <div className="ovr">{pct === null ? (!liveLoading && !liveError && <div className="mu sm" style={{ textAlign: "center" }}>{own ? "No records yet" : "No public records shared yet"}</div>) : <Ring pct={pct} />}</div>
      </div>
      <div className="fl ovt"><div className="chip g"><BadgeCheck size={11} />{own ? "Owner view" : "Public view"}</div><h1 className="ovn">{subjectName}</h1><div className="mu">Saved records are owner-authored unless independently verified. Linked evidence is shown separately.</div>
        <div className="ovb"><button className="btn p" onClick={() => go("Records")}>Browse records</button><button className="btn" onClick={() => go("XRC Oracle")}><Sparkles size={14} />Ask <span className="dsk">XRC&nbsp;</span>Oracle</button></div></div>
    </div>
    <div className="pn" style={{ marginBottom: 14 }}><h3>What this record can answer</h3><div className="qg">{Q.map(([q, d, s, I]) => <button key={q} className="qc" onClick={() => go(s)}><span className="qc-t"><span className="ico"><I size={16} /></span><span className="qc-go"><ChevronRight size={14} strokeWidth={2.4} /></span></span><span className="qc-b"><span className="qc-q">{q}</span><span className="qc-d">{d}</span></span></button>)}</div></div>
    {!liveLoading && !liveError && <>
    <div className="g4" style={{ margin: "14px 0" }}>{[[vis.length, "Records shown"], [ver, "Verified"], [vr.length, "Remarks"], [ev.length, "Evidence items"]].map(([n, l]) => <div className="stat" key={l}><b>{n}</b><span className="xs mu">{l}</span></div>)}</div>
    {!own && hid > 0 && <div className="sys row" style={{ marginBottom: 14 }}><Lock size={16} /><span className="fl sm">{hid} more record{hid > 1 ? "s exist" : " exists"} but the owner has restricted {hid > 1 ? "them" : "it"}.</span></div>}
    <div className="pn" style={{ marginBottom: 14 }}><div className="hrow"><h3 className="fl">Needs attention</h3><button className="btn s" onClick={() => go("Verification")}>All states</button></div><div className="col">{vis.filter((r) => ["MISMATCH", "REVOKED", "EXPIRED", "DISPUTED", "SOURCE UNAVAILABLE"].includes(r.st)).slice(0, 5).map((r) => <RecRow key={r.id} r={r} own={false} onClick={() => go("Verification", r.id)} />)}{!vis.some((r) => ["MISMATCH", "REVOKED", "EXPIRED", "DISPUTED", "SOURCE UNAVAILABLE"].includes(r.st)) && <div className="mu sm">No shared records currently need attention.</div>}</div></div>
    <div className="pn" style={{ marginBottom: 14 }}><div className="hrow"><h3 className="fl">Selected records</h3><button className="btn s" onClick={() => go("Records")}>See all</button></div><div className="col">{vis.slice(0, 4).map((r) => <RecRow key={r.id} r={r} own={own} onClick={() => go("Records", r.id)} />)}{!vis.length && <div className="mu sm">{own ? "Add an Education or Project record from Browse records to start building your XRC." : "No Education or Project records have been shared publicly."}</div>}</div></div>
    <div className="pn"><div className="hrow"><h3 className="fl">Latest remarks</h3><button className="btn s" onClick={() => go("Remarks")}>See all</button></div>{vr.slice(0, 2).map((m) => <div key={m.id} className="row" style={{ padding: "8px 0" }}><span className={`chip ${TYPES[m.type][0]}`}>{m.type}</span><span className="fl sm tr">{m.by} · {m.auth}</span><button className="btn s" onClick={() => go("Remarks")}>Open</button></div>)}{!vr.length && <div className="mu sm">No remarks are available for the records shared here.</div>}</div>
    </>}
  </>);
}

export const RecRow = ({ r, own, onClick }) => <button className="rec rr" style={{ "--t": HEX[ST[r.st].c] }} onClick={onClick}><div className="ico"><r.ic size={18} /></div><div className="fl"><div className="b tr">{r.t}</div><div className="xs mu tr">{r.k} · {r.s}</div></div><span className="rr-c"><St s={r.st} />{own && <span className={`chip ${VC(r.v)}`}>{r.v}</span>}</span></button>;
