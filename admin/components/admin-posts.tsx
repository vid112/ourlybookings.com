"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, CircleCheck, Clock3, Download, Eye, EyeOff, FileText, Layers, MapPin, Pencil, Plus, Trash2, X, XCircle } from "lucide-react";
import { useRef, useState } from "react";
import { adminFetch, request } from "./admin-module";
import { ConfirmationModal } from "./confirmation-modal";

const metrics = [
  { id: "all", label: "All Posts", title: "Total Posts", Icon: FileText },
  { id: "published", label: "Published", title: "Published", Icon: CircleCheck },
  { id: "pending", label: "Pending", title: "Pending Review", Icon: Clock3 },
  { id: "rejected", label: "Rejected", title: "Rejected", Icon: XCircle },
  { id: "archived", label: "Archived", title: "Archived", Icon: CalendarDays },
] as const;

type Item = { id: string; name: string };
type Post = {
  id: string; displayName: string; adTitle?: string; slug: string; status: string; moderationStatus: string; createdAt: string;
  shortIntro: string; fullBio: string; views: number; promotionAmount: number; promotionDurationDays: number; promotionPlan?: string;
  owner?: { id: string; displayName: string } | null;
  categories: { category: Item }[];
  locations: { city: { name: string; state: { name: string } } }[];
  media: { media: { id: string; secureUrl: string; altText: string; resourceType: string } }[];
};
export type PostsWorkspaceData = {
  page: number; pages: number; size: number; total: number;
  counts: Record<typeof metrics[number]["id"], number>;
  options: Record<"categories" | "cities" | "owners", Item[]>;
  posts: Post[];
};
type Filter = Partial<Record<"status" | "category" | "city" | "owner" | "from" | "to" | "q" | "page" | "size", string>>;

const formatNumber = new Intl.NumberFormat("en-IN");
const formatDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const formatPrice = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

function category(post: Post) { return post.categories.map((item) => item.category.name).join(", "); }
function location(post: Post) {
  const city = post.locations[0]?.city;
  return city ? city.name + ", " + city.state.name : "";
}
function title(post: Post) { return post.adTitle || post.displayName; }
function state(post: Post) {
  if (post.status === "PUBLISHED" || post.status === "ARCHIVED") return post.status.toLowerCase();
  if (["PENDING", "REJECTED", "CHANGES_REQUESTED"].includes(post.moderationStatus)) return post.moderationStatus.toLowerCase();
  return post.status.toLowerCase();
}
function statusLabel(post: Post) {
  const key = state(post);
  return key === "changes_requested" ? "Changes Requested" : key.charAt(0).toUpperCase() + key.slice(1);
}
function filterParams(filters: Filter, patch: Filter = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, ...patch })) if (value) params.set(key, value);
  return params;
}
function csvCell(value: string | number) {
  const text = String(value);
  const safe = /^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}
function PostImage({ media, className = "" }: { media?: Post["media"][number]["media"]; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!media || failed) return <span className={"posts-image-placeholder " + className}><FileText size={21} aria-hidden="true" /></span>;
  // The image belongs to the post being reviewed.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={media.secureUrl} alt={media.altText || ""} className={className} onError={() => setFailed(true)} />;
}

export function AdminPosts({ data, filters }: { data: PostsWorkspaceData | null; filters: Filter }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>([]);
  const [detailId, setDetailId] = useState<string | null | undefined>();
  const [slide, setSlide] = useState(0);
  const [action, setAction] = useState<{ posts: Post[]; kind: "trash" | "unpublish" }>();
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const posts = data?.posts ?? [];
  const details = detailId === null ? undefined : posts.find((post) => post.id === detailId) ?? posts[0];
  const selectedPosts = posts.filter((post) => selected.includes(post.id));
  const allSelected = posts.length > 0 && selectedPosts.length === posts.length;
  const currentStatus = filters.status || "all";

  function navigate(patch: Filter) {
    router.push("/profiles?" + filterParams(filters, patch));
  }
  function showPost(post: Post) {
    setDetailId(post.id);
    setSlide(0);
    if (window.matchMedia("(max-width: 1250px)").matches) {
      requestAnimationFrame(() => document.getElementById("admin-post-details")?.scrollIntoView({ block: "start" }));
    }
  }
  async function applyAction() {
    if (!action || lock.current) return;
    lock.current = true;
    setBusy(true);
    const { posts: targets, kind } = action;
    let succeeded = 0;
    let failure = "";
    for (const post of targets) {
      try {
        if (kind === "trash") await request("/admin/profiles/" + encodeURIComponent(post.id), "DELETE");
        else await request("/admin/profiles/" + encodeURIComponent(post.id), "PATCH", { status: "ARCHIVED" });
        succeeded++;
      } catch (error) {
        failure = error instanceof Error ? error.message : "Request failed.";
      }
    }
    if (succeeded) {
      if (kind === "trash") window.dispatchEvent(new Event("ourly-trash-change"));
      setSelected([]);
      router.refresh();
    }
    setMessage(succeeded === targets.length
      ? formatNumber.format(succeeded) + (kind === "trash" ? " moved to Trash." : " unpublished.")
      : succeeded + " of " + targets.length + " updated. " + failure);
    setAction(undefined);
    setBusy(false);
    lock.current = false;
  }

  async function exportPosts() {
    if (!data?.total || exporting) return;
    setExporting(true);
    setMessage("");
    try {
      const rows: Post[] = [];
      const seen = new Set<string>();
      let pageCount = 1;
      for (let page = 1; page <= pageCount; page++) {
        const response = await adminFetch("/admin/posts/workspace?" + filterParams(filters, { size: "50", page: String(page) }), { method: "GET" });
        if (!response.ok) throw new Error("Export failed. Try again.");
        const payload: PostsWorkspaceData = await response.json();
        pageCount = payload.pages;
        for (const post of payload.posts) {
          if (seen.has(post.id)) continue;
          seen.add(post.id);
          rows.push(post);
        }
      }
      const csv = [["Post", "Category", "Location", "User", "Status", "Views", "Posted On"], ...rows.map((post) =>
        [title(post), category(post), location(post), post.owner?.displayName ?? "", statusLabel(post), post.views, post.createdAt])]
        .map((row) => row.map(csvCell).join(",")).join("\r\n");
      const object = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = object;
      link.download = "ourlybookings-posts.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(object), 1000);
      setMessage(formatNumber.format(rows.length) + " posts exported.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  }
  const photo = details?.media[slide]?.media ?? details?.media[0]?.media;

  return <div className="posts-workspace">
    <header className="posts-heading">
      <div><Layers size={38} /><div><h1>Posts Management</h1><p>Review, approve, publish and manage user posts.</p></div></div>
      <div className="posts-heading-actions">
        <Link href="/profiles?view=new#create-post" className="posts-primary"><Plus size={19} />Add Post</Link>
        <select value="" aria-label="Bulk action" disabled={!selectedPosts.length || busy} onChange={(event) => {
          if (event.target.value === "trash") setAction({ kind: "trash", posts: selectedPosts });
          if (event.target.value === "unpublish") setAction({ kind: "unpublish", posts: selectedPosts.filter((post) => post.status === "PUBLISHED") });
        }}>
          <option value="">Bulk Action{selectedPosts.length ? " (" + selectedPosts.length + ")" : ""}</option>
          <option value="unpublish" disabled={!selectedPosts.some((post) => post.status === "PUBLISHED")}>Unpublish</option>
          <option value="trash">Move to Trash</option>
        </select>
        <button type="button" onClick={() => void exportPosts()} disabled={!data?.total || exporting}><Download size={17} />{exporting ? "Exporting..." : "Export"}</button>
      </div>
    </header>
    {message && <p className="posts-feedback" role="status">{message}</p>}
    {!data && <p className="posts-feedback" role="status">Post data is temporarily unavailable.</p>}
    <div className={"posts-layout" + (details ? " posts-layout--details" : "")}>
      <div className="posts-main">
        <dl className="posts-metrics">
          {metrics.map(({ id, title: label, Icon }) => <div key={id} data-status={id}>
            <span><Icon size={23} aria-hidden="true" /></span><div><dt>{label}</dt><dd>{data ? formatNumber.format(data.counts[id]) : "\u2014"}</dd></div>
          </div>)}
        </dl>
        <section className="posts-filters" aria-label="Filter posts">
          <nav aria-label="Status tabs">
            {metrics.map(({ id, label }) => <Link key={id} href={"/profiles?" + filterParams(filters, { page: "", status: id === "all" ? "" : id })}
              aria-current={currentStatus === id ? "page" : undefined}>{label}{data ? " (" + formatNumber.format(data.counts[id]) + ")" : ""}</Link>)}
          </nav>
          <form action="/profiles">
            {filters.q && <input type="hidden" name="q" value={filters.q} />}
            {filters.size && <input type="hidden" name="size" value={filters.size} />}
            <select aria-label="Category" name="category" defaultValue={filters.category ?? ""}><option value="">All Categories</option>{data?.options.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
            <select aria-label="Location" name="city" defaultValue={filters.city ?? ""}><option value="">All Locations</option>{data?.options.cities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
            <select aria-label="User" name="owner" defaultValue={filters.owner ?? ""}><option value="">All Users</option>{data?.options.owners.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
            <select aria-label="Status" name="status" defaultValue={filters.status ?? ""}><option value="">All Status</option>
              {metrics.filter(({ id }) => id !== "all").map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
              <option value="draft">Drafts</option><option value="changes">Needs Attention</option>
            </select>
            <label className="posts-date"><span>From</span><input aria-label="From date" name="from" type="date" defaultValue={filters.from} /></label>
            <label className="posts-date"><span>To</span><input aria-label="To date" name="to" type="date" defaultValue={filters.to} /></label>
            <button type="submit" className="posts-primary">Apply</button>
          </form>
        </section>
        <div className="posts-table-card">
          <div className="posts-table-scroll">
            <table>
              <thead><tr><th scope="col"><input type="checkbox" aria-label="Select all posts on this page" checked={allSelected} disabled={!posts.length || busy}
                onChange={() => setSelected(allSelected ? [] : posts.map((post) => post.id))} /></th>
              {["#", "Post Details", "Category", "User", "Status", "Views", "Posted On", "Actions"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
              <tbody>{posts.map((post, index) => <tr key={post.id} data-current={details?.id === post.id}>
                <td><input type="checkbox" aria-label={"Select " + title(post)} checked={selected.includes(post.id)} disabled={busy}
                  onChange={() => setSelected((ids) => ids.includes(post.id) ? ids.filter((id) => id !== post.id) : [...ids, post.id])} /></td>
                <td>{((data?.page ?? 1) - 1) * (data?.size ?? 10) + index + 1}</td>
                <th scope="row"><button type="button" className="posts-entry" onClick={() => showPost(post)}>
                  <PostImage media={post.media.find((item) => item.media.resourceType === "IMAGE")?.media} className="posts-thumb" />
                  <span><strong>{title(post)}</strong>{location(post) && <small><MapPin size={13} />{location(post)}</small>}</span>
                </button></th>
                <td>{category(post) ? <span className="posts-category">{category(post)}</span> : "\u2014"}</td>
                <td>{post.owner?.displayName ?? "\u2014"}</td>
                <td><span className="posts-status" data-status={state(post)}>{statusLabel(post)}</span></td>
                <td><span className="posts-inline"><Eye size={15} />{formatNumber.format(post.views)}</span></td>
                <td>{formatDate.format(new Date(post.createdAt))}</td>
                <td><div className="posts-row-actions">
                  <button type="button" aria-label={"View details for " + title(post)} onClick={() => showPost(post)}><Eye size={17} /></button>
                  <Link href={"/profiles?view=manage&id=" + encodeURIComponent(post.id)} aria-label={"Edit " + title(post)}><Pencil size={17} /></Link>
                  <button type="button" className="posts-danger" disabled={busy} aria-label={"Move " + title(post) + " to Trash"} onClick={() => setAction({ kind: "trash", posts: [post] })}><Trash2 size={17} /></button>
                </div></td>
              </tr>)}
              {!posts.length && <tr><td colSpan={9} className="posts-empty">{data ? "No posts match the current filters." : "Posts could not be loaded."}</td></tr>}</tbody>
            </table>
          </div>
          {data && <footer className="posts-pagination">
            <label>Show <select aria-label="Posts per page" value={data.size} onChange={(event) => navigate({ page: "", size: event.target.value })}>
              {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}</select> entries</label>
            <nav aria-label="Posts pagination">
              <button type="button" disabled={data.page === 1} aria-label="Previous page" onClick={() => navigate({ page: String(data.page - 1) })}><ChevronLeft size={17} /></button>
              <span>Page {data.page} of {data.pages}</span>
              <button type="button" disabled={data.page === data.pages} aria-label="Next page" onClick={() => navigate({ page: String(data.page + 1) })}><ChevronRight size={17} /></button>
            </nav>
          </footer>}
        </div>
      </div>
      {details && <aside id="admin-post-details" className="posts-detail" aria-labelledby="post-detail-heading">
        <header><h2 id="post-detail-heading">Post Details</h2><button type="button" aria-label="Close post details" onClick={() => setDetailId(null)}><X size={20} /></button></header>
        <div className="posts-detail-body">
          <div className="posts-gallery">
            {photo?.resourceType === "VIDEO" ? <video key={photo.id} src={photo.secureUrl} controls preload="metadata" /> : <PostImage key={photo?.id ?? details.id} media={photo} />}
            {details.media.length > 1 && <>
              <button type="button" aria-label="Previous media" onClick={() => setSlide((slide + details.media.length - 1) % details.media.length)}><ChevronLeft size={18} /></button>
              <button type="button" aria-label="Next media" onClick={() => setSlide((slide + 1) % details.media.length)}><ChevronRight size={18} /></button>
              <span>{slide + 1} / {details.media.length}</span>
            </>}
          </div>
          <h3>{title(details)}</h3>
          <div className="posts-detail-location">{location(details) && <small><MapPin size={15} />{location(details)}</small>}<span className="posts-status" data-status={state(details)}>{statusLabel(details)}</span></div>
          <dl>
            <div><dt>Category</dt><dd>{category(details) || "\u2014"}</dd></div>
            <div><dt>Posted By</dt><dd>{details.owner?.displayName ?? "\u2014"}</dd></div>
            <div><dt>Posted On</dt><dd>{formatDate.format(new Date(details.createdAt))}</dd></div>
            <div><dt>Total Views</dt><dd>{formatNumber.format(details.views)}</dd></div>
            {details.promotionPlan && <div><dt>Promotion</dt><dd>{formatPrice.format(details.promotionAmount)} / {details.promotionDurationDays} days</dd></div>}
          </dl>
          <details className="posts-description"><summary>Description</summary><p>{details.fullBio || details.shortIntro}</p></details>
          <footer className="posts-detail-actions">
            {details.status === "PUBLISHED" ? <button type="button" className="posts-primary" onClick={() => setAction({ kind: "unpublish", posts: [details] })}><EyeOff size={16} />Unpublish</button> :
              state(details) === "pending" ? <Link className="posts-primary" href={"/profiles?view=manage&id=" + encodeURIComponent(details.id)}>Review Post</Link> : null}
            <Link href={"/profiles?view=manage&id=" + encodeURIComponent(details.id)}><Pencil size={16} />Edit</Link>
            <button type="button" className="posts-danger" onClick={() => setAction({ kind: "trash", posts: [details] })}><Trash2 size={16} />Trash</button>
          </footer>
        </div>
      </aside>}
    </div>
    <ConfirmationModal open={Boolean(action)} title={action?.kind === "unpublish" ? "Unpublish posts?" : "Move to Trash?"}
      message={action?.kind === "unpublish" ? "Selected published posts will be removed from public listings." : "Selected posts will move to Trash for 30 days."}
      confirmLabel={action?.kind === "unpublish" ? "Unpublish" : "Move to Trash"} pending={busy}
      onCancel={() => setAction(undefined)} onConfirm={() => void applyAction()} />
  </div>;
}
