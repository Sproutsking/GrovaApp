import { supabase } from "../config/supabase";

export async function getRealtimeKitCallToken(callId) {
  if (typeof callId !== "string" || !callId.trim()) {
    throw new Error("A valid call ID is required to join the managed call room.");
  }

  const { data, error } = await supabase.functions.invoke("realtimekit-call-token", {
    body: { callId },
  });
  if (error) {
    throw new Error(error.message || "Could not authorize access to the call room.");
  }
  if (typeof data?.authToken !== "string" || !data.authToken) {
    throw new Error("The managed call service did not return a participant token.");
  }

  return data;
}
