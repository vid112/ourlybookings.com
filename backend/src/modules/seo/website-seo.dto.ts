import { IsBoolean, IsOptional, IsString, Length, MaxLength } from "class-validator";

export class WebsiteSeoDto {
  @IsString() @MaxLength(320)
  path: string;

  @IsString() @Length(1, 120)
  seoTitle: string;

  @IsString() @Length(1, 320)
  metaDescription: string;

  @IsOptional() @IsString() @MaxLength(500)
  canonicalUrl?: string;

  @IsOptional() @IsString() @MaxLength(120)
  ogTitle?: string;

  @IsOptional() @IsString() @MaxLength(320)
  ogDescription?: string;

  @IsBoolean()
  robotsIndex: boolean;

  @IsBoolean()
  robotsFollow: boolean;
}
