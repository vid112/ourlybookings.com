"use client";

import { Globe2, Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdvancedSearchModal } from "@/components/advanced-search-modal";
import { Logo } from "@/components/logo";
import { NotificationCenter } from "@/components/notification-center";
import { ThemeToggle } from "@/components/theme-toggle";

const navigation = [
  ["Profiles", "/profiles"],
  ["Locations", "/india"],
  ["Blog", "/blog"],
] as const;

export function Header() {
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [advertiserName, setAdvertiserName] = useState<string | null>(null);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  useEffect(() => {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
    let active = true;
    let requestId = 0;
    const updateSession = async () => {
      const currentRequest = ++requestId;
      try {
        let response = await fetch(`${apiUrl}/auth/me`, { credentials: "include", cache: "no-store" });
        if (response.status === 401) {
          const refreshed = await fetch(`${apiUrl}/auth/refresh`, { method: "POST", credentials: "include" });
          if (refreshed.ok) response = await fetch(`${apiUrl}/auth/me`, { credentials: "include", cache: "no-store" });
        }
        const payload = response.ok ? await response.json() as { user?: { displayName?: string; email?: string } } : null;
        if (active && currentRequest === requestId) {
          setAdvertiserName(payload?.user?.displayName?.trim() || payload?.user?.email?.split("@")[0] || null);
        }
      } catch {
        if (active && currentRequest === requestId) setAdvertiserName(null);
      }
    };
    const onVisibilityChange = () => { if (!document.hidden) void updateSession(); };
    void updateSession();
    window.addEventListener("ourly-advertiser-auth-change", updateSession);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.removeEventListener("ourly-advertiser-auth-change", updateSession);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);
  const advertiserFirstName = advertiserName?.split(/\s+/)[0];
  const advertiserInitial = advertiserFirstName?.charAt(0).toLocaleUpperCase();
  return (
    <header className="site-header sticky top-0 z-50 border-b border-white/10 bg-ink backdrop-blur-xl">
      <div className="site-container flex h-18 items-center justify-between gap-2 xl:gap-6">
        <div className="shrink-0 max-sm:[&_img]:w-32"><Logo /></div>
        <nav
          className="hidden items-center gap-3 xl:gap-7 text-sm font-semibold text-muted lg:flex"
          aria-label="Primary navigation"
        >
          {navigation.map(([label, href]) => (
            <Link key={href} className="link-underline py-2 hover:text-paper" href={href}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex shrink-0 items-center gap-2 lg:gap-3">
          <ThemeToggle />
          <div className="hidden items-center gap-3 lg:flex">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="header-control header-search text-muted hover:text-paper"
              aria-label="Open advanced search"
            >
              <Search size={19} />
            </button>
            <button type="button" onClick={() => setSearchOpen(true)} className="header-control header-location text-sm text-muted">
              <Globe2 size={15} /> India
            </button>
            <Link
              href="/post-ad"
              className="header-control header-post brand-gradient text-sm font-bold text-white"
            >
              Post Ad
            </Link>
          </div>
          {advertiserName && <NotificationCenter scope="advertiser" />}
          {advertiserName && (
              <Link href="/account" className="header-control header-advertiser-account rounded-2xl px-2 text-sm font-semibold text-paper hover:border-[var(--theme-red)]" aria-label={`${advertiserFirstName} dashboard`} title="Go to dashboard">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--theme-red)] font-bold text-white" aria-hidden="true">{advertiserInitial}</span>
                <span className="max-w-24 truncate">{advertiserFirstName}</span>
              </Link>
          )}
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            aria-label={open ? "Close navigation" : "Open navigation"}
            className="grid size-11 place-items-center rounded-xl border border-white/15 text-paper lg:hidden"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      {open ? (
        <nav
          id="mobile-navigation"
          className="border-t border-white/10 bg-surface px-4 py-5 lg:hidden"
          aria-label="Mobile navigation"
        >
          <div className="site-container grid gap-2">
            {navigation.map(([label, href]) => (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-4 py-3 font-semibold text-muted hover:bg-white/5 hover:text-paper"
              >
                {label}
              </Link>
            ))}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setSearchOpen(true);
              }}
              className="rounded-xl px-4 py-3 text-left font-semibold text-muted hover:bg-white/5 hover:text-paper"
            >
              Search profiles
            </button>
            <Link
              href="/post-ad"
              onClick={() => setOpen(false)}
              className="brand-gradient mt-2 rounded-xl px-4 py-3 text-center font-bold"
            >
              Post Ad
            </Link>
            {advertiserName && (
              <Link href="/account" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl px-4 py-3 font-semibold text-paper hover:bg-white/5">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--theme-red)] text-white" aria-hidden="true">{advertiserInitial}</span>
                <span className="truncate">{advertiserFirstName} · Dashboard</span>
              </Link>
            )}
          </div>
        </nav>
      ) : null}
      <AdvancedSearchModal open={searchOpen} onClose={closeSearch} />
    </header>
  );
}
