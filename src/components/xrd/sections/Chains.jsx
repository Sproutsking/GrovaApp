import React from "react";
import { FileText, Fingerprint, Link2, Radio } from "lucide-react";
import { Head, Dd } from "../shared/PrototypeShared.jsx";
import { runOf } from "../data/xrcService.js";
import { ST } from "../data/xrdData.js";

export const Nd = ({ I, tag, title, meta, tone = "", bg = "bg-circuit", onClick, id, children }) => (
  <div className={`nd ${bg} ${tone ? `t-${tone}` : ""}`} role={onClick ? "button" : undefined} onClick={onClick} style={{ cursor: onClick ? "pointer" : "default" }}>
    <div className="ndi"><I size={19} /></div>
    <div className="fl">
      <div className="row"><span className="xs ndt">{tag}</span><span className="fl" />{id && <span className="xs mono mu">{id}</span>}</div>
      <div className="b" style={{ fontSize: 15 }}>{title}</div>
      {meta && <div className="sm mu">{meta}</div>}
      {children}
    </div>
  </div>
);

export const Wire = ({ c = "" }) => <div className={`wire ${c}`} />;

export function Chains({ vis = [], ev = [], vr = [], sel, go }) {
  const record = vis.find((item) => item.id === sel) || vis[0];
  if (!record) {
    return <><Head t="Chains" s="Follow a saved record through its actual source, evidence, and status." /><div className="pn mu">No records are available to trace.</div></>;
  }

  const evidence = ev.filter((item) => item.rec === record.id);
  const remarks = vr.filter((item) => item.rec === record.id);
  const check = runOf(record);
  const sourceTitle = record.src || "Source not recorded";
  const nodeCount = 2 + evidence.length + remarks.length + (record.latestSourceCheck ? 1 : 0);

  return (
    <>
      <Head t="Chains" s="Follow a saved record through its actual source, evidence, and status." />
      {vis.length > 1 && <Dd label="Record" v={record.id} o={vis.map((item) => [item.id, item.t, item.k])} set={(id) => go("Chains", id)} />}
      <div className="g3 bg-grid" style={{ marginBottom: 18, padding: 10, border: "1px solid var(--bd)", borderRadius: 16 }}>
        {[[nodeCount, "Available nodes"], [evidence.length, "Linked evidence"], [record.st, "Record status"]].map(([value, label]) => (
          <div className="stat" key={label}><b>{value}</b><span className="xs mu">{label}</span></div>
        ))}
      </div>
      <div className="xs mu" style={{ letterSpacing: ".08em", margin: "0 0 10px" }}>PROVENANCE CHAIN</div>
      <Nd I={Link2} tag="RECORD SOURCE" tone="bl" title={sourceTitle} meta={record.src === "Owner-authored claim" ? "Claim entered by the profile owner" : "Source associated with the saved record"} />
      <Wire />
      {record.latestSourceCheck && <>
        <Nd I={Radio} tag="SAVED SOURCE CHECK" tone="bl" bg="bg-dots" title={check.result || "Result unavailable"} meta={check.resp} id={check.id || undefined} />
        <Wire />
      </>}
      <Nd I={FileText} tag={`EVIDENCE · ${evidence.length}`} tone="w" bg="bg-dots" title={evidence.length ? "Linked evidence" : "No linked evidence"}>
        {evidence.map((item) => <div key={item.id}>
          <button className="mini" onClick={() => go("Evidence", item.id)}><FileText size={13} className="ac" /><span className="fl tr">{item.t}</span></button>
          {item.type === "institutional_verification" && <div className="xs mu" style={{ padding: "0 10px 6px" }}>
            {item.src} · {item.verificationLabel}
          </div>}
        </div>)}
      </Nd>
      <Wire />
      <Nd I={record.ic} tag="XRD RECORD" title={record.t} meta={`${record.k} · ${record.st}`} id={record.id} bg="bg-grid" onClick={() => go("Records", record.id)} />
      {remarks.map((remark) => <React.Fragment key={remark.id}>
        <Wire />
        <Nd I={FileText} tag="REMARK" title={remark.type || "Record remark"} meta={remark.by || "Author unavailable"} id={remark.id} />
      </React.Fragment>)}
      <div className="sys bg-scan row" style={{ marginTop: 16 }}>
        <Fingerprint size={18} className="mu" />
        <div className="sm"><b>{ST[record.st]?.l || record.st}.</b> {check.resp}</div>
      </div>
    </>
  );
}
