import { pageMetadata } from "@/lib/page-seo";
import type { Metadata } from "next";
import Link from "next/link";
import { getBlogPosts } from "@/lib/blog";

const defaultMetadata: Metadata = { title: "Blog", description: "Stories, updates and useful guides from Ourly Bookings.", alternates: { canonical: "/blog" } };

export function generateMetadata() {
  return pageMetadata("/blog", defaultMetadata);
}

export default async function BlogPage() {
  const posts = await getBlogPosts();
  return <main className="section-space"><div className="site-container">
    <div className="mb-12 max-w-3xl"><p className="text-sm font-bold uppercase tracking-[.22em] text-brand">Ourly Bookings journal</p><h1 className="mt-4 font-display text-5xl font-bold tracking-tight sm:text-6xl">Latest from the blog</h1><p className="mt-5 text-lg leading-8 text-muted">Explore helpful articles and updates from Ourly Bookings.</p></div>
    <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">{posts.map((post) => {const content=typeof post.content === "string" ? {} : post.content;return <article key={post.id} className="surface-border flex overflow-hidden rounded-3xl bg-surface flex-col"><Link href={`/blog/${post.slug}`} className="block aspect-[16/10] overflow-hidden bg-surface-2">{content.imageUrl ? <img src={content.imageUrl} alt={post.title} className="h-full w-full object-cover transition duration-300 hover:scale-105" /> : <div className="grid h-full place-items-center text-3xl font-bold text-brand">Ourly Bookings</div>}</Link><div className="flex flex-1 flex-col p-6"><p className="text-xs font-bold uppercase tracking-[.16em] text-brand">Blog {post.publishedAt ? `· ${new Date(post.publishedAt).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"})}` : ""}</p><h2 className="mt-4 text-2xl font-bold leading-tight"><Link href={`/blog/${post.slug}`}>{post.title}</Link></h2><p className="mt-4 line-clamp-3 leading-7 text-muted">{post.excerpt}</p><Link href={`/blog/${post.slug}`} className="mt-auto pt-7 font-bold text-brand">Read article →</Link></div></article>;})}</div>
    {!posts.length && <p className="rounded-2xl border border-white/15 bg-surface p-8 text-muted">Published blogs will appear here.</p>}
  </div></main>;
}
export const dynamic = "force-dynamic";
