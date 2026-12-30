import { Type } from "class-transformer";
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

export class UpdateMediaDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(240)
  altText?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  caption?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  focalX?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1)
  focalY?: number;

  @IsOptional()
  @IsIn(["ACTIVE", "REVIEW", "ARCHIVED"])
  usageStatus?: string;
}

export class UpdateLocationStateDto {
  @IsBoolean()
  isPublished: boolean;
}

export class CreateCityDto {
  @IsString()
  stateId: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}

export class UpdateCityDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}

export class UpdateLeadDto {
  @IsIn(["NEW", "CONTACTED", "QUALIFIED", "CLOSED", "SPAM"])
  status: "NEW" | "CONTACTED" | "QUALIFIED" | "CLOSED" | "SPAM";
}

export class UpdateReportDto {
  @IsIn(["OPEN", "TRIAGED", "ACTIONED", "DISMISSED"])
  status: "OPEN" | "TRIAGED" | "ACTIONED" | "DISMISSED";

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  actionTaken?: string;
}

export class UpdateSeoDto {
  @IsString()
  @MinLength(10)
  @MaxLength(200)
  seoTitle: string;

  @IsString()
  @MinLength(20)
  @MaxLength(500)
  metaDescription: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  canonicalUrl?: string;

  @IsOptional()
  @IsBoolean()
  robotsIndex?: boolean;

  @IsOptional()
  @IsBoolean()
  robotsFollow?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  focusKeyword?: string;
}

export class UpsertBlogPostDto {
  @IsString() @MinLength(3) @MaxLength(160) title: string;
  @IsString() @MinLength(3) @MaxLength(180) slug: string;
  @IsString() @MinLength(20) @MaxLength(500) excerpt: string;
  @IsString() @MinLength(50) @MaxLength(50000) content: string;
  @IsString() @MinLength(2) @MaxLength(100) authorName: string;
  @IsIn(["DRAFT", "PUBLISHED", "ARCHIVED"]) status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  @IsString() @MinLength(10) @MaxLength(200) seoTitle: string;
  @IsString() @MinLength(20) @MaxLength(500) metaDescription: string;
  @IsOptional() @IsString() @MaxLength(160) focusKeyword?: string;
  @IsOptional() @IsIn(["HTML", "TEXT"]) contentFormat?: "HTML" | "TEXT";
  @IsOptional() @IsUrl({ protocols: ["http", "https"], require_protocol: true, require_tld: false }) imageUrl?: string;
  @IsOptional() @IsString() @MaxLength(500) tags?: string;
  @IsOptional() @IsBoolean() featured?: boolean;
}

export class UpdateSettingDto {
  @IsObject()
  value: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class ImportSourceDto {
  @IsUrl({ protocols: ["https"], require_protocol: true })
  sourceUrl: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  imageLimit?: number;
}

export class ModerateProfileDto {
  @IsIn(["APPROVED", "REJECTED", "CHANGES_REQUESTED"])
  decision: "APPROVED" | "REJECTED" | "CHANGES_REQUESTED";

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  message?: string;

  @IsOptional()
  @IsIn(["NOT_REQUIRED", "PENDING", "PAID", "FAILED"])
  paymentStatus?: "NOT_REQUIRED" | "PENDING" | "PAID" | "FAILED";
}

export class VerifyPaymentDto {
  @IsIn(["PAID", "FAILED"])
  status: "PAID" | "FAILED";

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;
}

export class RankProfileDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000000)
  promotionAmount: number;

  @Type(() => Number)
  @IsInt()
  @Min(-10000)
  @Max(10000)
  adminPriority: number;
}

export class CreateCategoryDto {
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  parentId?: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(100)
  slug!: string;
}

export class UpdateCategoryDto {
  @IsOptional()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  @MaxLength(100)
  slug?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  icon?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  imageUrl?: string;

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;
}

export class SendPostNotificationDto {
  @IsOptional()
  @IsIn(["email", "website", "both"])
  channel?: "email" | "website" | "both";

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  message!: string;
}
