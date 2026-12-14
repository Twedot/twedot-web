"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  IoCloseOutline,
  IoImageOutline,
  IoVideocamOutline,
  IoTextOutline,
  IoAtOutline,
  IoGlobeOutline,
  IoRadioOutline,
  IoCheckmarkCircle,
  IoPersonOutline,
  IoAddOutline,
  IoTrashOutline,
  IoPlayCircle,
  IoChatbubbleOutline,
  IoChatbubble,
  IoPlay,
  IoPause,
  IoVolumeHigh,
  IoVolumeMute,
  IoExpand,
  IoPricetagOutline,
  IoLocationOutline,
  IoChevronDown,
} from "react-icons/io5";
import { useAuth } from "@/lib/AuthContext";
import { apiPost, apiUploadFile } from "@/lib/api";
import { uploadStore } from "@/lib/uploadStore";
import LocationAutocomplete from "@/components/LocationAutocomplete";

type Mode = "text" | "image" | "video";
type MediaItem = { file: File; preview: string; thumb: string; type: "image" | "video" };

function grabVideoThumb(url: string): Promise<string> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.src = url;
    let resolved = false;
    const done = (val: string) => { if (!resolved) { resolved = true; resolve(val); } };
    video.addEventListener("loadeddata", () => {
      video.currentTime = 0.1;
    });
    video.addEventListener("seeked", () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = video.videoWidth || 320;
        canvas.height = video.videoHeight || 240;
        canvas.getContext("2d")!.drawImage(video, 0, 0);
        done(canvas.toDataURL("image/jpeg", 0.7));
      } catch {
        done(url);
      }
    });
    video.addEventListener("error", () => done(url));
    setTimeout(() => done(url), 4000);
  });
}

function fmt(s: number) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function VideoPreview({ src, poster }: { src: string; poster?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [showControls, setShowControls] = useState(true);
  const [flash, setFlash] = useState<"play" | "pause" | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  function handleVideoClick() {
    const el = ref.current;
    if (!el) return;
    if (el.paused) { el.play(); setPlaying(true); triggerFlash("play"); }
    else { el.pause(); setPlaying(false); triggerFlash("pause"); }
    revealControls();
  }

  function toggleMute(e: React.MouseEvent) {
    e.stopPropagation();
    const el = ref.current;
    if (!el) return;
    el.muted = !el.muted;
    setMuted(el.muted);
  }

  function handleSeek(e: React.MouseEvent<HTMLDivElement>) {
    e.stopPropagation();
    const el = ref.current;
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

  const controlsVisible = showControls || !playing;

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-hidden rounded-2xl bg-black cursor-pointer"
      onClick={handleVideoClick}
      onMouseMove={revealControls}
      onMouseEnter={revealControls}
      onMouseLeave={() => { if (hideTimer.current) clearTimeout(hideTimer.current); setShowControls(false); }}
    >
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={ref}
        key={src}
        src={src}
        poster={poster}
        muted={muted}
        playsInline
        className="w-full max-h-[400px] rounded-2xl block"
        onTimeUpdate={() => {
          const el = ref.current;
          if (!el || !el.duration) return;
          setCur(el.currentTime);
          setProgress((el.currentTime / el.duration) * 100);
        }}
        onLoadedMetadata={() => { if (ref.current) setDur(ref.current.duration); }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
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
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/40 backdrop-blur-sm">
            {flash === "play" ? <IoPlay size={28} className="ml-1 text-white" /> : <IoPause size={28} className="text-white" />}
          </div>
        </div>
      )}

      {/* Controls bar */}
      <div
        className={`absolute bottom-0 left-0 right-0 transition-opacity duration-300 ${controlsVisible ? "opacity-100" : "opacity-0"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-t from-black/80 via-black/50 to-transparent px-3 pt-10 pb-2.5 rounded-b-2xl">
          {/* Progress bar */}
          <div
            className="mb-2.5 h-[3px] cursor-pointer rounded-full bg-white/30 hover:h-1.5 transition-all duration-150"
            onClick={handleSeek}
          >
            <div className="h-full rounded-full bg-white transition-[width]" style={{ width: `${progress}%` }} />
          </div>
          {/* Controls row */}
          <div className="flex items-center gap-2.5">
            <button onClick={(e) => { e.stopPropagation(); handleVideoClick(); }} className="text-white hover:opacity-70 transition-opacity">
              {playing ? <IoPause size={16} /> : <IoPlay size={16} className="ml-0.5" />}
            </button>
            <span className="select-none text-[11px] font-medium tabular-nums text-white/80">
              {fmt(cur)} / {fmt(dur)}
            </span>
            <div className="flex-1" />
            <button onClick={toggleMute} className="text-white hover:opacity-70 transition-opacity">
              {muted ? <IoVolumeMute size={16} /> : <IoVolumeHigh size={16} />}
            </button>
            <button onClick={handleFullscreen} className="text-white hover:opacity-70 transition-opacity hidden sm:block">
              <IoExpand size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function generateId() {
  return (typeof crypto !== "undefined" && crypto.randomUUID)
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
}

export default function CreatePostPage() {
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();

  const [mode, setMode] = useState<Mode>("text");
  const [textContent, setTextContent] = useState("");
  const [caption, setCaption] = useState("");
  const [allowComments, setAllowComments] = useState(true);

  // Multi-item media state — mirrors the mobile's selectedMedia array
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);

  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Commerce — "Sell this item"
  const [isSelling, setIsSelling] = useState(false);
  const [productName, setProductName] = useState("");
  const [productDesc, setProductDesc] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const formatNaira = (v: string) => {
    const digits = v.replace(/[^0-9]/g, "");
    if (!digits) return "";
    return Number(digits).toLocaleString("en-NG");
  };
  const rawPrice = (v: string) => v.replace(/,/g, "");
  const [productQty, setProductQty] = useState("1");
  const [productCondition, setProductCondition] = useState<"new" | "used">("new");
  const [productCategory, setProductCategory] = useState("other");
  const [deliveryAvailable, setDeliveryAvailable] = useState(false);
  const [pickupAvailable, setPickupAvailable] = useState(true);
  const [productLocation, setProductLocation] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pickingRef = useRef(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace("/login");
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [textContent]);

  const addFiles = useCallback(async (files: FileList | File[]) => {
    const arr = Array.from(files).slice(0, 10);
    const items: MediaItem[] = arr.map((f) => {
      const preview = URL.createObjectURL(f);
      const isVideo = f.type.startsWith("video/");
      return { file: f, preview, thumb: preview, type: isVideo ? "video" as const : "image" as const };
    });
    setMediaItems((prev) => [...prev, ...items].slice(0, 10));
    if (arr[0]) setMode(arr[0].type.startsWith("video/") ? "video" : "image");
    for (const item of items) {
      if (item.type === "video") {
        const thumb = await grabVideoThumb(item.preview);
        if (thumb !== item.preview) {
          setMediaItems((prev) => prev.map((m) => m.preview === item.preview ? { ...m, thumb } : m));
        }
      }
    }
  }, []);

  const handleInitialPick = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setMediaItems([]);
    setCurrentIndex(0);
    addFiles(files);
    e.target.value = "";
  }, [addFiles]);

  const handleAddMore = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    addFiles(files);
    // jump to the first newly added item
    setCurrentIndex((prev) => {
      // will be set after state update — handled via effect
      return prev;
    });
    e.target.value = "";
  }, [addFiles]);

  // After adding more, jump to first new item
  const prevCountRef = useRef(0);
  useEffect(() => {
    if (mediaItems.length > prevCountRef.current && prevCountRef.current > 0) {
      setCurrentIndex(prevCountRef.current);
    }
    prevCountRef.current = mediaItems.length;
  }, [mediaItems.length]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;
    setMediaItems([]);
    setCurrentIndex(0);
    addFiles(files);
  }, [addFiles]);

  const removeItem = (index: number) => {
    setMediaItems((prev) => {
      const next = prev.filter((_, i) => i !== index);
      return next;
    });
    setCurrentIndex((prev) => Math.min(prev, Math.max(0, mediaItems.length - 2)));
  };

  const current = mediaItems[currentIndex] ?? null;

  const productValid = !isSelling || (productName.trim().length > 0 && parseFloat(rawPrice(productPrice)) > 0);
  const canPost =
    !posting && productValid &&
    (mode === "text" ? textContent.trim().length > 0 : mediaItems.length > 0);

  const handlePost = () => {
    if (!canPost) return;
    setError(null);
    setPosting(true);

    // Navigate to stories immediately — upload continues in the background
    router.push("/stories");

    const productPayload = isSelling && productName.trim() && parseFloat(rawPrice(productPrice)) > 0
      ? {
          name: productName.trim(),
          description: productDesc.trim() || undefined,
          price: parseFloat(rawPrice(productPrice)),
          quantity: parseInt(productQty, 10) || 1,
          condition: productCondition,
          category: productCategory,
          deliveryAvailable,
          pickupAvailable,
          locationLabel: productLocation.trim() || undefined,
          imageUrls: mediaItems.map((m) => m.preview),
        }
      : undefined;

    if (mode === "text") {
      uploadStore.set({ total: 1, done: 0, failed: false, label: "text" });
      apiPost("/status/", {
        type: "text",
        content: textContent.trim(),
        isPrivate: false,
        allowComments,
      })
        .then(() => {
          uploadStore.set({ total: 1, done: 1, failed: false, label: "text" });
          setTimeout(() => uploadStore.set(null), 2500);
        })
        .catch(() => {
          uploadStore.set({ total: 1, done: 0, failed: true, label: "text" });
          setTimeout(() => uploadStore.set(null), 3000);
        });
      return;
    }

    // Media upload — fire each item sequentially in the background
    const items = [...mediaItems];
    const groupId = items.length > 1 ? generateId() : undefined;
    uploadStore.set({ total: items.length, done: 0, failed: false, label: "media" });

    (async () => {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        try {
          const fd = new FormData();
          fd.append("file", item.file);
          fd.append("fileName", item.file.name);
          fd.append("mimeType", item.file.type);
          fd.append("clientStatusId", generateId());
          fd.append("statusType", item.type);
          fd.append("caption", caption.trim());
          fd.append("isPrivate", "false");
          fd.append("allowComments", allowComments ? "true" : "false");
          if (groupId) fd.append("groupId", groupId);
          if (productPayload) fd.append("productJson", JSON.stringify(productPayload));
          await apiUploadFile("/media/upload/direct", fd, (pct) => {
            uploadStore.set({ total: items.length, done: i, failed: false, label: "media", progress: pct });
          });
          uploadStore.set({ total: items.length, done: i + 1, failed: false, label: "media", progress: 0 });
        } catch {
          uploadStore.set({ total: items.length, done: i, failed: true, label: "media" });
          setTimeout(() => uploadStore.set(null), 3000);
          return;
        }
      }
      setTimeout(() => uploadStore.set(null), 2500);
    })();
  };

  if (isLoading || !user) return null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">

      {/* Header */}
      <div className="mb-6 flex items-center gap-3">
        <button
          onClick={() => router.back()}
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-light-text hover:bg-feed-bg transition-colors"
        >
          <IoCloseOutline size={20} />
        </button>
        <h1 className="text-[16px] font-bold text-text">Create Story</h1>
      </div>

      {/* Mode switcher */}
      <div className="mb-5 flex flex-wrap gap-1.5">
        {(["text", "image", "video"] as Mode[]).map((m) => (
          <button
            key={m}
            onClick={() => { setMode(m); if (m === "text") setIsSelling(false); }}
            className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] sm:gap-1.5 sm:px-4 sm:py-2 sm:text-[12px] font-semibold transition-colors ${
              mode === m ? "bg-primary text-black" : "bg-feed-bg text-light-text hover:text-text"
            }`}
          >
            {m === "text" ? <IoTextOutline size={13} /> : m === "image" ? <IoImageOutline size={13} /> : <IoVideocamOutline size={13} />}
            {m.charAt(0).toUpperCase() + m.slice(1)}
          </button>
        ))}
        <button
          onClick={() => router.push("/live/broadcast")}
          className="flex items-center gap-1 rounded-full bg-red-500/10 px-3 py-1.5 text-[11px] sm:gap-1.5 sm:px-4 sm:py-2 sm:text-[12px] font-semibold text-red-500 hover:bg-red-500/20 transition-colors"
        >
          <IoRadioOutline size={13} />
          Go Live
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-lg bg-red-50 px-4 py-2.5 text-[13px] text-red-600">{error}</div>
      )}

      {/* ── TEXT MODE ── */}
      {mode === "text" && (
        <div className="flex flex-col gap-4">
          <div className="flex gap-3">
            {user.profile_photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.profile_photo_url} alt="" className="h-10 w-10 flex-shrink-0 rounded-full object-cover" />
            ) : (
              <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-primary/10">
                <IoPersonOutline size={20} className="text-[#6B4EFF]" />
              </div>
            )}
            <div className="flex-1">
              <p className="mb-1 text-[13px] font-semibold text-text">{user.name ?? "You"}</p>
              <textarea
                ref={textareaRef}
                value={textContent}
                onChange={(e) => setTextContent(e.target.value.slice(0, 300))}
                placeholder="What's happening?"
                autoFocus
                rows={4}
                className="w-full resize-none bg-transparent text-[15px] leading-[1.6] text-text outline-none placeholder-light-text"
              />
            </div>
          </div>
          <div className="text-right text-[11px] text-light-text">{textContent.length}/300</div>
        </div>
      )}

      {/* ── IMAGE / VIDEO MODE ── */}
      {(mode === "image" || mode === "video") && (
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept={mode === "image" ? "image/*" : "video/*"}
            multiple={mode === "image"}
            onChange={(e) => { pickingRef.current = false; handleInitialPick(e); }}
            onClick={(e) => e.stopPropagation()}
            style={{ position: "absolute", width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
          />
          {mediaItems.length === 0 ? (
            /* Empty drop zone */
            <div
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              onClick={() => {
                if (pickingRef.current) return;
                pickingRef.current = true;
                fileInputRef.current?.click();
                setTimeout(() => { pickingRef.current = false; }, 1000);
              }}
              className="flex min-h-[300px] cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-border bg-feed-bg hover:bg-border/30 transition-colors"
            >
              {mode === "image" ? (
                <IoImageOutline size={44} className="text-light-text" />
              ) : (
                <IoVideocamOutline size={44} className="text-light-text" />
              )}
              <p className="text-[14px] font-semibold text-text">
                {mode === "image" ? "Pick images" : "Pick a video"}
              </p>
              <p className="text-[12px] text-light-text">Click to browse · drag & drop · up to 10 files</p>
            </div>
          ) : (
            /* Preview + horizontal thumbnail strip below */
            <div className="flex flex-col gap-3">
              {/* Main preview — full width, aspect-ratio preserved */}
              <div className="relative w-full overflow-hidden rounded-2xl">
                {current?.type === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={current.preview}
                    alt=""
                    className="w-full max-h-[400px] object-cover rounded-2xl"
                  />
                ) : current?.type === "video" ? (
                  <VideoPreview src={current.preview} poster={current.thumb} />
                ) : null}

                <span className="absolute bottom-2.5 left-3 text-[11px] font-bold text-white drop-shadow">
                  Cover
                </span>

                <button
                  onClick={() => removeItem(currentIndex)}
                  className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/75 transition-colors"
                >
                  <IoTrashOutline size={15} />
                </button>
              </div>

              {/* Horizontal thumbnail strip — scrolls if needed, no height impact */}
              <div className="no-scrollbar flex gap-2 overflow-x-auto">
                {mediaItems.map((item, i) => (
                  <button
                    key={item.preview}
                    onClick={() => setCurrentIndex(i)}
                    className="relative h-[60px] w-[60px] flex-shrink-0 overflow-hidden rounded-xl bg-black"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.thumb}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                    {item.type === "video" && (
                      <IoPlayCircle size={14} className="absolute bottom-1 right-1 text-white drop-shadow" />
                    )}
                    {i === currentIndex && mediaItems.length > 1 && (
                      <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary">
                        <IoCheckmarkCircle size={10} className="text-white" />
                      </span>
                    )}
                  </button>
                ))}

                {/* Add More tile */}
                {mediaItems.length < 10 && (
                  <button
                    onClick={() => addMoreRef.current?.click()}
                    className="flex h-[60px] w-[60px] flex-shrink-0 items-center justify-center rounded-xl border border-dashed border-border bg-feed-bg hover:bg-border/40 transition-colors"
                  >
                    <IoAddOutline size={20} className="text-light-text" />
                  </button>
                )}
                <input
                  ref={addMoreRef}
                  type="file"
                  accept="image/*,video/*"
                  multiple
                  onChange={handleAddMore}
                  className="hidden"
                />
              </div>

              {/* Caption */}
              <textarea
                value={caption}
                onChange={(e) => {
                  setCaption(e.target.value.slice(0, 500));
                  e.target.style.height = "auto";
                  e.target.style.height = e.target.scrollHeight + "px";
                }}
                placeholder="Add a caption…"
                rows={2}
                className="w-full resize-none overflow-hidden rounded-xl bg-feed-bg px-3 py-2.5 text-[14px] text-text outline-none placeholder-light-text"
              />
            </div>
          )}
        </>
      )}

      {/* Sell this item toggle + form — only for image/video posts */}
      {(mode === "image" || mode === "video") && <div className="mt-5 border-t border-border pt-4">
        <button
          onClick={() => setIsSelling((v) => !v)}
          className="flex w-full items-center gap-2 text-[13px] font-semibold text-text transition-colors"
        >
          <IoPricetagOutline size={16} className={isSelling ? "text-[#6B4EFF]" : "text-light-text"} />
          Sell this item
          <span className={`relative ml-auto inline-flex h-5 w-9 flex-shrink-0 rounded-full transition-colors ${isSelling ? "bg-primary" : "bg-border"}`}>
            <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${isSelling ? "translate-x-4" : "translate-x-0.5"}`} />
          </span>
        </button>

        {isSelling && (
          <div className="mt-4 flex flex-col gap-3">
            <input
              type="text"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="Product name *"
              className="w-full rounded-xl bg-feed-bg px-3 py-2.5 text-[13px] text-text outline-none placeholder-light-text border border-transparent focus:border-primary/50"
            />
            <textarea
              value={productDesc}
              onChange={(e) => setProductDesc(e.target.value.slice(0, 500))}
              placeholder="Product description"
              rows={2}
              className="w-full resize-none rounded-xl bg-feed-bg px-3 py-2.5 text-[13px] text-text outline-none placeholder-light-text border border-transparent focus:border-primary/50"
            />
            <div className="flex gap-3">
              <div className="flex-1">
                <label className="mb-1 block text-[11px] font-medium text-light-text">Price *</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[13px] text-light-text pointer-events-none">₦</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={productPrice}
                    onChange={(e) => setProductPrice(formatNaira(e.target.value))}
                    placeholder="0"
                    className="w-full rounded-xl bg-feed-bg pl-7 pr-3 py-2.5 text-[13px] text-text outline-none placeholder-light-text border border-transparent focus:border-primary/50"
                  />
                </div>
              </div>
              <div className="w-24">
                <label className="mb-1 block text-[11px] font-medium text-light-text">Qty</label>
                <input
                  type="number"
                  value={productQty}
                  onChange={(e) => setProductQty(e.target.value)}
                  min="1"
                  className="w-full rounded-xl bg-feed-bg px-3 py-2.5 text-[13px] text-text outline-none placeholder-light-text border border-transparent focus:border-primary/50"
                />
              </div>
            </div>

            <div className="flex gap-3">
              <div className="flex-1">
                <label className="mb-1 block text-[11px] font-medium text-light-text">Condition</label>
                <div className="flex gap-2">
                  {(["new", "used"] as const).map((c) => (
                    <button
                      key={c}
                      onClick={() => setProductCondition(c)}
                      className={`flex-1 rounded-lg py-2 text-[12px] font-semibold transition-colors ${
                        productCondition === c ? "bg-primary text-black" : "bg-feed-bg text-light-text hover:text-text"
                      }`}
                    >
                      {c === "new" ? "New" : "Used"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex-1">
                <label className="mb-1 block text-[11px] font-medium text-light-text">Category</label>
                <select
                  value={productCategory}
                  onChange={(e) => setProductCategory(e.target.value)}
                  className="w-full rounded-xl bg-feed-bg px-3 py-2.5 text-[12px] text-text outline-none border border-transparent focus:border-primary/50"
                >
                  <option value="electronics">Electronics</option>
                  <option value="fashion">Fashion</option>
                  <option value="home">Home & Garden</option>
                  <option value="vehicles">Vehicles</option>
                  <option value="phones">Phones & Tablets</option>
                  <option value="computing">Computing</option>
                  <option value="health">Health & Beauty</option>
                  <option value="sports">Sports</option>
                  <option value="food">Food & Drinks</option>
                  <option value="services">Services</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <div className="flex gap-4">
              <button
                onClick={() => setDeliveryAvailable((v) => !v)}
                className="flex items-center gap-1.5 text-[12px] font-normal text-light-text"
              >
                <span className={`relative inline-flex h-4 w-7 flex-shrink-0 rounded-full transition-colors ${deliveryAvailable ? "bg-primary" : "bg-border"}`}>
                  <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-transform ${deliveryAvailable ? "translate-x-3.5" : "translate-x-0.5"}`} />
                </span>
                Delivery
              </button>
              <button
                onClick={() => setPickupAvailable((v) => !v)}
                className="flex items-center gap-1.5 text-[12px] font-normal text-light-text"
              >
                <span className={`relative inline-flex h-4 w-7 flex-shrink-0 rounded-full transition-colors ${pickupAvailable ? "bg-primary" : "bg-border"}`}>
                  <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-transform ${pickupAvailable ? "translate-x-3.5" : "translate-x-0.5"}`} />
                </span>
                Pickup
              </button>
            </div>

            <LocationAutocomplete
              value={productLocation}
              onChange={(loc) => setProductLocation(loc.address)}
              onTextChange={(text) => setProductLocation(text)}
              placeholder="Location (e.g. Lagos, Ikeja)"
            />
          </div>
        )}
      </div>}

      {/* Actions — two rows, same text-light-text style, no borders */}
      <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4">
        {/* Row 1: quick insert */}
        <div className="flex items-center gap-4">
          <button
            onClick={() => mode === "text" ? setTextContent((t) => `${t}#`) : setCaption((c) => `${c}#`)}
            className="flex items-center gap-1 text-[12px] font-bold text-light-text hover:text-[#6B4EFF] transition-colors"
          >
            <span className="text-[13px] font-bold leading-none">#</span>
            Hashtag
          </button>
          <button
            onClick={() => mode === "text" ? setTextContent((t) => `${t}@`) : setCaption((c) => `${c}@`)}
            className="flex items-center gap-1 text-[12px] font-bold text-light-text hover:text-[#6B4EFF] transition-colors"
          >
            <IoAtOutline size={12} />
            Mention
          </button>
        </div>

        {/* Row 2: Public then Comments stacked */}
        <div className="flex flex-col gap-2">
          <span className="flex items-center gap-1.5 text-[12px] font-normal text-light-text">
            <IoGlobeOutline size={13} />
            Public · Everyone can see
          </span>

          <button
            onClick={() => setAllowComments((v) => !v)}
            className="flex items-center gap-2 text-[12px] font-normal text-light-text transition-colors"
          >
            {allowComments ? <IoChatbubble size={13} /> : <IoChatbubbleOutline size={13} />}
            Allow Comments
            <span className={`relative inline-flex h-4 w-7 flex-shrink-0 rounded-full transition-colors ${allowComments ? "bg-primary" : "bg-border"}`}>
              <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white shadow transition-transform ${allowComments ? "translate-x-3.5" : "translate-x-0.5"}`} />
            </span>
          </button>
        </div>
      </div>

      {/* Draft + Post row */}
      <div className="mt-4 flex items-center justify-end gap-2 pb-10">
        <button
          onClick={() => router.back()}
          className="rounded-full border border-border px-5 py-2 text-[13px] font-semibold text-text hover:bg-feed-bg transition-colors"
        >
          Draft
        </button>
        <button
          onClick={handlePost}
          disabled={!canPost}
          className="flex items-center gap-1.5 rounded-full bg-primary px-6 py-2 text-[13px] font-bold text-black disabled:opacity-40 hover:bg-primary/90 transition-all"
        >
          {posting ? "…" : "Post"}
        </button>
      </div>
    </div>
  );
}
