"use client";

import { Bell } from "lucide-react";
import { useEffect, useState } from "react";

type Notice = { id: string; title: string; message: string; href: string; createdAt: string };

const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export function NotificationCenter({ scope }: { scope: "admin" | "advertiser" }) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [latest, setLatest] = useState<Notice>();
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    () => typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (scope !== "advertiser") return;
    const openInbox = () => {
      setOpen(true);
      setUnread(0);
      setLatest(undefined);
    };
    window.addEventListener("ourly:open-advertiser-notifications", openInbox);
    return () => window.removeEventListener("ourly:open-advertiser-notifications", openInbox);
  }, [scope]);

  useEffect(() => {
    if (!latest) return;
    const timer = setTimeout(() => setLatest(undefined), 6500);
    return () => clearTimeout(timer);
  }, [latest]);

  useEffect(() => {
    let active = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let socket: WebSocket | undefined;
    let previous: Set<string> | undefined;
    const controller = new AbortController();
    const refreshPath = scope === "admin" ? "/auth/admin/refresh" : "/auth/refresh";
    const connectPath = `${api}/${scope}/notifications/connect`;
    const request = (url: string) => fetch(url, {
      method: "POST", credentials: "include", signal: controller.signal,
    });
    const connect = async () => {
      try {
        let response = await request(connectPath);
        if (response.status === 401 && (await request(api + refreshPath)).ok) response = await request(connectPath);
        if (response.status === 401) {
          if (active) retry = setTimeout(() => void connect(), 20_000);
          return;
        }
        if (response.status === 403) return;
        if (!response.ok) throw new Error("Notifications unavailable");
        const { ticket } = await response.json() as { ticket: string };
        if (!active) return;
        const url = new URL(api + "/notifications/live", window.location.origin);
        url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
        socket = new WebSocket(url, ["notifications", ticket]);
        socket.onopen = () => { if (active) setConnected(true); };
        socket.onclose = () => {
          if (!active) return;
          setConnected(false);
          retry = setTimeout(() => void connect(), 4000);
        };
        socket.onmessage = (event) => {
          if (!active) return;
          const items = JSON.parse(event.data as string) as Notice[];
          const fresh = previous ? items.filter((item) => !previous?.has(item.id)) : [];
          previous = new Set(items.map((item) => item.id));
          setNotices(items);
          if (!fresh.length) return;
          setUnread((count) => count + fresh.length);
          setLatest(fresh[0]);
          if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
          for (const item of fresh) {
            try {
              const alert = new Notification(item.title, {
                body: item.message, tag: item.id,
              });
              alert.onclick = () => {
                window.focus();
                window.location.assign(item.href);
                alert.close();
              };
            } catch {
              // The in-app inbox is still available in browsers without desktop alerts.
            }
          }
        };
      } catch {
        if (active) retry = setTimeout(() => void connect(), 4000);
      }
    };
    void connect();
    return () => {
      active = false;
      controller.abort();
      clearTimeout(retry);
      socket?.close();
    };
  }, [scope]);

  return (
    <div className="advertiser-notification-center relative z-20 inline-flex shrink-0">
      <button type="button" aria-expanded={open} aria-label={unread ? `Notifications (${unread} new)` : "Notifications"}
        title="Notifications"
        className="header-control advertiser-notification-trigger relative size-11 bg-surface text-paper"
        onClick={() => { setOpen(!open); setUnread(0); setLatest(undefined); }}>
        <Bell size={20} aria-hidden="true" />
        {unread > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-5 rounded-full bg-brand px-1 text-xs font-bold leading-5 text-white">{unread}</span>}
      </button>
      {!open && latest && (
        <div role="status" className="advertiser-notification-panel absolute right-0 top-full mt-2 w-[min(19rem,calc(100vw-2rem))] rounded-xl border border-[var(--theme-outline)] bg-surface p-3 text-paper shadow-xl">
          <a href={latest.href} className="block text-sm">
            <strong className="block">{latest.title}</strong>
            <span className="block break-words text-muted">{latest.message}</span>
          </a>
        </div>
      )}
      {open && (
        <section aria-label="Notifications" className="advertiser-notification-panel absolute right-0 top-full mt-2 w-[min(19rem,calc(100vw-2rem))] rounded-xl border border-[var(--theme-outline)] bg-surface p-3 text-paper shadow-xl">
          <h2 className="mb-2 text-sm font-bold">Notifications</h2>
          {permission === "default" && (
            <button type="button" className="rounded-lg bg-brand px-3 py-2 text-sm font-bold text-white"
              onClick={async () => setPermission(await Notification.requestPermission())}>
              Allow browser notifications
            </button>
          )}
          {permission === "denied" && <p className="text-xs text-muted">Allow notifications in your browser site settings.</p>}
          <div className="mt-2 max-h-80 overflow-auto">
            {!notices.length && <p className="p-2 text-sm text-muted">{connected ? "No notifications yet." : "Connecting to notifications..."}</p>}
            {notices.map((item) => (
              <a key={item.id} href={item.href} className="block rounded-lg p-2 text-sm hover:bg-surface">
                <span className="block font-bold">{item.title}</span>
                <span className="block break-words text-muted">{item.message}</span>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
