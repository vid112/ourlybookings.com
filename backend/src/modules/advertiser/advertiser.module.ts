import { MediaModule } from "../media/media.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AdvertiserController } from "./advertiser.controller";

@Module({ imports: [AuthModule, MediaModule, NotificationsModule], controllers: [AdvertiserController] })
export class AdvertiserModule {}
