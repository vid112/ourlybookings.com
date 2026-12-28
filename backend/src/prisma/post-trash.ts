import { NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { PrismaService } from "./prisma.service";

const day = 86_400_000;
const retention = 30 * day;
const active: Prisma.ProfileWhereInput = { OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }] };

export async function movePostToTrash(db: PrismaService, id: string, ownerId?: string) {
  const result = await db.profile.updateMany({
    where: { id, ownerId, ...active },
    data: { deletedAt: new Date(), status: "ARCHIVED", publishedAt: null },
  });
  if (!result.count) throw new NotFoundException("Post not found");
  return { deleted: true };
}

export async function listPostTrash(db: PrismaService, ownerId?: string) {
  const now = Date.now();
  const rows = await db.profile.findMany({
    where: { ownerId, deletedAt: { gt: new Date(now - retention) } },
    select: { id: true, displayName: true, deletedAt: true },
    orderBy: { deletedAt: "desc" },
  });
  return rows.map(({ deletedAt, ...row }) => {
    const expiresAt = new Date(deletedAt!.getTime() + retention);
    return { ...row, deletedAt, expiresAt, daysLeft: Math.ceil((expiresAt.getTime() - now) / day) };
  });
}

export async function restorePost(db: PrismaService, id: string, ownerId?: string) {
  const result = await db.profile.updateMany({
    where: { id, ownerId, deletedAt: { gt: new Date(Date.now() - retention) } },
    data: {
      deletedAt: null, status: "DRAFT", moderationStatus: "DRAFT",
      publishedAt: null, scheduledAt: null, promotionStartsAt: null, promotionEndsAt: null,
    },
  });
  if (!result.count) throw new NotFoundException("Post is unavailable or has expired");
  return { restored: true };
}

export async function purgeExpiredPosts(db: PrismaService) {
  const eligible: Prisma.ProfileWhereInput = {
    deletedAt: { lte: new Date(Date.now() - retention) },
    paymentStatus: "NOT_REQUIRED",
    AND: ["paymentReference", "paymentProofMediaId", "paymentProofUrl", "paymentSubmittedAt", "paymentVerifiedAt"].map(
      (field): Prisma.ProfileWhereInput => ({ OR: [{ [field]: null }, { [field]: { isSet: false } }] }),
    ),
    leads: { none: {} },
    analyticsEvents: { none: {} },
    consents: { none: {} },
    verification: { is: null },
  };
  const expired = await db.profile.findMany({ where: eligible, select: { id: true }, take: 100 });
  for (const { id } of expired) {
    await db.$transaction(async (tx) => {
      const removed = await tx.profile.deleteMany({ where: { id, ...eligible } });
      if (!removed.count) return;
      await tx.profileCategory.deleteMany({ where: { profileId: id } });
      await tx.profileLocation.deleteMany({ where: { profileId: id } });
      await tx.profileService.deleteMany({ where: { profileId: id } });
      await tx.profileMedia.deleteMany({ where: { profileId: id } });
    });
  }
}
