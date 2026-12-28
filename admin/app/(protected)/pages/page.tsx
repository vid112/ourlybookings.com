import Link from "next/link";
import { adminApi } from "@/lib/api";
import { PageSeoEditor, type WebsitePage } from "@/components/page-seo-editor";

const groups = [
  ["core", "Website pages"], ["states", "States and territories"], ["cities", "Cities"],
  ["categories", "Categories"], ["profiles", "Published profiles"], ["posts", "Published blogs"],
] as const;

export default async function WebsitePages({ searchParams }: {
  searchParams: Promise<{ group?: string; q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const group = groups.some(([value]) => value === params.group) ? params.group! : "core";
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const requested = Number(params.page ?? 1);
  const page = Number.isInteger(requested) && requested >= 1 && requested <= 1000 ? requested : 1;
  const query = new URLSearchParams({ group, q, page: String(page) });
  const data = await adminApi<{ items: WebsitePage[]; hasNext: boolean }>(`/admin/pages?${query}`);
  const pageHref = (number: number) => `/pages?${new URLSearchParams({ group, q, page: String(number) })}`;

  return (
    <div className="min-w-0 space-y-5 sm:space-y-7">
      <div>
        <h1 className="font-bold">Pages</h1>
        <p className="mt-2 text-sm text-muted sm:text-base">Manage search and social metadata for the website.</p>
      </div>
      <form action="/pages" className="grid gap-3 rounded-2xl border border-[var(--theme-outline)] bg-surface p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] sm:p-4">
        <select name="group" aria-label="Page type" defaultValue={group} className="min-h-11 w-full rounded-lg border border-[var(--theme-outline)] bg-surface-2 px-3">
          {groups.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <input type="search" name="q" aria-label="Search pages" placeholder="Search by page name or path"
          defaultValue={q} maxLength={100} className="min-h-11 w-full rounded-lg border border-[var(--theme-outline)] bg-surface-2 px-3" />
        <button className="min-h-11 rounded-lg bg-brand px-5 font-semibold text-white">Search</button>
      </form>
      {data ? (
        <>
          <PageSeoEditor key={query.toString()} pages={data.items} />
          {(page > 1 || data.hasNext) && (
            <nav aria-label="Pages pagination" className="flex flex-wrap items-center gap-3 text-sm">
              {page > 1 && <Link href={pageHref(page - 1)} className="rounded-lg border px-3 py-2">Previous</Link>}
              <span className="text-muted">Page {page}</span>
              {data.hasNext && <Link href={pageHref(page + 1)} className="rounded-lg border px-3 py-2">Next</Link>}
            </nav>
          )}
        </>
      ) : (
        <p role="status" className="rounded-lg border border-[var(--theme-outline)] p-4">Pages could not be loaded. <Link href={pageHref(page)} className="underline">Retry</Link></p>
      )}
    </div>
  );
}
