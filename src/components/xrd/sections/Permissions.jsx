import React from "react";
import { useState } from "react";
import { FileText, Lock } from "lucide-react";
import { Head, Dd, VC } from "../shared/PrototypeShared.jsx";

export function Permissions({ recs = [], ev = [], go }) {
  const [dimension, setDimension] = useState("Visibility");
  const categories = [
    ["Visibility", "Who can see saved records"],
    ["Evidence access", "Visibility of linked evidence"],
    ["Authority", "Recorded attestations"],
  ];
  const recordById = new Map(recs.map((record) => [record.id, record]));

  return (
    <>
      <Head t="Permissions" s="Current visibility and recorded evidence access. Controls are only shown when backed by persisted data." />
      <Dd label="Dimension" v={dimension} o={categories.map(([key, description]) => [key, key, description])} set={setDimension} />
      {dimension === "Visibility" && (
        <div className="col">
          {recs.map((record) => (
            <div key={record.id} className="rec rr" style={{ cursor: "default" }}>
              <div className="ico"><record.ic size={18} /></div>
              <div className="fl"><div className="b tr">{record.t}</div><div className="xs mu">{record.k}</div></div>
              <span className="rr-c"><span className={`chip ${VC(record.v)}`}>{record.v}</span></span>
            </div>
          ))}
          {!recs.length && <div className="pn mu">No saved records have visibility settings yet.</div>}
        </div>
      )}
      {dimension === "Evidence access" && (
        <div className="col">
          {ev.map((item) => (
            <button key={item.id} className="rec rr" onClick={() => go("Evidence", item.id)}>
              <div className="ico"><FileText size={18} /></div>
              <div className="fl">
                <div className="b tr">{item.t}</div>
                <div className="xs mu tr">{recordById.get(item.rec)?.t || "Linked record"} · {item.src}</div>
              </div>
              <span className="rr-c"><span className={`chip ${VC(item.acc)}`}>{item.acc}</span></span>
            </button>
          ))}
          {!ev.length && <div className="pn mu">No linked evidence has access settings yet.</div>}
        </div>
      )}
      {dimension === "Authority" && (
        <div className="pn">
          <Lock size={16} className="mu" />
          <p className="sm mu">No attestations or authority grants are available in the loaded XRD data.</p>
        </div>
      )}
    </>
  );
}
