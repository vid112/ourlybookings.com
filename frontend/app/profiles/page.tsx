import { pageMetadata } from "@/lib/page-seo";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { IndiaBrowseFields } from "@/components/india-location-fields";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ProfileListItem } from "@/components/profile-list-item";
import { getDirectoryOptions, getDirectoryProfiles } from "@/lib/directory";
import { resolveDirectoryRoute } from "@/lib/directory-routes";
import { siteConfig } from "@/lib/site";

const defaultMetadata: Metadata = {
  title: "Independent Profiles Worldwide",
  description:
    "Browse adult advertisements by country, region, city, category and profile filters.",
  alternates: { canonical: "/profiles" },
};

export function generateMetadata() {
  return pageMetadata("/profiles", defaultMetadata);
}

type Filters = {
  q?: string;
  country?: string;
  state?: string;
  city?: string;
  area?: string;
  category?: string;
  service?: string;
  gender?: string;
  ethnicity?: string;
  nationality?: string;
  bust?: string;
  hair?: string;
  bodyType?: string;
  attentionTo?: string;
  placeOfService?: string;
};

export default async function ProfilesPage({ searchParams }: { searchParams: Promise<Filters> }) {
  const filters = await searchParams;
  const options = await getDirectoryOptions();
  const segments = [filters.state, filters.city, filters.category].filter((value): value is string => Boolean(value));
  const directoryFilters = ["country", "state", "city", "category"];
  if (options && segments.length > 0 && (!filters.country || filters.country === "india") &&
      Object.entries(filters).every(([key, value]) => !value || (typeof value === "string" && directoryFilters.includes(key)))) {
    const route = resolveDirectoryRoute(segments, options);
    if (route && route.filters.city === (filters.city || undefined) &&
        route.filters.state === (filters.state || undefined) &&
        route.filters.category === (filters.category || undefined)) {
      redirect(route.canonical);
    }
  }
  const profiles = await getDirectoryProfiles(filters);
  const states = options?.countries.find((country) => country.slug === "india")?.states ?? [];
  const hasFilters = Object.entries(filters).some(([key, value]) => key !== "country" && Boolean(value));

  return (
    <div className="section-space">
      <div className="site-container">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Profiles" }]} />
        <div className="max-w-4xl">
          <h1 className="text-balance font-display text-5xl font-bold tracking-[-0.055em] sm:text-6xl">
            All independent posts
          </h1>
          <p className="mt-6 text-lg leading-8 text-muted">
            Search and scroll through every approved listing by country, city and category. Every
            public record has completed the admin moderation workflow.
          </p>
        </div>
        <form
          className="surface-border mt-12 grid gap-3 rounded-[20px] bg-surface p-4 md:grid-cols-2 xl:grid-cols-[1.2fr_1fr_1fr_1fr_auto]"
          action="/profiles"
        >
          <input
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder="Name or keyword"
            className={filterClass}
          />
          <IndiaBrowseFields key={`${filters.state ?? ""}/${filters.city ?? ""}`} states={states}
            initialState={filters.state} initialCity={filters.city} className={filterClass} />
          <select name="category" defaultValue={filters.category ?? ""} className={filterClass}>
            <option value="">All categories</option>
            {options?.categories.map((category) => (
              <option key={category.id} value={category.slug}>
                {category.name}
              </option>
            ))}
          </select>
          <button type="submit" className="brand-gradient min-h-12 rounded-xl px-6 font-bold">
            Search
          </button>
        </form>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-muted">
            Showing {profiles.length} published {profiles.length === 1 ? "profile" : "profiles"}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            {hasFilters ? (
              <Link href="/profiles" className="text-sm font-bold text-brand">
                Clear filters
              </Link>
            ) : null}
            <Link href={siteConfig.adminUrl} className="text-sm font-bold text-brand">
              Admin Login
            </Link>
          </div>
        </div>
        {profiles.length ? (
          <section className="mt-8 space-y-4 sm:space-y-5">
            {profiles.map((profile) => (
              <ProfileListItem key={profile.id} profile={profile} />
            ))}
          </section>
        ) : (
          <div className="mt-8 rounded-[24px] border border-dashed border-white/15 p-10 text-center text-muted">
            {hasFilters ? (
              <p>No published profiles match these filters yet.</p>
            ) : (
              <>
                <p>No approved profiles have been published yet.</p>
                <p className="mt-2">
                  Submitted a listing? Check its review status in{" "}
                  <Link href="/account?view=posts" className="font-semibold text-brand">
                    My Posts
                  </Link>
                  .
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const filterClass =
  "min-h-12 rounded-xl border border-white/12 bg-surface-2 px-4 text-paper disabled:opacity-45";
