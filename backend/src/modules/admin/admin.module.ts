import { MediaModule } from "../media/media.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdminController } from "./admin.controller";

@Module({ imports: [AuthModule, MediaModule, NotificationsModule], controllers: [AdminController] })
export class AdminModule {}
