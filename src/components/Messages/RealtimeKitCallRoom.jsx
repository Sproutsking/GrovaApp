import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  RealtimeKitProvider,
  useRealtimeKitClient,
  useRealtimeKitSelector,
} from "@cloudflare/realtimekit-react";
import { getRealtimeKitCallToken } from "../../services/messages/realtimeKitCallService";

function ParticipantMedia({ participant, local = false, speakerEnabled = true, user, speaking = false, onAudioBlocked }) {
  const videoRef = useRef(null);
  const screenShareRef = useRef(null);
  const audioRef = useRef(null);
  const videoOn = Boolean(participant.videoEnabled);
  const audioOn = Boolean(participant.audioEnabled);
  const screenShareOn = Boolean(participant.screenShareEnabled && participant.screenShareTracks?.video);
  const screenShareTrack = participant.screenShareTracks?.video;
  const audioTrack = participant.audioTrack;
  const name = local ? "You" : participant.name || user?.full_name || user?.name || "Participant";

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoOn) return undefined;
    participant.registerVideoElement(video, local);
    return () => participant.deregisterVideoElement(video);
  }, [local, participant, videoOn]);

  useEffect(() => {
    const video = screenShareRef.current;
    if (!video || !screenShareOn || !screenShareTrack) return undefined;
    video.srcObject = new MediaStream([screenShareTrack]);
    return () => {
      video.srcObject = null;
    };
  }, [screenShareOn, screenShareTrack]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioOn || !audioTrack) return undefined;
    audio.srcObject = new MediaStream([audioTrack]);
    audio.muted = !speakerEnabled;
    audio.play().catch((error) => {
      console.warn("[RealtimeKit] Remote audio playback needs user interaction:", error);
      onAudioBlocked?.();
    });
    return () => {
      audio.pause();
      audio.srcObject = null;
    };
  }, [audioOn, audioTrack, onAudioBlocked, speakerEnabled]);

  return (
    <div className={`rtk-tile${videoOn || screenShareOn ? " rtk-tile-video" : ""}${speaking ? " rtk-speaking" : ""}`}>
      {screenShareOn
        ? <video ref={screenShareRef} autoPlay playsInline muted aria-label={`${name} shared screen`}/>
        : videoOn
          ? <video ref={videoRef} autoPlay playsInline muted={local} aria-label={`${name} video`}/>
        : <div className="rtk-avatar" aria-hidden="true">{(name || "?").charAt(0).toUpperCase()}</div>}
      {!local && <audio ref={audioRef} className="rtk-audio-output" autoPlay playsInline/>}
      <div className="rtk-name">{name}</div>
      <div className="rtk-media-state" aria-label={speaking ? "Speaking" : audioOn ? "Microphone on" : "Microphone muted"}>
        {screenShareOn ? "Sharing screen" : speaking ? "Speaking" : audioOn ? "Mic on" : "Muted"}
      </div>
    </div>
  );
}

function ActiveRoom({ isGroup, speakerEnabled, currentUser, remoteUser }) {
  const self = useRealtimeKitSelector((meeting) => meeting.self);
  const active = useRealtimeKitSelector((meeting) => meeting.participants.active);
  const activeSpeakerId = useRealtimeKitSelector((meeting) => meeting.participants.lastActiveSpeaker);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const notifyAudioBlocked = useCallback(() => setAudioBlocked(true), []);
  const resumeAudio = useCallback(async () => {
    const outputs = [...document.querySelectorAll(".rtk-room audio.rtk-audio-output")];
    const results = await Promise.allSettled(outputs.map((audio) => audio.play()));
    if (results.some((result) => result.status === "rejected")) {
      console.warn("[RealtimeKit] One or more remote audio tracks are still blocked.");
      return;
    }
    setAudioBlocked(false);
  }, []);
  const participants = active.toArray();
  const remoteTiles = participants.map((participant) => (
    <ParticipantMedia
      key={participant.id}
      participant={participant}
      user={participant.customParticipantId === remoteUser?.id ? remoteUser : null}
      speakerEnabled={speakerEnabled}
      speaking={participant.id === activeSpeakerId}
      onAudioBlocked={notifyAudioBlocked}
    />
  ));

  return (
    <div className={`rtk-grid${isGroup ? " rtk-grid-group" : " rtk-grid-direct"}`}>
      <ParticipantMedia participant={self} local user={currentUser} speaking={self.id === activeSpeakerId}/>
      {audioBlocked && (
        <button type="button" className="rtk-audio-enable" onClick={resumeAudio}>
          Tap to enable call audio
        </button>
      )}
      {remoteTiles}
    </div>
  );
}

export default function RealtimeKitCallRoom({
  callId,
  isVideo,
  isGroup,
  speakerEnabled,
  currentUser,
  remoteUser,
  onJoined,
  onMeetingReady,
  onError,
}) {
  const [meeting, initMeeting] = useRealtimeKitClient({ resetOnLeave: true });
  const [status, setStatus] = useState("Connecting to secure call…");
  const [startupError, setStartupError] = useState("");
  const callbacks = useRef({});
  const initStarted = useRef(false);
  callbacks.current = { onJoined, onMeetingReady, onError };

  const start = useCallback(async () => {
    if (initStarted.current) return undefined;
    initStarted.current = true;
    let client;
    try {
      const { authToken } = await getRealtimeKitCallToken(callId);
      client = await initMeeting({
        authToken,
        defaults: { audio: false, video: false },
        onError: (error) => {
          console.error("[RealtimeKit] SDK error:", error);
          callbacks.current.onError?.(error);
        },
      });
      if (!client) throw new Error("The managed call client could not be initialized.");
      callbacks.current.onMeetingReady?.(client);
      await client.join();
      await client.self.enableAudio();
      if (isVideo) await client.self.enableVideo();
      setStatus("");
      callbacks.current.onJoined?.();
    } catch (error) {
      console.error("[RealtimeKit] Could not join call room:", error);
      setStartupError(error.message || "Could not connect to the call room.");
      callbacks.current.onError?.(error);
      if (client) {
        await client.leave().catch((leaveError) => {
          console.error("[RealtimeKit] Could not leave failed call setup:", leaveError);
        });
      }
    }
    return client;
  }, [callId, initMeeting, isVideo]);

  useEffect(() => {
    let client;
    let disposed = false;
    start().then((startedClient) => {
      if (disposed && startedClient) {
        startedClient.leave().catch((error) => {
          console.error("[RealtimeKit] Could not leave call room:", error);
        });
        return;
      }
      client = startedClient;
    });
    return () => {
      disposed = true;
      if (client) {
        client.leave().catch((error) => {
          console.error("[RealtimeKit] Could not leave call room:", error);
        });
      }
    };
  }, [start]);

  return (
    <div className="rtk-room" role="region" aria-label="Call participants">
      {startupError
        ? <div className="rtk-room-error" role="alert">{startupError}</div>
        : meeting
          ? (
            <RealtimeKitProvider value={meeting}>
              <ActiveRoom
                isGroup={isGroup}
                speakerEnabled={speakerEnabled}
                currentUser={currentUser}
                remoteUser={remoteUser}
              />
            </RealtimeKitProvider>
          )
          : <div className="rtk-room-status" role="status">{status}</div>}
      <style>{`
        .rtk-room{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;overflow:hidden;padding:14px;}
        .rtk-room-status,.rtk-room-error{max-width:420px;padding:18px 22px;border:1px solid rgba(163,230,53,.25);border-radius:18px;background:rgba(8,12,8,.88);color:#fff;text-align:center;line-height:1.5;}
        .rtk-room-error{border-color:rgba(248,113,113,.38);color:#fecaca;}
        .rtk-grid{width:100%;height:100%;display:grid;gap:10px;align-content:center;justify-content:center;}
        .rtk-grid-direct{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:minmax(0,1fr);max-width:1200px;}
        .rtk-grid-group{grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));grid-auto-rows:minmax(180px,1fr);overflow:auto;}
        .rtk-tile{position:relative;display:flex;align-items:center;justify-content:center;min-width:0;min-height:0;overflow:hidden;border:1px solid rgba(255,255,255,.1);border-radius:20px;background:linear-gradient(145deg,#172017,#080a08);color:#fff;transition:border-color .2s,box-shadow .2s;}
        .rtk-tile.rtk-speaking{border-color:rgba(163,230,53,.8);box-shadow:0 0 0 2px rgba(163,230,53,.2),0 0 30px rgba(132,204,22,.16);}
        .rtk-tile video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;}
        .rtk-tile audio{display:none;}
        .rtk-avatar{display:grid;place-items:center;width:clamp(72px,13vw,132px);height:clamp(72px,13vw,132px);border:2px solid rgba(163,230,53,.35);border-radius:50%;background:rgba(132,204,22,.12);color:#d9ff9d;font-size:clamp(30px,5vw,52px);font-weight:800;}
        .rtk-name{position:absolute;left:12px;bottom:12px;max-width:75%;overflow:hidden;padding:6px 9px;border-radius:9px;background:rgba(0,0,0,.62);font-size:13px;font-weight:700;text-overflow:ellipsis;white-space:nowrap;}
        .rtk-media-state{position:absolute;right:12px;bottom:12px;padding:6px 9px;border-radius:9px;background:rgba(0,0,0,.62);color:#d1d5db;font-size:11px;}
        .rtk-audio-enable{position:absolute;top:14px;left:50%;z-index:3;transform:translateX(-50%);padding:10px 14px;border:1px solid rgba(163,230,53,.42);border-radius:12px;background:rgba(10,14,10,.94);color:#d9ff9d;font-weight:700;cursor:pointer;}
        @media(max-width:600px){.rtk-grid-direct{grid-template-columns:1fr;grid-template-rows:1fr auto;}.rtk-grid-direct .rtk-tile:first-child{position:absolute;right:20px;bottom:20px;width:104px;height:144px;z-index:2;border-radius:16px;}.rtk-grid-direct .rtk-tile:first-child .rtk-avatar{width:48px;height:48px;font-size:23px;}.rtk-grid-direct .rtk-tile:first-child .rtk-name{left:6px;bottom:6px;font-size:10px;}}
      `}</style>
    </div>
  );
}
