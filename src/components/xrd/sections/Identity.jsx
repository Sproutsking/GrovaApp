import React from "react";
import { useState, useRef, useEffect } from "react";
import { gq } from "./Graph.jsx";
import { HEX, IC } from "../data/xrdData.js";
import { Network, X, Link2 } from "lucide-react";
import { Head, Dd } from "../shared/PrototypeShared.jsx";
import { KV } from "./Records.jsx";

export const IG = ["All identities", "Core Identity", "Human Identity", "Saved Accounts", "Institutional Identities", "Professional Identities", "Social Identities", "Developer Identities", "Wallets", "Domains", "Identity binding history"];

export const LV = { "Institutionally attested": 3, "Account-control binding": 1, "Active account authorization": 1 };

export const arc = (cx, cy, r, a0, a1) => { const p = (a) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };

export const Assure = ({ k, c }) => <span className="row" style={{ gap: 3 }}>{[0, 1, 2].map((i) => <span key={i} style={{ width: 14, height: 4, borderRadius: 2, background: i < k ? c : "#23271f" }} />)}</span>;

export function usePan(vbW, vbH, cx, cy, onStart) {
  const [pan, setPan] = useState([0, 0]), [drag, setDrag] = useState(false);
  const box = useRef(null), ds = useRef(null), moved = useRef(false);
  const lim = Math.max(vbW, vbH), cl = (v) => Math.max(-lim, Math.min(lim, v));
  const end = () => { ds.current = null; setDrag(false); setTimeout(() => { moved.current = false; }, 0); };
  const h = {
    onPointerDown: (e) => { if (e.button !== undefined && e.button !== 0) return; ds.current = { x: e.clientX, y: e.clientY, p: pan, id: e.pointerId }; moved.current = false; },
    onPointerMove: (e) => {
      const s0 = ds.current; if (!s0) return;
      const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
      if (!moved.current) { if (Math.hypot(dx, dy) < 5) return; moved.current = true; setDrag(true); if (onStart) onStart(); try { e.currentTarget.setPointerCapture(s0.id); } catch (_) {} }
      const k = vbW / (e.currentTarget.clientWidth || 1);
      setPan([cl(s0.p[0] + dx * k), cl(s0.p[1] + dy * k)]);
    },
    onPointerUp: end, onPointerCancel: end,
    onClickCapture: (e) => { if (moved.current) { e.stopPropagation(); e.preventDefault(); } },
  };
  return { box, h, drag, off: pan[0] !== 0 || pan[1] !== 0, vb: `${cx - vbW / 2 - pan[0]} ${cy - vbH / 2 - pan[1]} ${vbW} ${vbH}`, reset: () => setPan([0, 0]) };
}

export function IdMap({ list, onPick }) {
  const [hv, setHv] = useState(null), [narrow, setNarrow] = useState(false);
  const wrap = useRef(null);
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const m = () => setNarrow((el.clientWidth || 700) < 600); m();
    if (typeof ResizeObserver === "undefined") { window.addEventListener("resize", m); return () => window.removeEventListener("resize", m); }
    const ro = new ResizeObserver(m); ro.observe(el); return () => ro.disconnect();
  }, []);
  const W = narrow ? 460 : 700, H = narrow ? 400 : 330, CX = W / 2, CY = H / 2, RX = narrow ? 170 : 268, RY = narrow ? 140 : 102, n = Math.max(list.length, 1);
  const pn = usePan(W, H, CX, CY, () => setHv(null));
  const pos = (k) => { const a = (k / n) * Math.PI * 2 - Math.PI / 2; return [CX + Math.cos(a) * RX, CY + Math.sin(a) * RY]; };
  return (<div ref={wrap} className="gx bg-grid bg-circuit" style={{ marginBottom: 14 }}>
    <div className="ghud mono" style={{ top: 14, left: 24, color: "#a3e635" }}><span className="live" />IDENTITY BINDINGS</div>
    <div className="ghud mono mu" style={{ top: 14, right: 24 }}>{list.length} BOUND TO XRC</div>
    <div style={{ position: "relative" }}><div ref={pn.box} className={`gpan ${pn.drag ? "drag" : ""}`} {...pn.h}><svg className="gsvg" viewBox={pn.vb} role="img" aria-label="Identity binding map">
      <defs>
        <radialGradient id="imcore" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#a3e635" stopOpacity=".22" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
        <filter id="gglow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3.5" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      <ellipse cx={CX} cy={CY} rx={RX + 62} ry={RY + 48} fill="url(#imcore)" />
      {[0.5, 0.78, 1].map((k) => <ellipse key={k} cx={CX} cy={CY} rx={RX * k} ry={RY * k} fill="none" stroke="#2a2d2a" strokeDasharray={k === 0.78 ? "2 6" : "1 5"} className={k === 0.78 ? "gring" : undefined} />)}
      {list.map((i, k) => { const [x, y] = pos(k), c = gq([CX, CY], [x, y], 0.1), col = HEX[IC[i.s]], live = i.s === "Verified" || i.s === "Connected", on = !hv || hv === i.id, d = `M${CX} ${CY}Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
        return <g key={"s" + i.id} className={on ? "" : "gdim"} pointerEvents="none"><path d={d} fill="none" stroke={col} strokeOpacity={live ? 0.55 : 0.35} strokeWidth="1.4" strokeDasharray={i.s === "Verified" || i.s === "Connected" ? undefined : "4 4"} />{live && <path d={d} fill="none" stroke={col} strokeWidth="2.4" className="gflow" />}</g>; })}
      {list.map((i, k) => { const [x, y] = pos(k), col = HEX[IC[i.s]], lvl = LV[i.lv] || 0, on = !hv || hv === i.id;
        return <g key={i.id} className={`gn ${on ? "" : "gdim"}`} tabIndex={0} role="button" aria-label={i.n + " " + i.s} onClick={() => onPick(i.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(i.id); } }} onMouseEnter={() => setHv(i.id)} onMouseLeave={() => setHv(null)} onFocus={() => setHv(i.id)} onBlur={() => setHv(null)}>
          <circle cx={x} cy={y} r="32" fill="transparent" />
          {[0, 1, 2].map((a) => <path key={a} d={arc(x, y, 26, -90 + a * 120 + 10, -90 + a * 120 + 110)} fill="none" stroke={a < lvl ? col : "#23271f"} strokeWidth="3" strokeLinecap="round" />)}
          <circle cx={x} cy={y} r="19" fill="#030503" stroke={col} strokeWidth="2" className="gsh" />
          <i.ic x={x - 8} y={y - 8} size={16} color="#ececec" />
          <text x={x} y={y + 42} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#e4e8e1" stroke="#000" strokeWidth="3" paintOrder="stroke">{i.n.slice(0, 18)}</text>
          <text x={x} y={y + 53} textAnchor="middle" fontSize="8" className="mono" fill={col} stroke="#000" strokeWidth="3" paintOrder="stroke">{i.s.toLowerCase()}</text></g>; })}
      <circle cx={CX} cy={CY} r="36" fill="none" stroke="#a3e635" strokeOpacity=".5" className="gpulse" />
      <ellipse cx={CX} cy={CY} rx="40" ry="40" fill="none" stroke="#a3e635" strokeOpacity=".35" strokeDasharray="3 7" className="gring" />
      <circle cx={CX} cy={CY} r="30" fill="#a3e635" /><text x={CX} y={CY + 5} textAnchor="middle" fill="#041004" fontSize="14" fontWeight="800">XRC</text>
    </svg></div>
    {pn.off && <div className="gtools"><button className="btn s" onPointerDown={(e) => e.stopPropagation()} onClick={pn.reset}><Network size={12} />Recenter</button></div>}</div>
    <div className="row xs mu mono" style={{ padding: "8px 22px 14px", flexWrap: "wrap", gap: 14, borderTop: "1px solid #151815" }}><span>DRAG TO MOVE</span><span>ARCS = ASSURANCE LEVEL</span><span>SOLID LINE = CONTROL PROVEN</span><span>DASHED = NOT CONFIRMED</span></div>
  </div>);
}

export function Identity({ own, ids = [], identityDetails = {}, publicLinks = [], go, liveLoading = false, identityError = "" }) {
  const [group, setGroup] = useState("All identities");
  const [selectedId, setSelectedId] = useState(null);
  const detailLabels = {
    headline: "Headline",
    bio: "About",
    location: "Location",
    pronouns: "Pronouns",
    website: "Website",
    availability: "Availability",
    note: "Profile note",
  };
  const visibleDetails = Object.entries(identityDetails)
    .filter(([key, value]) => detailLabels[key] && typeof value === "string" && value.trim());
  const visible = own ? ids : ids.filter((identity) => ["Verified", "Connected", "Bound", "Claimed"].includes(identity.s));
  const list = visible.filter((identity) => group === "All identities"
    || (group === "Saved Accounts" ? identity.g !== "Institutional Identities" : identity.g === group));
  const selected = visible.find((identity) => identity.id === selectedId);

  return (
    <>
      <Head t="Identity" s="External identities and their saved binding status. A connection alone does not verify other claims." />
      {(visibleDetails.length > 0 || publicLinks.length > 0) && (
        <div className="pn" style={{ marginBottom: 14 }}>
          <h3>Public profile details</h3>
          {visibleDetails.map(([key, value]) => (
            <div className="kvr" key={key}>
              <span className="kvk">{detailLabels[key]}</span>
              <span className="kvd" />
              <span className="kvv">{value}</span>
            </div>
          ))}
          {publicLinks.map((link) => (
            <a
              className="mini"
              href={link.url}
              key={link.id || `${link.category}-${link.url}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Link2 size={13} className="ac" />
              <span className="fl tr">{link.label}</span>
              <span className="chip">{link.category}</span>
            </a>
          ))}
        </div>
      )}
      <IdMap list={visible} onPick={setSelectedId} />
      <div className="g2 xs mu" style={{ marginBottom: 16 }}>
        {[["Active account authorization", "A saved active authorization indicates account control at the time of connection.", 1, "#60a5fa"], ["Institutional attestation scope", "Shown only when a saved XRD binding records institutional attestation scope.", 3, "#a3e635"]].map(([title, description, level, color]) => (
          <div key={title} className="pn" style={{ padding: 10 }}>
            <div className="row" style={{ marginBottom: 4 }}><div className="b fl" style={{ color: "var(--tx)" }}>{title}</div><Assure k={level} c={color} /></div>
            {description}
          </div>
        ))}
      </div>
      <Dd label="Group" v={group} o={IG.map((item) => [item, item])} set={setGroup} />
      {group === "Identity binding history" ? (
        <div className="pn">
          <div className="chain" style={{ marginTop: 6 }}>
            {visible.flatMap((identity) => identity.h.map(([date, event], index) => (
              <div key={`${identity.id}-${index}`}><div className="xs mu">{date} · {identity.n}</div><div>{event}</div></div>
            )))}
            {!visible.some((identity) => identity.h.length) && <div className="mu">No binding history is available.</div>}
          </div>
        </div>
      ) : (
        <div className="col">
          {list.map((identity) => (
            <button key={identity.id} className="rec rr" style={{ "--t": HEX[IC[identity.s]] }} onClick={() => setSelectedId(identity.id)}>
              <div className="ico"><identity.ic size={18} /></div>
              <div className="fl"><div className="b tr">{identity.n}</div><div className="xs mu tr">{identity.a} · {identity.lv}</div></div>
              <span className="rr-c"><span className={`chip ${IC[identity.s]}`}>{identity.s}</span></span>
            </button>
          ))}
          {!list.length && !liveLoading && <div className="pn mu">{identityError ? "Identity data could not be loaded." : "No saved identities are available."}</div>}
        </div>
      )}
      {selected && (
        <div className="mod fsm" onClick={() => setSelectedId(null)}>
          <div onClick={(event) => event.stopPropagation()}>
            <div className="row"><h3 className="fl" style={{ margin: 0, fontSize: 18 }}>{selected.n}</h3><button className="ib" onClick={() => setSelectedId(null)} aria-label="Close"><X size={16} /></button></div>
            <div style={{ margin: "14px 0" }}><KV v={[
              ["Account", selected.a],
              ["Connection status", selected.s],
              ["Saved binding status", selected.bindingStatus],
              ["Assurance level", selected.lv],
              ["Connection method", selected.how],
              ["Last synchronization", selected.sync],
            ]} /></div>
            {selected.h.length > 0 && <><div className="xs mu" style={{ marginBottom: 6 }}>BINDING HISTORY</div><div className="chain">{selected.h.map(([date, event], index) => <div key={index}><div className="xs mu">{date}</div><div>{event}</div></div>)}</div></>}
            <div className="sys sm" style={{ margin: "14px 0" }}>An account connection does not independently verify the profile owner's identity or any education, employment, or project claim.</div>
            <button className="btn" onClick={() => { setSelectedId(null); go("Graph"); }}><Network size={14} />View in graph</button>
          </div>
        </div>
      )}
    </>
  );
}
