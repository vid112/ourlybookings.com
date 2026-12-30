import { getPromotionSettings } from "../advertiser/promotion-settings";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  Req,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { ConfigService } from "@nestjs/config";
import { Throttle, minutes } from "@nestjs/throttler";
import type { Response, Request } from "express";
import { MediaService } from "../media/media.service";
import { verifiedPreviewOwner } from "../media/preview-signature";
import { AuthService } from "../auth/auth.service";
import { activeIndiaCity } from "../locations/location-catalog";
import { websitePath, websiteSeoSelect } from "../seo/website-pages";
import { PrismaService } from "../../prisma/prisma.service";
import { AnalyticsEventDto } from "./dto/analytics-event.dto";
import { CreateLeadDto } from "./dto/create-lead.dto";
import { CreateReportDto } from "./dto/create-report.dto";

@ApiTags("public")
@Controller("public")
export class PublicController {
  constructor(private readonly prisma: PrismaService, private readonly images: MediaService, private readonly auth: AuthService,
    private readonly config: ConfigService) {}

  @Get("media/:storageId")
  async media(@Param("storageId") storageId: string, @Res() response: Response, @Req() request: Request,
    @Query("thumbnail") thumbnail?: string, @Query("previewOwner") previewOwner?: string,
    @Query("previewExpires") previewExpires?: string, @Query("previewSignature") previewSignature?: string) {
    const [admin, advertiser] = await Promise.all([
      this.auth.readAccess("admin", request.cookies?.ourly_admin_access as string | undefined),
      this.auth.readAccess("post-ad", request.cookies?.ourly_post_ad_access as string | undefined),
    ]);
    const signedOwner = verifiedPreviewOwner(storageId, previewOwner, previewExpires, previewSignature,
      this.config.getOrThrow<string>("POST_AD_JWT_SECRET"));
    const asset = await this.images.read(storageId, thumbnail === "1", advertiser?.sub || signedOwner, Boolean(admin));
    response.vary("Cookie");
    response.setHeader("Content-Type", asset.mime);
    response.setHeader("Cache-Control", asset.published ? "public, max-age=300" : "private, no-store");
    response.send(asset.image);
  }

  @Get("page-seo")
  async pageSeo(@Query("path") value: string) {
    const path = websitePath(value);
    const seo = await this.prisma.seoMeta.findUnique({
      where: { entityType_entityId: { entityType: "PAGE", entityId: path } }, select: websiteSeoSelect,
    });
    return { seo };
  }

  @Get("page-noindex")
  async pageNoindex() {
    const records = await this.prisma.seoMeta.findMany({
      where: { entityType: "PAGE", robotsIndex: false, entityId: { startsWith: "/" } },
      select: { entityId: true },
    });
    return records.map(({ entityId }) => entityId);
  }

  @Get("site")
  async site() {
    const settings = await this.prisma.siteSetting.findMany({
      where: { isPublic: true },
      select: { key: true, value: true },
    });
    return Object.fromEntries(settings.map(({ key, value }) => [key, value]));
  }

  @Get("ad-options")
  async adOptions(@Res({ passthrough: true }) response: Response, @Query("locations") locations?: string) {
    response.setHeader("Cache-Control", "no-store");
    const [countries, categories, services, promotion] = await Promise.all([
      this.prisma.country.findMany({
        where: { code: "IN" },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          code: true,
          slug: true,
          states: {
            where: { isPublished: true },
            orderBy: { name: "asc" },
            select: {
              id: true,
              name: true,
              slug: true,
              code: true,
              cities: locations !== "states" && {
                where: { isPublished: true },
                orderBy: { name: "asc" },
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  areas: {
                    where: { isPublished: true },
                    orderBy: { name: "asc" },
                    select: { id: true, name: true, slug: true },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.category.findMany({
        where: { isPublished: true },
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, slug: true, description: true, imageUrl: true, parentId: true },
      }),
      this.prisma.service.findMany({
        where: { isPublished: true },
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, slug: true },
      }),
      getPromotionSettings(this.prisma),
    ]);
    const parents = categories.filter((category) => !category.parentId);
    const parentIds = new Set(parents.map(({ id }) => id));
    const subcategories = categories.filter(({ parentId }) => parentId && parentIds.has(parentId));
    return { countries, categories: parents, subcategories, services, promotion };
  }

  @Get("categories")
  categories() {
    return this.prisma.category.findMany({
      where: { isPublished: true, OR: [{ parentId: null }, { parentId: { isSet: false } }] },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, slug: true, description: true, imageUrl: true },
    });
  }

  @Get("categories/:slug/image")
  async categoryImage(@Param("slug") slug: string, @Res() response: Response) {
    const category = await this.prisma.category.findUnique({
      where: { slug },
      select: { imageData: true, imageMimeType: true, updatedAt: true },
    });
    if (!category?.imageData || !category.imageMimeType) {
      throw new NotFoundException("Category image not found");
    }
    response.set({
      "Content-Type": category.imageMimeType,
      "Content-Length": String(category.imageData.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "Last-Modified": category.updatedAt.toUTCString(),
    });
    response.send(Buffer.from(category.imageData));
  }

  @Get("categories/:slug/locations")
  async categoryLocations(@Param("slug") slug: string) {
    const category = await this.prisma.category.findFirst({
      where: { slug, isPublished: true },
      select: { id: true, name: true, slug: true, description: true, imageUrl: true },
    });
    if (!category) throw new NotFoundException("Category not found");
    const cities = await this.prisma.city.findMany({
      where: {
        ...activeIndiaCity,
        profiles: {
          some: {
            profile: {
              status: "PUBLISHED",
              moderationStatus: "APPROVED",
              AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }],
              categories: { some: { category: { slug } } },
            },
          },
        },
      },
      orderBy: { name: "asc" },
      select: {
        name: true,
        slug: true,
        state: {
          select: { name: true, slug: true, country: { select: { name: true, slug: true } } },
        },
      },
    });
    return { category, cities };
  }

  @Get("home")
  async home() {
    await this.expirePromotions();
    const [profiles, states, posts] = await Promise.all([
      this.prisma.profile.findMany({
        where: { status: "PUBLISHED", moderationStatus: "APPROVED", AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
        orderBy: [{ adminPriority: "desc" }, { promotionAmount: "desc" }, { publishedAt: "desc" }],
        take: 6,
        select: this.publicProfileSelect(),
      }),
      this.prisma.state.findMany({
        where: { isPublished: true },
        orderBy: { name: "asc" },
        take: 12,
        include: { cities: { where: { isPublished: true }, orderBy: { name: "asc" }, take: 6 } },
      }),
      this.prisma.blogPost.findMany({
        where: { status: "PUBLISHED", AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
        orderBy: { publishedAt: "desc" },
        take: 3,
        select: { title: true, slug: true, excerpt: true, publishedAt: true },
      }),
    ]);
    return { profiles: profiles.map((profile) => this.hideContacts(profile)), states, posts };
  }

  @Get("profiles")
  async profiles(
    @Query("q") q?: string,
    @Query("country") country?: string,
    @Query("state") state?: string,
    @Query("city") city?: string,
    @Query("area") area?: string,
    @Query("category") category?: string,
    @Query("service") service?: string,
    @Query("gender") gender?: string,
    @Query("ethnicity") ethnicity?: string,
    @Query("nationality") nationality?: string,
    @Query("bust") bust?: string,
    @Query("hair") hair?: string,
    @Query("bodyType") bodyType?: string,
    @Query("attentionTo") attentionTo?: string,
    @Query("placeOfService") placeOfService?: string,
  ) {
    await this.expirePromotions();
    const profiles = await this.prisma.profile.findMany({
      where: {
        status: "PUBLISHED",
        moderationStatus: "APPROVED",
        AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }],
        ...(q
          ? {
              OR: [
                { displayName: { contains: q, mode: "insensitive" } },
                { adTitle: { contains: q, mode: "insensitive" } },
                { shortIntro: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
        ...(country || state || city || area
          ? {
              locations: {
                some: {
                  ...(area ? { area: { slug: area } } : {}),
                  city: {
                    isPublished: true,
                    ...(city ? { slug: city } : {}),
                    state: {
                      isPublished: true,
                      ...(state ? { slug: state } : {}),
                      country: { code: "IN", ...(country ? { slug: country } : {}) },
                    },
                  },
                },
              },
            }
          : {}),
        ...(category ? { categories: { some: { category: { slug: category } } } } : {}),
        ...(service ? { services: { some: { service: { slug: service } } } } : {}),
        ...(gender ? { gender: { equals: gender, mode: "insensitive" } } : {}),
        ...(ethnicity ? { ethnicity: { equals: ethnicity, mode: "insensitive" } } : {}),
        ...(nationality ? { nationality: { equals: nationality, mode: "insensitive" } } : {}),
        ...(bust ? { bust: { equals: bust, mode: "insensitive" } } : {}),
        ...(hair ? { hairColor: { equals: hair, mode: "insensitive" } } : {}),
        ...(bodyType ? { bodyType: { equals: bodyType, mode: "insensitive" } } : {}),
        ...(attentionTo ? { attentionTo: { equals: attentionTo, mode: "insensitive" } } : {}),
        ...(placeOfService
          ? { placeOfService: { equals: placeOfService, mode: "insensitive" } }
          : {}),
      },
      orderBy: [{ adminPriority: "desc" }, { promotionAmount: "desc" }, { publishedAt: "desc" }],
      select: this.publicProfileSelect(),
    });
    return profiles.map((profile) => this.hideContacts(profile));
  }

  @Get("blog")
  async blogPosts() {
    const posts = await this.prisma.blogPost.findMany({
      where: { status: "PUBLISHED", AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
      orderBy: { publishedAt: "desc" },
    });
    const metadata = await this.prisma.seoMeta.findMany({
      where: { entityType: "BLOG_POST", entityId: { in: posts.map((post) => post.id) } },
    });
    const seoById = new Map(metadata.map((seo) => [seo.entityId, seo]));
    return posts.map((post) => ({ ...post, seo: seoById.get(post.id) ?? null }));
  }

  @Get("blog/:slug")
  async blogPost(@Param("slug") slug: string) {
    const post = await this.prisma.blogPost.findFirst({
      where: { slug, status: "PUBLISHED", AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
    });
    if (!post) throw new NotFoundException("Blog post not found");
    const seo = await this.prisma.seoMeta.findUnique({
      where: { entityType_entityId: { entityType: "BLOG_POST", entityId: post.id } },
    });
    return { ...post, seo };
  }

  @Get("profiles/:slug")
  async profile(@Param("slug") slug: string) {
    const profile = await this.prisma.profile.findFirst({
      where: { slug, status: "PUBLISHED", moderationStatus: "APPROVED", AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
      select: this.publicProfileSelect(true),
    });
    if (!profile) throw new NotFoundException("Profile not found");
    return this.hideContacts(profile);
  }

  @Get("locations")
  async locations() {
    return this.prisma.state.findMany({
      where: { isPublished: true, country: { code: "IN" } },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        cities: {
          where: { isPublished: true },
          orderBy: { name: "asc" },
          select: { id: true, name: true, slug: true, description: true },
        },
      },
    });
  }

  private expirePromotions() {
    return this.prisma.profile.updateMany({
      where: { promotionEndsAt: { lt: new Date() }, adminPriority: { gt: 0 } },
      data: { adminPriority: 0 },
    });
  }

  @Get(["locations/:stateSlug", "locations/:stateSlug/:citySlug"])
  async location(@Param("stateSlug") stateSlug: string, @Param("citySlug") citySlug?: string) {
    return this.prisma.state.findFirstOrThrow({
      where: { slug: stateSlug, isPublished: true, country: { code: "IN" } },
      include: {
        cities: {
          where: { isPublished: true, ...(citySlug ? { slug: citySlug } : {}) },
          orderBy: { name: "asc" },
        },
      },
    });
  }

  @Post("leads")
  @Throttle({ default: { limit: 5, ttl: minutes(10) } })
  async createLead(@Body() dto: CreateLeadDto) {
    if (dto.website) throw new BadRequestException("Submission rejected");
    if (!dto.consent) throw new BadRequestException("Consent is required");
    const locationContext = [dto.city, dto.category].filter(Boolean).join(" · ");
    const lead = await this.prisma.lead.create({
      data: {
        type: dto.type,
        name: dto.name,
        phone: dto.phone,
        email: dto.email,
        message: locationContext ? `[${locationContext}] ${dto.message}` : dto.message,
        sourcePage: dto.sourcePage,
        consentAt: new Date(),
        retentionUntil: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      },
      select: { id: true, createdAt: true },
    });
    return { accepted: true, reference: lead.id, receivedAt: lead.createdAt };
  }

  @Post("analytics/events")
  @Throttle({ default: { limit: 60, ttl: minutes(1) } })
  async event(@Body() dto: AnalyticsEventDto) {
    const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
    await this.prisma.$transaction([
      this.prisma.visitorSession.upsert({
        where: { id: dto.sessionId },
        create: { id: dto.sessionId, expiresAt },
        update: { lastSeenAt: new Date(), expiresAt },
      }),
      this.prisma.analyticsEvent.create({
        data: {
          sessionId: dto.sessionId,
          type: dto.type,
          page: dto.page,
          profileId: dto.profileId,
          referrer: dto.referrer,
          metadata: dto.metadata,
        },
      }),
    ]);
    return { accepted: true };
  }

  @Post("content-reports")
  @Throttle({ default: { limit: 3, ttl: minutes(15) } })
  async report(@Body() dto: CreateReportDto) {
    if (dto.website) throw new BadRequestException("Submission rejected");
    const report = await this.prisma.contentReport.create({
      data: {
        reportedUrl: dto.reportedUrl,
        reason: "User-submitted safety report",
        details: dto.message,
        reporterEmail: dto.email,
        priority: 5,
      },
      select: { id: true, createdAt: true },
    });
    return { accepted: true, reference: report.id, receivedAt: report.createdAt };
  }

  private publicProfileSelect(detailed = false) {
    return {
      id: true,
      displayName: true,
      slug: true,
      age: true,
      nationality: true,
      adTitle: true,
      subcategory: true,
      profileType: true,
      contactVisibility: true,
      gender: true,
      ethnicity: true,
      eyeColor: true,
      hairColor: true,
      weightKg: true,
      heightCm: true,
      bodyType: true,
      bust: true,
      attentionTo: true,
      placeOfService: true,
      availabilitySlots: true,
      verificationStatus: true,
      publishedAt: true,
      updatedAt: true,
      languages: true,
      shortIntro: true,
      contactPhone: true,
      contactWhatsapp: true,
      contactTelegram: true,
      contactEmail: true,
      ...(detailed
        ? {
            fullBio: true,
            availability: true,
            pricingNotes: true,
          }
        : {}),
      categories: { select: { category: { select: { name: true, slug: true } } } },
      services: { select: { service: { select: { name: true, slug: true } } } },
      locations: {
        where: { isPrimary: true },
        take: 1,
        select: {
          city: {
            select: {
              name: true,
              slug: true,
              state: {
                select: {
                  name: true,
                  slug: true,
                  country: { select: { name: true, slug: true, code: true } },
                },
              },
            },
          },
        },
      },
      media: {
        orderBy: { sortOrder: "asc" as const },
        select: {
          role: true,
          media: {
            select: {
              secureUrl: true,
              altText: true,
              title: true,
              caption: true,
              width: true,
              height: true,
              resourceType: true,
            },
          },
        },
      },
    };
  }

  private hideContacts<T extends { contactVisibility: string | null }>(profile: T) {
    return profile.contactVisibility === "HIDDEN"
      ? { ...profile, contactPhone: null, contactWhatsapp: null, contactTelegram: null, contactEmail: null }
      : profile;
  }
}
