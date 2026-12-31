import { noindexWebsitePaths } from "@/lib/page-seo";
import type { MetadataRoute } from "next";

import { getDirectoryOptions, getProfilesForSitemap } from "@/lib/directory";
import { resolveDirectoryRoute } from "@/lib/directory-routes";
import { profilePath } from "@/lib/profile-path";
import { absoluteUrl } from "@/lib/site";
import { getBlogPosts } from "@/lib/blog";

export const revalidate = 3600;

const staticRoutes = [
  "/",
  "/profiles",
  "/india",
  "/services",
  "/gallery",
  "/rates",
  "/about",
  "/blog",
  "/contact",
  "/safety",
  "/terms",
  "/privacy",
  "/content-policy",
  "/disclaimer",
  "/anti-trafficking",
  "/consent-takedown",
  "/18-plus",
  "/help",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [profiles, blogPosts, options, excluded] = await Promise.all([
    getProfilesForSitemap(),
    getBlogPosts(),
    getDirectoryOptions(),
    noindexWebsitePaths(),
  ]);

  const currentDate = new Date();

  // Core Static Pages
  const staticPages: MetadataRoute.Sitemap = staticRoutes.map((route) => ({
    url: absoluteUrl(route),
    lastModified: currentDate,
    changeFrequency: route === "/" ? "daily" : "monthly",
    priority: route === "/" ? 1.0 : 0.6,
  }));

  const states = options?.countries.find((country) => country.code === "IN")?.states ?? [];
  const directorySegments = [
    ...states.flatMap((state) => [[state.slug], ...state.cities.map((city) => [state.slug, city.slug])]),
    ...(options?.categories ?? []).flatMap((category) => [
      [category.slug],
      ...(options?.subcategories ?? []).filter((child) => child.parentId === category.id)
        .map((child) => [category.slug, child.slug]),
    ]),
  ];
  const directoryPaths = new Set<string>();
  if (options) {
    const addPath = (segments: string[]) => {
      const route = resolveDirectoryRoute(segments, options);
      if (route) directoryPaths.add(route.canonical);
    };
    for (const segments of directorySegments) addPath(segments);
    const categoryBySlug = new Map(options.categories.map((category) => [category.slug, category]));
    for (const profile of profiles) {
      for (const { state, city } of profile.locations) {
        addPath([city]);
        for (const slug of profile.categories) {
          const category = categoryBySlug.get(slug);
          if (!category) continue;
          const child = options.subcategories?.find(({ parentId, name }) =>
            parentId === category.id && name === profile.subcategory);
          for (const location of [[state], [city], [state, city]]) {
            addPath([...location, slug]);
            if (child) addPath([...location, slug, child.slug]);
          }
        }
      }
    }
  }

  // Individual Profiles
  const profilePages: MetadataRoute.Sitemap = profiles.map((profile) => ({
    url: absoluteUrl(profilePath(profile)),
    lastModified: profile.updatedAt ? new Date(profile.updatedAt) : currentDate,
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  // SEO Blog Posts
  const blogPages: MetadataRoute.Sitemap = blogPosts.map((post) => ({
    url: absoluteUrl(`/blog/${post.slug}`),
    lastModified: post.publishedAt ? new Date(post.publishedAt) : currentDate,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  return [
    ...staticPages,
    ...Array.from(directoryPaths, (path) => ({ url: absoluteUrl(path) })),
    ...profilePages,
    ...blogPages,
  ].filter((entry) => !excluded.has(decodeURIComponent(new URL(entry.url).pathname)));
}
