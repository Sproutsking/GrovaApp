import React from "react";
import { useState, useEffect } from "react";
import { ChevronDown, X, Check, ScrollText, FileText, Network, GitBranch, MessageSquareQuote, ShieldCheck, Link2, Fingerprint, Activity as ActivityIcon, Users, Shield, Sparkles, Settings as SettingsIcon, FolderGit2, GraduationCap, Award, Layers, Lock, ChevronRight } from "lucide-react";
import { ST, HEX } from "../data/xrdData.js";

export const Av = ({ n, s = 40, g = "#a3e635,#10b981" }) => <div className="av" style={{ width: s, height: s, fontSize: s * 0.4, background: `linear-gradient(135deg,${g})` }}>{n[0]}</div>;

export const G = ["#a3e635,#10b981", "#fb923c,#f43f5e", "#60a5fa,#a78bfa", "#2dd4bf,#3b82f6", "#f0abfc,#fb7185", "#fde047,#fb923c"];

export function Dd({ v, o, set, label, filter = false }) {
  const [open, setOpen] = useState(false);
  const cur = o.find((x) => x[0] === v) || o[0], dirty = filter && v !== o[0][0];
  useEffect(() => { if (!open) return; const k = (e) => e.key === "Escape" && setOpen(false); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [open]);
  const pick = (k) => { set(k); setOpen(false); };
  return (<div className={`dd ${open ? "open" : ""}`}><button className={`ddb ${open ? "on" : ""} ${dirty ? "act" : ""}`} onClick={() => setOpen(!open)} aria-haspopup="listbox" aria-expanded={open}><span className="fl"><span className="xs mu">{label}</span><span className="b tr" style={{ display: "block" }}>{cur[1]}</span></span>{dirty && <i className="ddot" />}<ChevronDown size={16} className="dch" /></button>
    {open && <><div className="ddx" onClick={() => setOpen(false)} /><div className="ddm" role="listbox" aria-label={label}>
      <div className="ddh"><div className="grab" /><div className="row"><div className="fl"><div className="xs mu mono" style={{ letterSpacing: ".1em" }}>{label.toUpperCase()}</div><div className="b" style={{ fontSize: 17 }}>Choose {label.toLowerCase()}</div></div>{dirty && <button className="btn s" onClick={() => pick(o[0][0])}>Reset</button>}<button className="ib" onClick={() => setOpen(false)} aria-label="Close"><X size={16} /></button></div></div>
      <div className="ddl">{o.map(([k, l, sub, col]) => <button key={k} role="option" aria-selected={k === v} className={`ddi ${k === v ? "on" : ""}`} onClick={() => pick(k)}>{col && <i className="ddc" style={{ background: col, color: col }} />}<span className="fl"><span className="tr b" style={{ display: "block" }}>{l}</span>{sub && <span className="xs mu">{sub}</span>}</span>{k === v && <Check size={16} className="ac" />}</button>)}</div>
    </div></>}</div>);
}

export const tc = (k) => k[0] + k.slice(1).toLowerCase();

export const pl = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

export const hx = (t) => "0x" + [...t].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7).toString(16).padStart(8, "0");

export const HEADI = { Records: ScrollText, Evidence: FileText, "Evidence graph": Network, Chains: GitBranch, Remarks: MessageSquareQuote, Verification: ShieldCheck, Sources: Link2, Identity: Fingerprint, Activity: ActivityIcon, Permissions: Users, Audit: Shield, "XRC Oracle": Sparkles, "XRD settings": SettingsIcon, Projects: FolderGit2, Credentials: GraduationCap, Achievements: Award };

export const Head = ({ t, s, right }) => { const I = HEADI[t] || Layers; return <div className="hd0"><div className="row" style={{ alignItems: "flex-start", gap: 14 }}><div className="hexf sm"><div><I size={18} /></div></div><div className="fl"><h1>{t}</h1><div className="mu">{s}</div></div>{right}</div></div>; };

export const Sys = ({ l = "SYSTEM RECORD" }) => <span className="chip" style={{ color: "#60a5fa", borderColor: "rgba(96,165,250,.4)" }}><Lock size={10} />{l}</span>;

export const NOTE = "Some records may remain visible or auditable when required for security, platform integrity, institutional verification, or legal/compliance purposes.";

export const VC = (v) => (v === "PUBLIC" ? "g" : v === "PRIVATE" ? "r" : "o");

export const WARNST = ["REVOKED", "EXPIRED", "MISMATCH", "DISPUTED", "SUPERSEDED", "SOURCE UNAVAILABLE"];

export const Banner = ({ r, onClick }) => { const x = ST[r.st], c = HEX[x.c]; return <div className={`bn ${x.c === "r" || x.c === "o" ? "bg-hatch" : "bg-grid"}`} style={{ "--t": c }}><div className="bn-i"><x.I size={20} /></div><div className="fl"><div className="xs mono" style={{ letterSpacing: ".1em", color: c }}>RECORD STATUS</div><div className="b">{x.l}</div><div className="sm mu">{x.m}</div></div>{onClick && <button className="btn s" onClick={onClick}>Open verification<ChevronRight size={12} /></button>}</div>; };

export const Ring = ({ pct }) => (
  <svg viewBox="0 0 130 130" width="100%" height="100%" role="img" aria-label={pct + "% verified"}>
    <circle cx="65" cy="65" r="56" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="9" />
    <circle cx="65" cy="65" r="56" fill="none" stroke="#a3e635" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${pct * 3.52} 352`} transform="rotate(-90 65 65)" style={{ filter: "drop-shadow(0 0 8px #a3e635)" }} />
    <text x="65" y="62" textAnchor="middle" fill="#e9f1e4" fontSize="28" fontWeight="800">{pct}%</text><text x="65" y="82" textAnchor="middle" fill="#7e8b78" fontSize="11">verified</text>
  </svg>
);

