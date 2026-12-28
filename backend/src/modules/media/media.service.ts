import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../../prisma/prisma.service";
import { R2StorageService } from "./r2-storage.service";
import { namedMediaKey } from "./r2-object-key";

export type UploadedImage = { buffer: Buffer; mimetype?: string; originalname?: string };
const active = { OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] } as const;

@Injectable()
export class MediaService {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly r2: R2StorageService,
  ) {}

  async upload(file: UploadedImage, altText: string, userId: string, folder: string, tag: string) {
    const image = await this.r2.optimize(file.buffer);
    const id = randomUUID();
    const key = tag === "advertisement"
      ? namedMediaKey(folder, file.originalname, id, "webp")
      : `${folder}/${id}.webp`;
    const origin = (tag === "category" ? this.config.get<string>("R2_PUBLIC_URL") : undefined) || this.config.getOrThrow<string>("MEDIA_API_URL");
    const base = origin.replace(/\/$/, "");
    const secureUrl = `${base}/api/v1/public/media/${id}`;
    let originalStored = false;
    try {
      await this.r2.put(key, image.data);
      originalStored = true;
      await this.r2.put(this.r2.thumbnail(key), image.preview);
    } catch (error) {
      if (originalStored) await Promise.allSettled([this.r2.remove(key), this.r2.remove(this.r2.thumbnail(key))]);
      throw new ServiceUnavailableException("Image storage is unavailable. Please try again later.");
    }
    try {
      return await this.prisma.mediaAsset.create({
        data: {
          id, cloudinaryPublicId: `r2/${key}`, assetId: `r2-${id}`, secureUrl,
          resourceType: "IMAGE", format: "webp", bytes: image.data.length,
          width: image.info.width, height: image.info.height, folder,
          altText, tags: [tag], createdById: userId,
        },
        select: { id: true, secureUrl: true, width: true, height: true },
      });
    } catch (error) {
      await Promise.allSettled([this.r2.remove(key), this.r2.remove(this.r2.thumbnail(key))]);
      throw error;
    }
  }

  async uploadVideo(file: UploadedImage, userId: string, folder: string) {
    const mime = file.mimetype;
    if (!mime || !["video/mp4", "video/webm"].includes(mime) || file.buffer.length > 50 * 1024 * 1024)
      throw new BadRequestException("Upload an MP4 or WebM video up to 50 MB");
    const signature = file.buffer.subarray(0, 16);
    const valid = mime === "video/mp4"
      ? signature.toString("ascii", 4, 8) === "ftyp"
      : signature.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
    if (!valid) throw new BadRequestException("Invalid video file");
    const id = randomUUID();
    const key = namedMediaKey(folder, file.originalname, id, mime === "video/mp4" ? "mp4" : "webm");
    const secureUrl = `${this.config.getOrThrow<string>("MEDIA_API_URL").replace(/\/$/, "")}/api/v1/public/media/${id}`;
    await this.r2.put(key, file.buffer, mime);
    try {
      return await this.prisma.mediaAsset.create({
        data: { id, cloudinaryPublicId: `r2/${key}`, assetId: `r2-${id}`, secureUrl,
          resourceType: "VIDEO", format: mime === "video/mp4" ? "mp4" : "webm", bytes: file.buffer.length,
          folder, altText: "Advertisement video", tags: ["advertisement-video"], createdById: userId },
        select: { id: true, secureUrl: true },
      });
    } catch (error) {
      await this.r2.remove(key);
      throw error;
    }
  }

  async read(id: string, thumb: boolean, ownerId?: string, admin = false) {
    const asset = await this.prisma.mediaAsset.findFirst({
      where: {
        AND: [{ OR: [{ id }, { cloudinaryPublicId: `database/${id}` }] }, { OR: [...active.OR] }],
      },
      select: { id: true, tags: true, folder: true, secureUrl: true, createdById: true, resourceType: true, format: true,
        cloudinaryPublicId: true, imageData: true, imageMimeType: true },
    });
    if (!asset) throw new NotFoundException("Image not found");
    const payment = asset.tags.includes("payment-proof") || Boolean(await this.prisma.profile.findFirst({
      where: { paymentProofMediaId: asset.id }, select: { id: true },
    }));
    const published = !payment && (
      asset.tags.includes("banner") ||
      (asset.tags.includes("category") && Boolean(await this.prisma.category.findFirst({
        where: { imageUrl: asset.secureUrl, isPublished: true }, select: { id: true },
      }))) ||
      Boolean(await this.prisma.profileMedia.findFirst({
        where: { mediaId: asset.id, profile: { status: "PUBLISHED", OR: [...active.OR] } },
        select: { mediaId: true },
      })) ||
      Boolean(await this.prisma.blogPost.findFirst({
        where: { featuredImageUrl: asset.secureUrl, status: "PUBLISHED", OR: [...active.OR] },
        select: { id: true },
      }))
    );
    if (!published && !admin && (!ownerId || ownerId !== asset.createdById))
      throw new NotFoundException("Image not found");
    if (asset.cloudinaryPublicId.startsWith("r2/")) {
      const key = asset.cloudinaryPublicId.slice(3);
      const video = asset.resourceType === "VIDEO";
      return { image: await this.r2.get(video ? key : thumb ? this.r2.thumbnail(key) : key), mime: video ? `video/${asset.format}` : "image/webp", published };
    }
    if (!asset.imageData || !asset.imageMimeType) throw new NotFoundException("Image not found");
    return { image: Buffer.from(asset.imageData), mime: asset.imageMimeType, published };
  }

  async remove(id: string) {
    const asset = await this.prisma.mediaAsset.findUniqueOrThrow({ where: { id } });
    const [profile, proof, category, banner, blog, homeEditor] = await Promise.all([
      this.prisma.profileMedia.findFirst({ where: { mediaId: id }, select: { mediaId: true } }),
      this.prisma.profile.findFirst({ where: { paymentProofMediaId: id }, select: { id: true } }),
      this.prisma.category.findFirst({ where: { imageUrl: asset.secureUrl }, select: { id: true } }),
      this.prisma.siteSetting.findUnique({ where: { key: "home.banner" }, select: { value: true } }),
      this.prisma.blogPost.findFirst({ where: { featuredImageUrl: asset.secureUrl, OR: [...active.OR] }, select: { id: true } }),
      this.prisma.siteSetting.findUnique({ where: { key: "home.editor" }, select: { value: true } }),
    ]);
    const rows = (homeEditor?.value as { rows?: { image?: unknown }[] } | undefined)?.rows;
    const inHomeEditor = Array.isArray(rows) && rows.some((row) => row?.image === asset.secureUrl);
    if (profile || proof || category || blog || banner?.value === asset.secureUrl || inHomeEditor) throw new BadRequestException("Image is still in use");
    await this.prisma.mediaAsset.update({
      where: { id }, data: { deletedAt: new Date(), usageStatus: "ARCHIVED" },
    });
    if (asset.cloudinaryPublicId.startsWith("r2/")) {
      const key = asset.cloudinaryPublicId.slice(3);
      await Promise.all([this.r2.remove(key), ...(asset.resourceType === "VIDEO" ? [] : [this.r2.remove(this.r2.thumbnail(key))])]);
    }
    return { deleted: true };
  }
}
