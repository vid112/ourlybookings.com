import type { Metadata } from "next";
import { AdvertiserAuthPage } from "@/components/advertiser-portal";

export const metadata: Metadata = {
  title: "Advertiser Login",
  robots: { index: false, follow: true },
};

export default function Page() {
  return <AdvertiserAuthPage mode="login" />;
}
