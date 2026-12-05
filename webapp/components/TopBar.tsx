"use client";

import { useState, useRef, useEffect, Suspense } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import {
  IoNotificationsOutline,
  IoSearchOutline,
  IoCloseOutline,
  IoPersonOutline,
  IoDocumentTextOutline,
  IoBagOutline,
  IoConstructOutline,
  IoChevronForwardOutline,
  IoAddCircleOutline,
  IoMenuOutline,
} from "react-icons/io5";
import { useAuth } from "@/lib/AuthContext";
import { useUi } from "@/lib/UiContext";
import { useJobSocket } from "@/lib/jobSocket";
import { apiGet } from "@/lib/api";
import { feedStateStore } from "@/lib/feedStateStore";
import type { StatusPost } from "@/lib/types";
import { IoChatbubbleEllipsesOutline, IoClose } from "react-icons/io5";
import { useChatStore } from "@/lib/chatStore";
import Image from "next/image";

interface UserResult {
  id: string;
  name: string;
  profile_photo_url: string | null;
  occupation: string | null;
  bio: string | null;
  global_activity_score: number;
  rank_visible: boolean;
}

const TYPE_LABELS: Record<string, string> = {
  posts: "Posts",
  users: "Profiles",
  products: "Products",
  services: "Services",
};

const RECENT_KEY = "tw_recent_searches";
const MAX_RECENT = 8;

function loadRecent(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"); } catch { return []; }
}
function saveRecent(term: string) {
  try {
    const prev = loadRecent().filter((s) => s !== term);
    localStorage.setItem(RECENT_KEY, JSON.stringify([term, ...prev].slice(0, MAX_RECENT)));
  } catch {}
}
function removeRecent(term: string) {
  try {
    const updated = loadRecent().filter((s) => s !== term);
    localStorage.setItem(RECENT_KEY, JSON.stringify(updated));
  } catch {}
}

export default function TopBar() {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const isChannelPage = /^\/channels\/[^/]+/.test(pathname) || /^\/c\/[^/]+/.test(pathname);
  const { notify, openDrawer } = useUi();
  const { unreadNotifCount } = useJobSocket();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeQuery, setActiveQuery] = useState("");
  const [activeType, setActiveType] = useState<string | null>(null);
  const [posts, setPosts] = useState<StatusPost[]>([]);
  const [users, setUsers] = useState<UserResult[]>([]);
  const [filterTag, setFilterTag] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mobileOverlayRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // activeQuery / activeType are set by the SearchSync child (see bottom of this file)
  // which uses useSearchParams() — the only hook that re-fires on query-string changes.

  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      const inDesktop = wrapperRef.current?.contains(e.target as Node);
      const inMobile = mobileOverlayRef.current?.contains(e.target as Node);
      if (!inDesktop && !inMobile) {
        setOpen(false);
        setMobileSearchOpen(false);
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim()) { setPosts([]); setUsers([]); return; }
    debounceRef.current = setTimeout(async () => {
      const [postsRes, usersRes] = await Promise.allSettled([
        apiGet<StatusPost[]>(`/status/search?q=${encodeURIComponent(query)}&limit=3`),
        apiGet<UserResult[]>(`/users/find?q=${encodeURIComponent(query)}&limit=3`),
      ]);
      setPosts(postsRes.status === "fulfilled" && Array.isArray(postsRes.value) ? postsRes.value : []);
      setUsers(usersRes.status === "fulfilled" && Array.isArray(usersRes.value) ? usersRes.value : []);
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query]);

  function openSearch() {
    const params = new URLSearchParams(window.location.search);
    const existingQ = params.get("q") ?? "";
    const existingType = params.get("type") ?? "";
    if (existingQ) setQuery(existingQ);
    if (existingType && TYPE_LABELS[existingType]) {
      setFilterTag(TYPE_LABELS[existingType]);
      setFilterType(existingType);
    }
    setRecentSearches(loadRecent());
    setOpen(true);
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function go(term: string, type?: string) {
    if (!term.trim()) return;
    const resolvedType = type ?? filterType ?? undefined;
    const url = resolvedType
      ? `/search?q=${encodeURIComponent(term.trim())}&type=${resolvedType}`
      : `/search?q=${encodeURIComponent(term.trim())}`;
    saveRecent(term.trim());
    router.push(url);
    setOpen(false);
    setMobileSearchOpen(false);
    setQuery("");
    setPosts([]);
    setUsers([]);
    setFilterTag(null);
    setFilterType(null);
  }

  function selectFilter(tag: string, type: string) {
    setFilterTag(tag);
    setFilterType(type);
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function clearFilter() {
    setFilterTag(null);
    setFilterType(null);
    setTimeout(() => inputRef.current?.focus(), 0);
  }

  function clear() {
    setQuery("");
    setPosts([]);
    setUsers([]);
    setFilterTag(null);
    setFilterType(null);
    setOpen(false);
    setMobileSearchOpen(false);
  }

  function openMobileSearch() {
    setMobileSearchOpen(true);
    setRecentSearches(loadRecent());
    setOpen(true);
    setTimeout(() => mobileInputRef.current?.focus(), 0);
  }

  function deleteRecent(term: string) {
    removeRecent(term);
    setRecentSearches((prev) => prev.filter((s) => s !== term));
  }

  // Shared search results content (used in both mobile overlay and desktop dropdown)
  const searchResultsContent = (
    <div className="flex flex-col">
      {/* Input row */}
      <div className="flex items-center gap-2 border-b border-border/50 px-4 py-[11px]">
        <IoSearchOutline size={17} className="flex-shrink-0 text-light-text" />
        {filterTag && (
          <span className="flex flex-shrink-0 items-center gap-0.5 text-sm text-light-text">
            [{filterTag}]
            <button type="button" onMouseDown={(e) => { e.preventDefault(); clearFilter(); }} className="ml-0.5 text-light-text hover:text-text">
              <IoCloseOutline size={12} />
            </button>
          </span>
        )}
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") go(query); if (e.key === "Escape") clear(); }}
          placeholder={filterTag ? `Search in ${filterTag}…` : "Search Twedot"}
          className={`flex-1 bg-transparent text-sm font-bold text-text outline-none placeholder:text-light-text placeholder:font-bold ${!filterTag ? "text-center placeholder:text-center" : ""}`}
        />
        <button type="button" onMouseDown={(e) => { e.preventDefault(); clear(); }} className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-border/60 text-light-text hover:bg-border">
          <IoCloseOutline size={14} />
        </button>
      </div>

      {/* Results */}
      <div className="max-h-[72vh] overflow-y-auto sm:max-h-[65vh]">
        {!query.trim() && recentSearches.length > 0 && (
          <div className="py-1.5">
            <div className="px-4 pb-1 pt-0.5 text-[10px] font-bold uppercase tracking-widest text-light-text">Recent</div>
            {recentSearches.map((s) => (
              <div key={s} className="flex items-center hover:bg-feed-bg">
                <button onMouseDown={(e) => { e.preventDefault(); go(s); }} className="flex flex-1 items-center gap-3 px-4 py-2 text-left">
                  <IoSearchOutline size={13} className="flex-shrink-0 text-light-text" />
                  <span className="text-sm font-bold text-text">{s}</span>
                </button>
                <button onMouseDown={(e) => { e.preventDefault(); deleteRecent(s); }} className="pr-4 text-light-text hover:text-text">
                  <IoCloseOutline size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
        {query.trim() && (
          <div className="py-1.5">
            {[query, `${query} trending`, `${query} nearby`].map((s) => (
              <button key={s} onMouseDown={(e) => { e.preventDefault(); go(s); }} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-feed-bg">
                <IoSearchOutline size={13} className="flex-shrink-0 text-light-text" />
                <span className="text-sm font-bold text-text">{s.startsWith(query) ? <><strong>{query}</strong>{s.slice(query.length)}</> : s}</span>
              </button>
            ))}
          </div>
        )}
        {!query.trim() && recentSearches.length === 0 && (
          <div className="py-1.5">
            {["trending posts", "people nearby", "local products", "top services"].map((s) => (
              <button key={s} onMouseDown={(e) => { e.preventDefault(); go(s); }} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-feed-bg">
                <IoSearchOutline size={13} className="flex-shrink-0 text-light-text" />
                <span className="text-sm font-bold text-text">{s}</span>
              </button>
            ))}
          </div>
        )}
        {users.length > 0 && (
          <>
            <SectionHeader label="Profiles" />
            {users.map((u) => (
              <button key={u.id} onMouseDown={(e) => { e.preventDefault(); router.push(`/profile?id=${u.id}`); setOpen(false); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-feed-bg">
                {u.profile_photo_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={u.profile_photo_url} alt="" className="h-8 w-8 flex-shrink-0 rounded-full object-cover" />
                  : <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-feed-bg"><IoPersonOutline size={15} className="text-light-text" /></div>
                }
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-bold text-text">{u.name}</p>
                  {u.occupation && <p className="truncate text-[11px] text-light-text">{u.occupation}</p>}
                </div>
              </button>
            ))}
            <SeeMore label="profiles" onPress={() => go(query, "users")} />
          </>
        )}
        {posts.length > 0 && (
          <>
            <SectionHeader label="Posts" />
            {posts.map((post) => (
              <button key={post.id} onMouseDown={(e) => { e.preventDefault(); go(query); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-feed-bg">
                {post.thumbnailUrl
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={post.thumbnailUrl} alt="" className="h-9 w-9 flex-shrink-0 rounded-lg object-cover" />
                  : <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-feed-bg"><IoDocumentTextOutline size={14} className="text-light-text" /></div>
                }
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-bold text-text">{post.caption || (post.type === "video" ? "Video post" : "Photo post")}</p>
                  <p className="text-[11px] text-light-text">by {post.userName}</p>
                </div>
              </button>
            ))}
            <SeeMore label="posts" onPress={() => go(query, "posts")} />
          </>
        )}
        <SectionHeader label="Search by category" />
        <button onMouseDown={(e) => { e.preventDefault(); selectFilter("Profiles", "users"); }} className={`flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-feed-bg ${filterType === "users" ? "bg-primary/5" : ""}`}>
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-feed-bg"><IoPersonOutline size={14} className="text-text" /></div>
          <p className="text-[13px] font-bold text-light-text">{query ? `Search "${query}" in Profiles` : "Browse user profiles"}</p>
        </button>
        <button onMouseDown={(e) => { e.preventDefault(); selectFilter("Products", "products"); }} className={`flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-feed-bg ${filterType === "products" ? "bg-primary/5" : ""}`}>
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-feed-bg"><IoBagOutline size={14} className="text-text" /></div>
          <p className="text-[13px] font-bold text-light-text">{query ? `Search "${query}" in Products` : "Browse products on Twedot"}</p>
        </button>
        <button onMouseDown={(e) => { e.preventDefault(); selectFilter("Services", "services"); }} className={`flex w-full items-center gap-3 px-4 pb-3 pt-2.5 text-left hover:bg-feed-bg ${filterType === "services" ? "bg-primary/5" : ""}`}>
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-feed-bg"><IoConstructOutline size={14} className="text-text" /></div>
          <p className="text-[13px] font-bold text-light-text">{query ? `Search "${query}" in Services` : "Find services near you"}</p>
        </button>
      </div>
    </div>
  );

  return (
    <>
    <Suspense fallback={null}>
      <SearchSync onSync={(q, type) => { setActiveQuery(q); setActiveType(type ? (TYPE_LABELS[type] ?? null) : null); }} />
    </Suspense>

    {/* Mobile search results overlay — below header */}
    {open && mobileSearchOpen && (
      <div ref={mobileOverlayRef} className="fixed inset-x-0 top-12 bottom-0 z-50 overflow-y-auto bg-background sm:hidden">
        <div className="flex flex-col">
          {/* Results */}
          <div className="max-h-full overflow-y-auto">
            {!query.trim() && recentSearches.length > 0 && (
              <div className="py-1.5">
                <div className="px-4 pb-1 pt-0.5 text-[10px] font-bold uppercase tracking-widest text-light-text">Recent</div>
                {recentSearches.map((s) => (
                  <div key={s} className="flex items-center hover:bg-feed-bg">
                    <button onMouseDown={(e) => { e.preventDefault(); go(s); }} className="flex flex-1 items-center gap-3 px-4 py-2 text-left">
                      <IoSearchOutline size={13} className="flex-shrink-0 text-light-text" />
                      <span className="text-sm font-bold text-text">{s}</span>
                    </button>
                    <button onMouseDown={(e) => { e.preventDefault(); deleteRecent(s); }} className="pr-4 text-light-text hover:text-text">
                      <IoCloseOutline size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {query.trim() && (
              <div className="py-1.5">
                {[query, `${query} trending`, `${query} nearby`].map((s) => (
                  <button key={s} onMouseDown={(e) => { e.preventDefault(); go(s); }} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-feed-bg">
                    <IoSearchOutline size={13} className="flex-shrink-0 text-light-text" />
                    <span className="text-sm font-bold text-text">{s.startsWith(query) ? <><strong>{query}</strong>{s.slice(query.length)}</> : s}</span>
                  </button>
                ))}
              </div>
            )}
            {!query.trim() && recentSearches.length === 0 && (
              <div className="py-1.5">
                {["trending posts", "people nearby", "local products", "top services"].map((s) => (
                  <button key={s} onMouseDown={(e) => { e.preventDefault(); go(s); }} className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-feed-bg">
                    <IoSearchOutline size={13} className="flex-shrink-0 text-light-text" />
                    <span className="text-sm font-bold text-text">{s}</span>
                  </button>
                ))}
              </div>
            )}
            {users.length > 0 && (
              <>
                <SectionHeader label="Profiles" />
                {users.map((u) => (
                  <button key={u.id} onMouseDown={(e) => { e.preventDefault(); router.push(`/profile?id=${u.id}`); clear(); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-feed-bg">
                    {u.profile_photo_url
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={u.profile_photo_url} alt="" className="h-8 w-8 flex-shrink-0 rounded-full object-cover" />
                      : <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-feed-bg"><IoPersonOutline size={15} className="text-light-text" /></div>
                    }
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-bold text-text">{u.name}</p>
                      {u.occupation && <p className="truncate text-[11px] text-light-text">{u.occupation}</p>}
                    </div>
                  </button>
                ))}
                <SeeMore label="profiles" onPress={() => go(query, "users")} />
              </>
            )}
            {posts.length > 0 && (
              <>
                <SectionHeader label="Posts" />
                {posts.map((post) => (
                  <button key={post.id} onMouseDown={(e) => { e.preventDefault(); go(query); }} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-feed-bg">
                    {post.thumbnailUrl
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={post.thumbnailUrl} alt="" className="h-9 w-9 flex-shrink-0 rounded-lg object-cover" />
                      : <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-feed-bg"><IoDocumentTextOutline size={14} className="text-light-text" /></div>
                    }
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12px] font-bold text-text">{post.caption || (post.type === "video" ? "Video post" : "Photo post")}</p>
                      <p className="text-[11px] text-light-text">by {post.userName}</p>
                    </div>
                  </button>
                ))}
                <SeeMore label="posts" onPress={() => go(query, "posts")} />
              </>
            )}
          </div>
        </div>
      </div>
    )}

    <header className="sticky top-0 z-20 border-b border-border bg-background">
      {/* Nav row: logo left · search center (desktop only) · actions right */}
      <div className="flex h-12 items-center gap-2 px-4 sm:h-14 sm:px-6">

        {/* Mobile: when search is open, replace entire header with search input + X */}
        {mobileSearchOpen ? (
          <div className="flex flex-1 items-center gap-2 sm:hidden">
            <div className="flex flex-1 items-center gap-2 rounded-full bg-feed-bg px-3 py-2">
              <IoSearchOutline size={17} className="flex-shrink-0 text-light-text" />
              {filterTag && (
                <span className="flex flex-shrink-0 items-center gap-0.5 text-sm text-light-text">
                  [{filterTag}]
                  <button type="button" onMouseDown={(e) => { e.preventDefault(); clearFilter(); }} className="ml-0.5 text-light-text hover:text-text">
                    <IoCloseOutline size={12} />
                  </button>
                </span>
              )}
              <input
                ref={mobileInputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") go(query); if (e.key === "Escape") clear(); }}
                placeholder={filterTag ? `Search in ${filterTag}…` : "Search Twedot"}
                className="flex-1 bg-transparent text-sm font-bold text-text outline-none placeholder:text-light-text placeholder:font-bold"
              />
              {query && (
                <button type="button" onMouseDown={(e) => { e.preventDefault(); setQuery(""); setPosts([]); setUsers([]); }} className="flex-shrink-0 text-light-text hover:text-text">
                  <IoCloseOutline size={16} />
                </button>
              )}
            </div>
            <button
              onClick={clear}
              className="flex-shrink-0 text-sm font-bold text-text"
            >
              Cancel
            </button>
          </div>
        ) : (
          <>
            {/* Hamburger — mobile only */}
            <button
              onClick={openDrawer}
              className="sm:hidden flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-text hover:bg-feed-bg"
            >
              <IoMenuOutline size={22} />
            </button>

            {/* Logo */}
            <button
              onClick={() => { if (pathname === "/stories") feedStateStore.reset(); router.push("/stories"); }}
              className="flex-shrink-0 text-xl font-extrabold tracking-tight text-[#6B4EFF]"
            >
              Twedot
            </button>
          </>
        )}

        {/* Desktop search — absolute centered, hidden on mobile */}
        <div ref={wrapperRef} className="hidden sm:block absolute left-1/2 w-full max-w-xl -translate-x-1/2 px-4">
          <button
            onClick={openSearch}
            className={`flex w-full items-center gap-2 rounded-full bg-feed-bg px-4 py-2.5 transition-colors hover:bg-border/30 ${open ? "invisible" : ""}`}
          >
            <Image src="/auth/mini-logo.svg" alt="" width={18} height={16} className="flex-shrink-0" />
            {activeType && <span className="flex-shrink-0 text-sm font-bold text-light-text">[{activeType}]</span>}
            {activeQuery
              ? <span className="flex-1 text-center text-sm font-bold text-text">{activeQuery}</span>
              : <span className="flex-1 text-center text-sm font-bold text-light-text">Search Twedot</span>}
          </button>
          {open && (
            <div className="absolute left-0 right-0 top-0 z-50 overflow-hidden rounded-2xl border border-border/50 bg-background shadow-[0_8px_32px_rgba(0,0,0,0.13)]">
              {searchResultsContent}
            </div>
          )}
        </div>

        {/* Right actions — hidden on mobile when search is open */}
        <div className={`ml-auto flex flex-shrink-0 items-center gap-1 ${mobileSearchOpen ? "hidden sm:flex" : ""}`}>
          {/* Mobile: search icon */}
          <button onClick={openMobileSearch} className="sm:hidden flex h-9 w-9 items-center justify-center rounded-full text-light-text hover:bg-feed-bg">
            <IoSearchOutline size={20} />
          </button>
          <button onClick={() => router.push("/create-post")} className="hidden sm:flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-bold text-text hover:bg-feed-bg">
            <IoAddCircleOutline size={18} />
            New Story
          </button>
          {/* Mobile: icon-only create button */}
          <button onClick={() => router.push("/create-post")} className="sm:hidden flex h-9 w-9 items-center justify-center rounded-full text-light-text hover:bg-feed-bg">
            <IoAddCircleOutline size={22} />
          </button>
          {user ? (
            <>
              <ChatDropdown />
              <button onClick={() => router.push("/inbox")} className="relative flex h-9 w-9 items-center justify-center rounded-full text-light-text hover:bg-feed-bg">
                <IoNotificationsOutline size={20} />
                {unreadNotifCount > 0 && (
                  <span className="absolute right-0.5 top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#FF3B30] px-[3px] text-[9px] font-bold leading-none text-white">
                    {unreadNotifCount > 99 ? "99+" : unreadNotifCount}
                  </span>
                )}
              </button>
              {user.profile_photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.profile_photo_url} alt={user.name ?? ""} className="hidden sm:block h-8 w-8 cursor-pointer rounded-full object-cover" onClick={() => router.push("/profile")} />
              ) : (
                <div className="hidden sm:flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-feed-bg" onClick={() => router.push("/profile")}>
                  <IoPersonOutline size={17} className="text-light-text" />
                </div>
              )}
            </>
          ) : (
            <button
              onClick={() => router.push("/login")}
              className="rounded-full bg-primary px-4 py-1.5 text-[13px] font-bold text-black hover:bg-primary/90 transition-colors"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
    </>
  );
}

function SearchSync({ onSync }: { onSync: (q: string, type: string | null) => void }) {
  const params = useSearchParams();
  useEffect(() => {
    onSync(params.get("q") ?? "", params.get("type"));
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function SectionHeader({ label }: { label: string }) {
  return (
    <div className="border-t border-border/50 px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-light-text">
      {label}
    </div>
  );
}

function SeeMore({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <button
      onMouseDown={(e) => { e.preventDefault(); onPress(); }}
      className="flex w-full items-center gap-1.5 px-4 py-2 text-left text-xs font-bold text-[#6B4EFF] hover:underline"
    >
      See more {label}
      <IoChevronForwardOutline size={12} />
    </button>
  );
}

const AVATAR_BORDER_COLORS = [
  "#6B4EFF", "#E04E6A", "#2EA87E", "#E08C3A", "#3A8FE0",
  "#9B59B6", "#E06B4E", "#1ABC9C", "#F39C12", "#8E44AD",
];
function avatarBorder(userId: string) {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = ((hash << 5) - hash + userId.charCodeAt(i)) | 0;
  return AVATAR_BORDER_COLORS[Math.abs(hash) % AVATAR_BORDER_COLORS.length];
}

function ChatDropdown() {
  const chatRouter = useRouter();
  const threads = useChatStore((s) => s.threads);
  const openChat = useChatStore((s) => s.openChat);
  const removeThread = useChatStore((s) => s.removeThread);
  const [labelsVisible, setLabelsVisible] = useState(() => {
    if (typeof window === "undefined") return true;
    try { return localStorage.getItem("twedot_chat_labels") !== "0"; } catch { return true; }
  });

  const totalUnread = Array.from(threads.values()).reduce((sum, t) => sum + t.unreadCount, 0);
  const chatList = Array.from(threads.values())
    .filter((t) => t.contact.name !== "Unknown")
    .sort((a, b) => {
      const aTime = a.lastMessage?.timestamp ?? 0;
      const bTime = b.lastMessage?.timestamp ?? 0;
      return (typeof bTime === "number" ? bTime : new Date(bTime).getTime()) - (typeof aTime === "number" ? aTime : new Date(aTime).getTime());
    });

  return (
    <>
      <button
        onClick={() => {
          const isMobile = window.innerWidth < 640;
          if (isMobile) { chatRouter.push("/messages"); }
        }}
        className="relative flex sm:hidden h-9 w-9 items-center justify-center rounded-full text-light-text hover:bg-feed-bg"
      >
        <IoChatbubbleEllipsesOutline size={20} />
        {totalUnread > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#FF3B30] px-[3px] text-[9px] font-bold leading-none text-white">
            {totalUnread > 99 ? "99+" : totalUnread}
          </span>
        )}
      </button>

      {/* Vertical avatar sidebar — fixed to the right edge, always visible when there are chats */}
      {chatList.length > 0 && (
        <div className="fixed right-3 top-16 z-[9998] hidden sm:flex flex-col items-end gap-2.5 py-2">
          {/* Toggle button to show/hide name+message labels */}
          <button
            onClick={() => setLabelsVisible(v => { const next = !v; try { localStorage.setItem("twedot_chat_labels", next ? "1" : "0"); } catch {} return next; })}
            title={labelsVisible ? "Hide labels" : "Show labels"}
            className="w-9 h-5 rounded-full flex items-center justify-center bg-[#333]/80 text-white/50 hover:text-white/80 hover:bg-[#444]/80 transition-colors self-end mb-0.5"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
              {labelsVisible ? (
                // eye-off
                <>
                  <path d="M1 1l10 10M5 2.5A5.5 5.5 0 0111 6c-.4.8-1 1.6-1.8 2.2M3.5 3.5C2.2 4.3 1.3 5.1 1 6a5.5 5.5 0 007.5 3" />
                  <circle cx="6" cy="6" r="1.5" />
                </>
              ) : (
                // eye
                <>
                  <path d="M1 6s1.8-4 5-4 5 4 5 4-1.8 4-5 4-5-4-5-4z" />
                  <circle cx="6" cy="6" r="1.5" />
                </>
              )}
            </svg>
          </button>
          {chatList.map((thread) => {
            const { contact, unreadCount, isOnline, lastMessage } = thread;
            const borderColor = avatarBorder(contact.userId);
            const preview = lastMessage
              ? (lastMessage.messageType === "image" || lastMessage.messageType === "album") ? "📷 Photo" : lastMessage.messageType === "video" ? "🎥 Video" : lastMessage.messageType === "voice" ? "🎤 Voice" : lastMessage.messageType === "file" || lastMessage.messageType === "document" ? "📎 File" : (lastMessage.content.length > 25 ? lastMessage.content.slice(0, 25) + "…" : lastMessage.content)
              : null;
            return (
              <div key={contact.userId} className="group/chat relative flex items-center gap-2">
                <button
                  onClick={(e) => { e.stopPropagation(); removeThread(contact.userId); }}
                  className="absolute -top-1 -right-1 z-10 hidden group-hover/chat:flex h-4 w-4 items-center justify-center rounded-full bg-[#333] text-white/70 hover:bg-[#555] hover:text-white"
                >
                  <IoClose size={10} />
                </button>
                <button
                  onClick={() => { openChat(contact); }}
                  className="flex items-center gap-2"
                >
                {/* Name + last message label — hidden when labelsVisible is false */}
                {labelsVisible && (
                  <div className="relative rounded-lg bg-[#222] px-2 py-1 shadow-lg border border-[#333] max-w-[160px]">
                    <div className="flex items-center gap-1">
                      <p className="text-[10px] font-semibold text-white whitespace-nowrap truncate">{contact.name}</p>
                      {unreadCount > 0 && (
                        <span className="flex-shrink-0 inline-flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-[#FF3B30] px-[2px] text-[8px] font-bold text-white">
                          {unreadCount > 99 ? "99+" : unreadCount}
                        </span>
                      )}
                    </div>
                    {preview && (
                      <p className="text-[9px] text-white/50 truncate leading-tight">{preview}</p>
                    )}
                    <div className="absolute top-1/2 -translate-y-1/2 -right-1 w-2 h-2 rotate-45 bg-[#222] border-r border-t border-[#333]" />
                  </div>
                )}
                {/* Avatar — always visible; show unread badge here when labels are hidden */}
                <div className="relative flex-shrink-0">
                  {contact.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={contact.photo} alt="" className="w-9 h-9 rounded-full object-cover" style={{ border: `2.5px solid ${borderColor}` }} />
                  ) : (
                    <div className="w-9 h-9 rounded-full flex items-center justify-center text-white text-[11px] font-bold" style={{ background: borderColor, border: `2.5px solid ${borderColor}` }}>
                      {contact.name?.[0]?.toUpperCase() ?? "?"}
                    </div>
                  )}
                  {isOnline && (
                    <div className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-green-500 border-2 border-background" />
                  )}
                  {!labelsVisible && unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-[#FF3B30] px-[2px] text-[8px] font-bold text-white">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </div>
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
