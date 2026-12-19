import React, { useEffect, useState } from "react";
import { supabase } from "../../services/config/supabase";
import { useAuth } from "../Auth/AuthContext";
import AmbassadorView from "./AmbassadorView";
import PremiumReferralView from "./PremiumReferralView";

export default function AmbassadorProgramRouter({ program = "ambassador" }) {
  const { user, profile, loading: authLoading } = useAuth();
  const [config, setConfig] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (program !== "ambassador" || authLoading || !user?.id) return undefined;
    supabase.rpc("get_ambassador_program_config")
      .then(({ data, error: rpcError }) => {
        if (!active) return;
        if (rpcError) setError(rpcError.message);
        else if (typeof data?.ambassador_enabled === "boolean") setConfig(data);
        else setError("Ambassador availability is unavailable.");
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || "Could not load Ambassador availability.");
      });
    return () => { active = false; };
  }, [authLoading, program, user?.id]);

  if (authLoading) {
    return <div style={{ minHeight: "100vh", padding: 32, color: "#cbd5e1", background: "#080910" }}>Loading program…</div>;
  }
  if (!user?.id) {
    return <div role="alert" style={{ minHeight: "100vh", padding: 32, color: "#fca5a5", background: "#080910" }}>
      Sign in to access this program.
    </div>;
  }
  if (program === "referral") return <PremiumReferralView />;
  if (!config && !error) {
    return <div style={{ minHeight: "100vh", padding: 32, color: "#cbd5e1", background: "#080910" }}>Loading Ambassador Program…</div>;
  }
  if (error) {
    return <div role="alert" style={{ minHeight: "100vh", padding: 32, color: "#fca5a5", background: "#080910" }}>
      Could not load the Ambassador Program settings: {error}
    </div>;
  }
  if (config?.ambassador_enabled !== true) return null;
  return <AmbassadorView userId={user?.id} userProfile={profile} />;
}
