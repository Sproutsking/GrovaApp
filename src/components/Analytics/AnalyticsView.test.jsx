import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import AnalyticsView from "./AnalyticsView";

const mockRpc = jest.fn();

jest.mock("../../services/config/supabase", () => ({
  supabase: { rpc: (...args) => mockRpc(...args) },
}));

const analyticsPayload = {
  generated_at: "2025-03-30T12:00:00.000Z",
  timezone: "UTC",
  period_days: 30,
  summary: {
    members: 1250,
    members_joined: 44,
    posts: 800,
    reels: 310,
    stories: 140,
    published_content: 1250,
    content_published: 28,
    active_communities: 27,
    views: 18000,
    interactions: 2300,
  },
  daily: [
    {
      date: "2025-03-01",
      members_joined: 2,
      posts: 1,
      reels: 0,
      stories: 0,
      content_published: 1,
    },
    {
      date: "2025-03-30",
      members_joined: 3,
      posts: 2,
      reels: 1,
      stories: 0,
      content_published: 3,
    },
  ],
};

describe("AnalyticsView", () => {
  beforeEach(() => {
    mockRpc.mockReset();
    mockRpc.mockResolvedValue({ data: analyticsPayload, error: null });
  });

  test("loads platform aggregates without exposing account-specific balances", async () => {
    render(<AnalyticsView />);

    expect(await screen.findAllByText("1,250")).toHaveLength(2);
    expect(mockRpc).toHaveBeenCalledWith("get_public_platform_analytics", { p_days: 30 });
    expect(screen.getByRole("region", { name: "Platform-wide metrics" })).toBeInTheDocument();
    expect(screen.queryByText("EP Balance")).not.toBeInTheDocument();
    expect(screen.queryByText("PayWave")).not.toBeInTheDocument();
  });

  test("requests the selected range and surfaces endpoint errors", async () => {
    render(<AnalyticsView />);

    fireEvent.click(screen.getByRole("button", { name: "7 days" }));
    await waitFor(() =>
      expect(mockRpc).toHaveBeenLastCalledWith("get_public_platform_analytics", { p_days: 7 }),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /refresh analytics/i })).toBeEnabled(),
    );

    mockRpc.mockResolvedValue({ data: null, error: { message: "Analytics unavailable" } });
    fireEvent.click(screen.getByRole("button", { name: /refresh analytics/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Analytics unavailable");
  });
});
