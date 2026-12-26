import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { icons: { icon: "/brand/icon.png" }, title: "Ourly Admin", robots: { index: false, follow: false } };
export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: 'try{let t=localStorage.getItem("ourly-theme");document.documentElement.dataset.theme=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light"}catch{}' }} /></head>
      <body>
        {children}
      </body>
    </html>
  );
}
