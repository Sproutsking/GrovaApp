import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Send, Square, Trash2 } from "lucide-react";
import { AudioMessagePlayer, formatAudioTime } from "./VoiceNotePlayer";

const MAX_DURATION_SECONDS = 60;
const MAX_VOICE_NOTE_BYTES = 1024 * 1024;
const TARGET_AUDIO_BITRATE = 32_000;
const WAVEFORM_BARS = 48;

const downsampleWaveform = (samples) => {
  if (!samples.length) return Array(WAVEFORM_BARS).fill(24);
  return Array.from({ length: WAVEFORM_BARS }, (_, index) => {
    const start = Math.floor(index * samples.length / WAVEFORM_BARS);
    const end = Math.max(start + 1, Math.floor((index + 1) * samples.length / WAVEFORM_BARS));
    const peak = Math.max(...samples.slice(start, end));
    return Math.max(12, Math.min(100, Math.round(peak * 100)));
  });
};

const getRecordingMimeType = () => {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/ogg;codecs=opus",
    "audio/mp4",
    "audio/webm",
  ];
  return candidates.find((mimeType) => MediaRecorder.isTypeSupported?.(mimeType)) || "";
};

const VoiceNoteControl = ({
  disabled = false,
  permissionDenied = false,
  ariaHidden = false,
  onModeChange,
  onSend,
  maxDuration = MAX_DURATION_SECONDS,
}) => {
  const [state, setState] = useState("idle");
  const [elapsed, setElapsed] = useState(0);
  const [livePeaks, setLivePeaks] = useState([]);
  const [recordedFile, setRecordedFile] = useState(null);
  const [waveform, setWaveform] = useState([]);
  const [error, setError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [sendPending, setSendPending] = useState(false);
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const sampleBufferRef = useRef(new Uint8Array(0));
  const samplesRef = useRef([]);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const startedAtRef = useRef(0);
  const cancelledRef = useRef(false);
  const disposedRef = useRef(false);
  const sendAfterStopRef = useRef(false);
  const sendPendingRef = useRef(false);

  useEffect(() => {
    onModeChange?.(state !== "idle");
  }, [onModeChange, state]);

  const releaseCapture = useCallback(() => {
    window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    audioContextRef.current?.close().catch(() => {});
    audioContextRef.current = null;
    analyserRef.current = null;
  }, []);

  useEffect(() => {
    if (!recordedFile) {
      setPreviewUrl("");
      return undefined;
    }
    const url = URL.createObjectURL(recordedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [recordedFile]);

  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      cancelledRef.current = true;
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") recorder.stop();
      releaseCapture();
    };
  }, [releaseCapture]);

  const reset = useCallback(() => {
    cancelledRef.current = true;
    sendAfterStopRef.current = false;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    releaseCapture();
    recorderRef.current = null;
    chunksRef.current = [];
    samplesRef.current = [];
    setRecordedFile(null);
    setWaveform([]);
    setLivePeaks([]);
    setElapsed(0);
    setError("");
    setState("idle");
  }, [releaseCapture]);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    setElapsed(Math.min(maxDuration, (Date.now() - startedAtRef.current) / 1000));
    recorder.stop();
  }, [maxDuration]);

  const startRecording = useCallback(async () => {
    setError("");
    const hostname = window.location.hostname;
    const isLocalHost = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
    if (window.isSecureContext === false && !isLocalHost) {
      setError("Microphone recording requires a secure connection.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Voice recording is not supported by this browser.");
      return;
    }

    setState("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: { ideal: 1 },
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (disposedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      cancelledRef.current = false;
      chunksRef.current = [];
      samplesRef.current = [];
      const mimeType = getRecordingMimeType();
      let recorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: TARGET_AUDIO_BITRATE })
          : new MediaRecorder(stream, { audioBitsPerSecond: TARGET_AUDIO_BITRATE });
      } catch {
        recorder = new MediaRecorder(stream);
      }
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data?.size) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        cancelledRef.current = true;
        sendAfterStopRef.current = false;
        releaseCapture();
        setState("idle");
        setError("Recording stopped unexpectedly. Please try again.");
      };
      recorder.onstop = () => {
        releaseCapture();
        if (cancelledRef.current) return;
        const type = recorder.mimeType || chunksRef.current[0]?.type || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (blob.size > MAX_VOICE_NOTE_BYTES) {
          sendAfterStopRef.current = false;
          setState("idle");
          setError("This voice note is too large to send. Try recording a shorter note.");
          return;
        }
        if (blob.size < 100) {
          sendAfterStopRef.current = false;
          setState("idle");
          setError("The recording was empty. Please try again.");
          return;
        }
        const extension = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        setRecordedFile(new File([blob], `voice-note-${Date.now()}.${extension}`, { type }));
        setWaveform(downsampleWaveform(samplesRef.current));
        setState("review");
      };

      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          const audioContext = new AudioContextClass();
          const analyser = audioContext.createAnalyser();
          analyser.fftSize = 256;
          audioContext.createMediaStreamSource(stream).connect(analyser);
          audioContextRef.current = audioContext;
          analyserRef.current = analyser;
          sampleBufferRef.current = new Uint8Array(analyser.fftSize);
          audioContext.resume().catch(() => {
            analyserRef.current = null;
          });
        }
      } catch {
        analyserRef.current = null;
      }

      startedAtRef.current = Date.now();
      setElapsed(0);
      setLivePeaks([]);
      sendAfterStopRef.current = false;
      setState("recording");
      recorder.start(250);
      timerRef.current = window.setInterval(() => {
        const seconds = (Date.now() - startedAtRef.current) / 1000;
        setElapsed(Math.min(maxDuration, seconds));
        const analyser = analyserRef.current;
        if (analyser) {
          analyser.getByteTimeDomainData(sampleBufferRef.current);
          let sum = 0;
          for (const value of sampleBufferRef.current) {
            const amplitude = (value - 128) / 128;
            sum += amplitude * amplitude;
          }
          samplesRef.current.push(Math.min(1, Math.sqrt(sum / sampleBufferRef.current.length) * 4));
          setLivePeaks(samplesRef.current.slice(-36));
        } else {
          const peak = 0.18;
          samplesRef.current.push(peak);
          setLivePeaks((current) => [...current.slice(-35), peak]);
        }
        if (seconds >= maxDuration) stopRecording();
      }, 120);
    } catch (captureError) {
      releaseCapture();
      setState("idle");
      setError(captureError?.name === "NotAllowedError"
        ? "Microphone access was denied. Allow microphone access and try again."
        : captureError?.name === "NotFoundError"
          ? "No microphone was found on this device."
          : "Could not start recording. Please check your microphone and try again.");
    }
  }, [maxDuration, releaseCapture, stopRecording]);

  const sendRecording = useCallback(async () => {
    if (!recordedFile || elapsed < 1 || disabled || sendPendingRef.current) return;
    setError("");
    sendPendingRef.current = true;
    setSendPending(true);
    setState("idle");
    try {
      const sent = await onSend({
        id: `voice-${Date.now()}`,
        file: recordedFile,
        duration: Math.round(elapsed * 10) / 10,
        waveform,
        voiceNote: true,
      });
      if (disposedRef.current) return;
      if (sent === false) {
        setState("review");
        setError("Voice note wasn't sent. Check your connection and try again.");
        return;
      }
      setRecordedFile(null);
      setWaveform([]);
      setElapsed(0);
      setState("idle");
    } catch (sendError) {
      if (disposedRef.current) return;
      setState("review");
      setError(sendError?.message || "Voice note could not be sent. Please try again.");
    } finally {
      sendPendingRef.current = false;
      if (!disposedRef.current) setSendPending(false);
    }
  }, [disabled, elapsed, onSend, recordedFile, waveform]);

  const finishAndSend = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive" || elapsed < 1) return;
    sendAfterStopRef.current = true;
    stopRecording();
  }, [elapsed, stopRecording]);

  useEffect(() => {
    if (state !== "review" || !sendAfterStopRef.current) return;
    sendAfterStopRef.current = false;
    sendRecording();
  }, [sendRecording, state]);

  return (
    <div className="voice-note-control" aria-hidden={ariaHidden}>
      {state === "idle" && (
        <button
          type="button"
          className="voice-note-mic"
          onClick={startRecording}
          disabled={disabled || sendPending}
          aria-label="Record voice note"
          title={permissionDenied ? "Your community role cannot send voice notes in this channel." : "Record voice note"}
        >
          <Mic size={19} />
        </button>
      )}

      {state === "requesting" && <span className="voice-note-starting" role="status">Waiting for microphone…</span>}

      {state === "recording" && (
        <div className="voice-note-capture" role="status" aria-label={`Recording voice note, ${formatAudioTime(elapsed)}`}>
          <span className="voice-note-recording-dot" />
          <span className="voice-note-clock">{formatAudioTime(elapsed)}</span>
          <div className="voice-note-live-wave" aria-hidden="true">
            {Array.from({ length: 36 }, (_, index) => {
              const peak = livePeaks[index] || 0.08;
              return <i key={index} style={{ height: `${Math.max(4, peak * 28)}px` }} />;
            })}
          </div>
          <button type="button" className="voice-note-action discard" onClick={reset} aria-label="Cancel recording"><Trash2 size={17} /></button>
          <button type="button" className="voice-note-action stop" onClick={stopRecording} aria-label="Stop recording"><Square size={15} fill="currentColor" /></button>
          <button
            type="button"
            className="voice-note-action send"
            onClick={finishAndSend}
            disabled={disabled || elapsed < 1}
            aria-label="Finish and send voice note"
            title={elapsed < 1 ? "Record at least one second to send" : "Finish and send voice note"}
          >
            <Send size={16} />
          </button>
        </div>
      )}

      {state === "review" && (
        <div className="voice-note-review">
          <AudioMessagePlayer src={previewUrl} waveform={waveform} duration={elapsed} />
          <button type="button" className="voice-note-action discard" onClick={reset} aria-label="Discard voice note"><Trash2 size={17} /></button>
          <button type="button" className="voice-note-action send" onClick={sendRecording} disabled={disabled || sendPending || elapsed < 1} aria-label="Send voice note">
            <Send size={16} />
          </button>
        </div>
      )}

      {state === "review" && elapsed < 1 && <span className="voice-note-hint">Record at least one second to send.</span>}
      {error && <span className="voice-note-error" role="alert">{error}</span>}
    </div>
  );
};

export default VoiceNoteControl;
