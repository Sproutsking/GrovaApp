import React from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Clock3,
  CreditCard,
  Layers3,
  RefreshCw,
  ShieldCheck,
  Users,
  UsersRound,
} from "lucide-react";
import { C } from "../AdminUI.jsx";
import "./AnalyticsSection.css";

const PERIODS = [7, 30, 90, 365];

function formatCount(value) {
  if (value === null || value === undefined || value === "") return "—";
  const count = Number(value);
  return Number.isFinite(count) ? count.toLocaleString() : "—";
}

function formatMoney(value, currency) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";
  const code = typeof currency === "string" ? currency.toUpperCase() : "";
  if (/^[A-Z]{3}$/.test(code)) {
    const locale = code === "NGN" ? "en-NG" : code === "USD" ? "en-US" : undefined;
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      maximumFractionDigits: 2,
    }).format(amount);
  }
  return `${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${code || "currency"}`;
}

function formatDate(date, options = {}) {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return String(date || "");
  return parsed.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    ...options,
  });
}

function LineChart({ data, field, color, label, formatValue = formatCount }) {
  if (!data.length) {
    return (
      <div className="analytics-chart">
        <div className="analytics-chart-heading">
          <span className="analytics-chart-dot" style={{ background: color }} />
          <span>{label}</span>
          <strong>—</strong>
        </div>
        <div className="analytics-chart-empty">
          Historical activity is not available for this period.
        </div>
      </div>
    );
  }

  const width = 900;
  const height = 230;
  const left = 42;
  const right = 12;
  const top = 14;
  const bottom = 30;
  const values = data.map((entry) => Number(entry[field]) || 0);
  const max = Math.max(1, ...values);
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const points = values.map((value, index) => ({
    x: left + (values.length <= 1 ? plotWidth / 2 : (index / (values.length - 1)) * plotWidth),
    y: top + plotHeight - (value / max) * plotHeight,
  }));
  const path = points.map((point, index) =>
    `${index === 0 ? "M" : "L"} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
  ).join(" ");
  const area = points.length
    ? `${path} L ${points[points.length - 1].x.toFixed(1)} ${height - bottom} L ${points[0].x.toFixed(1)} ${height - bottom} Z`
    : "";
  const tickIndexes = [...new Set([0, Math.floor((data.length - 1) / 2), data.length - 1])];

  return (
    <div className="analytics-chart">
      <div className="analytics-chart-heading">
        <span className="analytics-chart-dot" style={{ background: color }} />
        <span>{label}</span>
        <strong>{formatValue(values[values.length - 1])}</strong>
      </div>
      <svg
        className="analytics-line-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${label} trend over the selected UTC period`}
        preserveAspectRatio="none"
      >
        {[0, 1, 2, 3].map((line) => {
          const y = top + (plotHeight / 3) * line;
          const tick = Math.round(max * (1 - line / 3));
          return (
            <g key={line}>
              <line x1={left} x2={width - right} y1={y} y2={y} className="analytics-grid-line" />
              <text x={left - 8} y={y + 4} textAnchor="end" className="analytics-axis-label">
                {formatValue(tick)}
              </text>
            </g>
          );
        })}
        {area && <path d={area} fill={color} opacity="0.12" />}
        {path && <path d={path} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
        {points.length > 0 && (
          <circle
            cx={points[points.length - 1].x}
            cy={points[points.length - 1].y}
            r="5"
            fill={color}
            stroke="#090b0d"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>
      <div className="analytics-chart-dates">
        {tickIndexes.map((index) => (
          <span key={`${data[index]?.date}-${index}`}>{formatDate(data[index]?.date)}</span>
        ))}
      </div>
    </div>
  );
}

function MetricCard({ icon: Icon, label, value, detail, tone = "lime" }) {
  return (
    <article className={`analytics-metric analytics-tone-${tone}`}>
      <div className="analytics-metric-top">
        <span>{label}</span>
        <span className="analytics-icon"><Icon size={17} /></span>
      </div>
      <strong className="analytics-metric-value">{value}</strong>
      <span className="analytics-metric-detail">{detail}</span>
    </article>
  );
}

function ErrorNotice({ message, onRetry, showingSnapshot }) {
  return (
    <div className="analytics-error" role="alert">
      <div>
        <strong>Analytics could not be refreshed</strong>
        <p>
          {message}
          {showingSnapshot ? " Showing the last successful snapshot." : ""}
        </p>
      </div>
      <button type="button" className="analytics-retry" onClick={onRetry}>
        <RefreshCw size={15} /> Retry
      </button>
    </div>
  );
}

export default function AnalyticsSection({ analytics }) {
  const {
    data,
    days = 30,
    setDays,
    loading = false,
    error,
    reload,
  } = analytics || {};
  const summary = data?.summary;
  const daily = Array.isArray(data?.daily) ? data.daily : [];
  const activityDaily = daily.filter((entry) => entry.active_users !== null);
  const revenueDaily = Array.isArray(data?.revenue_daily) ? data.revenue_daily : [];
  const revenue = Array.isArray(summary?.revenue_by_currency)
    ? summary.revenue_by_currency
    : [];
  const providers = Array.isArray(data?.providers) ? data.providers : [];
  const latestDAU = summary?.daily_active_users;
  const revenueTotal = summary?.completed_payments;
  const contentTrend = daily.map((entry) => ({
    ...entry,
    total_content: Number(entry.posts || 0) + Number(entry.reels || 0) + Number(entry.stories || 0),
  }));

  return (
    <main className="admin-analytics">
      <header className="analytics-header">
        <div>
          <div className="analytics-eyebrow"><Activity size={14} /> GROVA · PLATFORM INTELLIGENCE</div>
          <h1>Analytics</h1>
          <p>See how the community is growing, creating, and showing up.</p>
        </div>
        <div className="analytics-header-actions">
          {data?.as_of && (
            <span className="analytics-updated">
              <Clock3 size={13} /> Updated {new Date(data.as_of).toLocaleTimeString(undefined, {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "UTC",
                timeZoneName: "short",
              })}
            </span>
          )}
          <button
            type="button"
            className="analytics-refresh"
            onClick={reload}
            disabled={loading || !reload}
          >
            <RefreshCw size={15} className={loading ? "analytics-spinning" : ""} />
            <span>{loading ? "Updating" : "Refresh"}</span>
          </button>
        </div>
      </header>

      <div className="analytics-period-row">
        <div>
          <span className="analytics-section-kicker">REPORTING WINDOW</span>
          <strong>UTC · {days} days</strong>
        </div>
        <div className="analytics-period-switch" role="group" aria-label="Analytics reporting period">
          {PERIODS.map((period) => (
            <button
              type="button"
              key={period}
              aria-pressed={days === period}
              className={days === period ? "is-selected" : ""}
              onClick={() => setDays?.(period)}
              disabled={loading || !setDays}
            >
              {period === 365 ? "1 year" : `${period} days`}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorNotice message={error} onRetry={reload} showingSnapshot={Boolean(data)} />}

      {loading && !data ? (
        <div className="analytics-loading" role="status">
          <span className="analytics-loader" />
          <span>Building your platform snapshot…</span>
        </div>
      ) : data ? (
        <>
          <section className="analytics-hero" aria-label="Platform activity summary">
            <div className="analytics-hero-copy">
              <span className="analytics-hero-label"><span className="analytics-live-dot" /> DAILY ACTIVE USERS</span>
              <strong>{formatCount(latestDAU)}</strong>
              <p>
                Distinct accounts with a recorded heartbeat so far today (UTC).
                {data?.activity_tracking_started_on && (
                  <> History starts {formatDate(data.activity_tracking_started_on, { year: "numeric" })}; the first day is partial.</>
                )}
              </p>
            </div>
            <div className="analytics-hero-foot">
              <span><UsersRound size={15} /> {formatCount(summary?.total_users)} current accounts</span>
              <span><Layers3 size={15} /> {formatCount(summary?.content_created)} new pieces of content</span>
              <span><CreditCard size={15} /> {formatCount(revenueTotal)} completed payments</span>
            </div>
            <div className="analytics-hero-orbit analytics-orbit-one" />
            <div className="analytics-hero-orbit analytics-orbit-two" />
          </section>

          <section className="analytics-metrics" aria-label="Key platform metrics">
            <MetricCard
              icon={Users}
              label="Current accounts"
              value={formatCount(summary?.total_users)}
              detail={`${formatCount(summary?.new_accounts)} created in this window`}
              tone="lime"
            />
            <MetricCard
              icon={ShieldCheck}
              label="Active account status"
              value={formatCount(summary?.active_accounts)}
              detail={`${formatCount(summary?.suspended_accounts)} currently suspended`}
              tone="blue"
            />
            <MetricCard
              icon={ArrowUpRight}
              label="New accounts today"
              value={formatCount(summary?.new_accounts_today)}
              detail="Created since 00:00 UTC"
              tone="violet"
            />
            <MetricCard
              icon={Layers3}
              label="Published content"
              value={formatCount(
                Number(summary?.published_posts) +
                Number(summary?.published_reels) +
                Number(summary?.published_stories),
              )}
              detail={`${formatCount(summary?.communities)} active communities`}
              tone="orange"
            />
          </section>

          <section className="analytics-panel analytics-trends">
            <div className="analytics-panel-heading">
              <div>
                <span className="analytics-section-kicker">AUDIENCE & MOMENTUM</span>
                <h2>Activity, day by day</h2>
                <p>
                  Session activity and account creation, counted in UTC calendar days.
                  {data?.activity_tracking_started_on && (
                    <> Session history begins {formatDate(data.activity_tracking_started_on, { year: "numeric" })}; earlier days are not available.</>
                  )}
                </p>
              </div>
              {loading && <span className="analytics-inline-loading">Refreshing period…</span>}
            </div>
            {daily.length ? (
              <div className="analytics-chart-grid">
                <LineChart data={activityDaily} field="active_users" color={C.accent} label="Daily active users" />
                <LineChart data={daily} field="signups" color="#64b5ff" label="New accounts" />
                <LineChart data={contentTrend} field="total_content" color="#ffad72" label="New published content" />
              </div>
            ) : (
              <div className="analytics-empty">No session or signup activity was recorded in this window.</div>
            )}
          </section>

          <section className="analytics-lower-grid">
            <article className="analytics-panel analytics-revenue-panel">
              <div className="analytics-panel-heading">
                <div>
                  <span className="analytics-section-kicker">PAYMENTS · {days} DAYS</span>
                  <h2>Collected, by currency</h2>
                  <p>Gross completed payment volume. Currencies are never converted or combined.</p>
                </div>
                <span className="analytics-heading-icon"><CreditCard size={18} /></span>
              </div>
              {revenue.length ? (
                <div className="analytics-currency-list">
                  {revenue.map((item) => (
                    <div className="analytics-currency-row" key={item.currency}>
                      <div className="analytics-currency-mark">{String(item.currency || "??").slice(0, 3)}</div>
                      <div className="analytics-currency-info">
                        <strong>{formatMoney(item.gross, item.currency)}</strong>
                        <span>{formatCount(item.payments)} completed payments</span>
                      </div>
                      <div className="analytics-currency-net">
                        <span>Net after recorded provider fees</span>
                        <strong>{formatMoney(item.net, item.currency)}</strong>
                      </div>
                    </div>
                  ))}
                  {revenue.map((item, index) => {
                    const amountsByDate = new Map(
                      revenueDaily
                        .filter((entry) => entry.currency === item.currency)
                        .map((entry) => [entry.date, Number(entry.gross)]),
                    );
                    const currencyTrend = daily.map((entry) => ({
                      ...entry,
                      gross: amountsByDate.get(entry.date) || 0,
                    }));
                    const trendColors = [C.accent, "#64b5ff", "#b69cff", "#ffad72"];
                    return (
                      <LineChart
                        key={`${item.currency}-trend`}
                        data={currencyTrend}
                        field="gross"
                        color={trendColors[index % trendColors.length]}
                        label={`${item.currency} gross collected`}
                        formatValue={(amount) => formatMoney(amount, item.currency)}
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="analytics-empty">No completed payments in this reporting window.</div>
              )}
              {providers.length > 0 && (
                <div className="analytics-provider-list">
                  <span className="analytics-section-kicker">PAYMENT PROVIDERS</span>
                  {providers.map((item) => (
                    <div className="analytics-provider-row" key={`${item.provider}-${item.currency}`}>
                      <span>{item.provider} <small>{item.currency}</small></span>
                      <strong>{formatMoney(item.gross, item.currency)}</strong>
                      <span>{formatCount(item.payments)} payments</span>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className="analytics-panel analytics-content-panel">
              <div className="analytics-panel-heading">
                <div>
                  <span className="analytics-section-kicker">CREATOR ECOSYSTEM</span>
                  <h2>Content on Grova</h2>
                  <p>Published content excludes items marked deleted.</p>
                </div>
                <span className="analytics-heading-icon"><BarChart3 size={18} /></span>
              </div>
              {[
                { key: "published_posts", label: "Posts", color: C.accent },
                { key: "published_reels", label: "Reels", color: "#b69cff" },
                { key: "published_stories", label: "Stories", color: "#ffad72" },
              ].map((item) => {
                const total = Number(summary?.published_posts || 0)
                  + Number(summary?.published_reels || 0)
                  + Number(summary?.published_stories || 0);
                const value = Number(summary?.[item.key]);
                const percent = Number.isFinite(value) && total > 0 ? (value / total) * 100 : 0;
                return (
                  <div className="analytics-content-row" key={item.key}>
                    <div className="analytics-content-label">
                      <span style={{ background: item.color }} />
                      <span>{item.label}</span>
                      <strong>{formatCount(summary?.[item.key])}</strong>
                    </div>
                    <div className="analytics-content-track">
                      <span style={{ width: `${percent}%`, background: item.color }} />
                    </div>
                  </div>
                );
              })}
              <div className="analytics-content-foot">
                <span><ArrowDownRight size={15} /> {formatCount(summary?.content_created)} published this window</span>
              </div>
            </article>
          </section>
          <footer className="analytics-footnote">
            <span>Account status is not user activity.</span>
            <span>Activity is distinct users with a recorded daily session heartbeat; history begins {data?.activity_tracking_started_on ? formatDate(data.activity_tracking_started_on, { year: "numeric" }) : "the tracking rollout"}.</span>
            <span>Revenue uses completed payments and the payment’s recorded currency.</span>
            <span>All reporting windows follow UTC.</span>
          </footer>
        </>
      ) : !error ? (
        <div className="analytics-empty analytics-empty-top">
          Analytics data is not available yet.
        </div>
      ) : null}
    </main>
  );
}
