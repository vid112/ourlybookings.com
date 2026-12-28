"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IndiaBrowseFields } from "./india-location-fields";

type Country = {
  id: string;
  name: string;
  slug: string;
  states: {
    id?: string;
    name: string;
    slug: string;
    cities: readonly { name: string; slug: string }[];
  }[];
};
type Category = { id: string; name: string; slug: string };

export function HeroSearch({
  countries,
  categories,
}: {
  countries: readonly Country[];
  categories: readonly Category[];
}) {
  const router = useRouter();
  const [categorySlug, setCategorySlug] = useState("");
  const states = countries.find((country) => country.slug === "india")?.states ?? [];
  return (
    <form
      className="glass-surface grid gap-2 rounded-xl p-2 sm:grid-cols-2 sm:gap-3 sm:rounded-2xl sm:p-3 xl:grid-cols-[1fr_1fr_1fr_auto]"
      onSubmit={(event) => {
        event.preventDefault();
        const query = new URLSearchParams();
        if (categorySlug) query.set("category", categorySlug);
        for (const [key, value] of new FormData(event.currentTarget)) {
          if (typeof value === "string" && value) query.set(key, value);
        }
        router.push(`/profiles?${query.toString()}`);
      }}
      aria-label="Find profiles in India"
    >
      <select
        aria-label="Category"
        value={categorySlug}
        onChange={(event) => setCategorySlug(event.target.value)}
        className={heroField}
      >
        <option value="">All categories</option>
        {categories.map((category) => (
          <option key={category.id} value={category.slug}>
            {category.name}
          </option>
        ))}
      </select>
      <IndiaBrowseFields states={states} className={heroField} />
      <button
        type="submit"
        className="brand-gradient inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 text-xs font-bold text-white sm:min-h-12 sm:rounded-xl sm:px-6 sm:text-sm"
      >
        <Search size={17} /> Search
      </button>
    </form>
  );
}

const heroField =
  "min-h-10 rounded-lg border border-white/12 bg-surface-2 px-3 text-xs text-paper disabled:cursor-not-allowed disabled:opacity-55 sm:min-h-12 sm:rounded-xl sm:px-4 sm:text-sm";
