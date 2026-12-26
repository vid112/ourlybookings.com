import { AuthModule } from "../auth/auth.module";
import { MediaModule } from "../media/media.module";
import { Module } from "@nestjs/common";
import { PublicController } from "./public.controller";

@Module({ imports: [MediaModule, AuthModule], controllers: [PublicController] })
export class PublicModule {}
