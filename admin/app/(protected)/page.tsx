import {
  ArrowRight, BarChart3, CalendarDays, CircleCheck, Clock3, Eye, FileText, Flag, Folder, GitFork, Layers,
  MapPin, Pencil, Plus, Settings, ShieldCheck, Tag, TriangleAlert, UserRoundPlus, UsersRound, Zap,
} from "lucide-react";
import Link from "next/link";
import { adminApi } from "@/lib/api";
import { DashboardTrashButton } from "@/components/dashboard-trash-button";

const metrics = [
  { key: "users", label: "Total Users", Icon: UsersRound, tone: "red" },
  { key: "posts", label: "Total Posts", Icon: FileText, tone: "purple" },
  { key: "categories", label: "Categories", Icon: Tag, tone: "orange" },
  { key: "subcategories", label: "Subcategories", Icon: GitFork, tone: "blue" },
  { key: "views", label: "Total Views", Icon: Eye, tone: "red" },
] as const;
const activities = [
  { key: "posts", label: "Posts" },
  { key: "views", label: "Views" },
  { key: "users", label: "Users" },
] as const;
const number = new Intl.NumberFormat("en-IN");
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

type Activity = { date: string; posts: number; views: number; users: number };
type Metric = typeof activities[number]["key"];
type Post = {
  id: string;
  slug: string;
  adTitle?: string;
  displayName: string;
  status: string;
  moderationStatus: string;
  createdAt: string;
  owner?: { displayName: string } | null;
  categories: { category: { name: string } }[];
  locations: { city: { name: string } }[];
  media: { media: { secureUrl: string } }[];
};
type Workspace = {
  totals: Record<typeof metrics[number]["key"], number>;
  moderation: { pending: number; openReports: number; attention: number };
  platform: { activeUsers: number; newUsers: number; totalReports: number; resolvedReports: number };
  activity: Activity[];
  recent: Post[];
};
type Search = { days?: string; metric?: string; q?: string };

const format = (value?: number) => value === undefined ? "\u2014" : number.format(value);

function ActivityChart({ rows, metric }: { rows: Activity[]; metric: Metric }) {
  const highest = Math.max(0, ...rows.map((row) => row[metric]));
  const unit = Math.pow(10, Math.floor(Math.log10(Math.max(1, highest))) - 1);
  const step = Math.max(1, Math.ceil(highest / (4 * unit)) * unit);
  const max = step * 4;
  const points = rows.map((row, index) => ({
    x: 47 + index * 610 / Math.max(1, rows.length - 1),
    y: 159 - row[metric] * 145 / max,
    date: row.date,
    count: row[metric],
  }));
  const line = points.map(({ x, y }) => x + "," + y).join(" ");
  const area = "47,159 " + line + " 657,159";
  const tickEvery = Math.ceil(rows.length / 6);
  const visibleTicks = points.filter((_, index) => index % tickEvery === 0 || index === points.length - 1);
  return (
    <svg className="admin-dash-chart" viewBox="0 0 680 190" role="img" aria-label={"Daily " + metric + " activity, " + number.format(rows.reduce((total, row) => total + row[metric], 0)) + " total"}>
      <defs><linearGradient id="admin-dash-chart-fill" x1="0" x2="0" y1="0" y2="1"><stop stopColor="var(--theme-red)" stopOpacity=".27" /><stop offset="100%" stopColor="var(--theme-red)" stopOpacity=".04" /></linearGradient></defs>
      {[0, 1, 2, 3, 4].map((tick) => {
        const y = 159 - tick * 145 / 4;
        return <g key={tick}><line x1="47" x2="657" y1={y} y2={y} stroke="var(--theme-outline)" /><text x="38" y={y + 4} textAnchor="end">{number.format(tick * step)}</text></g>;
      })}
      <polygon points={area} fill="url(#admin-dash-chart-fill)" />
      <polyline points={line} fill="none" stroke="var(--theme-red)" strokeWidth="2.5" strokeLinejoin="round" />
      {points.map(({ x, y, date, count }) => (
        <circle key={date} cx={x} cy={y} r={rows.length > 45 ? 1.8 : 3.2} fill="var(--theme-card)" stroke="var(--theme-red)" strokeWidth="1.5">
          <title>{day.format(new Date(date)) + " " + number.format(count)}</title>
        </circle>
      ))}
      {visibleTicks.map(({ date, x }) => <text key={date} x={x} y="180" textAnchor="middle">{day.format(new Date(date))}</text>)}
    </svg>
  );
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  const days = query.days === "7" || query.days === "90" ? query.days : "30";
  const metric = query.metric === "views" || query.metric === "users" ? query.metric : "posts";
  const search = typeof query.q === "string" ? query.q.trim().slice(0, 100) : "";
  const params = new URLSearchParams({ days });
  if (search) params.set("q", search);
  const data = await adminApi<Workspace>("/admin/dashboard/workspace?" + params.toString());
  const frontend = process.env.NEXT_PUBLIC_FRONTEND_URL || (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "https://ourlybookings.com");
  const moderation = [
    { Icon: Clock3, label: "Pending Review", value: data?.moderation.pending, href: "/profiles?status=pending", tone: "orange" },
    { Icon: Flag, label: "Open Reports", value: data?.moderation.openReports, href: "/leads", tone: "red" },
    { Icon: TriangleAlert, label: "Needs Attention", value: data?.moderation.attention, href: "/profiles?status=changes", tone: "purple" },
  ];
  const quick = [
    { Icon: Folder, label: "Add Category", href: "/categories?view=new" },
    { Icon: MapPin, label: "Add Location", href: "/locations#add-location" },
    { Icon: UsersRound, label: "Manage Users", href: "/users" },
    { Icon: Settings, label: "Site Settings", href: "/settings" },
  ];
  const platform = [
    { Icon: UsersRound, label: "Active Users", value: data?.platform.activeUsers, tone: "green" },
    { Icon: UserRoundPlus, label: "New Users (" + days + " Days)", value: data?.platform.newUsers, tone: "blue" },
    { Icon: Flag, label: "Total Reports", value: data?.platform.totalReports, tone: "red" },
    { Icon: CircleCheck, label: "Resolved Reports", value: data?.platform.resolvedReports, tone: "green" },
  ];
  return (
    <div className="admin-dash">
      <header className="admin-dash-header">
        <div className="admin-dash-heading"><Layers aria-hidden="true" size={38} /><div>
          <h1>Admin Dashboard</h1>
          <p>Manage posts, users, content, promotions and platform settings.</p>
        </div></div>
        <div className="admin-dash-header-actions">
          <form action="/dashboard" className="admin-dash-range">
            <CalendarDays aria-hidden="true" size={17} />
            {search && <input type="hidden" name="q" value={search} />}
            <input type="hidden" name="metric" value={metric} />
            <select aria-label="Activity date range" defaultValue={days} name="days">
              <option value="7">Last 7 Days</option><option value="30">Last 30 Days</option><option value="90">Last 90 Days</option>
            </select>
            <button type="submit">Apply</button>
          </form>
          <Link href="/profiles?view=new#create-post" className="admin-dash-primary"><Plus size={19} />Create Post</Link>
        </div>
      </header>
      {!data && <p role="status" className="admin-dash-error">Dashboard data is temporarily unavailable.</p>}
      <dl className="admin-dash-metrics">
        {metrics.map(({ key, label, Icon, tone }) => <div className="admin-dash-card admin-dash-metric" key={key}>
          <span aria-hidden="true" className="admin-dash-icon" data-tone={tone}><Icon size={25} /></span>
          <div><dt>{label}</dt><dd>{format(data?.totals[key])}</dd></div>
        </div>)}
      </dl>
      <div className="admin-dash-middle">
        <section className="admin-dash-card admin-dash-activity">
          <header className="admin-dash-section-header">
            <h2><BarChart3 size={23} />Post Activity</h2>
            <nav aria-label="Activity metric" className="admin-dash-tabs">
              {activities.map((item) => <Link key={item.key} aria-current={metric === item.key ? "page" : undefined}
                href={"/dashboard?" + new URLSearchParams({ ...Object.fromEntries(params), metric: item.key })}>{item.label}</Link>)}
            </nav>
          </header>
          {data?.activity.length ? <ActivityChart rows={data.activity} metric={metric} /> : <p className="admin-dash-empty">Activity data is unavailable.</p>}
        </section>
        <section className="admin-dash-card">
          <header className="admin-dash-section-header"><h2><ShieldCheck size={23} />Post Moderation</h2></header>
          <div className="admin-dash-moderation">
            {moderation.map(({ Icon, label, value, href, tone }) => <Link key={label} href={href}>
              <span className="admin-dash-icon" data-tone={tone}><Icon size={17} /></span><span>{label}</span><b>{format(value)}</b>
            </Link>)}
          </div>
        </section>
        <section className="admin-dash-card">
          <header className="admin-dash-section-header"><h2><Zap size={23} />Quick Actions</h2></header>
          <div className="admin-dash-quick">
            {quick.map(({ Icon, label, href }) => <Link key={href} href={href}><Icon size={23} />{label}</Link>)}
          </div>
        </section>
      </div>
      <div className="admin-dash-bottom">
        <section className="admin-dash-card admin-dash-recent" id="recent-posts">
          <header className="admin-dash-section-header"><h2><FileText size={23} />{search ? "Post Search Results" : "Recent Posts"}</h2>
            <Link href="/profiles">View All Posts <ArrowRight size={16} /></Link>
          </header>
          {data?.recent.length ? <div className="admin-dash-table-scroll"><table>
            <thead><tr>{["#", "Thumbnail", "Post Title", "Category", "User", "Status", "Posted On", "Actions"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody>{data.recent.map((post, index) => {
              const title = post.adTitle || post.displayName;
              const status = post.moderationStatus === "PENDING" || post.moderationStatus === "REJECTED" ? post.moderationStatus : post.status;
              const image = post.media[0]?.media.secureUrl;
              return <tr key={post.id}>
                <td>{index + 1}</td><td>
                  {/* The thumbnail is an authorized post asset. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {image ? <img src={image} alt="" width={52} height={38} loading="lazy" className="admin-dash-thumbnail" /> : <span className="admin-dash-thumbnail admin-dash-thumbnail-empty"><FileText size={17} /></span>}
                </td>
                <th scope="row"><strong>{title}</strong>{post.locations[0] && <small><MapPin size={13} />{post.locations[0].city.name}</small>}</th>
                <td>{post.categories[0] ? <span className="admin-dash-category">{post.categories[0].category.name}</span> : "\u2014"}</td>
                <td>{post.owner?.displayName ?? "\u2014"}</td>
                <td><span className="admin-dash-status" data-status={status.toLowerCase()}>{status.charAt(0) + status.slice(1).toLowerCase()}</span></td>
                <td className="whitespace-nowrap">{day.format(new Date(post.createdAt))} {new Date(post.createdAt).getUTCFullYear()}</td>
                <td><div className="admin-dash-row-actions">
                  {post.status === "PUBLISHED" && <a href={frontend + "/profiles/" + encodeURIComponent(post.slug)} target="_blank" rel="noreferrer" title="View public post" aria-label={"View " + title}><Eye size={16} /></a>}
                  <Link href={"/profiles?view=manage&id=" + encodeURIComponent(post.id)} title="Manage post" aria-label={"Manage " + title}><Pencil size={16} /></Link>
                  <DashboardTrashButton id={post.id} title={title} />
                </div></td>
              </tr>;
            })}</tbody>
          </table></div> : <p className="admin-dash-empty">{data ? search ? "No posts match your search." : "No posts yet." : "Posts could not be loaded."}</p>}
        </section>
        <section className="admin-dash-card admin-dash-platform">
          <header className="admin-dash-section-header"><h2><BarChart3 size={23} />Platform Overview</h2></header>
          <dl>{platform.map(({ Icon, label, value, tone }) => <div key={label}>
            <span aria-hidden="true" className="admin-dash-icon" data-tone={tone}><Icon size={18} /></span>
            <dt>{label}</dt><dd>{format(value)}</dd>
          </div>)}</dl>
        </section>
      </div>
    </div>
  );
}
