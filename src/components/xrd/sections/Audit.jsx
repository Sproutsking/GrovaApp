import React from "react";
import { useState } from "react";
import { Head, Sys } from "../shared/PrototypeShared.jsx";
import { Lock, X } from "lucide-react";
import { KV } from "./Records.jsx";

export function Audit({ own, go, recs = [], liveAuditEvents = [] }) {
  const [o, setO] = useState(null);
  const list = own ? liveAuditEvents : [];
  const affectedRecord = o?.rec ? recs.find((record) => record.id === o.rec) || null : null;
  return (<><Head t="Audit" s="Append-only history. Open an event to see who did it, under what authority, and what changed." />
    <div className="col">{list.map((a) => <button key={a.id} className="rec rr" onClick={() => setO(a)}><div className="ico" style={{ color: "var(--mu)" }}><Lock size={16} /></div><div className="fl"><div>{a.e}</div><div className="xs mu">{a.t}</div></div><span className="rr-c"><Sys label={a.tag} /></span></button>)}{!list.length && <div className="pn mu">No audit events are available.</div>}</div>
    {o && <div className="mod fsm" onClick={() => setO(null)}><div onClick={(e) => e.stopPropagation()}><div className="row"><h3 className="fl" style={{ margin: 0, fontSize: 18 }}>Audit event</h3><button className="ib" onClick={() => setO(null)}><X size={16} /></button></div>
      <p style={{ margin: "14px 0 6px" }}>{o.e}</p><Sys label={o.tag} />
      <div style={{ margin: "14px 0" }}><KV v={[["Timestamp", o.t], ["Actor", o.actor], ["Actor identity", o.aid], ["Authorization", o.auth], ["Affected record", affectedRecord?.t || "None"], ["Previous state", o.prev], ["New state", o.next], ["Source", o.src]]} /></div>
      <div className="row" style={{ flexWrap: "wrap" }}>{o.rec && <button className="btn s" onClick={() => { setO(null); go("Records", o.rec); }}>Open record</button>}{o.ev && <button className="btn s" onClick={() => { setO(null); go("Evidence", o.ev); }}>Related evidence</button>}{o.rec && <button className="btn s" onClick={() => { setO(null); go("Verification", o.rec); }}>Related verification</button>}</div>
      <div className="sys sm" style={{ marginTop: 14 }}>This entry cannot be edited or removed by the profile owner.</div></div></div>}</>);
}
