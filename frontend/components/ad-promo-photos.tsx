"use client";

import Image from "next/image";
import { useState } from "react";

const photos = [
  "/trending-preview/portrait-1.png",
  "/trending-preview/portrait-2.png",
  "/trending-preview/portrait-3.png",
  "/trending-preview/portrait-4.png",
];

export function AdPromoPhotos() {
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
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          setExpanded((current) => !current);
        } else if (event.key === "Escape") {
          setExpanded(false);
        }
      }}
    >
      {photos.map((src, index) => (
        <div className={`ad-promo-photo ad-promo-photo-${index + 1}`} key={src}>
          <Image
            src={src}
            alt=""
            fill
            sizes="(min-width: 1024px) 18vw, (min-width: 640px) 33vw, 36vw"
            className="object-cover object-top"
          />
        </div>
      ))}
    </div>
  );
}
