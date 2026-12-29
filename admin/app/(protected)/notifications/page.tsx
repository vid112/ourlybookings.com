"use client";

import { useState, type FormEvent } from "react";
import { adminFetch, request } from "@/components/admin-module";

type Recipient = { id: string; displayName: string; email: string };
const fieldClass = "min-h-11 w-full rounded-lg border border-current/20 bg-surface px-3 py-2";

export default function NotificationsPage() {
  const [query, setQuery] = useState("");
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [recipientId, setRecipientId] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setRecipientId("");
    setRecipients([]);
    setStatus("");
    try {
      const response = await adminFetch("/admin/notifications/recipients?" + new URLSearchParams({ q: query.trim() }), {});
      if (!response.ok) throw new Error("Could not load Post Ad users.");
      const matches = await response.json() as Recipient[];
      setRecipients(matches);
      if (!matches.length) setStatus("No matching Post Ad users.");
    } catch {
      setStatus("Could not load Post Ad users.");
    } finally {
      setBusy(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !recipientId || !message.trim()) return;
    setBusy(true);
    setStatus("");
    try {
      await request(`/admin/notifications/recipients/${encodeURIComponent(recipientId)}`, "POST", { message: message.trim() });
      setMessage("");
      setStatus("Notification sent.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Notification could not be sent.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="max-w-2xl rounded-xl border border-current/15 bg-surface-2 p-5 sm:p-6">
      <h1 className="mb-5 text-xl font-bold">Send notification</h1>
      <form onSubmit={search} className="mb-5 grid gap-2">
        <label htmlFor="recipient-search" className="text-sm font-semibold">Find a Post Ad user</label>
        <div className="flex gap-2">
          <input id="recipient-search" className={fieldClass} placeholder="Name or email" value={query}
            maxLength={254} onChange={(event) => setQuery(event.target.value)} disabled={busy} />
          <button type="submit" disabled={busy} className="rounded-lg border border-current/20 px-4 font-semibold">Search</button>
        </div>
      </form>
      <form onSubmit={send} className="grid gap-3">
        <label className="grid gap-2 text-sm font-semibold">
          Recipient
          <select className={fieldClass} value={recipientId} onChange={(event) => setRecipientId(event.target.value)}
            required disabled={busy || !recipients.length}>
            <option value="">Select a user</option>
            {recipients.map((user) => <option key={user.id} value={user.id}>{user.displayName} ({user.email})</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          Message
          <textarea className={fieldClass} rows={5} required maxLength={500} value={message}
            disabled={busy} onChange={(event) => setMessage(event.target.value)} />
        </label>
        <button type="submit" disabled={busy || !recipientId || !message.trim()}
          className="min-h-11 justify-self-start rounded-lg bg-brand px-4 font-semibold text-white disabled:opacity-50">
          Send notification
        </button>
      </form>
      {status && <p role="status" className="mt-4 text-sm">{status}</p>}
    </section>
  );
}
