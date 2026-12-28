"use client";

import { usePathname } from "next/navigation";
import { Footer } from "./footer";

export function RouteFooter() {
  const path = usePathname();
  if (["/account", "/post-ad", "/login", "/signup"].includes(path)) return null;
  return <Footer />;
}
