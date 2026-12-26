import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../../services/config/supabase";

export function useAnalytics(enabled = true) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const currentRequest = ++requestId.current;
    try {
      const { data: result, error: rpcError } = await supabase.rpc(
        "get_admin_analytics",
        { p_days: days },
      );
      if (rpcError) throw rpcError;
      if (
        !result ||
        typeof result !== "object" ||
        Array.isArray(result) ||
        result.period_days !== days ||
        !result.summary ||
        typeof result.summary !== "object" ||
        typeof result.activity_tracking_started_on !== "string" ||
        !Array.isArray(result.daily) ||
        !Array.isArray(result.revenue_daily)
      ) {
        throw new Error("Analytics returned an invalid response.");
      }
      if (currentRequest === requestId.current) setData(result);
    } catch (requestError) {
      if (currentRequest === requestId.current) {
        setError(requestError?.message || "Unable to load analytics.");
      }
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [days]);

  const changeDays = useCallback((nextDays) => {
    if (nextDays === days) return;
    setDays(nextDays);
    setData(null);
    setError(null);
    setLoading(true);
  }, [days]);

  useEffect(() => {
    if (!enabled) return undefined;
    load();
    return () => {
      requestId.current += 1;
    };
  }, [enabled, load]);

  return { data, days, setDays: changeDays, loading, error, reload: load };
}
