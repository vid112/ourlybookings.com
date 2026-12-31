import { profilePath } from "@/lib/profile-path";
import { BadgeCheck, Languages, MapPin } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { DirectoryProfile } from "@/lib/directory";

import { ProfileContactActions } from "./profile-contact-actions";

export function ProfileListItem({ profile }: { profile: DirectoryProfile }) {
  const title = profile.adTitle?.trim() || `${profile.name}, ${profile.age}`;
  const serviceSummary = [profile.category, ...profile.services].filter(Boolean).slice(0, 5);

  return (
    <article className="profile-list-card group grid min-h-44 grid-cols-[112px_minmax(0,1fr)] overflow-hidden rounded-[20px] border border-white/12 shadow-[0_16px_42px_rgba(0,0,0,0.2)] transition hover:border-brand/45 sm:min-h-52 sm:grid-cols-[176px_minmax(0,1fr)] lg:grid-cols-[205px_minmax(0,1fr)]">
      <Link
        href={profilePath(profile)}
        className="relative row-span-2 min-h-36 overflow-hidden bg-surface-2 sm:row-span-1 sm:min-h-full"
        aria-label={`View ${profile.name}'s profile`}
      >
        <Image
          src={profile.image}
          alt={profile.imageAlt}
          fill
          sizes="(max-width: 640px) 112px, (max-width: 1024px) 176px, 205px"
          className="object-cover transition duration-500 group-hover:scale-[1.035]"
        />
      </Link>

      <div className="contents sm:flex sm:min-w-0 sm:flex-col sm:p-5 lg:p-6">
        <div className="min-w-0 px-3 pt-3 sm:p-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Link href={profilePath(profile)} className="hover:text-brand">
                <h3 className="line-clamp-2 font-display text-sm font-bold leading-5 tracking-[-0.025em] text-paper sm:text-xl sm:leading-7 lg:text-2xl">
                  {title}
                </h3>
              </Link>
              <p className="mt-1 line-clamp-1 text-[10px] font-extrabold uppercase tracking-[0.04em] text-brand sm:mt-1.5 sm:text-xs">
                {serviceSummary.join(" · ")}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <span className="rounded-full border border-white/15 bg-black/75 px-2 py-1 text-[9px] font-bold text-white sm:px-2.5 sm:text-[10px]">
                {profile.isDemo ? "Demo" : "18+ listing"}
              </span>
              <BadgeCheck
                className="hidden shrink-0 text-success sm:block"
                size={20}
                aria-label="Adult verification recorded"
              />
            </div>
          </div>

          <p className="mt-2 line-clamp-3 text-[11px] leading-[1.55] text-muted sm:mt-3 sm:text-sm sm:leading-6 lg:text-base">
            {profile.shortBio}
          </p>
        </div>

        <div className="contents sm:mt-auto sm:flex sm:items-end sm:justify-between sm:gap-2 sm:pt-4">
          <div className="min-w-0 space-y-1 px-3 pb-3 pt-2 text-[11px] text-muted sm:flex sm:p-0 sm:flex-wrap sm:items-center sm:gap-x-5 sm:gap-y-1 sm:space-y-0 sm:text-sm">
            <span className="flex min-w-0 items-center gap-1.5">
              <MapPin className="shrink-0 text-brand" size={14} />
              <span className="truncate">
                {profile.city}, {profile.state}
              </span>
            </span>
            <span className="hidden items-center gap-1.5 md:flex">
              <Languages size={14} /> {profile.languages.slice(0, 3).join(", ")}
            </span>
            <span>Age {profile.age}</span>
          </div>

          <div className="col-span-2 grid grid-cols-2 gap-2 border-t border-[var(--theme-outline)] p-3 sm:flex sm:shrink-0 sm:flex-wrap sm:justify-end sm:border-0 sm:p-0">
            <ProfileContactActions profile={profile} compact />
          </div>
        </div>
      </div>
    </article>
  );
}
