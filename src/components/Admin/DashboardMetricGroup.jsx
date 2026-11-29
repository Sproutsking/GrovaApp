import React, { useState } from "react";
import { C } from "./AdminUI.jsx";

export function DashboardViewToggle({ label, view, onChange }) {
  return (
    <div role="group" aria-label={label} style={{ display: "inline-flex", padding: 3, border: `1px solid ${C.border}`, borderRadius: 9, background: C.bg1 }}>
      {["numbers", "charts"].map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={view === option}
          onClick={() => onChange(option)}
          style={{
            minHeight: 28,
            padding: "0 9px",
            border: 0,
            borderRadius: 6,
            background: view === option ? `${C.accent}18` : "transparent",
            color: view === option ? C.accent : C.muted,
            font: "inherit",
            fontSize: 10,
            fontWeight: 800,
            textTransform: "capitalize",
            cursor: "pointer",
          }}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

export function DashboardMetricChart({ label, metrics }) {
  const maximum = Math.max(1, ...metrics.map((metric) => Math.max(0, Number(metric.chartValue) || 0)));
  return (
    <figure aria-label={`${label} chart`} style={{ margin: 0, padding: 16, border: `1px solid ${C.border}`, borderRadius: 14, background: C.bg2 }}>
      <div style={{ display: "grid", gap: 14 }}>
        {metrics.map((metric) => {
          const value = Math.max(0, Number(metric.chartValue) || 0);
          const width = value === 0 ? 0 : Math.max(2, (value / maximum) * 100);
          return (
            <div key={metric.label} style={{ display: "grid", gap: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
                <span style={{ color: C.text2, fontSize: 12, fontWeight: 700 }}>{metric.label}</span>
                <strong style={{ color: metric.color, fontSize: 13, fontVariantNumeric: "tabular-nums" }}>{metric.value}</strong>
              </div>
              <div
                role="meter"
                aria-label={metric.label}
                aria-valuemin={0}
                aria-valuemax={maximum}
                aria-valuenow={value}
                style={{ height: 8, overflow: "hidden", borderRadius: 9, background: `${metric.color}16` }}
              >
                <div style={{ width: `${width}%`, height: "100%", borderRadius: "inherit", background: `linear-gradient(90deg, ${metric.color}88, ${metric.color})`, transition: "width .25s ease" }} />
              </div>
              {metric.subValue && <span style={{ color: C.muted, fontSize: 10 }}>{metric.subValue}</span>}
            </div>
          );
        })}
      </div>
      <figcaption style={{ marginTop: 14, color: C.muted, fontSize: 10 }}>
        Current snapshot only. Bar lengths are a visual comparison within this panel, not a time series; do not compare values across different units.
      </figcaption>
    </figure>
  );
}

export default function DashboardMetricGroup({ title, metrics, renderNumbers }) {
  const [view, setView] = useState("numbers");
  return (
    <section aria-label={title} style={{ marginBottom: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 9 }}>
        <h2 style={{ margin: 0, color: C.text, fontSize: 13, fontWeight: 800 }}>{title}</h2>
        <DashboardViewToggle label={`${title} display`} view={view} onChange={setView} />
      </div>
      {view === "numbers" ? renderNumbers(metrics) : <DashboardMetricChart label={title} metrics={metrics} />}
    </section>
  );
}
