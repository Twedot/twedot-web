"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  IoPlay, IoPlayOutline,
  IoNotifications, IoNotificationsOutline,
  IoPerson, IoPersonOutline,
  IoRadioOutline, IoRadio,
} from "react-icons/io5";
import { useHasUnseenStories } from "@/lib/unseenStories";
import { useJobSocket } from "@/lib/jobSocket";
import { feedStateStore } from "@/lib/feedStateStore";
import { useAuth } from "@/lib/AuthContext";

const NAV_ITEMS = [
  { href: "/stories",     label: "Stories", icon: IoPlayOutline,          activeIcon: IoPlay,          liveDot: false },
  { href: "/live",         label: "Live",    icon: IoRadioOutline,         activeIcon: IoRadio,         liveDot: true  },
  { href: "/job-request", label: "Jobs",    icon: IoNotificationsOutline, activeIcon: IoNotifications, liveDot: false },
  { href: "/profile",     label: "Profile", icon: IoPersonOutline,        activeIcon: IoPerson,        liveDot: false },
];

export default function MobileBottomNav() {
  const pathname = usePathname();
  const hasUnseenStories = useHasUnseenStories();
  const { badgeCount: jobBadge } = useJobSocket();
  const { user } = useAuth();
  const profilePhoto = user?.profile_photo_url;
  const [navHidden, setNavHidden] = useState(false);
  const lastScrollY = useRef(0);
  const [showPlus, setShowPlus] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setShowPlus((p) => !p), 2500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const mainEl = document.querySelector("main") as HTMLElement | null;
    function handle(y: number) {
      const delta = y - lastScrollY.current;
      lastScrollY.current = y;
      if (delta > 0 && y > 30) setNavHidden(true);
      else if (delta < 0) setNavHidden(false);
    }
    function onMain() { handle(mainEl?.scrollTop ?? 0); }
    function onWindow() { handle(window.scrollY); }
    mainEl?.addEventListener("scroll", onMain, { passive: true });
    window.addEventListener("scroll", onWindow, { passive: true });
    return () => {
      mainEl?.removeEventListener("scroll", onMain);
      window.removeEventListener("scroll", onWindow);
    };
  }, []);

  useEffect(() => {
    setNavHidden(false);
    lastScrollY.current = 0;
  }, [pathname]);

  const left = NAV_ITEMS.slice(0, 2);
  const right = NAV_ITEMS.slice(2);

  function renderItem(item: typeof NAV_ITEMS[number]) {
    const active =
      item.href === "/profile"
        ? pathname === "/profile" || pathname.startsWith("/profile/")
        : pathname === item.href || pathname.startsWith(item.href + "/");
    const Icon = active ? item.activeIcon : item.icon;
    const isProfile = item.href === "/profile";
    const cls = `relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-medium ${item.liveDot ? "text-[#FF3B30]" : active ? "text-[#6B4EFF]" : "text-light-text"}`;

    return (
      <Link
        key={item.href}
        href={item.href}
        className={cls}
        onClick={() => { if (item.href === "/stories" && pathname === "/stories") feedStateStore.reset(); }}
      >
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
          {item.href === "/job-request" && jobBadge > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-[#FF3B30] px-[2px] text-[8px] font-bold leading-none text-white">
              {jobBadge > 99 ? "99+" : jobBadge}
            </span>
          )}
        </div>
        <span>{item.label}</span>
      </Link>
    );
  }

  return (
    <nav className={`fixed bottom-0 left-0 right-0 z-30 flex h-14 items-center justify-around border-t border-border bg-background md:hidden transition-transform duration-300 ${navHidden ? "translate-y-full" : "translate-y-0"}`}>
      {left.map(renderItem)}

      {/* Create post — centered on the border line, half above half below */}
      <div className="relative flex flex-1 flex-col items-center justify-end pb-1">
        <div className="absolute -top-[26px] left-1/2 -translate-x-1/2 h-[28px] w-[68px] rounded-t-full bg-background" />
        <Link
          href="/create-post"
          className="absolute -top-[26px] left-1/2 -translate-x-1/2 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#6B4EFF]"
        >
          <span className="relative h-[28px] w-[28px]">
            <span className={`absolute inset-0 flex items-center justify-center text-[22px] font-extrabold text-white transition-all duration-500 ${showPlus ? "opacity-0 rotate-90 scale-75" : "opacity-100 rotate-0 scale-100"}`}>T</span>
            <span className={`absolute inset-0 flex items-center justify-center text-[28px] font-bold text-white leading-none transition-all duration-500 ${showPlus ? "opacity-100 rotate-0 scale-100" : "opacity-0 -rotate-90 scale-75"}`}>+</span>
          </span>
        </Link>
        <span className="text-[10px] font-medium text-light-text mt-[30px]">Post</span>
      </div>

      {right.map(renderItem)}
    </nav>
  );
}
