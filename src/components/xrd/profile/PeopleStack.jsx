import React from "react";
import { BadgeCheck, ChevronRight, X } from "lucide-react";
import { PEOPLE } from "../data/xrdData.js";
import { useState } from "react";

export function PAv({ p, s = 38, i = 0, n = 1, top = false, solo = false }) {
  const style = { "--s": s + "px", "--i": i, "--g1": p.g[0], "--g2": p.g[1], zIndex: i + 1 };
  if (!solo && !top) style["--b"] = (0.6 + 0.4 * (i / Math.max(n - 1, 1))).toFixed(2);
  return <span className={`pka ${top ? "lead" : ""} ${solo ? "solo" : ""}`} style={style} title={p.n}>{p.n[0]}{top && p.v ? <span className="pkv"><BadgeCheck size={19} strokeWidth={2.2} /></span> : null}</span>;
}

export function PeopleStack({ k, onOpen, max = 4 }) {
  const d = PEOPLE[k];
  const pick = [...d.list].sort((a, b) => b.rel - a.rel).slice(0, max); // most relevant first
  const show = [...pick].reverse();                                      // …so the most relevant lands last, on top
  const n = show.length, names = pick.slice(0, 3).map((p) => p.n.split(" ")[0]).join(", ");
  return (
    <button className="pkc" onClick={() => onOpen(k)} aria-label={`${d.label}: ${d.total}, including ${names}. Open the list`}>
      <span className="pks">{show.map((p, i) => <PAv key={p.id} p={p} i={i} n={n} s={Math.round(26 + 9 * (i / Math.max(n - 1, 1)))} top={i === n - 1} />)}</span>
      <span className="pkm">
        <span className="pkt"><span className="pkn">{d.total}</span><small>{d.label}</small></span>
        <em className="pkw">{names}{d.total > 3 ? ` +${d.total - 3}` : ""}</em>
      </span>
      <span className="pkgo" aria-hidden="true"><ChevronRight size={15} strokeWidth={2.6} /></span>
    </button>
  );
}

export function PeopleSheet({ k, own, onClose, say }) {
  const [tab, setTab] = useState(k), [fl, setFl] = useState({});
  const d = PEOPLE[tab], list = [...d.list].sort((a, b) => b.rel - a.rel), hidden = d.total - list.length;
  return (
    <div className="mod fsm" onClick={onClose}><div onClick={(e) => e.stopPropagation()}>
      <div className="row"><h3 className="fl" style={{ margin: 0, fontSize: 18 }}>{own ? "Your network" : "Emmanuel's network"}</h3><button className="ib" onClick={onClose} aria-label="Close"><X size={16} /></button></div>
      <div className="seg" style={{ margin: "14px 0" }}>{["following", "followers"].map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{PEOPLE[t].label} · {PEOPLE[t].total}</button>)}</div>
      <div className="xs mu mono" style={{ letterSpacing: ".08em", marginBottom: 4 }}>RANKED BY RELEVANCE · SHOWING {list.length} OF {d.total}</div>
      {list.map((p) => { const key = tab + p.id, on = fl[key] ?? (own && tab === "following"); return (
        <div className="prow" key={p.id}><PAv p={p} s={46} solo top={false} />
          <div className="fl"><div className="b row" style={{ gap: 5 }}><span className="tr">{p.n}</span>{p.v ? <BadgeCheck size={14} className="ac" style={{ flex: "none" }} /> : null}</div><div className="xs mu tr">{p.why}</div></div>
          {!own && p.mut > 0 && <span className="chip">{p.mut} mutual</span>}
          <button className={`btn s ${on ? "" : "w"}`} onClick={() => { setFl({ ...fl, [key]: !on }); say(on ? "Unfollowed " + p.n : (tab === "followers" ? "Following back " : "Followed ") + p.n); }}>{on ? "Following" : tab === "followers" ? "Follow back" : "Follow"}</button>
        </div>); })}
      {hidden > 0 && <div className="sm mu" style={{ marginTop: 12 }}>+{hidden} more people are not shown in this preview.</div>}
    </div></div>
  );
}
