"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useChatStore, type ChatContact } from "@/lib/chatStore";
import { chatSocket, type ChatMessage } from "@/lib/chatSocket";
import { AuthStorage } from "@/lib/authStorage";
import { apiUploadFile } from "@/lib/api";
import { IoArrowBack, IoSend, IoHappyOutline, IoImageOutline, IoCloseCircle, IoShieldCheckmarkOutline, IoCheckmarkCircle, IoAlertCircleOutline, IoVideocamOutline, IoDocumentOutline, IoMicOutline, IoStopCircleOutline, IoPlay, IoPause, IoPlayOutline, IoPauseOutline, IoVolumeMute, IoVolumeHigh, IoExpand, IoCloseOutline, IoArrowUndoOutline, IoArrowRedoOutline, IoHappySharp, IoClose, IoCopyOutline, IoTrashOutline, IoChatbubbleEllipsesOutline } from "react-icons/io5";
import RankBadge from "@/components/RankBadge";
import { apiGet, apiPost } from "@/lib/api";
import { useJobSocket } from "@/lib/jobSocket";
import dynamic from "next/dynamic";
import ProductBuyModal from "@/components/ProductBuyModal";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const emojiDataRaw = require("@emoji-mart/data");
const emojiData = emojiDataRaw?.default ?? emojiDataRaw;
const EmojiPicker = dynamic(() => import("@emoji-mart/react"), { ssr: false });

const URL_RE = /((https?:\/\/[^\s]+)|(www\.[^\s]+)|([a-zA-Z0-9][-a-zA-Z0-9]*\.[a-zA-Z]{2,}(\/[^\s]*)?))/gi;

function Linkify({ children, className }: { children: string; className?: string }) {
  const text = children;
  const parts: { type: "text" | "link"; value: string }[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  URL_RE.lastIndex = 0;
  while ((m = URL_RE.exec(text)) !== null) {
    if (m.index > last) parts.push({ type: "text", value: text.slice(last, m.index) });
    parts.push({ type: "link", value: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ type: "text", value: text.slice(last) });
  if (parts.length <= 1 && parts[0]?.type === "text") return <span className={className}>{text}</span>;
  return (
    <span className={className}>
      {parts.map((p, i) => {
        if (p.type === "link") {
          const href = p.value.startsWith("http") ? p.value : `https://${p.value}`;
          return <a key={i} href={href} target="_blank" rel="noopener noreferrer" className="underline break-all hover:opacity-80">{p.value}</a>;
        }
        return <span key={i}>{p.value}</span>;
      })}
    </span>
  );
}

function extractFirstUrl(text: string): string | null {
  URL_RE.lastIndex = 0;
  const m = URL_RE.exec(text);
  if (!m) return null;
  return m[0].startsWith("http") ? m[0] : `https://${m[0]}`;
}

function LinkPreview({ url }: { url: string }) {
  const [meta, setMeta] = useState<{ title: string | null; description: string | null; image: string | null; siteName: string | null } | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/og-meta?url=${encodeURIComponent(url)}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (!cancelled && d && (d.title || d.image)) setMeta(d); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [url]);
  if (!meta) return null;
  const domain = (() => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } })();
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="block mt-1 rounded-lg overflow-hidden border border-white/10 bg-black/20 hover:bg-black/30 transition-colors max-w-[260px]">
      {meta.image && <img src={meta.image} alt="" className="w-full h-[120px] object-cover" onError={e => (e.currentTarget.style.display = "none")} />}
      <div className="px-2.5 py-2">
        {domain && <p className="text-[10px] text-white/40 truncate">{meta.siteName || domain}</p>}
        {meta.title && <p className="text-[12px] font-semibold leading-tight line-clamp-2 mt-0.5">{meta.title}</p>}
        {meta.description && <p className="text-[10px] text-white/50 leading-tight line-clamp-2 mt-0.5">{meta.description}</p>}
      </div>
    </a>
  );
}

interface ReceiptMeta { orderId: string; productName: string; productImage?: string; amount: number; quantity?: number; variantLabel?: string; buyerName: string; sellerName: string; }
interface EscrowMeta { orderId: string; productName: string; amount: number; escrowEvent: string; reason?: string; }
interface ProductInquiryMeta { productId: string; productName: string; productPrice: number; productImage?: string; postImage?: string; sellerId?: string; }

function replyPreviewText(messageType?: string, content?: string): string {
  switch (messageType) {
    case "image": return "📷 Photo";
    case "video": return "🎥 Video";
    case "voice": return "🎤 Voice message";
    case "audio": return "🎵 Audio";
    case "album": return "🖼️ Album";
    case "file":
    case "document": return "📎 File";
    case "item_reference":
    case "product_inquiry": return "🛒 Product";
    case "payment_receipt": return "💳 Payment";
    default: break;
  }
  if (!content) return "";
  if (content.startsWith("http") && !content.includes(" ")) {
    const lc = content.toLowerCase();
    if (lc.match(/\.(jpg|jpeg|png|gif|webp|heic|svg)/)) return "📷 Photo";
    if (lc.match(/\.(mp4|mov|webm|avi)/)) return "🎥 Video";
    if (lc.match(/\.(mp3|ogg|wav|m4a|aac)/)) return "🎵 Audio";
    return "📎 Attachment";
  }
  return content;
}

function parseMeta<T>(msg: ChatMessage): T | null {
  if (!msg.metadata) return null;
  try { return JSON.parse(msg.metadata) as T; } catch { return null; }
}
function formatPrice(n: number): string { return "₦" + Number(n).toLocaleString(); }

function VideoThumb({ src, width, maxHeight, borderRadius, onPlay }: { src: string; width: number; maxHeight: number; borderRadius: string; onPlay: () => void }) {
  return (
    <div className="relative bg-black cursor-pointer" style={{ width, borderRadius, overflow: "hidden" }} onClick={onPlay}>
      <video
        src={src}
        preload="metadata"
        playsInline
        muted
        className="block object-cover pointer-events-none"
        style={{ width, maxHeight }}
      />
      <div className="absolute inset-0 flex items-center justify-center bg-black/30">
        <div className="w-12 h-12 rounded-full bg-white/90 flex items-center justify-center">
          <IoPlayOutline size={24} style={{ color: "#000", marginLeft: 2 }} />
        </div>
      </div>
    </div>
  );
}

function VideoModal({ src, onClose }: { src: string; onClose: () => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [curTime, setCurTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const [flash, setFlash] = useState<"play" | "pause" | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    videoRef.current?.play().then(() => setPlaying(true)).catch(() => {});
  }, []);

  function revealControls() {
    setShowControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowControls(false), 3000);
  }

  function triggerFlash(icon: "play" | "pause") {
    setFlash(icon);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 700);
  }

  function handleVideoClick(e: React.MouseEvent) {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) { el.play(); setPlaying(true); triggerFlash("play"); }
    else { el.pause(); setPlaying(false); triggerFlash("pause"); }
    revealControls();
  }

  function toggleMute(e: React.MouseEvent) {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
  }

  function handleSeek(e: React.MouseEvent<HTMLDivElement>) {
    e.stopPropagation();
    const el = videoRef.current;
    if (!el || !el.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    el.currentTime = ((e.clientX - rect.left) / rect.width) * el.duration;
  }

  function handleFullscreen(e: React.MouseEvent) {
    e.stopPropagation();
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen().catch(() => {});
  }

  const fmt = (s: number) => (!s || !isFinite(s)) ? "0:00" : `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, "0")}`;
  const controlsVisible = showControls || !playing;

  return (
    <div className="fixed inset-0 z-[100] bg-black flex items-center justify-center" onClick={onClose}>
      <button className="absolute top-4 right-4 text-white/80 hover:text-white z-20" onClick={onClose}>
        <IoCloseOutline size={32} />
      </button>
      <div
        ref={containerRef}
        className="relative max-w-[90vw] max-h-[90vh] cursor-pointer"
        onClick={handleVideoClick}
        onMouseMove={revealControls}
        onMouseEnter={revealControls}
        onMouseLeave={() => { if (hideTimer.current) clearTimeout(hideTimer.current); setShowControls(false); }}
      >
        <video
          ref={videoRef}
          src={src}
          playsInline
          muted={muted}
          className="block max-w-[90vw] max-h-[90vh] rounded-lg object-contain"
          onTimeUpdate={() => {
            const el = videoRef.current;
            if (!el || !el.duration) return;
            setCurTime(el.currentTime);
            setProgress((el.currentTime / el.duration) * 100);
          }}
          onLoadedMetadata={() => { if (videoRef.current) setDur(videoRef.current.duration); }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />

        {!playing && !flash && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/50">
              <IoPlay size={26} className="ml-0.5 text-white" />
            </div>
          </div>
        )}

        {flash && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/40 backdrop-blur-sm">
              {flash === "play" ? <IoPlay size={28} className="ml-1 text-white" /> : <IoPause size={28} className="text-white" />}
            </div>
          </div>
        )}

        <div
          className={`absolute bottom-0 left-0 right-0 transition-opacity duration-300 ${controlsVisible ? "opacity-100" : "opacity-0"}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-gradient-to-t from-black/80 via-black/50 to-transparent px-3 pt-10 pb-2.5 rounded-b-lg">
            <div
              className="mb-2.5 h-[3px] cursor-pointer rounded-full bg-white/30 hover:h-1.5 transition-all duration-150"
              onClick={handleSeek}
            >
              <div className="h-full rounded-full bg-white transition-[width]" style={{ width: `${progress}%` }} />
            </div>
            <div className="flex items-center gap-2.5">
              <button onClick={handleVideoClick} className="text-white hover:opacity-70 transition-opacity">
                {playing ? <IoPause size={16} /> : <IoPlay size={16} className="ml-0.5" />}
              </button>
              <span className="select-none text-[11px] font-medium tabular-nums text-white/80">
                {fmt(curTime)} / {fmt(dur)}
              </span>
              <div className="flex-1" />
              <button onClick={toggleMute} className="text-white hover:opacity-70 transition-opacity">
                {muted ? <IoVolumeMute size={16} /> : <IoVolumeHigh size={16} />}
              </button>
              <button onClick={handleFullscreen} className="text-white hover:opacity-70 transition-opacity">
                <IoExpand size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const WAVEFORM_BARS = 25;
const BAR_HEIGHTS = Array.from({ length: WAVEFORM_BARS }, () => 4 + Math.random() * 16);

function VoiceWaveformPlayer({ src, duration, isMine, color }: { src: string; duration: number; isMine: boolean; color: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(duration);
  const waveRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onTime = () => {
      const dur = el.duration || totalDuration;
      setCurrentTime(el.currentTime);
      setProgress(dur > 0 ? el.currentTime / dur : 0);
    };
    const onLoaded = () => { if (el.duration && isFinite(el.duration)) setTotalDuration(el.duration); };
    const onEnded = () => { setPlaying(false); setProgress(0); setCurrentTime(0); };
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onLoaded);
    el.addEventListener("ended", onEnded);
    return () => { el.removeEventListener("timeupdate", onTime); el.removeEventListener("loadedmetadata", onLoaded); el.removeEventListener("ended", onEnded); };
  }, [totalDuration]);

  const toggle = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) { el.pause(); setPlaying(false); }
    else { el.play().then(() => setPlaying(true)).catch(() => {}); }
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = audioRef.current;
    const bar = waveRef.current;
    if (!el || !bar) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const dur = el.duration || totalDuration;
    if (dur > 0) { el.currentTime = ratio * dur; setProgress(ratio); }
  };

  const fmt = (s: number) => {
    if (!s || isNaN(s)) return "0:00";
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const activeColor = isMine ? "#fff" : "#6B4EFF";
  const inactiveColor = isMine ? "rgba(255,255,255,0.35)" : "rgba(107,78,255,0.25)";

  return (
    <div className="flex items-center gap-2 min-w-[200px] w-[250px] py-1 px-1">
      <audio ref={audioRef} src={src} preload="metadata" />
      <button onClick={toggle} className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: isMine ? "#fff" : "#6B4EFF" }}>
        {playing ? <IoPauseOutline size={14} style={{ color: isMine ? "#6B4EFF" : "#fff" }} /> : <IoPlayOutline size={14} style={{ color: isMine ? "#6B4EFF" : "#fff" }} />}
      </button>
      <div ref={waveRef} className="flex-1 h-9 flex flex-col justify-center cursor-pointer relative" onClick={seek}>
        <div className="flex items-center justify-between gap-[2px]">
          {BAR_HEIGHTS.map((h, i) => {
            const isActive = (i / WAVEFORM_BARS) <= progress;
            return <div key={i} className="rounded-sm" style={{ width: 2, height: h, backgroundColor: isActive ? activeColor : inactiveColor, transition: "background-color 0.15s" }} />;
          })}
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full" style={{ backgroundColor: inactiveColor }}>
          <div className="h-full rounded-full" style={{ width: `${progress * 100}%`, backgroundColor: activeColor, transition: "width 0.1s linear" }} />
        </div>
      </div>
      <span className="text-[11px] min-w-[32px] text-right shrink-0" style={{ color: isMine ? "rgba(255,255,255,0.7)" : "#999", fontVariantNumeric: "tabular-nums" }}>
        {fmt(playing ? currentTime : totalDuration)}
      </span>
    </div>
  );
}

const HEADER_COLORS = [
  "#6B4EFF", "#E04E6A", "#2EA87E", "#E08C3A", "#3A8FE0",
  "#9B59B6", "#E06B4E", "#1ABC9C", "#F39C12", "#8E44AD",
];

function userColor(userId: string) {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = ((hash << 5) - hash + userId.charCodeAt(i)) | 0;
  return HEADER_COLORS[Math.abs(hash) % HEADER_COLORS.length];
}

function toDate(ts: string | number): Date {
  return new Date(typeof ts === "number" ? ts : ts);
}

function dateLabel(d: Date): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = today.getTime() - msgDay.getTime();
  if (diff === 0) return "Today";
  if (diff === 86400_000) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined });
}

function timeLabel(d: Date): string {
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function lastMsgPreview(msg: ChatMessage | null): string {
  if (!msg) return "No messages yet";
  if (msg.messageType === "image" || msg.messageType === "album") return "📷 Photo";
  if (msg.messageType === "video") return "🎥 Video";
  if (msg.messageType === "voice") return "🎤 Voice";
  if (msg.messageType === "file" || msg.messageType === "document") return "📎 File";
  return msg.content.length > 40 ? msg.content.slice(0, 40) + "…" : msg.content;
}

function lastMsgTime(msg: ChatMessage | null): string {
  if (!msg) return "";
  const d = toDate(msg.timestamp);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = today.getTime() - msgDay.getTime();
  if (diff === 0) return timeLabel(d);
  if (diff === 86400_000) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

interface MessageGroup {
  date: string;
  clusters: { senderId: string; time: string; messages: ChatMessage[] }[];
}

function groupMessages(messages: ChatMessage[]): MessageGroup[] {
  const groups: MessageGroup[] = [];
  let currentDate = "";
  let currentCluster: { senderId: string; time: string; messages: ChatMessage[] } | null = null;

  for (const msg of messages) {
    const d = toDate(msg.timestamp);
    const dl = dateLabel(d);
    const tl = timeLabel(d);

    if (dl !== currentDate) {
      currentDate = dl;
      currentCluster = { senderId: msg.senderId, time: tl, messages: [msg] };
      groups.push({ date: dl, clusters: [currentCluster] });
      continue;
    }

    const lastGroup = groups[groups.length - 1];
    if (currentCluster && currentCluster.senderId === msg.senderId && currentCluster.time === tl) {
      currentCluster.messages.push(msg);
    } else {
      currentCluster = { senderId: msg.senderId, time: tl, messages: [msg] };
      lastGroup.clusters.push(currentCluster);
    }
  }
  return groups;
}

export default function MessagesPage() {
  return <Suspense><MessagesPageInner /></Suspense>;
}

function MessagesPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const chatParam = searchParams.get("chat");
  const [activeChat, setActiveChatRaw] = useState<string | null>(chatParam);
  const threads = useChatStore((s) => s.threads);

  const setActiveChat = useCallback((userId: string | null) => {
    setActiveChatRaw(userId);
    if (userId) {
      window.history.replaceState(null, "", `/messages?chat=${userId}`);
    } else {
      window.history.replaceState(null, "", "/messages");
    }
  }, []);

  const chatList = Array.from(threads.values())
    .sort((a, b) => {
      const aTime = a.lastMessage?.timestamp ?? 0;
      const bTime = b.lastMessage?.timestamp ?? 0;
      return (typeof bTime === "number" ? bTime : new Date(bTime).getTime()) - (typeof aTime === "number" ? aTime : new Date(aTime).getTime());
    });

  if (activeChat) {
    return <MobileChatView userId={activeChat} onBack={() => setActiveChat(null)} />;
  }

  return (
    <div className="flex flex-col min-h-[calc(100vh-3rem)]">
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
        <button onClick={() => router.back()} className="text-text">
          <IoArrowBack size={20} />
        </button>
        <h1 className="text-[15px] font-bold text-text">Messages</h1>
      </div>

      {/* Channels */}
      <button onClick={() => router.push("/channels")} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-feed-bg transition-colors">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#6B4EFF]/15">
          <IoChatbubbleEllipsesOutline size={20} className="text-[#6B4EFF]" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-bold text-text">Channels</p>
          <p className="text-[12px] text-light-text">Group conversations</p>
        </div>
        <IoArrowBack size={16} className="text-light-text rotate-180" />
      </button>
      <div className="mx-4 border-b border-border/50" />

      <div className="flex-1">
        {chatList.length === 0 ? (
          <div className="flex items-center justify-center h-64 text-light-text text-[13px]">
            No conversations yet
          </div>
        ) : (
          chatList.map((thread) => {
            const { contact, lastMessage, unreadCount, isOnline, requestStatus } = thread;
            const borderColor = userColor(contact.userId);
            const isPending = requestStatus === "pending";
            return (
              <button
                key={contact.userId}
                onClick={() => setActiveChat(contact.userId)}
                className="flex w-full items-center gap-3 px-4 py-3 border-b border-border/50 hover:bg-feed-bg transition-colors text-left"
              >
                <div className="relative flex-shrink-0">
                  {contact.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={contact.photo} alt="" className="w-11 h-11 rounded-full object-cover" style={{ border: `2.5px solid ${borderColor}` }} />
                  ) : (
                    <div className="w-11 h-11 rounded-full flex items-center justify-center text-white text-sm font-bold" style={{ background: borderColor }}>
                      {contact.name?.[0]?.toUpperCase() ?? "?"}
                    </div>
                  )}
                  {isOnline && (
                    <div className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-green-500 border-2 border-background" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className={`text-[13px] truncate ${unreadCount > 0 || isPending ? "font-bold text-text" : "font-medium text-text"}`}>{contact.name}</p>
                    <span className="text-[10px] text-light-text flex-shrink-0 ml-2">{lastMsgTime(lastMessage)}</span>
                  </div>
                  <p className={`text-[12px] truncate ${isPending ? "font-semibold text-text" : unreadCount > 0 ? "font-semibold text-text" : "text-light-text"}`}>
                    {isPending ? "New message request" : lastMsgPreview(lastMessage)}
                  </p>
                </div>
                {isPending ? (
                  <span className="flex-shrink-0 rounded-full bg-red-500/20 border border-red-500 px-2 py-0.5 text-[10px] font-bold text-red-500">
                    Request
                  </span>
                ) : unreadCount > 0 ? (
                  <span className="flex-shrink-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-black px-1">
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                ) : null}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

function MobileChatView({ userId, onBack }: { userId: string; onBack: () => void }) {
  const router = useRouter();
  const thread = useChatStore((s) => s.threads.get(userId));
  const markRead = useChatStore((s) => s.markRead);
  const removeMessage = useChatStore((s) => s.removeMessage);
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const docRef = useRef<HTMLInputElement>(null);
  const myUserId = AuthStorage.getProfile()?.id;
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const color = userColor(userId);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [mediaPreviews, setMediaPreviews] = useState<{ file: File; url: string; kind: "image" | "video" | "file" }[]>([]);
  const [uploading, setUploading] = useState(false);
  const emojiRef = useRef<HTMLDivElement>(null);
  const [replyTo, setReplyTo] = useState<import("@/lib/chatSocket").ChatMessage | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [reactingMsgId, setReactingMsgId] = useState<string | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; msg: ChatMessage } | null>(null);
  const ctxRef = useRef<HTMLDivElement>(null);
  const [viewingImages, setViewingImages] = useState<{ urls: string[]; index: number } | null>(null);
  const [viewingVideo, setViewingVideo] = useState<string | null>(null);
  const reactPickerRef = useRef<HTMLDivElement>(null);
  const QUICK_REACTIONS = ["👍","❤️","😂","😮","😢","🙏"];
  const { socket: ioSocket } = useJobSocket();
  const [reactions, setReactions] = useState<Record<string, Record<string, string[]>>>({});
  const [buyModal, setBuyModal] = useState<{ productId: string; sellerId: string } | null>(null);
  const [forwardMsg, setForwardMsg] = useState<import("@/lib/chatSocket").ChatMessage | null>(null);
  const doForward = useCallback((targetUserId: string) => {
    if (!forwardMsg || !myUserId) return;
    chatSocket.send(targetUserId, forwardMsg.content, forwardMsg.messageType);
    try {
      apiPost("/messages/forward", {
        originalMessageId: forwardMsg.id,
        chainRootId: forwardMsg.id,
        recipientId: targetUserId,
        hopMessageId: `${Date.now()}-fwd`,
      }).catch(() => {});
    } catch {}
    setForwardMsg(null);
  }, [forwardMsg, myUserId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [thread?.messages.length]);

  useEffect(() => {
    if (!ioSocket) return;
    const handler = (data: { messageId: string; emoji: string; senderId: string }) => {
      if (data.senderId === myUserId) return;
      setReactions(prev => {
        const msgR = { ...(prev[data.messageId] ?? {}) };
        for (const e of Object.keys(msgR)) {
          msgR[e] = (msgR[e] ?? []).filter(u => u !== data.senderId);
          if (msgR[e].length === 0) delete msgR[e];
        }
        msgR[data.emoji] = [...(msgR[data.emoji] ?? []), data.senderId];
        return { ...prev, [data.messageId]: msgR };
      });
    };
    ioSocket.on("message_reaction", handler);
    return () => { ioSocket.off("message_reaction", handler); };
  }, [ioSocket, myUserId]);

  useEffect(() => {
    if (!thread || !myUserId) return;
    if (thread.unreadCount > 0) markRead(userId);
    const lastMsg = thread.messages[thread.messages.length - 1];
    if (lastMsg && lastMsg.senderId !== myUserId) {
      chatSocket.markRead(lastMsg.id, lastMsg.senderId);
    }
  }, [userId, thread?.messages.length, thread?.unreadCount, markRead, myUserId]);

  useEffect(() => {
    if (thread?.contact) {
      chatSocket.subscribePresence([userId]);
      chatSocket.requestHistory(userId);
    }
    const unsub = chatSocket.on("connectionChange", (connected) => {
      if (connected) chatSocket.requestHistory(userId);
    });
    return unsub;
  }, [userId, thread?.contact]);

  useEffect(() => {
    apiGet<{ id: string; name: string; profile_photo_url: string | null; occupation?: string; activity_score?: number }>(`/users/by-short/${userId}`)
      .then((p) => {
        if (p?.name) {
          useChatStore.getState().setContact({
            userId,
            name: p.name,
            photo: p.profile_photo_url ?? null,
            occupation: p.occupation ?? null,
            activityScore: p.activity_score ?? 0,
          });
        }
      })
      .catch(() => {});
  }, [userId]);

  const [wsConnected, setWsConnected] = useState(chatSocket.connected);
  useEffect(() => {
    const unsub = chatSocket.on("connectionChange", setWsConnected);
    return unsub;
  }, []);

  useEffect(() => {
    if (!showEmoji) return;
    function handleClick(e: MouseEvent) {
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node)) setShowEmoji(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showEmoji]);

  useEffect(() => {
    if (!reactingMsgId && !ctxMenu) return;
    function handleClick(e: MouseEvent | TouchEvent) {
      if (ctxRef.current && ctxRef.current.contains(e.target as Node)) return;
      if (reactPickerRef.current && reactPickerRef.current.contains(e.target as Node)) return;
      setReactingMsgId(null);
      setCtxMenu(null);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("touchstart", handleClick, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("touchstart", handleClick);
    };
  }, [reactingMsgId, ctxMenu]);

  const handleSend = useCallback(() => {
    const trimmed = text.trim();
    if (!trimmed || !myUserId) return;
    const replyToId = replyTo?.id;
    const replySnapshot = replyTo ? JSON.stringify({ content: replyTo.content, messageType: replyTo.messageType, senderId: replyTo.senderId, senderName: replyTo.senderId === myUserId ? undefined : (replyTo.senderName ?? contact?.name) }) : undefined;
    const clientMessageId = chatSocket.send(userId, trimmed, "text", { replyToId, replySnapshot });
    useChatStore.getState().addMessage(userId, {
      id: clientMessageId,
      clientMessageId,
      senderId: myUserId,
      recipientId: userId,
      content: trimmed,
      messageType: "text",
      timestamp: Date.now(),
      status: "sending",
      replyToId,
      replySnapshot,
    }, true);
    setText("");
    setShowEmoji(false);
    setReplyTo(null);
    chatSocket.sendTyping(userId, false);
    inputRef.current?.focus();
  }, [text, myUserId, userId, replyTo]);

  const handleReact = useCallback((msgId: string, emoji: string) => {
    setReactingMsgId(null);
    if (!myUserId) return;
    setReactions(prev => {
      const msgR = { ...(prev[msgId] ?? {}) };
      const current = Object.keys(msgR).find(e => (msgR[e] ?? []).includes(myUserId));
      for (const e of Object.keys(msgR)) {
        msgR[e] = (msgR[e] ?? []).filter(u => u !== myUserId);
        if (msgR[e].length === 0) delete msgR[e];
      }
      if (current !== emoji) {
        msgR[emoji] = [...(msgR[emoji] ?? []), myUserId];
      }
      return { ...prev, [msgId]: msgR };
    });
    ioSocket?.emit("react_to_message", { messageId: msgId, emoji, recipientId: userId });
  }, [userId, myUserId, ioSocket]);

  const handleSendMedia = useCallback(async () => {
    if (!mediaPreviews.length || !myUserId || uploading) return;
    setUploading(true);
    try {
      for (let i = 0; i < mediaPreviews.length; i++) {
        const preview = mediaPreviews[i];
        const form = new FormData();
        form.append("file", preview.file);
        form.append("type", "chat");
        const result = await apiUploadFile<{ url: string }>("/upload/direct", form);
        const url = result.url;
        const msgType = preview.kind === "video" ? "video" : preview.kind === "file" ? "file" : "image";
        const replyToId = i === 0 ? replyTo?.id : undefined;
        const replySnapshot = i === 0 && replyTo ? JSON.stringify({ content: replyTo.content, messageType: replyTo.messageType, senderId: replyTo.senderId, senderName: replyTo.senderId === myUserId ? undefined : (replyTo.senderName ?? contact?.name) }) : undefined;
        const clientMessageId = chatSocket.send(userId, url, msgType, { fileName: preview.file.name, fileSize: preview.file.size, replyToId, replySnapshot });
        useChatStore.getState().addMessage(userId, {
          id: clientMessageId,
          clientMessageId,
          senderId: myUserId,
          recipientId: userId,
          content: url,
          messageType: msgType,
          fileName: preview.file.name,
          fileSize: preview.file.size,
          timestamp: Date.now(),
          status: "sending",
          replyToId,
          replySnapshot,
        }, true);
        URL.revokeObjectURL(preview.url);
      }
      setReplyTo(null);
    } catch {}
    setMediaPreviews([]);
    setUploading(false);
  }, [mediaPreviews, myUserId, userId, uploading, replyTo]);

  const handleFileSelect = (kind: "image" | "video" | "file") => (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setMediaPreviews((prev) => [
      ...prev,
      ...files.map((f) => ({ file: f, url: URL.createObjectURL(f), kind })),
    ]);
    setShowAttach(false);
    e.target.value = "";
  };

  const [voicePreview, setVoicePreview] = useState<{ blob: Blob; url: string; duration: number } | null>(null);
  const voicePreviewRef = useRef<HTMLAudioElement | null>(null);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const MAX_VOICE_SECONDS = 300;

  const handleStartRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
      const mr = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) audioChunksRef.current.push(e.data); };
      mr.start(1000);
      mediaRecorderRef.current = mr;
      setIsRecording(true);
      setRecordingSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordingSeconds((s) => {
          if (s + 1 >= MAX_VOICE_SECONDS) {
            handleStopRecording();
            return s;
          }
          return s + 1;
        });
      }, 1000);
    } catch {}
  };

  const handleStopRecording = useCallback(async () => {
    const mr = mediaRecorderRef.current;
    if (!mr || mr.state === "inactive") return;
    setIsRecording(false);
    if (recordTimerRef.current) { clearInterval(recordTimerRef.current); recordTimerRef.current = null; }
    await new Promise<void>((res) => { mr.onstop = () => res(); mr.stop(); });
    mr.stream.getTracks().forEach((t) => t.stop());
    mediaRecorderRef.current = null;
    if (!audioChunksRef.current.length) return;
    const blob = new Blob(audioChunksRef.current, { type: mr.mimeType || "audio/webm" });
    const url = URL.createObjectURL(blob);
    setVoicePreview({ blob, url, duration: recordingSeconds });
  }, [recordingSeconds]);

  const handleCancelVoice = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== "inactive") {
      mr.onstop = null;
      mr.stop();
      mr.stream.getTracks().forEach((t) => t.stop());
      mediaRecorderRef.current = null;
    }
    setIsRecording(false);
    if (recordTimerRef.current) { clearInterval(recordTimerRef.current); recordTimerRef.current = null; }
    if (voicePreview) URL.revokeObjectURL(voicePreview.url);
    setVoicePreview(null);
    setVoicePlaying(false);
    setRecordingSeconds(0);
  }, [voicePreview]);

  const handleSendVoice = useCallback(async () => {
    if (!voicePreview || !myUserId) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", voicePreview.blob, "voice.webm");
      form.append("type", "chat");
      const result = await apiUploadFile<{ url: string }>("/upload/direct", form);
      const replyToId = replyTo?.id;
      const replySnapshot = replyTo ? JSON.stringify({ content: replyTo.content, messageType: replyTo.messageType, senderId: replyTo.senderId, senderName: replyTo.senderId === myUserId ? undefined : (replyTo.senderName ?? contact?.name) }) : undefined;
      const clientMessageId = chatSocket.send(userId, result.url, "voice", { duration: voicePreview.duration, replyToId, replySnapshot });
      useChatStore.getState().addMessage(userId, {
        id: clientMessageId,
        clientMessageId,
        senderId: myUserId,
        recipientId: userId,
        content: result.url,
        messageType: "voice",
        duration: voicePreview.duration,
        timestamp: Date.now(),
        status: "sending",
        replyToId,
        replySnapshot,
      }, true);
      setReplyTo(null);
    } catch {}
    URL.revokeObjectURL(voicePreview.url);
    setVoicePreview(null);
    setVoicePlaying(false);
    setUploading(false);
  }, [myUserId, userId, voicePreview, replyTo]);

  const handleTyping = (value: string) => {
    setText(value);
    chatSocket.sendTyping(userId, true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => chatSocket.sendTyping(userId, false), 2000);
  };

  const onEmojiSelect = (emoji: any) => {
    setText((prev) => prev + emoji.native);
    inputRef.current?.focus();
  };

  if (!thread) return null;
  const { contact, messages, isTyping, isOnline } = thread;
  const grouped = groupMessages(messages);

  return (
    <div className="max-md:fixed max-md:inset-0 max-md:z-40 flex flex-col bg-background md:h-[calc(100vh-3rem)]">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border shrink-0" style={{ background: color }}>
        <button onClick={onBack} className="text-white p-1">
          <IoArrowBack size={18} />
        </button>
        <button
          onClick={() => router.push(`/profile/${userId}`)}
          className="relative flex-shrink-0"
        >
          {contact.photo ? (
            <img src={contact.photo} alt="" className="w-8 h-8 rounded-full object-cover border border-white/20" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white text-xs font-bold">
              {contact.name?.[0]?.toUpperCase() ?? "?"}
            </div>
          )}
          {isOnline && (
            <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-green-400 border-[1.5px]" style={{ borderColor: color }} />
          )}
        </button>
        <button
          onClick={() => router.push(`/profile/${userId}`)}
          className="flex-1 min-w-0 text-left"
        >
          <div className="flex items-center gap-1">
            <p className="text-[13px] font-semibold text-white truncate">{contact.name}</p>
            {contact.activityScore != null && contact.activityScore > 0 && (
              <RankBadge activityScore={contact.activityScore} rankVisible plain className="scale-75 origin-left" />
            )}
          </div>
          <p className="text-[10px] text-white/70 truncate">
            {!wsConnected ? "Connecting..." : isTyping ? "typing..." : contact.occupation ? contact.occupation : isOnline ? "Active now" : ""}
          </p>
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-2 flex flex-col-reverse">
        <div className="flex flex-col gap-0.5">
          {messages.length === 0 && !thread.requestStatus && (
            <div className="flex items-center justify-center py-24 text-light-text text-[13px]">
              Start a conversation
            </div>
          )}
          {grouped.map((group) => (
            <div key={group.date}>
              <div className="flex items-center gap-2 my-3">
                <div className="flex-1 h-px bg-border" />
                <span className="text-[10px] text-light-text font-medium">{group.date}</span>
                <div className="flex-1 h-px bg-border" />
              </div>
              {group.clusters.map((cluster, ci) => {
                const isMine = cluster.senderId === myUserId;
                return (
                  <div key={ci} className="mb-1.5">
                    {cluster.messages.map((msg, mi) => {
                      let replySnap: { content: string; messageType: string; senderId: string } | null = null;
                      try { if (msg.replySnapshot) replySnap = JSON.parse(msg.replySnapshot); } catch {}
                      const isMedia = msg.messageType === "image" || msg.messageType === "video" || msg.messageType === "album";
                      const isCard = msg.messageType === "payment_receipt" || msg.messageType === "escrow_update";
                      const isLastInCluster = mi === cluster.messages.length - 1;
                      return (
                      <div key={msg.id ?? msg.clientMessageId} className={`flex mb-[3px] ${isMine ? "justify-end" : "justify-start"} ${!isMine ? "pl-10" : ""} relative`}>
                        {!isMine && (
                          <div className="absolute left-0 bottom-0 w-7 h-7">
                            {isLastInCluster && (
                              contact.photo
                                ? <img src={contact.photo} alt="" className="w-7 h-7 rounded-full object-cover" />
                                : <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center text-white text-[10px] font-bold">{contact.name?.[0]?.toUpperCase() ?? "?"}</div>
                            )}
                          </div>
                        )}
                        <div
                          className="group relative inline-flex flex-col max-w-[80%] min-w-0"
                          onClick={(e) => { e.stopPropagation(); setCtxMenu(ctxMenu?.msg.id === msg.id ? null : { x: e.clientX, y: e.clientY, msg }); setReactingMsgId(null); }}
                        >
                        {isMedia ? (
                          (() => {
                            let mediaUrls: string[] = [];
                            let videoUrl: string | null = null;
                            if (msg.content.startsWith("{")) {
                              try {
                                const p = JSON.parse(msg.content);
                                if (msg.messageType === "image" || msg.messageType === "album") {
                                  mediaUrls = p.uris ?? (p.url ? [p.url] : []);
                                } else {
                                  videoUrl = p.url ?? p.uris?.[0] ?? null;
                                }
                              } catch { /* not JSON */ }
                            }
                            mediaUrls = mediaUrls.filter(u => u.startsWith("http"));
                            if (mediaUrls.length === 0 && msg.messageType === "image" && msg.content.startsWith("http")) {
                              mediaUrls = [msg.content];
                            }
                            if (!videoUrl && msg.messageType === "video" && msg.content.startsWith("http")) {
                              videoUrl = msg.content;
                            }

                            if ((msg.messageType === "image" || msg.messageType === "album") && mediaUrls.length > 0) {
                              const isGroup = mediaUrls.length > 1;
                              return (
                                <div
                                  className="rounded-xl overflow-hidden p-[1px] relative"
                                  style={{ backgroundColor: isMine ? color : undefined, borderTopRightRadius: isMine ? 4 : 12, borderTopLeftRadius: !isMine ? 4 : 12 }}
                                >
                                  <div className={`grid overflow-hidden rounded-[11px] ${isGroup ? "grid-cols-2" : "grid-cols-1"}`} style={{ width: 220 }}>
                                    {mediaUrls.map((url, idx) => (
                                      <div key={idx} className="relative overflow-hidden cursor-pointer" style={{ height: isGroup ? 130 : 270 }}
                                        onClick={() => setViewingImages({ urls: mediaUrls, index: idx })}
                                      >
                                        <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                                      </div>
                                    ))}
                                  </div>
                                  <div className="absolute bottom-1.5 right-2 bg-black/50 rounded-full px-1.5 py-0.5">
                                    <span className="text-[10px] text-white/90">{timeLabel(toDate(msg.timestamp))}</span>
                                  </div>
                                </div>
                              );
                            }

                            if (msg.messageType === "video" && videoUrl) {
                              return (
                                <div
                                  className="rounded-xl overflow-hidden p-[1px] relative"
                                  style={{ backgroundColor: isMine ? color : undefined, borderTopRightRadius: isMine ? 4 : 12, borderTopLeftRadius: !isMine ? 4 : 12 }}
                                >
                                  <VideoThumb src={videoUrl} width={220} maxHeight={270} borderRadius="11px" onPlay={() => setViewingVideo(videoUrl)} />
                                  <div className="absolute bottom-1.5 right-2 bg-black/50 rounded-full px-1.5 py-0.5 z-10 pointer-events-none">
                                    <span className="text-[10px] text-white/90">{timeLabel(toDate(msg.timestamp))}</span>
                                  </div>
                                </div>
                              );
                            }

                            return (
                              <div
                                className="rounded-xl overflow-hidden p-[1px] relative"
                                style={{ backgroundColor: isMine ? color : undefined, borderTopRightRadius: isMine ? 4 : 12, borderTopLeftRadius: !isMine ? 4 : 12 }}
                              >
                                <div className="flex flex-col items-center justify-center gap-1 rounded-[11px]" style={{ width: 220, height: 130, background: "var(--feed-bg)" }}>
                                  <IoImageOutline size={24} className="text-light-text" style={{ opacity: 0.5 }} />
                                  <span className="text-[9px] text-light-text">Media unavailable</span>
                                </div>
                                <div className="absolute bottom-1.5 right-2 bg-black/50 rounded-full px-1.5 py-0.5">
                                  <span className="text-[10px] text-white/90">{timeLabel(toDate(msg.timestamp))}</span>
                                </div>
                              </div>
                            );
                          })()
                        ) : (
                        <div className={`rounded-2xl text-[13px] leading-[1.4] overflow-hidden ${isCard ? "p-0" : "px-3 py-1"} ${
                          isMine ? "text-white rounded-br-sm" : "bg-feed-bg text-text rounded-bl-sm"
                        }`} style={{ overflowWrap: "anywhere", wordBreak: "break-word", ...(isMine && !isCard ? { background: color } : {}) }}>
                          {replySnap && (
                            <div className={`text-[11px] px-2 py-1 mb-1 rounded-lg border-l-2 opacity-80 ${isMine ? "bg-white/10 border-white/60" : "bg-black/10 border-primary"}`}>
                              <span className="font-semibold block truncate">{replySnap.senderId === myUserId ? "You" : (replySnap as any).senderName || contact.name}</span>
                              <span className="truncate block">{replyPreviewText((replySnap as any).messageType ?? (replySnap as any).type, replySnap.content)}</span>
                            </div>
                          )}
                          {msg.messageType === "voice" ? (
                            <VoiceWaveformPlayer src={msg.content} duration={msg.duration || 0} isMine={isMine} color={color} />
                          ) : msg.messageType === "file" ? (
                            <a href={msg.content} target="_blank" rel="noopener noreferrer" className={`flex items-center gap-2 py-1 ${isMine ? "text-white" : "text-[#6B4EFF]"}`}>
                              <IoDocumentOutline size={16} className="shrink-0" />
                              <span className="text-[12px] underline truncate max-w-[160px]">{msg.fileName ?? "File"}</span>
                              {msg.fileSize ? <span className="text-[10px] opacity-60 shrink-0">{(msg.fileSize / 1024).toFixed(0)}KB</span> : null}
                            </a>
                          ) : msg.messageType === "payment_receipt" ? (() => {
                            const meta = parseMeta<ReceiptMeta>(msg);
                            if (!meta) return <span className="px-3 py-1 block">{msg.content}</span>;
                            return (
                              <div className="p-2 rounded-2xl bg-black/20 border border-green-600/30 min-w-[200px]">
                                <div className="flex items-center gap-1 mb-1.5">
                                  <IoShieldCheckmarkOutline size={13} className="text-green-400" />
                                  <span className="text-[10px] font-semibold text-green-400">Payment Held in Escrow</span>
                                </div>
                                {meta.productImage && <img src={meta.productImage} alt="" className="w-full h-24 rounded-lg object-cover mb-1.5" />}
                                <p className="text-[12px] font-semibold truncate">{meta.variantLabel ? `${meta.productName} (${meta.variantLabel})` : meta.productName}{meta.quantity && meta.quantity > 1 ? ` × ${meta.quantity}` : ""}</p>
                                <p className="text-[13px] font-bold text-green-300">{formatPrice(meta.amount)}</p>
                                <p className="text-[10px] text-white/40 mt-0.5">Order #{meta.orderId.slice(0, 8)}</p>
                                <p className="text-[10px] text-white/50 mt-0.5">Funds held safely — released when delivery is confirmed</p>
                                {isMine && (
                                  <div className="flex gap-1.5 mt-2">
                                    <a href="/orders" className="flex-1 text-center text-[10px] px-2 py-1 rounded bg-green-600 hover:bg-green-500 text-white font-semibold">Confirm Delivery</a>
                                    <a href="/orders" className="flex-1 text-center text-[10px] px-2 py-1 rounded bg-red-600/70 hover:bg-red-500 text-white font-semibold">Dispute</a>
                                  </div>
                                )}
                              </div>
                            );
                          })() : msg.messageType === "escrow_update" ? (() => {
                            const meta = parseMeta<EscrowMeta>(msg);
                            if (!meta) return <span className="px-3 py-1 block">{msg.content}</span>;
                            const isReleased = meta.escrowEvent === "released";
                            const isDisputed = meta.escrowEvent === "disputed";
                            const isRefunded = meta.escrowEvent === "refunded";
                            const borderColor = isReleased ? "border-green-600/30" : isDisputed ? "border-yellow-600/30" : isRefunded ? "border-red-600/30" : "border-white/10";
                            const textColor = isReleased ? "text-green-400" : isDisputed ? "text-yellow-400" : isRefunded ? "text-red-400" : "text-white/60";
                            const label = isReleased ? "Funds Released" : isDisputed ? "Dispute Opened" : isRefunded ? "Order Refunded" : "Escrow Update";
                            return (
                              <div className={`p-2 rounded-2xl bg-black/20 border ${borderColor} min-w-[180px]`}>
                                <div className="flex items-center gap-1 mb-1">
                                  {isReleased ? <IoCheckmarkCircle size={13} className={textColor} /> : <IoAlertCircleOutline size={13} className={textColor} />}
                                  <span className={`text-[10px] font-semibold ${textColor}`}>{label}</span>
                                </div>
                                <p className="text-[12px] font-semibold truncate">{meta.productName}</p>
                                <p className={`text-[13px] font-bold ${textColor}`}>{formatPrice(meta.amount)}</p>
                                <p className="text-[10px] text-white/40 mt-0.5">Order #{meta.orderId.slice(0, 8)}</p>
                                {meta.reason && <p className="text-[10px] text-white/50 mt-0.5">{meta.reason}</p>}
                              </div>
                            );
                          })() : (msg.messageType === "product_inquiry" || !!parseMeta<ProductInquiryMeta>(msg)?.productId) ? (() => {
                            const meta = parseMeta<ProductInquiryMeta>(msg);
                            const displayImage = (meta as any)?.postImage ?? meta?.productImage;
                            const isBuyer = meta?.sellerId ? myUserId !== meta.sellerId : false;
                            return (
                              <div className="w-[220px] rounded-xl overflow-hidden">
                                {displayImage && (
                                  <img src={displayImage} alt="" className="w-full h-[130px] object-cover" />
                                )}
                                {meta && (
                                  <div className="flex items-center justify-between gap-1.5 px-2 py-1.5">
                                    <div className="min-w-0">
                                      <p className="text-[12px] font-bold truncate">{meta.productName}</p>
                                      <p className="text-[12px] text-green-300 font-bold">{formatPrice(meta.productPrice)}</p>
                                    </div>
                                    {isBuyer && meta?.productId && (
                                      <button onClick={() => setBuyModal({ productId: meta.productId, sellerId: meta.sellerId || userId })} className="flex-shrink-0 flex items-center gap-1 px-3 py-1 rounded-full bg-red-500 hover:bg-red-400 text-white text-[11px] font-semibold transition-colors">
                                        Buy
                                      </button>
                                    )}
                                  </div>
                                )}
                                <p className="text-[12px] px-2 pb-1.5"><Linkify>{msg.content}</Linkify></p>
                              </div>
                            );
                          })() : (
                            <>
                              <Linkify>{msg.content}</Linkify>
                              {extractFirstUrl(msg.content) && <LinkPreview url={extractFirstUrl(msg.content)!} />}
                            </>
                          )}
                          {msg.status === "failed" && (
                            <span className="block text-[10px] text-red-400 px-1">Not connected</span>
                          )}
                        </div>
                        )}
                      {/* Reaction bubbles */}
                      {reactions[msg.id] && Object.keys(reactions[msg.id]).length > 0 && (
                        <div className={`flex gap-0.5 mt-0.5 ${isMine ? "justify-end" : "justify-start"}`}>
                          {Object.entries(reactions[msg.id]).map(([emoji, users]) => users.length > 0 && (
                            <button key={emoji} onClick={() => handleReact(msg.id, emoji)}
                              className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[11px] border ${
                                users.includes(myUserId ?? "") ? "border-primary bg-primary/10" : "border-border bg-background"
                              }`}>
                              <span>{emoji}</span>
                              {users.length > 1 && <span className="text-[9px] text-light-text">{users.length}</span>}
                            </button>
                          ))}
                        </div>
                      )}
                      </div>
                      </div>
                      );
                    })}
                    <p className={`text-[9px] text-light-text mt-0.5 ${isMine ? "text-right pr-1" : "pl-1"}`}>
                      {cluster.time}
                      {isMine && cluster.messages[cluster.messages.length - 1]?.status === "read" && (
                        <span className="ml-1.5 text-[#6B4EFF] font-medium">Seen</span>
                      )}
                    </p>
                  </div>
                );
              })}
            </div>
          ))}
          {isTyping && (
            <div className="flex justify-start">
              <div className="px-3 py-1.5 rounded-2xl bg-feed-bg rounded-bl-sm">
                <div className="flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-light-text animate-bounce [animation-delay:0ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-light-text animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-light-text animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Context menu (tap on message) */}
      {ctxMenu && (
        <div ref={ctxRef} className="fixed z-[200] whitespace-nowrap rounded-lg bg-background border border-border shadow-2xl py-1 text-[12px]"
          style={{ left: Math.min(ctxMenu.x, window.innerWidth - 170), top: Math.min(ctxMenu.y, window.innerHeight - 200) }}>
          <div className="flex gap-1 px-2 py-1.5 border-b border-border">
            {QUICK_REACTIONS.map((e) => (
              <button key={e} className="text-[18px] hover:scale-125 transition-transform" onClick={() => { handleReact(ctxMenu.msg.id, e); setCtxMenu(null); }}>{e}</button>
            ))}
          </div>
          {(ctxMenu.msg.messageType === "text" || !ctxMenu.msg.content.startsWith("http")) && (
            <button onClick={() => { navigator.clipboard.writeText(ctxMenu.msg.content).catch(() => {}); setCtxMenu(null); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-text hover:bg-feed-bg">
              <IoCopyOutline size={14} className="shrink-0" /> Copy
            </button>
          )}
          <button onClick={() => { setReplyTo(ctxMenu.msg); setCtxMenu(null); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-text hover:bg-feed-bg">
            <IoArrowUndoOutline size={14} className="shrink-0" /> Reply
          </button>
          <button onClick={() => { setForwardMsg(ctxMenu.msg); setCtxMenu(null); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-text hover:bg-feed-bg">
            <IoArrowRedoOutline size={14} className="shrink-0" /> Forward
          </button>
          <button onClick={() => { removeMessage(userId, ctxMenu.msg.id); setCtxMenu(null); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-red-400 hover:bg-feed-bg">
            <IoTrashOutline size={14} className="shrink-0" /> Delete
          </button>
        </div>
      )}

      {/* Reply bar */}
      {replyTo && (
        <div className="flex items-center gap-2 px-3 py-1.5 border-t border-border bg-background">
          <div className="flex-1 border-l-2 border-primary pl-2">
            <p className="text-[10px] font-semibold text-[#6B4EFF]">{replyTo.senderId === myUserId ? "You" : contact.name}</p>
            <p className="text-[11px] text-light-text truncate">{replyPreviewText(replyTo.messageType, replyTo.content)}</p>
          </div>
          <button onClick={() => setReplyTo(null)} className="text-light-text hover:text-text shrink-0">
            <IoCloseOutline size={18} />
          </button>
        </div>
      )}

      {/* Media preview */}
      {mediaPreviews.length > 0 && (
        <div className="px-3 py-2 border-t border-border bg-background">
          <div className="flex items-center gap-2 flex-wrap mb-2">
            {mediaPreviews.map((p, i) => (
              <div key={i} className="relative flex-shrink-0">
                {p.kind === "image" ? (
                  <img src={p.url} alt="Preview" className="h-16 w-16 rounded-lg object-cover" />
                ) : p.kind === "video" ? (
                  <video src={p.url} className="h-16 w-16 rounded-lg object-cover" />
                ) : (
                  <div className="flex items-center gap-1.5 h-16 px-2 bg-feed-bg rounded-lg">
                    <IoDocumentOutline size={18} className="text-light-text" />
                    <span className="text-[11px] text-text truncate max-w-[80px]">{p.file.name}</span>
                  </div>
                )}
                <button
                  onClick={() => {
                    URL.revokeObjectURL(p.url);
                    setMediaPreviews((prev) => prev.filter((_, j) => j !== i));
                  }}
                  className="absolute -top-1.5 -right-1.5 text-text/80 hover:text-text"
                >
                  <IoCloseCircle size={18} />
                </button>
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              onClick={handleSendMedia}
              disabled={uploading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-white text-[12px] font-semibold transition-opacity disabled:opacity-50"
              style={{ background: color }}
            >
              <IoSend size={13} />
              {uploading ? "Sending…" : `Send${mediaPreviews.length > 1 ? ` (${mediaPreviews.length})` : ""}`}
            </button>
          </div>
        </div>
      )}

      {/* Emoji picker */}
      {showEmoji && (
        <div ref={emojiRef} className="border-t border-border bg-background">
          <EmojiPicker
            data={emojiData}
            onEmojiSelect={onEmojiSelect}
            theme="auto"
            previewPosition="none"
            skinTonePosition="none"
            perLine={8}
            emojiSize={22}
            emojiButtonSize={34}
            maxFrequentRows={2}
          />
        </div>
      )}

      {/* Input */}
      {thread.requestStatus === "pending" ? (
        <div className="border-t border-border bg-background shrink-0 px-4 py-3">
          <p className="text-[12px] text-light-text text-center mb-2">
            <span className="font-semibold text-text">{contact.name}</span> wants to send you a message
          </p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => {
                const state = useChatStore.getState();
                const threads = new Map(state.threads);
                threads.delete(userId);
                useChatStore.setState({ threads });
                onBack();
              }}
              className="px-5 py-1.5 rounded-full border border-border text-[12px] font-medium text-light-text hover:bg-feed-bg transition-colors"
            >
              Decline
            </button>
            <button
              onClick={() => {
                useChatStore.getState().acceptRequest(userId);
              }}
              className="px-5 py-1.5 rounded-full text-[12px] font-medium text-white transition-colors"
              style={{ background: color }}
            >
              Accept
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-1.5 px-3 py-2 border-t border-border bg-background shrink-0">
          <button onClick={() => setShowEmoji((p) => !p)} className="p-1 text-light-text hover:text-text transition-colors shrink-0">
            <IoHappyOutline size={20} />
          </button>
          {/* Attach picker */}
          <div className="relative shrink-0">
            <button onClick={() => setShowAttach((p) => !p)} className="p-1 text-light-text hover:text-text transition-colors">
              <IoImageOutline size={20} />
            </button>
            {showAttach && (
              <div className="absolute bottom-10 left-0 bg-background border border-border rounded-xl shadow-lg flex flex-col py-1 min-w-[130px] z-20">
                <button onClick={() => { imageRef.current?.click(); setShowAttach(false); }} className="flex items-center gap-2 px-3 py-2 text-[12px] text-text hover:bg-feed-bg">
                  <IoImageOutline size={15} /> Photo
                </button>
                <button onClick={() => { videoRef.current?.click(); setShowAttach(false); }} className="flex items-center gap-2 px-3 py-2 text-[12px] text-text hover:bg-feed-bg">
                  <IoVideocamOutline size={15} /> Video
                </button>
                <button onClick={() => { docRef.current?.click(); setShowAttach(false); }} className="flex items-center gap-2 px-3 py-2 text-[12px] text-text hover:bg-feed-bg">
                  <IoDocumentOutline size={15} /> File
                </button>
              </div>
            )}
          </div>
          <input ref={imageRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFileSelect("image")} />
          <input ref={videoRef} type="file" accept="video/*" className="hidden" onChange={handleFileSelect("video")} />
          <input ref={docRef} type="file" accept="*/*" className="hidden" onChange={handleFileSelect("file")} />
          <input
            ref={inputRef}
            type="text"
            value={text}
            onChange={(e) => handleTyping(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
            placeholder="Write a message..."
            className="flex-1 bg-feed-bg text-text text-[13px] px-4 py-2 rounded-full outline-none placeholder:text-light-text border border-transparent focus:border-primary/50 min-w-0"
          />
          {/* Voice record / Send */}
          {text.trim() ? (
            <button onClick={handleSend} className="p-2 rounded-full shrink-0 transition-colors" style={{ color: color }}>
              <IoSend size={18} />
            </button>
          ) : isRecording ? (
            <>
              <span className="text-[11px] text-red-500 shrink-0 tabular-nums">{Math.floor(recordingSeconds / 60)}:{(recordingSeconds % 60).toString().padStart(2, "0")}</span>
              <button onClick={handleCancelVoice} className="p-1 rounded-full shrink-0 text-light-text hover:text-text transition-colors">
                <IoCloseOutline size={18} />
              </button>
              <button onClick={handleStopRecording} disabled={uploading} className="p-2 rounded-full shrink-0 text-red-500 animate-pulse">
                <IoStopCircleOutline size={22} />
              </button>
            </>
          ) : voicePreview ? (
            <>
              <audio ref={voicePreviewRef} src={voicePreview.url} onEnded={() => setVoicePlaying(false)} />
              <button onClick={() => {
                const a = voicePreviewRef.current;
                if (!a) return;
                if (voicePlaying) { a.pause(); setVoicePlaying(false); } else { a.play().then(() => setVoicePlaying(true)).catch(() => {}); }
              }} className="p-1 shrink-0 text-text">
                {voicePlaying ? <IoPauseOutline size={18} /> : <IoPlayOutline size={18} />}
              </button>
              <span className="text-[11px] text-light-text shrink-0 tabular-nums">{Math.floor(voicePreview.duration / 60)}:{(voicePreview.duration % 60).toString().padStart(2, "0")}</span>
              <button onClick={handleCancelVoice} className="p-1 rounded-full shrink-0 text-red-400 hover:text-red-500 transition-colors">
                <IoCloseOutline size={18} />
              </button>
              <button onClick={handleSendVoice} disabled={uploading} className="p-2 rounded-full shrink-0 transition-colors" style={{ color }}>
                <IoSend size={18} />
              </button>
            </>
          ) : (
            <button onClick={handleStartRecording} disabled={uploading} className="p-2 rounded-full shrink-0 text-light-text hover:text-text transition-colors">
              <IoMicOutline size={20} />
            </button>
          )}
        </div>
      )}
      {viewingVideo && (
        <VideoModal src={viewingVideo} onClose={() => setViewingVideo(null)} />
      )}

      {viewingImages && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center cursor-pointer" onClick={() => setViewingImages(null)}>
          <button className="absolute top-4 right-4 text-white/80 hover:text-white z-10" onClick={() => setViewingImages(null)}>
            <IoCloseOutline size={32} />
          </button>
          {viewingImages.urls.length > 1 && viewingImages.index > 0 && (
            <button className="absolute left-4 text-white/80 hover:text-white text-3xl z-10" onClick={(e) => { e.stopPropagation(); setViewingImages(prev => prev ? { ...prev, index: prev.index - 1 } : null); }}>‹</button>
          )}
          <img src={viewingImages.urls[viewingImages.index]} alt="" className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg cursor-default" onClick={(e) => e.stopPropagation()} />
          {viewingImages.urls.length > 1 && viewingImages.index < viewingImages.urls.length - 1 && (
            <button className="absolute right-14 text-white/80 hover:text-white text-3xl z-10" onClick={(e) => { e.stopPropagation(); setViewingImages(prev => prev ? { ...prev, index: prev.index + 1 } : null); }}>›</button>
          )}
          {viewingImages.urls.length > 1 && (
            <span className="absolute bottom-4 text-white/60 text-sm">{viewingImages.index + 1} / {viewingImages.urls.length}</span>
          )}
        </div>
      )}
      {buyModal && (
        <ProductBuyModal
          visible={true}
          productId={buyModal.productId}
          sellerId={buyModal.sellerId}
          onClose={() => setBuyModal(null)}
        />
      )}
      {forwardMsg && (
        <div className="fixed inset-0 z-[200] bg-black/60 flex items-center justify-center" onClick={() => setForwardMsg(null)}>
          <div className="bg-background border border-border rounded-xl w-[280px] max-h-[360px] overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-3 py-2 border-b border-border">
              <span className="text-[12px] font-bold text-text">Forward to</span>
              <button onClick={() => setForwardMsg(null)} className="text-light-text hover:text-text"><IoClose size={16} /></button>
            </div>
            <div className="overflow-y-auto max-h-[300px] py-1">
              {(() => {
                const allThreads = Array.from(useChatStore.getState().threads.entries())
                  .filter(([id]) => id !== userId)
                  .sort((a, b) => {
                    const tA = a[1].lastMessage?.timestamp ? new Date(a[1].lastMessage.timestamp).getTime() : 0;
                    const tB = b[1].lastMessage?.timestamp ? new Date(b[1].lastMessage.timestamp).getTime() : 0;
                    return tB - tA;
                  });
                if (allThreads.length === 0) {
                  return <p className="text-center text-light-text text-[11px] py-6">No conversations to forward to</p>;
                }
                return allThreads.map(([id, t]) => (
                  <button key={id} onClick={() => doForward(id)} className="flex w-full items-center gap-2 px-3 py-2 hover:bg-feed-bg transition-colors text-left">
                    {t.contact.photo
                      ? <img src={t.contact.photo} alt="" className="w-8 h-8 rounded-full object-cover flex-shrink-0" />
                      : <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-bold text-text flex-shrink-0">{t.contact.name?.[0]?.toUpperCase() ?? "?"}</div>
                    }
                    <span className="text-[12px] font-semibold text-text truncate">{t.contact.name}</span>
                  </button>
                ));
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
