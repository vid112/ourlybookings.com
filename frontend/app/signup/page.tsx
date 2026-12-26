import type { Metadata } from "next";
import { AdvertiserAuthPage } from "@/components/advertiser-portal";

export const metadata: Metadata = {
  title: "Free Sign Up",
  robots: { index: false, follow: true },
};

export default function Page() {
  return <AdvertiserAuthPage mode="register" />;
}
