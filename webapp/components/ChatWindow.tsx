"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useChatStore } from "@/lib/chatStore";
import { chatSocket, type ChatMessage, type ProductInquiryMeta } from "@/lib/chatSocket";
import { AuthStorage } from "@/lib/authStorage";
import { apiUploadFile, apiPost, apiGet } from "@/lib/api";
import { IoClose, IoChevronDown, IoSend, IoHappyOutline, IoImageOutline, IoCloseCircle, IoCartOutline, IoCheckmarkCircle, IoShieldCheckmarkOutline, IoAlertCircleOutline, IoPlay, IoPause, IoPlayOutline, IoPauseOutline, IoVolumeMute, IoVolumeHigh, IoExpand, IoMicOutline, IoCloseOutline, IoCopyOutline, IoArrowUndoOutline, IoArrowRedoOutline, IoTrashOutline, IoEllipsisHorizontal } from "react-icons/io5";
import RankBadge from "@/components/RankBadge";
import dynamic from "next/dynamic";
import ProductBuyModal from "@/components/ProductBuyModal";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const emojiDataRaw = require("@emoji-mart/data");
const emojiData = emojiDataRaw?.default ?? emojiDataRaw;
const EmojiPicker = dynamic(() => import("@emoji-mart/react"), { ssr: false });

const HEADER_COLORS = [
  "#6B4EFF", "#E04E6A", "#2EA87E", "#E08C3A", "#3A8FE0",
  "#9B59B6", "#E06B4E", "#1ABC9C", "#F39C12", "#8E44AD",
];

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
    <a href={url} target="_blank" rel="noopener noreferrer" className="block mt-1 rounded-lg overflow-hidden border border-white/10 bg-black/20 hover:bg-black/30 transition-colors max-w-[220px]">
      {meta.image && <img src={meta.image} alt="" className="w-full h-[100px] object-cover" onError={e => (e.currentTarget.style.display = "none")} />}
      <div className="px-2 py-1.5">
        {domain && <p className="text-[9px] text-white/40 truncate">{meta.siteName || domain}</p>}
        {meta.title && <p className="text-[10px] font-semibold leading-tight line-clamp-2 mt-0.5">{meta.title}</p>}
        {meta.description && <p className="text-[9px] text-white/50 leading-tight line-clamp-2 mt-0.5">{meta.description}</p>}
      </div>
    </a>
  );
}

function userColor(userId: string) {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = ((hash << 5) - hash + userId.charCodeAt(i)) | 0;
  return HEADER_COLORS[Math.abs(hash) % HEADER_COLORS.length];
}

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

function formatPrice(n: number): string {
  return "₦" + Number(n).toLocaleString();
}

interface ReceiptMeta {
  orderId: string;
  productId: string;
  productName: string;
  productImage?: string;
  amount: number;
  buyerName: string;
  sellerName: string;
}

interface EscrowMeta {
  orderId: string;
  productId: string;
  productName: string;
  amount: number;
  escrowEvent: string;
  reason: string;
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
        <div className="w-10 h-10 rounded-full bg-white/90 flex items-center justify-center">
          <IoPlayOutline size={20} style={{ color: "#000", marginLeft: 2 }} />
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

        {/* Play overlay */}
        {!playing && !flash && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/50">
              <IoPlay size={26} className="ml-0.5 text-white" />
            </div>
          </div>
        )}

        {/* Tap flash */}
        {flash && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/40 backdrop-blur-sm animate-ping-once">
              {flash === "play" ? <IoPlay size={28} className="ml-1 text-white" /> : <IoPause size={28} className="text-white" />}
            </div>
          </div>
        )}

        {/* Controls bar */}
        <div
          className={`absolute bottom-0 left-0 right-0 transition-opacity duration-300 ${controlsVisible ? "opacity-100" : "opacity-0"}`}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-gradient-to-t from-black/80 via-black/50 to-transparent px-3 pt-10 pb-2.5 rounded-b-lg">
            {/* Progress bar */}
            <div
              className="mb-2.5 h-[3px] cursor-pointer rounded-full bg-white/30 hover:h-1.5 transition-all duration-150"
              onClick={handleSeek}
            >
              <div className="h-full rounded-full bg-white transition-[width]" style={{ width: `${progress}%` }} />
            </div>
            {/* Controls row */}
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

const WAVEFORM_BARS = 20;
const BAR_HEIGHTS = Array.from({ length: WAVEFORM_BARS }, () => 3 + Math.random() * 12);

function MiniVoicePlayer({ src, duration, isMine, color }: { src: string; duration: number; isMine: boolean; color: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(duration);
  const waveRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onTime = () => { const dur = el.duration || totalDuration; setCurrentTime(el.currentTime); setProgress(dur > 0 ? el.currentTime / dur : 0); };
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
    if (playing) { el.pause(); setPlaying(false); } else { el.play().then(() => setPlaying(true)).catch(() => {}); }
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = audioRef.current; const bar = waveRef.current;
    if (!el || !bar) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const dur = el.duration || totalDuration;
    if (dur > 0) { el.currentTime = ratio * dur; setProgress(ratio); }
  };

  const fmt = (s: number) => { if (!s || isNaN(s)) return "0:00"; return `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, "0")}`; };
  const activeColor = isMine ? "#fff" : "#6B4EFF";
  const inactiveColor = isMine ? "rgba(255,255,255,0.35)" : "rgba(107,78,255,0.25)";

  return (
    <div className="flex items-center gap-1.5 min-w-[160px] w-[190px] py-0.5">
      <audio ref={audioRef} src={src} preload="metadata" />
      <button onClick={toggle} className="w-5 h-5 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: isMine ? "#fff" : "#6B4EFF" }}>
        {playing ? <IoPauseOutline size={10} style={{ color: isMine ? "#6B4EFF" : "#fff" }} /> : <IoPlayOutline size={10} style={{ color: isMine ? "#6B4EFF" : "#fff" }} />}
      </button>
      <div ref={waveRef} className="flex-1 h-6 flex flex-col justify-center cursor-pointer relative" onClick={seek}>
        <div className="flex items-center justify-between gap-[1.5px]">
          {BAR_HEIGHTS.map((h, i) => <div key={i} className="rounded-sm" style={{ width: 1.5, height: h, backgroundColor: (i / WAVEFORM_BARS) <= progress ? activeColor : inactiveColor, transition: "background-color 0.15s" }} />)}
        </div>
        <div className="absolute bottom-0 left-0 right-0 h-[1.5px] rounded-full" style={{ backgroundColor: inactiveColor }}>
          <div className="h-full rounded-full" style={{ width: `${progress * 100}%`, backgroundColor: activeColor, transition: "width 0.1s linear" }} />
        </div>
      </div>
      <span className="text-[9px] min-w-[24px] text-right shrink-0" style={{ color: isMine ? "rgba(255,255,255,0.7)" : "#999", fontVariantNumeric: "tabular-nums" }}>
        {fmt(playing ? currentTime : totalDuration)}
      </span>
    </div>
  );
}

export default function ChatWindow({ userId }: { userId: string }) {
  const router = useRouter();
  const thread = useChatStore((s) => s.threads.get(userId));
  const closeChat = useChatStore((s) => s.closeChat);
  const minimizeChat = useChatStore((s) => s.minimizeChat);
  const markRead = useChatStore((s) => s.markRead);
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const myUserId = AuthStorage.getProfile()?.id;
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const color = userColor(userId);
  const [showEmoji, setShowEmoji] = useState(false);
  const [mediaPreviews, setMediaPreviews] = useState<{ file: File; url: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [buyModal, setBuyModal] = useState<{ productId: string; sellerId: string } | null>(null);
  const [viewingImages, setViewingImages] = useState<{ urls: string[]; index: number } | null>(null);
  const [viewingVideo, setViewingVideo] = useState<string | null>(null);
  const emojiRef = useRef<HTMLDivElement>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; msg: ChatMessage } | null>(null);
  const ctxRef = useRef<HTMLDivElement>(null);
  const removeMessage = useChatStore((s) => s.removeMessage);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [thread?.messages.length]);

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

  const [wsConnected, setWsConnected] = useState(chatSocket.connected);
  useEffect(() => {
    const unsub = chatSocket.on("connectionChange", setWsConnected);
    return unsub;
  }, []);

  // Close emoji on outside click
  useEffect(() => {
    if (!showEmoji) return;
    function handleClick(e: MouseEvent) {
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node)) setShowEmoji(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [showEmoji]);

  // Close context menu on outside click or scroll
  useEffect(() => {
    if (!ctxMenu) return;
    const close = (e: MouseEvent) => {
      if (ctxRef.current && !ctxRef.current.contains(e.target as Node)) setCtxMenu(null);
    };
    const closeScroll = () => setCtxMenu(null);
    document.addEventListener("mousedown", close);
    document.addEventListener("scroll", closeScroll, true);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("scroll", closeScroll, true); };
  }, [ctxMenu]);


  const handleSend = useCallback(() => {
    const trimmed = text.trim();
    if (!trimmed || !myUserId) return;
    const replyExtra = replyTo ? {
      replyToId: replyTo.id,
      replySnapshot: JSON.stringify({ senderId: replyTo.senderId, senderName: replyTo.senderName ?? thread?.contact?.name, content: replyTo.content, messageType: replyTo.messageType }),
    } : undefined;
    const clientMessageId = chatSocket.send(userId, trimmed, "text", replyExtra);
    useChatStore.getState().addMessage(userId, {
      id: clientMessageId ?? crypto.randomUUID(),
      clientMessageId: clientMessageId ?? undefined,
      senderId: myUserId,
      recipientId: userId,
      content: trimmed,
      messageType: "text",
      timestamp: Date.now(),
      status: clientMessageId ? "sending" : "failed",
      replyToId: replyExtra?.replyToId,
      replySnapshot: replyExtra?.replySnapshot,
    }, true);
    setText("");
    setReplyTo(null);
    setShowEmoji(false);
    chatSocket.sendTyping(userId, false);
    inputRef.current?.focus();
  }, [text, myUserId, userId, replyTo, thread]);

  const handleSendMedia = useCallback(async () => {
    if (!mediaPreviews.length || !myUserId || uploading) return;
    setUploading(true);
    try {
      for (const preview of mediaPreviews) {
        const form = new FormData();
        form.append("file", preview.file);
        form.append("type", "chat");
        const result = await apiUploadFile<{ url: string }>("/upload/direct", form);
        const url = result.url;
        const clientMessageId = chatSocket.send(userId, url, "image", { fileName: preview.file.name, fileSize: preview.file.size });
        useChatStore.getState().addMessage(userId, {
          id: clientMessageId ?? crypto.randomUUID(),
          clientMessageId: clientMessageId ?? undefined,
          senderId: myUserId,
          recipientId: userId,
          content: url,
          messageType: "image",
          timestamp: Date.now(),
          status: clientMessageId ? "sending" : "failed",
        }, true);
        URL.revokeObjectURL(preview.url);
      }
    } catch {}
    setMediaPreviews([]);
    setUploading(false);
  }, [mediaPreviews, myUserId, userId, uploading]);

  const handleOpenBuyModal = useCallback((productId: string, sellerId: string) => {
    setBuyModal({ productId, sellerId });
  }, []);

  const handleConfirmDelivery = useCallback(async (orderId: string) => {
    try {
      await apiPost(`/commerce/orders/${orderId}/confirm-delivery`, {});
    } catch {}
  }, []);

  const handleDispute = useCallback(async (orderId: string) => {
    const reason = window.prompt("Reason for dispute:");
    if (!reason) return;
    try {
      await apiPost(`/commerce/orders/${orderId}/dispute`, { reason });
    } catch {}
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setMediaPreviews((prev) => [
      ...prev,
      ...files.map((f) => ({ file: f, url: URL.createObjectURL(f) })),
    ]);
    e.target.value = "";
  };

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

  const handleMsgContext = useCallback((e: React.MouseEvent, msg: ChatMessage) => {
    e.preventDefault();
    e.stopPropagation();
    setCtxMenu({ x: e.clientX, y: e.clientY, msg });
  }, []);

  const handleCopy = useCallback(() => {
    if (!ctxMenu) return;
    const content = ctxMenu.msg.content;
    navigator.clipboard.writeText(content).catch(() => {});
    setCtxMenu(null);
  }, [ctxMenu]);

  const handleReply = useCallback(() => {
    if (!ctxMenu) return;
    setReplyTo(ctxMenu.msg);
    setCtxMenu(null);
    inputRef.current?.focus();
  }, [ctxMenu]);

  const handleDelete = useCallback(() => {
    if (!ctxMenu) return;
    removeMessage(userId, ctxMenu.msg.id);
    setCtxMenu(null);
  }, [ctxMenu, userId, removeMessage]);

  const handleDeleteEverywhere = useCallback(async () => {
    if (!ctxMenu) return;
    const msg = ctxMenu.msg;
    setCtxMenu(null);
    removeMessage(userId, msg.id);
    try {
      await apiPost("/messages/delete-forwarded", { messageId: msg.id, recipientId: userId });
    } catch {}
  }, [ctxMenu, userId, removeMessage]);

  const [forwardMsg, setForwardMsg] = useState<ChatMessage | null>(null);
  const handleForward = useCallback(() => {
    if (!ctxMenu) return;
    setForwardMsg(ctxMenu.msg);
    setCtxMenu(null);
  }, [ctxMenu]);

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

  if (!thread) return null;
  const { contact, messages, isTyping, isOnline } = thread;
  const grouped = groupMessages(messages);

  return (
    <div className="flex flex-col w-[280px] h-[360px] bg-background rounded-t-lg shadow-2xl border border-border overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 px-2 py-1.5 shrink-0" style={{ background: color }}>
        <button
          onClick={() => { closeChat(userId); router.push(`/profile/${userId}`); }}
          className="relative flex-shrink-0"
        >
          {contact.photo ? (
            <img src={contact.photo} alt="" className="w-6 h-6 rounded-full object-cover border border-white/20" />
          ) : (
            <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center text-white text-[10px] font-bold">
              {contact.name?.[0]?.toUpperCase() ?? "?"}
            </div>
          )}
          {isOnline && (
            <div className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-green-400 border-[1.5px]" style={{ borderColor: color }} />
          )}
        </button>
        <button
          onClick={() => { closeChat(userId); router.push(`/profile/${userId}`); }}
          className="flex-1 min-w-0 text-left"
        >
          <div className="flex items-center gap-1">
            <p className="text-[11px] font-semibold text-white truncate leading-tight">{contact.name}</p>
            {contact.activityScore != null && contact.activityScore > 0 && (
              <RankBadge activityScore={contact.activityScore} rankVisible plain className="scale-75 origin-left" />
            )}
          </div>
          <p className="text-[9px] text-white/70 leading-tight truncate">
            {!wsConnected ? "Connecting..." : isTyping ? "typing..." : contact.occupation ? contact.occupation : isOnline ? "Active now" : ""}
          </p>
        </button>
        <button onClick={() => minimizeChat(userId)} className="p-0.5 text-white/60 hover:text-white transition-colors">
          <IoChevronDown size={12} />
        </button>
        <button onClick={() => closeChat(userId)} className="p-0.5 text-white/60 hover:text-white transition-colors">
          <IoClose size={12} />
        </button>
      </div>


      {/* Messages */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden px-2 py-1.5 flex flex-col-reverse">
        <div className="flex flex-col gap-0.5">
          {messages.length === 0 && (
            <div className="flex items-center justify-center py-16 text-light-text text-[11px]">
              Start a conversation
            </div>
          )}
          {grouped.map((group) => (
            <div key={group.date}>
              <div className="flex items-center gap-2 my-2">
                <div className="flex-1 h-px bg-border" />
                <span className="text-[9px] text-light-text font-medium">{group.date}</span>
                <div className="flex-1 h-px bg-border" />
              </div>
              {group.clusters.map((cluster, ci) => {
                const isMine = cluster.senderId === myUserId;
                return (
                  <div key={ci} className="mb-1">
                    {cluster.messages.map((msg, mi) => {
                      const isMedia = msg.messageType === "image" || msg.messageType === "video" || msg.messageType === "album";
                      const isProductInquiry = msg.messageType === "product_inquiry" || !!parseMeta<ProductInquiryMeta>(msg)?.productId;
                      const isLastInCluster = mi === cluster.messages.length - 1;
                      return (
                      <div key={msg.id ?? msg.clientMessageId} className={`group/msg relative flex items-center mb-[3px] ${isMine ? "justify-end" : "justify-start"} ${!isMine ? "pl-8" : ""}`} onContextMenu={(e) => handleMsgContext(e, msg)}>
                        {!isMine && (
                          <div className="absolute left-0 bottom-0 w-5 h-5" style={{ position: "relative", marginLeft: -24, alignSelf: "flex-end", marginRight: 3 }}>
                            {isLastInCluster && (
                              contact.photo
                                ? <img src={contact.photo} alt="" className="w-5 h-5 rounded-full object-cover" />
                                : <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center text-white text-[8px] font-bold">{contact.name?.[0]?.toUpperCase() ?? "?"}</div>
                            )}
                          </div>
                        )}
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
                                  style={{ backgroundColor: isMine ? color : "var(--feed-bg)", borderTopRightRadius: isMine ? 3 : 12, borderTopLeftRadius: !isMine ? 3 : 12 }}
                                >
                                  <div className={`grid overflow-hidden rounded-[11px] ${isGroup ? "grid-cols-2" : "grid-cols-1"}`} style={{ width: 170 }}>
                                    {mediaUrls.map((url, idx) => (
                                      <div key={idx} className="relative overflow-hidden cursor-pointer" style={{ height: isGroup ? 100 : 210 }}
                                        onClick={(e) => { e.stopPropagation(); setViewingImages({ urls: mediaUrls, index: idx }); }}
                                      >
                                        <img src={url} alt="" className="absolute inset-0 h-full w-full object-cover" />
                                      </div>
                                    ))}
                                  </div>
                                  <div className="absolute bottom-1 right-1.5 bg-black/50 rounded-full px-1 py-0.5">
                                    <span className="text-[8px] text-white/90">{timeLabel(toDate(msg.timestamp))}</span>
                                  </div>
                                </div>
                              );
                            }

                            if (msg.messageType === "video" && videoUrl) {
                              return (
                                <div
                                  className="rounded-xl overflow-hidden p-[1px] relative"
                                  style={{ backgroundColor: isMine ? color : "var(--feed-bg)", borderTopRightRadius: isMine ? 3 : 12, borderTopLeftRadius: !isMine ? 3 : 12 }}
                                >
                                  <VideoThumb src={videoUrl} width={170} maxHeight={210} borderRadius="11px" onPlay={() => setViewingVideo(videoUrl)} />
                                  <div className="absolute bottom-1 right-1.5 bg-black/50 rounded-full px-1 py-0.5 z-10 pointer-events-none">
                                    <span className="text-[8px] text-white/90">{timeLabel(toDate(msg.timestamp))}</span>
                                  </div>
                                </div>
                              );
                            }

                            return (
                              <div
                                className="rounded-xl overflow-hidden p-[1px] relative"
                                style={{ backgroundColor: isMine ? color : "var(--feed-bg)", borderTopRightRadius: isMine ? 3 : 12, borderTopLeftRadius: !isMine ? 3 : 12 }}
                              >
                                <div className="flex flex-col items-center justify-center gap-1 rounded-[11px]" style={{ width: 170, height: 100, background: "var(--feed-bg)" }}>
                                  <IoImageOutline size={24} className="text-light-text" style={{ opacity: 0.5 }} />
                                  <span className="text-[9px] text-light-text">Media unavailable</span>
                                </div>
                                <div className="absolute bottom-1 right-1.5 bg-black/50 rounded-full px-1 py-0.5">
                                  <span className="text-[8px] text-white/90">{timeLabel(toDate(msg.timestamp))}</span>
                                </div>
                              </div>
                            );
                          })()
                        ) : isProductInquiry ? (
                          (() => {
                            const meta = parseMeta<ProductInquiryMeta>(msg);
                            const displayImage = (meta as any)?.postImage ?? meta?.productImage;
                            const isBuyer = thread?.productContext
                              ? myUserId !== thread.productContext.sellerId
                              : meta?.sellerId ? myUserId !== meta.sellerId : false;
                            return (
                              <div className={`w-[180px] rounded-xl overflow-hidden ${isMine ? "text-white" : "text-text"}`}
                                style={{ backgroundColor: isMine ? color : "var(--feed-bg)", borderTopRightRadius: isMine ? 3 : 12, borderTopLeftRadius: !isMine ? 3 : 12 }}>
                                {displayImage && (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={displayImage} alt="" className="w-full h-[110px] object-cover" />
                                )}
                                {meta && (
                                  <div className="flex items-center justify-between gap-1 px-1.5 pt-1 pb-0.5">
                                    <div className="min-w-0">
                                      <p className="text-[10px] font-bold truncate">{meta.productName}</p>
                                      <p className="text-[10px] text-green-300 font-bold">{formatPrice(meta.productPrice)}</p>
                                    </div>
                                    {isBuyer && meta?.productId && (
                                      <button
                                        onClick={(e) => { e.stopPropagation(); handleOpenBuyModal(meta.productId, meta.sellerId || userId); }}
                                        className="flex-shrink-0 flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-red-500 hover:bg-red-400 text-white text-[9px] font-semibold transition-colors"
                                      >
                                        <IoCartOutline size={9} />
                                        Buy
                                      </button>
                                    )}
                                  </div>
                                )}
                                <p className="text-[11px] leading-[1.4] px-1.5 pb-1"><Linkify>{msg.content}</Linkify></p>
                                <div className="text-right px-1.5 pb-0.5">
                                  <span className="text-[8px] text-light-text">{timeLabel(toDate(msg.timestamp))}</span>
                                </div>
                              </div>
                            );
                          })()
                        ) : (
                        <div className={`flex flex-col ${isMine ? "items-end" : "items-start"} max-w-[80%] min-w-0`}>
                          {msg.replySnapshot && (() => {
                            try {
                              const snap = JSON.parse(msg.replySnapshot);
                              const repliedMsg = messages.find(m => m.id === msg.replyToId);
                              const resolvedSenderId = repliedMsg?.senderId ?? snap.senderId;
                              const senderLabel = String(resolvedSenderId) === String(myUserId) ? "You" : contact?.name ?? "User";
                              return (
                                <div className="mb-0.5 rounded-lg px-1.5 py-0.5 border-l-2 border-[#6B4EFF] bg-feed-bg text-[9px] leading-tight max-w-full">
                                  <span className="font-semibold block truncate text-[#6B4EFF]">{senderLabel}</span>
                                  <span className="block truncate text-light-text">{replyPreviewText(snap.messageType, snap.content)}</span>
                                </div>
                              );
                            } catch { return null; }
                          })()}
                        <div className={`px-2 py-0.5 rounded-2xl text-[11px] leading-[1.4] overflow-hidden ${
                          isMine
                            ? "text-white rounded-br-sm"
                            : "bg-feed-bg text-text rounded-bl-sm"
                        }`} style={{ overflowWrap: "anywhere", wordBreak: "break-word", ...(isMine ? { background: color } : {}) }}>
                          {msg.messageType === "voice" ? (
                            <MiniVoicePlayer src={msg.content} duration={msg.duration || 0} isMine={isMine} color={color} />
                          ) : msg.messageType === "payment_receipt" ? (
                            (() => {
                              const meta = parseMeta<ReceiptMeta>(msg);
                              if (!meta) return <span>{msg.content}</span>;
                              const isBuyer = thread?.productContext ? myUserId !== thread.productContext.sellerId : true;
                              return (
                                <div className="p-1.5 rounded bg-black/20 border border-green-600/30">
                                  <div className="flex items-center gap-1 mb-1">
                                    <IoShieldCheckmarkOutline size={12} className="text-green-400" />
                                    <span className="text-[9px] font-semibold text-green-400">Payment Held in Escrow</span>
                                  </div>
                                  <div className="flex items-center gap-1.5 mb-1">
                                    {meta.productImage && (
                                      <img src={meta.productImage} alt="" className="w-6 h-6 rounded object-cover" />
                                    )}
                                    <span className="text-[9px] font-semibold truncate">{(meta as any).variantLabel ? `${meta.productName} (${(meta as any).variantLabel})` : meta.productName}{(meta as any).quantity > 1 ? ` × ${(meta as any).quantity}` : ""}</span>
                                  </div>
                                  <p className="text-[11px] font-bold text-green-300">{formatPrice(meta.amount)}</p>
                                  <p className="text-[8px] opacity-60 mt-0.5">Order #{meta.orderId.slice(0, 8)}</p>
                                  <p className="text-[8px] opacity-70 mt-0.5">Funds held safely — released when delivery is confirmed</p>
                                  {isBuyer && (
                                    <div className="flex gap-1 mt-1.5">
                                      <button onClick={() => handleConfirmDelivery(meta.orderId)} className="flex-1 text-[8px] px-1.5 py-0.5 rounded bg-green-600 hover:bg-green-500 text-white font-semibold">
                                        Confirm Delivery
                                      </button>
                                      <button onClick={() => handleDispute(meta.orderId)} className="flex-1 text-[8px] px-1.5 py-0.5 rounded bg-red-600/70 hover:bg-red-500 text-white font-semibold">
                                        Dispute
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })()
                          ) : msg.messageType === "escrow_update" ? (
                            (() => {
                              const meta = parseMeta<EscrowMeta>(msg);
                              if (!meta) return <span>{msg.content}</span>;
                              const isReleased = meta.escrowEvent === "released";
                              const isDisputed = meta.escrowEvent === "disputed";
                              const isRefunded = meta.escrowEvent === "refunded";
                              const borderColor = isReleased ? "border-green-600/30" : isDisputed ? "border-yellow-600/30" : isRefunded ? "border-red-600/30" : "border-border";
                              const textColor = isReleased ? "text-green-400" : isDisputed ? "text-yellow-400" : isRefunded ? "text-red-400" : "text-light-text";
                              const label = isReleased ? "Funds Released" : isDisputed ? "Dispute Opened" : isRefunded ? "Order Refunded" : "Escrow Update";
                              return (
                                <div className={`p-1.5 rounded bg-black/20 border ${borderColor}`}>
                                  <div className="flex items-center gap-1 mb-1">
                                    {isReleased ? <IoCheckmarkCircle size={12} className={textColor} /> : <IoAlertCircleOutline size={12} className={textColor} />}
                                    <span className={`text-[9px] font-semibold ${textColor}`}>{label}</span>
                                  </div>
                                  <span className="text-[9px] font-semibold truncate">{meta.productName}</span>
                                  <p className={`text-[11px] font-bold ${textColor}`}>{formatPrice(meta.amount)}</p>
                                  <p className="text-[8px] opacity-60 mt-0.5">Order #{meta.orderId.slice(0, 8)}</p>
                                </div>
                              );
                            })()
                          ) : (
                            <>
                              <Linkify>{msg.content}</Linkify>
                              {extractFirstUrl(msg.content) && <LinkPreview url={extractFirstUrl(msg.content)!} />}
                            </>
                          )}
                          {msg.status === "failed" && (
                            <span className="block text-[8px] text-red-400">Not connected</span>
                          )}
                        </div>
                        </div>
                        )}
                        <button
                          onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setCtxMenu({ x: isMine ? r.left : r.right, y: r.top, msg }); }}
                          className={`opacity-0 group-hover/msg:opacity-100 transition-opacity flex-shrink-0 p-1 rounded-full hover:bg-feed-bg text-light-text ${isMine ? "order-first mr-1" : "order-last ml-1"}`}
                        >
                          <IoEllipsisHorizontal size={13} />
                        </button>
                      </div>
                      );
                    })}
                    <p className={`text-[8px] text-light-text mt-0.5 ${isMine ? "text-right pr-1" : "pl-1"}`}>
                      {cluster.time}
                      {isMine && cluster.messages[cluster.messages.length - 1]?.status === "read" && (
                        <span className="ml-1 text-[#6B4EFF] font-medium">Seen</span>
                      )}
                    </p>
                  </div>
                );
              })}
            </div>
          ))}
          {isTyping && (
            <div className="flex justify-start">
              <div className="px-2 py-1 rounded-2xl bg-feed-bg rounded-bl-sm">
                <div className="flex gap-1">
                  <span className="w-1 h-1 rounded-full bg-light-text animate-bounce [animation-delay:0ms]" />
                  <span className="w-1 h-1 rounded-full bg-light-text animate-bounce [animation-delay:150ms]" />
                  <span className="w-1 h-1 rounded-full bg-light-text animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Media preview */}
      {mediaPreviews.length > 0 && (
        <div className="px-2 py-1.5 border-t border-border bg-background">
          <div className="flex items-center gap-1.5 flex-wrap mb-1.5">
            {mediaPreviews.map((p, i) => (
              <div key={i} className="relative flex-shrink-0">
                <img src={p.url} alt="Preview" className="h-12 w-12 rounded-md object-cover" />
                <button
                  onClick={() => {
                    URL.revokeObjectURL(p.url);
                    setMediaPreviews((prev) => prev.filter((_, j) => j !== i));
                  }}
                  className="absolute -top-1 -right-1 text-light-text hover:text-text"
                >
                  <IoCloseCircle size={14} />
                </button>
              </div>
            ))}
          </div>
          <div className="flex justify-end">
            <button
              onClick={handleSendMedia}
              disabled={uploading}
              className="flex items-center gap-1.5 px-3 py-1 rounded-full text-white text-[11px] font-semibold transition-opacity disabled:opacity-50"
              style={{ background: color }}
            >
              <IoSend size={11} />
              {uploading ? "Sending…" : `Send ${mediaPreviews.length > 1 ? `(${mediaPreviews.length})` : ""}`}
            </button>
          </div>
        </div>
      )}

      {/* Emoji picker */}
      {showEmoji && (
        <div ref={emojiRef} className="absolute bottom-12 left-0 z-50">
          <EmojiPicker
            data={emojiData}
            onEmojiSelect={onEmojiSelect}
            theme="dark"
            previewPosition="none"
            skinTonePosition="none"
            perLine={7}
            emojiSize={18}
            emojiButtonSize={28}
            maxFrequentRows={2}
          />
        </div>
      )}

      {/* Reply-to bar */}
      {replyTo && (
        <div className="flex items-center gap-1.5 px-2 py-1 border-t border-border bg-background shrink-0">
          <div className="flex-1 min-w-0 border-l-2 border-[#6B4EFF] pl-1.5">
            <p className="text-[9px] font-semibold text-[#6B4EFF] truncate">
              {replyTo.senderId === myUserId ? "You" : contact?.name ?? "User"}
            </p>
            <p className="text-[9px] text-light-text truncate">
              {replyPreviewText(replyTo.messageType, replyTo.content)}
            </p>
          </div>
          <button onClick={() => setReplyTo(null)} className="p-0.5 text-light-text hover:text-text">
            <IoClose size={12} />
          </button>
        </div>
      )}

      {/* Input */}
      <div className="flex items-center gap-1 px-2 py-1.5 border-t border-border bg-background shrink-0">
        <button onClick={() => setShowEmoji((p) => !p)} className="p-1 text-light-text hover:text-text transition-colors">
          <IoHappyOutline size={16} />
        </button>
        <button onClick={() => fileRef.current?.click()} className="p-1 text-light-text hover:text-text transition-colors">
          <IoImageOutline size={16} />
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handleFileSelect} />
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(e) => handleTyping(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
          placeholder="Write a message..."
          className="flex-1 bg-feed-bg text-text text-[11px] px-2.5 py-1 rounded-full outline-none placeholder:text-light-text border border-transparent focus:border-[#6B4EFF]/50"
        />
        <button
          onClick={handleSend}
          disabled={!text.trim() || uploading}
          className="p-1 rounded-full hover:bg-feed-bg disabled:text-light-text transition-colors"
          style={{ color: text.trim() ? color : undefined }}
        >
          <IoSend size={12} />
        </button>
      </div>
      {/* Context menu */}
      {ctxMenu && (
        <div ref={ctxRef} className="fixed z-[200] whitespace-nowrap rounded-lg bg-background border border-border shadow-2xl py-1 text-[11px]"
          style={{ left: Math.min(ctxMenu.x, window.innerWidth - 170), top: Math.max(ctxMenu.y - 10, 8), transform: "translateY(-100%)" }}>
          {(ctxMenu.msg.messageType === "text" || !ctxMenu.msg.content.startsWith("http")) && (
            <button onClick={handleCopy} className="flex w-full items-center gap-2 px-3 py-1.5 text-text hover:bg-feed-bg">
              <IoCopyOutline size={13} className="shrink-0" /> Copy
            </button>
          )}
          <button onClick={handleReply} className="flex w-full items-center gap-2 px-3 py-1.5 text-text hover:bg-feed-bg">
            <IoArrowUndoOutline size={13} className="shrink-0" /> Reply
          </button>
          <button onClick={handleForward} className="flex w-full items-center gap-2 px-3 py-1.5 text-text hover:bg-feed-bg">
            <IoArrowRedoOutline size={13} className="shrink-0" /> Forward
          </button>
          <button onClick={handleDelete} className="flex w-full items-center gap-2 px-3 py-1.5 text-red-400 hover:bg-feed-bg">
            <IoTrashOutline size={13} className="shrink-0" /> Delete
          </button>
          {ctxMenu.msg.senderId === myUserId && (
            <button onClick={handleDeleteEverywhere} className="flex w-full items-center gap-2 px-3 py-1.5 text-red-400 hover:bg-feed-bg">
              <IoTrashOutline size={13} className="shrink-0" /> Delete Everywhere
            </button>
          )}
        </div>
      )}

      {viewingVideo && (
        <VideoModal src={viewingVideo} onClose={() => setViewingVideo(null)} />
      )}

      {viewingImages && (
        <div className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center cursor-pointer" onClick={() => setViewingImages(null)}>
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
          <div className="bg-background border border-border rounded-xl w-[260px] max-h-[320px] overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-3 py-2 border-b border-border">
              <span className="text-[12px] font-bold text-text">Forward to</span>
              <button onClick={() => setForwardMsg(null)} className="text-light-text hover:text-text"><IoClose size={16} /></button>
            </div>
            <div className="overflow-y-auto max-h-[260px] py-1">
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
                      ? <img src={t.contact.photo} alt="" className="w-7 h-7 rounded-full object-cover flex-shrink-0" />
                      : <div className="w-7 h-7 rounded-full bg-primary/20 flex items-center justify-center text-[10px] font-bold text-text flex-shrink-0">{t.contact.name?.[0]?.toUpperCase() ?? "?"}</div>
                    }
                    <span className="text-[11px] font-semibold text-text truncate">{t.contact.name}</span>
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
