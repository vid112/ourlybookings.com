import { BadRequestException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";

@Injectable()
export class R2StorageService {
  private client?: S3Client;
  constructor(private readonly config: ConfigService) {}

  async optimize(buffer: Buffer) {
    if (buffer.length > this.config.getOrThrow<number>("MAX_IMAGE_SIZE_MB") * 1024 * 1024)
      throw new BadRequestException("Image exceeds the upload size limit");
    try {
      const image = sharp(buffer, { limitInputPixels: 40_000_000 });
      const metadata = await image.metadata();
      if (!["jpeg", "png", "webp"].includes(metadata.format ?? "") || (metadata.pages ?? 1) > 1)
        throw new Error("Unsupported image");
      const quality = this.config.getOrThrow<number>("IMAGE_QUALITY");
      const main = image.clone().rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
        .webp({ quality }).toBuffer({ resolveWithObject: true });
      const thumbnail = image.rotate().resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
        .webp({ quality }).toBuffer();
      const [optimized, preview] = await Promise.all([main, thumbnail]);
      return { ...optimized, preview };
    } catch {
      throw new BadRequestException("Upload a valid JPG, PNG or WebP image");
    }
  }

  async put(key: string, body: Buffer, contentType = "image/webp") {
    await this.connection().send(new PutObjectCommand({
      Bucket: this.bucket(), Key: key, Body: body, ContentType: contentType,
    }));
  }

  async get(key: string) {
    const result = await this.connection().send(new GetObjectCommand({ Bucket: this.bucket(), Key: key }));
    if (!result.Body) throw new ServiceUnavailableException("Image storage returned an empty response");
    return Buffer.from(await result.Body.transformToByteArray());
  }

  async remove(key: string) {
    await this.connection().send(new DeleteObjectCommand({ Bucket: this.bucket(), Key: key }));
  }

  thumbnail(key: string) {
    return key.replace(/\.webp$/, ".thumb.webp");
  }

  private bucket() {
    const bucket = this.config.get<string>("R2_BUCKET_NAME");
    if (!bucket) throw new ServiceUnavailableException("R2 image storage is not configured");
    return bucket;
  }

  private connection() {
    if (this.client) return this.client;
    const accountId = this.config.get<string>("R2_ACCOUNT_ID");
    const endpoint = this.config.get<string>("R2_ENDPOINT") || (accountId && `https://${accountId}.r2.cloudflarestorage.com`);
    const accessKeyId = this.config.get<string>("R2_ACCESS_KEY_ID");
    const secretAccessKey = this.config.get<string>("R2_SECRET_ACCESS_KEY");
    if (!endpoint || !accessKeyId || !secretAccessKey)
      throw new ServiceUnavailableException("R2 image storage is not configured");
    this.client = new S3Client({
      region: this.config.get<string>("R2_REGION") || "auto", endpoint,
      credentials: { accessKeyId, secretAccessKey }, forcePathStyle: true, maxAttempts: 3,
      requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED",
    });
    return this.client;
  }
}
