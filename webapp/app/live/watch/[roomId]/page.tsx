"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  IoArrowBack,
  IoEyeOutline,
  IoPersonOutline,
  IoSend,
  IoExpandOutline,
  IoHeart,
  IoChatbubbleOutline,
} from "react-icons/io5";
import { useAuth } from "@/lib/AuthContext";
import { LiveStreamService, ChatMessage, GIFT_TIERS } from "@/lib/LiveStreamService";

const STREAM_WS_URL = "wss://prodapi.twedot.com/stream-api/ws";

function timeAgo(ts: number): string {
  if (!ts) return "just now";
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function WatchPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();

  const [phase, setPhase] = useState<"loading" | "live" | "ended" | "error">("loading");
  const [hostId, setHostId] = useState("");
  const [hostName, setHostName] = useState("");
  const [hostPhoto, setHostPhoto] = useState("");
  const [title, setTitle] = useState("");
  const [viewerCount, setViewerCount] = useState(0);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [hasVideo, setHasVideo] = useState(false);
  const [hostPlatform, setHostPlatform] = useState("");
  const [isScreenShareActive, setIsScreenShareActive] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [commentCount, setCommentCount] = useState(0);
  const [floatingHearts, setFloatingHearts] = useState<{ id: number; x: number; y: number }[]>([]);
  const heartIdRef = useRef(0);
  const lastClickRef = useRef(0);
  // Forces a re-render every few seconds so "2s ago" style labels below keep advancing
  // even when no new message arrives to trigger one on its own.
  const [, forceTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => forceTick((t) => t + 1), 5000);
    return () => clearInterval(id);
  }, []);

  const videoRef = useRef<HTMLVideoElement>(null);
  const mainAreaRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const serviceRef = useRef<LiveStreamService | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const roomRef = useRef<any>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  useEffect(() => {
    if (isLoading || !roomId) return;

    let cancelled = false;

    const svc = new LiveStreamService(STREAM_WS_URL);
    serviceRef.current = svc;

    svc.on({
      onJoined: async (info) => {
        if (cancelled) return;
        setHostId(info.hostId);
        setHostName(info.hostName);
        setHostPhoto(info.hostPhoto);
        setHostPlatform(info.hostPlatform);
        setTitle(info.title);
        setViewerCount(info.viewers);
        setLikeCount(info.likeCount);

        try {
          const { Room, RoomEvent, Track } = await import("livekit-client");
          const room = new Room({ adaptiveStream: true, dynacast: true });
          roomRef.current = room;

          let hasScreenShare = false;

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          room.on(RoomEvent.TrackSubscribed, (track: any, pub: any) => {
            if (cancelled) return;
            if (track.kind === Track.Kind.Video) {
              setHasVideo(true);
              const isScreen = pub.source === Track.Source.ScreenShare;
              if (isScreen) {
                hasScreenShare = true;
                setIsScreenShareActive(true);
                if (videoRef.current) track.attach(videoRef.current);
              } else if (!hasScreenShare && videoRef.current) {
                track.attach(videoRef.current);
              }
            } else if (track.kind === Track.Kind.Audio && audioRef.current) {
              track.attach(audioRef.current);
            }
          });

          const recheckVideo = () => {
            if (cancelled) return;
            let anyVideo = false;
            for (const p of room.remoteParticipants.values()) {
              for (const tp of p.trackPublications.values()) {
                if (tp.isSubscribed && tp.track?.kind === Track.Kind.Video && !tp.isMuted) { anyVideo = true; break; }
              }
              if (anyVideo) break;
            }
            setHasVideo(anyVideo);
          };

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          room.on(RoomEvent.TrackUnsubscribed, (track: any, pub: any) => {
            if (cancelled) return;
            if (track.kind === Track.Kind.Video) {
              if (pub.source === Track.Source.ScreenShare) {
                hasScreenShare = false;
                setIsScreenShareActive(false);
                track.detach(videoRef.current!);
                let foundCamera = false;
                for (const p of room.remoteParticipants.values()) {
                  for (const tp of p.trackPublications.values()) {
                    if (tp.track?.kind === Track.Kind.Video && tp.source === Track.Source.Camera && !tp.isMuted && videoRef.current) {
                      (tp.track as any).attach(videoRef.current);
                      foundCamera = true;
                    }
                  }
                }
                setHasVideo(foundCamera);
              } else {
                recheckVideo();
              }
            }
          });

          room.on(RoomEvent.TrackUnpublished, () => {
            if (cancelled) return;
            recheckVideo();
          });

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          room.on(RoomEvent.TrackMuted, (pub: any) => {
            if (cancelled || pub.kind !== Track.Kind.Video) return;
            recheckVideo();
          });

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          room.on(RoomEvent.TrackUnmuted, (pub: any) => {
            if (cancelled || pub.kind !== Track.Kind.Video) return;
            setHasVideo(true);
            const isScreen = pub.source === Track.Source.ScreenShare;
            if (isScreen) {
              hasScreenShare = true;
              setIsScreenShareActive(true);
              if (videoRef.current && pub.track) (pub.track as any).attach(videoRef.current);
            } else if (!hasScreenShare && videoRef.current && pub.track) {
              (pub.track as any).attach(videoRef.current);
            }
          });

          room.on(RoomEvent.Disconnected, () => {
            if (!cancelled) setPhase("ended");
          });

          await room.connect(info.livekitUrl, info.token);
          if (cancelled) { room.disconnect(); return; }

          // Tracks the host already had published before we joined land here, not as a
          // fresh TrackSubscribed event -- that handler above only fires for tracks
          // subscribed *after* it's registered. Without this, hasVideo stayed false
          // forever whenever a viewer joined an already-live camera, showing "Camera is
          // off" over video that was actually attached and playing underneath it.
          let joinedWithVideo = false;
          for (const participant of room.remoteParticipants.values()) {
            for (const pub of participant.trackPublications.values()) {
              if (pub.isSubscribed && pub.track) {
                const isScreen = pub.source === Track.Source.ScreenShare;
                if (pub.track.kind === Track.Kind.Video) {
                  if (!pub.isMuted) joinedWithVideo = true;
                  if (isScreen) {
                    hasScreenShare = true;
                    setIsScreenShareActive(true);
                    if (videoRef.current) (pub.track as any).attach(videoRef.current);
                  } else if (!hasScreenShare && videoRef.current) {
                    (pub.track as any).attach(videoRef.current);
                  }
                } else if (pub.track.kind === Track.Kind.Audio && audioRef.current) {
                  (pub.track as any).attach(audioRef.current);
                }
              }
            }
          }
          if (joinedWithVideo) setHasVideo(true);

          if (!cancelled) setPhase("live");
        } catch {
          if (!cancelled) setPhase("error");
        }
      },
      onChat: (msg) => { setChatMessages((prev) => [...prev.slice(-200), msg]); setCommentCount(c => c + 1); },
      onLike: (count) => setLikeCount(count),
      onViewerCount: (c) => setViewerCount(c),
      onViewerJoined: (uid, name) => {
        const text = uid && uid === user?.id ? "You joined" : `${name} joined`;
        setChatMessages((prev) => [...prev.slice(-200), { userId: "", user: "", color: "#888", text, timestamp: Date.now() }]);
      },
      onStreamEnded: () => setPhase("ended"),
      onError: () => setPhase("error"),
    });

    const viewerId = user?.id ?? `anon-${Math.random().toString(36).slice(2, 10)}`;
    svc.connect(viewerId);
    svc.joinStream(roomId);

    return () => {
      cancelled = true;
      roomRef.current?.disconnect();
      svc.dispose();
    };
  }, [user?.id, roomId]);

  // Matches everyone else seeing your real name on your own messages -- mirrors what
  // the mobile viewer already does.
  const displayName = useCallback(
    (m: ChatMessage) => (m.userId && m.userId === user?.id ? "You" : m.user),
    [user?.id]
  );
  const isHostMsg = useCallback((m: ChatMessage) => !!m.userId && m.userId === hostId, [hostId]);
  const giftColor = useCallback(
    (m: ChatMessage) => GIFT_TIERS.find((t) => t.id === m.gift?.tier)?.color || "#FF4FA3",
    []
  );

  const sendChat = useCallback(() => {
    if (!isAuthenticated) { router.push("/login"); return; }
    if (!chatInput.trim() || !serviceRef.current) return;
    serviceRef.current.sendChat(chatInput.trim());
    setChatInput("");
  }, [chatInput, isAuthenticated, router]);

  const handleDoubleTap = useCallback((e: React.MouseEvent) => {
    const now = Date.now();
    if (now - lastClickRef.current < 350) {
      serviceRef.current?.sendLike();
      const id = ++heartIdRef.current;
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      setFloatingHearts(prev => [...prev.slice(-8), { id, x: e.clientX - rect.left, y: e.clientY - rect.top }]);
      setTimeout(() => setFloatingHearts(prev => prev.filter(h => h.id !== id)), 1200);
    }
    lastClickRef.current = now;
  }, []);

  const toggleFullscreen = useCallback(() => {
    // Fullscreening the <video> element directly hands rendering over to the browser's
    // own built-in video fullscreen UI, which ignores our mirror/object-fit classes and
    // only shows the video itself — no chat. Fullscreening this wrapping container
    // instead keeps it a normal element the browser just stretches to fill the screen,
    // so our own CSS (and the chat panel sitting next to the video) still renders.
    const el = mainAreaRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen().catch(() => {});
  }, []);

  if (phase === "ended") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black text-center">
        <p className="text-[18px] font-bold text-white">Stream Ended</p>
        <p className="text-[13px] text-white/50">This live stream has ended.</p>
        <button
          onClick={() => router.push("/stories")}
          className="mt-2 rounded-full bg-primary px-8 py-2.5 text-[14px] font-bold text-black hover:opacity-90"
        >
          Back to Feed
        </button>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-black text-center">
        <p className="text-[18px] font-bold text-white">Stream Unavailable</p>
        <p className="text-[13px] text-white/50">Could not connect to this stream.</p>
        <button
          onClick={() => router.push("/stories")}
          className="mt-2 rounded-full bg-primary px-8 py-2.5 text-[14px] font-bold text-black hover:opacity-90"
        >
          Back to Feed
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-black">
      {/* Top bar */}
      <div className="flex items-center gap-3 px-4 py-2.5">
        <button
          onClick={() => router.back()}
          className="flex h-9 w-9 items-center justify-center rounded-full text-white/70 hover:bg-white/10"
        >
          <IoArrowBack size={20} />
        </button>
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          {hostPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={hostPhoto} alt="" className="h-8 w-8 rounded-full object-cover" />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10">
              <IoPersonOutline size={16} className="text-white/50" />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-white">{hostName || "Live Stream"}</p>
            {title && <p className="truncate text-[11px] text-white/50">{title}</p>}
          </div>
        </div>
        <span className="flex items-center gap-1.5 rounded-full bg-red-500 px-3 py-1 text-[11px] font-bold uppercase text-white">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
          Live
        </span>
        <div className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-white/60">
          <IoEyeOutline size={13} />
          <span className="text-[11px] font-semibold">{viewerCount}</span>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1">
          <IoHeart size={12} className="text-[#FF2D55]" />
          <span className="text-[11px] font-semibold text-white/60">{likeCount}</span>
        </div>
        <div className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-white/60">
          <IoChatbubbleOutline size={12} />
          <span className="text-[11px] font-semibold">{commentCount}</span>
        </div>
      </div>

      {/* Main area */}
      <div ref={mainAreaRef} className="relative flex flex-1 overflow-hidden bg-black">
        {/* Video — full area on mobile, left side on desktop. overflow-hidden is
            load-bearing: the camera-off backdrop below is scaled up 10% (scale-110)
            to avoid blurry edges showing, which otherwise bleeds past this box's own
            edge and into the chat column next to it. */}
        <div className="relative flex-1 bg-zinc-950 select-none overflow-hidden" onClick={handleDoubleTap}>
          {phase === "live" && !hasVideo && hostPhoto && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={hostPhoto} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover" style={{ filter: "blur(20px)" }} />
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

          {/* A mobile host's camera is captured mirrored at the source (confirmed: a
              mobile host looks backwards here too, while a web host doesn't) — flip it
              back for viewers. Screen share was never mirrored, so it's excluded. */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            className={`h-full w-full object-contain ${phase === "live" && !hasVideo ? "hidden" : ""} ${hostPlatform === "mobile" && !isScreenShareActive ? "-scale-x-100" : ""}`}
          />
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <audio ref={audioRef} autoPlay />

          {phase === "loading" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-red-500" />
              <p className="text-[11px] text-white/60">Joining stream…</p>
            </div>
          )}

          {floatingHearts.map(h => (
            <span
              key={h.id}
              className="pointer-events-none absolute animate-[float-heart_1.2s_ease-out_forwards]"
              style={{ left: h.x - 15, top: h.y - 15 }}
            >
              <IoHeart size={30} className="text-[#FF2D55]" />
            </span>
          ))}

          <button
            onClick={(e) => { e.stopPropagation(); toggleFullscreen(); }}
            className="absolute bottom-3 right-3 hidden sm:flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70"
          >
            <IoExpandOutline size={18} />
          </button>

          {/* Mobile: chat overlay on video — gets a dark scrim only over the blurred
              camera-off backdrop, since that busy blurred photo (unlike plain video)
              doesn't leave enough contrast for the comment text's shadow alone. */}
          <div
            className={`absolute inset-x-0 bottom-0 flex flex-col sm:hidden pointer-events-none ${phase === "live" && !hasVideo ? "bg-gradient-to-t from-black/70 via-black/30 to-transparent" : ""}`}
            style={{ maxHeight: "55%" }}
          >
            <div className="flex-1 overflow-y-auto px-3 pb-1 pointer-events-auto">
              {chatMessages.map((m, i) => (
                <div key={i} className="py-1">
                  {m.gift ? (
                    <div className="flex items-center gap-2 rounded-lg px-2.5 py-2 shadow-md" style={{ backgroundColor: giftColor(m) }}>
                      {m.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.photo} alt="" className="h-5 w-5 flex-shrink-0 rounded-full object-cover" />
                      ) : (
                        <div className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-black/20">
                          <IoPersonOutline size={10} className="text-white/80" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[12px] font-bold text-white">{displayName(m)}</span>
                          {isHostMsg(m) && (
                            <span className="rounded bg-[#6B4EFF]/30 px-1 py-0.5 text-[9px] font-black uppercase tracking-wide text-[#c4b5fd]">HOST</span>
                          )}
                          <span className="text-[10px] text-white/75">{timeAgo(m.timestamp)}</span>
                        </div>
                        <p className="text-[12px] font-extrabold leading-[17px] text-white">sent a gift of {m.gift.amount.toLocaleString()} Credits 🎁</p>
                      </div>
                    </div>
                  ) : m.userId ? (
                    <div className="flex items-start gap-1.5">
                      {m.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.photo} alt="" className="h-5 w-5 flex-shrink-0 self-start rounded-full object-cover" />
                      ) : (
                        <div className="flex h-5 w-5 flex-shrink-0 self-start items-center justify-center rounded-full bg-white/20">
                          <IoPersonOutline size={10} className="text-white/60" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[12px] font-bold text-white text-shadow-sm">{displayName(m)}</span>
                          {isHostMsg(m) && (
                            <span className="rounded bg-[#6B4EFF]/30 px-1 py-0.5 text-[9px] font-black uppercase tracking-wide text-[#c4b5fd]">HOST</span>
                          )}
                          <span className="text-[10px] text-white/50">{timeAgo(m.timestamp)}</span>
                        </div>
                        <p className="text-[12px] leading-[17px] text-white/90 text-shadow-sm">{m.text}</p>
                      </div>
                    </div>
                  ) : (
                    <p className="pl-6.5 text-[11px] text-white/50">{m.text}</p>
                  )}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <div className="flex items-center gap-2 px-3 pb-3 pt-1 pointer-events-auto">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") sendChat(); }}
                placeholder="Add comment…"
                className="flex-1 rounded-full bg-black/40 backdrop-blur-sm px-3.5 py-2 text-[12px] text-white placeholder-white/40 outline-none border border-white/15"
              />
              <button
                onClick={sendChat}
                disabled={!chatInput.trim()}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-black disabled:opacity-30"
              >
                <IoSend size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Desktop: chat side panel */}
        <div className="hidden sm:flex w-[320px] flex-shrink-0 flex-col border-l border-white/10">
          <div className="border-b border-white/10 px-4 py-3">
            <h3 className="text-[13px] font-bold text-white/80">Chat</h3>
          </div>
          <div className="flex-1 overflow-y-auto px-4 py-2">
            {chatMessages.length === 0 && (
              <p className="py-4 text-center text-[12px] text-white/30">No messages yet</p>
            )}
            {chatMessages.map((m, i) => (
              <div key={i} className="py-1.5">
                {m.gift ? (
                  <div className="flex items-center gap-2 rounded-lg px-2.5 py-2 shadow-md" style={{ backgroundColor: giftColor(m) }}>
                    {m.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.photo} alt="" className="h-5 w-5 flex-shrink-0 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-black/20">
                        <IoPersonOutline size={10} className="text-white/80" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12px] font-bold text-white">{displayName(m)}</span>
                        {isHostMsg(m) && (
                          <span className="rounded bg-[#6B4EFF]/30 px-1 py-0.5 text-[9px] font-black uppercase tracking-wide text-[#c4b5fd]">HOST</span>
                        )}
                        <span className="text-[10px] text-white/75">{timeAgo(m.timestamp)}</span>
                      </div>
                      <p className="text-[12px] font-extrabold leading-[17px] text-white">sent a gift of {m.gift.amount.toLocaleString()} Credits 🎁</p>
                    </div>
                  </div>
                ) : m.userId ? (
                  <div className="flex items-start gap-2">
                    {m.photo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.photo} alt="" className="h-5 w-5 flex-shrink-0 self-start rounded-full object-cover" />
                    ) : (
                      <div className="flex h-5 w-5 flex-shrink-0 self-start items-center justify-center rounded-full bg-white/20">
                        <IoPersonOutline size={10} className="text-white/60" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12px] font-bold" style={{ color: m.color }}>{displayName(m)}</span>
                        {isHostMsg(m) && (
                          <span className="rounded bg-[#6B4EFF]/30 px-1 py-0.5 text-[9px] font-black uppercase tracking-wide text-[#c4b5fd]">HOST</span>
                        )}
                        <span className="text-[10px] text-white/40">{timeAgo(m.timestamp)}</span>
                      </div>
                      <p className="text-[12px] leading-[17px] text-white/80">{m.text}</p>
                    </div>
                  </div>
                ) : (
                  <p className="pl-7 text-[11px] text-white/40">{m.text}</p>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
          <div className="flex items-center gap-2 border-t border-white/10 px-4 py-3">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") sendChat(); }}
              placeholder="Say something…"
              className="flex-1 rounded-full bg-white/10 px-3.5 py-2 text-[12px] text-white placeholder-white/30 outline-none"
            />
            <button
              onClick={sendChat}
              disabled={!chatInput.trim()}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-black disabled:opacity-30"
            >
              <IoSend size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
