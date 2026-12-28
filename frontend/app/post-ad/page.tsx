import { pageMetadata } from "@/lib/page-seo";
import { Suspense } from "react";
import type { Metadata } from "next";
import { AdvertiserPortal } from "@/components/advertiser-portal";
import { AdvertiserWorkspace } from "@/components/advertiser-workspace";
const defaultMetadata: Metadata = { title: "Add New Post", robots: { index: false, follow: false } };

export function generateMetadata() {
  return pageMetadata("/post-ad", defaultMetadata);
}
export default function Page() {
  return <Suspense fallback={<p className="p-6">Loading workspace...</p>}>
    <AdvertiserWorkspace><AdvertiserPortal /></AdvertiserWorkspace>
  </Suspense>;
}
