
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export type DirectoryProfileImage = {
  url: string;
  alt: string;
  title?: string;
};

export type DirectoryProfile = {
  id: string;
  name: string;
  slug: string;
  age: number;
  adTitle?: string;
  category: string;
  city: string;
  citySlug: string;
  state: string;
  stateSlug: string;
  languages: readonly string[];
  nationality?: string;
  gender?: string;
  ethnicity?: string;
  hairColor?: string;
  eyeColor?: string;
  weightKg?: number;
  heightCm?: number;
  bodyType?: string;
  bust?: string;
  attentionTo?: string;
  placeOfService?: string;
  availabilitySlots?: readonly string[];
  shortBio: string;
  fullBio: string;
  availability?: string;
  pricingNotes?: string;
  contactPhone?: string;
  contactWhatsapp?: string;
  contactTelegram?: string;
  contactEmail?: string;
  image: string;
  imageAlt: string;
  images: readonly DirectoryProfileImage[];
  videoUrl?: string;
  services: readonly string[];
  isDemo: boolean;
  publishedAt?: string;
  updatedAt?: string;
};

type ApiProfile = {
  id: string;
  displayName: string;
  slug: string;
  age: number;
  adTitle?: string;
  nationality?: string;
  gender?: string;
  ethnicity?: string;
  hairColor?: string;
  eyeColor?: string;
  weightKg?: number;
  heightCm?: number;
  bodyType?: string;
  bust?: string;
  attentionTo?: string;
  placeOfService?: string;
  availabilitySlots?: string[];
  languages: string[];
  shortIntro: string;
  subcategory?: string;
  fullBio?: string;
  availability?: string;
  pricingNotes?: string;
  contactPhone?: string;
  contactWhatsapp?: string;
  contactTelegram?: string;
  contactEmail?: string;
  publishedAt?: string;
  updatedAt?: string;
  categories: { category: { name: string; slug: string } }[];
  services: { service: { name: string; slug: string } }[];
  locations: {
    city: {
      name: string;
      slug: string;
      state: {
        name: string;
        slug: string;
        country?: { name: string; slug: string; code: string };
      };
    };
  }[];
  media: {
    role: string;
    media: { secureUrl: string; altText: string; title?: string; resourceType: string };
  }[];
};

export type DirectoryState = {
  id?: string;
  name: string;
  slug: string;
  type?: string;
  summary?: string;
  description?: string;
  cities: readonly { id?: string; name: string; slug: string; description?: string }[];
};

export type DirectoryOptions = {
  countries: {
    id: string;
    name: string;
    code: string;
    slug: string;
    states: DirectoryState[];
  }[];
  categories: { id: string; name: string; slug: string; description?: string; imageUrl?: string }[];
  subcategories?: { id: string; name: string; slug: string; parentId: string }[];
  services: { id: string; name: string; slug: string }[];
};

async function publicApi<T>(path: string, fresh = false): Promise<T | null> {
  try {
    const response = await fetch(
      `${apiUrl}${path}`,
      fresh ? { cache: "no-store" } : { next: { revalidate: 60 } },
    );
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function fromApi(profile: ApiProfile): DirectoryProfile | null {
  const location = profile.locations[0]?.city;
  const images = profile.media
    .filter((item) => item.media.resourceType === "IMAGE")
    .slice(0, 5)
    .map((item) => ({
      url: item.media.secureUrl,
      alt: item.media.altText,
      title: item.media.title,
    }));
  if (!location || !images[0]) return null;
  return {
    id: profile.id,
    name: profile.displayName,
    slug: profile.slug,
    age: profile.age,
    adTitle: profile.adTitle,
    category: profile.categories[0]?.category.name ?? "Independent",
    city: location.name,
    citySlug: location.slug,
    state: location.state.name,
    stateSlug: location.state.slug,
    languages: profile.languages,
    nationality: profile.nationality,
    gender: profile.gender,
    ethnicity: profile.ethnicity,
    hairColor: profile.hairColor,
    eyeColor: profile.eyeColor,
    weightKg: profile.weightKg,
    heightCm: profile.heightCm,
    bodyType: profile.bodyType,
    bust: profile.bust,
    attentionTo: profile.attentionTo,
    placeOfService: profile.placeOfService,
    availabilitySlots: profile.availabilitySlots,
    shortBio: profile.shortIntro,
    fullBio: profile.fullBio ?? profile.shortIntro,
    availability: profile.availability,
    pricingNotes: profile.pricingNotes,
    contactPhone: profile.contactPhone,
    contactWhatsapp: profile.contactWhatsapp,
    contactTelegram: profile.contactTelegram,
    contactEmail: profile.contactEmail,
    image: images[0].url,
    imageAlt: images[0].alt,
    images,
    videoUrl: profile.media.find((item) => item.media.resourceType === "VIDEO")?.media.secureUrl,
    services: profile.services.map((item) => item.service.name),
    isDemo: false,
    publishedAt: profile.publishedAt,
    updatedAt: profile.updatedAt,
  };
}

export async function getDirectoryProfiles(filters?: {
  q?: string;
  country?: string;
  state?: string;
  city?: string;
  area?: string;
  category?: string;
  subcategory?: string;
  service?: string;
  gender?: string;
  ethnicity?: string;
  nationality?: string;
  bust?: string;
  hair?: string;
  bodyType?: string;
  attentionTo?: string;
  placeOfService?: string;
}) {
  const search = new URLSearchParams();
  Object.entries(filters ?? {}).forEach(([key, value]) => key !== "subcategory" && value && search.set(key, value));
  // Moderated listings must become visible as soon as an administrator approves
  // them. Keeping this request out of Next's data cache also makes removals and
  // rejection changes take effect immediately on every directory page.
const profiles = await publicApi<ApiProfile[]>(
  `/public/profiles?${search.toString()}`,
  true
);

if (!profiles) {
  return [];
}

return profiles
  .filter((profile) => !filters?.subcategory || profile.subcategory === filters.subcategory)
  .map(fromApi)
  .filter(
    (profile): profile is DirectoryProfile =>
      Boolean(profile)
  );
}

export async function getDirectoryOptions() {
  return publicApi<DirectoryOptions>("/public/ad-options", true);
}

export type CategoryLocations = {
  category: { id: string; name: string; slug: string; description: string; imageUrl?: string };
  cities: {
    name: string;
    slug: string;
    state: { name: string; slug: string; country: { name: string; slug: string } };
  }[];
};

export async function getCategoryLocations(slug: string) {
  return publicApi<CategoryLocations>(
    `/public/categories/${encodeURIComponent(slug)}/locations`,
    true,
  );
}

export async function getDirectoryProfile(
  slug: string
): Promise<DirectoryProfile | null> {
  const profile = await publicApi<ApiProfile>(
    `/public/profiles/${encodeURIComponent(slug)}`,
    true
  );

  if (!profile) {
    return null;
  }

  return fromApi(profile);
}

export async function getHomeBanner() {
  const settings = await publicApi<Record<string, unknown>>("/public/site", true);
  const value = settings?.["home.banner"];
  const content = settings?.["home.banner.content"] as { title?: unknown; href?: unknown } | undefined;
  let image: string | undefined;
  if (typeof value === "string") {
    try {
      const url = new URL(value);
      if (["https:", "http:"].includes(url.protocol) && url.pathname.startsWith("/api/v1/public/media/")) image = value;
    } catch { /* Use the bundled image. */ }
  }
  const href = typeof content?.href === "string" && /^\/(?![\/\\])[^\\\s]*$/.test(content.href) ? content.href : "/profiles";
  const title = typeof content?.title === "string" && content.title.trim() ? content.title.trim().slice(0, 120) : "Verified Call Girls & Escorts in India";
  const editor = settings?.["home.editor"] as { rows?: unknown[]; visibility?: Record<string, unknown> } | undefined;
  const rows = Array.isArray(editor?.rows) ? editor.rows : [];
  function rowSettings(id: string) {
    const row = rows.find((item) => item && typeof item === "object" && "id" in item && item.id === id) as
      { image?: unknown; title?: unknown; href?: unknown; visible?: unknown; newTab?: unknown; position?: unknown } | undefined;
    const target = typeof row?.href === "string" ? row.href : undefined;
    const safeLink = target === "" || (target && (/^\/(?![\/\\])[^\\\s]*$/.test(target) || /^https:\/\/[^\s\\]+$/i.test(target))) ? target : undefined;
    return {
      href: safeLink,
      title: typeof row?.title === "string" && row.title.trim() ? row.title.trim().slice(0, 120) : undefined,
      image: typeof row?.image === "string" && /^https?:\/\/[^\s/]+\/api\/v1\/public\/media\/[\w-]+$/.test(row.image) ? row.image : undefined,
      visible: row?.visible !== false,
      newTab: row?.newTab === true,
      position: row?.position,
    };
  }
  const hero = rowSettings("hero");
  return { image: hero.visible ? image ?? "/images/home-hero-banner.webp" : undefined, href: hero.href ?? href, title: hero.title ?? title, newTab: hero.newTab, rowSettings, extraTrending: rows.flatMap((item) => item && typeof item === "object" && "id" in item && typeof item.id === "string" && /^trending-[a-f0-9-]{36}$/.test(item.id) ? [item.id] : []).slice(0, 30), sectionVisible: (name: string) => editor?.visibility?.[name] !== false };
}

export async function getIndexableCategories() {
  return await publicApi<{ slug: string }[]>("/public/categories", true) ?? [];
}

export async function getDirectoryLocations() {
  return publicApi<DirectoryState[]>("/public/locations", true);
}

export async function getDirectoryLocation(stateSlug: string, citySlug?: string) {
  const path = citySlug
    ? `/public/locations/${encodeURIComponent(stateSlug)}/${encodeURIComponent(citySlug)}`
    : `/public/locations/${encodeURIComponent(stateSlug)}`;
  return publicApi<DirectoryState>(path, true);
}
export type SitemapProfile = {
  id: string;
  slug: string;
  updatedAt?: string;
  locations: { state: string; city: string }[];
  categories: string[];
  subcategory?: string;
};

export async function getProfilesForSitemap(): Promise<SitemapProfile[]> {
  const profiles = await publicApi<ApiProfile[]>(
    "/public/profiles",
    true
  );

  if (!profiles) {
    return [];
  }

  return profiles
    .filter(
      (profile) =>
        typeof profile.slug === "string" &&
        profile.slug.trim().length > 0
    )
    .map((profile) => ({
      id: profile.id,
      slug: profile.slug,
      updatedAt: profile.updatedAt ?? profile.publishedAt,
      locations: profile.locations.map(({ city }) => ({ state: city.state.slug, city: city.slug })),
      categories: profile.categories.map(({ category }) => category.slug),
      subcategory: profile.subcategory,
    }));
}
