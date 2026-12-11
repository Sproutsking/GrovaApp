import React from "react";
import { Head } from "../shared/PrototypeShared.jsx";

export function Activity({ vis = [], liveAuditEvents = [] }) {
  const A = [
    ...vis.filter((record) => record.live && ["Academia", "Projects"].includes(record.k))
      .map((record) => [record.d, `${record.k === "Academia" ? "Education" : "Project"} record created: ${record.t}`, record.ic, record.createdAt]),
    ...liveAuditEvents.map((event) => [event.t, event.e, null, event.created_at || event.t]),
  ].sort((a, b) => new Date(b[3] || 0) - new Date(a[3] || 0));
  return (<><Head t="Activity" s="Recent changes from saved XRD records and audit events." /><div className="pn"><div>{A.map(([d, text, Icon], index) => <div key={`${d}-${text}-${index}`} className="feed-i"><div className="feed-n">{Icon ? <Icon size={17} /> : null}</div><div className="fl"><div className="xs mu mono" style={{ letterSpacing: ".08em" }}>{String(d).toUpperCase()}</div><div>{text}</div></div></div>)}{!A.length && <div className="mu">No activity is available.</div>}</div></div></>);
}
