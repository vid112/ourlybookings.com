"use client";

import { useEffect, useRef, useState } from "react";
import { ConfirmationModal } from "./confirmation-modal";

type TrashedPost = { id: string; displayName: string; deletedAt: string; expiresAt: string; daysLeft: number };
type Request = (path: string, method?: string) => Promise<unknown>;

export function ConfirmAction({ label, icon, question, action, buttonClassName }: {
  label: string;
  icon?: React.ReactNode;
  buttonClassName?: string;
  question: string;
  action: () => Promise<void>;
}) {
  const lock = useRef(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return (
    <span>
      <button type="button" title={icon ? label : undefined} aria-label={icon ? label : undefined}
        className={buttonClassName ?? (icon ? "admin-dash-trash" : "rounded-lg border px-3 py-2 text-sm font-semibold")}
        onClick={() => { setError(""); setOpen(true); }}>{icon}{(!icon || buttonClassName) && label}</button>
      <ConfirmationModal open={open} title={label + "?"} message={question} confirmLabel="OK"
        pending={pending} onCancel={() => setOpen(false)} onConfirm={async () => {
          if (lock.current) return;
          lock.current = true;
          setPending(true);
          try {
            await action();
            setOpen(false);
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Action failed. Try again.");
            setOpen(false);
          } finally {
            lock.current = false;
            setPending(false);
          }
        }} />
      {error && <span role="alert" className="block text-sm text-brand">{error}</span>}
    </span>
  );
}

export function PostTrash({ endpoint, request, onRestored }: {
  endpoint: string;
  request: Request;
  onRestored: () => void;
}) {
  const [posts, setPosts] = useState<TrashedPost[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => { void (async () => { setPosts(null);
      setError("");
      try { const rows = await request(endpoint); if (!Array.isArray(rows)) throw new Error("Invalid Trash response."); setPosts(rows as TrashedPost[]); }
      catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load Trash."); }
    })(); }, [endpoint, request]);
  return (<section className="my-5 rounded-xl border border-current/20 p-4">
      <h2 className="font-bold">Trash</h2>
      <p className="my-3 text-sm">You can restore posts as drafts within 30 days. After that they expire.</p>
      {error && <p role="alert">{error}</p>}
      {!posts && !error && <p role="status">Loading Trash…</p>}
      {posts && posts.length === 0 && <p>Trash is empty.</p>}
      {!!posts?.length && <input aria-label="Search Trash" placeholder="Search Trash" value={query}
        className="mb-3 rounded-lg border bg-surface p-2" onChange={(event) => setQuery(event.target.value)} />}
      <ul className="space-y-3">
        {posts?.filter((post) => post.displayName.toLowerCase().includes(query.trim().toLowerCase())).map((post) => (
          <li key={post.id} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <div>
              <strong>{post.displayName}</strong>
              <p className="text-sm">{post.daysLeft} days left · Deleted {new Date(post.deletedAt).toLocaleString()}</p>
              <p className="text-sm">Expires {new Date(post.expiresAt).toLocaleString()}</p>
            </div>
            <ConfirmAction label="Restore" question={`Restore ${post.displayName} as a draft?`}
              action={async () => {
                await request(`${endpoint}/${post.id}/restore`, "POST");
                setPosts((current) => current?.filter((row) => row.id !== post.id) ?? null);
                window.dispatchEvent(new Event("ourly-trash-change"));
                onRestored();
              }} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function useTrashCount(endpoint: string) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
        const response = await fetch(base + endpoint, { credentials: "include", cache: "no-store", signal: controller.signal });
        if (!response.ok) return;
        const rows: unknown = await response.json();
        if (Array.isArray(rows) && !controller.signal.aborted) setCount(rows.length);
      } catch {
        // The count stays hidden until it can be refreshed.
      }
    };
    void refresh();
    window.addEventListener("ourly-trash-change", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("ourly-trash-change", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [endpoint]);
  return count;
}
