import { BadRequestException, Body, Controller, Post, Req, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiTags } from "@nestjs/swagger";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { AdminAuthGuard } from "../auth/auth.guard";
import { LocalUploadDto } from "./dto/local-upload.dto";
import { MediaService, type UploadedImage } from "./media.service";

export const imageUpload = { limits: { fileSize: 10 * 1024 * 1024, files: 1 } };

@ApiTags("admin media")
@UseGuards(AdminAuthGuard)
@Controller("admin/media")
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post(["upload", "local-upload"])
  @UseInterceptors(FileInterceptor("file", imageUpload))
  upload(@UploadedFile() file: UploadedImage | undefined, @Body() dto: LocalUploadDto,
    @Req() request: AuthenticatedRequest) {
    if (!file) throw new BadRequestException("Select an image to upload");
    const banner = dto.kind === "banner";
    return this.media.upload(file, dto.altText, request.user.id, banner ? "banners" : "admin", banner ? "banner" : "admin");
  }
}
