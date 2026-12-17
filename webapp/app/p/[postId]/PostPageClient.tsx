"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  IoArrowBack,
  IoHeartOutline,
  IoHeart,
  IoChatbubbleEllipsesOutline,
  IoShareOutline,
  IoBookmarkOutline,
  IoBookmark,
  IoPersonOutline,
  IoEyeOutline,
  IoArrowUndoOutline,
  IoThumbsUpOutline,
  IoThumbsUp,
  IoThumbsDownOutline,
  IoThumbsDown,
  IoChevronBack,
  IoChevronForward,
  IoEllipsisHorizontal,
  IoRocketOutline,
  IoPinOutline,
  IoStatsChartOutline,
  IoTrashOutline,
  IoPersonAddOutline,
  IoPersonRemoveOutline,
  IoVolumeMuteOutline,
  IoBanOutline,
  IoFlagOutline,
  IoCodeSlashOutline,
  IoSend,
  IoCartOutline,
} from "react-icons/io5";
import { FaRetweet } from "react-icons/fa";
import { useAuth } from "@/lib/AuthContext";
import { useUi } from "@/lib/UiContext";
import { useJobSocket } from "@/lib/jobSocket";
import { apiGet, apiPost, apiDelete } from "@/lib/api";
import { useBookmark } from "@/lib/bookmarks";
import { postDetailStore } from "@/lib/postDetailStore";
import { feedStateStore } from "@/lib/feedStateStore";
import RankBadge from "@/components/RankBadge";
import LinkText from "@/components/LinkText";
import VideoPlayer from "@/components/VideoPlayer";
import CommentsDrawer from "@/components/CommentsDrawer";
import type { StatusPost } from "@/lib/types";
import { profileUrl, postUrl } from "@/lib/url";
import { useChatStore } from "@/lib/chatStore";
import { chatSocket } from "@/lib/chatSocket";
import { AuthStorage as PostAuthStorage } from "@/lib/authStorage";

function handlePostBuyClick(post: StatusPost) {
  const product = post.product!;
  const contact = { userId: post.userId, name: post.userName, photo: post.userPhoto ?? null, occupation: post.userOccupation ?? null };
  const productCtx = { productId: product.id, productName: product.name, productPrice: product.price, productImage: product.images?.[0]?.imageUrl, postImage: post.thumbnailUrl ?? (post.type === "image" ? post.content : undefined) ?? product.images?.[0]?.imageUrl, sellerId: post.userId, statusId: post.id };
  useChatStore.getState().openChatWithProduct(contact, productCtx);
  const myUserId = PostAuthStorage.getProfile()?.id;
  if (myUserId) {
    const inquiryText = `Hi! I'm interested in "${product.name}" for ₦${Number(product.price).toLocaleString()}. Is it still available?`;
    const meta = JSON.stringify({ productId: productCtx.productId, productName: productCtx.productName, productPrice: productCtx.productPrice, productImage: productCtx.productImage, postImage: productCtx.postImage, statusId: productCtx.statusId, sellerId: productCtx.sellerId });
    const clientMessageId = chatSocket.send(post.userId, inquiryText, "product_inquiry", { metadata: meta });
    useChatStore.getState().addMessage(post.userId, {
      id: clientMessageId ?? crypto.randomUUID(),
      clientMessageId: clientMessageId ?? undefined,
      senderId: myUserId,
      recipientId: post.userId,
      content: inquiryText,
      messageType: "product_inquiry",
      timestamp: Date.now(),
      status: clientMessageId ? "sending" : "failed",
      metadata: meta,
    }, true);
  }
}

interface Comment {
  id: string;
  statusId: string;
  userId: string;
  userName: string;
  userPhoto: string | null;
  userOccupation?: string | null;
  userGlobalActivityScore?: number;
  userRankVisible?: boolean;
  content: string;
  parentCommentId: string | null;
  createdAt: string;
  agreeCount: number;
  disagreeCount: number;
  myReaction: "agree" | "disagree" | null;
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

function formatDate(iso: string) {
  return new Date(iso).toLocaleString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function autoGrow(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = el.scrollHeight + "px";
}

const STICKER_SEP = "__sticker__";
const GIF_SEP = "__gif__";

function isGiphyUrl(s: string): boolean {
  try { return new URL(s).hostname.includes("giphy.com"); } catch { return false; }
}

function parseCommentContent(content: string): { text: string | null; gifUrl: string | null; stickerUrl: string | null } {
  if (isGiphyUrl(content)) return { text: null, gifUrl: content, stickerUrl: null };
  const stickerIdx = content.indexOf(STICKER_SEP);
  if (stickerIdx !== -1) {
    const url = content.slice(stickerIdx + STICKER_SEP.length).trim();
    const text = content.slice(0, stickerIdx).trim() || null;
    return { text, gifUrl: null, stickerUrl: url };
  }
  const gifIdx = content.indexOf(GIF_SEP);
  if (gifIdx !== -1) {
    const url = content.slice(gifIdx + GIF_SEP.length).trim();
    const text = content.slice(0, gifIdx).trim() || null;
    return { text, gifUrl: url, stickerUrl: null };
  }
  return { text: content, gifUrl: null, stickerUrl: null };
}

function CommentItem({
  comment,
  statusId,
  socket,
  onReply,
  onReactionUpdate,
  replyCount = 0,
}: {
  comment: Comment;
  statusId: string;
  socket: ReturnType<typeof useJobSocket>["socket"];
  onReply: (name: string, id: string) => void;
  onReactionUpdate: (commentId: string, agreeCount: number, disagreeCount: number, myReaction: "agree" | "disagree" | null) => void;
  replyCount?: number;
}) {
  const commentRouter = useRouter();
  const { user: authUser } = useAuth();
  const [localAgree, setLocalAgree] = useState(comment.agreeCount);
  const [localDisagree, setLocalDisagree] = useState(comment.disagreeCount);
  const [myReaction, setMyReaction] = useState(comment.myReaction);

  useEffect(() => {
    setLocalAgree(comment.agreeCount);
    setLocalDisagree(comment.disagreeCount);
    setMyReaction(comment.myReaction);
  }, [comment.agreeCount, comment.disagreeCount, comment.myReaction]);

  const handleReact = useCallback(
    (reaction: "agree" | "disagree") => {
      if (!socket) return;
      const newReaction = myReaction === reaction ? null : reaction;
      const oldReaction = myReaction;
      const oldAgree = localAgree;
      const oldDisagree = localDisagree;
      let newAgree = localAgree;
      let newDisagree = localDisagree;
      if (oldReaction === "agree") newAgree--;
      if (oldReaction === "disagree") newDisagree--;
      if (newReaction === "agree") newAgree++;
      if (newReaction === "disagree") newDisagree++;
      setMyReaction(newReaction);
      setLocalAgree(newAgree);
      setLocalDisagree(newDisagree);
      socket.emit("react_comment", { statusId, commentId: comment.id, reaction: newReaction });
      onReactionUpdate(comment.id, newAgree, newDisagree, newReaction);
      void oldReaction; void oldAgree; void oldDisagree;
    },
    [socket, statusId, comment.id, myReaction, localAgree, localDisagree, onReactionUpdate]
  );

  return (
    <div className="flex gap-2.5 py-3">
      <button
        onClick={() => commentRouter.push(comment.userId === authUser?.id ? "/profile" : profileUrl(comment.userName, comment.userId))}
        className="flex-shrink-0"
      >
        {comment.userPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={comment.userPhoto} alt={comment.userName} className="h-8 w-8 rounded-full object-cover" />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-border/40">
            <IoPersonOutline size={16} className="text-light-text" />
          </div>
        )}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="tw-bold text-[14px] text-text">{comment.userName}</span>
          <RankBadge activityScore={comment.userGlobalActivityScore ?? 0} rankVisible={comment.userRankVisible !== false} plain className="" />
          <span className="text-[11px] text-light-text">{timeAgo(comment.createdAt)}</span>
        </div>
        {(() => {
          const { text, gifUrl, stickerUrl } = parseCommentContent(comment.content);
          return (
            <>
              {text && <p className="mt-0.5 text-[13px] font-bold leading-[18px] text-text">{text}</p>}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {stickerUrl && <img src={stickerUrl} alt="sticker" className="mt-1.5 h-20 w-20 object-contain" />}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {gifUrl && <img src={gifUrl} alt="gif" className="mt-1.5 max-h-40 max-w-[160px] rounded-lg object-contain" />}
            </>
          );
        })()}
        <div className="mt-1.5 flex items-center gap-3">
          <button onClick={() => handleReact("agree")} className={`flex items-center gap-1 text-[11px] font-bold ${myReaction === "agree" ? "text-[#6B4EFF]" : "text-light-text"}`}>
            {myReaction === "agree" ? <IoThumbsUp size={13} /> : <IoThumbsUpOutline size={13} />}
            {localAgree > 0 && localAgree}
          </button>
          <button onClick={() => handleReact("disagree")} className={`flex items-center gap-1 text-[11px] font-bold ${myReaction === "disagree" ? "text-red-400" : "text-light-text"}`}>
            {myReaction === "disagree" ? <IoThumbsDown size={13} /> : <IoThumbsDownOutline size={13} />}
            {localDisagree > 0 && localDisagree}
          </button>
          <button onClick={() => onReply(comment.userName, comment.id)} className="text-[11px] font-bold text-light-text hover:text-text">
            Reply{replyCount > 0 ? ` (${replyCount})` : ""}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main page ──
export default function PostPageClient() {
  const { postId } = useParams<{ postId: string }>();
  const router = useRouter();
  const { user, isAuthenticated, isLoading } = useAuth();
  const { notify } = useUi();
  const { socket } = useJobSocket();

  // The resolved full UUID (unknown until we fetch from /status/by-short/:postId)
  const [statusId, setStatusId] = useState<string>("");

  const [post, setPost] = useState<StatusPost | null>(null);
  const [activeGroupIdx, setActiveGroupIdx] = useState(0);
  const [isFollowingAuthor, setIsFollowingAuthor] = useState(false);
  const followLoadingRef = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [commentCount, setCommentCount] = useState(0);
  const [isLiked, setIsLiked] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [replyText, setReplyText] = useState("");
  const [replyTo, setReplyTo] = useState<{ name: string; commentId: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [loadingPost, setLoadingPost] = useState(true);
  const [threadCommentId, setThreadCommentId] = useState<string | null>(null);
  const { isBookmarked, toggle: toggleBookmark } = useBookmark(statusId);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const savedScrollY = useRef(0);
  const prevThreadId = useRef<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [mobileCommentOpen, setMobileCommentOpen] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const swipeStartX = useRef(0);
  const swipeStartY = useRef(0);

  useEffect(() => {
    if (prevThreadId.current !== null && threadCommentId === null) {
      const y = savedScrollY.current;
      const scroller = document.querySelector("main") as HTMLElement | null;
      const t = setTimeout(() => { if (scroller) scroller.scrollTop = y; else window.scrollTo({ top: y, behavior: "instant" }); }, 10);
      prevThreadId.current = null;
      return () => clearTimeout(t);
    }
    prevThreadId.current = threadCommentId;
  }, [threadCommentId]);

  useEffect(() => {
    if (post) {
      setLikeCount(post.likeCount ?? 0);
      setCommentCount(post.commentCount ?? 0);
      setIsLiked(post.isLiked ?? false);
    }
  }, [post]);

  // Step 1: resolve short ID → full UUID + seed post data
  useEffect(() => {
    if (isLoading || !postId || statusId) return;
    apiGet<{ id: string; type: string; caption: string | null; thumbnailUrl: string | null; ownerId: string; ownerName: string; ownerPhoto: string | null }>(
      `/status/by-short/${postId}`, { auth: false }
    )
      .then(async (preview) => {
        setStatusId(preview.id);
        // Try to find full post data in the author's public feed
        const feed = await apiGet<StatusPost[]>(`/status/public?authorId=${preview.ownerId}`, { auth: false });
        const found = Array.isArray(feed) ? feed.find((p) => p.id === preview.id) : null;
        if (found) {
          setPost(found);
          postDetailStore.set(found);
          // Populate group so the image carousel works on direct URL navigation
          if (found.groupId) {
            const groupPosts = (feed as StatusPost[])
              .filter((p) => p.groupId === found.groupId)
              .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
            if (groupPosts.length > 1) postDetailStore.setGroup(groupPosts);
          }
        } else {
          setPost({
            id: preview.id,
            userId: preview.ownerId,
            userName: preview.ownerName,
            userPhoto: preview.ownerPhoto,
            type: preview.type as StatusPost["type"],
            content: "",
            caption: preview.caption,
            thumbnailUrl: preview.thumbnailUrl,
            duration: null,
            createdAt: new Date().toISOString(),
            expiresAt: new Date().toISOString(),
            likeCount: 0,
            commentCount: 0,
            viewCount: 0,
            isLiked: false,
            groupId: null,
          });
        }
      })
      .catch(() => {})
      .finally(() => setLoadingPost(false));
  }, [isLoading, postId, statusId]);

  // Step 2: fetch follow status + increment view count once post is known
  useEffect(() => {
    if (!post || !isAuthenticated || !user || !statusId) return;
    if (post.userId !== user.id && post.isFollowingAuthor === undefined) {
      apiGet<{ is_following?: boolean }>(`/users/${post.userId}/profile`)
        .then((p) => { if (typeof p.is_following === "boolean") setIsFollowingAuthor(p.is_following); })
        .catch(() => {});
    } else if (post.isFollowingAuthor !== undefined) {
      setIsFollowingAuthor(post.isFollowingAuthor);
    }
    apiPost(`/status/${statusId}/view`, {}).catch(() => {});
  }, [post?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Step 3: fetch comments once statusId is known
  useEffect(() => {
    if (!statusId) return;
    apiGet<Comment[]>(`/status/${statusId}/comments`, { auth: false })
      .then((res) => { if (Array.isArray(res)) setComments(res); })
      .catch(() => {});
  }, [statusId]);

  // Socket: join/leave room, live events
  useEffect(() => {
    if (!socket || !statusId) return;
    socket.emit("join_status_room", { statusId });

    const onLikeAck = (data: { statusId: string; liked: boolean; likeCount: number }) => {
      if (data.statusId !== statusId) return;
      setIsLiked(data.liked);
      setLikeCount(data.likeCount);
      feedStateStore.updatePost(data.statusId, { likeCount: data.likeCount, isLiked: data.liked });
    };

    const onLikeUpdate = (data: { statusId: string; likeCount: number }) => {
      if (data.statusId !== statusId) return;
      setLikeCount(data.likeCount);
      feedStateStore.updatePost(data.statusId, { likeCount: data.likeCount });
    };

    const onCommented = (data: {
      statusId: string;
      commentId: string;
      commenterId: string;
      commenterName: string;
      commenterPhoto: string | null;
      content: string;
      parentCommentId: string | null;
      commentCount: number;
    }) => {
      if (data.statusId !== statusId) return;
      setCommentCount(data.commentCount);
      feedStateStore.updatePost(data.statusId, { commentCount: data.commentCount });
      setComments((prev) => {
        if (prev.some((c) => c.id === data.commentId)) return prev;
        return [
          ...prev,
          {
            id: data.commentId,
            statusId: data.statusId,
            userId: data.commenterId,
            userName: data.commenterName,
            userPhoto: data.commenterPhoto,
            content: data.content,
            parentCommentId: data.parentCommentId,
            createdAt: new Date().toISOString(),
            agreeCount: 0,
            disagreeCount: 0,
            myReaction: null,
          },
        ];
      });
    };

    const onCommentReacted = (data: { commentId: string; agreeCount: number; disagreeCount: number }) => {
      setComments((prev) =>
        prev.map((c) =>
          c.id === data.commentId
            ? { ...c, agreeCount: data.agreeCount, disagreeCount: data.disagreeCount }
            : c
        )
      );
    };

    const onReactAck = (data: {
      commentId: string;
      agreeCount: number;
      disagreeCount: number;
      myReaction: "agree" | "disagree" | null;
    }) => {
      setComments((prev) =>
        prev.map((c) =>
          c.id === data.commentId
            ? { ...c, agreeCount: data.agreeCount, disagreeCount: data.disagreeCount, myReaction: data.myReaction }
            : c
        )
      );
    };

    socket.on("like_status_ack", onLikeAck);
    socket.on("status_like_update", onLikeUpdate);
    socket.on("status_commented", onCommented);
    socket.on("comment_reacted", onCommentReacted);
    socket.on("react_comment_ack", onReactAck);

    return () => {
      socket.emit("leave_status_room", { statusId });
      socket.off("like_status_ack", onLikeAck);
      socket.off("status_like_update", onLikeUpdate);
      socket.off("status_commented", onCommented);
      socket.off("comment_reacted", onCommentReacted);
      socket.off("react_comment_ack", onReactAck);
    };
  }, [socket, statusId]);

  const handleLike = useCallback(() => {
    if (!isAuthenticated) { router.push("/login"); return; }
    if (!socket || !post || !statusId) return;
    const nowLiked = !isLiked;
    setIsLiked(nowLiked);
    setLikeCount((c) => c + (nowLiked ? 1 : -1));
    socket.emit("like_status", { statusId, statusOwnerId: post.userId });
  }, [socket, post, isLiked, statusId]);

  const handleToggleFollow = useCallback(async () => {
    if (!isAuthenticated) { router.push("/login"); return; }
    if (!post || followLoadingRef.current) return;
    followLoadingRef.current = true;
    const was = isFollowingAuthor;
    setIsFollowingAuthor(!was);
    try {
      if (was) {
        await apiDelete(`/users/follow/${post.userId}`);
      } else {
        await apiPost(`/users/follow/${post.userId}`, {});
      }
    } catch {
      setIsFollowingAuthor(was);
      notify("Something went wrong. Please try again.");
    } finally {
      followLoadingRef.current = false;
    }
  }, [post, isFollowingAuthor, notify]);

  async function handleNotInterested() {
    setMenuOpen(false);
    try { await apiPost(`/status/${statusId}/hide`, {}); router.back(); } catch { /* silent */ }
  }
  async function handleMoreLikeThis() {
    setMenuOpen(false);
    try { await apiPost(`/status/${statusId}/more-like-this`, {}); } catch { /* silent */ }
    notify("Got it — we'll show you more like this");
  }
  async function handleMute() {
    setMenuOpen(false);
    if (!post) return;
    try { await apiPost(`/users/mute/${post.userId}`, {}); notify(`@${post.userName} muted`); router.back(); } catch { notify("Could not mute — try again"); }
  }
  async function handleBlock() {
    setMenuOpen(false);
    if (!post) return;
    try { await apiPost(`/users/block/${post.userId}`, {}); notify(`@${post.userName} blocked`); router.back(); } catch { notify("Could not block — try again"); }
  }
  async function handleReport() {
    setMenuOpen(false);
    try { await apiPost(`/status/${statusId}/report`, { reason: "inappropriate" }); notify("Post reported — thanks for the feedback"); } catch { notify("Post reported"); }
  }
  async function handleDelete() {
    setMenuOpen(false);
    try { await apiDelete(`/status/${statusId}`); notify("Post deleted"); router.back(); } catch { notify("Could not delete — try again"); }
  }
  async function handlePin() {
    setMenuOpen(false);
    try { await apiPost(`/status/${statusId}/pin`, {}); notify("Post pinned to your profile"); } catch { notify("Could not pin — try again"); }
  }
  function handleCopyLink() {
    setMenuOpen(false);
    navigator.clipboard?.writeText(window.location.href).catch(() => {});
    notify("Link copied");
  }
  function handleEmbedPost() {
    setMenuOpen(false);
    if (!statusId) return;
    const embedCode = `<iframe src="${window.location.origin}${postUrl(statusId)}" width="550" height="400" frameborder="0" scrolling="no"></iframe>`;
    navigator.clipboard?.writeText(embedCode).catch(() => {});
    notify("Embed code copied");
  }

  const handleCommentReaction = useCallback(
    (commentId: string, agreeCount: number, disagreeCount: number, myReaction: "agree" | "disagree" | null) => {
      setComments((prev) =>
        prev.map((c) => c.id === commentId ? { ...c, agreeCount, disagreeCount, myReaction } : c)
      );
    },
    []
  );

  const handleSubmit = useCallback(async () => {
    if (!isAuthenticated) { router.push("/login"); return; }
    if (!replyText.trim() || submitting || !statusId) return;
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = { content: replyText.trim() };
      const parentId = replyTo?.commentId ?? (threadCommentId ?? undefined);
      if (parentId) body.parentCommentId = parentId;
      const newComment = await apiPost<Comment>(`/status/${statusId}/comments`, body);
      if (newComment) {
        setComments((prev) => {
          if (prev.some((c) => c.id === newComment.id)) return prev;
          return [...prev, newComment];
        });
        setCommentCount((c) => c + 1);
      }
      setReplyText("");
      setReplyTo(null);
      if (inputRef.current) inputRef.current.style.height = "auto";
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Couldn't post your reply");
    } finally {
      setSubmitting(false);
    }
  }, [replyText, submitting, replyTo, threadCommentId, statusId, notify]);

  const startReply = useCallback((name: string, commentId: string) => {
    setThreadCommentId(commentId);
    setReplyTo({ name, commentId });
    setTimeout(() => inputRef.current?.focus(), 50);
  }, []);

  if (isLoading || (loadingPost && !post)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-zinc-400 border-t-transparent" />
      </div>
    );
  }
  if (!post) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <p className="text-light-text">Post not found or has expired.</p>
      </div>
    );
  }

  const groupItems = (post.groupId ? postDetailStore.getGroup(post.groupId) : null) ?? [post];
  const activeItem = groupItems[activeGroupIdx] ?? post;
  const isVideo = activeItem.type === "video";
  const isImage = activeItem.type === "image";
  const isText = post.type === "text";

  const threadComment = threadCommentId ? comments.find((c) => c.id === threadCommentId) ?? null : null;
  const threadReplies = threadCommentId ? comments.filter((c) => c.parentCommentId === threadCommentId) : [];
  const topLevelComments = comments.filter((c) => !c.parentCommentId);

  const maxH = "calc(100vh - 56px - 40px)";

  return (
    <>
    {/* ── Mobile TikTok fullscreen view ── */}
    <div
      className="sm:hidden relative h-[calc(100vh-112px)] w-full overflow-hidden bg-black p-2"
      style={{ touchAction: groupItems.length > 1 ? 'pan-y' : undefined }}
      onTouchStart={(e) => { swipeStartX.current = e.touches[0].clientX; swipeStartY.current = e.touches[0].clientY; }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - swipeStartX.current;
        const dy = e.changedTouches[0].clientY - swipeStartY.current;
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40 && groupItems.length > 1) {
          if (dx < 0 && activeGroupIdx < groupItems.length - 1) setActiveGroupIdx((i) => i + 1);
          else if (dx > 0 && activeGroupIdx > 0) setActiveGroupIdx((i) => i - 1);
        }
      }}
    >
      {/* Full-screen media */}
      {isVideo && activeItem.content && (
        <div className="absolute inset-2 rounded-2xl overflow-hidden [&_video]:!h-full [&_video]:!w-full [&_video]:!max-h-none [&_video]:!max-w-none [&_video]:!object-contain [&>div]:!h-full [&>div]:!w-full">
          <VideoPlayer src={activeItem.content} poster={activeItem.thumbnailUrl ?? undefined} />
        </div>
      )}
      {isImage && (activeItem.content || activeItem.thumbnailUrl) && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={activeItem.content || activeItem.thumbnailUrl!} alt="" className="absolute inset-2 h-[calc(100%-16px)] w-[calc(100%-16px)] object-contain rounded-2xl" />
      )}
      {isText && (
        <div className="absolute inset-2 flex items-center justify-center bg-zinc-900 px-6 rounded-2xl">
          <p className="max-w-sm text-center text-[18px] leading-[26px] text-white whitespace-pre-wrap">
            <LinkText text={post.content || post.caption || ""} />
          </p>
        </div>
      )}

      {/* Bottom gradient */}
      <div className="absolute bottom-0 left-0 right-0 h-[250px] bg-gradient-to-t from-black/80 via-black/40 to-transparent pointer-events-none" />

      {/* Back button */}
      <button
        onClick={() => router.back()}
        className="absolute left-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 backdrop-blur-sm text-white"
      >
        <IoArrowBack size={16} />
      </button>

      {/* Carousel dots */}
      {groupItems.length > 1 && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
          {groupItems.map((_, i) => (
            <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === activeGroupIdx ? "bg-white" : "bg-white/40"}`} />
          ))}
        </div>
      )}

      {/* Author + Caption — bottom left */}
      <div
        className="absolute bottom-4 left-4 right-16 z-10"
        onTouchStart={(e) => { swipeStartX.current = e.touches[0].clientX; swipeStartY.current = e.touches[0].clientY; }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - swipeStartX.current;
          const dy = e.changedTouches[0].clientY - swipeStartY.current;
          if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40 && groupItems.length > 1) {
            if (dx < 0 && activeGroupIdx < groupItems.length - 1) setActiveGroupIdx((i) => i + 1);
            else if (dx > 0 && activeGroupIdx > 0) setActiveGroupIdx((i) => i - 1);
          }
        }}
      >
        <div className="flex items-center gap-2 mb-2">
          <button onClick={() => router.push(profileUrl(post.userName, post.userId))} className="flex-shrink-0">
            {post.userPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={post.userPhoto} alt={post.userName} className="h-9 w-9 rounded-full object-cover border-2 border-white/30" />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20">
                <IoPersonOutline size={16} className="text-white" />
              </div>
            )}
          </button>
          <button onClick={() => router.push(profileUrl(post.userName, post.userId))} className="text-left">
            <span className="tw-bold text-[15px] text-white">{post.userName}</span>
            <RankBadge activityScore={post.userGlobalActivityScore ?? 0} rankVisible={post.userRankVisible !== false} plain className="" />
            <p className="text-[11px] text-white/60">Aired: {timeAgo(post.createdAt)}</p>
          </button>
          {user?.id !== post.userId && (
            <button
              onClick={handleToggleFollow}
              className={`flex-shrink-0 rounded-full px-4 py-1.5 text-[12px] font-bold transition-colors ${
                isFollowingAuthor
                  ? "border border-white/30 text-white hover:bg-white/10"
                  : "bg-white text-black hover:bg-white/90"
              }`}
            >
              {isFollowingAuthor ? "Following" : "Follow"}
            </button>
          )}
        </div>
        {!isText && post.caption && (
          <p
            onClick={() => setCaptionExpanded(e => !e)}
            className={`tw-bold text-[15px] leading-[22px] text-white cursor-pointer ${captionExpanded ? "" : "line-clamp-2"}`}
          >
            {post.caption}
          </p>
        )}
      </div>

      {/* Product card — mobile */}
      {post.product && (
        <div className="absolute bottom-4 left-4 right-16 z-10" style={{ bottom: post.caption && !isText ? 100 : 60 }}>
          <div className="rounded-xl bg-black/60 backdrop-blur-md border border-white/10 p-3">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-bold text-white truncate">{post.product.name}</p>
                <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                  <span className="rounded-full bg-primary px-3 py-1 text-[13px] font-bold text-black">
                    ₦{Number(post.product.price).toLocaleString()}
                  </span>
                  {post.product.condition === "used" && (
                    <span className="rounded-full bg-orange-500/20 border border-orange-500/40 px-2 py-0.5 text-[10px] font-bold text-orange-300">Used</span>
                  )}
                </div>
              </div>
              {post.product.availableQuantity > 0 && user?.id !== post.userId && (
                <button
                  onClick={() => handlePostBuyClick(post)}
                  className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-[12px] font-bold text-black hover:opacity-90 flex-shrink-0"
                >
                  <IoCartOutline size={14} />
                  Buy
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Action buttons — right side */}
      <div className="absolute right-3 bottom-20 z-10 flex flex-col items-center gap-4">
        <div className="flex flex-col items-center gap-0.5">
          <button onClick={handleLike} className={`flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-sm transition-colors ${isLiked ? "bg-red-500/15 text-red-500" : "bg-feed-bg text-text active:bg-red-500/10 active:text-red-500"}`}>
            {isLiked ? <IoHeart size={18} /> : <IoHeartOutline size={18} />}
          </button>
          <span className="text-[10px] font-bold text-light-text">{fmt(likeCount)}</span>
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <button onClick={() => setMobileCommentOpen(true)} className="flex h-8 w-8 items-center justify-center rounded-full bg-feed-bg backdrop-blur-sm text-text transition-colors active:bg-blue-500/10 active:text-blue-400">
            <IoChatbubbleEllipsesOutline size={18} />
          </button>
          <span className="text-[10px] font-bold text-light-text">{fmt(commentCount)}</span>
        </div>
        <button onClick={toggleBookmark} className={`flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-sm transition-colors ${isBookmarked ? "bg-amber-500/15 text-[#D4A400]" : "bg-feed-bg text-text active:bg-amber-500/10 active:text-amber-400"}`}>
          {isBookmarked ? <IoBookmark size={18} /> : <IoBookmarkOutline size={18} />}
        </button>
        <button
          onClick={async () => {
            const url = window.location.href;
            try { if (navigator.share) await navigator.share({ url }); else { await navigator.clipboard.writeText(url); notify("Link copied"); } } catch {}
          }}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-feed-bg backdrop-blur-sm text-text transition-colors active:bg-emerald-500/10 active:text-emerald-400"
        >
          <IoShareOutline size={18} />
        </button>
        {/* More menu */}
        <div className="relative" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => setMenuOpen(o => !o)} className="flex h-8 w-8 items-center justify-center rounded-full bg-feed-bg backdrop-blur-sm text-text transition-colors active:bg-foreground/20">
            <IoEllipsisHorizontal size={18} />
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => { setMenuOpen(false); setConfirmDelete(false); }} />
              <div className="fixed z-20 w-[240px] max-h-[60vh] overflow-y-auto rounded-2xl border border-border bg-background shadow-2xl" style={{ bottom: 80, right: 16 }}>
                {user?.id === post.userId ? (
                  <>
                    <button onClick={() => { setMenuOpen(false); router.push(`/boost/${statusId}`); }} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                      <IoRocketOutline size={16} className="text-[#6B4EFF] flex-shrink-0" /><span className="truncate">Boost Post</span>
                    </button>
                    <button onClick={handlePin} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                      <IoPinOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Pin to your profile</span>
                    </button>
                    <button onClick={() => setMenuOpen(false)} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                      <IoStatsChartOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">View post activity</span>
                    </button>
                    {!confirmDelete ? (
                      <button onClick={() => setConfirmDelete(true)} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-red-400 hover:bg-feed-bg">
                        <IoTrashOutline size={16} className="flex-shrink-0" />Delete post
                      </button>
                    ) : (
                      <div className="border-t border-border px-4 py-3">
                        <p className="mb-2.5 text-[12px] text-light-text">Delete this post?</p>
                        <div className="flex gap-2">
                          <button onClick={handleDelete} className="flex-1 rounded-lg bg-red-500 py-1.5 text-[12px] font-bold text-white hover:opacity-90">Delete</button>
                          <button onClick={() => setConfirmDelete(false)} className="flex-1 rounded-lg bg-feed-bg py-1.5 text-[12px] font-bold text-text hover:bg-border">Cancel</button>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <button onClick={handleNotInterested} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                      <IoThumbsDownOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Not interested</span>
                    </button>
                    <button onClick={handleMoreLikeThis} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                      <IoThumbsUpOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">More like this</span>
                    </button>
                    <button onClick={async () => { await handleToggleFollow(); setMenuOpen(false); }} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                      {isFollowingAuthor ? <IoPersonRemoveOutline size={16} className="text-light-text flex-shrink-0" /> : <IoPersonAddOutline size={16} className="text-light-text flex-shrink-0" />}
                      <span className="truncate">{isFollowingAuthor ? `Unfollow @${post.userName}` : `Follow @${post.userName}`}</span>
                    </button>
                    <button onClick={handleMute} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                      <IoVolumeMuteOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Mute @{post.userName}</span>
                    </button>
                    <button onClick={handleBlock} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                      <IoBanOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Block @{post.userName}</span>
                    </button>
                    <button onClick={handleReport} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-red-400 hover:bg-feed-bg">
                      <IoFlagOutline size={16} className="flex-shrink-0" /><span className="truncate">Report post</span>
                    </button>
                  </>
                )}
                <button onClick={handleCopyLink} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                  <IoShareOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Copy link</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Mobile comments drawer */}
      <CommentsDrawer
        postId={mobileCommentOpen ? statusId : null}
        commentCount={commentCount}
        onClose={() => setMobileCommentOpen(false)}
      />
    </div>

    {/* ── Desktop 3-column layout ── */}
    <div className="hidden sm:flex h-[calc(100vh-56px)] bg-background overflow-hidden">

      {/* ── Left section: stories-style layout ── */}
      <div className="flex flex-1 min-w-0 items-center justify-center gap-5 pt-5 pb-5 relative">
        {/* Back button — top-left */}
        <button
          onClick={() => router.back()}
          className="absolute left-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-feed-bg text-text hover:bg-border transition-colors"
        >
          <IoArrowBack size={16} />
        </button>

          <>
            {/* ── Left column: caption/author (bottom-aligned, like stories) ── */}
            <div className="flex-shrink-0 w-[280px] flex flex-col gap-2 self-end pb-2">
              <div className="flex items-center gap-2">
                <button onClick={() => router.push(profileUrl(post.userName, post.userId))} className="flex-shrink-0">
                  {post.userPhoto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={post.userPhoto} alt={post.userName} className="h-9 w-9 rounded-full object-cover" />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-border/40">
                      <IoPersonOutline size={16} className="text-light-text" />
                    </div>
                  )}
                </button>
                <button onClick={() => router.push(profileUrl(post.userName, post.userId))} className="min-w-0 text-left">
                  <span className="tw-bold text-[15px] text-text">{post.userName}</span>
                  <RankBadge activityScore={post.userGlobalActivityScore ?? 0} rankVisible={post.userRankVisible !== false} plain className="" />
                </button>
                {user?.id !== post.userId && (
                  <button
                    onClick={handleToggleFollow}
                    className={`flex-shrink-0 rounded-full px-4 py-1.5 text-[12px] font-bold transition-colors ${
                      isFollowingAuthor
                        ? "border border-border text-text hover:bg-foreground/10"
                        : "bg-foreground text-background hover:opacity-90"
                    }`}
                  >
                    {isFollowingAuthor ? "Following" : "Follow"}
                  </button>
                )}
              </div>
              {!isText && post.caption && (
                <p className="tw-bold text-[15px] leading-[22px] text-text line-clamp-2">
                  <LinkText text={post.caption} />
                </p>
              )}
              {/* Product card — desktop */}
              {post.product && (
                <div className="mt-2 rounded-xl border border-border bg-feed-bg p-3">
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-bold text-text truncate">{post.product.name}</p>
                      {post.product.description && (
                        <p className="mt-0.5 text-[12px] text-light-text line-clamp-2">{post.product.description}</p>
                      )}
                      <div className="mt-2 flex items-center gap-2 flex-wrap">
                        <span className="rounded-full bg-primary px-3 py-1 text-[13px] font-bold text-black">
                          ₦{Number(post.product.price).toLocaleString()}
                        </span>
                        {post.product.condition === "used" && (
                          <span className="rounded-full bg-orange-500/20 border border-orange-500/40 px-2 py-0.5 text-[10px] font-bold text-orange-300">Used</span>
                        )}
                        {post.product.availableQuantity > 0 ? (
                          <span className="text-[11px] text-light-text">{post.product.availableQuantity} available</span>
                        ) : (
                          <span className="text-[11px] font-bold text-red-400">Sold out</span>
                        )}
                      </div>
                    </div>
                    {post.product.availableQuantity > 0 && user?.id !== post.userId && (
                      <button
                        onClick={() => handlePostBuyClick(post)}
                        className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-[12px] font-bold text-black hover:opacity-90 flex-shrink-0"
                      >
                        <IoCartOutline size={14} />
                        Buy
                      </button>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-light-text">
                    {post.product.deliveryAvailable && <span>Delivery</span>}
                    {post.product.pickupAvailable && <span>Pickup</span>}
                    {post.product.locationLabel && <span>{post.product.locationLabel}</span>}
                    <span className="capitalize">{post.product.category}</span>
                  </div>
                </div>
              )}
            </div>

            {/* ── Media card — natural size, capped ── */}
            <div
              className="relative flex-shrink-0 overflow-hidden rounded-2xl"
              style={{ maxHeight: maxH, maxWidth: 480, touchAction: groupItems.length > 1 ? 'pan-y' : undefined }}
              onTouchStart={(e) => { swipeStartX.current = e.touches[0].clientX; swipeStartY.current = e.touches[0].clientY; }}
              onTouchEnd={(e) => {
                const dx = e.changedTouches[0].clientX - swipeStartX.current;
                const dy = e.changedTouches[0].clientY - swipeStartY.current;
                if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40 && groupItems.length > 1) {
                  if (dx < 0 && activeGroupIdx < groupItems.length - 1) setActiveGroupIdx((i) => i + 1);
                  else if (dx > 0 && activeGroupIdx > 0) setActiveGroupIdx((i) => i - 1);
                }
              }}
              onPointerDown={(e) => { if (e.pointerType !== 'touch') { swipeStartX.current = e.clientX; swipeStartY.current = e.clientY; } }}
              onPointerUp={(e) => {
                if (e.pointerType !== 'touch') {
                  const dx = e.clientX - swipeStartX.current;
                  const dy = e.clientY - swipeStartY.current;
                  if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) {
                    if (dx < 0 && activeGroupIdx < groupItems.length - 1) setActiveGroupIdx((i) => i + 1);
                    else if (dx > 0 && activeGroupIdx > 0) setActiveGroupIdx((i) => i - 1);
                  }
                }
              }}
            >
              {isImage && (activeItem.content || activeItem.thumbnailUrl) && (
                <div className="cursor-zoom-in" onClick={() => setLightboxOpen(true)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={activeItem.content || activeItem.thumbnailUrl!} alt="" className="w-auto max-w-[480px] rounded-2xl" style={{ maxHeight: maxH }} />
                </div>
              )}
              {isVideo && activeItem.content && (
                <div className="[&_video]:max-w-[480px] [&_video]:w-auto [&_video]:rounded-2xl [&>div]:flex [&>div]:items-center" style={{ maxHeight: maxH }}>
                  <VideoPlayer src={activeItem.content} poster={activeItem.thumbnailUrl ?? undefined} />
                </div>
              )}
              {isText && (
                <div className="flex items-center justify-center bg-zinc-900 w-[360px]" style={{ height: maxH }}>
                  <p className="max-w-sm text-center text-[16px] leading-[24px] text-white whitespace-pre-wrap px-6">
                    <LinkText text={post.content || post.caption || ""} />
                  </p>
                </div>
              )}
              {groupItems.length > 1 && activeGroupIdx > 0 && (
                <button onClick={() => setActiveGroupIdx((i) => i - 1)} className="absolute left-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 z-10">
                  <IoChevronBack size={20} />
                </button>
              )}
              {groupItems.length > 1 && activeGroupIdx < groupItems.length - 1 && (
                <button onClick={() => setActiveGroupIdx((i) => i + 1)} className="absolute right-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 z-10">
                  <IoChevronForward size={20} />
                </button>
              )}
              {groupItems.length > 1 && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 flex gap-1.5 z-10">
                  {groupItems.map((_, i) => (
                    <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === activeGroupIdx ? "bg-white" : "bg-white/40"}`} />
                  ))}
                </div>
              )}
            </div>

            {/* ── Action rail ── */}
            <div className="flex flex-col items-center gap-3 flex-shrink-0 self-end pb-2">
              <div className="flex flex-col items-center gap-1">
                <button onClick={handleLike} className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${isLiked ? "bg-red-500/15 text-red-500" : "bg-feed-bg text-text hover:bg-red-500/10 hover:text-red-500"}`}>
                  {isLiked ? <IoHeart size={20} /> : <IoHeartOutline size={20} />}
                </button>
                <span className="text-[10px] font-bold text-light-text">{fmt(likeCount)}</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <button onClick={() => inputRef.current?.focus()} className="flex h-9 w-9 items-center justify-center rounded-full bg-feed-bg text-text transition-colors hover:bg-blue-500/10 hover:text-blue-400">
                  <IoChatbubbleEllipsesOutline size={20} />
                </button>
                <span className="text-[10px] font-bold text-light-text">{fmt(commentCount)}</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <button onClick={toggleBookmark} className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${isBookmarked ? "bg-amber-500/15 text-[#D4A400]" : "bg-feed-bg text-text hover:bg-amber-500/10 hover:text-amber-400"}`}>
                  {isBookmarked ? <IoBookmark size={20} /> : <IoBookmarkOutline size={20} />}
                </button>
              </div>
              <div className="flex flex-col items-center gap-1">
                <button
                  onClick={async () => {
                    const url = window.location.href;
                    try { if (navigator.share) await navigator.share({ url }); else { await navigator.clipboard.writeText(url); notify("Link copied"); } } catch {}
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-feed-bg text-text transition-colors hover:bg-emerald-500/10 hover:text-emerald-400"
                >
                  <IoShareOutline size={20} />
                </button>
                <span className="text-[10px] font-bold text-light-text">Share</span>
              </div>
              <div className="relative" onClick={(e) => e.stopPropagation()}>
                <button onClick={() => setMenuOpen(o => !o)} className="flex h-11 w-11 items-center justify-center rounded-full text-light-text transition-colors hover:bg-feed-bg">
                  <IoEllipsisHorizontal size={24} />
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => { setMenuOpen(false); setConfirmDelete(false); }} />
                    <div className="fixed z-20 w-[240px] max-h-[60vh] overflow-y-auto rounded-2xl border border-border bg-background shadow-2xl" style={{ bottom: 80, right: 60 }}>
                      {user?.id === post.userId ? (
                        <>
                          <button onClick={() => { setMenuOpen(false); router.push(`/boost/${statusId}`); }} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                            <IoRocketOutline size={16} className="text-[#6B4EFF] flex-shrink-0" /><span className="truncate">Boost Post</span>
                          </button>
                          <button onClick={handlePin} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                            <IoPinOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Pin to your profile</span>
                          </button>
                          <button onClick={() => setMenuOpen(false)} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                            <IoStatsChartOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">View post activity</span>
                          </button>
                          {!confirmDelete ? (
                            <button onClick={() => setConfirmDelete(true)} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-red-400 hover:bg-feed-bg">
                              <IoTrashOutline size={16} className="flex-shrink-0" />Delete post
                            </button>
                          ) : (
                            <div className="border-t border-border px-4 py-3">
                              <p className="mb-2.5 text-[12px] text-light-text">Delete this post?</p>
                              <div className="flex gap-2">
                                <button onClick={handleDelete} className="flex-1 rounded-lg bg-red-500 py-1.5 text-[12px] font-bold text-white hover:opacity-90">Delete</button>
                                <button onClick={() => setConfirmDelete(false)} className="flex-1 rounded-lg bg-feed-bg py-1.5 text-[12px] font-bold text-text hover:bg-border">Cancel</button>
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <button onClick={handleNotInterested} className="flex w-full items-center gap-3 px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                            <IoThumbsDownOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Not interested</span>
                          </button>
                          <button onClick={handleMoreLikeThis} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                            <IoThumbsUpOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">More like this</span>
                          </button>
                          <button onClick={async () => { await handleToggleFollow(); setMenuOpen(false); }} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                            {isFollowingAuthor ? <IoPersonRemoveOutline size={16} className="text-light-text flex-shrink-0" /> : <IoPersonAddOutline size={16} className="text-light-text flex-shrink-0" />}
                            <span className="truncate">{isFollowingAuthor ? `Unfollow @${post.userName}` : `Follow @${post.userName}`}</span>
                          </button>
                          <button onClick={handleMute} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                            <IoVolumeMuteOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Mute @{post.userName}</span>
                          </button>
                          <button onClick={handleBlock} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                            <IoBanOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Block @{post.userName}</span>
                          </button>
                          <button onClick={handleEmbedPost} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                            <IoCodeSlashOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Embed post</span>
                          </button>
                          <button onClick={handleReport} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-red-400 hover:bg-feed-bg">
                            <IoFlagOutline size={16} className="flex-shrink-0" /><span className="truncate">Report post</span>
                          </button>
                        </>
                      )}
                      <button onClick={handleCopyLink} className="flex w-full items-center gap-3 border-t border-border px-4 py-3 text-left text-[13px] font-bold text-text hover:bg-feed-bg">
                        <IoShareOutline size={16} className="text-light-text flex-shrink-0" /><span className="truncate">Copy link</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </>
      </div>{/* end left section */}

      {/* ── Right: permanent comments panel ── */}
      <div className="w-[400px] flex-shrink-0 border-l border-border flex flex-col overflow-hidden bg-background">
        {/* Header */}
        <div className="flex-shrink-0 flex items-center gap-2 px-4 py-3 border-b border-border">
          {threadComment ? (
            <>
              <button onClick={() => { setThreadCommentId(null); setReplyTo(null); }} className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-feed-bg transition-colors">
                <IoArrowBack size={14} className="text-text" />
              </button>
              <span className="text-[13px] font-bold text-text">Replies</span>
              <span className="text-[12px] text-light-text">({threadReplies.length})</span>
            </>
          ) : (
            <>
              <IoChatbubbleEllipsesOutline size={16} className="text-light-text" />
              <span className="text-[13px] font-bold text-text">Comments</span>
              <span className="text-[12px] text-light-text">({commentCount})</span>
            </>
          )}
          <span className="ml-auto flex items-center gap-1 text-[10px] text-light-text">
            <IoEyeOutline size={11} />
            {fmt(post?.viewCount ?? 0)}
          </span>
        </div>

        {threadComment ? (
          <>
            {/* Thread view inside sidebar */}
            <div className="flex-1 overflow-y-auto px-4">
              <div className="rounded-2xl bg-feed-bg px-3 mt-2">
                <CommentItem
                  comment={threadComment}
                  statusId={statusId}
                  socket={socket}
                  onReply={() => {
                    setReplyTo({ name: threadComment.userName, commentId: threadComment.id });
                    setTimeout(() => inputRef.current?.focus(), 50);
                  }}
                  onReactionUpdate={handleCommentReaction}
                  replyCount={threadReplies.length}
                />
              </div>
              {threadReplies.length > 0 ? (
                <div className="divide-y divide-border/40 mt-2">
                  {threadReplies.map((reply) => (
                    <CommentItem
                      key={reply.id}
                      comment={reply}
                      statusId={statusId}
                      socket={socket}
                      onReply={(name) => {
                        setReplyTo({ name, commentId: threadComment.id });
                        setTimeout(() => inputRef.current?.focus(), 50);
                      }}
                      onReactionUpdate={handleCommentReaction}
                    />
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-[13px] text-light-text">No replies yet.</p>
              )}
            </div>

            {/* Thread composer */}
            <div className="flex-shrink-0 border-t border-border px-4 py-3">
              {replyTo && (
                <div className="mb-2 flex items-center gap-1 text-[11px] text-light-text">
                  <IoArrowUndoOutline size={11} />
                  <span>Replying to <strong className="text-text">@{replyTo.name}</strong></span>
                  <button onClick={() => setReplyTo(null)} className="ml-auto text-light-text hover:text-text">✕</button>
                </div>
              )}
              <div className="flex items-center gap-2">
                {user?.profile_photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.profile_photo_url} alt="" className="h-7 w-7 flex-shrink-0 rounded-full object-cover" />
                ) : (
                  <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-border/40">
                    <IoPersonOutline size={13} className="text-light-text" />
                  </div>
                )}
                <div className="flex-1 min-w-0 rounded-full bg-feed-bg border border-border px-3 py-1.5">
                  <textarea
                    ref={inputRef}
                    value={replyText}
                    onChange={(e) => { setReplyText(e.target.value); autoGrow(e.target); }}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSubmit(); } }}
                    placeholder={`Reply to ${replyTo?.name ?? threadComment.userName}…`}
                    rows={1}
                    className="w-full resize-none overflow-hidden bg-transparent text-[13px] font-bold text-text placeholder-light-text placeholder:font-bold outline-none"
                    style={{ minHeight: 20, maxHeight: 80 }}
                  />
                </div>
                <button
                  onClick={handleSubmit}
                  disabled={!replyText.trim() || submitting}
                  className="flex-shrink-0 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-black disabled:opacity-40"
                >
                  <IoSend size={14} />
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Comments list */}
            <div className="flex-1 overflow-y-auto px-4 divide-y divide-border/40">
              {loadingPost && (
                <div className="flex justify-center py-8">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-light-text/30 border-t-light-text" />
                </div>
              )}
              {topLevelComments.length === 0 && !loadingPost && (
                <div className="flex flex-col items-center gap-2 py-10 text-center">
                  <IoChatbubbleEllipsesOutline size={28} className="text-light-text/30" />
                  <p className="text-[13px] text-light-text">No comments yet. Be the first!</p>
                </div>
              )}
              {topLevelComments.map((comment) => {
                const count = comments.filter((c) => c.parentCommentId === comment.id).length;
                return (
                  <CommentItem
                    key={comment.id}
                    comment={comment}
                    statusId={statusId}
                    socket={socket}
                    onReply={(name, id) => startReply(name, id)}
                    onReactionUpdate={handleCommentReaction}
                    replyCount={count}
                  />
                );
              })}
            </div>

            {/* Composer */}
            <div className="flex-shrink-0 border-t border-border px-4 py-3">
              <div className="flex items-center gap-2">
                {user?.profile_photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.profile_photo_url} alt="" className="h-7 w-7 flex-shrink-0 rounded-full object-cover" />
                ) : (
                  <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-border/40">
                    <IoPersonOutline size={13} className="text-light-text" />
                  </div>
                )}
                <div className="flex-1 min-w-0 rounded-full bg-feed-bg border border-border px-3 py-1.5">
                  <textarea
                    ref={inputRef}
                    value={replyText}
                    onChange={(e) => { setReplyText(e.target.value); autoGrow(e.target); }}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSubmit(); } }}
                    placeholder="Write a comment…"
                    rows={1}
                    className="w-full resize-none overflow-hidden bg-transparent text-[13px] font-bold text-text placeholder-light-text placeholder:font-bold outline-none"
                    style={{ minHeight: 20, maxHeight: 80 }}
                  />
                </div>
                <button
                  onClick={handleSubmit}
                  disabled={!replyText.trim() || submitting}
                  className="flex-shrink-0 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-black disabled:opacity-40"
                >
                  <IoSend size={14} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Full-screen image lightbox ── */}
      {lightboxOpen && isImage && (activeItem.content || activeItem.thumbnailUrl) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95"
          onClick={() => setLightboxOpen(false)}
          onPointerDown={(e) => { swipeStartX.current = e.clientX; swipeStartY.current = e.clientY; }}
          onPointerUp={(e) => {
            const dx = e.clientX - swipeStartX.current;
            const dy = e.clientY - swipeStartY.current;
            if (Math.abs(dy) > Math.abs(dx) && dy > 60) { setLightboxOpen(false); return; }
            if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) {
              if (dx < 0 && activeGroupIdx < groupItems.length - 1) setActiveGroupIdx((i) => i + 1);
              else if (dx > 0 && activeGroupIdx > 0) setActiveGroupIdx((i) => i - 1);
            }
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={activeItem.content || activeItem.thumbnailUrl!}
            alt=""
            className="max-h-full max-w-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          {/* Close */}
          <button
            onClick={() => setLightboxOpen(false)}
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          >
            ✕
          </button>
          {/* Prev/next for group */}
          {groupItems.length > 1 && activeGroupIdx > 0 && (
            <button
              onClick={(e) => { e.stopPropagation(); setActiveGroupIdx((i) => i - 1); }}
              className="absolute left-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70"
            >
              <IoChevronBack size={22} />
            </button>
          )}
          {groupItems.length > 1 && activeGroupIdx < groupItems.length - 1 && (
            <button
              onClick={(e) => { e.stopPropagation(); setActiveGroupIdx((i) => i + 1); }}
              className="absolute right-4 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70"
            >
              <IoChevronForward size={22} />
            </button>
          )}
          {/* Dot indicators */}
          {groupItems.length > 1 && (
            <div className="absolute bottom-6 flex gap-2">
              {groupItems.map((_, i) => (
                <div key={i} className={`h-1.5 w-1.5 rounded-full transition-colors ${i === activeGroupIdx ? "bg-white" : "bg-white/35"}`} />
              ))}
            </div>
          )}
        </div>
      )}

    </div>
    </>
  );
}
