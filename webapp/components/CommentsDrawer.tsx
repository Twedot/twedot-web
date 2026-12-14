"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  IoClose,
  IoChatbubbleEllipsesOutline,
  IoPersonOutline,
  IoArrowUndoOutline,
  IoChevronBack,
  IoSend,
} from "react-icons/io5";
import { useAuth } from "@/lib/AuthContext";
import { useUi } from "@/lib/UiContext";
import { useJobSocket } from "@/lib/jobSocket";
import { apiGet, apiPost } from "@/lib/api";
import RankBadge from "@/components/RankBadge";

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

function timeAgo(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

function autoGrow(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = el.scrollHeight + "px";
}

function parseCommentContent(content: string): { text: string | null; gifUrl: string | null; stickerUrl: string | null } {
  try { if (new URL(content).hostname.includes("giphy.com")) return { text: null, gifUrl: content, stickerUrl: null }; } catch { /* not a url */ }
  const si = content.indexOf("__sticker__");
  if (si !== -1) { const url = content.slice(si + 11).trim(); const text = content.slice(0, si).trim() || null; return { text, gifUrl: null, stickerUrl: url }; }
  const gi = content.indexOf("__gif__");
  if (gi !== -1) { const url = content.slice(gi + 7).trim(); const text = content.slice(0, gi).trim() || null; return { text, gifUrl: url, stickerUrl: null }; }
  return { text: content, gifUrl: null, stickerUrl: null };
}

function CommentRow({
  comment,
  onReply,
  replyCount,
}: {
  comment: Comment;
  onReply: (name: string, commentId: string) => void;
  replyCount: number;
}) {
  return (
    <div className="flex gap-2.5 py-3 border-b border-border/40 last:border-0">
      {comment.userPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={comment.userPhoto} alt={comment.userName} className="h-8 w-8 flex-shrink-0 rounded-full object-cover" />
      ) : (
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-border/40">
          <IoPersonOutline size={15} className="text-light-text" />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 mb-0.5">
          <span className="text-[12px] font-bold text-text">{comment.userName}</span>
          <RankBadge activityScore={comment.userGlobalActivityScore ?? 0} rankVisible={comment.userRankVisible !== false} plain className="" />
          <span className="text-[10px] text-light-text">{timeAgo(comment.createdAt)}</span>
        </div>
        {(() => {
          const { text, gifUrl, stickerUrl } = parseCommentContent(comment.content);
          return (<>
            {text && <p className="text-[13px] font-bold leading-[18px] text-text break-words">{text}</p>}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {stickerUrl && <img src={stickerUrl} alt="sticker" className="mt-1 h-20 w-20 object-contain" />}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {gifUrl && <img src={gifUrl} alt="gif" className="mt-1 max-h-40 max-w-[160px] rounded-lg object-contain" />}
          </>);
        })()}
        <button
          onClick={() => onReply(comment.userName, comment.id)}
          className="mt-1 flex items-center gap-1 text-[11px] font-bold text-light-text hover:text-text transition-colors"
        >
          <IoArrowUndoOutline size={11} />
          Reply{replyCount > 0 ? ` (${replyCount})` : ""}
        </button>
      </div>
    </div>
  );
}

export default function CommentsDrawer({
  postId,
  commentCount,
  onClose,
}: {
  postId: string | null;
  commentCount: number;
  onClose: () => void;
}) {
  const { user, isAuthenticated } = useAuth();
  const { notify } = useUi();
  const { socket } = useJobSocket();
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<{ name: string; commentId: string } | null>(null);
  const [threadCommentId, setThreadCommentId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [count, setCount] = useState(commentCount);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCount(commentCount);
  }, [commentCount]);

  useEffect(() => {
    if (!postId) { setComments([]); setThreadCommentId(null); setReplyTo(null); return; }
    setLoading(true);
    setThreadCommentId(null);
    setReplyTo(null);
    apiGet<Comment[]>(`/status/${postId}/comments`)
      .then((data) => setComments(data ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [postId]);

  useEffect(() => {
    if (!socket || !postId) return;
    socket.emit("join_status_room", { statusId: postId });

    const onCommented = (data: { statusId: string; commentId: string; commenterId: string; commenterName: string; commenterPhoto: string | null; content: string; parentCommentId: string | null; commentCount: number }) => {
      if (data.statusId !== postId) return;
      setComments((prev) => {
        if (prev.some((c) => c.id === data.commentId)) return prev;
        return [...prev, {
          id: data.commentId, statusId: data.statusId, userId: data.commenterId,
          userName: data.commenterName, userPhoto: data.commenterPhoto, content: data.content,
          parentCommentId: data.parentCommentId, createdAt: new Date().toISOString(),
          agreeCount: 0, disagreeCount: 0, myReaction: null,
        }];
      });
      setCount(data.commentCount);
    };

    socket.on("status_commented", onCommented);
    return () => {
      socket.emit("leave_status_room", { statusId: postId });
      socket.off("status_commented", onCommented);
    };
  }, [socket, postId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [comments.length]);

  const handleSubmit = useCallback(async () => {
    if (!text.trim() || submitting || !postId) return;
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = { content: text.trim() };
      const parentId = replyTo?.commentId ?? (threadCommentId ?? undefined);
      if (parentId) body.parentCommentId = parentId;
      const newComment = await apiPost<Comment>(`/status/${postId}/comments`, body);
      if (newComment) {
        setComments((prev) => {
          if (prev.some((c) => c.id === newComment.id)) return prev;
          return [...prev, newComment];
        });
        setCount((c) => c + 1);
      }
      setText("");
      setReplyTo(null);
      if (inputRef.current) inputRef.current.style.height = "auto";
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Couldn't post your comment");
    } finally {
      setSubmitting(false);
    }
  }, [text, submitting, postId, replyTo, threadCommentId, notify]);

  if (!postId) return null;

  const topLevel = comments.filter((c) => !c.parentCommentId);
  const threadReplies = threadCommentId ? comments.filter((c) => c.parentCommentId === threadCommentId) : [];
  const threadComment = threadCommentId ? comments.find((c) => c.id === threadCommentId) : null;
  const replyCountFor = (id: string) => comments.filter((c) => c.parentCommentId === id).length;

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-black/40" onClick={onClose} />

      {/* Drawer */}
      <div className="fixed right-0 top-0 bottom-0 z-50 flex flex-col w-full max-w-[400px] bg-background border-l border-border shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-border flex-shrink-0">
          <div className="flex items-center gap-2">
            {threadCommentId ? (
              <button
                onClick={() => { setThreadCommentId(null); setReplyTo(null); }}
                className="flex h-8 w-8 items-center justify-center rounded-full text-light-text hover:bg-feed-bg"
              >
                <IoChevronBack size={18} />
              </button>
            ) : (
              <IoChatbubbleEllipsesOutline size={18} className="text-light-text" />
            )}
            <span className="text-[14px] font-bold text-text">
              {threadCommentId ? "Replies" : "Comments"}
            </span>
            {!threadCommentId && count > 0 && <span className="text-[12px] text-light-text">({count})</span>}
          </div>
          <button onClick={onClose} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-feed-bg text-light-text hover:text-text transition-colors">
            <IoClose size={18} />
          </button>
        </div>

        {/* Comments list */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4">
          {loading && (
            <div className="flex items-center justify-center py-10">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-light-text/30 border-t-light-text" />
            </div>
          )}

          {threadCommentId && threadComment ? (
            <>
              {/* Parent comment */}
              <div className="border-b border-border/40 pb-1">
                <CommentRow
                  comment={threadComment}
                  onReply={(name, id) => {
                    setReplyTo({ name, commentId: id });
                    setTimeout(() => inputRef.current?.focus(), 50);
                  }}
                  replyCount={threadReplies.length}
                />
              </div>
              {/* Replies */}
              <div className="pl-5">
                {threadReplies.length === 0 && (
                  <p className="py-6 text-center text-[12px] text-light-text">No replies yet</p>
                )}
                {threadReplies.map((reply) => (
                  <CommentRow
                    key={reply.id}
                    comment={reply}
                    onReply={(name) => {
                      setReplyTo({ name, commentId: threadCommentId });
                      setTimeout(() => inputRef.current?.focus(), 50);
                    }}
                    replyCount={0}
                  />
                ))}
              </div>
            </>
          ) : (
            <>
              {!loading && topLevel.length === 0 && (
                <div className="flex flex-col items-center gap-2 py-10 text-center">
                  <IoChatbubbleEllipsesOutline size={28} className="text-light-text/30" />
                  <p className="text-[13px] text-light-text">No comments yet. Be the first!</p>
                </div>
              )}
              {topLevel.map((comment) => (
                <CommentRow
                  key={comment.id}
                  comment={comment}
                  onReply={(name, id) => {
                    setThreadCommentId(id);
                    setReplyTo({ name, commentId: id });
                    setTimeout(() => inputRef.current?.focus(), 50);
                  }}
                  replyCount={replyCountFor(comment.id)}
                />
              ))}
            </>
          )}
        </div>

        {/* Composer */}
        <div className="flex-shrink-0 border-t border-border px-4 py-3">
          {replyTo && (
            <div className="mb-2 flex items-center gap-1.5 text-[11px] text-light-text">
              <IoArrowUndoOutline size={11} />
              <span>Replying to <strong className="text-text">@{replyTo.name}</strong></span>
              <button onClick={() => { setReplyTo(null); if (threadCommentId) setThreadCommentId(null); }} className="ml-auto hover:text-text">✕</button>
            </div>
          )}
          <div className="flex items-end gap-2">
            {user?.profile_photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.profile_photo_url} alt="" className="mb-1 h-7 w-7 flex-shrink-0 rounded-full object-cover" />
            ) : (
              <div className="mb-1 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-border/40">
                <IoPersonOutline size={13} className="text-light-text" />
              </div>
            )}
            <div className="flex-1 min-w-0 rounded-2xl bg-feed-bg border border-border px-3 py-2">
              <textarea
                ref={inputRef}
                value={text}
                onChange={(e) => { setText(e.target.value); autoGrow(e.target); }}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSubmit(); } }}
                placeholder={isAuthenticated ? (replyTo ? `Reply to @${replyTo.name}…` : "Write a comment…") : "Log in to comment"}
                disabled={!isAuthenticated}
                rows={1}
                className="w-full resize-none overflow-hidden bg-transparent text-[13px] font-bold text-text placeholder-light-text placeholder:font-bold outline-none"
                style={{ minHeight: 20, maxHeight: 120 }}
              />
            </div>
            <button
              onClick={handleSubmit}
              disabled={!text.trim() || submitting || !isAuthenticated}
              className="mb-1 flex-shrink-0 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-black disabled:opacity-40 transition-opacity"
            >
              <IoSend size={14} />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
