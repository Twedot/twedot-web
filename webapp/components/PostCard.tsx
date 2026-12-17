"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { ReactNode } from "react";
import {
  IoHeart,
  IoHeartOutline,
  IoChatbubbleEllipsesOutline,
  IoShareOutline,
  IoEllipsisHorizontal,
  IoBookmark,
  IoBookmarkOutline,
  IoChevronBack,
  IoChevronForward,
  IoRocketOutline,
  IoPersonRemoveOutline,
  IoPersonAddOutline,
  IoBanOutline,
  IoFlagOutline,
  IoTrashOutline,
  IoThumbsDownOutline,
  IoVolumeMuteOutline,
  IoStatsChartOutline,
  IoCodeSlashOutline,
  IoPinOutline,
  IoThumbsUpOutline,
  IoPlay,
  IoCartOutline,
} from "react-icons/io5";
import { FaRetweet } from "react-icons/fa";
import { useRouter } from "next/navigation";
import LinkText from "./LinkText";
import VideoPlayer from "./VideoPlayer";
import RankBadge from "./RankBadge";
import { useAuth } from "@/lib/AuthContext";
import { useUi } from "@/lib/UiContext";
import { useJobSocket } from "@/lib/jobSocket";
import { apiPost, apiDelete } from "@/lib/api";
import { useBookmark } from "@/lib/bookmarks";
import { postDetailStore } from "@/lib/postDetailStore";
import { videoFeedStore } from "@/lib/videoFeedStore";
import { useChatStore } from "@/lib/chatStore";
import { chatSocket } from "@/lib/chatSocket";
import { AuthStorage } from "@/lib/authStorage";
import type { StatusPost } from "@/lib/types";
import { profileUrl, postUrl } from "@/lib/url";
import { useLoginGate } from "./LoginGate";
import { feedStateStore } from "@/lib/feedStateStore";

function MediaBackdrop({ bgSrc, children, isVideo = false }: { bgSrc?: string | null; children: ReactNode; isVideo?: boolean }) {
  return (
    <div className={`relative overflow-hidden ${isVideo ? "" : "bg-zinc-900"}`}>
      {bgSrc && !isVideo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={bgSrc}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl"
        />
      )}
      <div className="relative">{children}</div>
    </div>
  );
}

function timeAgo(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const secs = Math.floor(diffMs / 1000);
  if (secs < 60) return `${Math.max(secs, 1)}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days <= 7) return `${days}d ago`;
  const d = new Date(iso);
  return `${d.getDate()}-${d.getMonth() + 1}-${d.getFullYear()}`;
}

export default function PostCard({ items, compact = false }: { items: StatusPost[]; compact?: boolean }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const head = items[0];
  const active = items[activeIndex] ?? head;

  const { user, isAuthenticated } = useAuth();
  const { notify, openPostPanel } = useUi();
  const router = useRouter();
  const { socket } = useJobSocket();
  const { requireLogin } = useLoginGate();
  const { isBookmarked, toggle: toggleBookmark } = useBookmark(active.id);
  const isOwnPost = user?.id === head.userId;
  const hasMedia = items.some((it) => it.type === "image" || it.type === "video");
  const isVideoPost = items.length === 1 && active.type === "video";
  const hasUsableThumb = (url?: string | null) => !!url && !/\.(mp4|mov|webm|avi|mkv)(\?|$)/i.test(url);

  const [isFollowing, setIsFollowing] = useState(head.isFollowingAuthor ?? false);
  const followLoadingRef = useRef(false);
  const [hidden, setHidden] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [desktopPlaying, setDesktopPlaying] = useState(false);

  const [isLiked, setIsLiked] = useState(active.isLiked ?? false);
  const [likeCount, setLikeCount] = useState(active.likeCount ?? 0);

  useEffect(() => {
    setIsLiked(active.isLiked ?? false);
    setLikeCount(active.likeCount ?? 0);
  }, [active.id, active.isLiked, active.likeCount]);

  useEffect(() => {
    if (!socket) return;
    const onUpdate = (data: { statusId: string; likeCount: number }) => {
      if (data.statusId === active.id) setLikeCount(data.likeCount);
    };
    const onAck = (data: { statusId: string; liked: boolean; likeCount: number }) => {
      if (data.statusId === active.id) {
        setIsLiked(data.liked);
        setLikeCount(data.likeCount);
      }
    };
    socket.on("status_like_update", onUpdate);
    socket.on("like_status_ack", onAck);
    return () => {
      socket.off("status_like_update", onUpdate);
      socket.off("like_status_ack", onAck);
    };
  }, [socket, active.id]);

  function handleLike(e: React.MouseEvent) {
    e.stopPropagation();
    if (!requireLogin()) return;
    if (!socket) return;
    const nowLiked = !isLiked;
    setIsLiked(nowLiked);
    setLikeCount((c) => c + (nowLiked ? 1 : -1));
    socket.emit("like_status", { statusId: active.id, statusOwnerId: active.userId });
  }

  function openDetail(e?: React.MouseEvent) {
    e?.stopPropagation();
    if (items.length > 1) postDetailStore.setGroup(items);
    postDetailStore.set(active);
    // Desktop (lg+): open side panel; mobile: navigate to post page
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      openPostPanel(items[0].id);
    } else {
      router.push(postUrl(items[0].id));
    }
  }

  function openProfile(e: React.MouseEvent) {
    e.stopPropagation();
    if (user?.id === head.userId) {
      router.push("/profile");
    } else {
      router.push(profileUrl(head.userName, head.userId));
    }
  }

  function openVideo(e: React.MouseEvent) {
    e.stopPropagation();
    if (typeof window !== "undefined" && window.innerWidth >= 640) {
      // Desktop: play inline — no navigation
      setDesktopPlaying(true);
    } else {
      // Mobile: open TikTok-style full-screen player
      videoFeedStore.open(active.id);
    }
  }

  const handleToggleFollow = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!requireLogin()) return;
    if (followLoadingRef.current) return;
    followLoadingRef.current = true;
    const wasFollowing = isFollowing;
    setIsFollowing(!wasFollowing);
    try {
      if (wasFollowing) await apiDelete(`/users/follow/${head.userId}`);
      else await apiPost(`/users/follow/${head.userId}`, {});
    } catch {
      setIsFollowing(wasFollowing);
      notify("Something went wrong. Please try again.");
    } finally {
      followLoadingRef.current = false;
    }
  }, [isFollowing, head.userId, notify]);

  async function handleNotInterested() {
    setMenuOpen(false);
    setHidden(true);
    try { await apiPost(`/status/${head.id}/hide`, {}); } catch { /* silent */ }
  }

  async function handleMoreLikeThis() {
    setMenuOpen(false);
    try {
      await apiPost(`/status/${head.id}/more-like-this`, {});
      notify("Got it — we'll show you more like this");
    } catch {
      notify("Got it — we'll show you more like this");
    }
  }

  async function handleBlock() {
    setMenuOpen(false);
    try {
      await apiPost(`/users/block/${head.userId}`, {});
      setHidden(true);
      notify(`@${head.userName} blocked`);
    } catch {
      notify("Could not block — try again");
    }
  }

  async function handleReport() {
    setMenuOpen(false);
    try {
      await apiPost(`/status/${head.id}/report`, { reason: "inappropriate" });
      notify("Post reported — thanks for the feedback");
    } catch {
      notify("Post reported");
    }
  }

  async function handleDelete() {
    setMenuOpen(false);
    try {
      await apiDelete(`/status/${head.id}`);
      setHidden(true);
      feedStateStore.removePost(head.id);
      notify("Post deleted");
    } catch {
      notify("Could not delete — try again");
    }
  }

  async function handleMute() {
    setMenuOpen(false);
    try {
      await apiPost(`/users/mute/${head.userId}`, {});
      setHidden(true);
      notify(`@${head.userName} muted`);
    } catch {
      notify("Could not mute — try again");
    }
  }

  async function handlePin() {
    setMenuOpen(false);
    try {
      await apiPost(`/status/${head.id}/pin`, {});
      notify("Post pinned to your profile");
    } catch {
      notify("Could not pin — try again");
    }
  }

  function handleEmbedPost() {
    setMenuOpen(false);
    const embedCode = `<iframe src="${window.location.origin}${postUrl(head.id)}" width="550" height="400" frameborder="0" scrolling="no"></iframe>`;
    navigator.clipboard?.writeText(embedCode).catch(() => {});
    notify("Embed code copied");
  }

  function handleViewActivity() {
    setMenuOpen(false);
    router.push(postUrl(head.id));
  }

  function handleScroll() {
    const el = scrollRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeIndex) setActiveIndex(idx);
  }

  function scrollToIndex(idx: number) {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ left: idx * el.clientWidth, behavior: "smooth" });
    setActiveIndex(idx);
  }

  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  function onCarouselPointerDown(e: React.PointerEvent) {
    pointerStart.current = { x: e.clientX, y: e.clientY };
  }
  function onCarouselPointerUp(e: React.PointerEvent, it: StatusPost) {
    if (!pointerStart.current) return;
    const dx = Math.abs(e.clientX - pointerStart.current.x);
    const dy = Math.abs(e.clientY - pointerStart.current.y);
    pointerStart.current = null;
    if (dx < 8 && dy < 8) {
      postDetailStore.setGroup(items);
      postDetailStore.set(it);
      router.push(postUrl(items[0].id));
    }
  }

  if (hidden) return null;

  return (
    <article
      id={`post-${head.id}`}
      className={`border-b border-border bg-background hover:bg-feed-bg/50 px-4 ${compact ? "py-2.5" : "py-3"}`}
    >
      {/* ── Header: avatar · name+info · Follow · ··· ── */}
      <header className="mb-2.5 flex items-start gap-2.5">
        {/* Avatar */}
        <button onClick={openProfile} className="mt-0.5 flex-shrink-0">
          {head.userPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={head.userPhoto} alt={head.userName} className="h-9 w-9 rounded-full object-cover" />
          ) : (
            <div className="h-9 w-9 rounded-full bg-zinc-300" />
          )}
        </button>

        {/* Name / rank / occupation · time */}
        <button onClick={openProfile} className="min-w-0 flex-1 text-left">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="tw-bold text-[15px] leading-tight text-text">{head.userName}</span>
            <RankBadge activityScore={head.userGlobalActivityScore ?? 0} rankVisible={head.userRankVisible} />
          </div>
          <p className="mt-0.5 text-[11px] text-light-text">
            {head.userOccupation ? `${head.userOccupation} · ` : ""}Aired: {timeAgo(head.createdAt)}
          </p>
        </button>

        {/* Follow */}
        {!isOwnPost && (
          <button
            onClick={handleToggleFollow}
            className={`mt-0.5 flex-shrink-0 rounded-full px-3.5 py-1 text-[12px] font-bold transition-colors ${
              isFollowing
                ? "border border-border text-text hover:bg-foreground/10"
                : "bg-foreground text-background hover:opacity-90"
            }`}
          >
            {isFollowing ? "Following" : "Follow"}
          </button>
        )}

        {/* Ellipsis */}
        <div className="relative mt-0.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
          <button
            onClick={() => setMenuOpen(o => !o)}
            className="flex h-7 w-7 items-center justify-center rounded-full text-light-text hover:bg-feed-bg"
          >
            <IoEllipsisHorizontal size={18} />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => { setMenuOpen(false); setConfirmDelete(false); }} />
              <div className="absolute right-0 top-8 z-20 w-[240px] overflow-hidden rounded-2xl border border-border bg-background shadow-2xl">
                {isOwnPost && (
                  <>
                    <button onClick={() => { setMenuOpen(false); router.push(`/boost/${head.id}`); }} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg transition-colors">
                      <IoRocketOutline size={16} className="text-[#6B4EFF] flex-shrink-0" />
                      <span className="truncate">Boost Post</span>
                    </button>
                    <button onClick={handlePin} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg transition-colors">
                      <IoPinOutline size={16} className="text-light-text flex-shrink-0" />
                      <span className="truncate">Pin to your profile</span>
                    </button>
                    <button onClick={handleViewActivity} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg transition-colors">
                      <IoStatsChartOutline size={16} className="text-light-text flex-shrink-0" />
                      <span className="truncate">View post activity</span>
                    </button>
                    {!confirmDelete ? (
                      <button onClick={() => setConfirmDelete(true)} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-red-500 hover:bg-feed-bg transition-colors">
                        <IoTrashOutline size={16} className="flex-shrink-0" />
                        Delete post
                      </button>
                    ) : (
                      <div className="border-t border-border px-4 py-3">
                        <p className="mb-2.5 text-[12px] text-light-text">Delete this post?</p>
                        <div className="flex gap-2">
                          <button onClick={handleDelete} className="flex-1 rounded-lg bg-red-500 py-1.5 text-[12px] font-bold text-white hover:opacity-90">Delete</button>
                          <button onClick={() => setConfirmDelete(false)} className="flex-1 rounded-lg bg-feed-bg py-1.5 text-[12px] font-bold text-text hover:bg-border/60">Cancel</button>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {!isOwnPost && (
                  <>
                    <button onClick={handleNotInterested} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg transition-colors">
                      <IoThumbsDownOutline size={16} className="text-light-text flex-shrink-0" />
                      <span className="truncate">Not interested in this post</span>
                    </button>
                    <button onClick={handleMoreLikeThis} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg transition-colors">
                      <IoThumbsUpOutline size={16} className="text-light-text flex-shrink-0" />
                      <span className="truncate">More like this</span>
                    </button>
                    <button onClick={() => { setMenuOpen(false); useChatStore.getState().openChat({ userId: head.userId, name: head.userName, photo: head.userPhoto ?? null, occupation: head.userOccupation ?? null }); }} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg transition-colors">
                      <IoChatbubbleEllipsesOutline size={16} className="text-light-text flex-shrink-0" />
                      <span className="truncate">Message @{head.userName}</span>
                    </button>
                    <button onClick={(e) => { handleToggleFollow(e); setMenuOpen(false); }} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg transition-colors">
                      {isFollowing
                        ? <IoPersonRemoveOutline size={16} className="text-light-text flex-shrink-0" />
                        : <IoPersonAddOutline size={16} className="text-light-text flex-shrink-0" />}
                      <span className="truncate">{isFollowing ? `Unfollow @${head.userName}` : `Follow @${head.userName}`}</span>
                    </button>
                    <button onClick={handleMute} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg transition-colors">
                      <IoVolumeMuteOutline size={16} className="text-light-text flex-shrink-0" />
                      <span className="truncate">Mute @{head.userName}</span>
                    </button>
                    <button onClick={handleBlock} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg transition-colors">
                      <IoBanOutline size={16} className="text-light-text flex-shrink-0" />
                      <span className="truncate">Block @{head.userName}</span>
                    </button>
                    <button onClick={handleViewActivity} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg transition-colors">
                      <IoStatsChartOutline size={16} className="text-light-text flex-shrink-0" />
                      <span className="truncate">View post activity</span>
                    </button>
                    <button onClick={handleEmbedPost} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg transition-colors">
                      <IoCodeSlashOutline size={16} className="text-light-text flex-shrink-0" />
                      <span className="truncate">Embed post</span>
                    </button>
                    <button onClick={handleReport} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-red-500 hover:bg-feed-bg transition-colors">
                      <IoFlagOutline size={16} className="flex-shrink-0" />
                      <span className="truncate">Report post</span>
                    </button>
                  </>
                )}

                <button
                  onClick={() => { setMenuOpen(false); navigator.clipboard?.writeText(window.location.origin + postUrl(head.id)).catch(() => {}); notify("Link copied"); }}
                  className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg transition-colors"
                >
                  <IoShareOutline size={16} className="text-light-text flex-shrink-0" />
                  <span className="truncate">Copy link</span>
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* ── Product card — above caption ── */}
      {head.product && (
        <div className="sm:ml-[46px] mb-2">
          <button
            onClick={() => { postDetailStore.setGroup(items); postDetailStore.set(head); router.push(postUrl(head.id)); }}
            className="w-full rounded-xl border border-border bg-feed-bg p-3 text-left transition-colors hover:bg-border/40"
          >
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="tw-bold text-[15px] text-text truncate">{head.product.name}</p>
                {head.product.description && (
                  <p className="mt-0.5 text-[12px] text-light-text line-clamp-2">{head.product.description}</p>
                )}
                <div className="mt-2 flex items-center gap-2 flex-wrap">
                  <span className="rounded-full bg-primary px-3 py-1 text-[13px] font-bold text-black">
                    ₦{Number(head.product.price).toLocaleString()}
                  </span>
                  {head.product.condition === "used" && (
                    <span className="rounded-full bg-orange-500/10 border border-orange-500/30 px-2 py-0.5 text-[10px] font-bold text-orange-600">Used</span>
                  )}
                  {head.product.availableQuantity > 0 ? (
                    <span className="text-[11px] text-light-text">{head.product.availableQuantity} available</span>
                  ) : (
                    <span className="text-[11px] font-bold text-red-500">Sold out</span>
                  )}
                </div>
              </div>
              {head.product.availableQuantity > 0 && !isOwnPost && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!requireLogin()) return;
                    const contact = {
                      userId: head.userId,
                      name: head.userName,
                      photo: head.userPhoto ?? null,
                      occupation: head.userOccupation ?? null,
                    };
                    const product = {
                      productId: head.product!.id,
                      productName: head.product!.name,
                      productPrice: head.product!.price,
                      productImage: head.product!.images?.[0]?.imageUrl,
                      postImage: head.thumbnailUrl ?? (head.type === "image" ? head.content : undefined) ?? head.product!.images?.[0]?.imageUrl,
                      sellerId: head.userId,
                      statusId: head.id,
                    };
                    useChatStore.getState().openChatWithProduct(contact, product);
                    const myUserId = AuthStorage.getProfile()?.id;
                    if (myUserId) {
                      const inquiryText = `Hi! I'm interested in "${head.product!.name}" for ₦${Number(head.product!.price).toLocaleString()}. Is it still available?`;
                      const meta = JSON.stringify({ productId: product.productId, productName: product.productName, productPrice: product.productPrice, productImage: product.productImage, postImage: product.postImage, statusId: product.statusId, sellerId: product.sellerId });
                      const clientMessageId = chatSocket.send(head.userId, inquiryText, "product_inquiry", { metadata: meta });
                      useChatStore.getState().addMessage(head.userId, {
                        id: clientMessageId ?? crypto.randomUUID(),
                        clientMessageId: clientMessageId ?? undefined,
                        senderId: myUserId,
                        recipientId: head.userId,
                        content: inquiryText,
                        messageType: "product_inquiry",
                        timestamp: Date.now(),
                        status: clientMessageId ? "sending" : "failed",
                        metadata: meta,
                      }, true);
                    }
                    if (typeof window !== "undefined" && window.innerWidth < 640) {
                      router.push(`/messages?chat=${head.userId}`);
                    }
                  }}
                  className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-[12px] font-bold text-black hover:opacity-90 transition-opacity flex-shrink-0"
                >
                  <IoCartOutline size={14} />
                  Buy
                </button>
              )}
            </div>
            <div className="mt-2 flex items-center gap-3 text-[11px] text-light-text">
              {head.product.deliveryAvailable && <span>Delivery</span>}
              {head.product.pickupAvailable && <span>Pickup</span>}
              {head.product.locationLabel && <span>{head.product.locationLabel}</span>}
              <span className="capitalize">{head.product.category}</span>
            </div>
          </button>
        </div>
      )}

      {/* ── Caption — full width on mobile, indented on desktop ── */}
      {(active.caption || active.type === "text") && (
        active.type === "text" && !hasMedia ? (
          <button onClick={() => openDetail()} className="mb-2.5 block w-full text-left sm:pl-[46px]">
            <div className="flex min-h-[280px] items-center justify-center rounded-2xl bg-black px-6 py-8 sm:min-h-[320px]">
              <p className="tw-bold whitespace-pre-wrap text-center text-[20px] leading-[28px] text-white sm:text-[22px] sm:leading-[30px]">
                <LinkText text={active.caption ?? active.content} />
              </p>
            </div>
          </button>
        ) : (
          <button onClick={() => openDetail()} className="mb-2.5 block w-full text-left sm:pl-[46px]">
            <p className="tw-bold whitespace-pre-wrap text-[15px] leading-[22px] text-text">
              <LinkText text={active.caption ?? active.content} />
            </p>
          </button>
        )
      )}

      {/* ── Media (mobile: full-width stack / desktop: with right action rail) ── */}
      {!compact && hasMedia && (
        <div className="sm:ml-[46px]">
          <div className="sm:flex sm:items-center sm:gap-3">
            {/* Media column */}
            <div className="mb-2.5 overflow-hidden rounded-xl sm:mb-0 sm:max-w-[480px]">
              {/* Single image */}
              {items.length === 1 && active.type === "image" && (
                <div className="sm:w-fit">
                  <MediaBackdrop bgSrc={active.content}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={active.content}
                      alt=""
                      className="w-full cursor-pointer object-cover max-h-[480px] sm:w-auto sm:max-h-[460px]"
                      onClick={() => openDetail()}
                    />
                  </MediaBackdrop>
                </div>
              )}

              {/* Single video */}
              {items.length === 1 && active.type === "video" && (
                desktopPlaying || !hasUsableThumb(active.thumbnailUrl) ? (
                  <VideoPlayer src={active.content} poster={hasUsableThumb(active.thumbnailUrl) ? active.thumbnailUrl! : undefined} autoPlay />
                ) : (
                  <div className="relative cursor-pointer sm:w-fit" onClick={openVideo}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={active.thumbnailUrl!} alt="" className="w-full object-cover max-h-[480px] sm:w-auto sm:max-h-[460px]" />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm">
                        <IoPlay size={28} className="ml-1 text-white" />
                      </div>
                    </div>
                  </div>
                )
              )}

              {/* Carousel */}
              {items.length > 1 && (
                <div className="relative">
                  <div ref={scrollRef} onScroll={handleScroll} className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto">
                    {items.filter((it) => it.type === "image" || it.type === "video").map((it) => (
                      <div key={it.id} className="w-full flex-shrink-0 snap-center" onPointerDown={onCarouselPointerDown} onPointerUp={(e) => onCarouselPointerUp(e, it)}>
                        <MediaBackdrop bgSrc={it.type === "image" ? it.content : it.thumbnailUrl} isVideo={it.type === "video"}>
                          {it.type === "image" ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={it.content} alt="" className="w-full object-cover" style={{ maxHeight: 480 }} />
                          ) : hasUsableThumb(it.thumbnailUrl) ? (
                            <div className="relative cursor-pointer" onClick={openVideo}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={it.thumbnailUrl!} alt="" className="w-full object-cover" style={{ maxHeight: 480 }} />
                              <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm">
                                  <IoPlay size={28} className="ml-1 text-white" />
                                </div>
                              </div>
                            </div>
                          ) : (
                            <VideoPlayer src={it.content} autoPlay />
                          )}
                        </MediaBackdrop>
                      </div>
                    ))}
                  </div>
                  {activeIndex > 0 && (
                    <button onClick={(e) => { e.stopPropagation(); scrollToIndex(activeIndex - 1); }} className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70">
                      <IoChevronBack size={18} />
                    </button>
                  )}
                  {activeIndex < items.length - 1 && (
                    <button onClick={(e) => { e.stopPropagation(); scrollToIndex(activeIndex + 1); }} className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70">
                      <IoChevronForward size={18} />
                    </button>
                  )}
                  <div className="mt-1.5 flex items-center justify-center gap-1.5">
                    {items.map((it, i) => (
                      <span key={it.id} className={`h-1.5 w-1.5 rounded-full ${i === activeIndex ? "bg-primary" : "bg-border"}`} />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Desktop: vertical action rail to the right of media */}
            <div className="hidden sm:flex sm:flex-shrink-0 sm:flex-col sm:items-center sm:gap-3">
              <div className="flex flex-col items-center gap-0.5">
                <button onClick={handleLike} className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${isLiked ? "bg-red-500/15 text-red-500" : "bg-feed-bg text-text hover:bg-red-500/10 hover:text-red-500"}`}>
                  {isLiked ? <IoHeart size={16} /> : <IoHeartOutline size={16} />}
                </button>
                <span className="text-[10px] font-bold text-light-text">{likeCount}</span>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <button onClick={(e) => { e.stopPropagation(); if (requireLogin()) openDetail(); }} className="flex h-8 w-8 items-center justify-center rounded-full bg-feed-bg text-text transition-colors hover:bg-blue-500/10 hover:text-blue-400">
                  <IoChatbubbleEllipsesOutline size={16} />
                </button>
                <span className="text-[10px] font-bold text-light-text">{active.commentCount}</span>
              </div>
              <div className="flex flex-col items-center gap-0.5">
                <button onClick={(e) => { e.stopPropagation(); if (requireLogin()) toggleBookmark(); }} className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors ${isBookmarked ? "bg-amber-500/15 text-[#D4A400]" : "bg-feed-bg text-text hover:bg-amber-500/10 hover:text-amber-400"}`}>
                  {isBookmarked ? <IoBookmark size={16} /> : <IoBookmarkOutline size={16} />}
                </button>
              </div>
              {!isOwnPost && (
                <div className="flex flex-col items-center gap-0.5">
                  <button onClick={(e) => { e.stopPropagation(); notify("Repost is coming soon"); }} className="flex h-8 w-8 items-center justify-center rounded-full bg-feed-bg text-text transition-colors hover:bg-purple-500/10 hover:text-purple-400">
                    <FaRetweet size={14} />
                  </button>
                </div>
              )}
              <div className="flex flex-col items-center gap-0.5">
                <button onClick={(e) => { e.stopPropagation(); notify("Share is coming soon"); }} className="flex h-8 w-8 items-center justify-center rounded-full bg-feed-bg text-text transition-colors hover:bg-emerald-500/10 hover:text-emerald-400">
                  <IoShareOutline size={16} />
                </button>
                <span className="text-[10px] font-bold text-light-text">Share</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Action bar — mobile: below media / desktop: below caption for text posts only ── */}
      {!compact && (
        <footer className={`flex items-center gap-1.5 pt-0.5 ${hasMedia ? "sm:hidden" : "sm:ml-[46px]"}`}>
          <button onClick={handleLike} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-bold transition-colors ${isLiked ? "bg-red-500/15 text-red-500" : "bg-feed-bg text-text active:bg-red-500/10 active:text-red-500"}`}>
            {isLiked ? <IoHeart size={16} /> : <IoHeartOutline size={16} />}
            <span>{likeCount}</span>
          </button>
          <button onClick={(e) => { e.stopPropagation(); if (requireLogin()) openDetail(); }} className="flex items-center gap-1.5 rounded-full bg-feed-bg px-3 py-1.5 text-[13px] font-bold text-text transition-colors active:bg-blue-500/10 active:text-blue-400">
            <IoChatbubbleEllipsesOutline size={16} />
            <span>{active.commentCount}</span>
          </button>
          <button onClick={(e) => { e.stopPropagation(); if (requireLogin()) toggleBookmark(); }} className={`flex items-center justify-center rounded-full p-[9px] transition-colors ${isBookmarked ? "bg-amber-500/15 text-[#D4A400]" : "bg-feed-bg text-text active:bg-amber-500/10 active:text-amber-400"}`}>
            {isBookmarked ? <IoBookmark size={16} /> : <IoBookmarkOutline size={16} />}
          </button>
          {!isOwnPost && (
            <button onClick={(e) => { e.stopPropagation(); notify("Repost is coming soon"); }} className="flex items-center justify-center rounded-full bg-feed-bg p-[9px] text-text transition-colors active:bg-purple-500/10 active:text-purple-400">
              <FaRetweet size={15} />
            </button>
          )}
          <button onClick={(e) => { e.stopPropagation(); notify("Share is coming soon"); }} className="flex items-center justify-center rounded-full bg-feed-bg p-[9px] text-text transition-colors active:bg-emerald-500/10 active:text-emerald-400">
            <IoShareOutline size={16} />
          </button>
          <div className="relative ml-auto sm:hidden" onClick={e => e.stopPropagation()}>
            <button
              onClick={() => setMenuOpen(o => !o)}
              className="flex items-center justify-center rounded-full bg-feed-bg p-[9px] text-text transition-colors active:bg-feed-bg"
            >
              <IoEllipsisHorizontal size={16} />
            </button>
          </div>
        </footer>
      )}
    </article>
  );
}
