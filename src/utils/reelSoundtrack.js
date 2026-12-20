export function attachReelSoundtrack(video, soundtrack, muted, AudioCtor = typeof Audio === "undefined" ? null : Audio, onError = () => {}) {
  if (!video || !soundtrack?.url || !AudioCtor) return () => {};

  const clamp = (value, fallback) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : fallback;
  };
  const startSec = Math.max(0, Number(soundtrack.startSec) || 0);
  const audio = new AudioCtor(soundtrack.url);
  audio.preload = "auto";
  audio.volume = clamp(soundtrack.songVol, 1);
  video.volume = clamp(soundtrack.videoVol, 1);

  const syncAudioTime = () => {
    const targetTime = startSec + Math.max(0, video.currentTime || 0);
    if (Number.isFinite(audio.duration) && targetTime >= audio.duration) {
      audio.pause();
      return false;
    }

    if (Math.abs((audio.currentTime || 0) - targetTime) > 0.6) {
      try {
        audio.currentTime = targetTime;
      } catch {
        onError("The added soundtrack could not be positioned.");
        return false;
      }
    }
    return true;
  };

  const pauseAudio = () => audio.pause();
  const playAudio = () => {
    if (muted || video.paused || !syncAudioTime()) {
      pauseAudio();
      return;
    }
    audio.play()?.catch((error) => {
      onError(error?.name === "NotAllowedError"
        ? "Tap play to enable the added soundtrack."
        : "The added soundtrack could not be played.");
    });
  };
  const handleTimeUpdate = () => {
    if (video.paused || muted) return;
    if (!audio.paused) syncAudioTime();
  };
  const handleError = () => onError("The added soundtrack file is unavailable.");

  video.addEventListener("play", playAudio);
  video.addEventListener("pause", pauseAudio);
  video.addEventListener("seeking", syncAudioTime);
  video.addEventListener("seeked", playAudio);
  video.addEventListener("timeupdate", handleTimeUpdate);
  audio.addEventListener("error", handleError);

  if (!video.paused) playAudio();

  return () => {
    video.removeEventListener("play", playAudio);
    video.removeEventListener("pause", pauseAudio);
    video.removeEventListener("seeking", syncAudioTime);
    video.removeEventListener("seeked", playAudio);
    video.removeEventListener("timeupdate", handleTimeUpdate);
    audio.removeEventListener("error", handleError);
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  };
}
