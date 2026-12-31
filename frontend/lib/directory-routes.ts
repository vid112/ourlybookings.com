import { cache } from "react";
import { getDirectoryOptions, type DirectoryOptions } from "./directory";

const reserved = new Set([
  "18-plus", "about", "account", "anti-trafficking", "api", "blog", "categories",
  "consent-takedown", "contact", "content-policy", "disclaimer", "gallery", "help",
  "india", "login", "post-ad", "privacy", "profile", "profiles", "rates",
  "report-content", "safety", "services", "signup", "terms",
]);

export const directoryOptions = cache(getDirectoryOptions);

export function resolveDirectoryRoute(segments: string[], options: DirectoryOptions) {
  const [first, second] = segments;
  if (!first || reserved.has(first) || segments.length > 4) return null;
  const states = options.countries.find((country) => country.code === "IN")?.states ?? [];
  const state = states.find(({ slug }) => slug === first);
  const scopedCity = state?.cities.find(({ slug }) => slug === second);
  const cityStates = state ? [] : states.filter(({ cities }) => cities.some(({ slug }) => slug === first));
  const city = scopedCity ?? cityStates[0]?.cities.find(({ slug }) => slug === first);
  const locationLength = scopedCity ? 2 : state || city ? 1 : 0;
  const [categorySlug, subcategorySlug, ...extra] = segments.slice(locationLength);
  const category = options.categories.find(({ slug }) => slug === categorySlug);
  const children = (options.subcategories ?? []).filter(({ parentId }) => parentId === category?.id);
  const subcategory = children.find(({ slug }) => slug === subcategorySlug);
  if (extra.length || (categorySlug && !category) || (subcategorySlug && !subcategory)) return null;

  const path = `/${segments.join("/")}`;
  const uniqueCityState = cityStates.length === 1 ? cityStates[0] : undefined;
  const canonical = uniqueCityState ? `/${uniqueCityState.slug}${path}` : path;
  const location = city?.name ?? state?.name;
  const listing = subcategory?.name ?? category?.name ?? "Independent profiles";
  return {
    path, canonical, state, city, category, subcategory, children,
    locationPath: locationLength ? `/${segments.slice(0, locationLength).join("/")}` : "",
    filters: { country: "india", state: state?.slug, city: city?.slug, category: category?.slug },
    title: location ? `${listing} in ${location}` : listing,
  };
}

export type DirectoryRoute = NonNullable<ReturnType<typeof resolveDirectoryRoute>>;

export const getDirectoryRoute = cache(async (path: string) => {
  const options = await directoryOptions();
  return options ? resolveDirectoryRoute(path.slice(1).split("/"), options) : null;
});
