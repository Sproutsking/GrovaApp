import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import AnalyticsSection from "./AnalyticsSection.jsx";

const analyticsData = {
  as_of: "2025-02-20T12:30:00.000Z",
  timezone: "UTC",
  period_days: 7,
  activity_tracking_started_on: "2025-02-20",
  summary: {
    total_users: 1250,
    active_accounts: 1180,
    suspended_accounts: 12,
    new_accounts: 44,
    new_accounts_today: 5,
    daily_active_users: 86,
    published_posts: 800,
    published_reels: 310,
    published_stories: 140,
    communities: 27,
    content_created: 18,
    completed_payments: 3,
    revenue_by_currency: [
      { currency: "USD", gross: 25, net: 23.5, payments: 2 },
      { currency: "NGN", gross: 18000, net: 17600, payments: 1 },
    ],
  },
  daily: [
    { date: "2025-02-14", active_users: 50, signups: 3, posts: 1, reels: 0, stories: 0 },
    { date: "2025-02-20", active_users: 86, signups: 5, posts: 2, reels: 1, stories: 0 },
  ],
  revenue_daily: [
    { date: "2025-02-20", currency: "USD", gross: 25, net: 23.5, payments: 2 },
    { date: "2025-02-20", currency: "NGN", gross: 18000, net: 17600, payments: 1 },
  ],
  providers: [
    { provider: "stripe", currency: "USD", gross: 25, net: 23.5, payments: 2 },
  ],
};

describe("AnalyticsSection", () => {
  test("keeps account status, session activity, and payment currencies distinct", () => {
    render(
      <AnalyticsSection
        analytics={{
          data: analyticsData,
          days: 7,
          setDays: jest.fn(),
          loading: false,
          reload: jest.fn(),
        }}
      />,
    );

    expect(screen.getByText("Daily active users")).toBeInTheDocument();
    expect(screen.getByText("Active account status")).toBeInTheDocument();
    expect(screen.getByText(/Distinct accounts with a recorded heartbeat so far today/)).toBeInTheDocument();
    expect(screen.getAllByText("$25.00").length).toBeGreaterThan(1);
    expect(screen.getAllByText("₦18,000.00").length).toBeGreaterThan(1);
    expect(screen.getByText(/Currencies are never converted or combined/)).toBeInTheDocument();
  });

  test("changes the reporting window and exposes refresh errors", () => {
    const setDays = jest.fn();
    const reload = jest.fn();
    const { rerender } = render(
      <AnalyticsSection
        analytics={{ data: analyticsData, days: 7, setDays, loading: false, reload }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "30 days" }));
    expect(setDays).toHaveBeenCalledWith(30);

    rerender(
      <AnalyticsSection
        analytics={{
          data: analyticsData,
          days: 7,
          setDays,
          loading: false,
          error: "Network unavailable",
          reload,
        }}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Network unavailable");
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test("does not plot missing pre-rollout session history as zero", () => {
    const historicalData = {
      ...analyticsData,
      daily: [
        { date: "2025-02-14", active_users: null, signups: 3, posts: 0, reels: 0, stories: 0 },
      ],
    };
    render(
      <AnalyticsSection
        analytics={{
          data: historicalData,
          days: 7,
          setDays: jest.fn(),
          loading: false,
          reload: jest.fn(),
        }}
      />,
    );

    expect(screen.getByText("Historical activity is not available for this period.")).toBeInTheDocument();
    expect(screen.getByText(/earlier days are not available/)).toBeInTheDocument();
  });
});
