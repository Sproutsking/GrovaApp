import React, { useEffect, useState } from "react";
import { supabase } from "../../services/config/supabase";
import { useAuth } from "../Auth/AuthContext";
import AmbassadorView from "./AmbassadorView";
import PremiumReferralView from "./PremiumReferralView";

export default function AmbassadorProgramRouter() {
  const { user, profile, loading: authLoading } = useAuth();
  const [model, setModel] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (authLoading || !user?.id) return undefined;
    supabase.rpc("get_ambassador_program_config").then(({ data, error: rpcError }) => {
      if (!active) return;
      if (rpcError) setError(rpcError.message);
      else setModel(data?.active_model);
    });
    return () => { active = false; };
  }, [authLoading, user?.id]);

  if (authLoading || (!model && !error)) {
    return <div style={{ minHeight: "100vh", padding: 32, color: "#cbd5e1", background: "#080910" }}>Loading Ambassador Program…</div>;
  }
  if (error) {
    return <div role="alert" style={{ minHeight: "100vh", padding: 32, color: "#fca5a5", background: "#080910" }}>
      Could not load the Ambassador Program settings: {error}
    </div>;
  }
  return model === "premium_referral"
    ? <PremiumReferralView />
    : <AmbassadorView userId={user?.id} userProfile={profile} />;
}
