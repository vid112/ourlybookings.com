import { adminApi } from "@/lib/api";
import { PromotionPlanEditor, type PromotionSettings } from "./promotion-plan-editor";

export default async function PromotionPlansPage() {
  const settings = await adminApi<PromotionSettings>("/admin/promotion-plans");
  if (!settings) return <p role="alert">Promotion plans could not be loaded.</p>;
  return <PromotionPlanEditor initial={settings} />;
}
