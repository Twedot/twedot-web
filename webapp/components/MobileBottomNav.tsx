"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  IoPlay, IoPlayOutline,
  IoChatbubble, IoChatbubbleOutline,
  IoNotifications, IoNotificationsOutline,
  IoPerson, IoPersonOutline,
  IoRadioOutline, IoRadio,
  IoAdd,
} from "react-icons/io5";
import { useHasUnseenStories } from "@/lib/unseenStories";
import { useJobSocket } from "@/lib/jobSocket";
import { feedStateStore } from "@/lib/feedStateStore";
import { useAuth } from "@/lib/AuthContext";
import { useChatStore } from "@/lib/chatStore";

const NAV_ITEMS = [
  { href: "/stories",     label: "Stories",  icon: IoPlayOutline,          activeIcon: IoPlay,          external: false, liveDot: false },
  { href: "/messages",    label: "Inbox",    icon: IoChatbubbleOutline,    activeIcon: IoChatbubble,    external: false, liveDot: false },
  { href: "/create-post", label: "",         icon: IoAdd,                  activeIcon: IoAdd,           external: false, liveDot: false, isCreate: true as const },
  { href: "/job-request", label: "Jobs",     icon: IoNotificationsOutline, activeIcon: IoNotifications, external: false, liveDot: false },
  { href: "/profile",     label: "Profile",  icon: IoPersonOutline,        activeIcon: IoPerson,        external: false, liveDot: false },
];

export default function MobileBottomNav() {
  const pathname = usePathname();
  const hasUnseenStories = useHasUnseenStories();
  const { badgeCount: jobBadge } = useJobSocket();
  const { user } = useAuth();
  const profilePhoto = user?.profile_photo_url;
  const chatThreads = useChatStore((s) => s.threads);
  const chatUnread = Array.from(chatThreads.values()).reduce((sum, t) => sum + t.unreadCount, 0);
  const [navHidden, setNavHidden] = useState(false);
  const lastScrollY = useRef(0);

  useEffect(() => {
    const mainEl = document.querySelector("main") as HTMLElement | null;

    function handle(y: number) {
      const delta = y - lastScrollY.current;
      lastScrollY.current = y;
      if (delta > 0 && y > 30) setNavHidden(true);
      else if (delta < 0) setNavHidden(false);
    }

    // Some pages scroll on <main>, others on window — listen to both
    function onMain() { handle(mainEl?.scrollTop ?? 0); }
    function onWindow() { handle(window.scrollY); }

    mainEl?.addEventListener("scroll", onMain, { passive: true });
    window.addEventListener("scroll", onWindow, { passive: true });

    return () => {
      mainEl?.removeEventListener("scroll", onMain);
      window.removeEventListener("scroll", onWindow);
    };
  }, []);

  // Reset on route change
  useEffect(() => {
    setNavHidden(false);
    lastScrollY.current = 0;
  }, [pathname]);

  return (
    <nav className={`fixed bottom-0 left-0 right-0 z-30 flex h-14 items-center justify-around border-t border-border bg-background md:hidden transition-transform duration-300 ${navHidden ? "translate-y-full" : "translate-y-0"}`}>
      {NAV_ITEMS.map((item) => {
        const isCreate = "isCreate" in item && item.isCreate;
        const active = !item.external && !isCreate && (
          item.href === "/profile"
            ? pathname === "/profile" || pathname.startsWith("/profile/")
            : item.href === "/messages"
            ? pathname === "/messages" || pathname.startsWith("/messages/") || pathname === "/channels" || pathname.startsWith("/channels/")
            : pathname === item.href || pathname.startsWith(item.href + "/")
        );
        const Icon = active ? item.activeIcon : item.icon;
        const isProfile = item.href === "/profile";

        if (isCreate) {
          return (
            <Link key={item.href} href={item.href} className="relative flex flex-1 flex-col items-center justify-center py-1">
              <div className="flex h-8 w-10 items-center justify-center rounded-lg bg-[#6B4EFF]">
                <IoAdd size={22} className="text-black" />
              </div>
            </Link>
          );
        }

        const cls = `relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium ${item.liveDot ? "text-[#FF3B30]" : active ? "text-[#6B4EFF]" : "text-light-text"}`;
        const inner = (
          <>
            <div className="relative">
              {isProfile && profilePhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={profilePhoto} alt="" className={`w-[22px] h-[22px] rounded-full object-cover ${active ? "ring-2 ring-[#6B4EFF]" : ""}`} />
              ) : (
                <Icon size={22} />
              )}
              {item.liveDot && (
                <span className="absolute -right-0.5 -top-0.5 flex h-[8px] w-[8px]">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#FF3B30] opacity-75" />
                  <span className="relative inline-flex h-[8px] w-[8px] rounded-full bg-[#FF3B30]" />
                </span>
              )}
              {item.href === "/stories" && hasUnseenStories && !active && (
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[#FF3B30]" />
              )}
              {item.href === "/messages" && chatUnread > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-[#FF3B30] px-[2px] text-[8px] font-bold leading-none text-white">
                  {chatUnread > 99 ? "99+" : chatUnread}
                </span>
              )}
              {item.href === "/job-request" && jobBadge > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-[#FF3B30] px-[2px] text-[8px] font-bold leading-none text-white">
                  {jobBadge > 99 ? "99+" : jobBadge}
                </span>
              )}
            </div>
            <span>{item.label}</span>
          </>
        );
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cls}
            onClick={() => { if (item.href === "/stories" && pathname === "/stories") feedStateStore.reset(); }}
          >
            {inner}
          </Link>
        );
      })}
    </nav>
  );
}
