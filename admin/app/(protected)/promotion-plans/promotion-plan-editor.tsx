"use client";

import { useState, type FormEvent } from "react";
import { request } from "@/components/admin-module";

const plans = [["PRIME", "Prime"], ["VIP", "VIP"], ["HIGHLIGHT", "Highlight"]] as const;
const fields = [
  { name: "amount", label: "Price (INR)", min: 1, max: 1_000_000 },
  { name: "durationDays", label: "Duration (days)", min: 1, max: 365 },
  { name: "priority", label: "Ranking priority", min: 0, max: 100_000 },
] as const;
export type PromotionSettings = {
  plans: Record<typeof plans[number][0], { amount: number; durationDays: number; priority: number; window: string }>;
  payment: { accountName: string; upiId: string; qrUrl: string };
};
const fieldClass = "mt-1 min-h-11 w-full rounded-lg border border-current/20 bg-surface px-3 py-2";

export function PromotionPlanEditor({ initial }: { initial: PromotionSettings }) {
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = {
      plans: Object.fromEntries(plans.map(([id]) => [id, {
        amount: Number(form.get(id + "-amount")),
        durationDays: Number(form.get(id + "-durationDays")),
        priority: Number(form.get(id + "-priority")),
        window: form.get(id + "-window"),
      }])),
      payment: { accountName: form.get("accountName"), upiId: form.get("upiId"), qrUrl: form.get("qrUrl") },
    };
    setSaving(true);
    setStatus("");
    try {
      await request("/admin/promotion-plans", "PUT", { value, isPublic: false });
      setStatus("Promotion settings saved.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not save promotion settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="grid max-w-5xl gap-6">
      <h1 className="text-3xl font-bold">Promotion Plans</h1>
      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map(([id, name]) => (
          <fieldset key={id} disabled={saving} className="grid rounded-xl border border-current/15 bg-surface-2 p-4">
            <legend className="px-2 text-lg font-bold">{name}</legend>
            {fields.map(({ name, label, min, max }) => (
              <label key={name} className="mb-3 block text-sm font-semibold">{label}
                <input className={fieldClass} name={id + "-" + name} type="number" min={min} max={max} required defaultValue={initial.plans[id][name]} />
              </label>
            ))}
            <label className="block text-sm font-semibold">Daily window shown on Post Ad
              <input className={fieldClass} name={id + "-window"} required maxLength={120} defaultValue={initial.plans[id].window} />
            </label>
          </fieldset>
        ))}
      </div>
      <fieldset disabled={saving} className="grid gap-3 rounded-xl border border-current/15 bg-surface-2 p-4 sm:grid-cols-2">
        <legend className="px-2 text-lg font-bold">Payment details</legend>
        <label className="text-sm font-semibold">Account name<input className={fieldClass} name="accountName" maxLength={120} defaultValue={initial.payment.accountName} /></label>
        <label className="text-sm font-semibold">UPI ID<input className={fieldClass} name="upiId" maxLength={120} defaultValue={initial.payment.upiId} /></label>
        <label className="text-sm font-semibold sm:col-span-2">Payment QR image URL
          <input className={fieldClass} name="qrUrl" maxLength={500} defaultValue={initial.payment.qrUrl} />
        </label>
        <p className="text-sm text-muted sm:col-span-2">Blank fields use the current website defaults. Ensure the QR and UPI ID belong to the same payment account.</p>
      </fieldset>
      <div className="flex flex-wrap items-center gap-4">
        <button disabled={saving} className="min-h-11 rounded-lg bg-brand px-4 font-semibold text-white disabled:opacity-50">{saving ? "Saving..." : "Save changes"}</button>
        {status && <p role="status" className="text-sm">{status}</p>}
      </div>
    </form>
  );
}
