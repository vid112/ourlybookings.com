"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, ImageIcon, Layers, List, MapPin, Megaphone, Plus, Settings, Upload, UsersRound } from "lucide-react";
import { adminFetch, request } from "./admin-module";
import { ConfirmationModal } from "./confirmation-modal";

export type HomeRow = { id: string; image: string; title: string; href: string; visible: boolean; newTab: boolean; position?: string };
const tabs = [["Hero section", ImageIcon], ["Trending profiles", UsersRound], ["Popular locations", MapPin],
  ["Top 10 cities", List], ["Top categories", Layers], ["Ad section", Megaphone], ["Page settings", Settings]] as const;
const labelClass = "grid items-center gap-2 text-sm font-semibold sm:grid-cols-[170px_minmax(0,1fr)]";
function inSection(item: HomeRow, section: string) {
  if (section === "Hero section") return item.id === "hero";
  if (section === "Trending profiles") return item.id.startsWith("trending-");
  if (section === "Top categories") return item.id.startsWith("category-");
  if (section === "Ad section") return item.id.startsWith("ad-");
  return section === "Popular locations" && !/^(hero$|trending-|category-|ad-)/.test(item.id);
}
const Required = () => <span className="text-brand">*</span>;
const field = "mt-1 w-full rounded-lg border border-[var(--theme-outline)] bg-surface-2 px-3 py-2";
const outline = "inline-flex items-center gap-2 rounded-lg border border-[var(--theme-outline)] px-3 py-2 text-sm font-semibold";
const red = "inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50";

function validLink(value: string) {
  if (!value || /^\/(?![\/\\])[^\\\s]*$/.test(value)) return true;
  try { return new URL(value).protocol === "https:"; } catch { return false; }
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return <button type="button" role="switch" aria-label={label} aria-checked={checked} onClick={onChange}
    className={`relative h-6 w-11 shrink-0 rounded-full ${checked ? "bg-brand" : "bg-zinc-500"}`}>
    <span className={`absolute top-1 size-4 rounded-full bg-white transition-all ${checked ? "left-6" : "left-1"}`} />
  </button>;
}

export function HomeBannerEditor({ initialRows, website, initialVisibility }: { initialRows: HomeRow[]; website: string; initialVisibility: Record<string, boolean> }) {
  const [rows, setRows] = useState(initialRows);
  const [selected, setSelected] = useState("trending-1");
  const [section, setSection] = useState<(typeof tabs)[number][0]>("Trending profiles");
  const [visibility, setVisibility] = useState(initialVisibility);
  const [files, setFiles] = useState<Record<string, File>>({});
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const [library, setLibrary] = useState<{ id: string; secureUrl: string; altText: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [linkType, setLinkType] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const adding = useRef(false);
  const lock = useRef(false);
  const row = rows.find(({ id }) => id === selected)!;

  const imageFor = (item: HomeRow) => previews[item.id] || (item.image.startsWith("/") ? website + item.image : item.image);
  const edit = (id: string, update: Partial<HomeRow>) => setRows((current) => current.map((item) => item.id === id ? { ...item, ...update } : item));
  const choose = (id: string) => { setSelected(id); setLinkType(null); };
  const mode = linkType ?? (!row.href ? "none" : row.href === "/profiles" ? "profiles" : row.href.startsWith("/india/") ? "city" : row.href.startsWith("/profiles/") ? "profile" : "custom");
  useEffect(() => {
    const urls = Object.fromEntries(Object.entries(files).map(([id, file]) => [id, URL.createObjectURL(file)]));
    setPreviews(urls);
    return () => Object.values(urls).forEach(URL.revokeObjectURL);
  }, [files]);

  async function save() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setStatus("");
    try {
      const saved = [...rows];
      for (const [id, file] of Object.entries(files)) {
        const body = new FormData();
        body.set("file", file);
        body.set("kind", "banner");
        body.set("altText", saved.find((item) => item.id === id)?.title || "Homepage photo");
        const res = await adminFetch("/admin/media/upload", { method: "POST", body });
        const data = await res.json().catch(() => null) as { secureUrl?: string; message?: string } | null;
        if (!res.ok || !data?.secureUrl) throw new Error(data?.message || "Photo upload failed.");
        const index = saved.findIndex((item) => item.id === id);
        const item = saved[index];
        if (!item) throw new Error("The selected homepage image was not found.");
        saved[index] = { ...item, image: data.secureUrl };
      }
      if (saved[0]!.image && (files.hero || saved[0]!.image !== initialRows[0]?.image)) {
        await request("/admin/settings/home-banner", "PUT", { value: { imageUrl: saved[0]!.image }, isPublic: true });
      }
      await request("/admin/settings/home-editor", "PUT", { value: { rows: saved, visibility }, isPublic: true });
      setRows(saved);
      setFiles({});
      setStatus("Homepage changes saved.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not save homepage settings.");
    } finally {
      setBusy(false);
      setOpen(false);
      lock.current = false;
    }
  }

  function confirmSave() {
    if (rows.some((item) => (!item.id.startsWith("ad-") && !item.title.trim()) || !validLink(item.href))) {
      setStatus("Enter overlay text for every photo and use a website path or HTTPS URL.");
      return;
    }
    setOpen(true);
  }

  const groupRows = rows.filter((item) => inSection(item, section));
  const overlay = row.position === "top-left" ? "left-0 top-0" :
    row.position === "bottom-right" ? "bottom-0 right-0" : "bottom-0 left-0";
  const canEdit = groupRows.length > 0;

  return (
    <div className="space-y-4">
      <header>
        <h1 className="font-bold">Home settings</h1>
        <p className="text-muted">Edit the content, media, and links for the public homepage of Ourly Bookings.</p>
      </header>
      <nav aria-label="Homepage sections" className="flex overflow-x-auto rounded-xl border border-[var(--theme-outline)] bg-surface p-1">
        {tabs.map(([name, Icon]) => (
          <button key={name} type="button" aria-pressed={section === name}
            className={`flex shrink-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-3 text-sm font-semibold ${section === name ? "bg-brand/10 text-brand" : "text-paper"}`}
            onClick={() => {
              setSection(name);
              const first = rows.find((item) => inSection(item, name));
              if (first) choose(first.id);
            }}>
            <Icon size={19} />{name}
          </button>
        ))}
      </nav>
      <section className="rounded-2xl border border-[var(--theme-outline)] bg-surface p-4 sm:p-6">
        <h2 className="text-2xl font-bold">{section === "Trending profiles" ? "Edit trending profile photo" : section}</h2>
        {canEdit ? <>
          {(section === "Top categories" || section === "Ad section") && <div className="mt-3 flex items-center gap-2 text-sm"><Switch label={`Show ${section}`} checked={visibility[section] !== false} onChange={() => setVisibility((current) => ({ ...current, [section]: current[section] === false }))} />Show section</div>}
          <p className="mt-1 text-sm text-muted">Update the photo, overlay text, and click destination for this homepage section.</p>
          <div className="my-6 flex gap-3 overflow-x-auto p-1">
            {groupRows.map((item) => (
              <button key={item.id} type="button" aria-pressed={item.id === row.id} onClick={() => choose(item.id)}
                className={`relative isolate aspect-[1.22] w-[calc((100%-5rem)/7)] min-w-28 shrink-0 overflow-hidden rounded-lg bg-surface-2 text-left ${item.id === row.id ? "ring-2 ring-brand ring-offset-2 ring-offset-surface" : ""}`}>
                {imageFor(item) && <img alt="" src={imageFor(item)} className="absolute inset-0 -z-20 size-full object-cover object-top" />}
                <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 to-transparent" />
                <span className="absolute inset-x-2 bottom-2 truncate font-bold text-white">{item.title || (item.id.startsWith("ad-") ? `Ad photo ${item.id.slice(3)}` : "Untitled photo")}</span>
              </button>
            ))}
            <button type="button" className="grid min-h-28 min-w-28 shrink-0 place-content-center justify-items-center gap-1 rounded-lg border-2 border-dashed border-[var(--theme-outline)] px-4 font-semibold"
              onClick={() => { adding.current = section === "Trending profiles"; fileInput.current?.click(); }}><Plus size={26} />Add photo</button>
          </div>
          <input ref={fileInput} type="file" className="hidden" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            const id = adding.current ? `trending-${crypto.randomUUID()}` : row.id;
            if (adding.current) {
              setRows((current) => [...current, { id, title: "", image: "", href: "", visible: true, newTab: false }]);
              choose(id);
            }
            setFiles((current) => ({ ...current, [id]: file }));
            event.target.value = "";
          }} />
          <div className="grid gap-5 lg:grid-cols-[minmax(230px,1fr)_minmax(0,2.65fr)]">
            <div className="space-y-4 rounded-xl border border-[var(--theme-outline)] p-3">
              <div className="relative mx-auto aspect-[.9] max-w-sm overflow-hidden rounded-xl bg-surface-2">
                {imageFor(row) && <img alt={row.title} src={imageFor(row)} className="size-full object-cover object-top" />}
                {row.title && <span className={`absolute max-w-full truncate rounded-lg bg-surface px-3 py-2 text-lg font-bold ${overlay}`}>{row.title}</span>}
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" className={red} onClick={() => { adding.current = false; fileInput.current?.click(); }}><Upload size={16} />Upload photo</button>
                <button type="button" className={outline} onClick={async () => {
                  try {
                    const res = await adminFetch("/admin/media", { method: "GET" });
                    if (!res.ok) throw new Error("Media library could not be loaded.");
                    const items = await res.json() as { id: string; folder: string; secureUrl: string; altText: string; resourceType: string }[];
                    setLibrary(items.filter((item) => item.folder === "banners" && item.resourceType === "IMAGE"));
                  } catch (error) { setStatus(error instanceof Error ? error.message : "Media library could not be loaded."); }
                }}><ImageIcon size={16} />Media library</button>
              </div>
              {library && <div className="space-y-2 rounded-lg border border-[var(--theme-outline)] p-2">
                <div className="flex items-center justify-between gap-2"><strong className="text-sm">R2 photos</strong>
                  <button type="button" className="text-sm text-brand" onClick={() => setLibrary(null)}>Close</button></div>
                {!library.length && <p className="text-sm text-muted">No homepage photos in the media library.</p>}
                <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto">
                  {library.map((item) => <button key={item.id} type="button" aria-label={`Use ${item.altText || "photo"}`} onClick={() => {
                    edit(row.id, { image: item.secureUrl });
                    setFiles((current) => Object.fromEntries(Object.entries(current).filter(([id]) => id !== row.id)));
                    setLibrary(null);
                  }}><img src={item.secureUrl} alt={item.altText || ""} className="aspect-square w-full rounded object-cover" /></button>)}
                </div>
              </div>}
            </div>
            <form className="space-y-4 rounded-xl border border-[var(--theme-outline)] p-4 sm:p-6" onSubmit={(event) => { event.preventDefault(); confirmSave(); }}>
              <label className={labelClass}><span>Overlay text {!row.id.startsWith("ad-") && <Required />}</span>
                <input className={field} required={!row.id.startsWith("ad-")} maxLength={120} value={row.title} onChange={(event) => edit(row.id, { title: event.target.value })} />
              </label>
              <label className={labelClass}><span>Text position <Required /></span>
                <select className={field} value={row.position ?? "bottom-left"} onChange={(event) => edit(row.id, { position: event.target.value })}>
                  <option value="bottom-left">Bottom left</option><option value="bottom-right">Bottom right</option><option value="top-left">Top left</option>
                </select>
              </label>
              <label className={labelClass}><span>On photo click <Required /></span>
                <select className={field} value={mode} onChange={(event) => {
                  const next = event.target.value;
                  setLinkType(next);
                  edit(row.id, { href: next === "profiles" ? "/profiles" : next === "none" ? "" : row.href });
                }}>
                  <option value="profile">Individual profile</option><option value="profiles">All profiles</option>
                  <option value="city">City page</option><option value="custom">Custom URL</option><option value="none">No action</option>
                </select>
              </label>
              <div className={labelClass}>
                <label htmlFor="home-destination">Destination {mode !== "none" && <Required />}</label>
                <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                  <input id="home-destination" className={field} maxLength={250} value={row.href} disabled={mode === "none"} required={mode !== "none"}
                    placeholder={mode === "profile" ? "/profiles/profile-name" : "/profiles"} onChange={(event) => edit(row.id, { href: event.target.value })} />
                  {row.href && validLink(row.href) && <a className={`${outline} shrink-0 text-brand`} href={row.href.startsWith("/") ? website + row.href : row.href}
                    target="_blank" rel="noreferrer"><ExternalLink size={15} />Test link</a>}
                </div>
              </div>
              <div className={labelClass}><span>Visible</span><div className="flex items-center gap-3">
                <Switch label="Visible on homepage" checked={row.visible} onChange={() => edit(row.id, { visible: !row.visible })} />
                <span>{row.visible ? "Visible" : "Hidden"}</span></div>
              </div>
              {row.href && <div className={labelClass}><span>Open in new tab</span><Switch label="Open in new tab" checked={row.newTab} onChange={() => edit(row.id, { newTab: !row.newTab })} /></div>}
              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--theme-outline)] pt-4">
                {status && <p role="status" className="text-sm">{status}</p>}
                <button type="submit" className={red} disabled={busy}>Save changes</button>
              </div>
            </form>
          </div>
        </> : <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {section !== "Page settings" && <div className="flex items-center gap-3">
            <Switch label={`Show ${section}`} checked={visibility[section] !== false} onChange={() => setVisibility((current) => ({ ...current, [section]: current[section] === false }))} />
            <span>{visibility[section] === false ? "Hidden on homepage" : "Visible on homepage"}</span>
          </div>}
          {section === "Page settings" ? <a href="/pages" className={outline}>Edit page SEO</a> :
            <button type="button" className={red} disabled={busy} onClick={confirmSave}>Save changes</button>}
          {status && <p role="status" className="text-sm">{status}</p>}
        </div>}
      </section>
      <ConfirmationModal open={open} title="Update homepage?" message="Apply these changes to the public homepage?"
        confirmLabel="OK" pending={busy} onCancel={() => setOpen(false)} onConfirm={() => void save()} />
    </div>
  );
}
