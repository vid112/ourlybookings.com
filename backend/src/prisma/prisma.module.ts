import { Global, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { resolveMongoSrvUrl } from "./resolve-mongo-srv-url";
import { PrismaService } from "./prisma.service";

@Global()
@Module({
  providers: [{
    provide: PrismaService,
    inject: [ConfigService],
    useFactory: async (config: ConfigService) => new PrismaService(
      await resolveMongoSrvUrl(config.getOrThrow<string>("DATABASE_URL")),
    ),
  }],
  exports: [PrismaService],
})
export class PrismaModule {}
