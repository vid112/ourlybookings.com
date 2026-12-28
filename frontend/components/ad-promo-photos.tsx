"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

const photos = [
  "/trending-preview/portrait-1.png",
  "/trending-preview/portrait-2.png",
  "/trending-preview/portrait-3.png",
  "/trending-preview/portrait-4.png",
];

type PhotoOverride = { image?: string; title?: string; href?: string; visible: boolean; newTab: boolean; position?: unknown };

export function AdPromoPhotos({ overrides = [] }: { overrides?: PhotoOverride[] }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div
      className="ad-promo-photos"
      role="button"
      tabIndex={0}
      aria-label="Spread the four profile photos"
      aria-expanded={expanded}
      data-expanded={expanded}
      onClick={() => {
        if (window.matchMedia("(hover: none)").matches) setExpanded((current) => !current);
      }}
    >
      {photos.map((src, index) => {
        const settings = overrides[index];
        if (settings?.visible === false) return null;
        const className = `ad-promo-photo ad-promo-photo-${index + 1}`;
        const position = settings?.position === "top-left" ? "top-2 left-2" : settings?.position === "bottom-right" ? "bottom-2 right-2" : "bottom-2 left-2";
        const content = (
          <>
            <Image src={settings?.image ?? src} unoptimized={Boolean(settings?.image)} alt={settings?.title ?? ""}
              fill sizes="(min-width: 1024px) 18vw, (min-width: 640px) 33vw, 36vw" className="object-cover object-top" />
            {settings?.title && <span className={`absolute rounded bg-black/75 px-2 py-1 text-sm font-semibold text-white ${position}`}>{settings.title}</span>}
          </>
        );
        return settings?.href ? <Link className={className} key={src} href={settings.href}
          aria-label={settings.title || `Open ad photo ${index + 1}`} target={settings.newTab ? "_blank" : undefined}
          rel={settings.newTab ? "noopener noreferrer" : undefined}>{content}</Link> :
          <div className={className} key={src}>{content}</div>;
      })}
    </div>
  );
}
