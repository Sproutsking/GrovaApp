// ============================================================================
// src/components/Shared/SoundGallery.jsx — R2-backed sound picker
// ============================================================================
//
// ============================================================================

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  useContext,
  createContext,
  memo,
  useMemo,
} from "react";
import { createPortal } from "react-dom";
import { Music2, RefreshCw } from "lucide-react";
import { supabase } from "../../services/config/supabase";

// ── R2 config ─────────────────────────────────────────────────────────────────
// REACT_APP_R2_PUBLIC_URL must be set in your .env, e.g.:
//   REACT_APP_R2_PUBLIC_URL=https://pub-xxxx.r2.dev
// Public file URLs are built from the object keys returned by the Edge Function.
const R2_BASE = (process.env.REACT_APP_R2_PUBLIC_URL || "").replace(/\/$/, "");

let _usageSchemaProbed = false;
let _hasTotalUses = false;

async function probeSchema() {
  if (_usageSchemaProbed) return { total_uses: _hasTotalUses };
  try {
    const { error } = await supabase.from("sounds").select("total_uses").limit(1);
    _hasTotalUses = !error;
  } catch {
    _hasTotalUses = false;
  }
  _usageSchemaProbed = true;
  return { total_uses: _hasTotalUses };
}

export function resetSoundSchemaProbe() {
  _usageSchemaProbed = false;
  _hasTotalUses = false;
}

// Only resolve URLs from the R2 public base; do not fall back to another store.
export function resolveCatalogAudioUrl(row, r2Base = R2_BASE) {
  const directUrl = [row?.url, row?.file_url, row?.audio_url, row?.public_url, row?.sound_url]
    .find((value) => typeof value === "string" && /^https?:\/\//i.test(value));
  if (directUrl) return directUrl;

  const storagePath = [
    row?.storage_path,
    row?.audio_url,
    row?.file_url,
    row?.public_url,
    row?.url,
    row?.sound_url,
  ].find((value) => typeof value === "string" && value.trim() && !/^https?:\/\//i.test(value.trim()))?.trim() || "";
  const assetPath = storagePath || (typeof row?.name === "string" ? row.name.trim() : "");
  const base = String(r2Base || "").replace(/\/$/, "");
  if (!base.startsWith("http") || !assetPath) return null;

  const filename = /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(assetPath) ? assetPath : `${assetPath}.mp3`;
  const encoded = filename.includes("%")
    ? filename
    : filename.split("/").map(encodeURIComponent).join("/");
  return `${base}/${encoded}`;
}

export function buildAudioUrlCandidates(song) {
  const url = song?.url;
  if (!url || !/^https?:\/\//i.test(url)) return [];

  const candidates = [url];
  try {
    const parsed = new URL(url);
    const extension = /\.(mp3|wav|ogg|m4a|aac|flac)$/i;
    const basePath = parsed.pathname.replace(extension, "");
    const hasExtension = extension.test(parsed.pathname);
    const alternatives = hasExtension
      ? ["", ".mp3", ".m4a", ".wav", ".ogg", ".aac", ".flac"]
      : [".mp3", ".m4a", ".wav", ".ogg", ".aac", ".flac", ""];

    alternatives.forEach((suffix) => {
      parsed.pathname = `${basePath}${suffix}`;
      candidates.push(parsed.toString());
    });
  } catch {
    return candidates;
  }

  return [...new Set(candidates)];
}

// ── String helpers ────────────────────────────────────────────────────────────
function cleanName(n = "") {
  return n
    .replace(/\.(mp3|wav|ogg|m4a|aac|flac)$/i, "")
    .replace(/[-_]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
// [DB-FIX-2] Always derive from name — no title/artist columns in DB
function extractTitle(n = "") {
  const parts = cleanName(n).split(" - ");
  return parts[parts.length - 1] || cleanName(n) || "Unknown Track";
}
function extractArtist(n = "") {
  const parts = cleanName(n).split(" - ");
  return parts.length >= 2 ? parts.slice(0, -1).join(" - ") : null;
}
function fmtDur(sec) {
  if (!sec || isNaN(sec) || sec <= 0) return "--:--";
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
}

// Deterministic color per song name for avatar placeholder
const SONG_COLORS = [
  ["#84cc16","#4d7c0f"],["#3b82f6","#1d4ed8"],["#a855f7","#7e22ce"],
  ["#f59e0b","#b45309"],["#ef4444","#b91c1c"],["#14b8a6","#0f766e"],
  ["#f97316","#c2410c"],["#ec4899","#be185d"],
];
function songColor(name = "") {
  const idx = name.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % SONG_COLORS.length;
  return SONG_COLORS[idx];
}

// ── Audio singleton for list preview ─────────────────────────────────────────
const _listAudio = typeof Audio !== "undefined" ? new Audio() : null;
let   _listOnEnded = null;
let   _listOnError = null;

function playListSong(urls, onEnd, onError) {
  if (!_listAudio || !urls?.length) return;
  _listAudio.pause();
  if (_listOnEnded) { _listAudio.removeEventListener("ended", _listOnEnded); }
  if (_listOnError) { _listAudio.removeEventListener("error", _listOnError); }
  _listAudio.volume = 0.85;
  let finished = false;
  let currentIndex = -1;
  const failedCandidates = new Set();
  const finish = (callback) => {
    if (finished) return;
    finished = true;
    _listAudio.removeEventListener("ended", _listOnEnded);
    _listAudio.removeEventListener("error", _listOnError);
    _listOnEnded = null;
    _listOnError = null;
    callback?.();
  };
  const playCandidate = (index) => {
    if (finished || index >= urls.length) {
      finish(onError);
      return;
    }
    currentIndex = index;
    _listAudio.src = urls[index];
    _listAudio.currentTime = 0;
    _listAudio.load();
    _listAudio.play().catch(() => {
      if (currentIndex !== index || failedCandidates.has(index)) return;
      failedCandidates.add(index);
      playCandidate(index + 1);
    });
  };
  _listOnEnded = () => finish(onEnd);
  _listOnError = () => {
    const failedIndex = currentIndex;
    if (failedIndex < 0 || failedCandidates.has(failedIndex)) return;
    failedCandidates.add(failedIndex);
    playCandidate(failedIndex + 1);
  };
  _listAudio.addEventListener("ended", _listOnEnded);
  _listAudio.addEventListener("error", _listOnError);
  playCandidate(0);
}

function stopListAudio() {
  if (!_listAudio) return;
  _listAudio.pause();
  _listAudio.src = "";
  if (_listOnEnded) { _listAudio.removeEventListener("ended", _listOnEnded); _listOnEnded = null; }
  if (_listOnError) { _listAudio.removeEventListener("error", _listOnError); _listOnError = null; }
}

// ── Duration cache ────────────────────────────────────────────────────────────
const _durCache = {};
function cacheDuration(url, id, cb) {
  if (!url) return;
  if (_durCache[id] !== undefined) { cb(_durCache[id]); return; }
  const a = new Audio();
  a.preload = "metadata";
  a.src = url;
  a.onloadedmetadata = () => { _durCache[id] = a.duration || 0; cb(_durCache[id]); a.src = ""; };
  a.onerror = () => { _durCache[id] = 0; };
}

// ── Context ───────────────────────────────────────────────────────────────────
const SoundCtx = createContext(null);

export function SoundGalleryProvider({ children }) {
  const [open, setOpen]         = useState(false);
  const [selected, setSelected] = useState(null);
  const ctxRef      = useRef(null);
  const callbackRef = useRef(null);

  const openGallery = useCallback((ctx, cb) => {
    ctxRef.current = ctx;
    callbackRef.current = cb;
    setOpen(true);
  }, []);

  const closeGallery = useCallback(() => {
    setOpen(false);
    stopListAudio();
  }, []);

  const handleSelect = useCallback((sound) => {
    setSelected(sound);
    callbackRef.current?.(sound);
    closeGallery();
  }, [closeGallery]);

  const clearSound = useCallback(() => setSelected(null), []);

  return (
    <SoundCtx.Provider value={{ open, selected, openGallery, closeGallery, handleSelect, clearSound }}>
      {children}
      {open && typeof document !== "undefined" && createPortal(
        <SoundGalleryModal
          context={ctxRef.current}
          onSelect={handleSelect}
          onClose={closeGallery}
        />,
        document.body,
      )}
    </SoundCtx.Provider>
  );
}

export function useSoundGallery() {
  return useContext(SoundCtx);
}

// ── Waveform bars (CSS-only) ──────────────────────────────────────────────────
const WaveBars = memo(({ playing, color = "#84cc16", size = "md", bars = 12 }) => {
  const heights = [4, 9, 13, 7, 11, 5, 10, 12, 6, 9, 4, 8, 11, 5, 10].slice(0, bars);
  const maxH = size === "sm" ? 14 : size === "lg" ? 28 : 20;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 2, height: maxH }}>
      {heights.map((h, i) => (
        <div
          key={i}
          style={{
            width: size === "sm" ? 2 : 3,
            height: playing ? Math.max(3, (h / 14) * maxH) : 3,
            background: color,
            borderRadius: 2,
            animation: playing
              ? `sg4bars 0.6s ${(i * 0.055).toFixed(2)}s ease-in-out infinite alternate`
              : "none",
            transition: "height 0.25s ease",
            opacity: playing ? 1 : 0.4,
          }}
        />
      ))}
    </div>
  );
});
WaveBars.displayName = "WaveBars";

// ── Song Avatar ───────────────────────────────────────────────────────────────
const SongAvatar = memo(({ name, artworkUrl, size = 40 }) => {
  const [c1, c2] = songColor(name);
  const [failedArtworkUrl, setFailedArtworkUrl] = useState(null);
  const showArtwork = artworkUrl && failedArtworkUrl !== artworkUrl;

  return (
    <div style={{
      width: size, height: size, borderRadius: size * 0.28,
      background: `linear-gradient(135deg, ${c1}, ${c2})`,
      display: "flex", alignItems: "center", justifyContent: "center",
      flexShrink: 0, overflow: "hidden",
      boxShadow: `0 2px 8px ${c1}40`,
    }}>
      {showArtwork
        ? <img
            src={artworkUrl}
            alt={`${extractTitle(name)} artwork`}
            loading="lazy"
            onError={() => setFailedArtworkUrl(artworkUrl)}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        : <Music2 size={size * 0.42} aria-hidden="true" style={{ color: "rgba(255,255,255,.85)" }} />}
    </div>
  );
});
SongAvatar.displayName = "SongAvatar";

// ── Song Row ──────────────────────────────────────────────────────────────────
const SongRow = memo(({ song, isPlaying, isSelected, onPlay, onSelect }) => {
  const [dur, setDur] = useState(_durCache[song.id] ?? null);

  useEffect(() => {
    if (dur !== null || !song.url) return;
    cacheDuration(song.url, song.id, (d) => setDur(d > 0 ? d : null));
  }, [song.url, song.id, dur]);

  const title  = extractTitle(song.name);
  const artist = extractArtist(song.name) || "Grova Library";
  const hasUrl = !!song.url;
  const previewLabel = `${isPlaying ? "Pause" : "Play"} preview of ${title}`;

  return (
    <div
      className={`sg4-row${isSelected ? " sg4-row--sel" : ""}${isPlaying ? " sg4-row--play" : ""}${!hasUrl ? " sg4-row--nourl" : ""}`}
    >
      {/* Album art */}
      <button
        type="button"
        className="sg4-row-art"
        onClick={onPlay}
        disabled={!hasUrl}
        aria-label={previewLabel}
        aria-pressed={isPlaying}
        title={previewLabel}
      >
        <SongAvatar name={song.name} artworkUrl={song.artworkUrl} size={40} />
        {isPlaying && (
          <span className="sg4-row-art-playing" aria-hidden="true">
            <WaveBars playing color="#84cc16" size="sm" bars={6} />
          </span>
        )}
      </button>

      {/* Info */}
      <div className="sg4-info">
        <div className={`sg4-title${isPlaying || isSelected ? " active" : ""}`}>{title}</div>
        <div className="sg4-artist">
          {artist}
          {!hasUrl && <span className="sg4-nourl-tag">no audio</span>}
        </div>
      </div>

      {/* Duration */}
      <span className="sg4-dur">{fmtDur(dur)}</span>

      {/* Select button */}
      <button
        className={`sg4-add${isSelected ? " sel" : ""}${!hasUrl ? " disabled" : ""}`}
        onClick={(e) => { e.stopPropagation(); if (hasUrl) onSelect(); }}
        disabled={!hasUrl}
        title={!hasUrl ? "No audio file" : isSelected ? "Selected" : "Use this sound"}
      >
        {isSelected ? (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><polyline points="20 6 9 17 4 12"/></svg>
        ) : (
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
        )}
      </button>
    </div>
  );
});
SongRow.displayName = "SongRow";

// ── Sound Detail Panel ────────────────────────────────────────────────────────
const SoundDetailPanel = memo(({ song, contextLabel, onConfirm, onCancel }) => {
  const [startSec, setStartSec] = useState(0);
  const [songVol,  setSongVol]  = useState(1.0);
  const [videoVol, setVideoVol] = useState(0.3);
  const [playing,  setPlaying]  = useState(false);
  const [playbackError, setPlaybackError] = useState("");
  const [dur,      setDur]      = useState(_durCache[song.id] || 0);
  const audioRef = useRef(null);

  useEffect(() => {
    if (!song.url) return;
    stopListAudio();
    const a = new Audio(song.url);
    a.volume = songVol;
    a.onloadedmetadata = () => setDur(a.duration || 0);
    a.onended = () => setPlaying(false);
    audioRef.current = a;
    return () => { a.pause(); a.src = ""; a.load(); audioRef.current = null; };
  }, [song.url]); // eslint-disable-line

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = Math.min(1, Math.max(0, songVol));
  }, [songVol]);

  const togglePlay = useCallback(() => {
    if (!audioRef.current) return;
    if (playing) { audioRef.current.pause(); setPlaying(false); }
    else {
      audioRef.current.currentTime = startSec;
      audioRef.current.play()
        .then(() => { setPlaying(true); setPlaybackError(""); })
        .catch(() => { setPlaying(false); setPlaybackError("Preview could not be loaded. Check the audio file URL and access settings."); });
    }
  }, [playing, startSec]);

  const handleTrim = (val) => {
    const v = parseFloat(val);
    setStartSec(v);
    if (audioRef.current) {
      audioRef.current.currentTime = v;
      if (playing) audioRef.current.play().catch(() => {});
    }
  };

  const maxTrim = Math.max(0, dur - 3);
  const title  = extractTitle(song.name);
  const artist = extractArtist(song.name) || "Grova Library";
  const [c1, c2] = songColor(song.name);

  const mixLabel =
    songVol >= 0.8 && videoVol <= 0.2 ? "Sound dominant" :
    songVol <= 0.2 && videoVol >= 0.8 ? "Video dominant" :
    Math.abs(songVol - videoVol) < 0.15 ? "Balanced mix" :
    songVol > videoVol ? "Sound-forward" : "Video-forward";

  return (
    <div className="sg4-detail">
      {/* Header */}
      <div className="sg4-detail-hd">
        <div className="sg4-detail-art" style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}>
          {playing ? <WaveBars playing color="rgba(255,255,255,0.9)" size="sm" bars={7} /> : <span style={{ fontSize: 21 }}>🎵</span>}
        </div>
        <div className="sg4-detail-info">
          <div className="sg4-detail-title">{title}</div>
          <div className="sg4-detail-artist">{artist}</div>
        </div>
        <button className="sg4-detail-playbtn" onClick={togglePlay} disabled={!song.url}>
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"/></svg>
          )}
        </button>
      </div>
      {playbackError && <div className="sg4-audio-alert" role="alert">{playbackError}</div>}

      {/* Trim */}
      {dur > 0 && (
        <div className="sg4-ctrl">
          <div className="sg4-ctrl-hd">
            <span className="sg4-ctrl-lbl">Start Point</span>
            <span className="sg4-ctrl-val">{fmtDur(startSec)} <span style={{ opacity: 0.4 }}>/ {fmtDur(dur)}</span></span>
          </div>
          <div className="sg4-slider-wrap">
            <input type="range" className="sg4-slider green" min={0} max={maxTrim} step={0.5}
              value={startSec} onChange={(e) => handleTrim(e.target.value)} />
            <div className="sg4-slider-track-fill green" style={{ width: `${(startSec / (maxTrim || 1)) * 100}%` }} />
          </div>
        </div>
      )}

      {/* Volume mix */}
      <div className="sg4-mix">
        <div className="sg4-mix-hd">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          Volume Mix
          <span className="sg4-mix-badge">{mixLabel}</span>
        </div>

        <div className="sg4-mix-row">
          <span className="sg4-mix-ico">🎵</span>
          <span className="sg4-mix-lbl">Sound</span>
          <div className="sg4-slider-wrap" style={{ flex: 1 }}>
            <input type="range" className="sg4-slider green" min={0} max={1} step={0.01}
              value={songVol} onChange={(e) => setSongVol(parseFloat(e.target.value))} />
            <div className="sg4-slider-track-fill green" style={{ width: `${songVol * 100}%` }} />
          </div>
          <span className="sg4-mix-pct green">{Math.round(songVol * 100)}%</span>
        </div>

        <div className="sg4-mix-row">
          <span className="sg4-mix-ico">📹</span>
          <span className="sg4-mix-lbl">Video</span>
          <div className="sg4-slider-wrap" style={{ flex: 1 }}>
            <input type="range" className="sg4-slider blue" min={0} max={1} step={0.01}
              value={videoVol} onChange={(e) => setVideoVol(parseFloat(e.target.value))} />
            <div className="sg4-slider-track-fill blue" style={{ width: `${videoVol * 100}%` }} />
          </div>
          <span className="sg4-mix-pct blue">{Math.round(videoVol * 100)}%</span>
        </div>
      </div>

      {/* Actions */}
      <div className="sg4-detail-actions">
        <button className="sg4-btn-cancel" onClick={() => { audioRef.current?.pause(); setPlaying(false); onCancel(); }}>
          Cancel
        </button>
        <button className="sg4-btn-confirm" onClick={() => {
          audioRef.current?.pause();
          onConfirm({ name: song.name, url: song.url, startSec, songVol, videoVol });
        }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
          Add to {contextLabel}
        </button>
      </div>
    </div>
  );
});
SoundDetailPanel.displayName = "SoundDetailPanel";

// ── trackUsage — only updates columns confirmed to exist ─────────────────────
async function trackUsage(soundName, userId) {
  if (!soundName) return;
  try {
    const schema = await probeSchema(); // already cached
    // If we have total_uses col, try to increment
    if (schema.total_uses) {
      const upsertRow = { name: soundName, total_uses: 1 };
      const { error } = await supabase.from("sounds").upsert(
        upsertRow,
        { onConflict: "name", ignoreDuplicates: false }
      );
      if (error) {
        // Fallback manual increment
        const { data: ex } = await supabase.from("sounds").select("id, total_uses").eq("name", soundName).maybeSingle();
        if (ex) {
          await supabase.from("sounds").update({ total_uses: (ex.total_uses || 0) + 1 }).eq("id", ex.id);
        } else {
          await supabase.from("sounds").insert({ name: soundName, total_uses: 1 });
        }
      }
    }
    // If we don't have total_uses, just silently skip tracking — not a hard error
  } catch (e) {
    console.warn("[SoundGallery] trackUsage:", e?.message);
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN MODAL
// ══════════════════════════════════════════════════════════════════════════════
const SoundGalleryModal = memo(({ context, onSelect, onClose }) => {
  const [songs,      setSongs]      = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState(null);
  const [libraryUnavailable, setLibraryUnavailable] = useState(false);
  const [libraryNotice, setLibraryNotice] = useState("");
  const [search,     setSearch]     = useState("");
  const [playingId,  setPlayingId]  = useState(null);
  const [playbackError, setPlaybackError] = useState("");
  const [detailSong, setDetailSong] = useState(null);
  const [isMobile,   setIsMobile]   = useState(window.innerWidth < 769);
  const [sheetY,     setSheetY]     = useState(0);
  const [dragging,   setDragging]   = useState(false);
  const touchStartY  = useRef(0);
  const sheetRef     = useRef(null);

  useEffect(() => {
    const r = () => setIsMobile(window.innerWidth < 769);
    window.addEventListener("resize", r, { passive: true });
    return () => window.removeEventListener("resize", r);
  }, []);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    const h = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);

  useEffect(() => { return () => { stopListAudio(); }; }, []);

  // ── Load only audio objects returned by the R2-backed Edge Function ────────
  const loadSongs = useCallback(async () => {
    setLoading(true);
    setError(null);
    setLibraryUnavailable(false);
    setLibraryNotice("");
    try {
      // Resolve server-side secrets through the Edge Function; never bundle them into React.
      const { data: soundLibrary, error: serverError } = await supabase.functions.invoke("sound-library", { method: "GET" });
      if (serverError) throw new Error(serverError.message || "Could not load the R2 sound library.");
      if (!Array.isArray(soundLibrary?.sounds)) {
        throw new Error("The sound-library function returned an invalid response. Deploy the current R2-backed function.");
      }

      const r2Sounds = soundLibrary.r2Configured === true
        ? soundLibrary.sounds.filter((song) => typeof song.id === "string" && song.id.startsWith("r2:"))
        : [];
      const resolved = r2Sounds.map((song) => ({
        ...song,
        url: resolveCatalogAudioUrl(song),
        artworkUrl: typeof song.artworkUrl === "string" && /^https?:\/\//i.test(song.artworkUrl)
          ? song.artworkUrl
          : null,
      }));
      setSongs(resolved);
      setLibraryUnavailable(resolved.length > 0 && resolved.every((song) => !song.url));
      if (soundLibrary.r2Error) {
        setLibraryNotice(`R2 listing failed: ${soundLibrary.r2Error}. Check the bucket name and read-only R2 token.`);
      } else if (soundLibrary.r2Configured !== true) {
        setLibraryNotice("R2 is not connected. No tracks are shown until the sound-library function has read-only access to the correct bucket.");
      } else if (soundLibrary.publicBaseConfigured === false) {
        setLibraryNotice("R2 files were found, but the public audio base URL is missing. Configure SOUND_LIBRARY_PUBLIC_URL in Supabase function secrets.");
      }
    } catch (e) {
      console.warn("[SoundGallery] load:", e?.message);
      setError(e?.message || "Could not load the R2 sound library.");
      setLibraryNotice(`R2 sound library unavailable: ${e?.message || "Could not load the configured bucket."}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadSongs(); }, [loadSongs]);

  const handleListPlay = useCallback((song) => {
    if (!song.url) return;
    if (playingId === song.id) { stopListAudio(); setPlayingId(null); return; }
    setPlaybackError("");
    setPlayingId(song.id);
    playListSong(buildAudioUrlCandidates(song), () => setPlayingId(null), () => {
      setPlayingId(null);
      setPlaybackError(`Could not play “${extractTitle(song.name)}”. Tried the configured public URL and common audio-file extensions. Confirm the R2 public URL and object key are correct and publicly readable.`);
    });
  }, [playingId]);

  const filtered = useMemo(() => {
    if (!search.trim()) return songs;
    const query = search.toLowerCase();
    return songs.filter(song => cleanName(song.name).toLowerCase().includes(query));
  }, [songs, search]);

  const unavailableCount = useMemo(() => songs.filter((song) => !song.url).length, [songs]);
  const contextLabel = { status: "Status", post: "Post", reel: "Reel" }[context] || "Content";

  // Drag-to-dismiss (mobile)
  const onDragStart = (e) => {
    if (!e.target.closest(".sg4-handle") && !e.target.closest(".sg4-mhdr")) return;
    touchStartY.current = e.touches[0].clientY;
    setDragging(true);
  };
  const onDragMove = (e) => {
    if (!dragging) return;
    const dy = e.touches[0].clientY - touchStartY.current;
    setSheetY(dy < 0 ? 0 : dy);
  };
  const onDragEnd = () => {
    setDragging(false);
    sheetY > 80 ? onClose() : setSheetY(0);
  };

  const handleConfirm = (soundData) => {
    trackUsage(soundData.name).catch(() => {});
    onSelect(soundData);
  };

  // ── Shared list body ──────────────────────────────────────────────────────
  const ListBody = ({ compact = false }) => (
    <div className="sg4-list-wrap">
      {libraryNotice && <div className="sg4-audio-alert" role="status">{libraryNotice}</div>}
      {/* Detail panel overlay */}
      {detailSong && (
        <div className="sg4-detail-overlay">
          <SoundDetailPanel
            song={detailSong}
            contextLabel={contextLabel}
            onConfirm={handleConfirm}
            onCancel={() => setDetailSong(null)}
          />
        </div>
      )}

      <div className={`sg4-list${compact ? " compact" : ""}`}>
        {playbackError && <div className="sg4-audio-alert" role="alert">{playbackError}</div>}
        {!loading && !error && unavailableCount > 0 && (
          <div className="sg4-audio-alert" role="status">
            {unavailableCount} {unavailableCount === 1 ? "track has" : "tracks have"} no playable URL. Configure SOUND_LIBRARY_PUBLIC_URL and make sure the R2 object is publicly readable.
          </div>
        )}
        {loading && <Skeleton />}
        {!loading && error && <ErrorState onRetry={loadSongs} />}
        {!loading && !error && songs.length === 0 && <EmptyState unavailable={libraryUnavailable} onRetry={loadSongs} />}
        {!loading && !error && songs.length > 0 && (
          <>
            <div className="sg4-section">
              {search.trim() ? `Search results (${filtered.length})` :
               `All Sounds (${songs.length})`}
            </div>
            {filtered.length === 0 && (
              <div className="sg4-empty-search">No matches for "{search}"</div>
            )}
            {filtered.map(s => (
              <SongRow key={s.id} song={s}
                isPlaying={playingId === s.id}
                isSelected={detailSong?.id === s.id}
                onPlay={() => handleListPlay(s)}
                onSelect={() => { stopListAudio(); setPlayingId(null); setDetailSong(p => p?.id === s.id ? null : s); }}
              />
            ))}
          </>
        )}
      </div>
    </div>
  );

  // ── Mobile ────────────────────────────────────────────────────────────────
  if (isMobile) {
    return (
      <>
        <div className="sg4-backdrop" onClick={onClose} />
        <div
          ref={sheetRef}
          className="sg4-sheet"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sg4-dialog-title"
          style={{
            transform: `translateY(${sheetY}px)`,
            transition: dragging ? "none" : "transform 0.35s cubic-bezier(0.34,1.4,0.64,1)",
          }}
          onTouchStart={onDragStart}
          onTouchMove={onDragMove}
          onTouchEnd={onDragEnd}
        >
          <div className="sg4-handle"><div className="sg4-pill" /></div>

          <div className="sg4-mhdr">
            <div className="sg4-mhdr-left">
              <div className="sg4-hdr-icon">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#84cc16" strokeWidth="2" strokeLinecap="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
              </div>
              <div>
                <div id="sg4-dialog-title" className="sg4-hdr-title">Sound Library</div>
                <div className="sg4-hdr-sub">
                {loading ? "Loading…" :
                 error || libraryUnavailable ? "Unavailable" :
                 songs.length > 0 ? `${songs.length} tracks · ${contextLabel}` :
                 "No tracks available"}
              </div>
              </div>
            </div>
            <button className="sg4-hdr-close" onClick={onClose}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>

          {/* Search */}
          <div className="sg4-search-wrap">
            <svg className="sg4-search-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input
              className="sg4-search"
              placeholder="Search songs, artists…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
            {search && <button className="sg4-search-clr" onClick={() => setSearch("")}>✕</button>}
          </div>

          <ListBody compact />
        </div>
        <style>{CSS}</style>
      </>
    );
  }

  // ── Desktop ───────────────────────────────────────────────────────────────
  return (
    <>
      <div className="sg4-backdrop" onClick={onClose} />
      <div className="sg4-popup" role="dialog" aria-modal="true" aria-labelledby="sg4-dialog-title">
        {/* Header */}
        <div className="sg4-phdr">
          <div className="sg4-phdr-left">
            <div className="sg4-hdr-icon">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#84cc16" strokeWidth="2" strokeLinecap="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
            </div>
            <div>
              <div id="sg4-dialog-title" className="sg4-hdr-title">Sound Library</div>
              <div className="sg4-hdr-sub">
                {loading ? "Loading…" :
                 libraryUnavailable ? "Unavailable" :
                 songs.length > 0 ? `${songs.length} tracks` : "No tracks available"}
              </div>
            </div>
          </div>
          <button className="sg4-hdr-close" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>

        {/* Search */}
        <div className="sg4-search-wrap">
          <svg className="sg4-search-ico" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input
            className="sg4-search"
            placeholder="Search songs, artists…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            autoFocus
          />
          {search && <button className="sg4-search-clr" onClick={() => setSearch("")}>✕</button>}
        </div>

        {/* Detail panel or list */}
        {detailSong ? (
          <div className="sg4-detail-overlay">
            <SoundDetailPanel
              song={detailSong}
              contextLabel={contextLabel}
              onConfirm={handleConfirm}
              onCancel={() => setDetailSong(null)}
            />
          </div>
        ) : (
          <div className="sg4-list-wrap">
            {libraryNotice && <div className="sg4-audio-alert" role="status">{libraryNotice}</div>}
            <div className="sg4-list">
              {loading && <Skeleton />}
              {!loading && error && <ErrorState onRetry={loadSongs} />}
              {!loading && !error && songs.length === 0 && <EmptyState unavailable={libraryUnavailable} onRetry={loadSongs} />}
              {playbackError && <div className="sg4-audio-alert" role="alert">{playbackError}</div>}
              {!loading && !error && unavailableCount > 0 && (
                <div className="sg4-audio-alert" role="status">
                  {unavailableCount} {unavailableCount === 1 ? "track has" : "tracks have"} no playable URL. Configure SOUND_LIBRARY_PUBLIC_URL and make sure the R2 object is publicly readable.
                </div>
              )}
              {!loading && !error && songs.length > 0 && (
                <>
                  <div className="sg4-section">
                    {search.trim() ? `Results (${filtered.length})` :
                     `All Sounds (${songs.length})`}
                  </div>
                  {filtered.length === 0 && <div className="sg4-empty-search">No matches for "{search}"</div>}
                  {filtered.map(s => (
                    <SongRow key={s.id} song={s}
                      isPlaying={playingId === s.id}
                      isSelected={false}
                      onPlay={() => handleListPlay(s)}
                      onSelect={() => { stopListAudio(); setPlayingId(null); setDetailSong(s); }}
                    />
                  ))}
                </>
              )}
            </div>
          </div>
        )}
      </div>
      <style>{CSS}</style>
    </>
  );
});
SoundGalleryModal.displayName = "SoundGalleryModal";

// ── Sub-states ────────────────────────────────────────────────────────────────
const Skeleton = () => (
  <div style={{ padding: "8px 0", display: "flex", flexDirection: "column", gap: 6 }}>
    {[0,1,2,3,4,5,6].map(i => (
      <div key={i} style={{
        display: "flex", alignItems: "center", gap: 12, padding: "8px 16px",
      }}>
        <div style={{ width: 40, height: 40, borderRadius: 10, background: "rgba(255,255,255,.05)", animation: `sg4pulse 1.4s ${i*0.1}s ease-in-out infinite`, flexShrink: 0 }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ height: 12, borderRadius: 6, background: "rgba(255,255,255,.05)", width: "60%", animation: `sg4pulse 1.4s ${i*0.1+0.1}s ease-in-out infinite` }} />
          <div style={{ height: 10, borderRadius: 5, background: "rgba(255,255,255,.03)", width: "40%", animation: `sg4pulse 1.4s ${i*0.1+0.2}s ease-in-out infinite` }} />
        </div>
      </div>
    ))}
  </div>
);

const ErrorState = ({ onRetry }) => (
  <div className="sg4-center">
    <Music2 size={22} aria-hidden="true" style={{ color: "#a3e635" }} />
    <p style={{ color: "rgba(255,255,255,.78)", textAlign: "center", fontSize: 15, fontWeight: 650, maxWidth: 280, lineHeight: 1.5, margin: "8px 0 0" }}>Can’t connect to the sound library right now</p>
    <p style={{ color: "rgba(255,255,255,.42)", textAlign: "center", fontSize: 13, maxWidth: 270, lineHeight: 1.6, margin: 0 }}>Please try again in a moment.</p>
    <button className="sg4-retry" onClick={onRetry}><RefreshCw size={13} /> Try again</button>
  </div>
);

const EmptyState = ({ unavailable = false, onRetry }) => (
  <div className="sg4-center">
    <Music2 size={22} aria-hidden="true" style={{ color: "rgba(163,230,53,.8)" }} />
    <p style={{ color: "rgba(255,255,255,.78)", fontSize: 15, fontWeight: 650, textAlign: "center", margin: "8px 0 0" }}>{unavailable ? "No playable tracks right now" : "No tracks available yet"}</p>
    <p style={{ color: "rgba(255,255,255,.25)", fontSize: 13, textAlign: "center", maxWidth: 280, lineHeight: 1.7, margin: 0 }}>
      {unavailable ? "The library couldn’t reach its audio files. Please try again shortly." : "New sounds will appear here when they’re added to the library."}
    </p>
    {unavailable && <button className="sg4-retry" onClick={onRetry}><RefreshCw size={13} /> Try again</button>}
  </div>
);

// ══════════════════════════════════════════════════════════════════════════════
// PUBLIC EXPORTS
// ══════════════════════════════════════════════════════════════════════════════

export const AddSoundButton = memo(({ context = "post", onSoundSelected, hasSound, soundName, compact = false }) => {
  const sg = useSoundGallery();
  const open = () => sg.openGallery(context, s => onSoundSelected?.(s));

  if (hasSound && soundName) {
    return (
      <>
        <div className="sg4-badge-wrap">
          <div className="sg4-badge">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#84cc16" strokeWidth="2" strokeLinecap="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
            <span className="sg4-badge-name">{extractTitle(soundName)}</span>
          </div>
          <button className="sg4-badge-change" onClick={open}>Change</button>
        </div>
        <style>{CSS}</style>
      </>
    );
  }
  return (
    <>
      <button className={`sg4-add-trigger${compact ? " compact" : ""}`} onClick={open}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
        {!compact && <span>Add Sound</span>}
      </button>
      <style>{CSS}</style>
    </>
  );
});
AddSoundButton.displayName = "AddSoundButton";

export const SoundBadge = memo(({ sound, onRemove, playing, onTogglePlay }) => {
  if (!sound) return null;
  return (
    <>
      <div className="sg4-sound-badge-full">
        <button className="sg4-badge-play" onClick={onTogglePlay}>{playing ? "⏸" : "▶"}</button>
        {playing && <WaveBars playing color="#84cc16" size="sm" bars={8} />}
        <span className="sg4-badge-name">{extractTitle(sound.name)}</span>
        <button className="sg4-badge-rm" onClick={onRemove}>✕</button>
      </div>
      <style>{CSS}</style>
    </>
  );
});
SoundBadge.displayName = "SoundBadge";

export function useSoundPlayer(sound, videoRef) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!sound?.url) return;
    const a = new Audio(sound.url);
    a.currentTime = sound.startSec || 0;
    a.volume = Math.min(1, Math.max(0, sound.songVol ?? sound.galleryVol ?? 1.0));
    a.loop = true;
    audioRef.current = a;
    return () => { a.pause(); a.src = ""; a.load(); audioRef.current = null; };
  }, [sound?.url, sound?.startSec, sound?.songVol, sound?.galleryVol]);

  const play = useCallback(() => {
    if (audioRef.current) audioRef.current.play().catch(() => {});
    if (videoRef?.current) {
      const vv = Math.min(1, Math.max(0, sound?.videoVol ?? sound?.originalVol ?? 0.3));
      videoRef.current.volume = vv;
      videoRef.current.play().catch(() => {});
    }
    setPlaying(true);
  }, [sound, videoRef]);

  const pause = useCallback(() => {
    audioRef.current?.pause();
    videoRef?.current?.pause();
    setPlaying(false);
  }, [videoRef]);

  return { playing, play, pause, audioRef };
}

export default SoundGalleryModal;

// ══════════════════════════════════════════════════════════════════════════════
// CSS — all sg4- prefixed
// ══════════════════════════════════════════════════════════════════════════════
const CSS = `
@keyframes sg4bars  { from{transform:scaleY(.2)} to{transform:scaleY(1)} }
@keyframes sg4up    { from{transform:translateY(100%);opacity:0} to{transform:translateY(0);opacity:1} }
@keyframes sg4popin { from{transform:translate(-50%,-50%) scale(.96);opacity:0} to{transform:translate(-50%,-50%) scale(1);opacity:1} }
@keyframes sg4pulse { 0%,100%{opacity:.5} 50%{opacity:.12} }
@keyframes sg4fdIn  { from{opacity:0} to{opacity:1} }
@keyframes sg4shimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }

/* Backdrop */
.sg4-backdrop {
  position:fixed; inset:0; z-index:100007;
  background:rgba(0,0,0,.72);
  backdrop-filter:blur(8px);
  -webkit-backdrop-filter:blur(8px);
  animation:sg4fdIn .2s ease both;
}

/* ─── MOBILE SHEET ────────────────────────────────────────────────────────── */
.sg4-sheet {
  position:fixed; bottom:0; left:0; right:0; z-index:100008;
  background:linear-gradient(180deg,#0f0f0f 0%,#080808 100%);
  border:1px solid rgba(132,204,22,.16);
  border-bottom:none;
  border-radius:24px 24px 0 0;
  max-height:94dvh;
  padding-bottom:env(safe-area-inset-bottom,0px);
  display:flex; flex-direction:column; overflow:hidden;
  animation:sg4up .32s cubic-bezier(.34,1.4,.64,1) both;
  box-shadow:0 -24px 80px rgba(0,0,0,.95), 0 -1px 0 rgba(132,204,22,.08);
}

/* ─── DESKTOP POPUP ───────────────────────────────────────────────────────── */
.sg4-popup {
  position:fixed;
  top:50%; left:50%; right:auto; bottom:auto;
  z-index:100010;
  width:min(720px,calc(100vw - 48px));
  height:min(760px,calc(100dvh - 48px));
  max-height:calc(100dvh - 48px);
  transform:translate(-50%,-50%);
  background:linear-gradient(180deg,#0f0f0f 0%,#080808 100%);
  border:1px solid rgba(132,204,22,.2);
  border-radius:24px;
  display:flex; flex-direction:column; overflow:hidden;
  box-shadow:
    0 32px 100px rgba(0,0,0,.98),
    0 0 0 1px rgba(132,204,22,.05),
    0 -1px 0 rgba(132,204,22,.12) inset;
  animation:sg4popin .28s cubic-bezier(.34,1.2,.64,1) both;
}

@media (max-width:900px) and (min-width:769px) {
  .sg4-popup { width:min(640px,calc(100vw - 32px)); height:min(700px,calc(100dvh - 32px)); max-height:calc(100dvh - 32px); }
}

.sg4-audio-alert {
  margin:8px 14px;
  padding:9px 11px;
  border:1px solid rgba(245,158,11,.22);
  border-radius:10px;
  background:rgba(245,158,11,.07);
  color:#d6b36b;
  font-size:calc((11px) + 1px);
  line-height:1.5;
}

/* Handle */
.sg4-handle {
  padding:14px 0 2px; display:flex; justify-content:center;
  cursor:grab; flex-shrink:0; user-select:none; touch-action:none;
}
.sg4-handle:active { cursor:grabbing; }
.sg4-pill {
  width:40px; height:4px; border-radius:2px;
  background:rgba(255,255,255,.12);
}

/* Header — mobile */
.sg4-mhdr {
  display:flex; align-items:center; justify-content:space-between;
  padding:10px 18px 12px;
  border-bottom:1px solid rgba(255,255,255,.04);
  flex-shrink:0;
}
/* Header — desktop */
.sg4-phdr {
  display:flex; align-items:center; justify-content:space-between;
  padding:16px 20px 14px;
  border-bottom:1px solid rgba(255,255,255,.05);
  flex-shrink:0;
}
.sg4-phdr-left { display:flex; align-items:center; gap:12px; flex:1; min-width:0; }
.sg4-mhdr-left { display:flex; align-items:center; gap:10px; min-width:0; flex:1; }
.sg4-hdr-icon {
  width:40px; height:40px; border-radius:12px;
  background:rgba(132,204,22,.1);
  border:1px solid rgba(132,204,22,.24);
  display:flex; align-items:center; justify-content:center;
  flex-shrink:0;
}
.sg4-hdr-title {
  font-size:calc((15px) + 1px); font-weight:800; color:#fff; letter-spacing:-.4px; line-height:1;
}
.sg4-hdr-sub {
  font-size:calc((11px) + 1px); color:rgba(255,255,255,.35); margin-top:3px;
}
.sg4-hdr-close {
  width:32px; height:32px; border-radius:10px;
  background:rgba(255,255,255,.04);
  border:1px solid rgba(255,255,255,.07);
  color:rgba(255,255,255,.4); cursor:pointer;
  display:flex; align-items:center; justify-content:center;
  transition:all .15s; flex-shrink:0;
}
.sg4-hdr-close:hover { background:rgba(255,255,255,.1); color:#fff; }

/* Search */
.sg4-search-wrap {
  position:relative; padding:12px 16px 8px; flex-shrink:0;
}
.sg4-search-ico {
  position:absolute; left:28px; top:50%; transform:translateY(-9%);
  pointer-events:none; color:rgba(255,255,255,.28);
}
.sg4-search {
  width:100%; padding:10px 36px 10px 38px;
  background:rgba(255,255,255,.05);
  border:1px solid rgba(255,255,255,.08);
  border-radius:14px; color:#fff; font-size:calc((13px) + 1px);
  outline:none; caret-color:#84cc16;
  box-sizing:border-box; font-family:inherit;
  transition:border-color .15s, background .15s;
}
.sg4-search:focus {
  border-color:rgba(132,204,22,.36);
  background:rgba(255,255,255,.07);
}
.sg4-search::placeholder { color:rgba(255,255,255,.2); }
.sg4-search-clr {
  position:absolute; right:26px; top:50%; transform:translateY(-10%);
  background:none; border:none; color:rgba(255,255,255,.28);
  cursor:pointer; font-size:calc((12px) + 1px); padding:4px;
  transition:color .15s;
}
.sg4-search-clr:hover { color:rgba(255,255,255,.6); }

/* Detail overlay */
.sg4-detail-overlay {
  padding:12px 16px; flex-shrink:0;
  border-bottom:1px solid rgba(255,255,255,.05);
}
.sg4-detail {
  background:rgba(255,255,255,.03);
  border:1px solid rgba(132,204,22,.18);
  border-radius:20px; padding:16px;
}
.sg4-detail-hd {
  display:flex; align-items:center; gap:12px; margin-bottom:16px;
}
.sg4-detail-art {
  width:48px; height:48px; border-radius:14px;
  display:flex; align-items:center; justify-content:center;
  flex-shrink:0; box-shadow:0 4px 16px rgba(0,0,0,.4);
}
.sg4-detail-info { flex:1; min-width:0; }
.sg4-detail-title {
  font-size:calc((14px) + 1px); font-weight:700; color:#fff;
  white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
  margin-bottom:3px;
}
.sg4-detail-artist { font-size:calc((12px) + 1px); color:rgba(255,255,255,.38); }
.sg4-detail-playbtn {
  width:40px; height:40px; border-radius:50%;
  background:rgba(132,204,22,.1);
  border:1.5px solid rgba(132,204,22,.32);
  color:#84cc16; cursor:pointer;
  display:flex; align-items:center; justify-content:center;
  transition:all .15s; flex-shrink:0;
}
.sg4-detail-playbtn:hover { background:rgba(132,204,22,.2); transform:scale(1.05); }
.sg4-detail-playbtn:disabled { opacity:.3; cursor:not-allowed; transform:none; }

/* Controls */
.sg4-ctrl { margin-bottom:14px; }
.sg4-ctrl-hd {
  display:flex; justify-content:space-between; align-items:center;
  margin-bottom:8px;
}
.sg4-ctrl-lbl {
  font-size:calc((10px) + 1px); font-weight:700; color:rgba(255,255,255,.3);
  text-transform:uppercase; letter-spacing:.7px;
}
.sg4-ctrl-val { font-size:calc((11px) + 1px); color:#84cc16; font-weight:700; }

/* Sliders */
.sg4-slider-wrap { position:relative; }
.sg4-slider {
  width:100%; height:4px; cursor:pointer;
  outline:none; -webkit-appearance:none; appearance:none;
  background:rgba(255,255,255,.08); border-radius:2px; display:block;
  position:relative; z-index:1;
}
.sg4-slider.green { accent-color:#84cc16; }
.sg4-slider.blue  { accent-color:#60a5fa; }
.sg4-slider-track-fill {
  position:absolute; top:0; left:0; height:4px; border-radius:2px;
  pointer-events:none; margin-top:0;
}
.sg4-slider-track-fill.green { background:linear-gradient(90deg,#84cc16,#a3e635); }
.sg4-slider-track-fill.blue  { background:linear-gradient(90deg,#3b82f6,#60a5fa); }

/* Mix */
.sg4-mix {
  background:rgba(255,255,255,.025);
  border:1px solid rgba(255,255,255,.06);
  border-radius:16px; padding:12px 14px; margin-bottom:14px;
}
.sg4-mix-hd {
  display:flex; align-items:center; gap:6px;
  font-size:calc((11px) + 1px); font-weight:700; color:rgba(255,255,255,.35);
  text-transform:uppercase; letter-spacing:.5px; margin-bottom:12px;
}
.sg4-mix-badge {
  margin-left:auto; font-size:calc((10px) + 1px); font-weight:600;
  color:rgba(132,204,22,.7); background:rgba(132,204,22,.08);
  border:1px solid rgba(132,204,22,.18); border-radius:20px;
  padding:2px 8px; text-transform:none; letter-spacing:0;
}
.sg4-mix-row {
  display:flex; align-items:center; gap:10px; margin-bottom:10px;
}
.sg4-mix-row:last-child { margin-bottom:0; }
.sg4-mix-ico  { font-size:calc((14px) + 1px); flex-shrink:0; }
.sg4-mix-lbl  { font-size:calc((12px) + 1px); color:rgba(255,255,255,.38); width:40px; flex-shrink:0; }
.sg4-mix-pct  { font-size:calc((11px) + 1px); font-weight:700; width:36px; text-align:right; flex-shrink:0; }
.sg4-mix-pct.green { color:#84cc16; }
.sg4-mix-pct.blue  { color:#60a5fa; }

/* Detail actions */
.sg4-detail-actions { display:flex; gap:8px; }
.sg4-btn-cancel {
  flex:1; padding:11px 0; border-radius:14px;
  background:rgba(255,255,255,.04);
  border:1px solid rgba(255,255,255,.08);
  color:rgba(255,255,255,.5); font-size:calc((13px) + 1px); font-weight:600;
  cursor:pointer; font-family:inherit; transition:all .15s;
}
.sg4-btn-cancel:hover { background:rgba(255,255,255,.08); color:rgba(255,255,255,.8); }
.sg4-btn-confirm {
  flex:2; padding:11px 0; border-radius:14px;
  background:linear-gradient(135deg,#84cc16,#65a30d);
  border:none; color:#000; font-size:calc((13px) + 1px); font-weight:800;
  cursor:pointer; font-family:inherit;
  display:flex; align-items:center; justify-content:center; gap:6px;
  transition:all .15s;
  box-shadow:0 4px 16px rgba(132,204,22,.3);
}
.sg4-btn-confirm:hover { opacity:.9; transform:translateY(-1px); box-shadow:0 6px 20px rgba(132,204,22,.4); }

/* List */
.sg4-list-wrap {
  flex:1; overflow:hidden; display:flex; flex-direction:column; min-height:0;
}
.sg4-list {
  flex:1; overflow-y:auto; padding:6px 0 max(env(safe-area-inset-bottom,0px),20px);
  -webkit-overflow-scrolling:touch;
  scrollbar-width:thin; scrollbar-color:rgba(132,204,22,.15) transparent;
}
.sg4-list::-webkit-scrollbar { width:3px; }
.sg4-list::-webkit-scrollbar-thumb { background:rgba(132,204,22,.2); border-radius:2px; }

.sg4-section {
  padding:10px 18px 5px;
  font-size:calc((10px) + 1px); font-weight:700; color:rgba(255,255,255,.28);
  text-transform:uppercase; letter-spacing:.9px;
}
.sg4-divider {
  height:1px; background:rgba(255,255,255,.05);
  margin:4px 16px 2px;
}
.sg4-empty-search {
  padding:24px 20px; color:rgba(255,255,255,.3);
  font-size:calc((13px) + 1px); text-align:center;
}

/* Song row */
.sg4-row {
  display:flex; align-items:center; gap:12px;
  padding:9px 16px;
  border-bottom:1px solid rgba(255,255,255,.025);
  transition:background .12s;
  position:relative;
}
.sg4-row::after {
  content:""; position:absolute; inset:0;
  background:linear-gradient(90deg,transparent,rgba(132,204,22,.03),transparent);
  background-size:200% 100%; opacity:0; transition:opacity .2s; pointer-events:none;
}
.sg4-row:hover::after { opacity:1; }
.sg4-row:hover       { background:rgba(255,255,255,.022); }
.sg4-row--sel        { background:rgba(132,204,22,.06) !important; }
.sg4-row--play       { background:rgba(132,204,22,.04) !important; }
.sg4-row--nourl      { opacity:.45; }

.sg4-row-art {
  width:40px; height:40px; flex-shrink:0;
  display:flex; align-items:center; justify-content:center;
  position:relative; padding:0; border:0; border-radius:12px;
  background:transparent; cursor:pointer; overflow:hidden; z-index:1;
}
.sg4-row-art:disabled { cursor:not-allowed; }
.sg4-row-art:focus-visible {
  outline:2px solid #a3e635; outline-offset:2px;
}
.sg4-row-art-playing {
  position:absolute; inset:0; border-radius:12px;
  background:rgba(0,0,0,.62); border:1px solid rgba(132,204,22,.3);
  display:flex; align-items:center; justify-content:center;
}

.sg4-info { flex:1; min-width:0; }
.sg4-title {
  font-size:calc((13px) + 1px); font-weight:700; color:#fff;
  white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
  margin-bottom:2px; transition:color .15s; line-height:1.3;
}
.sg4-title.active { color:#84cc16; }
.sg4-artist {
  font-size:calc((11px) + 1px); color:rgba(255,255,255,.3);
  white-space:nowrap; overflow:hidden; text-overflow:ellipsis;
  display:flex; align-items:center; gap:5px; line-height:1.3;
}
.sg4-nourl-tag {
  font-size:calc((9px) + 1px); color:rgba(255,255,255,.2);
  background:rgba(255,255,255,.06); border-radius:4px;
  padding:1px 5px; flex-shrink:0;
}
.sg4-dur {
  font-size:calc((11px) + 1px); color:rgba(255,255,255,.2); flex-shrink:0;
  margin-right:4px; font-variant-numeric:tabular-nums;
  font-feature-settings:"tnum";
}
.sg4-add {
  width:30px; height:30px; border-radius:50%;
  background:rgba(132,204,22,.08);
  border:1.5px solid rgba(132,204,22,.28);
  color:#84cc16; font-size:calc((14px) + 1px);
  display:flex; align-items:center; justify-content:center;
  cursor:pointer; flex-shrink:0; transition:all .15s;
}
.sg4-add.sel {
  background:#84cc16; border-color:#84cc16; color:#000;
}
.sg4-add.disabled { opacity:.25; cursor:not-allowed; }
.sg4-add:not(.disabled):hover {
  background:rgba(132,204,22,.18);
  transform:scale(1.1);
}

/* Center states */
.sg4-center {
  display:flex; flex-direction:column; align-items:center;
  justify-content:center; gap:12px; padding:36px 24px;
}
.sg4-retry {
  padding:9px 20px; border-radius:12px;
  background:rgba(132,204,22,.1);
  border:1px solid rgba(132,204,22,.28);
  color:#84cc16; font-size:calc((13px) + 1px); font-weight:600;
  cursor:pointer; font-family:inherit; transition:all .15s;
}
.sg4-retry:hover { background:rgba(132,204,22,.18); }

/* AddSoundButton */
.sg4-add-trigger {
  display:inline-flex; align-items:center; gap:7px; padding:8px 16px;
  border-radius:20px; background:rgba(132,204,22,.07);
  border:1px solid rgba(132,204,22,.22); color:#84cc16;
  font-size:calc((13px) + 1px); font-weight:700; cursor:pointer;
  transition:all .15s; font-family:inherit; flex-shrink:0;
}
.sg4-add-trigger.compact { padding:7px 11px; font-size:calc((12px) + 1px); border-radius:16px; }
.sg4-add-trigger:hover {
  background:rgba(132,204,22,.14);
  border-color:rgba(132,204,22,.42);
  transform:translateY(-1px);
  box-shadow:0 4px 14px rgba(132,204,22,.2);
}

/* Badges */
.sg4-badge-wrap { display:flex; align-items:center; gap:6px; }
.sg4-badge {
  display:flex; align-items:center; gap:6px; padding:6px 10px;
  background:rgba(132,204,22,.08);
  border:1px solid rgba(132,204,22,.24);
  border-radius:16px; max-width:180px;
}
.sg4-badge-name {
  font-size:calc((12px) + 1px); font-weight:600; color:#84cc16;
  overflow:hidden; text-overflow:ellipsis; white-space:nowrap;
}
.sg4-badge-change {
  padding:5px 10px; border-radius:10px;
  background:rgba(132,204,22,.07);
  border:1px solid rgba(132,204,22,.2);
  color:#84cc16; font-size:calc((11px) + 1px); font-weight:600;
  cursor:pointer; font-family:inherit; transition:all .15s;
}
.sg4-badge-change:hover { background:rgba(132,204,22,.14); }

.sg4-sound-badge-full {
  display:flex; align-items:center; gap:8px; padding:8px 14px;
  background:rgba(132,204,22,.08);
  border:1px solid rgba(132,204,22,.24);
  border-radius:22px; max-width:220px; flex-shrink:0;
}
.sg4-badge-play {
  width:24px; height:24px; border-radius:50%;
  background:rgba(132,204,22,.1);
  border:1px solid rgba(132,204,22,.28);
  color:#84cc16; cursor:pointer; font-size:calc((9px) + 1px);
  display:flex; align-items:center; justify-content:center; flex-shrink:0;
  transition:all .15s;
}
.sg4-badge-play:hover { background:rgba(132,204,22,.2); }
.sg4-badge-rm {
  width:18px; height:18px; border-radius:50%;
  background:rgba(255,255,255,.05); border:none;
  color:rgba(255,255,255,.35); cursor:pointer; font-size:calc((10px) + 1px);
  display:flex; align-items:center; justify-content:center; flex-shrink:0;
  transition:all .15s;
}
.sg4-badge-rm:hover { background:rgba(239,68,68,.1); color:#ef4444; }
`;