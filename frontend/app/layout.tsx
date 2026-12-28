import type { Metadata } from "next";
import { AgeGate } from "@/components/age-gate";
import { RouteFooter } from "@/components/route-footer";
import { Header } from "@/components/header";
import { siteConfig } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = { icons: { icon: "/brand/icon.png" },
  metadataBase: new URL(siteConfig.url),
  title: {
    default: "Ourly Bookings | Independent Profiles Worldwide",
    template: "%s | Ourly Bookings",
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  robots: { index: true, follow: true },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: siteConfig.name,
    title: "Ourly Bookings | Independent Profiles Worldwide",
    description: siteConfig.description,
    images: [{ url: "/images/hero-lounge.png", width: 1792, height: 1024 }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Ourly Bookings",
    description: siteConfig.description,
    images: ["/images/hero-lounge.png"],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: 'try{let t=localStorage.getItem("ourly-theme");document.documentElement.dataset.theme=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light"}catch{}' }} />
        <meta name="google-site-verification" content="0AJ6XMPHikSfGKHp01VGEOmnUlXznbUmtdXwKAFiXqE" />
      </head>

      <body>
        <AgeGate>
          <a
            href="#main-content"
            className="fixed left-3 top-3 z-[120] -translate-y-24 rounded-lg bg-paper px-4 py-2 font-bold text-ink focus:translate-y-0"
          >
            Skip to content
          </a>

          <Header />

          <main id="main-content" className="bg-ink">{children}</main>

          <RouteFooter />
        </AgeGate>
      </body>
    </html>
  );
}
