import { adminApi } from "@/lib/api";
import { HomeBannerEditor, type HomeRow } from "@/components/home-banner-editor";

const portraits = ["/trending-preview/portrait-1.png", "/trending-preview/portrait-2.png",
  "/trending-preview/portrait-3.png", "/trending-preview/portrait-4.png",
  "/images/profile-mumbai.png", "/trending-preview/portrait-6.png"];
const cities = [
  ["mumbai", "Mumbai", "maharashtra"],
  ["bengaluru", "Bengaluru", "karnataka"],
  ["jaipur", "Jaipur", "rajasthan"],
  ["kolkata", "Kolkata", "west-bengal"],
  ["lucknow", "Lucknow", "uttar-pradesh"],
  ["chennai", "Chennai", "tamil-nadu"],
] as const;

export default async function HomeSettingsPage() {
  const [settings, directory] = await Promise.all([
    adminApi<{ key: string; value: unknown }[]>("/admin/settings"),
    adminApi<{ categories: { id: string; name: string; slug: string; imageUrl?: string }[] }>("/public/ad-options"),
  ]);
  if (!settings) return <p role="alert">Home settings could not be loaded. Refresh to try again.</p>;
  const image = settings.find(({ key }) => key === "home.banner")?.value;
  const content = settings.find(({ key }) => key === "home.banner.content")?.value as
    { title?: unknown; href?: unknown } | undefined;
  const saved = settings.find(({ key }) => key === "home.editor")?.value as { rows?: HomeRow[]; visibility?: Record<string, boolean> } | undefined;
  const defaults: HomeRow[] = [{
    id: "hero", image: typeof image === "string" ? image : "",
    title: typeof content?.title === "string" ? content.title : "Verified Call Girls & Escorts in India",
    href: typeof content?.href === "string" ? content.href : "/profiles", visible: true, newTab: false,
  }, ...portraits.map((image, index) => ({ id: `trending-${index + 1}`, title: `Illustrative photo ${index + 1}`, image, href: "", visible: true, newTab: false })), ...cities.map(([id, title, state]) => ({
    id, title, image: `/popular-locations/${id}.png`, href: `/india/${state}/${id}`, visible: true, newTab: false,
  }))] as const;
  const rows = defaults.map((row) => {
    const override = Array.isArray(saved?.rows) ? saved.rows.find((item) => item?.id === row.id) : undefined;
    return { ...row, ...override, ...(row.id === "hero" ? { image: row.image } : {}) };
  });
  if (Array.isArray(saved?.rows)) {
    rows.push(...saved.rows.filter((row) => row?.id?.startsWith("trending-") && !defaults.some((item) => item.id === row.id)));
  }
  const website = (process.env.NEXT_PUBLIC_FRONTEND_URL || (process.env.NODE_ENV === "development"
    ? "http://localhost:3000" : "https://ourlybookings.com")).replace(/\/$/, "");
  return <HomeBannerEditor initialRows={rows} website={website} initialVisibility={saved?.visibility ?? {}} />;
}
