"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  roomId: string;
  hostPhoto?: string;
  muted?: boolean;
  fill?: boolean;
}

type Phase = "idle" | "loading" | "live" | "ended" | "error";

export default function LiveStreamPlayer({ roomId, hostPhoto, muted = false, fill = false }: Props) {
  const wrapRef  = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [hasVideo, setHasVideo] = useState(false);
  const [hostPlatform, setHostPlatform] = useState("");
  const [isScreenShareActive, setIsScreenShareActive] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let room: any = null;

    async function join() {
      if (cancelled) return;
      setPhase("loading");

      try {
        const { Room, RoomEvent, Track } = await import("livekit-client");

        const res = await fetch(
          `/twedot-api/stream-api/streams/${encodeURIComponent(roomId)}/viewer-token`,
          { credentials: "include" }
        );

        if (!res.ok || cancelled) {
          if (!cancelled) setPhase("error");
          return;
        }

        const { token, livekitUrl, hostPlatform: hp } = (await res.json()) as {
          token: string;
          livekitUrl: string;
          hostPlatform?: string;
        };
        if (cancelled) return;
        setHostPlatform(hp || "");

        room = new Room({ adaptiveStream: true, dynacast: true });

        // Pick the best video track: screen share > camera.
        const attachBestVideo = () => {
          if (cancelled || !room || !videoRef.current) return;
          let best: any = null;
          for (const p of room.remoteParticipants.values()) {
            for (const pub of p.trackPublications.values()) {
              if (!pub.isSubscribed || !pub.track || pub.track.kind !== Track.Kind.Video) continue;
              if (pub.source === Track.Source.ScreenShare) { best = pub.track; break; }
              if (!best) best = pub.track;
            }
            if (best?.source === Track.Source.ScreenShare) break;
          }
          if (best) {
            setIsScreenShareActive(best.source === Track.Source.ScreenShare);
            best.attach(videoRef.current);
          }
        };

        room.on(RoomEvent.TrackSubscribed, (track: any) => {
          if (cancelled) return;
          if (track.kind === Track.Kind.Audio && audioRef.current) {
            track.attach(audioRef.current);
          } else if (track.kind === Track.Kind.Video) {
            setHasVideo(true);
            attachBestVideo();
          }
        });

        const recheckVideo = () => {
          if (cancelled) return;
          let anyVideo = false;
          for (const p of room.remoteParticipants.values()) {
            for (const pub of p.trackPublications.values()) {
              if (pub.isSubscribed && pub.track?.kind === Track.Kind.Video && !pub.isMuted) { anyVideo = true; break; }
            }
            if (anyVideo) break;
          }
          setHasVideo(anyVideo);
          attachBestVideo();
        };

        room.on(RoomEvent.TrackUnsubscribed, (track: any) => {
          if (cancelled || track.kind !== Track.Kind.Video) return;
          recheckVideo();
        });

        room.on(RoomEvent.TrackUnpublished, () => {
          if (cancelled) return;
          recheckVideo();
        });

        room.on(RoomEvent.TrackMuted, (pub: any) => {
          if (cancelled || pub.kind !== Track.Kind.Video) return;
          recheckVideo();
        });

        room.on(RoomEvent.TrackUnmuted, (pub: any) => {
          if (cancelled || pub.kind !== Track.Kind.Video) return;
          setHasVideo(true);
          attachBestVideo();
        });

        room.on(RoomEvent.Disconnected, () => {
          if (!cancelled) setPhase("ended");
        });

        await room.connect(livekitUrl, token);
        if (cancelled) { room.disconnect(); return; }

        // Attach tracks already published before we connected
        attachBestVideo();
        let foundVideo = false;
        for (const p of room.remoteParticipants.values()) {
          for (const pub of p.trackPublications.values()) {
            if (pub.isSubscribed && pub.track?.kind === Track.Kind.Video) { foundVideo = true; break; }
          }
          if (foundVideo) break;
        }
        setHasVideo(foundVideo);
        for (const p of room.remoteParticipants.values()) {
          for (const pub of p.trackPublications.values()) {
            if (pub.isSubscribed && pub.track?.kind === Track.Kind.Audio && audioRef.current) {
              pub.track.attach(audioRef.current);
            }
          }
        }

        if (!cancelled) setPhase("live");
      } catch {
        if (!cancelled) setPhase("error");
      }
    }

    // Only join once the card enters the viewport
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting && !room && !cancelled) join(); },
      { rootMargin: "150px" }
    );
    observer.observe(wrap);

    return () => {
      cancelled = true;
      observer.disconnect();
      if (room) {
        try { room.disconnect(); } catch {}
      }
    };
  }, [roomId]);

  return (
    <div ref={wrapRef} className="relative overflow-hidden rounded-xl bg-black" style={fill ? { width: "100%", height: "100%" } : { aspectRatio: "16/9" }}>
      {/* Blurred host photo while loading / as background */}
      {hostPhoto && (phase === "idle" || phase === "loading") && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={hostPhoto}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30"
          style={{ filter: "blur(14px)" }}
        />
      )}

      {/* Camera-off: show blurred host photo */}
      {phase === "live" && !hasVideo && hostPhoto && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={hostPhoto}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full scale-110 object-cover"
          style={{ filter: "blur(20px)" }}
        />
      )}
      {phase === "live" && !hasVideo && (
        <div className="absolute inset-0 flex flex-col items-center justify-center z-[1]">
          <div className="h-16 w-16 rounded-full bg-white/20 flex items-center justify-center mb-2">
            {hostPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={hostPhoto} alt="" className="h-14 w-14 rounded-full object-cover" />
            ) : (
              <span className="text-2xl font-bold text-white">🎙</span>
            )}
          </div>
          <p className="text-[12px] text-white/60">Camera is off</p>
        </div>
      )}

      {/* A mobile host's camera is captured mirrored at the source, so flip it back
          here too -- same fix as the full watch page. Screen share is excluded. */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className={`absolute inset-0 h-full w-full object-contain ${phase === "live" && !hasVideo ? "hidden" : ""} ${hostPlatform === "mobile" && !isScreenShareActive ? "-scale-x-100" : ""}`}
      />
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={audioRef} autoPlay muted={muted} />

      {(phase === "idle" || phase === "loading") && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-red-500" />
          <p className="text-[11px] text-white/60">Joining stream…</p>
        </div>
      )}

      {phase === "ended" && (
        <div className="absolute inset-0 flex items-center justify-center">
          <p className="text-[12px] text-white/50">Stream ended</p>
        </div>
      )}

      {phase === "error" && (
        <div className="absolute inset-0 flex items-center justify-center">
          <p className="text-[12px] text-white/50">Stream unavailable</p>
        </div>
      )}
    </div>
  );
}
