import React from "react";
import { useState, useEffect, useRef } from "react";
import { Sparkles, FileText, ChevronRight, ArrowLeft, RefreshCw, Lock, Send, Activity as ActivityIcon } from "lucide-react";
import { gq } from "./Graph.jsx";
import { HEX, ST, IC, St, ASKS, ASKS_PUB, ASK, ASK_PUB } from "../data/xrdData.js";
import { oracle } from "../data/xrcService.js";
import { Head } from "../shared/PrototypeShared.jsx";

export function useTyped(t, instant) {
  const rm = typeof window !== "undefined" && !!window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [k, setK] = useState(rm || instant ? t.length : 0);
  useEffect(() => {
    if (rm || instant) { setK(t.length); return; }
    let x = 0; setK(0);
    const iv = setInterval(() => { x = Math.min(x + 3, t.length); setK(x); if (x >= t.length) clearInterval(iv); }, 16);
    return () => clearInterval(iv);
  }, [t, rm]);
  return k;
}

export function Orb({ busy, srcs }) {
  const S = srcs.slice(0, 8);
  return (<svg className={`orb ${busy ? "busy" : ""}`} viewBox="0 0 400 400" role="img" aria-label="XRC Oracle core">
    <defs>
      <radialGradient id="ocore" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#ecfccb" /><stop offset=".3" stopColor="#a3e635" /><stop offset=".7" stopColor="#10b981" stopOpacity=".35" /><stop offset="1" stopColor="#10b981" stopOpacity="0" /></radialGradient>
      <radialGradient id="ohalo" cx="50%" cy="50%" r="50%"><stop offset=".5" stopColor="#a3e635" stopOpacity="0" /><stop offset=".85" stopColor="#a3e635" stopOpacity=".12" /><stop offset="1" stopColor="#a3e635" stopOpacity="0" /></radialGradient>
      <filter id="oglow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
    </defs>
    <circle cx="200" cy="200" r="198" fill="url(#ohalo)" />
    <circle cx="200" cy="200" r="184" fill="none" stroke="#2a2d2a" strokeDasharray="1 5" />
    <g className="o-spin r">{Array.from({ length: 120 }, (_, i) => { const a = (i / 120) * 2 * Math.PI, big = i % 10 === 0; return <line key={i} x1={200 + Math.cos(a) * 168} y1={200 + Math.sin(a) * 168} x2={200 + Math.cos(a) * (big ? 180 : 174)} y2={200 + Math.sin(a) * (big ? 180 : 174)} stroke="#a3e635" strokeOpacity={big ? 0.7 : 0.3} />; })}</g>
    <g className="o-spin"><circle cx="200" cy="200" r="146" fill="none" stroke="#a3e635" strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="90 40" /></g>
    <circle cx="200" cy="200" r="124" fill="none" stroke="#2a2d2a" />
    <g className="o-spin r"><circle cx="200" cy="200" r="102" fill="none" stroke="#a3e635" strokeOpacity=".3" strokeDasharray="10 8" /></g>
    <g className="o-spin">{S.map((s, k) => { const a = (k / S.length) * 2 * Math.PI, x = 200 + Math.cos(a) * 124, y = 200 + Math.sin(a) * 124; return <g key={s}><line x1="200" y1="200" x2={x} y2={y} className="obeam" /><circle cx={x} cy={y} r="9" fill="none" stroke="#a3e635" strokeOpacity=".35" /><circle cx={x} cy={y} r="4.5" fill="#a3e635" filter="url(#oglow)" /></g>; })}</g>
    {[[200, 8, 200, 20], [200, 380, 200, 392], [8, 200, 20, 200], [380, 200, 392, 200]].map(([a, b, c, d], i) => <line key={i} x1={a} y1={b} x2={c} y2={d} stroke="#a3e635" strokeOpacity=".6" strokeWidth="2" />)}
    <circle className="o-core" cx="200" cy="200" r="72" fill="url(#ocore)" />
    <polygon points={[0, 1, 2, 3, 4, 5].map((k) => { const a = ((60 * k - 90) * Math.PI) / 180; return `${(200 + 40 * Math.cos(a)).toFixed(1)},${(200 + 40 * Math.sin(a)).toFixed(1)}`; }).join(" ")} fill="#030503" stroke="#a3e635" strokeWidth="2" filter="url(#oglow)" />
    <Sparkles x={185} y={185} size={30} color="#a3e635" />
  </svg>);
}

export function Constel({ items, compact }) {
  const CX = 230, CY = 112, RX = 190, RY = 78, n = items.length;
  return (<div style={{ overflowX: compact ? "visible" : "auto" }}><svg viewBox="0 0 460 224" style={{ width: "100%", minWidth: compact ? 0 : 380, display: "block" }} role="img" aria-label="Records used in this answer">
    <defs><radialGradient id="cstg" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#a3e635" stopOpacity=".18" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient></defs>
    <ellipse cx={CX} cy={CY} rx={RX + 30} ry={RY + 40} fill="url(#cstg)" />
    <ellipse cx={CX} cy={CY} rx={RX} ry={RY} fill="none" stroke="#2a2d2a" strokeDasharray="2 6" />
    {items.map((it, k) => { const a = (k / n) * Math.PI * 2 - Math.PI / 2, x = CX + Math.cos(a) * RX, y = CY + Math.sin(a) * RY, c = gq([CX, CY], [x, y], 0.1), d = `M${CX} ${CY}Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
      return <g key={it.id} className="gn" role="button" tabIndex={0} aria-label={it.label} onClick={it.go} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); it.go(); } }}>
        <path d={d} fill="none" stroke={it.c} strokeOpacity=".5" /><path d={d} fill="none" stroke={it.c} strokeWidth="2" className="gflow" />
        <circle cx={x} cy={y} r="15" fill="#030503" stroke={it.c} strokeWidth="2" className="gsh" /><it.Ic x={x - 7} y={y - 7} size={14} color="#ececec" />
        {!compact && <text x={x} y={y < CY ? y - 21 : y + 28} textAnchor="middle" fontSize="9" fill="#c9cfc6" stroke="#000" strokeWidth="3" paintOrder="stroke">{it.label.slice(0, 18)}</text>}</g>; })}
    <circle cx={CX} cy={CY} r="24" fill="none" stroke="#a3e635" className="gpulse" /><circle cx={CX} cy={CY} r="24" fill="#a3e635" /><Sparkles x={CX - 9} y={CY - 9} size={18} color="#041004" />
  </svg></div>);
}

export function Ans({ n, q, a, own, ev, go, chat, instant, onDone, onGrow }) {
  const full = a.a, k = useTyped(full, instant), done = k >= full.length;
  useEffect(() => { if (onGrow) onGrow(); }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (done && onDone) onDone(); }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  const recs = a.rs.length > 0;
  const items = recs ? a.rs.map((r) => ({ id: r.id, label: r.t, c: HEX[ST[r.st].c], Ic: r.ic, go: () => go("Records", r.id) })) : a.idn.map((i) => ({ id: i.id, label: i.n, c: HEX[IC[i.s]], Ic: i.ic, go: () => go("Identity") }));
  const isEngagementQuestion = /engagement|interaction|comments?|likes?|shares?|follows?/.test(q.toLowerCase());
  const traceLabel = isEngagementQuestion
    ? `${a.engagement?.length || 0} XERC EVENTS`
    : `${items.length} ${recs ? "RECORDS" : "IDENTITIES"}`;
  const es = ev.filter((e) => a.rs.some((r) => r.id === e.rec) && (own || e.acc === "PUBLIC")), f = a.rs[0];
  const comp = recs ? Object.entries(a.rs.reduce((m, r) => ({ ...m, [r.st]: (m[r.st] || 0) + 1 }), {})).map(([s, c]) => [s, c, HEX[ST[s].c]]) : Object.entries(a.idn.reduce((m, i) => ({ ...m, [i.s]: (m[i.s] || 0) + 1 }), {})).map(([s, c]) => [s, c, HEX[IC[s]]]);
  return (<article className={`ans${chat ? " chat" : ""}`}>
    {!chat && <div className="ahd bg-scan"><span className="chip g mono">Q{String(n).padStart(2, "0")}</span><span className="fl tr b">{q}</span><span className="xs mu mono">{traceLabel} · {es.length} EVIDENCE · {a.srcs.length} SOURCES</span></div>}
    <div style={{ padding: chat ? "14px 14px 16px 16px" : "16px 18px 18px 22px" }}>
      <div className={`aans ${done ? "" : "caret"}`}>{full.slice(0, k)}</div>
      {done && <div className="stag">
        {items.length > 0 && <><div className="xs mu" style={{ letterSpacing: ".08em", margin: "16px 0 4px" }}>TRACE · SELECT A NODE TO OPEN IT</div><Constel items={items} compact={chat} />
          <div className="cbar" style={{ marginTop: 6 }}>{comp.map(([s, c, col]) => <div key={s} title={`${s} · ${c}`} style={{ flex: c, background: col }} />)}</div>
          <div className="row xs mu mono" style={{ flexWrap: "wrap", gap: 12, marginTop: 8 }}>{comp.map(([s, c, col]) => <span key={s}><span style={{ color: col }}>●</span> {c} {s.toLowerCase()}</span>)}</div></>}
        {recs && <><div className="xs mu" style={{ margin: "16px 0 6px", letterSpacing: ".06em" }}>RECORDS USED · {a.rs.length}</div>{a.rs.slice(0, 5).map((r) => <button key={r.id} className="mini" onClick={() => go("Records", r.id)}><r.ic size={13} className="ac" /><span className="fl tr">{r.t}</span><St s={r.st} /></button>)}
          <div className="xs mu" style={{ margin: "14px 0 6px", letterSpacing: ".06em" }}>EVIDENCE USED · {es.length}</div>{es.slice(0, 4).map((e) => <button key={e.id} className="mini" onClick={() => go("Evidence", e.id)}><FileText size={13} className="ac" /><span className="fl tr">{e.t}</span><ChevronRight size={14} className="mu" /></button>)}{!es.length && <span className="sm mu">No evidence you can open.</span>}</>}
        {a.engagement?.length > 0 && <><div className="xs mu" style={{ margin: "16px 0 6px", letterSpacing: ".06em" }}>INTERNAL XERC EVENTS · {a.engagement.length}</div>{a.engagement.slice(0, 8).map((event) => <div key={event.id} className="mini"><ActivityIcon size={13} className="ac" /><span className="fl">{event.label} · {event.direction}</span><span className="xs mu">{event.date}</span></div>)}</>}
        {a.srcs.length > 0 && <><div className="xs mu" style={{ margin: "14px 0 6px", letterSpacing: ".06em" }}>SOURCES</div><div className="row" style={{ flexWrap: "wrap", gap: 6 }}>{a.srcs.map((s) => <span key={s} className="chip bl">{s}</span>)}</div></>}
        <div className="row" style={{ flexWrap: "wrap", marginTop: 14 }}>{f ? <><button className="btn p s" onClick={() => go("Records", f.id)}>Open record</button><button className="btn s" onClick={() => go("Evidence", f.id)}>View evidence</button><button className="btn s" onClick={() => go("Chains", f.id)}>View chain</button><button className="btn s" onClick={() => go("Verification", f.id)}>Verify</button></> : a.idn.length > 0 && <button className="btn p s" onClick={() => go("Identity")}>Open Identity</button>}</div>
      </div>}
    </div></article>);
}

export function useMob() {
  const [m, setM] = useState(typeof window !== "undefined" && window.innerWidth <= 900);
  useEffect(() => { const f = () => setM(window.innerWidth <= 900); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  return m;
}

export function Oracle({ own, vis, ev, ids, go, back, orLog, setOrLog, mode, setMode, hid = 0, internalEngagement = [] }) {
  const [own_log, setOwnLog] = useState([]), raw = orLog || own_log, setLog = setOrLog || setOwnLog, log = raw.filter((e) => e.own === own);
  const [q, setQ] = useState(""), [pend, setPend] = useState(null), [step, setStep] = useState(0), mob = useMob(), bodyRef = useRef(null);
  const idv = own ? ids : ids.filter((i) => ["Verified", "Connected"].includes(i.s));
  const srcs = [...new Set(vis.map((r) => r.src))], asks = own ? ASKS : ASKS_PUB;
  const steps = [`READING ${vis.length} RECORDS`, own ? `READING ${internalEngagement.length} XERC EVENTS` : `OPENING ${ev.length} EVIDENCE ITEMS`, `RESOLVING ${srcs.length} SOURCES`, "TRACING PROVENANCE", "COMPOSING FROM WHAT EXISTS"];
  useEffect(() => {
    if (pend === null) return;
    setStep(0);
    const iv = setInterval(() => setStep((s) => Math.min(s + 1, 4)), 240);
    const t = setTimeout(() => { setLog((l) => [{ id: Date.now(), t: pend, a: oracle(pend, vis, idv, internalEngagement, { isOwner: own }), seen: false, own }, ...l]); setPend(null); }, 1200);
    return () => { clearInterval(iv); clearTimeout(t); };
  }, [pend]); // eslint-disable-line react-hooks/exhaustive-deps
  const ask = (t) => { const s = t.trim(); if (!s || pend !== null) return; setQ(""); setPend(s); };
  const busy = pend !== null, mark = (id) => setLog((l) => l.map((e) => (e.id === id ? { ...e, seen: true } : e)));
  const toEnd = () => { const el = bodyRef.current; if (el) el.scrollTop = el.scrollHeight; };
  useEffect(() => { if (!mob) return; const o = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = o; }; }, [mob]);
  useEffect(() => { if (mob) toEnd(); }, [mob, log.length, busy]); // eslint-disable-line react-hooks/exhaustive-deps

  if (mob) {
    const chron = [...log].reverse(), left = asks.filter((x) => !log.some((e) => e.t === x.q));
    const tick = [own ? "PRIVATE ORACLE" : "PUBLIC ORACLE", vis.length + " RECORDS", ...(own ? [`${internalEngagement.length} XERC EVENTS`] : []), ev.length + " EVIDENCE", srcs.length + " SOURCES", "NO INFERRED EVIDENCE"];
    const row = (k) => <span className="orx-tki" aria-hidden={k > 0 ? "true" : undefined}>{[0, 1].flatMap((r) => tick.map((t, i) => <span key={r + "-" + i}>{t}<i>·</i></span>))}</span>;
    return (
      <div className="orx" role="dialog" aria-label="XRC Oracle">
        <header className="orx-h">
          <button className="ib" onClick={back} aria-label="Back"><ArrowLeft size={18} /></button>
          <span className={`orx-o ${busy ? "busy" : ""}`}><Sparkles size={17} /></span>
          <div className="fl"><div className="b">XRC Oracle</div>
            <div className="orx-tk" role="status" aria-label={tick.join(", ")}><span className="live" /><span className="orx-tkv">{row(0)}{row(1)}</span></div></div>
          {log.length > 0 && <button className="ib" onClick={() => setLog((l) => l.filter((e) => e.own !== own))} aria-label="Clear conversation"><RefreshCw size={16} /></button>}
        </header>
        <div className="orx-mid">
          {/* the welcome design lives in the background: it stays put while the conversation scrolls over it */}
          <div className={`orx-bg ${log.length || busy ? "dim" : ""}`} aria-hidden="true">
            <i className="o-aur" /><i className="o-stars" />
            <div className="orx-bgc"><Orb busy={busy} srcs={srcs} />
              <h2>Ask your evidence</h2>
              <p>{own ? "Answers come only from records you can access, with the records, evidence and sources shown. Nothing is inferred." : "Answers come only from Emmanuel's public records, with the records, evidence and sources shown. Private records are never used."}</p>
              <div className="orx-st mono"><span>{vis.length} RECORDS</span><span>{ev.length} EVIDENCE</span><span>{srcs.length} SOURCES</span></div></div>
          </div>
          <div className="orx-pm" role="group" aria-label="Prototype view"><span className="xs mono mu">VIEW</span><div className="seg">{[["owner", "Owner"], ["public", "Public"]].map(([m, l]) => <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode && setMode(m)}>{l}</button>)}</div></div>
          <div className="orx-b" ref={bodyRef}><div className="orx-in">
            {!own && <div className="sys row sm" style={{ alignItems: "flex-start" }}><Lock size={15} style={{ flex: "none", marginTop: 2 }} /><span className="fl">Public Oracle. Only the {vis.length} public records are used. {hid} private record{hid === 1 ? "" : "s"} exist{hid === 1 ? "s" : ""} and {hid === 1 ? "is" : "are"} never read.</span></div>}
            {chron.map((e, i) => (<div key={e.id} className="col" style={{ gap: 14 }}>
              <div className="orx-u">{e.t}</div>
              <div className="orx-m"><span className="orx-o"><Sparkles size={16} /></span><Ans chat n={i + 1} q={e.t} a={e.a} own={own} ev={ev} go={go} instant={e.seen} onDone={() => mark(e.id)} onGrow={toEnd} /></div>
            </div>))}
            {busy && <><div className="orx-u">{pend}</div><div className="orx-m"><span className="orx-o busy"><Sparkles size={16} /></span><div className="orx-th mono"><span className="spin" />{steps[step]}<span className="dots"><i /><i /><i /></span></div></div></>}
          </div></div>
        </div>
        <footer className="orx-f">
          {left.length > 0 && <div className="orx-qs" role="list" aria-label="Suggested questions">{left.map(({ q: qq, I, l }) => <button key={qq} role="listitem" className="orx-sc" disabled={busy} onClick={() => ask(qq)}><span className="t"><span className="ic"><I size={14} /></span>{l.toUpperCase()}</span><p>{qq}</p><ChevronRight size={14} className="go" /></button>)}</div>}
          <div className="cmd"><div className="cmd-in"><Sparkles size={18} className="ac" /><input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ask(q)} placeholder={own ? "Ask your evidence anything…" : "Ask about Emmanuel's public records…"} aria-label="Ask XRC Oracle" enterKeyHint="send" /><button className="btn p" onClick={() => ask(q)} disabled={busy || !q.trim()} aria-label="Send"><Send size={14} /></button></div></div>
        </footer>
      </div>
    );
  }
  return (<><Head t="XRC Oracle" s="A query layer over your record graph. It answers only from records you can access and shows what it used." />
    {!own && <div className="sys row" style={{ marginBottom: 14 }}><Lock size={16} /><span className="fl sm">Public Oracle. It answers using only the {vis.length} public records. {hid} private record{hid === 1 ? "" : "s"} {hid === 1 ? "exists" : "exist"} and {hid === 1 ? "is" : "are"} never used.</span></div>}
    <div className="orc">
      <i className="obg o-aur" /><i className="obg o-stars" /><i className="obg o-floor" /><i className="obg o-scan" />
      <div className="ohud mono" style={{ top: 14, left: 20 }}><span className="live" />XRC ORACLE</div>
      <div className="ohud mono" style={{ top: 14, right: 20 }}>{own ? "PRIVATE ORACLE" : "PUBLIC ORACLE"}</div>
      <Orb busy={busy} srcs={srcs} />
      <div className="ostat mono" aria-live="polite">{busy ? steps[step] : "STANDING BY · ASK ABOUT ANY RECORD"}</div>
      <div className="cmd"><div className="cmd-in"><Sparkles size={18} className="ac" /><input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && ask(q)} placeholder={own ? "Ask your evidence anything…" : "Ask about Emmanuel's public records…"} aria-label="Ask XRC Oracle" /><button className="btn p" onClick={() => ask(q)} disabled={busy || !q.trim()} aria-label="Send"><Send size={14} /></button></div></div>
      <div className="sug">{(own ? ASK : ASK_PUB).map((x, i) => <button key={x} disabled={busy} onClick={() => ask(x)}><b>{String(i + 1).padStart(2, "0")}</b><span>{x}</span></button>)}</div>
      <div className="row xs mu mono" style={{ justifyContent: "center", flexWrap: "wrap", gap: 14, marginTop: 14 }}><span>{vis.length} RECORDS</span>{own && <span>{internalEngagement.length} XERC EVENTS</span>}<span>{ev.length} EVIDENCE</span><span>{srcs.length} SOURCES</span><span>NO INFERRED EVIDENCE</span></div>
    </div>
    {!log.length && !busy && <div className="pn bg-dots mu">Oracle never infers evidence that isn't in the record graph. Every answer shows the records, evidence and sources it used.</div>}
    {log.map((e, i) => <Ans key={e.id} n={log.length - i} q={e.t} a={e.a} own={own} ev={ev} go={go} instant={e.seen} onDone={() => mark(e.id)} />)}
  </>);
}
