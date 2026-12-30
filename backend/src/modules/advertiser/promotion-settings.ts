import { BadRequestException } from "@nestjs/common";
import type { PrismaService } from "../../prisma/prisma.service";

export const promotionSettingsKey = "post.ad.promotion";
export const promotionPlanIds = ["PRIME", "VIP", "HIGHLIGHT"] as const;
export type PromotionPlanId = typeof promotionPlanIds[number];

type PromotionPlanSettings = { amount: number; durationDays: number; priority: number; window: string };
export type PromotionSettings = {
  plans: Record<PromotionPlanId, PromotionPlanSettings>;
  payment: { accountName: string; upiId: string; qrUrl: string };
};

const defaults: PromotionSettings = {
  plans: {
    PRIME: { amount: 450, durationDays: 3, priority: 100, window: "Daily 6 PM to 3 PM" },
    VIP: { amount: 750, durationDays: 3, priority: 200, window: "Daily 6 PM to 3 PM" },
    HIGHLIGHT: { amount: 1000, durationDays: 3, priority: 300, window: "Daily 6 PM to 3 PM" },
  },
  payment: { accountName: "", upiId: "", qrUrl: "" },
};

export async function getPromotionSettings(prisma: PrismaService): Promise<PromotionSettings> {
  const saved = await prisma.siteSetting.findUnique({ where: { key: promotionSettingsKey }, select: { value: true } });
  return saved ? parsePromotionSettings(saved.value) : defaults;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function integer(value: unknown, min: number, max: number, field: string) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    throw new BadRequestException(`${field} must be between ${min} and ${max}`);
  }
  return value;
}

function text(value: unknown, max: number, field: string) {
  if (typeof value !== "string" || value.trim().length > max) throw new BadRequestException(`Check ${field}`);
  return value.trim();
}

export function parsePromotionSettings(value: unknown): PromotionSettings {
  const input = record(value);
  const plans = record(input.plans);
  const parsePlan = (id: PromotionPlanId): PromotionPlanSettings => {
    const plan = record(plans[id]);
    const window = text(plan.window, 120, `${id} daily window`);
    if (!window) throw new BadRequestException(`Enter the ${id} daily window`);
    return {
      amount: integer(plan.amount, 1, 1_000_000, `${id} price`),
      durationDays: integer(plan.durationDays, 1, 365, `${id} duration`),
      priority: integer(plan.priority, 0, 100_000, `${id} priority`),
      window,
    };
  };

  const payment = record(input.payment);
  const accountName = text(payment.accountName, 120, "payment account name");
  const upiId = text(payment.upiId, 120, "UPI ID");
  const qrUrl = text(payment.qrUrl, 500, "payment QR URL");
  if (upiId && !/^[a-z0-9._-]+@[a-z0-9.-]+$/i.test(upiId)) {
    throw new BadRequestException("Enter a valid UPI ID");
  }
  if (qrUrl && !/^\/(?![\/\\])[^\s\\]+$/.test(qrUrl)) {
    let url: URL;
    try { url = new URL(qrUrl); } catch { throw new BadRequestException("Enter a valid QR URL"); }
    if (url.protocol !== "https:" || url.username || url.password) {
      throw new BadRequestException("Use an HTTPS QR URL or a website image path");
    }
  }

  return { plans: { PRIME: parsePlan("PRIME"), VIP: parsePlan("VIP"), HIGHLIGHT: parsePlan("HIGHLIGHT") },
    payment: { accountName, upiId, qrUrl } };
}
