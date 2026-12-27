import { getHomeBanner } from "@/lib/directory";
import { ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { HeroSearch } from "@/components/hero-search";
import { AdPromoPhotos } from "@/components/ad-promo-photos";
import { getDirectoryOptions } from "@/lib/directory";
import { siteConfig } from "@/lib/site";

const previewPortraits = [
  "/trending-preview/portrait-1.png",
  "/trending-preview/portrait-2.png",
  "/trending-preview/portrait-3.png",
  "/trending-preview/portrait-4.png",
  "/images/profile-mumbai.png",
  "/trending-preview/portrait-6.png",
] as const;

const topTenCities = [
  { label: "Mumbai Call Girls", stateSlug: "maharashtra", citySlug: "mumbai" },
  { label: "Delhi Call Girls", stateSlug: "delhi", citySlug: "new-delhi" },
  { label: "Bangalore Call Girls", stateSlug: "karnataka", citySlug: "bengaluru" },
  { label: "Pune Call Girls", stateSlug: "maharashtra", citySlug: "pune" },
  { label: "Chennai Call Girls", stateSlug: "tamil-nadu", citySlug: "chennai" },
  { label: "Hyderabad Call Girls", stateSlug: "telangana", citySlug: "hyderabad" },
  { label: "Kolkata Call Girls", stateSlug: "west-bengal", citySlug: "kolkata" },
  { label: "Jaipur Call Girls", stateSlug: "rajasthan", citySlug: "jaipur" },
  { label: "Goa Call Girls", stateSlug: "goa", citySlug: "north-goa" },
  { label: "Gurgaon", stateSlug: "haryana", citySlug: "gurugram" },
] as const;

const popularLocations = [
  { name: "Mumbai", stateSlug: "maharashtra", citySlug: "mumbai", image: "/popular-locations/mumbai.png" },
  { name: "Bengaluru", stateSlug: "karnataka", citySlug: "bengaluru", image: "/popular-locations/bengaluru.png" },
  { name: "Jaipur", stateSlug: "rajasthan", citySlug: "jaipur", image: "/popular-locations/jaipur.png" },
  { name: "Kolkata", stateSlug: "west-bengal", citySlug: "kolkata", image: "/popular-locations/kolkata.png" },
  { name: "Chennai", stateSlug: "tamil-nadu", citySlug: "chennai", image: "/popular-locations/chennai.png" },
  { name: "Lucknow", stateSlug: "uttar-pradesh", citySlug: "lucknow", image: "/popular-locations/lucknow.png" },
] as const;

export default async function HomePage() {
  const [directoryOptions, homeBanner] = await Promise.all([
    getDirectoryOptions(),
    getHomeBanner(),
  ]);
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: siteConfig.name,
        url: siteConfig.url,
        description: siteConfig.description,
        inLanguage: "en-IN",
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <section className="home-banner-hero relative isolate overflow-hidden border-b border-white/10 md:h-[80vh]">
        <div className="relative aspect-[1783/882] w-full overflow-hidden bg-black md:hidden">
          <Image
            src={homeBanner || "/user-home-banner/home-banner.png"}
            unoptimized={Boolean(homeBanner)}
            alt="Premium Ourly Bookings homepage banner"
            fill
            priority
            sizes="100vw"
            className="object-contain"
          />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(3,4,8,0.84)_0%,rgba(3,4,8,0.58)_38%,rgba(3,4,8,0.04)_72%)]" />
          <div className="absolute inset-y-0 left-0 flex w-[61%] flex-col justify-center px-4 py-3 sm:px-7">
            <p className="mb-1.5 text-[7px] font-extrabold uppercase tracking-[0.18em] text-brand sm:text-[9px]">
              Verified • Private • Independent
            </p>
            <h1 className="home-banner-title text-balance font-display text-[17px] font-bold leading-[1.08] tracking-[-0.05em] min-[420px]:text-xl sm:text-3xl">
              Verified Call Girls & Escorts in India
            </h1>
            <p className="home-banner-copy mt-1.5 max-w-56 text-[8px] leading-[1.45] min-[420px]:text-[9px] sm:mt-2 sm:text-xs">
              Privacy-first adult classifieds and companion discovery across all Indian cities.
            </p>
            <div className="mt-2.5 flex gap-1.5 sm:mt-4 sm:gap-2">
              <Link
                href="/profiles"
                className="brand-gradient rounded-md px-2.5 py-1.5 text-center text-[8px] font-extrabold text-white shadow-lg shadow-brand/20 min-[420px]:text-[9px] sm:rounded-lg sm:px-4 sm:py-2 sm:text-xs"
              >
                Browse Profiles
              </Link>
              <Link
                href="/india"
                className="rounded-md border border-white/35 bg-black/30 px-2.5 py-1.5 text-center text-[8px] font-extrabold text-white backdrop-blur-sm min-[420px]:text-[9px] sm:rounded-lg sm:px-4 sm:py-2 sm:text-xs"
              >
                Explore India
              </Link>
            </div>
          </div>
        </div>
        <Image
          src={homeBanner || "/user-home-banner/home-banner.png"}
            unoptimized={Boolean(homeBanner)}
          alt="Premium Ourly Bookings homepage banner"
          fill
          priority
          sizes="100vw"
          className="-z-10 hidden object-contain object-right md:block"
        />
        <div className="home-mobile-hero relative md:bg-transparent">
          <div className="home-mobile-orb home-mobile-orb-one md:hidden" aria-hidden="true" />
          <div className="home-mobile-orb home-mobile-orb-two md:hidden" aria-hidden="true" />
          <div className="site-container flex items-center py-5 sm:py-8 md:h-[80vh] md:py-8">
            <div className="w-full max-w-3xl">
              <h1 className="home-banner-title hidden max-w-2xl text-balance font-display font-bold leading-[1.08] tracking-[-0.055em] md:block md:text-5xl lg:text-6xl">
                Verified Call Girls & Escorts in India
              </h1>
              <p className="home-banner-copy mt-6 hidden max-w-xl text-lg leading-8 md:block">
                Browse genuine independent profiles, 100% verified photo listings, and direct contact
                for adult companionship and massage services in India.
              </p>
              <div className="mt-8 hidden gap-3 md:flex md:flex-row">
                <Link
                  href="/profiles"
                  className="brand-gradient rounded-xl px-3 py-3.5 text-center text-sm font-bold text-white shadow-xl shadow-brand/20 transition hover:-translate-y-0.5 sm:px-7 sm:py-4 sm:text-base"
                >
                  Browse Profiles
                </Link>
                <Link
                  href="/india"
                  className="rounded-xl border border-brand/60 bg-surface px-3 py-3.5 text-center text-sm font-bold text-paper backdrop-blur transition hover:-translate-y-0.5 hover:bg-brand/10 sm:px-7 sm:py-4 sm:text-base"
                >
                  Explore All Cities
                </Link>
              </div>
              <div className="max-w-3xl md:mt-10">
                <HeroSearch
                  countries={directoryOptions?.countries ?? []}
                  categories={directoryOptions?.categories ?? []}
                />
              </div>
              <p className="home-banner-copy mt-5 flex max-w-xl items-start gap-2 text-xs leading-5">
                <ShieldCheck className="mt-0.5 shrink-0 text-gold" size={16} />
                18+ only. Advertisers are independently responsible for content and lawful
                communication.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="trending-preview py-10 sm:py-14" aria-labelledby="trending-preview-title">
        <div className="site-container">
          <h2 id="trending-preview-title" className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Trending Profiles in the Last 24 Hours
          </h2>
          <p className="mt-2 text-sm text-muted">
            Preview gallery. Live trending profiles will appear after approved listings and activity are available.
          </p>
          <div className="mt-7 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 xl:grid-cols-6">
            {previewPortraits.map((portrait, index) => (
              <figure key={portrait} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-surface shadow-sm">
                <Image
                  src={portrait}
                  alt={`Illustrative portrait ${index + 1}; not a live profile`}
                  fill
                  sizes="(min-width: 1280px) 16vw, (min-width: 768px) 33vw, 50vw"
                  className="object-cover object-top"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                <span className="absolute left-3 top-3 rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white">
                  Preview
                </span>
                <figcaption className="trending-preview-caption absolute inset-x-3 bottom-3 truncate text-sm font-semibold">
                  Illustrative photo {index + 1}
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="popular-locations py-12 sm:py-16" aria-labelledby="popular-locations-title">
        <div className="site-container max-w-6xl">
          <h2 id="popular-locations-title" className="text-center font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Popular Locations In India
          </h2>
          <p className="mt-2 text-center text-sm text-muted">Illustrative city views</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {popularLocations.map((city) => (
              <Link
                key={city.citySlug}
                href={`/india/${city.stateSlug}/${city.citySlug}`}
                className="popular-location-card group relative aspect-[4/3] overflow-hidden rounded-2xl bg-surface shadow-sm"
                aria-label={`Explore ${city.name}`}
              >
                <Image
                  src={city.image}
                  alt={`Illustrative view of ${city.name}`}
                  fill
                  sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" aria-hidden="true" />
                <span className="popular-location-wave" aria-hidden="true" />
                <span className="popular-location-label absolute bottom-5 left-5 z-10 text-xl font-bold">{city.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="top-ten-cities py-9 sm:py-12" aria-labelledby="top-ten-cities-title">
        <div className="site-container max-w-7xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 id="top-ten-cities-title" className="top-ten-cities-heading border-l-4 pl-4 font-display text-3xl font-bold">
              Top 10 Cities
            </h2>
            <Link href="/india" className="top-ten-cities-all rounded-full border px-5 py-2 text-sm font-semibold transition hover:opacity-80">
              View all cities →
            </Link>
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            {topTenCities.map((city, index) => (
              <Link
                key={city.citySlug}
                href={`/india/${city.stateSlug}/${city.citySlug}`}
                className="top-ten-city-pill inline-flex items-center gap-3 rounded-full border px-4 py-3 text-sm font-semibold transition hover:-translate-y-0.5 sm:text-base"
              >
                <span className="top-ten-city-rank grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold">
                  {index + 1}
                </span>
                <span>{city.label}</span>
                {index < 3 ? <span aria-hidden="true">🔥</span> : null}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="top-categories py-12 sm:py-16" aria-labelledby="top-categories-title">
        <div className="site-container max-w-6xl">
          <h2 id="top-categories-title" className="text-center font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Top Categories To Explore in OurlyBookings.com
          </h2>
          <p className="mt-3 text-center text-sm text-muted">
            Discover profiles across our most popular categories
          </p>
          <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-4">
            {(directoryOptions?.categories ?? []).map((category, index) => (
              <Link
                key={category.id}
                href={`/profiles?category=${encodeURIComponent(category.slug)}`}
                className="top-category-card group overflow-hidden rounded-2xl"
                aria-label={`Explore ${category.name}`}
              >
                <div className="relative aspect-[4/5] overflow-hidden">
                  <Image
                    src={category.imageUrl || (previewPortraits[index % previewPortraits.length] ?? previewPortraits[0])}
                    alt={category.imageUrl ? category.name : `Illustrative image for ${category.name}`}
                    fill
                    unoptimized={Boolean(category.imageUrl)}
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 50vw"
                    className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <span className="top-category-label block px-3 py-3 text-center text-sm font-semibold">
                  {category.name}
                </span>
              </Link>
            ))}
            {[
              { label: "Browse All Profiles", href: "/profiles", image: "/trending-preview/portrait-6.png" },
              { label: "Explore Locations", href: "/india", image: "/images/profile-mumbai.png" },
              { label: "Photo Gallery", href: "/gallery", image: "/images/profile-bengaluru.png" },
            ].map((card) => (
              <Link
                key={card.href}
                href={card.href}
                className="top-category-card group overflow-hidden rounded-2xl"
                aria-label={card.label}
              >
                <div className="relative aspect-[4/5] overflow-hidden">
                  <Image
                    src={card.image}
                    alt={`Illustrative image for ${card.label}`}
                    fill
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 50vw"
                    className="object-cover object-top transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <span className="top-category-label block px-3 py-3 text-center text-sm font-semibold">
                  {card.label}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="ad-promo" aria-labelledby="ad-promo-title">
        <div className="site-container ad-promo-layout max-w-7xl">
          <div className="ad-promo-copy">
            <p className="ad-promo-eyebrow">Elevate your brand presence</p>
            <h2 id="ad-promo-title" className="ad-promo-title font-display">
              Present <span>Your Ad</span> To A Premium Audience
            </h2>
            <p className="ad-promo-description">
              Gain the attention your brand deserves. Showcase your ad on a platform designed to
              connect you with a refined audience. Build trust, visibility, and lasting impressions
              with ease.
            </p>
            <Link href="/post-ad" className="ad-promo-button">
              <span aria-hidden="true">✦</span> Post Free Ad
            </Link>
          </div>
          <AdPromoPhotos />
        </div>
      </section>

    </>
  );
}

export const dynamic = "force-dynamic";
