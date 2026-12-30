import Link from "next/link";
import { AdminCampaigns, type Campaign } from "@/components/admin-campaigns";
import { AdminPosts, type PostsWorkspaceData } from "@/components/admin-posts";
import { notFound } from "next/navigation";
import { AdminModule } from "@/components/admin-module";
import { adminApi } from "@/lib/api";

const modules = [
  "profiles",
  "campaigns",
  "payments",
  "users",
  "categories",
  "blog",
  "locations",
  "seo",
  "leads",
  "analytics",
  "settings",
] as const;
type ModuleName = (typeof modules)[number];

const moduleCopy: Record<Exclude<ModuleName, "campaigns">, { title: string; description: string }> = {
  payments: { title: "Payments", description: "Review submitted payment proofs and promotion payment status." },
  profiles: {
    title: "Posts",
    description: "Create, review, publish and archive profiles with verification safeguards.",
  },
  users: {
    title: "Users",
    description:
      "See every registered user, verification state, login activity and advertisement they own.",
  },
  categories: {
    title: "Categories",
    description:
      "Manage the categories and subcategories available in Post Ad.",
  },
  blog: {
    title: "Blogs",
    description: "Create, edit, publish and manage website blogs from one place.",
  },
  locations: {
    title: "Locations",
    description: "Manage Indian states, union territories, cities and user requests.",
  },
  seo: {
    title: "SEO centre",
    description: "Review metadata, redirects and images that still need useful alternative text.",
  },
  leads: {
    title: "Leads and reports",
    description: "Triage enquiries and safety reports without exposing them on the public site.",
  },
  analytics: {
    title: "Reports",
    description: "Review privacy-conscious events collected during the last 30 days.",
  },
  settings: {
    title: "Settings",
    description: "Manage public brand and site configuration stored by the API.",
  },
};

async function loadData(module: Exclude<ModuleName, "campaigns">, postView?: string, postId?: string) {
  if (module === "profiles" || module === "payments") {
    const [profiles, locations] = await Promise.all([
      module === "profiles" && postView === "new" ? Promise.resolve([]) : adminApi("/admin/profiles" + (postId ? "?id=" + encodeURIComponent(postId) : "")),
      adminApi("/admin/locations"),
    ]);
    const items = profiles as { promotionPlan?: string; paymentProofUrl?: string; paymentStatus: string }[] | null;
    const selected = module === "payments" ? items?.filter((item) => item.paymentProofUrl || item.paymentStatus === "PENDING" || item.paymentStatus === "VERIFIED")
      : items;
    return profiles === null ? null : { profiles: selected, locations };
  }
  if (module === "leads") {
    const [leads, reports] = await Promise.all([
      adminApi("/admin/leads"),
      adminApi("/admin/content-reports"),
    ]);
    return { leads, reports };
  }
  const paths: Record<Exclude<ModuleName, "profiles" | "leads" | "campaigns" | "payments">, string> = {
    users: "/admin/users",
    categories: "/admin/categories",
    blog: "/admin/blog",
    locations: "/admin/locations",
    seo: "/admin/seo",
    analytics: "/admin/analytics/summary",
    settings: "/admin/settings",
  };
  return adminApi(paths[module]);
}

export function generateStaticParams() {
  return modules.map((module) => ({ module }));
}

export default async function ModulePage({ params, searchParams }: { params: Promise<{ module: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { module: requestedModule } = await params;
  if (!modules.includes(requestedModule as ModuleName)) notFound();
  const moduleName = requestedModule as ModuleName;
  const query = await searchParams;
  if (moduleName === "campaigns") {
    const posts = await adminApi<Campaign[]>("/admin/profiles");
    return <AdminCampaigns posts={posts?.filter((post) => post.promotionPlan) ?? null} />;
  }
  if (moduleName === "profiles" && query.view !== "new" && query.view !== "manage") {
    const keys = ["status", "category", "city", "owner", "from", "to", "q", "page", "size"];
    const filters = Object.fromEntries(keys.flatMap((key) => typeof query[key] === "string" ? [[key, query[key]]] : []));
    const params = new URLSearchParams(filters);
    const workspace = await adminApi<PostsWorkspaceData>("/admin/posts/workspace?" + params);
    return <AdminPosts key={params.toString()} data={workspace} filters={filters} />;
  }
  const data = await loadData(moduleName, query.view, moduleName === "profiles" ? query.id : undefined);
  if (moduleName === "categories") return <AdminModule module="categories" initialData={data} categoryView={query.view} categoryParent={query.parent} />;
  const copy = moduleCopy[moduleName];
  const title = moduleName === "profiles" ? (query.view === "new" ? "Add Post" : "Manage Post") : moduleName === "blog" ? query.view === "new" ? "New Blog" : query.view === "edit" ? "Edit Blog" : "Blogs" : copy.title;
  return (
    <>
      {moduleName === "profiles" && <Link href="/profiles" className="text-sm font-semibold text-brand">Back to Posts</Link>}
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 className="mt-3 text-4xl font-bold tracking-[-0.05em]">{title}</h1>
          <p className="mt-4 max-w-3xl text-lg leading-8 text-muted">{copy.description}</p>
        </div>
        <span
          className={`rounded-full border px-4 py-2 text-sm font-bold ${
            data === null
              ? "border-red-400/35 bg-red-400/10 text-red-200"
              : "border-emerald-400/35 bg-emerald-400/10 text-emerald-200"
          }`}
        >
          {data === null ? "API unavailable" : "API connected"}
        </span>
      </div>
      <AdminModule module={moduleName === "payments" ? "profiles" : moduleName} initialData={data} blogView={query.view} blogId={query.id} />
    </>
  );
}

export const dynamicParams = false;
