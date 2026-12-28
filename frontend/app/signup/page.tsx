import { pageMetadata } from "@/lib/page-seo";
﻿import type { Metadata } from "next";
import { AdvertiserAuthPage } from "@/components/advertiser-portal";

const defaultMetadata: Metadata = {
  title: "Free Sign Up",
  robots: { index: false, follow: true },
};

export function generateMetadata() {
  return pageMetadata("/signup", defaultMetadata);
}

export default function Page() {
  return <AdvertiserAuthPage mode="register" />;
}
