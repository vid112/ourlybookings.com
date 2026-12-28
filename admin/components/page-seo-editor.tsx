"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type Seo = {
  seoTitle: string;
  metaDescription: string;
  canonicalUrl?: string | null;
  robotsIndex: boolean;
  robotsFollow: boolean;
  ogTitle?: string | null;
  ogDescription?: string | null;
};

export type WebsitePage = { path: string; label: string; locked?: boolean; seo: Seo | null };
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
const siteUrl = process.env.NEXT_PUBLIC_FRONTEND_URL ?? (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "https://ourlybookings.com");
const field = "mt-1 min-h-11 w-full rounded-lg border border-[var(--theme-outline)] bg-surface-2 px-3 py-2";

export function PageSeoEditor({ pages }: { pages: WebsitePage[] }) {
  const [openPath, setOpenPath] = useState<string | null>(null);
  if (!pages.length) return <p role="status" className="p-4 text-muted">No pages match your search.</p>;
  return (
    <ul className="space-y-3">
      {pages.map((page) => {
        const open = page.path === openPath;
        return (
          <li key={page.path} className="min-w-0 rounded-2xl border border-[var(--theme-outline)] bg-surface">
            <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0 flex-1 basis-40">
                <p className="break-words font-semibold">{page.label}</p>
                <a href={new URL(page.path, siteUrl).href} target="_blank" rel="noopener noreferrer"
                  className="break-all text-sm text-muted underline">{page.path}</a>
              </div>
              <span className="self-center text-xs text-muted">
                {page.locked || page.seo?.robotsIndex === false ? "Noindex" : page.seo ? "Custom SEO" : "Site defaults"}
              </span>
              <button type="button" aria-expanded={open} onClick={() => setOpenPath(open ? null : page.path)}
                className="min-h-11 shrink-0 rounded-lg border border-[var(--theme-outline)] px-3 text-sm font-semibold">
                {open ? "Close" : "Edit SEO"}
              </button>
            </div>
            {open && <SeoForm page={page} />}
          </li>
        );
      })}
    </ul>
  );
}

function SeoForm({ page }: { page: WebsitePage }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const seo = page.seo;

  async function request(method: "PUT" | "DELETE", values?: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const path = method === "DELETE" ? `?path=${encodeURIComponent(page.path)}` : "";
      const result = await fetch(`${apiUrl}/admin/pages/seo${path}`, {
        method, credentials: "include", headers: values ? { "Content-Type": "application/json" } : undefined,
        body: values ? JSON.stringify(values) : undefined,
      });
      const json = await result.json().catch(() => null);
      if (!result.ok) throw new Error(Array.isArray(json?.message) ? json.message.join(". ") : json?.message || "The change could not be saved.");
      setMessage(method === "PUT" ? "SEO saved." : "Site defaults restored.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The request failed.");
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void request("PUT", {
      path: page.path,
      seoTitle: data.get("seoTitle"), metaDescription: data.get("metaDescription"), canonicalUrl: data.get("canonicalUrl"),
      ogTitle: data.get("ogTitle"), ogDescription: data.get("ogDescription"),
      robotsIndex: !page.locked && data.get("robotsIndex") === "on", robotsFollow: data.get("robotsFollow") === "on",
    });
  }

  return (
    <form key={JSON.stringify(page.seo)} onSubmit={save} className="grid gap-4 border-t border-[var(--theme-outline)] px-4 py-5 sm:grid-cols-2">
      <label className="min-w-0 text-sm font-semibold sm:col-span-2">
        SEO title
        <input name="seoTitle" required maxLength={120} defaultValue={seo?.seoTitle ?? page.label} className={field} />
      </label>
      <label className="min-w-0 text-sm font-semibold sm:col-span-2">
        Meta description
        <textarea name="metaDescription" rows={3} required maxLength={320} defaultValue={seo?.metaDescription ?? ""} className={field} />
      </label>
      <label className="min-w-0 text-sm font-semibold sm:col-span-2">
        Canonical URL
        <input name="canonicalUrl" type="url" maxLength={500} placeholder={new URL(page.path, siteUrl).href}
          defaultValue={seo?.canonicalUrl ?? ""} className={field} />
      </label>
      <label className="min-w-0 text-sm font-semibold">
        Social title
        <input name="ogTitle" maxLength={120} placeholder="Uses SEO title when empty" defaultValue={seo?.ogTitle ?? ""} className={field} />
      </label>
      <label className="min-w-0 text-sm font-semibold">
        Social description
        <textarea name="ogDescription" rows={2} maxLength={320} placeholder="Uses meta description when empty"
          defaultValue={seo?.ogDescription ?? ""} className={field} />
      </label>
      <div className="flex flex-wrap gap-4 sm:col-span-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="robotsIndex" disabled={page.locked} defaultChecked={!page.locked && (seo?.robotsIndex ?? true)} />
          Allow indexing
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="robotsFollow" disabled={["/account", "/post-ad"].includes(page.path)}
            defaultChecked={!["/account", "/post-ad"].includes(page.path) && (seo?.robotsFollow ?? true)} />
          Follow links
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button disabled={busy} className="min-h-11 rounded-lg bg-brand px-4 font-semibold text-white disabled:opacity-60">
          {busy ? "Saving…" : "Save SEO"}
        </button>
        {seo && <button type="button" disabled={busy} onClick={() => setConfirmReset(true)} className="min-h-11 rounded-lg px-3 text-sm underline">Restore defaults</button>}
        {confirmReset && <>
          <button type="button" disabled={busy} onClick={() => { setConfirmReset(false); void request("DELETE"); }}
            className="min-h-11 rounded-lg border px-3 text-sm">Confirm restore</button>
          <button type="button" className="text-sm" onClick={() => setConfirmReset(false)}>Cancel</button>
        </>}
      </div>
      {message && <p role="status" className="text-sm text-muted sm:col-span-2">{message}</p>}
    </form>
  );
}
