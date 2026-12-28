import { BadRequestException, Injectable, OnApplicationBootstrap } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { getIndiaLocations, slugifyLocation } from "./india-locations";

export const indiaLocation = { state: { is: { country: { is: { code: "IN" } } } } } as const;
export const activeIndiaCity = {
  isPublished: true,
  state: { is: { isPublished: true, country: { is: { code: "IN" } } } },
} as const;

export function cityName(value: string) {
  const name = value.normalize("NFKC").trim().replace(/\s+/gu, " ");
  if (!/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .’'()\-]{1,99}$/u.test(name)) {
    throw new BadRequestException("Enter a valid city name");
  }
  const slug = slugifyLocation(name) || name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/-$/u, "");
  return { name, slug };
}

export async function requireActiveIndiaCity(prisma: PrismaService, id: string, areaId?: string) {
  const city = await prisma.city.findFirst({
    where: {
      id,
      ...activeIndiaCity,
      ...(areaId ? { areas: { some: { id: areaId, isPublished: true } } } : {}),
    },
    select: { id: true },
  });
  if (!city) throw new BadRequestException("Select an active Indian city and a valid area");
  return city.id;
}

@Injectable()
export class IndiaLocationCatalog implements OnApplicationBootstrap {
  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap() {
    await Promise.all([
      this.prisma.$runCommandRaw({ createIndexes: "User", indexes: [{ key: { cityId: 1 }, name: "User_cityId_idx" }] }),
      this.prisma.$runCommandRaw({ createIndexes: "State", indexes: [{ key: { countryId: 1, code: 1 }, name: "State_countryId_code_idx" }] }),
      this.prisma.$runCommandRaw({ createIndexes: "City", indexes: [{ key: { stateId: 1, isPublished: 1, name: 1 }, name: "City_stateId_isPublished_name_idx" }] }),
    ]);
    await this.sync();
  }

  private async sync() {
    const india = await this.prisma.country.upsert({
      where: { code: "IN" },
      create: { code: "IN", name: "India", slug: "india" },
      update: {},
    });

    for (const region of getIndiaLocations()) {
      const state = await this.prisma.state.upsert({
        where: { countryId_slug: { countryId: india.id, slug: region.slug } },
        create: { countryId: india.id, slug: region.slug, name: region.name, type: region.type, code: region.code, isPublished: true },
        update: { code: region.code, type: region.type },
      });
      const existing = await this.prisma.city.findMany({
        where: { stateId: state.id }, select: { slug: true },
      });
      const slugs = new Set(existing.map(({ slug }) => slug));
      const missing = region.cities.filter((city) => !slugs.has(city.slug));
      if (!missing.length) continue;
      try {
        await this.prisma.city.createMany({
          data: missing.map((city) => ({ ...city, stateId: state.id, source: "CATALOG", isPublished: true })),
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
        // Another instance may be importing the same catalogue during a rolling deployment.
        for (const city of missing) {
          await this.prisma.city.upsert({
            where: { stateId_slug: { stateId: state.id, slug: city.slug } },
            create: { ...city, stateId: state.id, source: "CATALOG", isPublished: true },
            update: {},
          });
        }
      }
    }
  }
}
