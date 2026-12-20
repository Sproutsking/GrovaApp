import { useEffect, useState } from "react";
import { attachReelSoundtrack } from "../utils/reelSoundtrack";

export default function useReelSoundtrack(videoRef, soundtrack, muted) {
  const [soundtrackError, setSoundtrackError] = useState("");

  useEffect(() => {
    const video = videoRef.current;
    setSoundtrackError("");
    if (!video || !soundtrack?.url) return undefined;

    return attachReelSoundtrack(video, soundtrack, muted, undefined, setSoundtrackError);
  }, [
    videoRef,
    soundtrack?.url,
    soundtrack?.startSec,
    soundtrack?.songVol,
    soundtrack?.videoVol,
    muted,
  ]);

  return soundtrackError;
}
