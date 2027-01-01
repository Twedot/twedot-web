"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useCallback, useState } from "react";
import { IoEyeOutline, IoHeartOutline, IoChatbubbleOutline } from "react-icons/io5";
import LiveStreamPlayer from "./LiveStreamPlayer";

export interface LiveStream {
  roomId: string;
  hostId: string;
  hostName: string;
  hostPhoto: string;
  title: string;
  viewers: number;
  likeCount: number;
  commentCount: number;
  price: number;
  startedAt: number;
  rank?: string;
  occupation?: string;
}

/* ── hook: polls /streams/live every 10s ── */
export function useLiveStreams(): LiveStream[] {
  const [streams, setStreams] = useState<LiveStream[]>([]);

  const fetchStreams = useCallback(async () => {
    try {
      const res = await fetch("/twedot-api/stream-api/streams/live");
      if (!res.ok) return;
      const data: unknown = await res.json();
      if (!Array.isArray(data)) return;
      setStreams(
        (data as Record<string, unknown>[]).map((r) => ({
          roomId: (r.id as string) ?? "",
          hostId: (r.hostId as string) ?? "",
          hostName: (r.hostName as string) || "Live",
          hostPhoto: (r.hostPhoto as string) || "",
          // strip leading '#' — the API sometimes includes it; we always add one in display
          title: ((r.title as string) || "").replace(/^#+/, "").trim(),
          viewers: (r.viewers as number) || 0,
          likeCount: (r.likeCount as number) || 0,
          commentCount: (r.commentCount as number) || 0,
          price: (r.price as number) || 0,
          startedAt: (r.startedAt as number) || 0,
          rank: (r.rank as string) || undefined,
          occupation: (r.occupation as string) || undefined,
        }))
      );
    } catch {}
  }, []);

  useEffect(() => {
    fetchStreams();
    const id = setInterval(fetchStreams, 10_000);
    return () => clearInterval(id);
  }, [fetchStreams]);

  return streams;
}

function fmtPrice(kobo: number) {
  return "₦" + (kobo / 100).toLocaleString("en-NG");
}

function elapsedStr(startedAt: number) {
  const s = Math.floor((Date.now() - startedAt) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}


/* ── The feed card itself ── */
export default function LiveStreamCard({ stream }: { stream: LiveStream }) {
  const router = useRouter();
  const isPaid = stream.price > 0;
  const openFull = useCallback(() => {
    // The old "Full ↗" opened a local modal with just LiveStreamPlayer (video only,
    // no chat) -- this page already has chat/comments, gifts, likes, payment, and the
    // mirror/fullscreen fixes, so just send people there instead of keeping two
    // separate, inconsistent viewers.
    router.push(`/live/watch/${stream.roomId}`);
  }, [router, stream.roomId]);

  return (
    <>
      <article className="border-b border-border bg-background px-4 py-3">
        {/* ── Header: avatar ring · name · LIVE · price ── */}
        <header className="mb-2.5 flex items-center gap-2.5">
          <Link href={`/profile/${stream.hostId}`} className="relative mt-0.5 flex-shrink-0">
            <div
              className="rounded-full p-[2.5px]"
              style={{ background: "#FF0040", animation: "lsc-ring 2s ease-in-out infinite" }}
            >
              {stream.hostPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={stream.hostPhoto}
                  alt=""
                  className="h-9 w-9 rounded-full object-cover"
                  style={{ border: "2px solid var(--color-background, #fff)" }}
                />
              ) : (
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-700 text-sm font-black text-white"
                  style={{ border: "2px solid var(--color-background, #fff)" }}
                >
                  {stream.hostName[0]?.toUpperCase()}
                </div>
              )}
            </div>
          </Link>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Link href={`/profile/${stream.hostId}`} className="text-[13px] font-bold leading-tight text-text hover:underline">
                {stream.hostName}
              </Link>
              <span className="rounded bg-red-500 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-white">
                LIVE
              </span>
              {isPaid && (
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-bold text-amber-600">
                  {fmtPrice(stream.price)} to watch
                </span>
              )}
            </div>
            {(stream.rank || stream.occupation) && (
              <p className="mt-0.5 text-[11px] text-light-text">
                {[stream.rank, stream.occupation].filter(Boolean).join(" · ")}
              </p>
            )}
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-light-text">
              <span className="flex items-center gap-1">
                <span className="animate-pulse text-red-400">●</span>
                <IoEyeOutline size={12} />
                {stream.viewers.toLocaleString()}
              </span>
              {stream.likeCount > 0 && (
                <span className="flex items-center gap-0.5">
                  <IoHeartOutline size={12} className="text-[#FF2D55]" />
                  {stream.likeCount.toLocaleString()}
                </span>
              )}
              {stream.commentCount > 0 && (
                <span className="flex items-center gap-0.5">
                  <IoChatbubbleOutline size={12} />
                  {stream.commentCount.toLocaleString()}
                </span>
              )}
              {stream.startedAt > 0 && <span>{elapsedStr(stream.startedAt)}</span>}
              {stream.title && <span>#{stream.title}</span>}
            </div>
          </div>

          {/* Full-screen button */}
          <button
            onClick={openFull}
            className="flex-shrink-0 rounded-full bg-red-500/10 px-3 py-1.5 text-[11px] font-bold text-red-500 hover:bg-red-500/20"
          >
            Full ↗
          </button>
        </header>

        {/* ── Live video (inline embed) or paid gate ── */}
        {isPaid ? (
          /* Paid: show blurred preview with pay CTA */
          <div className="relative overflow-hidden rounded-xl" style={{ aspectRatio: "16/9" }}>
            {stream.hostPhoto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={stream.hostPhoto} alt="" className="h-full w-full object-cover blur-sm scale-110" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-purple-900 to-indigo-900">
                <span className="text-5xl font-black text-white/20">{stream.hostName[0]?.toUpperCase()}</span>
              </div>
            )}
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60 backdrop-blur-sm">
              <span className="text-3xl">🔒</span>
              <p className="text-[13px] font-bold text-white">Paid Stream</p>
              <p className="text-[11px] text-white/70">{fmtPrice(stream.price)} to watch</p>
              <button
                onClick={openFull}
                className="mt-1 rounded-lg bg-red-500 px-5 py-2 text-[13px] font-bold text-white hover:bg-red-600"
              >
                Pay {fmtPrice(stream.price)} & Watch
              </button>
            </div>
          </div>
        ) : (
          /* Free: inline live video — auto-joins when card enters viewport */
          <LiveStreamPlayer roomId={stream.roomId} hostPhoto={stream.hostPhoto} />
        )}
      </article>

      <style>{`
        @keyframes lsc-ring {
          0%, 100% { box-shadow: 0 0 0 0 rgba(255,0,64,0.6); }
          50%       { box-shadow: 0 0 0 5px rgba(255,0,64,0); }
        }
      `}</style>
    </>
  );
}
