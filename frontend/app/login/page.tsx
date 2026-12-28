import { pageMetadata } from "@/lib/page-seo";
﻿import type { Metadata } from "next";
import { AdvertiserAuthPage } from "@/components/advertiser-portal";

const defaultMetadata: Metadata = {
  title: "Advertiser Login",
  robots: { index: false, follow: true },
};

export function generateMetadata() {
  return pageMetadata("/login", defaultMetadata);
}

export default function Page() {
  return <AdvertiserAuthPage mode="login" />;
}
