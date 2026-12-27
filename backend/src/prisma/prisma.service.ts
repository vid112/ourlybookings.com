import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(databaseUrl: string) {
    super({ datasourceUrl: databaseUrl });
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
