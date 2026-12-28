import type { Metadata } from "next";
import { siteConfig } from "./site";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

type WebsiteSeo = {
  seoTitle: string;
  metaDescription: string;
  canonicalUrl?: string | null;
  robotsIndex: boolean;
  robotsFollow: boolean;
  ogTitle?: string | null;
  ogDescription?: string | null;
};

async function readSeo<T>(endpoint: string): Promise<T | undefined> {
  try {
    const response = await fetch(`${apiUrl}/public/${endpoint}`, {
      cache: "no-store", signal: AbortSignal.timeout(2500),
    });
    if (response.ok) return await response.json() as T;
  } catch {
    // A temporary API failure keeps the route's existing metadata.
  }
}

export async function pageMetadata(path: string, defaults: Metadata): Promise<Metadata> {
  const data = await readSeo<{ seo: WebsiteSeo | null }>(`page-seo?${new URLSearchParams({ path })}`);
  const seo = data?.seo;
  if (!seo) return {
    ...defaults,
    alternates: { canonical: path, ...defaults.alternates },
  };
  const canonical = seo.canonicalUrl || defaults.alternates?.canonical || path;
  const existingRobots = typeof defaults.robots === "object" ? defaults.robots : undefined;
  const socialTitle = seo.ogTitle || seo.seoTitle;
  const socialDescription = seo.ogDescription || seo.metaDescription;

  return {
    ...defaults,
    title: { absolute: seo.seoTitle },
    description: seo.metaDescription,
    alternates: { ...defaults.alternates, canonical },
    robots: {
      ...existingRobots,
      index: existingRobots?.index !== false && seo.robotsIndex,
      follow: existingRobots?.follow !== false && seo.robotsFollow,
    },
    openGraph: {
      siteName: siteConfig.name,
      images: [{ url: "/images/hero-lounge.png", width: 1792, height: 1024 }],
      ...defaults.openGraph,
      title: socialTitle,
      description: socialDescription,
      url: typeof canonical === "string" ? canonical : canonical instanceof URL ? canonical : path,
    },
    twitter: {
      card: "summary_large_image",
      images: defaults.openGraph?.images ? undefined : ["/images/hero-lounge.png"],
      ...defaults.twitter,
      title: socialTitle,
      description: socialDescription,
    },
  };
}

export async function noindexWebsitePaths() {
  const paths = await readSeo<string[]>("page-noindex");
  return new Set(Array.isArray(paths) ? paths : []);
}
