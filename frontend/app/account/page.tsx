import { Suspense } from "react";
import type { Metadata } from "next";
import { AdvertiserPortal } from "@/components/advertiser-portal";
import { AdvertiserWorkspace } from "@/components/advertiser-workspace";
export const metadata: Metadata = { title: "Dashboard", robots: { index: false, follow: false } };
export default function Page() {
  return <Suspense fallback={<p className="p-6">Loading workspace...</p>}>
    <AdvertiserWorkspace><AdvertiserPortal dashboard /></AdvertiserWorkspace>
  </Suspense>;
}
