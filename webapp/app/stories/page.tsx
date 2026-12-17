"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  IoHeart,
  IoHeartOutline,
  IoChatbubbleEllipsesOutline,
  IoShareOutline,
  IoBookmark,
  IoBookmarkOutline,
  IoEllipsisHorizontal,
  IoPersonOutline,
  IoPersonAddOutline,
  IoPersonRemoveOutline,
  IoRocketOutline,
  IoPinOutline,
  IoStatsChartOutline,
  IoTrashOutline,
  IoThumbsDownOutline,
  IoThumbsUpOutline,
  IoVolumeMuteOutline,
  IoBanOutline,
  IoFlagOutline,
  IoCodeSlashOutline,
  IoPlay,
  IoChevronBack,
  IoChevronForward,
  IoChevronUp,
  IoChevronDown,
  IoSearchOutline,
  IoArrowUpOutline,
  IoCartOutline,
} from "react-icons/io5";
import { FaRetweet } from "react-icons/fa";
import { useAuth } from "@/lib/AuthContext";
import { apiGet, apiPost, apiDelete, ApiError } from "@/lib/api";
import type { StatusPost } from "@/lib/types";
import VideoPlayer from "@/components/VideoPlayer";
import RankBadge from "@/components/RankBadge";
import LinkText from "@/components/LinkText";
import CommentsDrawer from "@/components/CommentsDrawer";
import { LoginBanner } from "@/components/LoginGate";
import { markFeedSeen } from "@/lib/unseenStories";
import { feedStateStore } from "@/lib/feedStateStore";
import { videoFeedStore } from "@/lib/videoFeedStore";
import { useUi } from "@/lib/UiContext";
import { useJobSocket } from "@/lib/jobSocket";
import { useBookmark } from "@/lib/bookmarks";
import { postDetailStore } from "@/lib/postDetailStore";
import { profileUrl, postUrl } from "@/lib/url";
import { useChatStore } from "@/lib/chatStore";
import { chatSocket } from "@/lib/chatSocket";
import { AuthStorage } from "@/lib/authStorage";
import ErrorState from "@/components/ErrorState";
import { useLiveUsers } from "@/lib/liveUsers";
import { useLiveStreams, type LiveStream } from "@/components/LiveStreamCard";
import LiveStreamPlayer from "@/components/LiveStreamPlayer";

type FeedItem = { kind: "post"; posts: StatusPost[] } | { kind: "live"; stream: LiveStream };

const PAGE_SIZE = 20;

function handleBuyClick(head: StatusPost, requireLogin: () => boolean) {
  if (!requireLogin()) return;
  const product = head.product!;
  const contact = { userId: head.userId, name: head.userName, photo: head.userPhoto ?? null, occupation: head.userOccupation ?? null };
  const productCtx = { productId: product.id, productName: product.name, productPrice: product.price, productImage: product.images?.[0]?.imageUrl, postImage: head.thumbnailUrl ?? (head.type === "image" ? head.content : undefined) ?? product.images?.[0]?.imageUrl, sellerId: head.userId, statusId: head.id };
  useChatStore.getState().openChatWithProduct(contact, productCtx);
  const myUserId = AuthStorage.getProfile()?.id;
  if (myUserId) {
    const inquiryText = `Hi! I'm interested in "${product.name}" for ₦${Number(product.price).toLocaleString()}. Is it still available?`;
    const meta = JSON.stringify({ productId: productCtx.productId, productName: productCtx.productName, productPrice: productCtx.productPrice, productImage: productCtx.productImage, postImage: productCtx.postImage, statusId: productCtx.statusId, sellerId: productCtx.sellerId });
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
    window.location.href = `/messages?chat=${head.userId}`;
  }
}

function groupPosts(items: StatusPost[]): StatusPost[][] {
  const groups = new Map<string, StatusPost[]>();
  for (const item of items) {
    const key = item.groupId ? `${item.userId}:${item.groupId}` : `solo:${item.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }
  return Array.from(groups.values()).map((group) =>
    [...group].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
  );
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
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

/* ── Single Shorts-style card ── */
function ShortsCard({ items, onComment, onPrev, onNext, hasPrev, hasNext }: {
  items: StatusPost[];
  onComment: () => void;
  onPrev: () => void;
  onNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
}) {
  const router = useRouter();
  const { user, isAuthenticated } = useAuth();
  const { notify } = useUi();
  const { socket } = useJobSocket();
  const { isLive, getStream } = useLiveUsers();
  const head = items[0];
  const authorIsLive = isLive(head.userId);
  const authorLiveStream = authorIsLive ? getStream(head.userId) : null;

  const [activeIndex, setActiveIndex] = useState(0);
  const active = items[activeIndex] ?? head;
  const hasMedia = active.type === "image" || active.type === "video";

  const [likeCount, setLikeCount] = useState(head.likeCount ?? 0);
  const [isLiked, setIsLiked] = useState(head.isLiked ?? false);
  const [isFollowing, setIsFollowing] = useState(head.isFollowingAuthor ?? false);
  const followLoadingRef = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const { isBookmarked, toggle: toggleBookmark } = useBookmark(head.id);

  const isOwnPost = user?.id === head.userId;

  const requireLogin = () => {
    if (!isAuthenticated) { router.push("/login"); return false; }
    return true;
  };

  // Socket events for likes
  useEffect(() => {
    if (!socket) return;
    const onLikeAck = (data: { statusId: string; liked: boolean; likeCount: number }) => {
      if (data.statusId !== head.id) return;
      setIsLiked(data.liked);
      setLikeCount(data.likeCount);
      feedStateStore.updatePost(data.statusId, { likeCount: data.likeCount, isLiked: data.liked });
    };
    const onLikeUpdate = (data: { statusId: string; likeCount: number }) => {
      if (data.statusId !== head.id) return;
      setLikeCount(data.likeCount);
    };
    socket.on("like_status_ack", onLikeAck);
    socket.on("status_like_update", onLikeUpdate);
    return () => { socket.off("like_status_ack", onLikeAck); socket.off("status_like_update", onLikeUpdate); };
  }, [socket, head.id]);

  const handleLike = () => {
    if (!requireLogin() || !socket) return;
    const nowLiked = !isLiked;
    setIsLiked(nowLiked);
    setLikeCount((c) => c + (nowLiked ? 1 : -1));
    socket.emit("like_status", { statusId: head.id, statusOwnerId: head.userId });
  };

  const handleToggleFollow = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!requireLogin() || followLoadingRef.current) return;
    followLoadingRef.current = true;
    const was = isFollowing;
    setIsFollowing(!was);
    try {
      if (was) await apiDelete(`/users/follow/${head.userId}`);
      else await apiPost(`/users/follow/${head.userId}`, {});
    } catch { setIsFollowing(was); notify("Something went wrong"); }
    finally { followLoadingRef.current = false; }
  };

  const openDetail = () => {
    if (head.groupId) {
      const group = items.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      if (group.length > 1) postDetailStore.setGroup(group);
    }
    postDetailStore.set(head);
    router.push(postUrl(head.id));
  };

  // Menu handlers
  async function handleNotInterested() { setMenuOpen(false); try { await apiPost(`/status/${head.id}/hide`, {}); feedStateStore.removePost(head.id); } catch {} }
  async function handleMoreLikeThis() { setMenuOpen(false); try { await apiPost(`/status/${head.id}/more-like-this`, {}); } catch {} notify("Got it — we'll show you more like this"); }
  async function handleMute() { setMenuOpen(false); try { await apiPost(`/users/mute/${head.userId}`, {}); notify(`@${head.userName} muted`); } catch { notify("Could not mute"); } }
  async function handleBlock() { setMenuOpen(false); try { await apiPost(`/users/block/${head.userId}`, {}); notify(`@${head.userName} blocked`); } catch { notify("Could not block"); } }
  async function handleReport() { setMenuOpen(false); try { await apiPost(`/status/${head.id}/report`, { reason: "inappropriate" }); notify("Post reported"); } catch { notify("Post reported"); } }
  async function handleDelete() { setMenuOpen(false); try { await apiDelete(`/status/${head.id}`); feedStateStore.removePost(head.id); notify("Post deleted"); } catch { notify("Could not delete"); } }
  async function handlePin() { setMenuOpen(false); try { await apiPost(`/status/${head.id}/pin`, {}); notify("Post pinned"); } catch { notify("Could not pin"); } }
  function handleCopyLink() { setMenuOpen(false); navigator.clipboard?.writeText(window.location.origin + postUrl(head.id)).catch(() => {}); notify("Link copied"); }
  function handleEmbedPost() { setMenuOpen(false); const code = `<iframe src="${window.location.origin}${postUrl(head.id)}" width="550" height="400" frameborder="0" scrolling="no"></iframe>`; navigator.clipboard?.writeText(code).catch(() => {}); notify("Embed code copied"); }
  function handleViewActivity() { setMenuOpen(false); router.push(postUrl(head.id)); }

  const maxH = "calc(100vh - 56px - 40px)";

  return (
    <div className="flex h-[calc(100vh-56px)] w-full items-center justify-center gap-5 pb-5 pt-5">
      {/* ── Left column: caption / author / follow (bottom-aligned, hidden on medium screens) ── */}
      <div className="hidden lg:flex flex-shrink-0 w-[300px] flex-col gap-2 self-end pb-2">
        {/* Search suggestion */}
        {head.caption && (
          <button
            onClick={() => router.push(`/search?q=${encodeURIComponent(head.caption!.split(/\s+/).slice(0, 3).join(" "))}`)}
            className="flex items-center gap-2 rounded-full bg-foreground/10 px-3 py-1 w-fit hover:bg-foreground/15 transition-colors"
          >
            <IoSearchOutline size={12} className="text-light-text flex-shrink-0" />
            <span className="text-[11px] text-light-text truncate">
              Search &quot;{head.caption.split(/\s+/).slice(0, 4).join(" ")}&quot;
            </span>
          </button>
        )}

        {/* Author row */}
        <div className="flex items-center gap-2">
          <button onClick={() => router.push(authorLiveStream ? `/live/watch/${authorLiveStream.roomId}` : profileUrl(head.userName, head.userId))} className="flex-shrink-0 relative">
            <div className={`rounded-full ${authorIsLive ? "p-[2.5px]" : ""}`} style={authorIsLive ? { background: "#FF0040", animation: "avatar-live-ring 2s ease-in-out infinite" } : undefined}>
              {head.userPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={head.userPhoto} alt={head.userName} className={`h-9 w-9 rounded-full object-cover ${authorIsLive ? "border-2 border-background" : ""}`} />
              ) : (
                <div className={`flex h-9 w-9 items-center justify-center rounded-full bg-foreground/20 ${authorIsLive ? "border-2 border-background" : ""}`}>
                  <IoPersonOutline size={16} className="text-foreground" />
                </div>
              )}
            </div>
            {authorIsLive && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-red-500 px-1 text-[7px] font-black uppercase text-white">LIVE</span>}
          </button>
          <button onClick={() => router.push(profileUrl(head.userName, head.userId))} className="min-w-0 text-left">
            <span className="text-[15px] font-bold text-text">{head.userName}</span>
            <RankBadge activityScore={head.userGlobalActivityScore ?? 0} rankVisible={head.userRankVisible !== false} plain className="" />
            <p className="text-[11px] text-light-text">Aired: {timeAgo(head.createdAt)}</p>
          </button>
          {!isOwnPost && (
            <button
              onClick={handleToggleFollow}
              className={`flex-shrink-0 rounded-full px-4 py-1.5 text-[12px] font-bold transition-colors ${
                isFollowing
                  ? "border border-border text-text hover:bg-foreground/10"
                  : "bg-foreground text-background hover:opacity-90"
              }`}
            >
              {isFollowing ? "Following" : "Follow"}
            </button>
          )}
        </div>

        {head.product && head.product.availableQuantity > 0 && !isOwnPost && (
          <button
            onClick={(e) => { e.stopPropagation(); handleBuyClick(head, requireLogin); }}
            className="w-full flex items-center justify-center gap-1.5 rounded-full bg-red-500 py-2 text-[12px] font-bold text-white hover:opacity-90"
          >
            <IoCartOutline size={13} />
            Buy
          </button>
        )}
        {head.product && (
          <p className="text-[15px] leading-[22px] font-bold">
            <span className="text-text">{head.product.name} · </span>
            <span className="text-green-500">₦{head.product.price.toLocaleString()}</span>
          </p>
        )}
        {active.caption && active.type !== "text" && (
          <p onClick={() => setCaptionExpanded(e => !e)} className="text-[15px] leading-[22px] text-text font-bold cursor-pointer">
            {captionExpanded ? active.caption : active.caption.slice(0, 150)}
            {!captionExpanded && active.caption.length > 150 && (
              <span className="text-light-text font-bold">... <span className="text-[#6B4EFF]">more</span></span>
            )}
          </p>
        )}
      </div>

      {/* ── Media card — natural size, capped to viewport ── */}
      <div
        className="relative flex-shrink-0 overflow-hidden rounded-2xl"
        style={{ maxHeight: maxH, maxWidth: 480 }}
      >
        {active.type === "video" && active.content ? (
          <div className="[&_video]:max-w-[480px] [&_video]:w-auto [&_video]:rounded-2xl [&>div]:flex [&>div]:items-center" style={{ maxHeight: maxH }}>
            <VideoPlayer src={active.content} poster={active.thumbnailUrl ?? undefined} autoPlay />
          </div>
        ) : active.type === "image" && (active.content || active.thumbnailUrl) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={active.content || active.thumbnailUrl!} alt="" className="w-auto max-w-[480px] rounded-2xl" style={{ maxHeight: maxH }} />
        ) : (
          <div className="flex items-center justify-center bg-zinc-900 w-[360px]" style={{ height: maxH }}>
            <p className="max-w-sm text-center text-[16px] leading-[24px] text-white whitespace-pre-wrap px-6">
              <LinkText text={active.caption ?? active.content ?? ""} />
            </p>
          </div>
        )}

        {/* Carousel dots + arrows */}
        {items.length > 1 && (
          <>
            {activeIndex > 0 && (
              <button onClick={() => setActiveIndex(i => i - 1)} className="absolute left-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 z-10">
                <IoChevronBack size={18} />
              </button>
            )}
            {activeIndex < items.length - 1 && (
              <button onClick={() => setActiveIndex(i => i + 1)} className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 z-10">
                <IoChevronForward size={18} />
              </button>
            )}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
              {items.map((_, i) => (
                <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === activeIndex ? "bg-white" : "bg-white/40"}`} />
              ))}
            </div>
          </>
        )}
        {/* Author overlay — medium screens (640-1023px) where left column is hidden */}
        <div className="lg:hidden absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent pt-8 pb-3 px-3 rounded-b-2xl z-10 pointer-events-none">
          <div className="flex items-center gap-2 pointer-events-auto">
            <button onClick={() => router.push(profileUrl(head.userName, head.userId))} className="flex-shrink-0">
              {head.userPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={head.userPhoto} alt={head.userName} className="h-7 w-7 rounded-full object-cover" />
              ) : (
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20">
                  <IoPersonOutline size={12} className="text-white" />
                </div>
              )}
            </button>
            <span className="text-[13px] font-bold text-white truncate">{head.userName}</span>
            {!isOwnPost && (
              <button onClick={handleToggleFollow} className="flex-shrink-0 rounded-full px-3 py-1 text-[11px] font-bold border border-white/40 text-white hover:bg-white/10">
                {isFollowing ? "Following" : "Follow"}
              </button>
            )}
          </div>
          {active.caption && active.type !== "text" && (
            <p className="mt-1 text-[12px] text-white/80 line-clamp-2">{active.caption}</p>
          )}
        </div>
      </div>

      {/* ── Action rail + nav arrows (z-50 to stay above comment drawer backdrop) ── */}
      <div className="relative z-50 flex flex-col items-center gap-3 flex-shrink-0 self-end pb-2">
        <div className="flex flex-col items-center gap-1">
          <button onClick={handleLike} className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${isLiked ? "bg-red-500/15 text-red-500" : "bg-feed-bg text-text hover:bg-red-500/10 hover:text-red-500"}`}>
            {isLiked ? <IoHeart size={20} /> : <IoHeartOutline size={20} />}
          </button>
          <span className="text-[10px] font-bold text-light-text">{fmt(likeCount)}</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <button onClick={onComment} className="flex h-9 w-9 items-center justify-center rounded-full bg-feed-bg text-text transition-colors hover:bg-blue-500/10 hover:text-blue-400">
            <IoChatbubbleEllipsesOutline size={20} />
          </button>
          <span className="text-[10px] font-bold text-light-text">{fmt(active.commentCount ?? 0)}</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <button onClick={() => { if (requireLogin()) toggleBookmark(); }} className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${isBookmarked ? "bg-amber-500/15 text-[#D4A400]" : "bg-feed-bg text-text hover:bg-amber-500/10 hover:text-amber-400"}`}>
            {isBookmarked ? <IoBookmark size={20} /> : <IoBookmarkOutline size={20} />}
          </button>
        </div>
        <div className="flex flex-col items-center gap-1">
          <button
            onClick={async () => {
              const url = window.location.origin + postUrl(head.id);
              try { if (navigator.share) await navigator.share({ url }); else { await navigator.clipboard.writeText(url); notify("Link copied"); } } catch {}
            }}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-feed-bg text-text transition-colors hover:bg-emerald-500/10 hover:text-emerald-400"
          >
            <IoShareOutline size={20} />
          </button>
          <span className="text-[10px] font-bold text-light-text">Share</span>
        </div>
        <div className="relative">
          <button onClick={() => setMenuOpen(o => !o)} className="flex h-11 w-11 items-center justify-center rounded-full text-light-text transition-colors hover:bg-foreground/10">
            <IoEllipsisHorizontal size={24} />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => { setMenuOpen(false); setConfirmDelete(false); }} />
              <div className="fixed right-auto bottom-auto z-20 w-[240px] max-h-[60vh] overflow-y-auto rounded-2xl border border-border bg-feed-bg shadow-2xl" style={{ bottom: 80, right: 60 }}>
                {isOwnPost ? (
                  <>
                    <button onClick={() => { setMenuOpen(false); router.push(`/boost/${head.id}`); }} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoRocketOutline size={16} className="text-[#6B4EFF] flex-shrink-0" /><span className="truncate">Boost Post</span>
                    </button>
                    <button onClick={handlePin} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoPinOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Pin to your profile</span>
                    </button>
                    <button onClick={handleViewActivity} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoStatsChartOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">View post activity</span>
                    </button>
                    {!confirmDelete ? (
                      <button onClick={() => setConfirmDelete(true)} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-red-400 hover:bg-foreground/10">
                        <IoTrashOutline size={16} className="flex-shrink-0" />Delete post
                      </button>
                    ) : (
                      <div className="border-t border-border px-4 py-3">
                        <p className="mb-2.5 text-[12px] text-light-text">Delete this post?</p>
                        <div className="flex gap-2">
                          <button onClick={handleDelete} className="flex-1 rounded-lg bg-red-500 py-1.5 text-[12px] font-bold text-white hover:opacity-90">Delete</button>
                          <button onClick={() => setConfirmDelete(false)} className="flex-1 rounded-lg bg-foreground/10 py-1.5 text-[12px] font-bold text-text hover:bg-foreground/20">Cancel</button>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <button onClick={handleNotInterested} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoThumbsDownOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Not interested</span>
                    </button>
                    <button onClick={handleMoreLikeThis} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoThumbsUpOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">More like this</span>
                    </button>
                    <button onClick={(e) => { handleToggleFollow(e); setMenuOpen(false); }} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      {isFollowing ? <IoPersonRemoveOutline size={16} className="text-light-text flex-shrink-0" /> : <IoPersonAddOutline size={16} className="text-light-text flex-shrink-0" />}
                      <span className="truncate">{isFollowing ? `Unfollow @${head.userName}` : `Follow @${head.userName}`}</span>
                    </button>
                    <button onClick={() => { setMenuOpen(false); useChatStore.getState().openChat({ userId: head.userId, name: head.userName, photo: head.userPhoto ?? null, occupation: head.userOccupation ?? null }); }} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoChatbubbleEllipsesOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Message @{head.userName}</span>
                    </button>
                    <button onClick={handleMute} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoVolumeMuteOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Mute @{head.userName}</span>
                    </button>
                    <button onClick={handleBlock} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoBanOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Block @{head.userName}</span>
                    </button>
                    <button onClick={handleEmbedPost} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoCodeSlashOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Embed post</span>
                    </button>
                    <button onClick={handleReport} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-red-400 hover:bg-foreground/10">
                      <IoFlagOutline size={16} className="flex-shrink-0" /><span className="truncate">Report post</span>
                    </button>
                  </>
                )}
                <button onClick={handleCopyLink} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                  <IoShareOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Copy link</span>
                </button>
              </div>
            </>
          )}
        </div>
        {/* Nav arrows */}
        <div className="flex flex-col items-center gap-1 mt-2">
          <button onClick={onPrev} disabled={!hasPrev} className="flex h-10 w-10 items-center justify-center rounded-full bg-foreground/10 text-foreground transition-colors hover:bg-foreground/20 disabled:opacity-30 disabled:cursor-not-allowed">
            <IoChevronUp size={20} />
          </button>
          <button onClick={onNext} disabled={!hasNext} className="flex h-10 w-10 items-center justify-center rounded-full bg-foreground/10 text-foreground transition-colors hover:bg-foreground/20 disabled:opacity-30 disabled:cursor-not-allowed">
            <IoChevronDown size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Mobile card (TikTok fullscreen style: media fills screen, overlaid UI) ── */
function MobileShortsCard({ items, onComment, onPrev, onNext, hasPrev, hasNext }: {
  items: StatusPost[];
  onComment: () => void;
  onPrev: () => void;
  onNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
}) {
  const router = useRouter();
  const { user, isAuthenticated } = useAuth();
  const { notify } = useUi();
  const { socket } = useJobSocket();
  const { isLive, getStream } = useLiveUsers();
  const head = items[0];
  const authorIsLive = isLive(head.userId);
  const authorLiveStream = authorIsLive ? getStream(head.userId) : null;

  const [activeIndex, setActiveIndex] = useState(0);
  const active = items[activeIndex] ?? head;
  const isText = active.type === "text";
  const isImage = active.type === "image";
  const isVideo = active.type === "video";

  const [likeCount, setLikeCount] = useState(head.likeCount ?? 0);
  const [isLiked, setIsLiked] = useState(head.isLiked ?? false);
  const [isFollowing, setIsFollowing] = useState(head.isFollowingAuthor ?? false);
  const followLoadingRef = useRef(false);
  const { isBookmarked, toggle: toggleBookmark } = useBookmark(head.id);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [buyLoading, setBuyLoading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isOwnPost = user?.id === head.userId;
  const swipeStartX = useRef(0);
  const swipeStartY = useRef(0);

  const requireLogin = () => {
    if (!isAuthenticated) { router.push("/login"); return false; }
    return true;
  };

  useEffect(() => {
    if (!socket) return;
    const onLikeAck = (data: { statusId: string; liked: boolean; likeCount: number }) => {
      if (data.statusId !== head.id) return;
      setIsLiked(data.liked);
      setLikeCount(data.likeCount);
    };
    const onLikeUpdate = (data: { statusId: string; likeCount: number }) => {
      if (data.statusId !== head.id) return;
      setLikeCount(data.likeCount);
    };
    socket.on("like_status_ack", onLikeAck);
    socket.on("status_like_update", onLikeUpdate);
    return () => { socket.off("like_status_ack", onLikeAck); socket.off("status_like_update", onLikeUpdate); };
  }, [socket, head.id]);

  const handleLike = () => {
    if (!isAuthenticated) { router.push("/login"); return; }
    if (!socket) return;
    const nowLiked = !isLiked;
    setIsLiked(nowLiked);
    setLikeCount((c) => c + (nowLiked ? 1 : -1));
    socket.emit("like_status", { statusId: head.id, statusOwnerId: head.userId });
  };

  const handleToggleFollow = async () => {
    if (!isAuthenticated) { router.push("/login"); return; }
    if (followLoadingRef.current) return;
    followLoadingRef.current = true;
    const was = isFollowing;
    setIsFollowing(!was);
    try {
      if (was) await apiDelete(`/users/follow/${head.userId}`);
      else await apiPost(`/users/follow/${head.userId}`, {});
    } catch { setIsFollowing(was); }
    finally { followLoadingRef.current = false; }
  };

  async function handleNotInterested() { setMenuOpen(false); try { await apiPost(`/status/${head.id}/hide`, {}); feedStateStore.removePost(head.id); } catch {} }
  async function handleMoreLikeThis() { setMenuOpen(false); try { await apiPost(`/status/${head.id}/more-like-this`, {}); } catch {} notify("Got it — we'll show you more like this"); }
  async function handleMute() { setMenuOpen(false); try { await apiPost(`/users/mute/${head.userId}`, {}); notify(`@${head.userName} muted`); } catch { notify("Could not mute"); } }
  async function handleBlock() { setMenuOpen(false); try { await apiPost(`/users/block/${head.userId}`, {}); notify(`@${head.userName} blocked`); } catch { notify("Could not block"); } }
  async function handleReport() { setMenuOpen(false); try { await apiPost(`/status/${head.id}/report`, { reason: "inappropriate" }); notify("Post reported"); } catch { notify("Post reported"); } }
  async function handleDelete() { setMenuOpen(false); try { await apiDelete(`/status/${head.id}`); feedStateStore.removePost(head.id); notify("Post deleted"); } catch { notify("Could not delete"); } }
  async function handlePin() { setMenuOpen(false); try { await apiPost(`/status/${head.id}/pin`, {}); notify("Post pinned"); } catch { notify("Could not pin"); } }
  function handleCopyLink() { setMenuOpen(false); navigator.clipboard?.writeText(window.location.origin + postUrl(head.id)).catch(() => {}); notify("Link copied"); }
  function handleViewActivity() { setMenuOpen(false); router.push(postUrl(head.id)); }

  return (
    <div
      className="relative h-full w-full overflow-hidden bg-background p-2"
      onTouchStart={(e) => { swipeStartX.current = e.touches[0].clientX; swipeStartY.current = e.touches[0].clientY; }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - swipeStartX.current;
        const dy = e.changedTouches[0].clientY - swipeStartY.current;
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40 && items.length > 1) {
          if (dx < 0 && activeIndex < items.length - 1) setActiveIndex((i) => i + 1);
          else if (dx > 0 && activeIndex > 0) setActiveIndex((i) => i - 1);
        }
      }}
    >
      {/* Full-screen media */}
      {isVideo && active.content && (
        <div className="absolute inset-2 rounded-2xl overflow-hidden [&_video]:!h-full [&_video]:!w-full [&_video]:!max-h-none [&_video]:!max-w-none [&_video]:!object-contain [&>div]:!h-full [&>div]:!w-full">
          <VideoPlayer src={active.content} poster={active.thumbnailUrl ?? undefined} autoPlay />
        </div>
      )}
      {isImage && (active.content || active.thumbnailUrl) && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={active.content || active.thumbnailUrl!} alt="" className="absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)] object-contain rounded-2xl" />
      )}
      {isText && (
        <div className="absolute inset-2 flex items-center justify-center bg-black px-6 rounded-2xl">
          <p className="max-w-sm text-center text-[18px] leading-[26px] text-white whitespace-pre-wrap">
            <LinkText text={active.content ?? active.caption ?? ""} />
          </p>
        </div>
      )}

      {/* Bottom gradient */}
      <div className="absolute bottom-0 left-0 right-0 h-[250px] bg-gradient-to-t from-background/90 via-background/40 to-transparent pointer-events-none" />

      {/* Carousel dots */}
      {items.length > 1 && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
          {items.map((_, i) => (
            <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === activeIndex ? "bg-foreground" : "bg-foreground/40"}`} />
          ))}
        </div>
      )}

      {/* Author + Caption — bottom left, overlaid */}
      <div className="absolute left-4 right-16 z-10 bottom-4">
        <div className="flex items-center gap-2 mb-2">
          <button onClick={() => router.push(authorLiveStream ? `/live/watch/${authorLiveStream.roomId}` : profileUrl(head.userName, head.userId))} className="flex-shrink-0 relative">
            <div className={`rounded-full ${authorIsLive ? "p-[2.5px]" : ""}`} style={authorIsLive ? { background: "#FF0040", animation: "avatar-live-ring 2s ease-in-out infinite" } : undefined}>
              {head.userPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={head.userPhoto} alt={head.userName} className={`h-9 w-9 rounded-full object-cover ${authorIsLive ? "border-2 border-background" : "border-2 border-border"}`} />
              ) : (
                <div className={`flex h-9 w-9 items-center justify-center rounded-full bg-foreground/20 ${authorIsLive ? "border-2 border-background" : ""}`}>
                  <IoPersonOutline size={16} className="text-foreground" />
                </div>
              )}
            </div>
            {authorIsLive && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-red-500 px-1 text-[7px] font-black uppercase text-white">LIVE</span>}
          </button>
          <button onClick={() => router.push(profileUrl(head.userName, head.userId))} className="text-left">
            <span className="text-[15px] font-bold text-text">{head.userName}</span>
            <RankBadge activityScore={head.userGlobalActivityScore ?? 0} rankVisible={head.userRankVisible !== false} plain className="" />
            <p className="text-[11px] text-light-text">Aired: {timeAgo(head.createdAt)}</p>
          </button>
          {!isOwnPost && (
            <button
              onClick={handleToggleFollow}
              className={`flex-shrink-0 rounded-full px-4 py-1.5 text-[12px] font-bold transition-colors ${
                isFollowing
                  ? "border border-border text-text hover:bg-foreground/10"
                  : "bg-foreground text-background hover:opacity-90"
              }`}
            >
              {isFollowing ? "Following" : "Follow"}
            </button>
          )}
        </div>
        {head.product && head.product.availableQuantity > 0 && !isOwnPost && (
          <button
            disabled={buyLoading}
            onClick={(e) => { e.stopPropagation(); setBuyLoading(true); handleBuyClick(head, requireLogin); }}
            className="w-full flex items-center justify-center gap-1.5 rounded-full bg-red-500 py-2 text-[12px] font-bold text-white disabled:opacity-50"
          >
            {buyLoading ? (
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            ) : (
              <><IoCartOutline size={13} /> Buy</>
            )}
          </button>
        )}
        {head.product && (
          <p className="text-[15px] leading-[22px] font-bold">
            <span className="text-text">{head.product.name} · </span>
            <span className="text-green-500">₦{head.product.price.toLocaleString()}</span>
          </p>
        )}
        {active.caption && !isText && (
          <p onClick={() => setCaptionExpanded(e => !e)} className="text-[15px] leading-[22px] text-text font-bold cursor-pointer">
            {captionExpanded ? active.caption : active.caption.slice(0, 150)}
            {!captionExpanded && active.caption.length > 150 && (
              <span className="text-light-text font-bold">... <span className="text-[#6B4EFF]">more</span></span>
            )}
          </p>
        )}
      </div>

      {/* Action buttons — right side, overlaid */}
      <div className="absolute right-3 bottom-20 z-10 flex flex-col items-center gap-4">
        <div className="flex flex-col items-center gap-0.5">
          <button onClick={handleLike} className={`flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-sm transition-colors ${isLiked ? "bg-red-500/15 text-red-500" : "bg-feed-bg text-text active:bg-red-500/10 active:text-red-500"}`}>
            {isLiked ? <IoHeart size={18} /> : <IoHeartOutline size={18} />}
          </button>
          <span className="text-[10px] font-bold text-light-text">{fmt(likeCount)}</span>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <button onClick={onComment} className="flex h-8 w-8 items-center justify-center rounded-full bg-feed-bg backdrop-blur-sm text-text transition-colors active:bg-blue-500/10 active:text-blue-400">
            <IoChatbubbleEllipsesOutline size={18} />
          </button>
          <span className="text-[10px] font-bold text-light-text">{fmt(active.commentCount ?? 0)}</span>
        </div>
        <button onClick={() => { if (isAuthenticated) toggleBookmark(); else router.push("/login"); }} className={`flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-sm transition-colors ${isBookmarked ? "bg-amber-500/15 text-[#D4A400]" : "bg-feed-bg text-text active:bg-amber-500/10 active:text-amber-400"}`}>
          {isBookmarked ? <IoBookmark size={18} /> : <IoBookmarkOutline size={18} />}
        </button>
        <button
          onClick={async () => {
            const url = window.location.origin + postUrl(head.id);
            try { if (navigator.share) await navigator.share({ url }); else { await navigator.clipboard.writeText(url); notify("Link copied"); } } catch {}
          }}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-feed-bg backdrop-blur-sm text-text transition-colors active:bg-emerald-500/10 active:text-emerald-400"
        >
          <IoShareOutline size={18} />
        </button>
        {/* More menu */}
        <div className="relative">
          <button onClick={() => setMenuOpen(o => !o)} className="flex h-8 w-8 items-center justify-center rounded-full bg-feed-bg backdrop-blur-sm text-text transition-colors active:bg-foreground/20">
            <IoEllipsisHorizontal size={18} />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => { setMenuOpen(false); setConfirmDelete(false); }} />
              <div className="fixed z-20 w-[240px] max-h-[60vh] overflow-y-auto rounded-2xl border border-border bg-feed-bg shadow-2xl" style={{ bottom: 80, right: 60 }}>
                {isOwnPost ? (
                  <>
                    <button onClick={() => { setMenuOpen(false); router.push(`/boost/${head.id}`); }} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoRocketOutline size={16} className="text-[#6B4EFF] flex-shrink-0" /><span className="truncate">Boost Post</span>
                    </button>
                    <button onClick={handlePin} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoPinOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Pin to your profile</span>
                    </button>
                    <button onClick={handleViewActivity} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoStatsChartOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">View post activity</span>
                    </button>
                    {!confirmDelete ? (
                      <button onClick={() => setConfirmDelete(true)} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-red-400 hover:bg-foreground/10">
                        <IoTrashOutline size={16} className="flex-shrink-0" />Delete post
                      </button>
                    ) : (
                      <div className="border-t border-border px-4 py-3">
                        <p className="mb-2.5 text-[12px] text-light-text">Delete this post?</p>
                        <div className="flex gap-2">
                          <button onClick={handleDelete} className="flex-1 rounded-lg bg-red-500 py-1.5 text-[12px] font-bold text-white">Delete</button>
                          <button onClick={() => setConfirmDelete(false)} className="flex-1 rounded-lg bg-foreground/10 py-1.5 text-[12px] font-bold text-text">Cancel</button>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <button onClick={handleNotInterested} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoThumbsDownOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Not interested</span>
                    </button>
                    <button onClick={handleMoreLikeThis} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoThumbsUpOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">More like this</span>
                    </button>
                    <button onClick={() => { handleToggleFollow(); setMenuOpen(false); }} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      {isFollowing ? <IoPersonRemoveOutline size={16} className="text-light-text flex-shrink-0" /> : <IoPersonAddOutline size={16} className="text-light-text flex-shrink-0" />}
                      <span className="truncate">{isFollowing ? `Unfollow @${head.userName}` : `Follow @${head.userName}`}</span>
                    </button>
                    <button onClick={() => { setMenuOpen(false); useChatStore.getState().openChat({ userId: head.userId, name: head.userName, photo: head.userPhoto ?? null, occupation: head.userOccupation ?? null }); }} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoChatbubbleEllipsesOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Message @{head.userName}</span>
                    </button>
                    <button onClick={handleMute} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoVolumeMuteOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Mute @{head.userName}</span>
                    </button>
                    <button onClick={handleBlock} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                      <IoBanOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Block @{head.userName}</span>
                    </button>
                    <button onClick={handleReport} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-red-400 hover:bg-foreground/10">
                      <IoFlagOutline size={16} className="flex-shrink-0" /><span className="truncate">Report post</span>
                    </button>
                  </>
                )}
                <button onClick={handleCopyLink} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-foreground/10">
                  <IoShareOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Copy link</span>
                </button>
              </div>
            </>
          )}
        </div>
        {/* Nav arrows */}
        <div className="flex flex-col items-center gap-1.5 mt-2">
          <button onClick={onPrev} disabled={!hasPrev} className="flex h-9 w-9 items-center justify-center rounded-full bg-foreground/10 text-foreground disabled:opacity-30">
            <IoChevronUp size={18} />
          </button>
          <button onClick={onNext} disabled={!hasNext} className="flex h-9 w-9 items-center justify-center rounded-full bg-foreground/10 text-foreground disabled:opacity-30">
            <IoChevronDown size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Live Stream Feed Card (matches ShortsCard layout) ── */
function LiveFeedCard({
  stream,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
}: {
  stream: LiveStream;
  onPrev: () => void;
  onNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
}) {
  const router = useRouter();
  const { notify } = useUi();
  const [watchStart] = useState(() => Date.now());
  const [blurred, setBlurred] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setBlurred(true), 5 * 60 * 1000);
    return () => clearTimeout(timer);
  }, [watchStart]);

  const maxH = "calc(100vh - 56px - 40px)";

  return (
    <div className="flex h-[calc(100vh-56px)] w-full items-center justify-center gap-5 pb-5 pt-5">
      {/* ── Left column: author info (bottom-aligned) ── */}
      <div className="flex-shrink-0 w-[300px] flex flex-col gap-2 self-end pb-2">
        {/* Author row */}
        <div className="flex items-center gap-2">
          <button onClick={() => router.push(`/live/watch/${stream.roomId}`)} className="flex-shrink-0 relative">
            <div className="rounded-full p-[2.5px]" style={{ background: "#FF0040", animation: "avatar-live-ring 2s ease-in-out infinite" }}>
              {stream.hostPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={stream.hostPhoto} alt={stream.hostName} className="h-9 w-9 rounded-full object-cover border-2 border-background" />
              ) : (
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-foreground/20 border-2 border-background">
                  <IoPersonOutline size={16} className="text-foreground" />
                </div>
              )}
            </div>
            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-red-500 px-1 text-[7px] font-black uppercase text-white">LIVE</span>
          </button>
          <button onClick={() => router.push(profileUrl(stream.hostName, stream.hostId))} className="min-w-0 text-left">
            <span className="text-[13px] font-bold text-text">{stream.hostName}</span>
            {(stream.rank || stream.occupation) && (
              <p className="text-[11px] text-light-text">{[stream.rank, stream.occupation].filter(Boolean).join(" · ")}</p>
            )}
          </button>
        </div>

        {stream.title && (
          <p className="text-[14px] leading-[20px] font-bold text-text">#{stream.title}</p>
        )}

        <p className="text-[11px] text-light-text">
          <span className="animate-pulse text-red-400">●</span>{" "}
          {stream.viewers.toLocaleString()} watching
        </p>
      </div>

      {/* ── Media card — live stream video ── */}
      <div
        className="relative flex-shrink-0 overflow-hidden rounded-2xl w-full max-w-[480px]"
        style={{ maxHeight: maxH, aspectRatio: "9/16" }}
      >
        <LiveStreamPlayer roomId={stream.roomId} hostPhoto={stream.hostPhoto} muted fill />

        {/* LIVE badge overlay */}
        <div className="absolute top-3 left-3 z-10 flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded bg-red-500 px-2 py-1 text-[11px] font-black uppercase tracking-wide text-white">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
            LIVE
          </span>
          <span className="flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-bold text-white">
            {stream.viewers.toLocaleString()}
          </span>
        </div>

        {/* 5-min blur gate */}
        {blurred && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-black/70 backdrop-blur-md rounded-2xl">
            <p className="text-[18px] font-bold text-white">Want to keep watching?</p>
            <p className="text-[13px] text-white/60">Join the live stream to continue</p>
            <button
              onClick={() => router.push(`/live/watch/${stream.roomId}`)}
              className="mt-2 rounded-full bg-red-500 px-8 py-3 text-[14px] font-bold text-white hover:bg-red-600 transition-colors"
            >
              Join Stream
            </button>
            <button
              onClick={onNext}
              className="text-[13px] text-white/50 hover:text-white/80 transition-colors"
            >
              Skip to next
            </button>
          </div>
        )}
      </div>

      {/* ── Action rail + nav arrows (matches ShortsCard) ── */}
      <div className="relative z-50 flex flex-col items-center gap-3 flex-shrink-0 self-end pb-2">
        <div className="flex flex-col items-center gap-1">
          <button
            onClick={() => router.push(`/live/watch/${stream.roomId}`)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500 text-white hover:bg-red-600 transition-colors"
            title="Join stream"
          >
            <IoPlay size={22} />
          </button>
          <span className="text-[11px] font-bold text-light-text">Join</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <button
            onClick={async () => {
              const url = `${window.location.origin}/live/watch/${stream.roomId}`;
              try { if (navigator.share) await navigator.share({ url }); else { await navigator.clipboard.writeText(url); notify("Link copied"); } } catch {}
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full text-light-text transition-colors hover:bg-foreground/10"
          >
            <IoShareOutline size={24} />
          </button>
          <span className="text-[11px] font-bold text-light-text">Share</span>
        </div>
        {/* Nav arrows */}
        <div className="flex flex-col items-center gap-1.5 mt-2">
          <button onClick={onPrev} disabled={!hasPrev} className="flex h-9 w-9 items-center justify-center rounded-full bg-foreground/10 text-foreground disabled:opacity-30">
            <IoChevronUp size={18} />
          </button>
          <button onClick={onNext} disabled={!hasNext} className="flex h-9 w-9 items-center justify-center rounded-full bg-foreground/10 text-foreground disabled:opacity-30">
            <IoChevronDown size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ── Skeleton loader ── */
function FeedSkeleton() {
  return (
    <div className="flex h-[calc(100vh-56px)] w-full items-center justify-center gap-5 pb-5 pt-5 max-sm:hidden">
      {/* Left column skeleton */}
      <div className="flex-shrink-0 w-[300px] flex flex-col gap-3 self-end pb-2">
        <div className="h-4 w-40 rounded-full bg-foreground/10 animate-pulse" />
        <div className="flex items-center gap-2">
          <div className="h-9 w-9 rounded-full bg-foreground/10 animate-pulse" />
          <div className="h-4 w-24 rounded bg-foreground/10 animate-pulse" />
          <div className="h-7 w-20 rounded-full bg-foreground/10 animate-pulse" />
        </div>
        <div className="h-4 w-full rounded bg-foreground/10 animate-pulse" />
        <div className="h-4 w-3/4 rounded bg-foreground/10 animate-pulse" />
      </div>
      {/* Media skeleton */}
      <div className="flex-shrink-0 w-[360px] rounded-2xl bg-foreground/10 animate-pulse" style={{ height: "calc(100vh - 56px - 80px)", maxWidth: 480 }} />
      {/* Action rail skeleton */}
      <div className="flex flex-col items-center gap-4 flex-shrink-0 self-end pb-2">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="flex flex-col items-center gap-1">
            <div className="h-11 w-11 rounded-full bg-foreground/10 animate-pulse" />
            <div className="h-3 w-6 rounded bg-foreground/10 animate-pulse" />
          </div>
        ))}
        <div className="flex flex-col items-center gap-1 mt-2">
          <div className="h-10 w-10 rounded-full bg-foreground/10 animate-pulse" />
          <div className="h-10 w-10 rounded-full bg-foreground/10 animate-pulse" />
        </div>
      </div>
    </div>
  );
}

function MobileFeedSkeleton() {
  return (
    <div className="hidden max-sm:block relative h-[calc(100dvh-104px)]">
      <div className="absolute inset-2 rounded-2xl bg-foreground/10 animate-pulse" />
      {/* Bottom author skeleton */}
      <div className="absolute left-4 right-16 bottom-4 z-10">
        <div className="flex items-center gap-2 mb-3">
          <div className="h-9 w-9 rounded-full bg-foreground/15 animate-pulse" />
          <div className="h-4 w-24 rounded bg-foreground/15 animate-pulse" />
          <div className="h-7 w-20 rounded-full bg-foreground/15 animate-pulse" />
        </div>
        <div className="h-4 w-3/4 rounded bg-foreground/15 animate-pulse mb-2" />
        <div className="h-4 w-1/2 rounded bg-foreground/15 animate-pulse" />
      </div>
      {/* Right action rail skeleton */}
      <div className="absolute right-3 bottom-20 z-10 flex flex-col items-center gap-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-10 w-10 rounded-full bg-foreground/15 animate-pulse" />
        ))}
      </div>
    </div>
  );
}

/* ── Feed ── */
function FeedContent() {
  const { isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const query = useSearchParams().get("q") ?? "";

  const cached = feedStateStore.hasCache(query) ? feedStateStore.get() : null;

  const [posts, setPosts] = useState<StatusPost[]>(cached?.posts ?? []);
  const [page, setPage] = useState(cached?.page ?? 1);
  const [hasMore, setHasMore] = useState(cached?.hasMore ?? true);
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(() => {
    if (!cached) return 0;
    try { return parseInt(sessionStorage.getItem("stories_idx") ?? "0") || 0; } catch { return 0; }
  });
  const [hasNewPosts, setHasNewPosts] = useState(false);
  const latestPostIdRef = useRef<string | null>(null);
  const [commentPanelPostId, setCommentPanelPostId] = useState<string | null>(() => {
    try { return sessionStorage.getItem("stories_comment_post") || null; } catch { return null; }
  });
  const [commentPanelCount, setCommentPanelCount] = useState(() => {
    try { return parseInt(sessionStorage.getItem("stories_comment_count") ?? "0") || 0; } catch { return 0; }
  });
  const drawerOpen = commentPanelPostId !== null;
  const hasMoreRef = useRef(hasMore);
  const isFetchingRef = useRef(isFetching);
  const pageRef = useRef(page);
  useEffect(() => { hasMoreRef.current = hasMore; }, [hasMore]);
  useEffect(() => { isFetchingRef.current = isFetching; }, [isFetching]);
  useEffect(() => { pageRef.current = page; }, [page]);

  const loadPage = useCallback(
    async (pageToLoad: number) => {
      setIsFetching(true);
      setError(null);
      try {
        const path = query
          ? `/status/search?q=${encodeURIComponent(query)}&page=${pageToLoad}&limit=${PAGE_SIZE}`
          : `/status/public?page=${pageToLoad}&limit=${PAGE_SIZE}`;
        const data = await apiGet<StatusPost[]>(path);
        setPosts((prev) => {
          const next = pageToLoad === 1 ? data : [...prev, ...data];
          feedStateStore.save({ posts: next, page: pageToLoad, hasMore: data.length === PAGE_SIZE, query });
          return next;
        });
        setHasMore(data.length === PAGE_SIZE);
        setPage(pageToLoad);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Couldn't load the feed.");
      } finally {
        setIsFetching(false);
      }
    },
    [query]
  );

  useEffect(() => {
    if (isLoading) return;
    loadPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, query]);

  useEffect(() => {
    if (isAuthenticated) markFeedSeen();
  }, [isAuthenticated]);

  const resetTriggeredRef = useRef(false);
  useEffect(() => {
    return feedStateStore.subscribe(() => {
      const s = feedStateStore.get();
      setPosts(s.posts);
      if (s.posts.length === 0 && !isFetchingRef.current) {
        resetTriggeredRef.current = true;
        setCurrentIdx(0);
        setHasNewPosts(false);
        latestPostIdRef.current = null;
        didRestore.current = false;
        scrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
        loadPage(1);
      }
    });
  }, [loadPage]);

  useEffect(() => {
    if (posts.length > 0 && !latestPostIdRef.current) {
      latestPostIdRef.current = posts[0].id;
    }
  }, [posts]);

  useEffect(() => {
    if (!isAuthenticated || query) return;
    const interval = setInterval(async () => {
      try {
        const data = await apiGet<StatusPost[]>(`/status/public?page=1&limit=1`);
        if (data.length > 0 && latestPostIdRef.current && data[0].id !== latestPostIdRef.current) {
          setHasNewPosts(true);
        }
      } catch {}
    }, 30000);
    return () => clearInterval(interval);
  }, [isAuthenticated, query]);

  const liveStreams = useLiveStreams();

  const groupedPosts = useMemo(() => groupPosts(posts), [posts]);

  const feedItems: FeedItem[] = useMemo(() => {
    const items: FeedItem[] = groupedPosts.map((posts) => ({ kind: "post" as const, posts }));
    if (liveStreams.length === 0) return items;
    if (items.length === 0) return liveStreams.map((s) => ({ kind: "live" as const, stream: s }));
    const result: FeedItem[] = [];
    const gap = Math.max(3, Math.floor(items.length / (liveStreams.length + 1)));
    let li = 0;
    for (let i = 0; i < items.length; i++) {
      if (li < liveStreams.length && i > 0 && i % gap === 0) {
        result.push({ kind: "live", stream: liveStreams[li++] });
      }
      result.push(items[i]);
    }
    while (li < liveStreams.length) result.push({ kind: "live", stream: liveStreams[li++] });
    return result;
  }, [groupedPosts, liveStreams]);

  useEffect(() => {
    videoFeedStore.setFeedVideos(posts);
  }, [posts]);

  // Prefetch next page when near end
  useEffect(() => {
    if (feedItems.length > 0 && currentIdx >= feedItems.length - 3 && hasMoreRef.current && !isFetchingRef.current) {
      loadPage(pageRef.current + 1);
    }
  }, [currentIdx, feedItems.length, loadPage]);

  // Record views for the current post group so the unseen-first feed works
  const viewedIdsRef = useRef(new Set<string>());
  useEffect(() => {
    const item = feedItems[currentIdx];
    if (!item || item.kind !== "post") return;
    for (const p of item.posts) {
      if (viewedIdsRef.current.has(p.id)) continue;
      viewedIdsRef.current.add(p.id);
      apiPost(`/status/${p.id}/view`, {}).catch(() => {});
    }
  }, [currentIdx, feedItems]);

  const desktopRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const mobileScrollRef = useRef<HTMLDivElement>(null);
  const mobileSwipeX = useRef(0);
  const mobileSwipeY = useRef(0);
  const mobileSwipeT = useRef(0);
  const lastNavTime = useRef(0);
  const accDelta = useRef(0);
  const mobileScrollLock = useRef(false);

  const navigateTo = useCallback((idx: number, smooth = true) => {
    setCurrentIdx(idx);
    try { sessionStorage.setItem("stories_idx", String(idx)); } catch {}
    for (const ref of [scrollRef, mobileScrollRef]) {
      const el = ref.current;
      if (!el) continue;
      if (ref === scrollRef) desktopScrollLock.current = true;
      else mobileScrollLock.current = true;
      el.scrollTo({ top: idx * el.clientHeight, behavior: smooth ? "smooth" : "instant" });
      const lockRef = ref === scrollRef ? desktopScrollLock : mobileScrollLock;
      setTimeout(() => { lockRef.current = false; }, smooth ? 400 : 50);
    }
  }, []);

  const goNext = useCallback(() => {
    setCurrentIdx((i) => {
      const next = Math.min(i + 1, feedItems.length - 1);
      navigateTo(next);
      return next;
    });
  }, [feedItems.length, navigateTo]);

  const goPrev = useCallback(() => {
    setCurrentIdx((i) => {
      const prev = Math.max(i - 1, 0);
      navigateTo(prev);
      return prev;
    });
  }, [navigateTo]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable) return;
      if (e.key === "ArrowDown" || e.key === "j") { e.preventDefault(); goNext(); }
      if (e.key === "ArrowUp" || e.key === "k") { e.preventDefault(); goPrev(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev]);

  // Desktop scroll — track current index from native scroll position
  const desktopScrollLock = useRef(false);
  const handleDesktopScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el || desktopScrollLock.current) return;
    const h = el.clientHeight;
    if (h === 0) return;
    const idx = Math.round(el.scrollTop / h);
    if (idx !== currentIdx) {
      setCurrentIdx(idx);
      try { sessionStorage.setItem("stories_idx", String(idx)); } catch {}
    }
  }, [currentIdx]);

  // Restore saved position once feed loads
  const didRestore = useRef(false);
  useEffect(() => {
    if (didRestore.current || feedItems.length === 0) return;
    didRestore.current = true;
    const clamped = Math.min(currentIdx, feedItems.length - 1);
    if (clamped > 0) requestAnimationFrame(() => navigateTo(clamped, false));
    else if (currentIdx !== clamped) setCurrentIdx(0);
  }, [feedItems.length, currentIdx, navigateTo]);

  const currentFeedItem = feedItems[currentIdx];
  const currentGroup = currentFeedItem?.kind === "post" ? currentFeedItem.posts : undefined;

  const goToLatest = useCallback(async () => {
    setCurrentIdx(0);
    setHasNewPosts(false);
    try { sessionStorage.setItem("stories_idx", "0"); } catch {}
    await loadPage(1);
    latestPostIdRef.current = null;
  }, [loadPage]);

  const openComment = useCallback(() => {
    if (!currentGroup) return;
    const id = currentGroup[0].id;
    const count = currentGroup[0].commentCount ?? 0;
    setCommentPanelPostId(id);
    setCommentPanelCount(count);
    try { sessionStorage.setItem("stories_comment_post", id); sessionStorage.setItem("stories_comment_count", String(count)); } catch {}
  }, [currentGroup]);

  const closeComment = useCallback(() => {
    setCommentPanelPostId(null);
    try { sessionStorage.removeItem("stories_comment_post"); sessionStorage.removeItem("stories_comment_count"); } catch {}
  }, []);

  return (
    <>
      {/* ── Desktop view ── */}
      <div ref={desktopRef} className={`relative h-[calc(100vh-56px)] overflow-hidden transition-[padding] duration-300 max-sm:hidden ${drawerOpen ? "pr-[400px]" : ""}`}>
        {query && (
          <div className="absolute top-0 left-0 right-0 z-20 border-b border-border bg-background/80 backdrop-blur px-4 py-3 text-sm text-light-text">
            Results for <span className="font-bold text-text">{query}</span>
          </div>
        )}

        {isFetching && posts.length === 0 && <FeedSkeleton />}
        {!isFetching && posts.length === 0 && error && (
          <div className="flex h-full items-center justify-center px-4">
            <ErrorState
              isOffline={error.toLowerCase().includes("no internet") || error.toLowerCase().includes("network")}
              onRetry={() => loadPage(1)}
            />
          </div>
        )}
        {!isFetching && posts.length === 0 && !error && (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-light-text">Nothing here yet.</p>
          </div>
        )}

        {feedItems.length > 0 && (
          <div ref={scrollRef} className="no-scrollbar h-full overflow-y-auto" style={{ scrollSnapType: "y mandatory", WebkitOverflowScrolling: "touch" }} onScroll={handleDesktopScroll}>
            {feedItems.map((item, idx) => {
              const isNearby = Math.abs(idx - currentIdx) <= 2;
              const key = item.kind === "live" ? `live-${item.stream.roomId}` : item.posts[0].id;
              return (
                <div key={key} className="h-full" style={{ scrollSnapAlign: "start", scrollSnapStop: "always" }}>
                  {isNearby ? (
                    item.kind === "live" ? (
                      <LiveFeedCard
                        stream={item.stream}
                        onPrev={goPrev}
                        onNext={goNext}
                        hasPrev={idx > 0}
                        hasNext={idx < feedItems.length - 1 || hasMore}
                      />
                    ) : (
                      <ShortsCard
                        items={item.posts}
                        onComment={openComment}
                        onPrev={goPrev}
                        onNext={goNext}
                        hasPrev={idx > 0}
                        hasNext={idx < feedItems.length - 1 || hasMore}
                      />
                    )
                  ) : <div className="h-full" />}
                </div>
              );
            })}
          </div>
        )}

        <CommentsDrawer
          postId={commentPanelPostId}
          commentCount={commentPanelCount}
          onClose={closeComment}
        />

        {hasNewPosts && (
          <button
            onClick={goToLatest}
            className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-black shadow-lg hover:opacity-90 transition-opacity"
          >
            <IoArrowUpOutline size={16} />
            <span className="text-[13px] font-bold">Latest</span>
          </button>
        )}

        {isFetching && posts.length > 0 && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-foreground/30 border-t-primary" />
          </div>
        )}
      </div>

      {/* ── Mobile view (scroll-snap, smooth scroll between posts) ── */}
      <div className="hidden max-sm:block relative h-[calc(100dvh-104px)]">

        {isFetching && posts.length === 0 && <MobileFeedSkeleton />}
        {!isFetching && posts.length === 0 && error && (
          <div className="flex h-full items-center justify-center px-4">
            <ErrorState
              isOffline={error.toLowerCase().includes("no internet") || error.toLowerCase().includes("network")}
              onRetry={() => loadPage(1)}
            />
          </div>
        )}
        {!isFetching && posts.length === 0 && !error && (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-light-text">Nothing here yet.</p>
          </div>
        )}

        {feedItems.length > 0 && (
          <div
            ref={mobileScrollRef}
            className="no-scrollbar h-full overflow-y-auto"
            style={{ scrollSnapType: "y mandatory", WebkitOverflowScrolling: "touch" }}
            onScroll={() => {
              const el = mobileScrollRef.current;
              if (!el || mobileScrollLock.current) return;
              const h = el.clientHeight;
              if (h === 0) return;
              const idx = Math.round(el.scrollTop / h);
              if (idx !== currentIdx) {
                setCurrentIdx(idx);
                try { sessionStorage.setItem("stories_idx", String(idx)); } catch {}
              }
            }}
          >
            {feedItems.map((item, idx) => {
              const isNearby = Math.abs(idx - currentIdx) <= 2;
              const key = item.kind === "live" ? `live-${item.stream.roomId}` : item.posts[0].id;
              return (
                <div key={key} className="h-full" style={{ scrollSnapAlign: "start", scrollSnapStop: "always" }}>
                  {isNearby ? (
                    item.kind === "live" ? (
                      <LiveFeedCard
                        stream={item.stream}
                        onPrev={goPrev}
                        onNext={goNext}
                        hasPrev={idx > 0}
                        hasNext={idx < feedItems.length - 1 || hasMore}
                      />
                    ) : (
                      <MobileShortsCard
                        items={item.posts}
                        onComment={openComment}
                        onPrev={goPrev}
                        onNext={goNext}
                        hasPrev={idx > 0}
                        hasNext={idx < feedItems.length - 1 || hasMore}
                      />
                    )
                  ) : <div className="h-full" />}
                </div>
              );
            })}
          </div>
        )}

        <CommentsDrawer
          postId={commentPanelPostId}
          commentCount={commentPanelCount}
          onClose={closeComment}
        />

        {hasNewPosts && (
          <button
            onClick={goToLatest}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-black shadow-lg active:opacity-80 transition-opacity"
          >
            <IoArrowUpOutline size={16} />
            <span className="text-[13px] font-bold">Latest</span>
          </button>
        )}

        {isFetching && posts.length > 0 && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-foreground/30 border-t-primary" />
          </div>
        )}
      </div>
    </>
  );
}

export default function FeedPage() {
  return (
    <Suspense>
      <FeedContent />
    </Suspense>
  );
}
