import { BadRequestException, Controller, Get, Header, NotFoundException, Param } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { activeIndiaCity } from "./location-catalog";

@Controller("api/locations")
export class LocationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("states")
  @Header("Cache-Control", "private, max-age=30, must-revalidate")
  states() {
    return this.prisma.state.findMany({
      where: { isPublished: true, country: { code: "IN" } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, slug: true, code: true, type: true },
    });
  }

  @Get("cities/:stateCode")
  @Header("Cache-Control", "private, max-age=30, must-revalidate")
  async cities(@Param("stateCode") value: string) {
    const stateCode = value.toUpperCase();
    if (!/^[A-Z]{2}$/.test(stateCode)) throw new BadRequestException("Invalid Indian state code");
    const state = await this.prisma.state.findFirst({
      where: { code: stateCode, isPublished: true, country: { code: "IN" } },
      select: { id: true },
    });
    if (!state) throw new NotFoundException("State is unavailable");
    return this.prisma.city.findMany({
      where: { stateId: state.id, ...activeIndiaCity },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: {
        id: true, name: true, slug: true, latitude: true, longitude: true,
        areas: { where: { isPublished: true }, orderBy: { name: "asc" }, select: { id: true, name: true, slug: true } },
      },
    });
  }
}
