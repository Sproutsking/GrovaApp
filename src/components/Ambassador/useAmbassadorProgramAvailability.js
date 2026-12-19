import { useEffect, useState } from "react";
import { supabase } from "../../services/config/supabase";

export default function useAmbassadorProgramAvailability() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    supabase.rpc("get_ambassador_program_config")
      .then(({ data, error: rpcError }) => {
        if (!active) return;
        if (rpcError) setError(rpcError.message);
        else if (typeof data?.ambassador_enabled === "boolean") {
          setEnabled(data.ambassador_enabled);
        } else {
          setError("Ambassador availability is unavailable.");
        }
        setLoading(false);
      })
      .catch((loadError) => {
        if (!active) return;
        setError(loadError.message || "Could not load Ambassador availability.");
        setLoading(false);
      });

    return () => { active = false; };
  }, []);

  return { enabled, loading, error };
}
