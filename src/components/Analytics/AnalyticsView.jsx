import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Clock3,
  Eye,
  Layers3,
  RefreshCw,
  UsersRound,
  X,
} from "lucide-react";
import { supabase } from "../../services/config/supabase";
import "./AnalyticsView.css";

const PERIODS = [7, 30, 90, 365];
const CHART_WIDTH = 900;
const CHART_HEIGHT = 220;

function formatCount(value) {
  if (value === null || value === undefined || value === "") return "—";
  const count = Number(value);
  return Number.isFinite(count) ? count.toLocaleString() : "—";
}

function formatDate(date, options = {}) {
  const value = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(value.getTime())) return String(date || "");
  return value.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    ...options,
  });
}

function TrendChart({ data, field, color, label, summary }) {
  const left = 45;
  const right = 12;
  const top = 16;
  const bottom = 28;
  const values = data.map((point) => Number(point[field]) || 0);
  const max = Math.max(1, ...values);
  const plotWidth = CHART_WIDTH - left - right;
  const plotHeight = CHART_HEIGHT - top - bottom;
  const points = values.map((value, index) => ({
    x: left + (values.length < 2 ? plotWidth / 2 : (index / (values.length - 1)) * plotWidth),
    y: top + plotHeight - (value / max) * plotHeight,
  }));
  const path = points.map((point, index) =>
    `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
  ).join(" ");
  const area = points.length
    ? `${path} L ${points[points.length - 1].x.toFixed(1)} ${CHART_HEIGHT - bottom} L ${points[0].x.toFixed(1)} ${CHART_HEIGHT - bottom} Z`
    : "";
  const labels = [...new Set([0, Math.floor((data.length - 1) / 2), data.length - 1])];

  return (
    <article className="pa-chart-card">
      <div className="pa-chart-heading">
        <div>
          <span className="pa-chart-label"><i style={{ background: color }} />{label}</span>
          <strong>{formatCount(summary)}</strong>
        </div>
        <span className="pa-chart-period">DAILY · UTC</span>
      </div>
      <svg
        className="pa-chart"
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        role="img"
        aria-label={`${label} daily trend`}
        preserveAspectRatio="none"
      >
        {[0, 1, 2, 3].map((tick) => {
          const y = top + (plotHeight / 3) * tick;
          return (
            <g key={tick}>
              <line x1={left} x2={CHART_WIDTH - right} y1={y} y2={y} className="pa-grid-line" />
              <text x={left - 9} y={y + 4} textAnchor="end" className="pa-axis-label">
                {formatCount(Math.round(max * (1 - tick / 3)))}
              </text>
            </g>
          );
        })}
        {area && <path d={area} fill={color} opacity="0.11" />}
        {path && <path d={path} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
        {points.length > 0 && (
          <circle
            cx={points[points.length - 1].x}
            cy={points[points.length - 1].y}
            r="5"
            fill={color}
            stroke="#0b1012"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <div className="pa-chart-dates">
        {labels.map((index) => (
          <span key={`${data[index]?.date}-${index}`}>{formatDate(data[index]?.date)}</span>
        ))}
      </div>
    </article>
  );
}

function MetricCard({ icon: Icon, label, value, footnote, tone }) {
  return (
    <article className={`pa-metric pa-tone-${tone}`}>
      <div className="pa-metric-top">
        <span>{label}</span>
        <span className="pa-metric-icon"><Icon size={17} /></span>
      </div>
      <strong>{value}</strong>
      <span className="pa-metric-footnote">{footnote}</span>
    </article>
  );
}

function AnalyticsError({ message, onRetry, hasSnapshot }) {
  return (
    <div className="pa-error" role="alert">
      <div>
        <strong>Platform analytics couldn’t refresh</strong>
        <p>{message}{hasSnapshot ? " Showing the last successful snapshot." : ""}</p>
      </div>
      <button type="button" onClick={onRetry} className="pa-retry">
        <RefreshCw size={14} /> Retry
      </button>
    </div>
  );
}

export default function AnalyticsView({ onClose, isSidebar = false }) {
  const [range, setRange] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const requestId = useRef(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const currentRequest = ++requestId.current;
    try {
      const { data: result, error: rpcError } = await supabase.rpc(
        "get_public_platform_analytics",
        { p_days: range },
      );
      if (rpcError) throw rpcError;
      if (
        !result ||
        typeof result !== "object" ||
        Array.isArray(result) ||
        result.period_days !== range ||
        !result.summary ||
        typeof result.summary !== "object" ||
        !Array.isArray(result.daily)
      ) {
        throw new Error("Platform analytics returned an invalid response.");
      }
      if (currentRequest === requestId.current) setData(result);
    } catch (requestError) {
      if (currentRequest === requestId.current) {
        setError(requestError?.message || "Unable to load platform analytics.");
      }
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    loadData();
    const interval = window.setInterval(loadData, 60_000);
    return () => {
      window.clearInterval(interval);
      requestId.current += 1;
    };
  }, [loadData]);

  const selectRange = (nextRange) => {
    if (nextRange === range) return;
    setRange(nextRange);
    setData(null);
    setError(null);
    setLoading(true);
  };

  const summary = data?.summary;
  const daily = Array.isArray(data?.daily) ? data.daily : [];
  const contentTypes = [
    { key: "posts", label: "Public posts", color: "#a3e635" },
    { key: "reels", label: "Reels", color: "#a78bfa" },
    { key: "stories", label: "Stories", color: "#62c6f2" },
  ];
  const generatedAt = data?.generated_at
    ? new Date(data.generated_at).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "UTC",
      timeZoneName: "short",
    })
    : null;

  return (
    <main className={`public-platform-analytics${isSidebar ? " pa-sidebar" : ""}`}>
      <div className="pa-background-glow" />
      <div className="pa-shell">
        <header className="pa-header">
          <div className="pa-brand">
            <span className="pa-brand-icon"><Activity size={18} /></span>
            <span>GROVA <i>/</i> PLATFORM PULSE</span>
          </div>
          <div className="pa-header-actions">
            {generatedAt && <span className="pa-updated"><Clock3 size={13} /> Updated {generatedAt}</span>}
            <button
              type="button"
              className="pa-refresh"
              onClick={loadData}
              disabled={loading}
              aria-label={loading ? "Refreshing analytics" : "Refresh analytics"}
            >
              <RefreshCw size={15} className={loading ? "pa-spinning" : ""} />
            </button>
            {onClose && (
              <button type="button" className="pa-close" onClick={onClose} aria-label="Close analytics">
                <X size={17} />
              </button>
            )}
          </div>
        </header>

        <section className="pa-intro">
          <div>
            <span className="pa-kicker"><span className="pa-live-dot" /> THE COMMUNITY, IN MOTION</span>
            <h1>More than a feed.<br /><em>A growing community.</em></h1>
            <p>Explore the momentum people are building across Grova.</p>
          </div>
          <div className="pa-range-control" role="group" aria-label="Platform analytics time range">
            {PERIODS.map((period) => (
              <button
                key={period}
                type="button"
                aria-pressed={range === period}
                className={range === period ? "is-active" : ""}
                onClick={() => selectRange(period)}
              >
                {period === 365 ? "1 year" : `${period} days`}
              </button>
            ))}
          </div>
        </section>

        {error && <AnalyticsError message={error} onRetry={loadData} hasSnapshot={Boolean(data)} />}

        {loading && !data ? (
          <div className="pa-loading" role="status">
            <span className="pa-loader" />
            <span>Gathering the platform snapshot…</span>
          </div>
        ) : data ? (
          <>
            <section className="pa-hero">
              <div className="pa-hero-copy">
                <span className="pa-hero-label"><UsersRound size={15} /> PEOPLE ON GROVA</span>
                <strong>{formatCount(summary.members)}</strong>
                <p>Members making room for new ideas, creators, and community.</p>
              </div>
              <div className="pa-hero-period">
                <span>IN THE LAST {range} DAYS</span>
                <strong>+{formatCount(summary.members_joined)}</strong>
                <small>new members</small>
                <ArrowUpRight size={22} />
              </div>
              <div className="pa-hero-graphic" aria-hidden="true">
                <span /><span /><span /><span /><span />
              </div>
            </section>

            <section className="pa-metrics" aria-label="Platform-wide metrics">
              <MetricCard
                icon={Layers3}
                label="Published content"
                value={formatCount(summary.published_content)}
                footnote={`+${formatCount(summary.content_published)} published in this window`}
                tone="lime"
              />
              <MetricCard
                icon={UsersRound}
                label="Communities"
                value={formatCount(summary.active_communities)}
                footnote="Active spaces across Grova"
                tone="blue"
              />
              <MetricCard
                icon={Eye}
                label="Content views"
                value={formatCount(summary.views)}
                footnote="Total views on published content"
                tone="violet"
              />
              <MetricCard
                icon={Activity}
                label="Interactions"
                value={formatCount(summary.interactions)}
                footnote="Likes, comments, and shares"
                tone="orange"
              />
            </section>

            <section className="pa-trends">
              <div className="pa-section-heading">
                <div>
                  <span className="pa-section-kicker">COMMUNITY MOMENTUM · {range} DAYS</span>
                  <h2>Every day adds a new chapter.</h2>
                  <p>Daily totals use UTC calendar days; follower-only and private posts are excluded.</p>
                </div>
                {loading && <span className="pa-inline-loading">Updating…</span>}
              </div>
              <div className="pa-chart-grid">
                <TrendChart
                  data={daily}
                  field="members_joined"
                  color="#a3e635"
                  label="New members"
                  summary={summary.members_joined}
                />
                <TrendChart
                  data={daily}
                  field="content_published"
                  color="#63c5f0"
                  label="Content published"
                  summary={summary.content_published}
                />
              </div>
            </section>

            <section className="pa-bottom-grid">
              <article className="pa-panel pa-content-mix">
                <div className="pa-section-heading">
                  <div>
                    <span className="pa-section-kicker">CREATOR ECOSYSTEM</span>
                    <h2>A little of everything.</h2>
                  </div>
                  <BarChart3 size={19} />
                </div>
                {contentTypes.map((type) => {
                  const total = Number(summary.published_content) || 0;
                  const count = Number(summary[type.key]) || 0;
                  const percent = total > 0 ? (count / total) * 100 : 0;
                  return (
                    <div className="pa-content-row" key={type.key}>
                      <div className="pa-content-label">
                        <span><i style={{ background: type.color }} />{type.label}</span>
                        <strong>{formatCount(count)}</strong>
                      </div>
                      <div className="pa-content-track">
                        <span style={{ width: `${percent}%`, background: type.color }} />
                      </div>
                    </div>
                  );
                })}
                <p className="pa-panel-note">Deleted items and non-public posts are not included in these totals.</p>
              </article>
              <article className="pa-panel pa-window-card">
                <span className="pa-section-kicker">YOUR VIEW OF THE PLATFORM</span>
                <h2>Shared momentum. Real people.</h2>
                <p>
                  These numbers describe Grova as a whole—not an individual account.
                  We never show personal balances, payment data, or private activity here.
                </p>
                <div className="pa-window-stat">
                  <span>Reporting window</span>
                  <strong>{range === 365 ? "1 year" : `${range} days`} <small>· UTC</small></strong>
                </div>
                <div className="pa-window-stat">
                  <span>Last updated</span>
                  <strong>{generatedAt || "Just now"}</strong>
                </div>
              </article>
            </section>
          </>
        ) : !error ? (
          <div className="pa-empty">Platform analytics are not available yet.</div>
        ) : null}

        <footer className="pa-footer">
          <span><Clock3 size={13} /> Public platform-wide aggregates</span>
          <span><RefreshCw size={13} /> Refreshes automatically every minute</span>
          <span>Times and date windows use UTC</span>
        </footer>
      </div>
    </main>
  );
}
