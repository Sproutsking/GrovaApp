import React from "react";
import { Fingerprint, FileText, Network, ChevronRight } from "lucide-react";
import { HEX, ST, IC, St } from "../data/xrdData.js";
import { useState, useRef, useEffect } from "react";
import { Head } from "../shared/PrototypeShared.jsx";

export const GC = { x: 420, y: 290 };

export const GR = [null, [138, 95], [254, 175], [355, 245]];

export const gp = (ring, a) => (ring ? [GC.x + Math.cos((a * Math.PI) / 180) * GR[ring][0], GC.y + Math.sin((a * Math.PI) / 180) * GR[ring][1]] : [GC.x, GC.y]);

export const gq = (a, b, k = 0.12) => [(a[0] + b[0]) / 2 - (b[1] - a[1]) * k, (a[1] + b[1]) / 2 + (b[0] - a[0]) * k];

export const LAYER = { Person: "Identity", Identity: "Identity", Credential: "Records", Employment: "Records", Project: "Records", Contribution: "Records", Evidence: "Evidence", Institution: "Relationships", Organization: "Relationships", Community: "Relationships", Remark: "Relationships", Achievement: "Reputation" };

export const LAYERS = [["Identity", "Who it belongs to"], ["Records", "What is established"], ["Evidence", "What supports it"], ["Relationships", "How it connects"], ["Reputation", "What history emerges"]];

export const LCOL = { Identity: "#60a5fa", Records: "#a3e635", Evidence: "#d4d8d2", Relationships: "#fbbf24", Reputation: "#f0abfc" };

export const GBASE = { Person: "#a3e635", Evidence: "#d4d8d2", Remark: "#fbbf24", Organization: "#c4b5fd" };

export const GALERT = ["DISPUTED", "MISMATCH", "REVOKED"];

export const TC = { Person: "#a3e635", Identity: "#60a5fa", Credential: "#c4b5fd", Project: "#a3e635", Evidence: "#8a918a", Remark: "#fbbf24" };

export const hexp = (x, y, r) => [0, 1, 2, 3, 4, 5].map((k) => { const a = ((60 * k - 90) * Math.PI) / 180; return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`; }).join(" ");

export function GShape({ t, x, y, c, on }) {
  const p = { fill: "#030503", stroke: c, strokeWidth: on ? 3 : 2, className: "gsh" };
  if (t === "Person") return <><polygon points={hexp(x, y, 38)} fill="none" stroke={c} strokeOpacity=".4" /><polygon points={hexp(x, y, 30)} fill={c} stroke={c} strokeWidth="2" className="gsh" /></>;
  if (t === "Identity") return <><circle cx={x} cy={y} r="26" fill="none" stroke={c} strokeOpacity=".35" strokeDasharray="2 4" /><circle cx={x} cy={y} r="19" {...p} /></>;
  if (t === "Institution") return <polygon points={`${x},${y - 24} ${x + 24},${y} ${x},${y + 24} ${x - 24},${y}`} {...p} />;
  if (t === "Organization") return <rect x={x - 19} y={y - 19} width="38" height="38" rx="10" {...p} />;
  if (t === "Evidence") return <><path d={`M${x - 14} ${y - 18}h19l9 9v27h-28z`} {...p} /><path d={`M${x + 5} ${y - 18}v9h9`} fill="none" stroke={c} strokeOpacity=".6" /></>;
  if (t === "Remark") return <path d={`M${x - 17} ${y - 13}h34a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4h-20l-8 7v-7h-6a4 4 0 0 1-4-4v-16a4 4 0 0 1 4-4z`} {...p} />;
  return <polygon points={hexp(x, y, 23)} {...p} />;
}

export function Graph({ own, vis, ids, ev = [], go, subjectName = "Profile owner" }) {
  const [h, setH] = useState(null), [hv, setHv] = useState(null), [lay, setLay] = useState("All");
  const [pan, setPan] = useState([0, 0]), [cw, setCw] = useState(840), [drag, setDrag] = useState(false);
  const box = useRef(null), ds = useRef(null), moved = useRef(false);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const m = () => setCw(el.clientWidth || 840); m();
    if (typeof ResizeObserver === "undefined") { window.addEventListener("resize", m); return () => window.removeEventListener("resize", m); }
    const ro = new ResizeObserver(m); ro.observe(el); return () => ro.disconnect();
  }, []);
  /* The view is centred by default. On narrow screens the scale stays readable and the rest is reached by dragging. */
  const vw = cw >= 700 ? 840 : cw * 1.2, vh = (vw * 580) / 840, vx = GC.x - vw / 2 - pan[0], vy = GC.y - vh / 2 - pan[1];
  const clampP = (v) => Math.max(-700, Math.min(700, v));
  const pd = (e) => { if (e.button !== undefined && e.button !== 0) return; ds.current = { x: e.clientX, y: e.clientY, p: pan, id: e.pointerId }; moved.current = false; };
  const pm = (e) => {
    const s0 = ds.current; if (!s0) return;
    const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
    if (!moved.current) { if (Math.hypot(dx, dy) < 5) return; moved.current = true; setDrag(true); setHv(null); try { e.currentTarget.setPointerCapture(s0.id); } catch (_) {} }
    const k = vw / (e.currentTarget.clientWidth || 1);
    setPan([clampP(s0.p[0] + dx * k), clampP(s0.p[1] + dy * k)]);
  };
  const pu = () => { ds.current = null; setDrag(false); setTimeout(() => { moved.current = false; }, 0); };
  const liveRecords = vis.filter((record) => record.live && ["Academia", "Projects"].includes(record.k));
  const liveEvidence = ev.filter((item) => liveRecords.some((record) => record.id === item.rec));
  const identityNodes = ids.map((identity, index) => {
    const angle = -90 + (360 * index) / Math.max(ids.length, 1);
    const id = `identity-${identity.id}`;
    return [id, identity.n, "Identity", 1, angle, identity.ic, identity];
  });
  const liveEvidenceNodes = liveEvidence.map((item, index) => [
    item.id, item.t.length > 18 ? `${item.t.slice(0, 17)}…` : item.t, "Evidence", 3,
    -8 + (360 * index) / Math.max(liveEvidence.length, 1), FileText,
  ]);
  const records = liveRecords.map((record, index) => {
    const angle = 200 + (360 * index) / Math.max(liveRecords.length, 1);
    return [record.id, record.t.length > 18 ? `${record.t.slice(0, 17)}…` : record.t, record.k === "Academia" ? "Credential" : "Project", 2, angle, record.ic];
  });
  const identitiesByNode = new Map(identityNodes.map((node) => [node[0], node[6]]));
  const ge = [
    ...ids.map((identity) => ["E", `identity-${identity.id}`, "has_binding", `Saved ${identity.s.toLowerCase()} external account binding. This does not verify profile claims.`]),
    ...liveRecords.map((record) => ["E", record.id, record.k === "Academia" ? "claims_education" : "claims_project", `Owner-authored ${record.k === "Academia" ? "education" : "project"} claim.`]),
    ...liveEvidence.map((item) => [item.rec, item.id, "supported_by", `${item.verified ? "Provider-marked" : "Saved"} evidence linked to the record.`]),
  ];
  const ns = [
    ["E", subjectName, "Person", 0, 0, Fingerprint],
    ...identityNodes,
    ...records,
    ...liveEvidenceNodes,
  ];
  const P = Object.fromEntries(ns.map((n) => [n[0], n])), es = ge.filter((e) => P[e[0]] && P[e[1]]);
  const XY = Object.fromEntries(ns.map((n) => [n[0], gp(n[3], n[4])]));
  const I = Object.fromEntries(ns.map((n) => { const rec = vis.find((r) => r.id === n[0]), evidence = ev.find((item) => item.id === n[0]), idn = identitiesByNode.get(n[0]); return [n[0], { rec, evidence, idn, Ic: rec ? rec.ic : evidence ? FileText : n[5], c: rec ? HEX[ST[rec.st].c] : idn ? HEX[IC[idn.s]] : GBASE[n[2]] || "#8a918a", st: rec ? rec.st.toLowerCase() : idn ? idn.s.toLowerCase() : "", alert: !!rec && GALERT.includes(rec.st) }]; }));
  const adj = (id) => es.map((e, i) => [e, i]).filter(([e]) => e[0] === id || e[1] === id);
  const pick = (x) => (x && (x.k === "n" ? (P[x.id] ? x : null) : es[x.i] ? x : null)) || null;
  const sel = pick(h), fo = pick(hv) || sel;
  let litN = null, litE = null;
  if (fo && fo.k === "n") { const a = adj(fo.id); litN = new Set([fo.id, ...a.flatMap(([e]) => [e[0], e[1]])]); litE = new Set(a.map(([, i]) => i)); }
  else if (fo) { const e = es[fo.i]; litN = new Set([e[0], e[1]]); litE = new Set([fo.i]); }
  const inLay = (id) => lay === "All" || id === "E" || LAYER[P[id][2]] === lay;
  const nOn = (id) => (!litN || litN.has(id)) && inLay(id);
  const eOn = (e, i) => (!litE || litE.has(i)) && inLay(e[0]) && inLay(e[1]);
  const ec = (e) => I[(P[e[0]][3] > P[e[1]][3] ? e[0] : e[1])].c;
  const nd = sel && sel.k === "n" ? P[sel.id] : null, ed = sel && sel.k === "e" ? es[sel.i] : null;
  const tgl = (x) => setH((c) => (c && c.k === x.k && (x.k === "n" ? c.id === x.id : c.i === x.i) ? null : x));
  const key = (fn) => (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); fn(); } };
  const wedge = (a0, a1) => { const p = (a) => [GC.x + 300 * Math.cos((a * Math.PI) / 180), GC.y + 300 * Math.sin((a * Math.PI) / 180)]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return `M${GC.x} ${GC.y}L${x0.toFixed(1)} ${y0.toFixed(1)}A300 300 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}Z`; };
  return (<><Head t="Evidence graph" s="Identity, records, evidence, relationships and reputation — one XRC graph. Select a node or a line to see why it connects." />
    <div className="row" style={{ flexWrap: "wrap", gap: 6, marginBottom: 10 }}>{[["All", "All layers", "#ececec", ns.length], ...LAYERS.map(([k]) => [k, k, LCOL[k], ns.filter((n) => LAYER[n[2]] === k).length])].map(([k, l, c, cnt]) => <button key={k} className="chip" aria-pressed={lay === k} style={{ cursor: "pointer", color: lay === k ? c : undefined, borderColor: lay === k ? c : undefined, background: lay === k ? "rgba(255,255,255,.06)" : undefined }} onClick={() => setLay(k)}><span style={{ color: c }}>●</span>{l} · {cnt}</button>)}</div>
    <div className="gx bg-grid bg-circuit">
      <div className="ghud mono" style={{ top: 14, left: 24, color: "#a3e635" }}><span className="live" />XRC GRAPH · LIVE</div>
      <div className="ghud mono mu" style={{ top: 14, right: 24 }}>{ns.length} NODES · {es.length} EDGES</div>
      <div style={{ position: "relative" }}><div ref={box} className={`gpan ${drag ? "drag" : ""}`} onPointerDown={pd} onPointerMove={pm} onPointerUp={pu} onPointerCancel={pu} onClickCapture={(ev) => { if (moved.current) { ev.stopPropagation(); ev.preventDefault(); } }}><svg className="gsvg" viewBox={`${vx} ${vy} ${vw} ${vh}`} role="img" aria-label="Evidence graph" onClick={(ev) => { if (ev.target === ev.currentTarget) setH(null); }}>
        <defs>
          <radialGradient id="gcore" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#a3e635" stopOpacity=".2" /><stop offset=".55" stopColor="#10b981" stopOpacity=".06" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
          <radialGradient id="gvig" cx="50%" cy="50%" r="72%"><stop offset=".62" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".8" /></radialGradient>
          <filter id="gglow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3.5" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        </defs>
        <ellipse cx={GC.x} cy={GC.y} rx="390" ry="275" fill="url(#gcore)" />
        {Array.from({ length: 96 }, (_, i) => { const a = (i / 96) * 2 * Math.PI, big = i % 8 === 0, rx = GR[3][0] + 12, ry = GR[3][1] + 12, k = big ? 10 : 5; return <line key={i} x1={GC.x + Math.cos(a) * rx} y1={GC.y + Math.sin(a) * ry} x2={GC.x + Math.cos(a) * (rx + k)} y2={GC.y + Math.sin(a) * (ry + k)} stroke="#2a2d2a" strokeWidth={big ? 1.4 : 1} />; })}
        {[1, 2, 3].map((r) => <ellipse key={r} cx={GC.x} cy={GC.y} rx={GR[r][0]} ry={GR[r][1]} fill="none" stroke="#2a2d2a" strokeDasharray={r === 2 ? "2 6" : "1 5"} className={r === 2 ? "gring" : undefined} />)}
        {[["IDENTITY", 1, -80], ["RECORDS", 2, -90], ["EVIDENCE", 3, -90]].map(([t, r, a]) => { const [x, y] = gp(r, a); return <text key={t} x={x} y={y - 6} textAnchor="middle" fontSize="8" letterSpacing="2.4" fill="#5a615a" stroke="#000" strokeWidth="3" paintOrder="stroke" className="mono">{t}</text>; })}
        <rect width="840" height="580" fill="url(#gvig)" pointerEvents="none" />
        <g className="gsweep" pointerEvents="none">{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <path key={i} d={wedge(i * 5, i * 5 + 5.2)} fill="#a3e635" fillOpacity={(i + 1) * 0.0125} />)}</g>
        {es.map((e, i) => { const a = XY[e[0]], b = XY[e[1]], c = gq(a, b), col = ec(e), on = eOn(e, i), isSel = sel && sel.k === "e" && sel.i === i, d = `M${a[0].toFixed(1)} ${a[1].toFixed(1)}Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`, mx = 0.25 * a[0] + 0.5 * c[0] + 0.25 * b[0], my = 0.25 * a[1] + 0.5 * c[1] + 0.25 * b[1], w = e[2].length * 5.2 + 14, warn = col === "#fbbf24" || col === "#f87171";
          return <g key={i} className={`ge ${on ? "" : "gdim"}`} onClick={() => tgl({ k: "e", i })} onMouseEnter={() => setHv({ k: "e", i })} onMouseLeave={() => setHv(null)}>
            <path d={d} fill="none" stroke={col} strokeOpacity={isSel || (litE && on) ? 0.95 : 0.45} strokeWidth={isSel ? 2.4 : 1.4} strokeDasharray={warn ? "6 4" : undefined} />
            {on && <path d={d} fill="none" stroke={col} strokeWidth="2.6" className="gflow" />}
            <path d={d} fill="none" stroke="transparent" strokeWidth="16" />
            <rect x={mx - w / 2} y={my - 7} width={w} height="14" rx="7" fill="#000" stroke={isSel ? "#a3e635" : "#2a2d2a"} />
            <text x={mx} y={my + 3} textAnchor="middle" fontSize="8.5" className="mono" fill={isSel ? "#a3e635" : on && litE ? "#d4d8d2" : "#6b726a"}>{e[2]}</text></g>; })}
        {ns.map((n) => { const [x, y] = XY[n[0]], q = I[n[0]], on = nOn(n[0]), isSel = sel && sel.k === "n" && sel.id === n[0], lo = n[2] === "Person" ? 52 : n[2] === "Evidence" ? 32 : n[2] === "Organization" ? 34 : n[2] === "Remark" ? 30 : 33, Ic = q.Ic;
          return <g key={n[0]} className={`gn ${on ? "" : "gdim"}`} tabIndex={0} role="button" aria-label={n[1]} onClick={() => tgl({ k: "n", id: n[0] })} onKeyDown={key(() => tgl({ k: "n", id: n[0] }))} onMouseEnter={() => setHv({ k: "n", id: n[0] })} onMouseLeave={() => setHv(null)} onFocus={() => setHv({ k: "n", id: n[0] })} onBlur={() => setHv(null)}>
            <circle cx={x} cy={y} r="32" fill="transparent" />
            {q.alert && <circle cx={x} cy={y} r="23" fill="none" stroke={q.c} strokeWidth="2" className="gpulse" />}
            {isSel && <circle cx={x} cy={y} r={n[2] === "Person" ? 46 : 32} fill="none" stroke={q.c} strokeDasharray="3 5" className="gring" />}
            <GShape t={n[2]} x={x} y={y} c={q.c} on={isSel} />
            {n[0] === "E" ? <text x={x} y={y + 10} textAnchor="middle" fontSize="28" fontWeight="800" fill="#041004">E</text> : <Ic x={x - 8} y={y - 8} size={16} color="#ececec" />}
            <text x={x} y={y + lo} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#e4e8e1" stroke="#000" strokeWidth="3" paintOrder="stroke">{n[1]}</text>
            {q.st && <text x={x} y={y + lo + 11} textAnchor="middle" fontSize="8" className="mono" fill={q.c} stroke="#000" strokeWidth="3" paintOrder="stroke">{q.st.slice(0, 22)}</text>}</g>; })}
      </svg></div>
      {(pan[0] !== 0 || pan[1] !== 0) && <div className="gtools"><button className="btn s" onPointerDown={(ev) => ev.stopPropagation()} onClick={() => setPan([0, 0])}><Network size={12} />Recenter</button></div>}</div>
      <div className="row xs mu mono" style={{ padding: "8px 22px 14px", flexWrap: "wrap", gap: 14, borderTop: "1px solid #151815" }}><span>DRAG TO MOVE</span><span>SHAPE = WHAT IT IS</span><span>COLOUR = STATUS</span>{[["Verified", "#a3e635"], ["Connected", "#60a5fa"], ["Contested / expired", "#fbbf24"], ["Failed / revoked", "#f87171"], ["No source", "#8a918a"]].map(([l, c]) => <span key={l}><span style={{ color: c }}>●</span> {l}</span>)}</div>
    </div>
    <div className="pn bg-dots" style={{ marginTop: 14 }}>
      {ed ? <><div className="row" style={{ flexWrap: "wrap" }}><span className="chip g mono">{ed[2]}</span><span className="b">{P[ed[0]][1]} → {P[ed[1]][1]}</span></div><p className="mu" style={{ margin: "10px 0 0" }}>{ed[3]}</p>
        <div className="row" style={{ flexWrap: "wrap", marginTop: 12 }}><button className="btn s" onClick={() => setH({ k: "n", id: ed[0] })}>{P[ed[0]][1]}</button><button className="btn s" onClick={() => setH({ k: "n", id: ed[1] })}>{P[ed[1]][1]}</button></div></>
        : nd ? (() => { const q = I[nd[0]], rec = q.rec, rel = adj(nd[0]); return <>
          <div className="row" style={{ alignItems: "flex-start" }}><div className="ico" style={{ color: q.c, borderColor: q.c }}><q.Ic size={18} /></div><div className="fl"><div className="row" style={{ flexWrap: "wrap", gap: 6 }}><span className="chip" style={{ color: TC[nd[2]] || "#ececec" }}>{nd[2]}</span><span className="chip" style={{ color: LCOL[LAYER[nd[2]]] }}>{LAYER[nd[2]]} layer</span>{rec && <St s={rec.st} />}{q.idn && <span className={`chip ${IC[q.idn.s]}`}>{q.idn.s}</span>}</div><div className="b" style={{ fontSize: 17, marginTop: 4 }}>{nd[1]}</div></div></div>
          <div className="xs mu" style={{ letterSpacing: ".08em", margin: "14px 0 2px" }}>CONNECTIONS · {rel.length}</div>
          {rel.map(([e, i]) => <button key={i} className="mini" onClick={() => setH({ k: "e", i })}><span className="chip mono">{e[2]}</span><span className="fl tr">{P[e[0] === nd[0] ? e[1] : e[0]][1]}</span><ChevronRight size={14} className="mu" /></button>)}
          <div className="row" style={{ marginTop: 12, flexWrap: "wrap" }}>{rec && <><button className="btn p s" onClick={() => go("Records", rec.id)}>Open record</button><button className="btn s" onClick={() => go("Chains", rec.id)}>View chain</button><button className="btn s" onClick={() => go("Verification", rec.id)}>Verify</button></>}{q.evidence && <button className="btn p s" onClick={() => go("Evidence", q.evidence.id)}>Open evidence</button>}{(nd[2] === "Identity" || nd[2] === "Person" || nd[2] === "Institution") && <button className="btn p s" onClick={() => go("Identity")}>View binding</button>}</div></>; })()
          : <span className="mu">Select a node for details, or a line to see why the relationship exists. Use the layer filters to focus on one part of the graph.</span>}</div></>);
}
