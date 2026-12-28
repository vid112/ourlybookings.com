import { BadRequestException } from "@nestjs/common";
import type { PrismaService } from "../../prisma/prisma.service";

const fixed = [
  ["/", "Home"], ["/profiles", "Profiles"], ["/india", "India Directory"],
  ["/about", "About"], ["/services", "Services"], ["/gallery", "Gallery"],
  ["/rates", "Rates"], ["/blog", "Blog"], ["/contact", "Contact"], ["/safety", "Safety"],
  ["/terms", "Terms of Use"], ["/privacy", "Privacy Policy"], ["/content-policy", "Content Policy"],
  ["/disclaimer", "Disclaimer"], ["/anti-trafficking", "Anti-Trafficking"],
  ["/consent-takedown", "Consent and Takedown"], ["/18-plus", "18+ Notice"], ["/help", "Help Centre"],
  ["/report-content", "Report Content"], ["/login", "Advertiser Login", true],
  ["/signup", "Sign Up", true], ["/account", "Account", true], ["/post-ad", "Add New Post", true],
] as const;

export const websiteSeoSelect = {
  entityId: true, seoTitle: true, metaDescription: true, canonicalUrl: true, robotsIndex: true,
  robotsFollow: true, ogTitle: true, ogDescription: true, updatedAt: true,
} as const;

const segment = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}_-]*$/u;
const activeState = { isPublished: true, country: { code: "IN" } } as const;
const activeProfile = {
  status: "PUBLISHED" as const, moderationStatus: "APPROVED" as const,
  OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
};
const activeBlog = { status: "PUBLISHED" as const, OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] };

export function websitePath(value: unknown) {
  if (typeof value !== "string" || value.length > 320 || !value.startsWith("/")) {
    throw new BadRequestException("Invalid website path");
  }
  if (fixed.some(([path]) => path === value)) return value;
  const parts = value.slice(1).split("/");
  const allowed = parts.length === 2 && ["blog", "profiles", "categories", "india"].includes(parts[0] ?? "")
    || parts.length === 3 && parts[0] === "india";
  if (!allowed || !parts.every((part) => segment.test(part))) {
    throw new BadRequestException("Invalid website path");
  }
  return value;
}

export function lockedPage(path: string) {
  return fixed.some(([route, , locked]) => route === path && locked);
}

export async function websitePageExists(prisma: PrismaService, path: string) {
  if (fixed.some(([route]) => route === path)) return true;
  const [, group, slug, city] = path.split("/");
  if (!slug) return false;
  if (group === "india" && city) return Boolean(await prisma.city.findFirst({
    where: { slug: city, isPublished: true, state: { ...activeState, slug } }, select: { id: true },
  }));
  if (group === "india") return Boolean(await prisma.state.findFirst({ where: { ...activeState, slug }, select: { id: true } }));
  if (group === "blog") return Boolean(await prisma.blogPost.findFirst({ where: { ...activeBlog, slug }, select: { id: true } }));
  if (group === "profiles") return Boolean(await prisma.profile.findFirst({ where: { ...activeProfile, slug }, select: { id: true } }));
  return Boolean(await prisma.category.findFirst({ where: { slug, isPublished: true }, select: { id: true } }));
}

export async function listWebsitePages(prisma: PrismaService, group: string, q: string, page: number) {
  const size = 30;
  const offset = (page - 1) * size;
  const paging = { skip: offset, take: size + 1 };
  const contains = { contains: q, mode: "insensitive" as const };
  let entries: { path: string; label: string; locked?: boolean }[];
  switch (group) {
    case "states":
      entries = (await prisma.state.findMany({
        where: { ...activeState, ...(q && { OR: [{ name: contains }, { slug: contains }] }) },
        select: { name: true, slug: true }, orderBy: [{ name: "asc" }, { id: "asc" }], ...paging,
      })).map((item) => ({ path: `/india/${item.slug}`, label: item.name }));
      break;
    case "cities":
      entries = (await prisma.city.findMany({
        where: { isPublished: true, state: activeState, ...(q && { OR: [{ name: contains }, { slug: contains }] }) },
        select: { name: true, slug: true, state: { select: { name: true, slug: true } } },
        orderBy: [{ name: "asc" }, { id: "asc" }], ...paging,
      })).map((item) => ({ path: `/india/${item.state.slug}/${item.slug}`, label: `${item.name}, ${item.state.name}` }));
      break;
    case "categories":
      entries = (await prisma.category.findMany({
        where: { isPublished: true, ...(q && { OR: [{ name: contains }, { slug: contains }] }) },
        select: { name: true, slug: true }, orderBy: [{ name: "asc" }, { id: "asc" }], ...paging,
      })).map((item) => ({ path: `/categories/${item.slug}`, label: item.name }));
      break;
    case "profiles":
      entries = (await prisma.profile.findMany({
        where: { ...activeProfile, ...(q && { AND: [{ OR: [{ displayName: contains }, { adTitle: contains }, { slug: contains }] }] }) },
        select: { displayName: true, adTitle: true, slug: true }, orderBy: [{ displayName: "asc" }, { id: "asc" }], ...paging,
      })).map((item) => ({ path: `/profiles/${item.slug}`, label: item.adTitle || item.displayName }));
      break;
    case "posts":
      entries = (await prisma.blogPost.findMany({
        where: { ...activeBlog, ...(q && { AND: [{ OR: [{ title: contains }, { slug: contains }] }] }) },
        select: { title: true, slug: true }, orderBy: [{ title: "asc" }, { id: "asc" }], ...paging,
      })).map((item) => ({ path: `/blog/${item.slug}`, label: item.title }));
      break;
    default:
      entries = fixed.filter(([path, label]) => !q || `${path} ${label}`.toLowerCase().includes(q.toLowerCase()))
        .slice(offset, offset + size + 1).map(([path, label, locked]) => ({ path, label, locked }));
  }
  const items = entries.slice(0, size);
  const overrides = await prisma.seoMeta.findMany({
    where: { entityType: "PAGE", entityId: { in: items.map(({ path }) => path) } }, select: websiteSeoSelect,
  });
  const byPath = new Map(overrides.map((seo) => [seo.entityId, seo]));
  return { items: items.map((item) => ({ ...item, seo: byPath.get(item.path) ?? null })), hasNext: entries.length > size };
}
