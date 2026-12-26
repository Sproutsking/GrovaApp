import { act, renderHook, waitFor } from "@testing-library/react";
import { useAnalytics } from "./useAdminAnalytics.js";

const mockRpc = jest.fn();
jest.mock("../../services/config/supabase", () => ({
  supabase: { rpc: (...args) => mockRpc(...args) },
}));

describe("useAnalytics", () => {
  beforeEach(() => {
    mockRpc.mockReset();
  });

  test("loads the selected UTC reporting window through the aggregate RPC", async () => {
    const payload = {
      timezone: "UTC",
      period_days: 30,
      activity_tracking_started_on: "2025-02-20",
      summary: { total_users: 42 },
      daily: [],
      revenue_daily: [],
    };
    mockRpc.mockResolvedValue({ data: payload, error: null });

    const { result } = renderHook(() => useAnalytics());
    await waitFor(() => expect(result.current.data).toEqual(payload));
    expect(mockRpc).toHaveBeenCalledWith("get_admin_analytics", { p_days: 30 });

    mockRpc.mockResolvedValue({ data: { ...payload, period_days: 7 }, error: null });
    act(() => result.current.setDays(7));
    await waitFor(() => expect(result.current.data.period_days).toBe(7));
    expect(mockRpc).toHaveBeenLastCalledWith("get_admin_analytics", { p_days: 7 });
  });

  test("exposes backend errors instead of substituting empty analytics", async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: "Permission denied" } });

    const { result } = renderHook(() => useAnalytics());
    await waitFor(() => expect(result.current.error).toBe("Permission denied"));

    expect(result.current.data).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  test("rejects an incomplete aggregate response", async () => {
    mockRpc.mockResolvedValue({ data: { summary: {} }, error: null });

    const { result } = renderHook(() => useAnalytics());
    await waitFor(() =>
      expect(result.current.error).toBe("Analytics returned an invalid response."),
    );
    expect(result.current.data).toBeNull();
  });

  test("does not load protected analytics outside the Analytics section", () => {
    renderHook(() => useAnalytics(false));
    expect(mockRpc).not.toHaveBeenCalled();
  });
});
