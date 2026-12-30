import { getPromotionSettings } from "./promotion-settings";
import { NotificationsService } from "../notifications/notifications.service";
import { listPostTrash, movePostToTrash, restorePost } from "../../prisma/post-trash";
import {
  BadRequestException,
  Body,
  Controller,
  ConflictException,
  Logger,
  ServiceUnavailableException,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Throttle, minutes } from "@nestjs/throttler";
import { UserLocationDto } from "../auth/dto/register.dto";
import { cityName, requireActiveIndiaCity } from "../locations/location-catalog";
import { IsString, Matches, MaxLength } from "class-validator";
import { ConfigService } from "@nestjs/config";
import { FileInterceptor } from "@nestjs/platform-express";
import { MediaService, type UploadedImage } from "../media/media.service";
import { advertiserMediaFolder, belongsToAdvertiserAd } from "../media/r2-object-key";
import { signedPreviewUrl } from "../media/preview-signature";
import { imageUpload } from "../media/media.controller";
import { LocalUploadDto } from "../media/dto/local-upload.dto";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../prisma/prisma.service";
import { AuthGuard } from "../auth/auth.guard";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { TurnstileService } from "../auth/turnstile.service";
import {
  AttachMediaDto,
  ReorderAdvertiserMediaDto,
  CreateAdvertiserAdDto,
  SubmitAdvertiserAdDto,
  UpdateAdvertiserAdDto,
} from "./dto/advertiser-ad.dto";

class CityRequestDto {
  @Matches(/^[a-zA-Z0-9_-]{1,128}$/)
  stateId: string;

  @IsString()
  @MaxLength(100)
  name: string;
}

@ApiTags("advertiser")
@ApiCookieAuth("ourly_post_ad_access")
@UseGuards(AuthGuard)
@Controller("advertiser")
export class AdvertiserController {
  private readonly logger = new Logger(AdvertiserController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly turnstile: TurnstileService,
    private readonly images: MediaService,
    private readonly config: ConfigService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get("dashboard")
  async dashboard(@Req() request: AuthenticatedRequest) {
    const [user, active, expired, unpublished] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: request.user.id },
        select: {
          id: true,
          displayName: true,
          email: true,
          mobile: true,
          city: { select: { id: true, name: true, stateId: true } },
          emailVerifiedAt: true,
          mobileVerifiedAt: true,
          credits: true,
          createdAt: true,
        },
      }),
      this.prisma.profile.count({
        where: { ownerId: request.user.id, status: "PUBLISHED", AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
      }),
      this.prisma.profile.count({
        where: { ownerId: request.user.id, status: "ARCHIVED", OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] },
      }),
      this.prisma.profile.count({
        where: {
          ownerId: request.user.id,
          AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }],
          status: { in: ["DRAFT", "SCHEDULED"] },
        },
      }),
    ]);
    return { user, counts: { active, expired, unpublished } };
  }

  @Patch("location")
  async updateLocation(@Body() dto: UserLocationDto, @Req() request: AuthenticatedRequest) {
    await requireActiveIndiaCity(this.prisma, dto.cityId);
    return this.prisma.user.update({
      where: { id: request.user.id },
      data: { cityId: dto.cityId },
      select: { city: { select: { id: true, name: true, stateId: true } } },
    });
  }

  @Post("locations/requests")
  @Throttle({ default: { limit: 5, ttl: minutes(10) } })
  async requestCity(@Body() dto: CityRequestDto) {
    const state = await this.prisma.state.findFirst({
      where: { id: dto.stateId, isPublished: true, country: { code: "IN" } },
      select: { id: true },
    });
    if (!state) throw new BadRequestException("Select an active Indian state");
    const name = cityName(dto.name);
    const city = await this.prisma.city.upsert({
      where: { stateId_slug: { stateId: state.id, slug: name.slug } },
      create: { ...name, stateId: state.id, source: "CUSTOM", requestedAt: new Date(), isPublished: false },
      update: {},
      select: { isPublished: true, requestedAt: true },
    });
    if (city.isPublished || !city.requestedAt) throw new BadRequestException("This city already exists. Contact support if it is unavailable.");
    return { pending: true };
  }

  @Get("ads")
  async ads(@Req() request: AuthenticatedRequest) {
    const ads = await this.prisma.profile.findMany({
      where: { ownerId: request.user.id, AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
      orderBy: { updatedAt: "desc" },
      include: {
        categories: { include: { category: true } },
        locations: { include: { city: { include: { state: { include: { country: true } } } } } },
        services: { include: { service: true } },
        media: { orderBy: { sortOrder: "asc" }, include: { media: true } },
      },
    });
    const views = ads.length ? await this.prisma.analyticsEvent.groupBy({
      by: ["profileId"],
      where: { type: "PROFILE_VIEW", profileId: { in: ads.map(({ id }) => id) } },
      _count: { _all: true },
    }) : [];
    const viewsByAd = new Map(views.map((row) => [row.profileId, row._count._all]));
    const secret = this.config.getOrThrow<string>("POST_AD_JWT_SECRET");
    const localFrontend = this.config.get<string>("NODE_ENV") === "development"
      ? this.config.get<string>("FRONTEND_URL")?.replace(/\/$/, "") : undefined;
    return ads.map((ad) => ({ ...ad, views: viewsByAd.get(ad.id) ?? 0, media: ad.media.map((item) => ({
      ...item, media: { ...item.media, secureUrl: signedPreviewUrl(
        localFrontend ? `${localFrontend}/api/ad-media/${item.media.id}` : item.media.secureUrl,
        item.media.id, request.user.id, secret,
      ) },
    })) }));
  }

  private async requireActiveCategory(categoryId: string, subcategory?: string) {
    const category = await this.prisma.category.findFirst({
      where: { id: categoryId, isPublished: true, OR: [{ parentId: null }, { parentId: { isSet: false } }] },
      select: { id: true },
    });
    if (!category) throw new BadRequestException("Select an active category");
    if (!subcategory) return;
    const child = await this.prisma.category.findFirst({
      where: { parentId: categoryId, name: subcategory, isPublished: true },
      select: { id: true },
    });
    if (!child) throw new BadRequestException("Select an active subcategory for this category");
  }

  @Post("ads")
  async create(@Body() dto: CreateAdvertiserAdDto, @Req() request: AuthenticatedRequest) {
    const { cityId, areaId, categoryId, serviceIds, ...data } = dto;
    await requireActiveIndiaCity(this.prisma, cityId, areaId);
    await this.requireActiveCategory(categoryId, data.subcategory);
    const slug = await this.uniqueSlug(data.displayName);
    return this.prisma.profile.create({
      data: {
        ...data,
        slug,
        ownerId: request.user.id,
        status: "DRAFT",
        moderationStatus: "DRAFT",
        locations: { create: { cityId, areaId, isPrimary: true } },
        categories: { create: { categoryId } },
        ...(serviceIds?.length
          ? { services: { create: [...new Set(serviceIds)].map((serviceId) => ({ serviceId })) } }
          : {}),
      },
    });
  }

  @Patch("ads/:id")
  async update(
    @Param("id") id: string,
    @Body() dto: UpdateAdvertiserAdDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const { cityId, areaId, categoryId, serviceIds, ...data } = dto;
    const ownerId = request.user.id;
    const existing = await this.prisma.profile.findFirst({
      where: { id, ownerId, OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] },
      select: {
        updatedAt: true,
        status: true,
        locations: { select: { cityId: true, areaId: true, isPrimary: true } },
        categories: { select: { categoryId: true } },
        services: { select: { serviceId: true } },
      },
    });
    if (!existing) throw new BadRequestException("Advertisement was not found");
    if (categoryId || data.subcategory) {
      const selectedCategoryId = categoryId ?? existing.categories[0]?.categoryId;
      if (!selectedCategoryId) throw new BadRequestException("Select an active category");
      await this.requireActiveCategory(selectedCategoryId, data.subcategory);
    }
    if (cityId) await requireActiveIndiaCity(this.prisma, cityId, areaId);
    else if (areaId) throw new BadRequestException("Select a city for the area");

    const selectedLocation = existing.locations.find((location) => location.cityId === cityId);
    const locationChanges = cityId && (existing.locations.length !== 1 || !selectedLocation?.isPrimary ||
      selectedLocation.areaId !== (areaId ?? null));
    const categoryChanges = categoryId && (existing.categories.length !== 1 ||
      existing.categories[0]?.categoryId !== categoryId);
    const selectedServices = new Set(serviceIds);
    const currentServices = new Set(existing.services.map((service) => service.serviceId));
    const addedServices = serviceIds ? [...selectedServices].filter((serviceId) => !currentServices.has(serviceId)) : [];
    const removedServices = serviceIds ? [...currentServices].filter((serviceId) => !selectedServices.has(serviceId)) : [];

    const updateProfile = {
      where: {
        id,
        ownerId,
        updatedAt: existing.updatedAt,
        OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
      },
      data: {
        ...data,
        ...(existing.status === "PUBLISHED" ? { status: "DRAFT", publishedAt: null } : {}),
        moderationStatus: "DRAFT",
        moderationMessage: null,
      },
    } satisfies Prisma.ProfileUpdateArgs;

    try {
      if (!locationChanges && !categoryChanges && !addedServices.length && !removedServices.length) {
        return await this.prisma.profile.update(updateProfile);
      }
      return await this.prisma.$transaction(async (tx) => {
        const profile = await tx.profile.update(updateProfile);
        if (cityId && locationChanges) {
          await tx.profileLocation.deleteMany({ where: { profileId: id, cityId: { not: cityId } } });
          if (selectedLocation) {
            await tx.profileLocation.update({
              where: { profileId_cityId: { profileId: id, cityId } },
              data: { areaId: areaId ?? null, isPrimary: true },
            });
          } else {
            await tx.profileLocation.create({ data: { profileId: id, cityId, areaId, isPrimary: true } });
          }
        }
        if (categoryId && categoryChanges) {
          await tx.profileCategory.deleteMany({ where: { profileId: id, categoryId: { not: categoryId } } });
          if (!existing.categories.some((category) => category.categoryId === categoryId)) {
            await tx.profileCategory.create({ data: { profileId: id, categoryId } });
          }
        }
        if (removedServices.length) {
          await tx.profileService.deleteMany({ where: { profileId: id, serviceId: { in: removedServices } } });
        }
        if (addedServices.length) {
          await tx.profileService.createMany({ data: addedServices.map((serviceId) => ({ profileId: id, serviceId })) });
        }
        return profile;
      }, { timeout: 15_000 });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        this.logger.warn(`Ad edit failed for ${id} (${error.code})`);
        if (["P2025", "P2034", "P2002"].includes(error.code)) {
          throw new ConflictException("This ad changed during the save. Reload it and try again.");
        }
        if (error.code === "P2028") {
          throw new ServiceUnavailableException("The ad save timed out. Please try again.");
        }
      }
      throw error;
    }
  }

  @Post("ads/:id/media/upload")
  @UseInterceptors(FileInterceptor("file", imageUpload))
  async uploadImage(@Param("id") id: string, @UploadedFile() file: UploadedImage | undefined,
    @Body() dto: LocalUploadDto, @Req() request: AuthenticatedRequest) {
    if (!file) throw new BadRequestException("Select an image to upload");
    const profile = await this.owned(id, request.user.id);
    if (profile.status === "PUBLISHED") throw new BadRequestException("Published ads cannot be edited");
    const payment = dto.kind === "payment";
    const folder = payment ? `payments/${request.user.id}/${id}` : advertiserMediaFolder(profile.displayName, profile.adTitle, request.user.id, id);
    return this.images.upload(file, dto.altText, request.user.id, folder, payment ? "payment-proof" : "advertisement");
  }

  @Post("ads/:id/video/upload")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 50 * 1024 * 1024, files: 1 } }))
  async uploadVideo(@Param("id") id: string, @UploadedFile() file: UploadedImage | undefined,
    @Req() request: AuthenticatedRequest) {
    if (!file) throw new BadRequestException("Select a video to upload");
    const profile = await this.owned(id, request.user.id);
    if (profile.status === "PUBLISHED") throw new BadRequestException("Published ads cannot be edited");
    const existing = await this.prisma.profileMedia.count({ where: { profileId: id, role: "VIDEO" } });
    if (existing) throw new BadRequestException("Only one video is allowed");
    const media = await this.images.uploadVideo(file, request.user.id, advertiserMediaFolder(profile.displayName, profile.adTitle, request.user.id, id));
    await this.prisma.profileMedia.create({ data: { profileId: id, mediaId: media.id, role: "VIDEO", sortOrder: 10000 } });
    return media;
  }

  @Post("ads/:id/media")
  async attachMedia(
    @Param("id") id: string,
    @Body() dto: AttachMediaDto,
    @Req() request: AuthenticatedRequest,
  ) {
    const profile = await this.owned(id, request.user.id);
    if (profile.status === "PUBLISHED") throw new BadRequestException("Published ads cannot be edited");
    const media = await this.prisma.mediaAsset.findFirst({
      where: { id: dto.mediaId, createdById: request.user.id, AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
    });
    if (!media || media.resourceType !== "IMAGE" || media.tags.includes("payment-proof") ||
      (media.tags.includes("advertisement") && !belongsToAdvertiserAd(media.folder, request.user.id, id)))
      throw new BadRequestException("Uploaded image was not found");
    const count = await this.prisma.profileMedia.count({ where: { profileId: id, role: { not: "VIDEO" } } });
    const limit = this.config.getOrThrow<number>("MAX_IMAGES_PER_AD");
    if (count >= limit) throw new BadRequestException(`A maximum of ${limit} images is allowed`);
    return this.prisma.profileMedia.upsert({
      where: { profileId_mediaId: { profileId: id, mediaId: dto.mediaId } },
      update: {},
      create: {
        profileId: id,
        mediaId: dto.mediaId,
        role: count === 0 ? "PRIMARY" : "GALLERY",
        sortOrder: count,
      },
    });
  }

  @Patch("ads/:id/media/order")
  async reorderMedia(@Param("id") id: string, @Body() dto: ReorderAdvertiserMediaDto,
    @Req() request: AuthenticatedRequest) {
    const profile = await this.owned(id, request.user.id);
    if (profile.status === "PUBLISHED") throw new BadRequestException("Published ads cannot be edited");
    const media = await this.prisma.profileMedia.findMany({
      where: { profileId: id, role: { not: "VIDEO" } }, select: { mediaId: true },
    });
    const ids = media.map((item) => item.mediaId);
    if (!dto.mediaIds.length || new Set(dto.mediaIds).size !== dto.mediaIds.length ||
      dto.mediaIds.some((mediaId) => !ids.includes(mediaId)) || !dto.mediaIds.includes(dto.coverMediaId))
      throw new BadRequestException("Choose a valid photo order and cover");
    const omittedIds = ids.filter((mediaId) => !dto.mediaIds.includes(mediaId));
    await this.prisma.$transaction([
      ...omittedIds.map((mediaId) => this.prisma.profileMedia.delete({ where: { profileId_mediaId: { profileId: id, mediaId } } })),
      ...dto.mediaIds.map((mediaId, sortOrder) =>
      this.prisma.profileMedia.update({ where: { profileId_mediaId: { profileId: id, mediaId } },
        data: { sortOrder, role: mediaId === dto.coverMediaId ? "PRIMARY" : "GALLERY" } }),
      ),
    ]);
    for (const mediaId of omittedIds) {
      const asset = await this.prisma.mediaAsset.findUnique({ where: { id: mediaId } });
      if (asset?.createdById === request.user.id && belongsToAdvertiserAd(asset.folder, request.user.id, id))
        await this.images.remove(mediaId);
    }
    return { ordered: true };
  }

  @Delete("ads/:id/media/:mediaId")
  async removeMedia(
    @Param("id") id: string,
    @Param("mediaId") mediaId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const profile = await this.owned(id, request.user.id);
    if (profile.status === "PUBLISHED") throw new BadRequestException("Published ads cannot be edited");
    await this.prisma.profileMedia.delete({
      where: { profileId_mediaId: { profileId: id, mediaId } },
    });
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id: mediaId } });
    if (asset?.createdById === request.user.id && belongsToAdvertiserAd(asset.folder, request.user.id, id)) {
      await this.images.remove(mediaId);
    }
    return { deleted: true };
  }

  @Post("ads/:id/submit")
  async submit(
    @Param("id") id: string,
    @Body() dto: SubmitAdvertiserAdDto,
    @Req() request: AuthenticatedRequest,
  ) {
    if (!dto.mediaConsentConfirmed) throw new BadRequestException("Media ownership and consent confirmation is required");
    await this.turnstile.verify(dto.turnstileToken, request.ip);
    const profile = await this.prisma.profile.findFirst({
      where: { id, ownerId: request.user.id, AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
      include: { media: true, locations: true, categories: true },
    });
    if (!profile) throw new BadRequestException("Advertisement was not found");
    if (profile.status === "PUBLISHED") throw new BadRequestException("Save your edits before submitting");
    if (!profile.media.some((item) => item.role !== "VIDEO"))
      throw new BadRequestException("Upload at least one image before submitting");
    if (!profile.locations.length || !profile.categories.length)
      throw new BadRequestException("Category and city are required");
    await Promise.all(profile.categories.map(({ categoryId }) => this.requireActiveCategory(categoryId)));
    const location = profile.locations.find((item) => item.isPrimary) ?? profile.locations[0];
    if (location) await requireActiveIndiaCity(this.prisma, location.cityId, location.areaId ?? undefined);
    const paymentProof = await this.prisma.mediaAsset.findFirst({
      where: {
        id: dto.paymentProofMediaId,
        createdById: request.user.id,
        resourceType: "IMAGE",
        OR: [{ folder: `payments/${request.user.id}/${id}` }, { cloudinaryPublicId: { not: { startsWith: "r2/" } } }],
        AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }],
      },
      select: { id: true, secureUrl: true },
    });
    if (!paymentProof) throw new BadRequestException("Upload a valid payment screenshot");
    const { plans } = await getPromotionSettings(this.prisma);
    const plan = plans[dto.promotionPlan];
    const preservePayment = profile.paymentStatus === "PAID"
      && profile.promotionPlan === dto.promotionPlan
      && profile.paymentProofMediaId === paymentProof.id;
    if (profile.paymentStatus === "PAID" && profile.promotionPlan !== dto.promotionPlan
      && profile.paymentProofMediaId === paymentProof.id) {
      throw new BadRequestException("Upload a new payment screenshot for the selected promotion plan");
    }
    const previousTerms = profile.promotionPlan === dto.promotionPlan && profile.paymentProofMediaId === paymentProof.id
      && (profile.paymentStatus === "PAID" || profile.paymentStatus === "PENDING");
    if (!previousTerms && dto.quotedAmount !== undefined && dto.quotedAmount !== plan.amount) {
      throw new ConflictException("The promotion price changed. Refresh Post Ad and review the current price before submitting.");
    }
    const audience = "advertiser:" + request.user.id;
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.profile.update({
      where: { id, ownerId: request.user.id, updatedAt: profile.updatedAt },
      data: {
        moderationStatus: "PENDING",
        paymentStatus: preservePayment ? "PAID" : "PENDING",
        promotionPlan: dto.promotionPlan,
        promotionAmount: previousTerms ? profile.promotionAmount : plan.amount,
        promotionDurationDays: previousTerms ? profile.promotionDurationDays : plan.durationDays,
        promotionWindow: previousTerms ? profile.promotionWindow : plan.window,
        paymentProofMediaId: paymentProof.id,
        paymentProofUrl: paymentProof.secureUrl,
        paymentReference: preservePayment ? profile.paymentReference : dto.paymentReference,
        ...(!preservePayment ? {
          paymentSubmittedAt: new Date(),
          paymentVerifiedAt: null,
          paymentVerifiedById: null,
          promotionStartsAt: null,
          promotionEndsAt: null,
        } : {}),
        adminPriority: previousTerms ? profile.adminPriority : plan.priority,
        moderationMessage: preservePayment
          ? "Updated advertisement submitted for admin approval."
          : "Payment proof submitted. Waiting for admin verification.",
        submittedAt: new Date(),
      },
      });
      await tx.consentRecord.create({
        data: { profileId: id, consentType: "MEDIA_OWNERSHIP", evidenceRef: `advertiser:${request.user.id}:submission`, grantedAt: new Date() },
      });
      await tx.notification.create({
        data: {
          audience: "admin",
          title: preservePayment ? "Updated post submitted" : "Post payment proof submitted",
          message: updated.displayName + (preservePayment ? " is ready for review." : " is waiting for payment verification."),
          href: preservePayment ? "/profiles" : "/payments",
        },
      });
      await tx.notification.create({
        data: {
          audience,
          title: "Post submitted",
          message: preservePayment
            ? "Your updated post is awaiting approval."
            : "Your post and payment proof were received. Payment verification is pending.",
          href: "/account?view=posts",
        },
      });
      return updated;
    });
    this.notifications.publish("admin");
    this.notifications.publish(audience);
    return result;
  }

  @Delete("ads/:id")
  remove(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    return movePostToTrash(this.prisma, id, request.user.id);
  }

  @Get("posts/trash")
  postTrash(@Req() request: AuthenticatedRequest) {
    return listPostTrash(this.prisma, request.user.id);
  }

  @Post("posts/trash/:id/restore")
  restoreTrashedPost(@Param("id") id: string, @Req() request: AuthenticatedRequest) {
    return restorePost(this.prisma, id, request.user.id);
  }

  private async owned(id: string, ownerId: string) {
    const profile = await this.prisma.profile.findFirst({
      where: { id, ownerId, AND: [{ OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] }] },
    });
    if (!profile) throw new BadRequestException("Advertisement was not found");
    return profile;
  }

  private async uniqueSlug(name: string) {
    const base =
      name
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "listing";
    for (let suffix = 0; suffix < 100; suffix += 1) {
      const slug = suffix ? `${base}-${suffix + 1}` : base;
      if (!(await this.prisma.profile.findUnique({ where: { slug } }))) return slug;
    }
    return `${base}-${Date.now()}`;
  }
}
