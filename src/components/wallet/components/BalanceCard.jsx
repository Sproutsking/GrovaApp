// src/components/wallet/components/BalanceCard.jsx
// Compact: card ~100px + stats strip ~46px = ~146px total. Currency-aware.
// Tap the fiat value to open currency picker.

import React, { useRef, useEffect, useState } from "react";
import { Eye, EyeOff, Plus } from "lucide-react";

/* count-up animation */
function useCountUp(target, ms = 900) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!target) return;
    const t0 = performance.now();
    let r;
    const tick = (now) => {
      const p = Math.min((now - t0) / ms, 1);
      setVal(Math.floor((1 - Math.pow(1 - p, 3)) * target));
      if (p < 1) r = requestAnimationFrame(tick);
      else setVal(target);
    };
    r = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(r);
  }, [target, ms]);
  return val;
}

export default function BalanceCard({
  balance,
  loading,
  hideBalance,
  onToggleHide,
  onDeposit,
  username = "you",
}) {
  const cardRef  = useRef(null);
  const sheenRef = useRef(null);
  const [mounted, setMounted] = useState(false);
  const ep = Math.floor(balance?.points ?? 0);
  const displayEp = useCountUp(mounted && !loading ? ep : 0, 900);

  useEffect(() => {
    const t = setTimeout(() => setMounted(true), 150);
    return () => clearTimeout(t);
  }, []);

  /* subtle 3D tilt */
  useEffect(() => {
    const card  = cardRef.current;
    const sheen = sheenRef.current;
    if (!card) return;
    const move = (e) => {
      const r  = card.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width  / 2)) / (r.width  / 2);
      const dy = (e.clientY - (r.top  + r.height / 2)) / (r.height / 2);
      card.style.transition = "transform 0.07s linear";
      card.style.transform  = `perspective(700px) rotateY(${dx * 6}deg) rotateX(${-dy * 4}deg) scale(1.008)`;
      if (sheen) {
        const mx = ((e.clientX - r.left) / r.width  * 100).toFixed(1);
        const my = ((e.clientY - r.top)  / r.height * 100).toFixed(1);
        sheen.style.background = `radial-gradient(circle at ${mx}% ${my}%, rgba(255,255,255,0.07) 0%, transparent 55%)`;
      }
    };
    const leave = () => {
      card.style.transition = "transform 0.5s cubic-bezier(0.34,1.56,0.64,1)";
      card.style.transform  = "perspective(700px) rotateY(0deg) rotateX(0deg) scale(1)";
      if (sheen) sheen.style.background = "";
    };
    card.addEventListener("mousemove", move);
    card.addEventListener("mouseleave", leave);
    return () => {
      card.removeEventListener("mousemove", move);
      card.removeEventListener("mouseleave", leave);
    };
  }, []);

  const epDisplay = displayEp >= 1000 ? `${(displayEp / 1000).toFixed(1)}K` : displayEp.toLocaleString("en");

  return (
    <>
      <style>{`
        @keyframes cardIn {
          from { opacity:0; transform:translateY(12px); }
          to   { opacity:1; transform:translateY(0); }
        }
        @keyframes skelShim {
          0%   { background-position:200% 0; }
          100% { background-position:-200% 0; }
        }
        .fiat-btn {
          background: none;
          border: none;
          padding: 2px 5px;
          border-radius: 4px;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 3px;
          transition: background 0.14s;
          margin: -2px -5px;
        }
        .fiat-btn:hover { background: rgba(132,204,22,0.09); }
        .fiat-btn:active { background: rgba(132,204,22,0.16); }
        .wallet-balance-deposit {
          position: absolute;
          right: 16px;
          bottom: 12px;
          z-index: 3;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          min-height: 32px;
          padding: 0 11px;
          border: 1px solid rgba(212,168,71,0.72);
          border-radius: 9px;
          background: #d4a847;
          color: #171107;
          font: 800 11px/1 'Manrope', sans-serif;
          white-space: nowrap;
          cursor: pointer;
          transition: background .16s ease, border-color .16s ease, transform .16s ease, box-shadow .16s ease;
        }
        .wallet-balance-deposit:hover {
          background: #e2bd68;
          border-color: #e2bd68;
          box-shadow: 0 3px 12px rgba(212,168,71,.18);
          transform: translateY(-1px);
        }
        .wallet-balance-deposit:active { transform: translateY(0); }
        .wallet-balance-deposit:focus-visible {
          outline: 2px solid #f3d58c;
          outline-offset: 2px;
        }
        @media (max-width: 380px) {
          .wallet-balance-deposit { right: 10px; bottom: 10px; min-height: 30px; }
        }
      `}</style>

      {/* ────── CARD ────── */}
      <div
        ref={cardRef}
        className="balance-card wallet-balance-hero"
        style={{
          width: "100%",
          boxSizing: "border-box",
          margin: "0",
          padding: 0,
          borderRadius: 15,
          position: "relative",
          isolation: "isolate",
          overflow: "hidden",
          backgroundColor: "#050605",
          backgroundImage: "linear-gradient(rgba(163,230,53,.055) 1px, transparent 1px), linear-gradient(90deg, rgba(163,230,53,.055) 1px, transparent 1px)",
          backgroundSize: "22px 22px",
          border: "1px solid rgba(163,230,53,0.36)",
          boxShadow: "0 8px 24px rgba(0,0,0,.2), inset 0 1px 0 rgba(255,255,255,.035)",
          animation: "cardIn 0.4s cubic-bezier(0.34,1.56,0.64,1) both",
        }}
      >
        {/* mouse sheen */}
        <div ref={sheenRef} style={{ position:"absolute", inset:0, borderRadius:15, pointerEvents:"none" }} />

        {/* Balance and controls */}
        <div style={{
          position: "relative", zIndex: 2,
          display: "flex",
          alignItems: "center",
          minHeight: 124,
          padding: "18px 72px 18px 20px",
          boxSizing: "border-box",
        }}>

          <div style={{ flex:1, minWidth:0 }}>
            <div style={{ fontFamily:"JetBrains Mono,monospace", fontSize:10, fontWeight:700, letterSpacing:"0.2em", color:"rgba(190,242,100,0.82)", textTransform:"uppercase", marginBottom:5 }}>
              Engagement Points
            </div>

            {/* number + ticker */}
            <div style={{ display:"flex", alignItems:"flex-end", gap:7, marginBottom:5 }}>
              {loading ? (
                <div style={{ height:36, width:130, borderRadius:5, background:"linear-gradient(90deg,#1a1a1a 25%,#222 50%,#1a1a1a 75%)", backgroundSize:"200% 100%", animation:"skelShim 1.4s infinite" }} />
              ) : (
                <span style={{ fontFamily:"Bebas Neue,sans-serif", fontSize:42, lineHeight:1, color:"#fff", letterSpacing:"0.01em", textShadow:"0 0 28px rgba(132,204,22,0.24)" }}>
                  {hideBalance ? "••••••" : epDisplay}
                </span>
              )}
              <span style={{
                fontFamily:"JetBrains Mono,monospace", fontSize:10,
                color:"rgba(163,230,53,0.9)", letterSpacing:"0.1em",
                padding:"3px 7px", borderRadius:4,
                border:"1px solid rgba(163,230,53,0.22)",
                background:"rgba(163,230,53,0.06)",
                marginBottom:5, flexShrink:0,
              }}>EP</span>
            </div>
            <span style={{ fontFamily:"JetBrains Mono,monospace",fontSize:11,color:"rgba(255,255,255,.64)" }}>Internal Xeevia balance</span>
          </div>

          {/* Visibility control */}
          <div style={{ position:"absolute", top:14, right:14, display:"flex", alignItems:"center", flexShrink:0 }}>
            <button
              onClick={onToggleHide}
              type="button"
              aria-label={hideBalance ? "Show balance" : "Hide balance"}
              title={hideBalance ? "Show balance" : "Hide balance"}
              style={{
                background:"rgba(255,255,255,0.07)", border:"1px solid rgba(255,255,255,0.18)",
                borderRadius:7, color:"rgba(255,255,255,0.7)", cursor:"pointer",
                width:30, height:30, display:"flex", alignItems:"center", justifyContent:"center",
                transition:"all 0.13s", flexShrink:0,
              }}
              onMouseEnter={e => e.currentTarget.style.color = "rgba(255,255,255,0.55)"}
              onMouseLeave={e => e.currentTarget.style.color = "rgba(255,255,255,0.7)"}
            >
              {hideBalance ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>

        </div>

        {onDeposit && (
          <button
            type="button"
            onClick={onDeposit}
            className="wallet-balance-deposit"
            aria-label="Deposit"
          >
            <Plus size={14} aria-hidden="true" />
            <span>Deposit</span>
          </button>
        )}
      </div>

    </>
  );
}