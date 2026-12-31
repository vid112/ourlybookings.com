import Link from "next/link";
import { Breadcrumbs } from "@/components/breadcrumbs";
import { ProfileListItem } from "@/components/profile-list-item";
import { getDirectoryProfiles } from "@/lib/directory";
import { directoryOptions, getDirectoryRoute, resolveDirectoryRoute, type DirectoryRoute } from "@/lib/directory-routes";
import { pageMetadata } from "@/lib/page-seo";

export function directoryMetadata(route: DirectoryRoute) {
  return pageMetadata(route.canonical, {
    title: route.title,
    description: `Browse published listings for ${route.title} on OurlyBookings.`,
    alternates: { canonical: route.canonical },
  });
}

export async function DirectoryLanding({ route }: { route: DirectoryRoute }) {
  const [options, profiles] = await Promise.all([
    directoryOptions(),
    getDirectoryProfiles({ ...route.filters, subcategory: route.subcategory?.name }),
  ]);
  const { state, city, category, subcategory, locationPath } = route;
  const categoryPath = category ? `${locationPath}/${category.slug}` : "";
  const categorySuffix = category ? `/${category.slug}${subcategory ? `/${subcategory.slug}` : ""}` : "";
  const links = [
    ...(state && !city ? state.cities.map((item) => ({
      href: `/${state.slug}/${item.slug}${categorySuffix}`,
      label: item.name,
    })) : []),
    ...(category
      ? route.children.map((child) => ({ href: `${categoryPath}/${child.slug}`, label: child.name }))
      : (options?.categories ?? []).flatMap((item) => {
          const href = `${locationPath}/${item.slug}`;
          const destination = options && resolveDirectoryRoute(href.slice(1).split("/"), options);
          return destination?.category?.id === item.id ? [{ href, label: item.name }] : [];
        })),
  ].filter(({ href }) => href !== route.path);
  const parentPath = route.path.slice(0, route.path.lastIndexOf("/"));
  const parent = parentPath ? await getDirectoryRoute(parentPath) : null;
  return (
    <div className="section-space">
      <div className="site-container">
        <Breadcrumbs items={[
          { label: "Home", href: "/" },
          { label: "Profiles", href: "/profiles" },
          ...(parent ? [{ label: parent.title, href: parent.path }] : []),
          { label: route.title },
        ]} />
        <h1 className="text-balance font-display text-4xl font-bold tracking-[-0.055em] sm:text-6xl">{route.title}</h1>
        {links.length > 0 && (
          <nav aria-label="Related directory pages" className="mt-6 flex flex-wrap gap-2">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className="surface-border rounded-full bg-surface px-4 py-2 text-sm hover:text-brand">
                {link.label}
              </Link>
            ))}
          </nav>
        )}
        {profiles.length ? (
          <section className="mt-8 space-y-4 sm:space-y-5">
            {profiles.map((profile) => <ProfileListItem key={profile.id} profile={profile} />)}
          </section>
        ) : (
          <p className="mt-8 rounded-[24px] border border-dashed border-white/15 p-8 text-center text-muted">
            No published profiles match this page yet.
          </p>
        )}
      </div>
    </div>
  );
}
