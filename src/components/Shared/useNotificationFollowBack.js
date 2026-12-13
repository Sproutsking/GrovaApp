import { useCallback, useRef, useState } from "react";
import followService from "../../services/social/followService";

export default function useNotificationFollowBack(actorId, currentUserId) {
  const [state, setState] = useState("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const requestInFlight = useRef(false);
  const stateRef = useRef("idle");

  const follow = useCallback(async (event) => {
    event?.stopPropagation?.();
    if (!actorId || !currentUserId || requestInFlight.current || stateRef.current === "done") return;

    requestInFlight.current = true;
    stateRef.current = "loading";
    setState("loading");
    setErrorMessage("");
    try {
      const result = await followService.followUser(currentUserId, actorId);
      if (result?.success !== true) {
        throw new Error(result?.error || "Follow failed");
      }
      stateRef.current = "done";
      setState("done");
    } catch (error) {
      stateRef.current = "error";
      setErrorMessage(/insufficient ep/i.test(error?.message || "")
        ? "Following costs 2 EP"
        : "Could not follow. Retry.");
      setState("error");
    } finally {
      requestInFlight.current = false;
    }
  }, [actorId, currentUserId]);

  return { state, follow, errorMessage };
}
