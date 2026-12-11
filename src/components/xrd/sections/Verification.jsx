import React from "react";
import { useState } from "react";
import { ArrowLeft, FileText } from "lucide-react";
import { Head, Dd, pl, tc } from "../shared/PrototypeShared.jsx";
import { ST, HEX, St } from "../data/xrdData.js";
import { runOf } from "../data/xrcService.js";
import { Sec, KV } from "./Records.jsx";

export function Verification({ vis, recs, sel, go, back }) {
  const [statusFilter, setStatusFilter] = useState("All");
  const record = recs.find((item) => item.id === sel);
  if (record && vis.some((item) => item.id === record.id)) return <SourceCheckDetails record={record} go={go} back={back} />;

  const list = vis.filter((item) => statusFilter === "All" || item.st === statusFilter);
  return (
    <>
      <Head t="Verification" s="Record status and any source-check result that has actually been saved." />
      <div className="pn" style={{ marginBottom: 16 }}>
        <h3>Record status definitions</h3>
        {Object.entries(ST).map(([key, value]) => (
          <div key={key} className="stl" style={{ "--t": HEX[value.c] }}>
            <span style={{ width: 150, flex: "none" }}><St s={key} /></span>
            <span className="fl sm mu">{value.m}</span>
            <span className="chip mono">{vis.filter((item) => item.st === key).length}</span>
          </div>
        ))}
      </div>
      <Dd filter label="Show" v={statusFilter} o={[
        ["All", "All records", pl(vis.length, "record")],
        ...Object.keys(ST).filter((key) => key === statusFilter || vis.some((item) => item.st === key))
          .map((key) => [key, tc(key), pl(vis.filter((item) => item.st === key).length, "record"), HEX[ST[key].c]]),
      ]} set={setStatusFilter} />
      <div className="col">
        {list.map((item) => (
          <button key={item.id} className="rec rr" style={{ "--t": HEX[ST[item.st].c] }} onClick={() => go("Verification", item.id)}>
            <div className="ico"><item.ic size={18} /></div>
            <div className="fl"><div className="b tr">{item.t}</div><div className="xs mu tr">{ST[item.st].l}</div></div>
            <span className="rr-c"><St s={item.st} /></span>
          </button>
        ))}
        {!list.length && <div className="pn mu">No records are available in this status.</div>}
      </div>
    </>
  );
}

function SourceCheckDetails({ record, go, back }) {
  const check = record.latestSourceCheck;
  const run = runOf(record);
  const result = check?.result_status
    ? String(check.result_status).replaceAll("_", " ")
    : "No source check recorded";

  return (
    <div className="fsv" style={{ position: "static", padding: 0 }}>
      <div className="fsh">
        <button className="ib" onClick={back} aria-label="Back"><ArrowLeft size={16} /></button>
        <div className="fl"><div className="b tr" style={{ fontSize: 17 }}>Source check</div><div className="xs mu tr">{record.t} · {record.id}</div></div>
      </div>
      <div className="vd bg-dots" style={{ "--t": "#8a918a", marginBottom: 10 }}>
        <div className="vd-ring"><FileText size={28} /></div>
        <div className="fl">
          <div className="xs mono mu" style={{ letterSpacing: ".12em" }}>RECORD STATUS</div>
          <div className="b" style={{ fontSize: 20 }}><St s={record.st} full /></div>
          <p className="mu" style={{ margin: "6px 0 0" }}>{ST[record.st].m}</p>
        </div>
      </div>
      <Sec t="Saved source-check result" open>
        <p className="sm mu">{run.resp}</p>
        {check && <KV v={[
          ["Result", result],
          ["Provider", check.provider || "Not recorded"],
          ["Method", check.method || "Not recorded"],
          ["Started", check.started_at || "Not recorded"],
          ["Completed", check.completed_at || "Not recorded"],
          ["Changed fields", Array.isArray(check.checked_fields) && check.checked_fields.length ? check.checked_fields.join(", ") : "None recorded"],
        ]} />}
      </Sec>
      <div className="sys sm" style={{ marginTop: 12 }}>
        A saved evidence-snapshot comparison is not an issuer verification. Claims remain self-asserted unless independent verification is explicitly recorded.
      </div>
      <div className="row" style={{ flexWrap: "wrap", marginTop: 14 }}>
        <button className="btn" onClick={() => go("Records", record.id)}>Open record</button>
        <button className="btn" onClick={() => go("Evidence", record.id)}>View linked evidence</button>
      </div>
    </div>
  );
}
