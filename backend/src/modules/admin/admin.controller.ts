import { getPromotionSettings, parsePromotionSettings, promotionSettingsKey } from "../advertiser/promotion-settings";
import { OtpMailerService } from "../auth/otp-mailer.service";
import { NotificationsService } from "../notifications/notifications.service";
import { listPostTrash, movePostToTrash, restorePost } from "../../prisma/post-trash";
import {
  BadRequestException,
  ServiceUnavailableException,
  Body,
  Controller,
  ConflictException,
  NotFoundException,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import { EntityType } from "@prisma/client";
import { cityName, indiaLocation } from "../locations/location-catalog";
import { listWebsitePages, lockedPage, websitePageExists, websitePath, websiteSeoSelect } from "../seo/website-pages";
import { WebsiteSeoDto } from "../seo/website-seo.dto";
import { PrismaService } from "../../prisma/prisma.service";
import { MediaService } from "../media/media.service";
import { AdminAuthGuard } from "../auth/auth.guard";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import type { AuthenticatedRequest } from "../auth/auth.types";
import {
  CreateCityDto,
  UpdateCityDto,
  UpdateLocationStateDto,
  UpdateLeadDto,
  UpdateMediaDto,
  UpdateReportDto,
  UpdateSeoDto,
  UpdateSettingDto,
  CreateCategoryDto,
  UpdateCategoryDto,
  UpsertBlogPostDto,
  ModerateProfileDto,
  RankProfileDto,
  VerifyPaymentDto,
  SendPostNotificationDto,
} from "./dto/admin.dto";
import { CreateProfileDto, UpdateProfileDto } from "./dto/profile.dto";
import { cleanBlogHtml } from "./blog-html";

const notificationRecipient: Prisma.UserWhereInput = {
  isActive: true,
  accountStatus: "ACTIVE",
  roles: { some: { role: { name: "Advertiser" } } },
  AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }],
};

type UploadedCategoryImage = {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
};

@ApiTags("admin")
@ApiCookieAuth("ourly_admin_access")
@UseGuards(AdminAuthGuard, RolesGuard)
@Roles("Super Admin", "Admin", "Content Editor")
@Controller("admin")
export class AdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly images: MediaService,
    private readonly notifications: NotificationsService,
    private readonly mailer: OtpMailerService,
  ) {}

  @Get("dashboard")
  async dashboard() {
    const [users, profiles, publishedProfiles, leads, reports, events, cities, media] =
      await Promise.all([
        this.prisma.user.count({ where: { AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] } }),
        this.prisma.profile.count({ where: { AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] } }),
        this.prisma.profile.count({ where: { status: "PUBLISHED", AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] } }),
        this.prisma.lead.count({ where: { status: "NEW", AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] } }),
        this.prisma.contentReport.count({ where: { status: { in: ["OPEN", "TRIAGED"] } } }),
        this.prisma.analyticsEvent.count({
          where: { createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
        }),
        this.prisma.city.count({ where: { isPublished: true } }),
        this.prisma.mediaAsset.count({ where: { AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] } }),
      ]);
    return {
      users,
      profiles,
      publishedProfiles,
      newLeads: leads,
      openReports: reports,
      eventsLast24Hours: events,
      publishedCities: cities,
      media,
    };
  }

  @Get("dashboard/workspace")
  async dashboardWorkspace(@Query("days") requestedDays?: string, @Query("q") query?: string) {
    const days = requestedDays === "7" || requestedDays === "90" ? Number(requestedDays) : 30;
    const dayMs = 86_400_000;
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const since = new Date(today.getTime() - (days - 1) * dayMs);
    const active = { OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] } as const;
    const notDeleted = { OR: [...active.OR] };
    const viewTypes = ["PAGE_VIEW", "PROFILE_VIEW"] as const;
    const filters = query?.trim().slice(0, 100);
    const contains = filters ? { contains: filters, mode: "insensitive" as const } : undefined;
    const recentFilter: Prisma.ProfileWhereInput = contains ? {
      AND: [notDeleted, { OR: [
        { displayName: contains }, { adTitle: contains },
        { owner: { is: { displayName: contains } } },
        { categories: { some: { category: { is: { name: contains } } } } },
      ] }],
    } : notDeleted;
    const daily = (match: Prisma.InputJsonObject): Prisma.InputJsonObject[] => [
      { $match: { createdAt: { $gte: { $date: since.toISOString() } }, ...match } },
      { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } }, count: { $sum: 1 } } },
    ];
    const [
      users, posts, categories, subcategories, views, pending, openReports, attention,
      activeUsers, newUsers, totalReports, resolvedReports, recent, postDays, viewDays, userDays,
    ] = await Promise.all([
      this.prisma.user.count({ where: notDeleted }),
      this.prisma.profile.count({ where: notDeleted }),
      this.prisma.category.count({ where: { AND: [notDeleted, { OR: [{ parentId: null }, { parentId: { isSet: false } }] }] } }),
      this.prisma.category.count({ where: { ...notDeleted, parentId: { not: null, isSet: true } } }),
      this.prisma.analyticsEvent.count({ where: { type: { in: [...viewTypes] } } }),
      this.prisma.profile.count({ where: { ...notDeleted, moderationStatus: "PENDING" } }),
      this.prisma.contentReport.count({ where: { status: { in: ["OPEN", "TRIAGED"] } } }),
      this.prisma.profile.count({ where: { ...notDeleted, moderationStatus: "CHANGES_REQUESTED" } }),
      this.prisma.user.count({ where: { ...notDeleted, isActive: true, accountStatus: "ACTIVE" } }),
      this.prisma.user.count({ where: { ...notDeleted, createdAt: { gte: since } } }),
      this.prisma.contentReport.count(),
      this.prisma.contentReport.count({ where: { status: { in: ["ACTIONED", "DISMISSED"] } } }),
      this.prisma.profile.findMany({
        where: recentFilter, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 5,
        select: {
          id: true, slug: true, adTitle: true, displayName: true, status: true, moderationStatus: true, createdAt: true,
          owner: { select: { displayName: true } },
          categories: { take: 1, select: { category: { select: { name: true } } } },
          locations: { take: 1, orderBy: { isPrimary: "desc" }, select: { city: { select: { name: true } } } },
          media: { take: 1, where: { media: { is: { resourceType: "IMAGE", ...notDeleted } } }, orderBy: { sortOrder: "asc" }, select: { media: { select: { secureUrl: true } } } },
        },
      }),
      this.prisma.profile.aggregateRaw({ pipeline: daily({ deletedAt: null }) }),
      this.prisma.analyticsEvent.aggregateRaw({ pipeline: daily({ type: { $in: [...viewTypes] } }) }),
      this.prisma.user.aggregateRaw({ pipeline: daily({ deletedAt: null }) }),
    ]);
    const countsByDay = (rows: Prisma.JsonObject) =>
      new Map((Array.isArray(rows) ? rows as { _id: string; count: number }[] : []).map((row) => [row._id, row.count]));
    const postCounts = countsByDay(postDays);
    const viewCounts = countsByDay(viewDays);
    const userCounts = countsByDay(userDays);
    const activity = Array.from({ length: days }, (_, index) => {
      const date = new Date(since.getTime() + index * dayMs).toISOString().slice(0, 10);
      return { date, posts: postCounts.get(date) ?? 0, views: viewCounts.get(date) ?? 0, users: userCounts.get(date) ?? 0 };
    });
    return {
      totals: { users, posts, categories, subcategories, views },
      moderation: { pending, openReports, attention },
      platform: { activeUsers, newUsers, totalReports, resolvedReports },
      activity,
      recent,
    };
  }

  @Get("users")
  users() {
    return this.prisma.user.findMany({
      where: { AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
      orderBy: { createdAt: "desc" },
      take: 500,
      select: {
        id: true,
        displayName: true,
        email: true,
        mobile: true,
        emailVerifiedAt: true,
        mobileVerifiedAt: true,
        accountStatus: true,
        isActive: true,
        credits: true,
        lastLoginAt: true,
        createdAt: true,
        roles: { select: { role: { select: { name: true } } } },
        profiles: {
          where: { AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
          orderBy: { updatedAt: "desc" },
          select: {
            id: true,
            displayName: true,
            slug: true,
            status: true,
            moderationStatus: true,
            paymentStatus: true,
            createdAt: true,
          },
        },
      },
    });
  }

  @Get("categories")
  categories() {
    return this.prisma.category.findMany({
      where: { OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        icon: true,
        parentId: true,
        imageUrl: true,
        sortOrder: true,
        isPublished: true,
        _count: { select: { profiles: true } },
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  @Post("categories")
  async createCategory(@Body() dto: CreateCategoryDto) {
    if (dto.parentId) {
      const parent = await this.prisma.category.findFirst({
        where: {
          id: dto.parentId,
          AND: [
            { OR: [{ parentId: null }, { parentId: { isSet: false } }] },
            { OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] },
          ],
        },
        select: { id: true },
      });
      if (!parent) throw new BadRequestException("Select an existing parent category");
    }
    try {
      return await this.prisma.category.create({ data: { ...dto, description: "" } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("A category with this slug already exists");
      throw error;
    }
  }

  @Patch("categories/:id")
  async updateCategory(@Param("id") id: string, @Body() dto: UpdateCategoryDto) {
    try {
      return await this.prisma.category.update({ where: { id, OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }, data: dto });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") throw new ConflictException("A category with this slug already exists");
        if (error.code === "P2025") throw new NotFoundException("Category was not found");
      }
      throw error;
    }
  }

  @Delete("categories/:id")
  async deleteCategory(@Param("id") id: string) {
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.category.updateMany({
        where: { id, OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] },
        data: { deletedAt: new Date(), isPublished: false },
      });
      if (!result.count) throw new NotFoundException("Category was not found");
      await tx.category.updateMany({
        where: { parentId: id, OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] },
        data: { deletedAt: new Date(), isPublished: false },
      });
    });
    return { deleted: true };
  }

  @Post("categories/:id/image")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 10 * 1024 * 1024, files: 1 },
      fileFilter: (_request, file, callback) => {
        const allowed = ["image/jpeg", "image/png", "image/webp"];
        callback(
          allowed.includes(file.mimetype)
            ? null
            : new BadRequestException("Only JPG, PNG and WebP images are allowed"),
          allowed.includes(file.mimetype),
        );
      },
    }),
  )
  async uploadCategoryImage(
    @Param("id") id: string,
    @UploadedFile() file: UploadedCategoryImage | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!file) throw new BadRequestException("Select an image to upload");
    const category = await this.prisma.category.findUniqueOrThrow({ where: { id } });
    const image = await this.images.upload(file, category.name, request.user.id, `categories/${id}`, "category");
    let updated;
    try {
      updated = await this.prisma.category.update({
        where: { id },
        data: { imageData: null, imageMimeType: null, imageUrl: image.secureUrl },
        select: { id: true, imageUrl: true, updatedAt: true },
      });
    } catch (error) {
      await this.images.remove(image.id).catch(() => undefined);
      throw error;
    }
    return updated;
  }

  @Get("posts/workspace")
  async postsWorkspace(@Query() query: Record<string, string>) {
    const active: Prisma.ProfileWhereInput = { OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] };
    const filters: Record<string, Prisma.ProfileWhereInput> = {
      published: { status: "PUBLISHED" },
      pending: { status: { notIn: ["PUBLISHED", "ARCHIVED"] }, moderationStatus: "PENDING" },
      rejected: { status: { notIn: ["PUBLISHED", "ARCHIVED"] }, moderationStatus: "REJECTED" },
      changes: { status: { notIn: ["PUBLISHED", "ARCHIVED"] }, moderationStatus: "CHANGES_REQUESTED" },
      archived: { status: "ARCHIVED" },
      draft: { status: "DRAFT", moderationStatus: "DRAFT" },
    };
    const field = (name: string) => typeof query[name] === "string" ? query[name].trim().slice(0, 120) : "";
    const date = (name: string, end = false) => {
      const value = field(name);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
      const parsed = new Date(value + "T00:00:00Z");
      if (!Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== value) return undefined;
      return end ? new Date(parsed.valueOf() + 86_400_000) : parsed;
    };
    const from = date("from");
    const to = date("to", true);
    const category = field("category"), city = field("city"), owner = field("owner");
    const q = field("q");
    const contains = { contains: q, mode: "insensitive" as const };
    const requestedStatus = field("status");
    const extra = Object.hasOwn(filters, requestedStatus) ? filters[requestedStatus] : undefined;
    const where: Prisma.ProfileWhereInput = { AND: [active,
      ...(extra ? [extra] : []),
      ...(category ? [{ categories: { some: { categoryId: category } } }] : []),
      ...(city ? [{ locations: { some: { cityId: city } } }] : []),
      ...(owner ? [{ ownerId: owner }] : []),
      ...(from || to ? [{ createdAt: { gte: from, lt: to } }] : []),
      ...(q ? [{ OR: [{ displayName: contains }, { adTitle: contains },
        { owner: { is: { displayName: contains } } },
        { categories: { some: { category: { is: { name: contains } } } } },
      ] }] : []),
    ] };
    const size = [10, 25, 50].includes(Number(query.size)) ? Number(query.size) : 10;
    const requestedPage = Math.max(1, Math.floor(Number(query.page) || 1));
    const [total, all, published, pending, rejected, archived, categories, cities, owners] = await Promise.all([
      this.prisma.profile.count({ where }),
      this.prisma.profile.count({ where: active }),
      this.prisma.profile.count({ where: { AND: [active, filters.published] } }),
      this.prisma.profile.count({ where: { AND: [active, filters.pending] } }),
      this.prisma.profile.count({ where: { AND: [active, filters.rejected] } }),
      this.prisma.profile.count({ where: { AND: [active, filters.archived] } }),
      this.prisma.category.findMany({ where: { OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
      this.prisma.city.findMany({ where: { profiles: { some: { profile: { is: active } } } }, orderBy: { name: "asc" }, select: { id: true, name: true, state: { select: { name: true } } } }),
      this.prisma.user.findMany({ where: { profiles: { some: active } }, orderBy: { displayName: "asc" }, select: { id: true, displayName: true } }),
    ] as const);
    const pages = Math.max(1, Math.ceil(total / size));
    const page = Math.min(pages, requestedPage);
    const posts = await this.prisma.profile.findMany({
      where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * size, take: size,
      select: {
        id: true, displayName: true, adTitle: true, slug: true, status: true, moderationStatus: true, createdAt: true,
        shortIntro: true, fullBio: true, promotionPlan: true, promotionAmount: true, promotionDurationDays: true,
        owner: { select: { id: true, displayName: true } },
        categories: { select: { category: { select: { id: true, name: true } } } },
        locations: { orderBy: { isPrimary: "desc" }, select: { city: { select: { name: true, state: { select: { name: true } } } } } },
        media: { orderBy: { sortOrder: "asc" }, where: { media: { is: { resourceType: { in: ["IMAGE", "VIDEO"] }, OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] } } },
          select: { media: { select: { id: true, secureUrl: true, altText: true, resourceType: true } } } },
      },
    });
    const events = posts.length ? await this.prisma.analyticsEvent.groupBy({
      by: ["profileId"], where: { type: "PROFILE_VIEW", profileId: { in: posts.map((post) => post.id) } }, _count: { _all: true },
    }) : [];
    const views = new Map(events.map((event) => [event.profileId, event._count._all]));
    return {
      page, pages, size, total, counts: { all, published, pending, rejected, archived },
      options: { categories, cities: cities.map((item) => ({ id: item.id, name: item.name + ", " + item.state.name })), owners: owners.map((item) => ({ id: item.id, name: item.displayName })) },
      posts: posts.map((post) => ({ ...post, views: views.get(post.id) ?? 0 })),
    };
  }

  @Get("profiles")
  profiles(@Query("id") id?: string) {
    return this.prisma.profile.findMany({
      where: { id: typeof id === "string" && id ? id : undefined, AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
      orderBy: { updatedAt: "desc" },
      take: 200,
      include: {
        verification: { select: { status: true, adultConfirmed: true, verifiedAt: true } },
        categories: { include: { category: { select: { id: true, name: true } } } },
        media: {
          orderBy: { sortOrder: "asc" },
          take: 1,
          include: { media: { select: { secureUrl: true, altText: true, resourceType: true } } },
        },
        locations: { where: { isPrimary: true }, include: { city: { include: { state: true } } } },
        owner: { select: { id: true, email: true, displayName: true } },
      },
    });
  }

  @Post("profiles")
  async createProfile(@Body() dto: CreateProfileDto) {
    const { cityId, categoryIds, ...profileData } = dto;
    return this.prisma.$transaction(async (transaction) => {
      const profile = await transaction.profile.create({
        data: { ...profileData, slug: normalizeSlug(dto.slug), status: "DRAFT" },
      });
      if (cityId) {
        await transaction.profileLocation.create({
          data: { profileId: profile.id, cityId, isPrimary: true },
        });
      }
      if (categoryIds?.length) {
        await transaction.profileCategory.createMany({
          data: [...new Set(categoryIds)].map((categoryId) => ({
            profileId: profile.id,
            categoryId,
          })),
        });
      }
      return profile;
    });
  }

  @Post("profiles/:id/image")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  async replaceProfileImage(
    @Param("id") id: string,
    @UploadedFile() file: UploadedCategoryImage | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!file) throw new BadRequestException("Select an image to upload");
    const profile = await this.prisma.profile.findUniqueOrThrow({
      where: { id }, select: { ownerId: true, displayName: true },
    });
    const ownerId = profile.ownerId || request.user.id;
    const image = await this.images.upload(file, profile.displayName, ownerId, `profiles/${ownerId}`, "profile");
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.profile.update({ where: { id }, data: { updatedAt: new Date() } });
        await tx.profileMedia.deleteMany({ where: { profileId: id, role: "PRIMARY" } });
        await tx.profileMedia.create({
          data: { profileId: id, mediaId: image.id, role: "PRIMARY", sortOrder: -1 },
        });
      });
      return image;
    } catch (error) {
      await this.images.remove(image.id).catch(() => undefined);
      throw error;
    }
  }

  @Patch("profiles/:id")
  async updateProfile(@Param("id") id: string, @Body() dto: UpdateProfileDto) {
    if (dto.status === "PUBLISHED") {
      throw new BadRequestException("Use the publish action so verification checks are enforced");
    }
    const { cityId, categoryIds, ...profileData } = dto;
    return this.prisma.$transaction(async (transaction) => {
      const profile = await transaction.profile.update({
        where: { id },
        data: {
          ...profileData,
          ...(profileData.slug ? { slug: normalizeSlug(profileData.slug) } : {}),
          ...(profileData.status === "ARCHIVED" ? { publishedAt: null } : {}),
        },
      });
      if (cityId) {
        await transaction.profileLocation.deleteMany({ where: { profileId: id, isPrimary: true } });
        await transaction.profileLocation.upsert({
          where: { profileId_cityId: { profileId: id, cityId } },
          update: { isPrimary: true },
          create: { profileId: id, cityId, isPrimary: true },
        });
      }
      if (categoryIds) {
        await transaction.profileCategory.deleteMany({ where: { profileId: id } });
        if (categoryIds.length) {
          await transaction.profileCategory.createMany({
            data: [...new Set(categoryIds)].map((categoryId) => ({ profileId: id, categoryId })),
          });
        }
      }
      return profile;
    });
  }

  @Post("profiles/:id/publish")
  async publishProfile(@Param("id") id: string) {
    const profile = await this.prisma.profile.findUniqueOrThrow({
      where: { id },
      include: { verification: true, consents: true, media: true, locations: true },
    });
    const publicationConsent = profile.consents.some(
      (consent) => consent.consentType === "PUBLICATION" && !consent.revokedAt,
    );
    if (profile.verification?.status !== "VERIFIED" || !profile.verification.adultConfirmed)
      throw new BadRequestException("Adult verification must be approved before publication");
    if (!publicationConsent)
      throw new BadRequestException("Active publication consent is required");
    if (!profile.media.length)
      throw new BadRequestException("At least one licensed media asset is required");
    if (!profile.locations.length)
      throw new BadRequestException("At least one location is required");
    if (profile.submittedAt && profile.moderationStatus !== "APPROVED")
      throw new BadRequestException("Submitted advertisements must use the approval action");
    if (profile.promotionPlan && profile.paymentStatus !== "PAID")
      throw new BadRequestException("Verify the promotion payment before publication");
    return this.prisma.profile.update({
      where: { id },
      data: { status: "PUBLISHED", publishedAt: new Date() },
    });
  }

  @Post("profiles/:id/moderate")
  async moderateProfile(
    @Param("id") id: string,
    @Body() dto: ModerateProfileDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const profile = await this.prisma.profile.findUniqueOrThrow({
      where: { id },
      include: { media: true, locations: true },
    });
    if (dto.decision === "APPROVED") {
      if (!profile.media.length) throw new BadRequestException("At least one image is required");
      if (!profile.locations.length) throw new BadRequestException("A primary city is required");
      if (profile.promotionPlan && profile.paymentStatus !== "PAID") {
        throw new BadRequestException("Verify the promotion payment before approval");
      }
      const promotionStartsAt = profile.promotionPlan ? (profile.promotionStartsAt ?? promotionStart()) : null;
      const promotionEndsAt = promotionStartsAt ? (profile.promotionEndsAt ?? promotionEnd(promotionStartsAt, profile.promotionDurationDays)) : null;
      await this.prisma.$transaction([
        this.prisma.verificationRecord.upsert({
          where: { profileId: id },
          update: {
            status: "VERIFIED",
            adultConfirmed: true,
            verifiedAt: new Date(),
            reviewedById: request.user.id,
            privateNotes: dto.message,
          },
          create: {
            profileId: id,
            status: "VERIFIED",
            adultConfirmed: true,
            verifiedAt: new Date(),
            reviewedById: request.user.id,
            privateNotes: dto.message,
          },
        }),
        this.prisma.consentRecord.create({
          data: {
            profileId: id,
            consentType: "PUBLICATION",
            evidenceRef: "advertiser-self-attestation",
            grantedAt: profile.submittedAt ?? new Date(),
            reviewedById: request.user.id,
          },
        }),
        this.prisma.profile.update({
          where: { id },
          data: {
            moderationStatus: "APPROVED",
            verificationStatus: "VERIFIED",
            paymentStatus: profile.promotionPlan
              ? profile.paymentStatus
              : (dto.paymentStatus ?? "NOT_REQUIRED"),
            moderationMessage: dto.message ?? "Approved by administrator",
            status: "PUBLISHED",
            publishedAt: new Date(),
            promotionStartsAt,
            promotionEndsAt,
          },
        }),
      ]);
    } else {
      await this.prisma.profile.update({
        where: { id },
        data: {
          moderationStatus: dto.decision,
          paymentStatus:
            dto.paymentStatus ?? (dto.decision === "REJECTED" ? "PENDING" : profile.paymentStatus),
          moderationMessage:
            dto.message ??
            (dto.decision === "REJECTED"
              ? "Payment or verification is pending. Contact support for assistance."
              : "Please update the requested details."),
          status: "DRAFT",
          publishedAt: null,
        },
      });
    }
    return this.prisma.profile.findUniqueOrThrow({ where: { id } });
  }

  @Post("profiles/:id/payment")
  async verifyPayment(
    @Param("id") id: string,
    @Body() dto: VerifyPaymentDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const profile = await this.prisma.profile.findUniqueOrThrow({ where: { id } });
    if (!profile.promotionPlan || !profile.paymentProofUrl) {
      throw new BadRequestException("Payment plan and proof are required");
    }
    const audience = profile.ownerId ? "advertiser:" + profile.ownerId : null;
    const paymentChanged = profile.paymentStatus !== dto.status;
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.profile.update({
        where: { id, updatedAt: profile.updatedAt },
        data: {
          paymentStatus: dto.status,
          paymentVerifiedAt: dto.status === "PAID" ? new Date() : null,
          paymentVerifiedById: dto.status === "PAID" ? request.user.id : null,
          moderationMessage:
            dto.message ??
            (dto.status === "PAID"
              ? "Payment verified. Advertisement is ready for content approval."
              : "Payment proof could not be verified. Upload a valid screenshot."),
        },
      });
      if (audience && paymentChanged) {
        await tx.notification.create({
          data: {
            audience,
            title: dto.status === "PAID" ? "Payment verified" : "Payment needs attention",
            message: updated.moderationMessage ?? "Your payment status changed.",
            href: "/account?view=posts",
          },
        });
      }
      if (paymentChanged && dto.status === "PAID") {
        await tx.notification.create({
          data: {
            audience: "admin",
            title: "Payment verified",
            message: updated.displayName + " is ready for content approval.",
            href: "/profiles",
          },
        });
      }
      return updated;
    });
    if (paymentChanged && audience) this.notifications.publish(audience);
    if (paymentChanged && dto.status === "PAID") this.notifications.publish("admin");
    return result;
  }

  @Get("notifications/recipients")
  @Roles("Super Admin", "Admin")
  notificationRecipients(@Query("q") query?: string) {
    const q = typeof query === "string" ? query.trim().slice(0, 254) : "";
    return this.prisma.user.findMany({
      where: {
        ...notificationRecipient,
        ...(q ? { OR: [
          { displayName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ] } : {}),
      },
      orderBy: [{ displayName: "asc" }, { id: "asc" }],
      take: 30,
      select: { id: true, displayName: true, email: true },
    });
  }

  @Post("notifications/recipients/:id")
  @Roles("Super Admin", "Admin")
  async sendUserNotification(@Param("id") id: string, @Body() dto: SendPostNotificationDto) {
    const recipient = await this.prisma.user.findFirst({
      where: { ...notificationRecipient, id },
      select: { id: true, email: true },
    });
    if (!recipient) throw new NotFoundException("Post Ad user was not found");
    return this.sendNotification(recipient, "Message from Ourly Bookings", dto, "/account");
  }

  @Post("profiles/:id/notifications")
  async sendPostNotification(@Param("id") id: string, @Body() dto: SendPostNotificationDto) {
    const owner = await this.postNotificationRecipient(id);
    return this.sendNotification(owner, "Message about your post", dto, "/account?view=posts");
  }

  @Get("profiles/:id/notification-recipient")
  async postNotificationRecipient(@Param("id") id: string) {
    const profile = await this.prisma.profile.findFirst({
      where: { id, OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] },
      select: { owner: { select: { id: true, displayName: true, email: true } } },
    });
    if (!profile?.owner) throw new NotFoundException("Post owner was not found");
    return profile.owner;
  }

  private async sendNotification(recipient: { id: string; email: string }, title: string, dto: SendPostNotificationDto, href: string) {
    const message = dto.message.trim();
    if (!message) throw new BadRequestException("Enter a notification message");
    const channel = dto.channel ?? "website";
    const websiteSent = channel !== "email";
    if (websiteSent) {
      const audience = "advertiser:" + recipient.id;
      await this.prisma.notification.create({ data: { audience, title, message, href } });
      this.notifications.publish(audience);
    }
    if (channel !== "website") {
      try {
        await this.mailer.sendNotification(recipient.email, title, message);
      } catch {
        if (websiteSent) return { sent: false, websiteSent: true, emailSent: false };
        throw new ServiceUnavailableException("Email could not be sent. Please try again.");
      }
    }
    return { sent: true, websiteSent, emailSent: channel !== "website" };
  }

  @Patch("profiles/:id/rank")
  rankProfile(@Param("id") id: string, @Body() dto: RankProfileDto) {
    return this.prisma.profile.update({ where: { id }, data: dto });
  }

  @Delete("profiles/:id")
  deleteProfile(@Param("id") id: string) {
    return movePostToTrash(this.prisma, id);
  }

  @Get("posts/trash")
  postTrash() {
    return listPostTrash(this.prisma);
  }

  @Post("posts/trash/:id/restore")
  restoreTrashedPost(@Param("id") id: string) {
    return restorePost(this.prisma, id);
  }

  @Get("media")
  media() {
    return this.prisma.mediaAsset.findMany({
      where: { AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
      orderBy: { updatedAt: "desc" },
      take: 300,
      include: {
        profiles: {
          take: 5,
          include: { profile: { select: { id: true, displayName: true, slug: true } } },
        },
        _count: { select: { profiles: true } },
      },
    });
  }

  @Patch("media/:id")
  updateMedia(@Param("id") id: string, @Body() dto: UpdateMediaDto) {
    return this.prisma.mediaAsset.update({ where: { id }, data: dto });
  }

  @Delete("media/:id")
  async deleteMedia(@Param("id") id: string) {
    return this.images.remove(id);
  }

  @Get("locations")
  @Roles("Super Admin", "Admin")
  async locations() {
    const [states, posts, users] = await Promise.all([
      this.prisma.state.findMany({
        where: { country: { code: "IN" } },
        orderBy: { name: "asc" },
        select: {
          id: true, name: true, slug: true, type: true, isPublished: true,
          country: { select: { name: true, code: true } },
          cities: {
            orderBy: { name: "asc" },
            select: { id: true, name: true, slug: true, isPublished: true, source: true, requestedAt: true },
          },
        },
      }),
      this.prisma.profileLocation.groupBy({ by: ["cityId"], where: { isPrimary: true }, _count: { _all: true } }),
      this.prisma.user.groupBy({ by: ["cityId"], where: { cityId: { isSet: true } }, _count: { _all: true } }),
    ]);
    const postCounts = new Map(posts.map(({ cityId, _count }) => [cityId, _count._all]));
    const userCounts = new Map(users.map(({ cityId, _count }) => [cityId, _count._all]));
    return states.map(({ cities, ...state }) => ({
      ...state,
      cities: cities.map((city) => ({
        ...city,
        _count: { profiles: postCounts.get(city.id) ?? 0, users: userCounts.get(city.id) ?? 0 },
      })),
    }));
  }

  @Patch("locations/states/:id")
  @Roles("Super Admin", "Admin")
  async updateLocationState(@Param("id") id: string, @Body() dto: UpdateLocationStateDto) {
    const result = await this.prisma.state.updateMany({
      where: { id, country: { code: "IN" } },
      data: { isPublished: dto.isPublished },
    });
    if (!result.count) throw new NotFoundException("Indian state not found");
    return { isPublished: dto.isPublished };
  }

  @Post("locations/cities")
  @Roles("Super Admin", "Admin")
  async createCity(@Body() dto: CreateCityDto) {
    const state = await this.prisma.state.findFirst({
      where: { id: dto.stateId, country: { code: "IN" } }, select: { id: true },
    });
    if (!state) throw new NotFoundException("Indian state not found");
    const name = cityName(dto.name);
    try {
      return await this.prisma.city.create({
        data: { ...name, stateId: state.id, description: dto.description,
          source: "CUSTOM", isPublished: dto.isPublished ?? false },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("This city already exists in the state");
      throw error;
    }
  }

  @Patch("locations/cities/:id")
  @Roles("Super Admin", "Admin")
  async updateCity(@Param("id") id: string, @Body() dto: UpdateCityDto) {
    const city = await this.prisma.city.findFirst({ where: { id, ...indiaLocation } });
    if (!city) throw new NotFoundException("Indian city not found");
    if (dto.name && city.source !== "CUSTOM") throw new BadRequestException("Only custom cities can be renamed");
    try {
      return await this.prisma.city.update({
        where: { id },
        data: {
          ...(dto.name ? cityName(dto.name) : {}),
          description: dto.description,
          isPublished: dto.isPublished,
          ...(dto.isPublished ? { requestedAt: null } : {}),
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        throw new ConflictException("This city already exists in the state");
      throw error;
    }
  }

  @Get("pages")
  pages(@Query("group") group?: string, @Query("q") query?: string, @Query("page") rawPage?: string) {
    const page = rawPage === undefined ? 1 : Number(rawPage);
    if (!Number.isInteger(page) || page < 1 || page > 1000 || (query !== undefined && typeof query !== "string")) {
      throw new BadRequestException("Invalid page search");
    }
    return listWebsitePages(this.prisma, group ?? "core", query?.trim().slice(0, 100) ?? "", page);
  }

  @Put("pages/seo")
  @Roles("Super Admin", "Admin", "Content Editor")
  async saveWebsiteSeo(@Body() dto: WebsiteSeoDto) {
    const path = websitePath(dto.path);
    if (!await websitePageExists(this.prisma, path)) throw new NotFoundException("Website page not found");
    const title = dto.seoTitle.trim();
    const description = dto.metaDescription.trim();
    if (!title || !description) throw new BadRequestException("Title and description are required");
    const canonical = dto.canonicalUrl?.trim();
    const url = canonical ? URL.parse(canonical) : null;
    if (canonical && (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password || url.hash)) {
      throw new BadRequestException("Enter an absolute HTTP or HTTPS canonical URL without a fragment");
    }
    const data = {
      seoTitle: title, metaDescription: description, canonicalUrl: url?.href ?? null,
      ogTitle: dto.ogTitle?.trim() || null, ogDescription: dto.ogDescription?.trim() || null,
      robotsIndex: !lockedPage(path) && dto.robotsIndex,
      robotsFollow: path !== "/account" && path !== "/post-ad" && dto.robotsFollow,
    };
    return this.prisma.seoMeta.upsert({
      where: { entityType_entityId: { entityType: "PAGE", entityId: path } },
      create: { entityType: "PAGE", entityId: path, ...data },
      update: data, select: websiteSeoSelect,
    });
  }

  @Delete("pages/seo")
  async resetWebsiteSeo(@Query("path") value: string) {
    const path = websitePath(value);
    await this.prisma.seoMeta.deleteMany({ where: { entityType: "PAGE", entityId: path } });
    return { reset: true };
  }

  @Get("seo")
  async seo() {
    const [metadata, missingAlt, redirects] = await Promise.all([
      this.prisma.seoMeta.findMany({ orderBy: { updatedAt: "desc" }, take: 300 }),
      this.prisma.mediaAsset.findMany({
        where: {
          AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }],
          OR: [{ altText: "" }, { altText: { equals: "image", mode: "insensitive" } }],
        },
        select: { id: true, secureUrl: true, altText: true },
        take: 100,
      }),
      this.prisma.redirect.findMany({ orderBy: { updatedAt: "desc" }, take: 100 }),
    ]);
    return { metadata, missingAlt, redirects };
  }

  @Get("blog")
  async blogPosts() {
    const posts = await this.prisma.blogPost.findMany({
      where: { AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
      orderBy: { updatedAt: "desc" },
    });
    const metadata = await this.prisma.seoMeta.findMany({
      where: { entityType: "BLOG_POST", entityId: { in: posts.map((post) => post.id) } },
    });
    const seoById = new Map(metadata.map((seo) => [seo.entityId, seo]));
    const views = posts.length ? await this.prisma.analyticsEvent.groupBy({
      by: ["page"],
      where: { type: "PAGE_VIEW", page: { in: posts.map((post) => `/blog/${post.slug}`) } },
      _count: { _all: true },
    }) : [];
    const viewsByPage = new Map(views.map((entry) => [entry.page, entry._count._all]));
    return posts.map((post) => ({ ...post, seo: seoById.get(post.id) ?? null, views: viewsByPage.get(`/blog/${post.slug}`) ?? 0 }));
  }

  @Post("blog/:id/duplicate")
  async duplicateBlogPost(@Param("id") id: string) {
    const original = await this.prisma.blogPost.findUniqueOrThrow({ where: { id } });
    if (original.deletedAt) throw new BadRequestException("Deleted blogs cannot be duplicated");
    const copy = await this.prisma.blogPost.create({
      data: {
        title: `Copy of ${original.title}`.slice(0, 160),
        slug: `${original.slug}-copy-${Date.now().toString(36)}`,
        excerpt: original.excerpt,
        content: original.content as Prisma.InputJsonValue,
        authorName: original.authorName,
        status: "DRAFT",
      },
    });
    const seo = await this.prisma.seoMeta.findUnique({ where: { entityType_entityId: { entityType: "BLOG_POST", entityId: original.id } } });
    if (seo) await this.prisma.seoMeta.create({ data: {
      entityType: "BLOG_POST", entityId: copy.id,
      seoTitle: `Copy of ${seo.seoTitle}`.slice(0, 200), metaDescription: seo.metaDescription,
      focusKeyword: seo.focusKeyword,
    } });
    return copy;
  }

  @Delete("blog/:id")
  async deleteBlogPost(@Param("id") id: string) {
    await this.prisma.blogPost.update({ where: { id }, data: { deletedAt: new Date(), status: "ARCHIVED" } });
    return { deleted: true };
  }

  @Post("blog")
  async createBlogPost(@Body() dto: UpsertBlogPostDto) {
    const { seoTitle, metaDescription, focusKeyword, content, contentFormat, imageUrl, tags, featured, status, ...postData } = dto;
    const post = await this.prisma.blogPost.create({
      data: {
        ...postData,
        slug: normalizeSlug(postData.slug),
        content: { body: contentFormat === "HTML" ? cleanBlogHtml(content) : content, format: contentFormat ?? "TEXT", imageUrl: imageUrl ?? "", tags: tags?.split(",").map((tag) => tag.trim()).filter(Boolean) ?? [], featured: featured ?? false },
        featuredImageUrl: imageUrl || null,
        status,
        publishedAt: status === "PUBLISHED" ? new Date() : null,
      },
    });
    await this.prisma.seoMeta.create({
      data: { entityType: "BLOG_POST", entityId: post.id, seoTitle, metaDescription, focusKeyword },
    });
    return post;
  }

  @Patch("blog/:id")
  async updateBlogPost(@Param("id") id: string, @Body() dto: UpsertBlogPostDto) {
    const { seoTitle, metaDescription, focusKeyword, content, contentFormat, imageUrl, tags, featured, status, ...postData } = dto;
    const existing = await this.prisma.blogPost.findUniqueOrThrow({ where: { id } });
    const post = await this.prisma.blogPost.update({
      where: { id },
      data: {
        ...postData,
        slug: normalizeSlug(postData.slug),
        content: { body: contentFormat === "HTML" ? cleanBlogHtml(content) : content, format: contentFormat ?? "TEXT", imageUrl: imageUrl ?? "", tags: tags?.split(",").map((tag) => tag.trim()).filter(Boolean) ?? [], featured: featured ?? false },
        featuredImageUrl: imageUrl || null,
        status,
        publishedAt: status === "PUBLISHED" ? (existing.publishedAt ?? new Date()) : null,
      },
    });
    await this.prisma.seoMeta.upsert({
      where: { entityType_entityId: { entityType: "BLOG_POST", entityId: id } },
      update: { seoTitle, metaDescription, focusKeyword },
      create: { entityType: "BLOG_POST", entityId: id, seoTitle, metaDescription, focusKeyword },
    });
    return post;
  }

  @Put("seo/:entityType/:entityId")
  updateSeo(
    @Param("entityType") entityTypeParam: string,
    @Param("entityId") entityId: string,
    @Body() dto: UpdateSeoDto,
  ) {
    const entityType = entityTypeParam.toUpperCase() as EntityType;
    if (!Object.values(EntityType).includes(entityType)) {
      throw new BadRequestException("Unsupported SEO entity type");
    }
    return this.prisma.seoMeta.upsert({
      where: { entityType_entityId: { entityType, entityId } },
      update: dto,
      create: { entityType, entityId, ...dto },
    });
  }

  @Get("leads")
  leads() {
    return this.prisma.lead.findMany({
      where: { AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
  }

  @Patch("leads/:id")
  updateLead(@Param("id") id: string, @Body() dto: UpdateLeadDto) {
    return this.prisma.lead.update({ where: { id }, data: dto });
  }

  @Get("content-reports")
  reports() {
    return this.prisma.contentReport.findMany({
      orderBy: [{ priority: "desc" }, { createdAt: "desc" }],
      take: 200,
    });
  }

  @Patch("content-reports/:id")
  updateReport(@Param("id") id: string, @Body() dto: UpdateReportDto) {
    const closed = dto.status === "ACTIONED" || dto.status === "DISMISSED";
    return this.prisma.contentReport.update({
      where: { id },
      data: { ...dto, closedAt: closed ? new Date() : null },
    });
  }

  @Get("analytics/summary")
  async analytics() {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [total, byType, topProfiles] = await Promise.all([
      this.prisma.analyticsEvent.count({ where: { createdAt: { gte: since } } }),
      this.prisma.analyticsEvent.groupBy({
        by: ["type"],
        where: { createdAt: { gte: since } },
        _count: { _all: true },
      }),
      this.prisma.analyticsEvent.groupBy({
        by: ["profileId"],
        where: { createdAt: { gte: since }, profileId: { not: null } },
        _count: { _all: true },
        orderBy: { _count: { profileId: "desc" } },
        take: 10,
      }),
    ]);
    return { since, total, byType, topProfiles };
  }

  @Get("promotion-plans")
  @Roles("Super Admin", "Admin")
  promotionPlans() {
    return getPromotionSettings(this.prisma);
  }

  @Put("promotion-plans")
  @Roles("Super Admin", "Admin")
  async updatePromotionPlans(@Body() body: UpdateSettingDto) {
    const value = parsePromotionSettings(body.value);
    await this.prisma.siteSetting.upsert({
      where: { key: promotionSettingsKey },
      create: { key: promotionSettingsKey, value },
      update: { value },
    });
    return value;
  }

  @Get("settings")
  settings() {
    return this.prisma.siteSetting.findMany({ orderBy: { key: "asc" } });
  }

  @Put("settings/:key")
  async updateSetting(@Param("key") key: string, @Body() dto: UpdateSettingDto) {
    const normalizedKey = normalizeSlug(key).replace(/-/g, ".");
    if (normalizedKey === promotionSettingsKey) throw new BadRequestException("Use the promotion plans settings");
    let value: Prisma.InputJsonValue = dto.value as Prisma.InputJsonValue;
    if (normalizedKey === "home.banner") {
      const imageUrl = dto.value.imageUrl;
      if (typeof imageUrl !== "string") throw new BadRequestException("Select a banner photo");
      const image = await this.prisma.mediaAsset.findFirst({
        where: {
          secureUrl: imageUrl, folder: "banners", resourceType: "IMAGE",
          OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
        },
        select: { secureUrl: true },
      });
      if (!image) throw new BadRequestException("Banner photo was not found");
      value = image.secureUrl;
    }
    if (normalizedKey === "home.banner.content") {
      const { title, href } = dto.value;
      if (typeof title !== "string" || !title.trim() || title.trim().length > 120 ||
          typeof href !== "string" || href.length > 250 || !/^\/(?![\/\\])[^\\\s]*$/.test(href)) {
        throw new BadRequestException("Enter banner text and a valid website path");
      }
      value = { title: title.trim(), href };
    }
    const data = { value, isPublic: dto.isPublic };
    return this.prisma.siteSetting.upsert({
      where: { key: normalizedKey },
      update: data,
      create: { key: normalizedKey, ...data },
    });
  }
}

export function normalizeSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function promotionStart() {
  return new Date();
}

function promotionEnd(start: Date, days: number) {
  return new Date(start.getTime() + days * 24 * 60 * 60 * 1000);
}
