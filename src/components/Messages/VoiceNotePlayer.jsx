import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import "./VoiceNotePlayer.css";

let activeAudio = null;

export const formatAudioTime = (seconds = 0) => {
  const safeSeconds = Number.isFinite(Number(seconds)) ? Math.max(0, Math.floor(Number(seconds))) : 0;
  return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, "0")}`;
};

const fallbackWaveform = Array.from({ length: 48 }, (_, index) => 28 + Math.round((Math.sin(index * 2.13) + 1) * 25));

const AudioMessagePlayer = ({ src, waveform, duration = 0 }) => {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [actualDuration, setActualDuration] = useState(0);
  const [playbackError, setPlaybackError] = useState("");
  const bars = Array.isArray(waveform) && waveform.length ? waveform : fallbackWaveform;
  const totalDuration = actualDuration || Number(duration) || 0;
  const progress = totalDuration ? Math.min(1, currentTime / totalDuration) : 0;

  useEffect(() => () => {
    const audio = audioRef.current;
    if (audio && activeAudio === audio) {
      audio.pause();
      activeAudio = null;
    }
  }, []);

  const togglePlayback = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !src) return;
    setPlaybackError("");
    if (audio.paused) {
      try {
        if (activeAudio && activeAudio !== audio) activeAudio.pause();
        activeAudio = audio;
        await audio.play();
      } catch {
        if (activeAudio === audio) activeAudio = null;
        setPlaybackError("Audio could not be played.");
      }
    } else {
      audio.pause();
    }
  }, [src]);

  const seek = useCallback((fraction) => {
    const audio = audioRef.current;
    const length = audio?.duration || Number(duration);
    if (!audio || !Number.isFinite(length) || length <= 0) return;
    audio.currentTime = Math.max(0, Math.min(1, fraction)) * length;
    setCurrentTime(audio.currentTime);
  }, [duration]);

  const handleWaveformClick = useCallback((event) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (bounds.width) seek((event.clientX - bounds.left) / bounds.width);
  }, [seek]);

  const handleWaveformKeyDown = useCallback((event) => {
    const amount = event.key === "ArrowLeft" ? -5 : event.key === "ArrowRight" ? 5 : 0;
    if (event.key === "Home") {
      event.preventDefault();
      seek(0);
    } else if (event.key === "End") {
      event.preventDefault();
      seek(1);
    } else if (amount) {
      event.preventDefault();
      const audio = audioRef.current;
      const length = audio?.duration || Number(duration);
      if (length > 0) seek(((audio?.currentTime || 0) + amount) / length);
    }
  }, [duration, seek]);

  return (
    <div
      className="audio-note-player"
      onClick={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
      onTouchMove={(event) => event.stopPropagation()}
      onTouchEnd={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        className="audio-note-play"
        onClick={togglePlayback}
        disabled={!src}
        aria-label={isPlaying ? "Pause voice note" : "Play voice note"}
      >
        {isPlaying ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
      </button>
      <div
        className="audio-note-waveform"
        role="slider"
        tabIndex={src ? 0 : -1}
        aria-label="Voice note playback position"
        aria-valuemin={0}
        aria-valuemax={Math.max(1, totalDuration)}
        aria-valuenow={currentTime}
        aria-valuetext={`${formatAudioTime(currentTime)} of ${formatAudioTime(totalDuration)}`}
        onClick={handleWaveformClick}
        onKeyDown={handleWaveformKeyDown}
      >
        {bars.map((peak, index) => (
          <i
            key={index}
            className={index / bars.length < progress ? "played" : ""}
            style={{ height: `${Math.max(12, Math.min(100, Number(peak) || 0))}%` }}
            aria-hidden="true"
          />
        ))}
      </div>
      <span className="audio-note-time">{formatAudioTime(currentTime > 0 ? currentTime : totalDuration)}</span>
      <audio
        ref={audioRef}
        data-testid="voice-note-audio"
        src={src || undefined}
        preload="none"
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onLoadedMetadata={(event) => {
          if (Number.isFinite(event.currentTarget.duration)) setActualDuration(event.currentTarget.duration);
        }}
        onPlay={() => setIsPlaying(true)}
        onPause={() => {
          setIsPlaying(false);
          if (activeAudio === audioRef.current) activeAudio = null;
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
          if (activeAudio === audioRef.current) activeAudio = null;
        }}
        onError={() => setPlaybackError("Audio could not be loaded.")}
      />
      {playbackError && <span className="audio-note-error" role="status">{playbackError}</span>}
    </div>
  );
};

export { AudioMessagePlayer };
export default AudioMessagePlayer;
