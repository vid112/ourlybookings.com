import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: ConfigService) {
    super({ datasourceUrl: config.getOrThrow<string>("DATABASE_URL") });
  }

  async onModuleInit() {
    await this.$connect();
    await this.$runCommandRaw({
      createIndexes: "User",
      indexes: [
        {
          key: { googleSubject: 1 },
          name: "User_googleSubject_partial",
          unique: true,
          partialFilterExpression: { googleSubject: { $type: "string" } },
        },
      ],
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
