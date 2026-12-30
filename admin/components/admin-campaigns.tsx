"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, BarChart3, Bell, CalendarDays, Check, Clock, CreditCard, Crown, Eye, FileText, Filter, Mail, MapPin, Megaphone, MessageSquare, Search, Trash2, UsersRound, X } from "lucide-react";
import { useState } from "react";
import { paymentProofUrl, request, useAction, type Profile } from "./admin-module";
import { ConfirmAction } from "./post-trash";

export type Campaign = Profile & { createdAt: string };

const isPending = (post: Campaign) => post.moderationStatus === "PENDING" && post.status !== "ARCHIVED";
const isRejected = (post: Campaign) => post.moderationStatus === "REJECTED" && post.status !== "ARCHIVED";

const tabs = [
  { label: "All Profiles", matches: (_: Campaign) => true },
  { label: "Published", matches: (post: Campaign) => post.status === "PUBLISHED" },
  { label: "Pending", matches: isPending },
  { label: "Rejected", matches: isRejected },
  { label: "Archived", matches: (post: Campaign) => post.status === "ARCHIVED" },
];

const card = "rounded-2xl border border-[var(--theme-outline)] bg-surface shadow-sm";
const control = "min-h-10 rounded-xl border border-[var(--theme-outline)] bg-surface px-3 text-sm font-semibold";
const action = "inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-[var(--theme-outline)] px-2 text-sm font-bold hover:border-brand disabled:opacity-50";
const statusBadge = "rounded-full px-2.5 py-1 text-[11px] font-bold";
const greenBadge = "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";

function location(post: Campaign) {
  const city = post.locations[0]?.city;
  return city ? [city.name, city.state?.name].filter(Boolean).join(", ") : "";
}

export function AdminCampaigns({ posts }: { posts: Campaign[] | null }) {
  const [days, setDays] = useState(30);
  const [tab, setTab] = useState(0);
  const [filters, setFilters] = useState({ q: "", city: "", plan: "", payment: "" });
  const dated = (posts ?? []).filter((post) => !days || Date.parse(post.createdAt) >= Date.now() - days * 86400000);
  const query = filters.q.trim().toLowerCase();
  const filtered = dated.filter((post) =>
    (!filters.city || location(post) === filters.city) &&
    (!filters.plan || post.promotionPlan === filters.plan) &&
    (!filters.payment || post.paymentStatus === filters.payment) &&
    [post.displayName, post.adTitle, post.owner?.email, post.owner?.displayName, post.id, post.paymentReference]
      .some((value) => value?.toLowerCase().includes(query)),
  );
  const counts = [
    { label: "Total Profiles", value: dated.length, icon: UsersRound, color: "bg-red-600" },
    { label: "Approved", value: dated.filter((post) => post.moderationStatus === "APPROVED").length, icon: Check, color: "bg-green-600" },
    { label: "Pending", value: dated.filter(isPending).length, icon: Clock, color: "bg-orange-600" },
    { label: "Rejected", value: dated.filter(isRejected).length, icon: X, color: "bg-rose-600" },
    { label: "Paid", value: dated.filter((post) => post.paymentStatus === "PAID").length, icon: CreditCard, color: "bg-violet-600" },
  ];
  const cities = [...new Set(dated.map(location).filter(Boolean))].sort();
  const plans = [...new Set(dated.map((post) => post.promotionPlan).filter(Boolean))].sort();
  const payments = [...new Set(dated.map((post) => post.paymentStatus))].sort();
  const results = tabs[tab] ? filtered.filter(tabs[tab].matches) : filtered;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-brand text-white"><Megaphone size={26} /></span>
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">Ads &amp; Campaigns</h1>
            <p className="text-sm text-muted">Review promotion plans, approval and campaign status for submitted posts.</p>
          </div>
        </div>
        <label className={control + " flex w-full max-w-sm items-center gap-2"}>
          <Search size={19} />
          <input className="min-w-0 flex-1 bg-transparent py-2" aria-label="Search campaigns" placeholder="Search by name, email, ID or reference…" value={filters.q}
            onChange={(event) => setFilters({ ...filters, q: event.target.value })} />
        </label>
      </header>

      {posts === null ? <p role="alert" className={card + " p-5"}>Campaign data could not be loaded. Refresh to try again.</p> : <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
          {counts.map(({ label, value, icon: Icon, color }) => (
            <div key={label} className={card + " flex min-w-0 items-center gap-3 p-3 sm:p-4"}>
              <span className={color + " grid size-11 shrink-0 place-items-center rounded-2xl text-white"}><Icon size={23} /></span>
              <div><p className="text-2xl font-extrabold leading-none">{value}</p><p className="mt-1 text-sm text-muted">{label}</p></div>
            </div>
          ))}
          <label className={card + " flex items-center gap-2 p-3"}>
            <CalendarDays size={20} className="shrink-0 text-brand" />
            <select className={control + " min-w-0 flex-1"} aria-label="Campaign date range" value={days} onChange={(event) => setDays(Number(event.target.value))}>
              <option value={30}>Last 30 Days</option><option value={7}>Last 7 Days</option><option value={90}>Last 90 Days</option><option value={0}>All Time</option>
            </select>
          </label>
        </div>

        <div className={card + " flex flex-wrap items-center justify-between gap-3 p-2"}>
          <div role="group" aria-label="Campaign status" className="flex flex-wrap gap-1">
            {tabs.map(({ label, matches }, index) => (
              <button key={label} type="button" aria-pressed={tab === index} onClick={() => setTab(index)}
                className={"rounded-xl px-3 py-2 text-sm font-bold " + (tab === index ? "bg-brand text-white" : "hover:bg-[var(--theme-active)]")}>
                {label} ({filtered.filter(matches).length})
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select className={control} aria-label="Filter by location" value={filters.city} onChange={(event) => setFilters({ ...filters, city: event.target.value })}>
              <option value="">All Locations</option>{cities.map((city) => <option key={city}>{city}</option>)}
            </select>
            <select className={control} aria-label="Filter by plan" value={filters.plan} onChange={(event) => setFilters({ ...filters, plan: event.target.value })}>
              <option value="">Plan: All</option>{plans.map((plan) => <option key={plan}>{plan}</option>)}
            </select>
            <select className={control} aria-label="Filter by payment" value={filters.payment} onChange={(event) => setFilters({ ...filters, payment: event.target.value })}>
              <option value="">Payment: All</option>{payments.map((payment) => <option key={payment}>{payment}</option>)}
            </select>
            <button type="button" className={control + " inline-flex items-center gap-2 border-brand text-brand disabled:opacity-50"} disabled={!Object.values(filters).some(Boolean)}
              onClick={() => setFilters({ q: "", city: "", plan: "", payment: "" })}><Filter size={17} /> Clear filters</button>
          </div>
        </div>

        <div className="space-y-3">
          {results.length ? results.map((post) => <CampaignCard key={post.id} post={post} />)
            : <p className={card + " p-6 text-sm text-muted"}>No campaigns match the selected filters.</p>}
        </div>
      </>}
    </div>
  );
}

function CampaignCard({ post }: { post: Campaign }) {
  const router = useRouter();
  const { pending, message, run } = useAction();
  const endpoint = "/admin/profiles/" + encodeURIComponent(post.id);
  const image = post.media.find(({ media }) => media.resourceType === "IMAGE")?.media;
  const proof = paymentProofUrl(post.paymentProofUrl);

  function rank() {
    const amount = window.prompt("Promotion amount in INR", String(post.promotionAmount));
    if (amount === null) return;
    const priority = window.prompt("Admin priority (higher appears first)", String(post.adminPriority));
    if (priority === null || !priority.trim() || !amount.trim()) return;
    run(() => request(endpoint + "/rank", "PATCH", { promotionAmount: Number(amount), adminPriority: Number(priority) }), "Ranking updated.");
  }

  return (
    <article className={card + " grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-[minmax(0,2.5fr)_minmax(0,1.25fr)_minmax(0,0.95fr)_minmax(0,1.1fr)]"}>
      <div className="flex min-w-0 gap-3 md:col-span-2 xl:col-span-1">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image.secureUrl} alt={image.altText || post.displayName} className="h-36 w-24 shrink-0 rounded-xl object-cover 2xl:w-28" loading="lazy" />
        ) : <div className="h-36 w-24 shrink-0 rounded-xl border border-[var(--theme-outline)]" />}
        <div className="min-w-0 space-y-1.5">
          <Link className="block text-lg font-extrabold leading-tight hover:text-brand" href={{ pathname: "/profiles", query: { view: "manage", id: post.id } }}>{post.displayName}, {post.age}</Link>
          {location(post) && <p className="flex items-start gap-1.5 text-sm text-muted"><MapPin size={16} className="mt-0.5 shrink-0 text-brand" />{location(post)}</p>}
          {post.owner?.email && <p className="flex items-start gap-1.5 break-all text-sm text-muted"><Mail size={16} className="mt-0.5 shrink-0 text-brand" /> Advertiser: {post.owner.email}</p>}
          <div className="flex flex-wrap gap-1">
            <span className={statusBadge + (post.status === "PUBLISHED" ? " " + greenBadge : " bg-slate-500/15")}>{post.status}</span>
            <span className={statusBadge + " bg-blue-500/15"}>{post.verificationStatus}</span>
            <span className={statusBadge + (post.moderationStatus === "APPROVED" ? " " + greenBadge : " bg-amber-500/15")}>{post.moderationStatus.replaceAll("_", " ")}</span>
            <span className={statusBadge + " inline-flex items-center gap-1 bg-slate-500/15"}><CreditCard size={13} /> Payment: {post.paymentStatus}</span>
          </div>
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold"><Crown size={17} className="text-amber-600" /> {post.promotionPlan ?? "No plan"} · ₹{post.promotionAmount} · Priority {post.adminPriority}</p>
        </div>
      </div>

      <div className="min-w-0 space-y-2 border-[var(--theme-outline)] text-sm xl:border-l xl:pl-3">
        <h2 className="flex items-center gap-2 font-extrabold"><CalendarDays size={18} className="text-brand" /> Promotion</h2>
        {post.promotionPlan && <p>{post.promotionDurationDays} days{post.promotionWindow && " · " + post.promotionWindow}</p>}
        {post.paymentReference && <p className="flex items-start gap-2 break-all"><FileText size={16} className="mt-0.5 shrink-0" /><span>Reference: {post.paymentReference}</span></p>}
        {post.moderationMessage && <>
          <p className="flex items-center gap-2 font-semibold"><MessageSquare size={16} /> Message</p>
          <p className={"rounded-lg px-2 py-1.5 " + (post.moderationStatus === "APPROVED" ? greenBadge : "bg-slate-500/15")}>{post.moderationMessage}</p>
        </>}
      </div>

      <div className="flex min-w-0 flex-col items-center gap-2 rounded-xl border border-[var(--theme-outline)] p-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold"><CalendarDays size={16} className="text-brand" /> Payment Proof</h2>
        {proof ? <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={proof} alt="Submitted payment proof" className="h-20 max-w-full rounded-md object-contain" loading="lazy" />
          <a href={proof} target="_blank" rel="noreferrer" className={action + " mt-auto border-brand text-brand"}><Eye size={16} /> Open payment proof</a>
        </> : <p className="my-auto text-center text-sm text-muted">No proof submitted</p>}
      </div>

      <div className="grid content-start gap-1.5 md:col-span-2 md:grid-cols-2 xl:col-span-1 xl:grid-cols-1">
        {post.ownerId && <Link className={action + " border-brand bg-brand text-white"} href={{ pathname: "/notifications", query: { post: post.id } }}><Bell size={16} /> Send notification</Link>}
        <button type="button" className={action} disabled={pending} onClick={rank}><BarChart3 size={16} /> Rank</button>
        <ConfirmAction label="Move to Trash" buttonClassName={action} icon={<Trash2 size={16} />} question={`Move ${post.displayName} to Trash for 30 days?`} action={async () => {
          await request(endpoint, "DELETE");
          window.dispatchEvent(new Event("ourly-trash-change"));
          router.refresh();
        }} />
        {post.status !== "ARCHIVED" && <ConfirmAction label="Archive" buttonClassName={action} icon={<Archive size={16} />} question={`Remove ${post.displayName} from public listings?`} action={async () => {
          await request(endpoint, "PATCH", { status: "ARCHIVED" });
          router.refresh();
        }} />}
        <Link className={action} href={{ pathname: "/profiles", query: { view: "manage", id: post.id } }}>Manage post</Link>
        {message && <p role="status" className="text-sm text-muted">{message}</p>}
      </div>
    </article>
  );
}
