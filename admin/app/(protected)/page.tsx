import { AlertTriangle, BarChart3, FileText, UsersRound } from "lucide-react";
import Link from "next/link";
import { adminApi } from "@/lib/api";

type Summary = {
  users: number;
  profiles: number;
  newLeads: number;
  openReports: number;
  eventsLast24Hours: number;
};
export default async function DashboardPage() {
  const [data, posts] = await Promise.all([
    adminApi<Summary>("/admin/dashboard"),
    adminApi<{ id: string; displayName: string; moderationStatus: string; paymentStatus: string; updatedAt: string;
      owner?: { displayName: string; email: string } }[]>("/admin/profiles"),
  ]);
  const pending = (posts || []).filter((post) => post.moderationStatus === "PENDING").slice(0, 6);
  const cards = [
    [UsersRound, "Registered users", data?.users ?? "—"],
    [UsersRound, "Profiles", data?.profiles ?? "—"],
    [FileText, "New leads", data?.newLeads ?? "—"],
    [AlertTriangle, "Open reports", data?.openReports ?? "—"],
    [BarChart3, "Events / 24h", data?.eventsLast24Hours ?? "—"],
  ] as const;
  return (
    <>
      <p className="text-sm font-bold uppercase tracking-[0.16em] text-brand">Operations</p>
      <h1 className="mt-3 text-4xl font-bold tracking-[-0.05em]">Admin Overview</h1>
      <p className="mt-4 text-muted">
        Manage posts, users, media and website content from one place.
      </p>
      {!data ? (
        <div className="mt-8 rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-200">
          API data is unavailable. Start the API and database to load live metrics.
        </div>
      ) : null}
      <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([Icon, label, value]) => (
          <article key={label} className="rounded-[20px] border border-white/12 bg-surface p-6">
            <Icon className="text-brand" />
            <p className="mt-8 text-sm text-muted">{label}</p>
            <p className="mt-2 text-4xl font-bold">{value}</p>
          </article>
        ))}
      </div>
      <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(240px,1fr)]">
        <section className="overflow-hidden rounded-xl border border-white/10 bg-surface">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 p-5">
            <h2 className="text-xl font-bold">Posts awaiting approval</h2><Link href="/profiles" className="text-sm font-semibold text-brand">View all posts</Link>
          </div>
          <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead><tr><th>Post</th><th>Submitted by</th><th>Payment</th><th>Updated</th><th>Action</th></tr></thead>
            <tbody>{pending.map((post) => <tr key={post.id}>
              <td className="font-semibold">{post.displayName}</td>
              <td>{post.owner?.displayName || "Unassigned"}<p className="text-xs text-muted">{post.owner?.email}</p></td>
              <td>{post.paymentStatus}</td><td>{new Date(post.updatedAt).toLocaleDateString()}</td>
              <td><Link href="/profiles" className="text-brand">Review</Link></td>
            </tr>)}</tbody>
          </table></div>
          {posts && !pending.length ? <p className="p-8 text-center text-muted">No posts awaiting approval.</p> : null}
          {!posts ? <p className="p-6 text-muted">Posts could not be loaded.</p> : null}
        </section>
        <section className="rounded-xl border border-white/10 bg-surface p-5">
          <h2 className="text-xl font-bold">Quick actions</h2>
          <div className="mt-4 grid gap-3">
            {([["Review posts", "/profiles"], ["Manage users", "/users"],
              ["Edit site content", "/blog"], ["Site settings", "/settings"]] as const).map(([label, href]) =>
              <Link key={href} href={href} className="rounded-lg border border-white/10 p-3 text-sm font-semibold hover:text-brand">{label}</Link>)}
          </div>
        </section>
      </div>
    </>
  );
}
