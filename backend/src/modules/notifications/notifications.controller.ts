import { Controller, Post, Req, UseGuards } from "@nestjs/common";
import { AdminAuthGuard, AuthGuard } from "../auth/auth.guard";
import type { AuthenticatedRequest } from "../auth/auth.types";
import { Roles } from "../auth/roles.decorator";
import { RolesGuard } from "../auth/roles.guard";
import { NotificationsService } from "./notifications.service";

@Controller()
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Post("advertiser/notifications/connect")
  @UseGuards(AuthGuard)
  advertiser(@Req() request: AuthenticatedRequest) {
    return this.notifications.issue("advertiser:" + request.user.id, request.get("origin") ?? "");
  }

  @Post("admin/notifications/connect")
  @UseGuards(AdminAuthGuard, RolesGuard)
  @Roles("Super Admin", "Admin", "Content Editor")
  admin(@Req() request: AuthenticatedRequest) {
    return this.notifications.issue("admin", request.get("origin") ?? "");
  }
}
