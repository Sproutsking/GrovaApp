import React from "react";
import { KV } from "./Records.jsx";
import { HEX } from "../data/xrdData.js";
import { ArrowLeft, FileText, Lock, Check, GitBranch } from "lucide-react";
import { Head, VC, WARNST, Banner } from "../shared/PrototypeShared.jsx";

export function Blk({ b }) {
  if (b.k === "stats") return <div className="g3">{b.v.map(([n, l]) => <div className="stat" key={l}><b>{n}</b><span className="xs mu">{l}</span></div>)}</div>;
  if (b.k === "bar") return <div><div style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", gap: 2 }}>{b.v.map(([n, p, c]) => <div key={n} style={{ width: p + "%", background: c }} />)}</div><div className="row xs mu" style={{ flexWrap: "wrap", marginTop: 8, gap: 14 }}>{b.v.map(([n, p, c]) => <span key={n}><span style={{ color: c }}>●</span> {n} {p}%</span>)}</div></div>;
  if (b.k === "table") return <div style={{ overflowX: "auto" }}><table className="tb"><thead><tr>{b.h.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{b.r.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j === 0 && /^[0-9a-f]{7}$/.test(c) ? "mono ac" : ""}>{c}</td>)}</tr>)}</tbody></table></div>;
  if (b.k === "doc") return <div><div className="b" style={{ fontSize: 18, marginBottom: 8 }}>{b.t}</div>{b.p.map((p) => <p key={p} className="mu" style={{ margin: "0 0 10px" }}>{p}</p>)}</div>;
  if (b.k === "kv") return <KV v={b.v} />;
  if (b.k === "hex") return <div><div className="xs mono mu" style={{ letterSpacing: ".1em", marginBottom: 6 }}>SIGNATURE · HEX</div><div className="mono xs" style={{ wordBreak: "break-all", color: "#a3e635", background: "#000", border: "1px solid var(--bd)", borderLeft: "3px solid #a3e635", borderRadius: 10, padding: 12, lineHeight: 1.7 }}>{b.v}</div></div>;
  if (b.k === "cert") return <div className="paper"><div style={{ fontSize: 12, letterSpacing: ".2em" }}>{b.u.toUpperCase()}</div><div style={{ fontSize: 22, margin: "10px 0" }}>Certificate of Award</div><div style={{ fontSize: 12 }}>This is to certify that</div><div style={{ fontSize: 20, fontStyle: "italic", margin: "8px 0" }}>{b.n}</div><div style={{ fontSize: 13 }}>has been awarded the degree of<br /><b>{b.a}</b></div><div style={{ fontSize: 11, marginTop: 14 }}>{b.y} · Registry no. {b.no}</div></div>;
  return <div className="bg-scan" style={{ padding: 4 }}><div className="redb" style={{ width: "50%", marginBottom: 12 }} />{[95, 88, 92, 70, 90, 60].map((w, i) => <div key={i} className="redb" style={{ width: w + "%", marginBottom: 9 }} />)}<div className="chip r" style={{ marginTop: 6 }}>CONFIDENTIAL · content redacted in preview</div></div>;
}

export function Evidence({ own, ev, recs, sel, go, back }) {
  const all = ev;
  const e = sel && sel[0] === "e" ? all.find((x) => x.id === sel) : null;
  const rid = recs.some((record) => record.id === sel) ? sel : null;
  const rr = recs.find((r) => r.id === (e ? e.rec : rid));
  let list = rid ? all.filter((x) => x.rec === rid) : all;
  const title = e ? e.t : rid ? "Evidence" : null;
  const sub = e ? `${e.src} · supports ${rr.t}` : rid ? rr.t : "";
  const head = title ? <div className="fsh"><button className="ib" onClick={back} aria-label="Back"><ArrowLeft size={16} /></button><div className="fl"><div className="b tr" style={{ fontSize: 17 }}>{title}</div><div className="xs mu tr">{sub}</div></div></div> : <Head t="Evidence" s="Every item that supports a record, with where it came from." />;
  const Row = ({ x }) => { const lock = x.acc !== "PUBLIC" && !own; return (
    <button className="rec rr" style={{ "--t": HEX[VC(x.acc)] }} onClick={() => go("Evidence", x.id)}><div className="ico"><FileText size={18} /></div><div className="fl"><div className="b tr">{lock ? "Restricted evidence" : x.t}</div><div className="xs mu tr">{lock ? "Visible to approved viewers only" : `${x.f} · from ${x.src}`}</div></div><span className="rr-c"><span className={`chip ${VC(x.acc)}`}>{lock ? <Lock size={10} /> : null}{x.acc}</span></span></button>); };
  if (e) {
    const lock = e.acc !== "PUBLIC" && !own;
    return (<div className={sel ? "fsv" : ""}>{head}
      {lock ? <div className="pn bg-scan" style={{ textAlign: "center", padding: 36 }}><Lock size={30} className="mu" /><h3 style={{ marginTop: 12 }}>This evidence is restricted</h3><p className="mu sm">The owner has limited who can open it. Access requests are not available in this workspace.</p></div> : <>
        <div className="row" style={{ flexWrap: "wrap", marginBottom: 14 }}><span className="chip bl">{e.src}</span><span className={`chip ${VC(e.acc)}`}>{e.acc}</span>{e.verified ? <span className="chip g"><Check size={10} />{e.verificationLabel || "Provider-marked verified"}</span> : <span className="chip o">Saved evidence · not independently verified</span>}</div>
        {WARNST.includes(rr.st) && <Banner r={rr} onClick={() => go("Verification", rr.id)} />}
        <div className="pn" style={{ marginTop: 14 }}>
          <div className="xs mu mono" style={{ letterSpacing: ".1em", marginBottom: 8 }}>SAVED EVIDENCE DETAILS</div>
          <div className="row"><FileText size={18} className="ac" /><div className="fl"><div className="b">{e.type}</div><div className="xs mu">{e.url || e.f}</div></div></div>
          <div className="vwb bg-circuit" style={{ marginTop: 14 }}>{e.b.map((b, i) => <Blk key={i} b={b} />)}</div>
          <div className="vwf mono"><span>SAVED {e.d.toUpperCase()}</span><span>{e.verified ? (e.verificationLabel || "PROVIDER-MARKED VERIFIED").toUpperCase() : "SAVED EVIDENCE"}</span></div>
        </div>
        <div className="pn" style={{ marginTop: 14 }}><h3>Provenance</h3>
          <KV v={[["Provider", e.src], ["Added", e.d], ["Source reference", e.url || e.f], ["Supports", rr.t]]} />
          <div className="row" style={{ marginTop: 14, flexWrap: "wrap" }}><button className="btn p" onClick={() => go("Chains", rr.id)}><GitBranch size={14} />View chain</button><button className="btn" onClick={() => go("Records", rr.id)}>Open record</button></div></div></>}
    </div>);
  }
  return (<div className={sel ? "fsv" : ""}>{head}<div className="col">{list.map((x) => <Row key={x.id} x={x} />)}{!list.length && <div className="pn mu">No evidence visible.</div>}</div>
  </div>);
}
